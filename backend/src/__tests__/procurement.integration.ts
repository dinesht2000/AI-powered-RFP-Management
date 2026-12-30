import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const mockSend = jest.fn(async ({ to }: { to: string }) => ({
  messageId: 'invite-' + to, accepted: [to],
}));
const mockCompletion = jest.fn(async (prompt: string) => {
  if (prompt.includes('office chairs')) return JSON.stringify({ title: 'Furniture', rfp_number: 'RFP-1234' });
  const price = prompt.match(/USD (\d+)/)?.[1];
  if (!price) throw new Error('Unexpected AI request');
  return JSON.stringify({ totalPrice: price, currency: 'USD', paymentTerms:null, deliveryTerms: '2 weeks' });
});
const mockInbox = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSend }) }));
jest.mock('../services/aiService', () => ({
  AIService: { fromEnvironment: () => ({ generateCompletion: mockCompletion }) },
}));
jest.mock('../services/imapService', () => ({
  IMAPService: class {
    isIMAPConfigured = () => true;
    connect = jest.fn();
    fetchEmails = mockInbox;
    markAsRead = jest.fn();
    disconnect = jest.fn();
  },
}));

const roles = ['viewer', 'buyer', 'admin'] as const;
type Role = typeof roles[number];
const tokens = new Map(roles.map(role => [role, randomBytes(32).toString('hex')]));
let mongo: MongoMemoryServer;
let server: Server;
let base: string;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
  });
  Object.assign(process.env, {
    RFP_USERS_JSON: JSON.stringify(roles.map(role => ({
      username: role, role, tokenHash: createHash('sha256').update(tokens.get(role)!).digest('hex'),
    }))),
    MONGODB_URI: mongo.getUri(),
    SMTP_HOST: 'smtp.invalid', EMAIL_FROM: 'buyer@example.org',
    IMAP_HOST: 'imap.invalid', IMAP_USER: 'buyer@example.org', IMAP_PASS: 'fixture',
  });
  const { createApp } = await import('../app');
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api';
}, 180000);

afterAll(async () => {
  if (server) await new Promise<void>(done => server.close(() => done()));
  await mongoose.disconnect();
  await mongo?.stop();
});

async function api<T = unknown>(path: string, role: Role | null, body?: object, status = 200, method = body ? 'POST' : 'GET') {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (role) headers.set('Authorization', 'Basic ' + Buffer.from(role + ':' + tokens.get(role)).toString('base64'));
  const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
  const result = await response.json() as { data: T };
  if (response.status !== status) {
    throw new Error(method + ' ' + path + ' expected ' + status + ', got ' + response.status + ' ' + JSON.stringify(result));
  }
  return result.data;
}

it('requires authentication and enforces read, purchasing and mailbox permissions', async () => {
  await api('/rfps', null, undefined, 401);
  expect(await api('/session', 'viewer')).toEqual({ username: 'viewer', role: 'viewer' });
  await api('/rfps', 'viewer', { title: 'Forbidden', rfp_number: 'RFP-99' }, 403);
  await api('/emails/received', 'viewer', undefined, 403);
  await api('/emails/upload', 'buyer', {}, 403);
  await api('/emails/check', 'buyer', {}, 403);
  expect(await api('/rfps', 'buyer')).not.toContainEqual(expect.objectContaining({ rfp_number: 'RFP-99' }));
});

