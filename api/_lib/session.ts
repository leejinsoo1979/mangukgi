/* Signed login cookie. Holds only the user's id and nickname. */
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {cookies, cookie, HttpError} from './http.js';
import {config} from './db.js';

export const SESSION_COOKIE = 's88s';
const DAYS = 30;

export interface User { id: number; name: string }

/* SESSION_SECRET if set, otherwise one the server made for itself on first use */
let cached: string | null = null;
async function secret(): Promise<string> {
  if (cached) return cached;
  const s = process.env.SESSION_SECRET ?? await config('session_secret', () => randomBytes(32).toString('base64url'));
  if (!s || s.length < 32) throw new HttpError(503, '로그인 설정이 아직 없어요.');
  return cached = s;
}
const sign = async (body: string) => createHmac('sha256', await secret()).update(body).digest('base64url');

export async function sessionCookie(u: User): Promise<string> {
  const body = Buffer.from(JSON.stringify({id: u.id, name: u.name, exp: Date.now() + DAYS * 864e5})).toString('base64url');
  return cookie(SESSION_COOKIE, body + '.' + await sign(body), DAYS * 86400);
}

export const clearSession = () => cookie(SESSION_COOKIE, '', 0);

export async function currentUser(req: Request): Promise<User | null> {
  const v = cookies(req)[SESSION_COOKIE];
  if (!v) return null;
  const [body, sig] = v.split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(await sign(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as {id: number; name: string; exp: number};
    return p.exp > Date.now() ? {id: p.id, name: p.name} : null;
  } catch { return null; }
}

export async function requireUser(req: Request): Promise<User> {
  const u = await currentUser(req);
  if (!u) throw new HttpError(401, '로그인이 필요해요.');
  return u;
}
