import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { IMAPService } from '../services/imapService';
import { simpleParser } from 'mailparser';

jest.mock('mailparser', () => ({simpleParser: jest.fn()}));

it.each([true,false])('retains a message parsed before fetch ends: %s', async early => {
  const batch = new EventEmitter();
  const msg = new EventEmitter();
  const imap = new IMAPService({
    host:'local.test', port:993, secure:true, auth:{user:'test',pass:'fixture'},
  });
  Object.assign(imap, {isConnected:true, imap:{
    openBox: (_box:string,_ro:boolean,cb:()=>void) => cb(),
    search: (_criteria:unknown, cb:(err:null, ids:number[])=>void) => cb(null,[12]),
    fetch: () => batch,
  }});
  jest.mocked(simpleParser).mockResolvedValue({subject:'Quote',text:'USD 10'});
  const result = imap.fetchEmails();
  batch.emit('message',msg);
  msg.emit('attributes',{uid:12});
  msg.emit('body',Readable.from([Buffer.from('USD 10')]));
  msg.emit('end');
  if (early) await new Promise(resolve => setImmediate(resolve));
  batch.emit('end');
  expect(await result).toMatchObject([{uid:12,subject:'Quote',text:'USD 10'}]);
});