it('runs a procurement round through HTTP with captured mail and controlled AI', async () => {
  const { rfp } = await api<{ rfp: { id: string; status: string; rfp_number: string } }>(
    '/rfps/create', 'buyer', { naturalLanguageInput: 'Order office chairs' }, 201,
  );
  expect(rfp.status).toBe('draft');
  const path = '/rfps/' + rfp.id;
  const vendors = await Promise.all(['ada', 'lee'].map(name => api<{ id: string; email: string }>('/vendors', 'buyer', {
    name, email: name + '@example.org', company_name: name + ' Furniture',
  }, 201)));
  const vendorIds = vendors.map(vendor => vendor.id);
  expect(await api(path + '/vendors', 'buyer', { vendor_ids: vendorIds })).toMatchObject({ associated: 2 });

  const subject = 'Invitation ' + rfp.rfp_number;
  const invite = { vendorIds, subject, rfpId: rfp.id, body: 'Please send a quote.' };
  mockSend.mockClear();
  const send = () => api<{ logs: { status: string }[] }>('/vendors/send-rfp', 'buyer', invite);
  await api(path+'/send','buyer',{vendorIds},400);
  await api('/vendors/send-rfp','buyer',{...invite,preview:[]},409);
  expect(mockSend).not.toHaveBeenCalled();
  await Promise.all([send(), send()]);
  await api(path,'buyer',{status:'draft',expectedUpdatedAt:new Date(0).toISOString()},409,'PUT');
  const retry = await send();
  expect(retry.logs).toHaveLength(2);
  expect(retry.logs).toMatchObject([{ status: 'sent' }, { status: 'sent' }]);
  expect(mockSend.mock.calls.map(([mail]) => mail.to).sort()).toEqual(vendors.map(v => v.email));

  mockInbox.mockResolvedValue(vendors.map((vendor, i) => ({
    uid: i + 1, messageId: 'reply-' + i, from: { address: vendor.email },
    to: ['buyer@example.org'], subject: 'Re: ' + subject, date: new Date(),
    text: 'Offer USD ' + (100 + i * 20), attachments: [], raw: 'Synthetic reply',
  })));
  expect(await api('/emails/check', 'admin', {})).toMatchObject({ matched: 2 });
  await api('/emails/check', 'admin', {});
  const { emails } = await api<{ emails: { id: string; rfp_id: string; vendor_id: string }[] }>(
    '/emails/received?rfp_id=' + rfp.id, 'buyer',
  );
  expect(emails).toHaveLength(2);
  expect(mockCompletion).toHaveBeenCalledTimes(1);
  for (const { id, rfp_id, vendor_id } of emails) {
    expect(rfp_id).toBe(rfp.id);
    expect(vendorIds).toContain(vendor_id);
    await api('/proposals/parse/email/' + id, 'buyer', { rfp_id, vendor_id });
  }
  const bids = await api<{ id: string; status: string; proposal_text: string }[]>(path + '/proposals', 'buyer');
  expect(bids).toHaveLength(2);
  await api('/proposals/'+bids[0].id,'buyer',undefined,409,'DELETE');
  const summary = await api<object[]>('/proposals?summary=true','viewer');
  for (const row of summary) expect(row).not.toHaveProperty('proposal_text');
  expect(mockCompletion).toHaveBeenCalledTimes(3);
  const compare = () => api<{
    rankingBlockedReason?: string; proposals: unknown[]; rankings: { byPrice: string[] };
  }>(path + '/proposals/comparison', 'viewer');
  const pending = await compare();
  expect(pending.rankingBlockedReason).toBeTruthy();
  expect(pending.rankings.byPrice).toEqual([]);
  await api(path + '/decisions', 'buyer', { proposalId: bids[0].id, reason: 'Still pending' }, 409);
  for (const bid of bids) {
    expect(bid.status).toBe('pending');
    await api('/proposals/' + bid.id, 'buyer', {status:'submitted',expectedUpdatedAt:new Date(0).toISOString()},409,'PUT');
    await api('/proposals/' + bid.id, 'buyer', { status: 'submitted', proposal_text: bid.proposal_text }, 200, 'PUT');
  }
  const comparison = await compare();
  expect(comparison.rankingBlockedReason).toBeFalsy();
  expect(comparison.proposals).toEqual(expect.arrayContaining([
    expect.objectContaining({ vendorName: 'ada', pricing: expect.objectContaining({ numericPrice: 100 }) }),
    expect.objectContaining({ vendorName: 'lee', pricing: expect.objectContaining({ numericPrice: 120 }) }),
  ]));
  expect(await api('/proposals?status=submitted&rfp_id=' + rfp.id, 'buyer')).toHaveLength(2);
  await api('/proposals/' + bids[0].id, 'buyer', { vendor_id:vendorIds[1], reviewed_by:'forged' }, 400, 'PUT');
  expect(await api('/proposals/' + bids[0].id + '?include=relations','buyer')).toMatchObject({
    reviewed_by: 'buyer', rfp:{ id:rfp.id }, vendor:{ id:expect.any(String) },
  });
  const decision = { requestId: '8d5cc67e-99fc-43d6-9d6d-3c412cd58e80', proposalId: comparison.rankings.byPrice[0], reason: 'Lower confirmed total for equivalent delivery.' };
  await api(path + '/decisions', 'viewer', decision, 403);
  await api(path + '/decisions', 'buyer', {...decision, expectedQuote:'stale'}, 409);
  await api(path + '/decisions', 'buyer', decision, 201);
  await api(path + '/decisions', 'buyer', decision, 201);
  await api(path, 'buyer', undefined, 409, 'DELETE');
  expect(await api(path + '/decisions', 'buyer')).toMatchObject([{ ...decision, decidedBy: 'buyer', vendorName: 'ada Furniture' }]);
});

