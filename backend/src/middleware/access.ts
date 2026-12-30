import { createHash, timingSafeEqual } from 'node:crypto';
import { RequestHandler } from 'express';
import { z } from 'zod';

const usersSchema = z.array(z.object({
  username: z.string().regex(/^[a-zA-Z0-9_.@-]{1,100}$/),
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),
  role: z.enum(['viewer', 'buyer', 'admin']),
})).min(1);

export function authenticate(config: string | undefined, origin: string): RequestHandler {
  let users: z.infer<typeof usersSchema> = [];
  try {
    const parsed = usersSchema.parse(JSON.parse(config || '[]'));
    if (new Set(parsed.map(user => user.username)).size !== parsed.length) throw new Error();
    users = parsed;
  } catch {
    console.error('API disabled. Configure RFP_USERS_JSON with unique users and token hashes.');
  }

  return (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!users.length) {
      res.status(503).json({ error: 'Access is not configured.' });
      return;
    }
    if (req.headers.origin && req.headers.origin !== origin) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }
    const basic = /^Basic ([a-z0-9+/]+=*)$/i.exec(req.headers.authorization || '');
    const credentials = Buffer.from(basic?.[1] || '', 'base64').toString('utf8');
    const split = credentials.indexOf(':');
    const user = users.find(u => u.username === credentials.slice(0, split));
    const digest = createHash('sha256').update(credentials.slice(split + 1)).digest();
    if (!user || split < 1 || split === credentials.length - 1 ||
        !timingSafeEqual(digest, Buffer.from(user.tokenHash, 'hex'))) {
      res.set('WWW-Authenticate', 'Basic realm="RFP", charset="UTF-8"');
      res.status(401).json({ error: 'Enter a valid username and access token.' });
      return;
    }
    res.locals.user = { username: user.username, role: user.role };
    if (!['GET', 'HEAD'].includes(req.method) && user.role === 'viewer') {
      res.status(403).json({ error: 'Buyer or admin access required.' });
      return;
    }
    next();
  };
}

export const buyer: RequestHandler = (_req, res, next) => {
  if (['buyer', 'admin'].includes(res.locals.user?.role)) next();
  else res.status(403).json({ error: 'Buyer or admin access required.' });
};

export const admin: RequestHandler = (_req, res, next) => {
  if (res.locals.user?.role === 'admin') next();
  else res.status(403).json({ error: 'Admin access required.' });
};
