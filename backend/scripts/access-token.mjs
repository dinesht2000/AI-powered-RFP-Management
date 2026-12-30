import { createHash, randomBytes } from 'node:crypto';

const [, , username, role] = process.argv;
if (!/^[a-zA-Z0-9_.@-]{1,100}$/.test(username || '') || !['admin', 'buyer', 'viewer'].includes(role)) {
  console.error('Usage: npm run access-token -- USERNAME admin|buyer|viewer');
  process.exit(1);
}
const token = randomBytes(32).toString('base64url');
const tokenHash = createHash('sha256').update(token).digest('hex');
console.log('Private sign-in token (save once in a password manager):', token);
console.log('Add this object to RFP_USERS_JSON:', JSON.stringify({ username, role, tokenHash }));