it('keeps an SMTP timeout distinct from rejection and never resends either on replay', async () => {
  const vendors = await Promise.all(['jo', 'lou'].map(name => api<{ id: string }>('/vendors', 'buyer', {
    name, email: name + '@example.org', company_name: name + ' Supplies',
  }, 201)));
  mockSend.mockClear()
    .mockRejectedValueOnce(new Error('Lost acknowledgement'))
    .mockRejectedValueOnce({ responseCode: 550 });
  const invite = { vendorIds: vendors.map(v => v.id), subject: 'Supplies', body: 'Request for quotes' };
  for (let attempt = 0; attempt < 2; attempt++) {
    expect(await api('/vendors/send-rfp', 'buyer', invite)).toMatchObject({ sent: 0, failed: 1, pending: 1 });
  }
  expect(mockSend).toHaveBeenCalledTimes(2);
});

it('retains one unmatched email, requires the invited sender and reconciles uncertain SMTP outcomes', async () => {
  const rfp = await api<{ id: string }>('/rfps', 'buyer', { title: 'Lighting', rfp_number: 'RFP-8' }, 201);
  const vendor = await api<{ id: string; email: string }>('/vendors', 'buyer', {
    name: 'Lynn', email: 'lynn@example.org', company_name: 'Lynn Lights',
  }, 201);
  mockSend.mockClear().mockRejectedValueOnce(new Error('Interrupted'));
  const invitation = { vendor_ids: [vendor.id] };
  const path = '/rfps/' + rfp.id + '/send';
  const { logs } = await api<{ logs: { id: string; status: string }[] }>(path, 'buyer', invitation);
  expect(logs[0].status).toBe('queued');
  const reconcile = '/emails/dispatch/' + logs[0].id + '/reconcile';
  const confirmation = { status: 'sent', evidence: 'Provider event 111' };
  await api(reconcile, 'buyer', confirmation, 403);
  await api(reconcile, 'admin', confirmation, 409);
  await mongoose.model('EmailLog').updateOne({ _id: logs[0].id }, { created_at: new Date(0) });
  await api(reconcile, 'admin', confirmation);
  expect(await api(path, 'buyer', invitation)).toMatchObject({ sent: 1 });
  expect(mockSend).toHaveBeenCalledTimes(1);

  const upload = (from: string) => api<{ email_id: string; matched: boolean }>('/emails/upload', 'admin', {
    from, subject: 'Re RFP-80', body: 'USD 38', message_id: 'duplicate-message',
  });
  const [first, second] = await Promise.all([upload(vendor.email), upload(vendor.email)]);
  expect(first.matched).toBe(false);
  expect(first.email_id).toBe(second.email_id);
  const match = { rfp_id: rfp.id, vendor_id: vendor.id };
  const other = await upload('other@example.org');
  await api('/emails/received/' + other.email_id + '/match', 'buyer', match, 409);
  await api('/emails/received/' + first.email_id + '/match', 'buyer', match);
  expect(await api('/emails/received?rfp_id=' + rfp.id, 'buyer')).toMatchObject({ total: 1, emails: [match] });
  const calls = mockCompletion.mock.calls.length;
  const manual = '/proposals/parse/email/' + first.email_id;
  expect(await api(manual,'buyer',{ ...match, manual:true })).toMatchObject({proposal:{ status:'pending', proposal_text:'USD 38' }});
  await api(manual,'buyer',{ ...match, manual:true },409);
  await mongoose.model('EmailLog').updateOne({_id:first.email_id},{$unset:{proposal_id:1}});
  expect(await api(manual,'buyer',match)).toMatchObject({proposal:{source_email_id:first.email_id}});
  expect(await mongoose.model('Proposal').countDocuments(match)).toBe(1);
  expect(mockCompletion.mock.calls).toHaveLength(calls);
});

