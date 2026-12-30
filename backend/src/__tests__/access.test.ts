import { createHash } from 'node:crypto';
import express from 'express';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { authenticate, admin } from '../middleware/access';

it('blocks missing configuration, unauthorized writes, foreign origins and non-admin imports', async () => {
  const app = express();
  const users = ['viewer', 'buyer', 'admin'].map(role => ({
    role, username: role, tokenHash: createHash('sha256').update('test-' + role).digest('hex'),
  }));
  const origin = 'http://localhost:3000';
  app.use('/empty', authenticate(undefined, origin));
  app.use(authenticate(JSON.stringify(users), origin));
  app.post('/import', admin);
  app.use((_req, res) => res.json(res.locals.user));
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const request = (user: string, method = 'GET', path = '/', from = origin) =>
      fetch(base + path, { method, headers: {
        Authorization: 'Basic ' + Buffer.from(user + ':test-' + user).toString('base64'), Origin: from,
      } });
    expect((await request('admin', 'GET', '/empty')).status).toBe(503);
    expect((await fetch(base)).status).toBe(401);
    expect((await request('unknown')).status).toBe(401);
    expect((await fetch(base,{headers:{Authorization:'Basic '+Buffer.from('admin:wrong').toString('base64')}})).status).toBe(401);
    expect((await request('admin', 'POST', '/', 'https://foreign.invalid')).status).toBe(403);
    expect(await (await request('viewer')).json()).toEqual({ username: 'viewer', role: 'viewer' });
    expect((await request('viewer', 'POST')).status).toBe(403);
    expect((await request('buyer', 'POST')).status).toBe(200);
    expect((await request('buyer', 'POST', '/import')).status).toBe(403);
    expect((await request('admin', 'POST', '/import')).status).toBe(200);
  } finally {
    server.close();
  }
});