it.each([0,451,535])('permits one deliberate retry after verified non-acceptance (%s)', async code => {
  const vendor = await api<{id:string}>('/vendors','buyer',{
    name:'Pat', email:'pat'+code+'@example.org', company_name:'Pat Studio',
  },201);
  mockSend.mockClear().mockRejectedValueOnce(code ? {responseCode:code} : new Error('Lost acknowledgement'));
  const payload = {vendorIds:[vendor.id], subject:'Office delivery', body:'Quote please'};
  const send = () => api<{logs:{id:string; status:string}[]}>('/vendors/send-rfp','buyer',payload);
  const original = (await send()).logs[0];
  expect(original.status).toBe(code ? 'failed' : 'queued');
  await mongoose.model('EmailLog').updateOne({_id:original.id},{created_at:new Date(0)});
  await api('/emails/dispatch/'+original.id+'/reconcile','admin',{status:'failed',evidence:'Provider event 555'});
  const retry = (await send()).logs[0];
  expect(retry.id).not.toBe(original.id);
  expect(retry.status).toBe('sent');
  expect((await send()).logs[0].id).toBe(retry.id);
  expect(mockSend).toHaveBeenCalledTimes(2);
});

it('retains revised price and attachment metadata without a message id', async () => {
  const upload = (body:string, filename:string) => api<{email_id:string}>('/emails/upload','admin',{
    from:'revisions@example.org',subject:'Revised',body,html:'<p>Updated</p>',
    attachments:[{filename,contentType:'text/plain',size:25}],
  });
  const first = await upload('USD 10','old.txt');
  expect((await upload('USD 10','old.txt')).email_id).toBe(first.email_id);
  expect((await upload('USD 12','old.txt')).email_id).not.toBe(first.email_id);
  expect((await upload('USD 10','new.txt')).email_id).not.toBe(first.email_id);
});

it('replays 100 recipients in one association batch and restores a legacy partial match', async () => {
  mockSend.mockClear();
  const rfp = await api<{id:string}>('/rfps','buyer',{title:'Paper',rfp_number:'RFP-100'},201);
  const vendors = await mongoose.model('Vendor').insertMany(Array.from({length:100},(_,i)=>({
    name:'Test '+i, email:'batch'+i+'@example.org',company_name:'Paper '+i,
  })));
  const send = () => api('/rfps/'+rfp.id+'/send','buyer',{vendor_ids:vendors.map(v=>v.id)});
  const links = mongoose.model('RFPVendor');
  const writes = jest.spyOn(links,'bulkWrite');
  try {
    await send();
    await send();
    expect(writes).toHaveBeenCalledTimes(2);
    expect(mockSend).toHaveBeenCalledTimes(100);
    expect(await links.countDocuments({rfp_id:rfp.id})).toBe(100);
  } finally { writes.mockRestore(); }
  const legacy = await mongoose.model('EmailLog').create({
    rfp_id:rfp.id, sender_email:'BATCH0@example.org', status:'received',subject:'Re: Paper',body:'Sample',
  });
  const path = '/emails/received/'+legacy.id+'/match';
  const ids = {rfp_id:rfp.id,vendor_id:vendors[0].id};
  await api(path,'buyer',ids);
  await api(path,'buyer',ids,409);
},15000);
