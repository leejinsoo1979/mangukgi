/* Signed login cookie. Holds only the user's id and nickname. */
import {createHmac, timingSafeEqual} from 'node:crypto';
import {cookies, cookie, HttpError} from './http.js';

export const SESSION_COOKIE = 's88s';
const DAYS = 30;

export interface User { id: number; name: string }

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(503, '로그인 설정(SESSION_SECRET)이 아직 없어요.');
  return s;
}
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');

export function sessionCookie(u: User): string {
  const body = Buffer.from(JSON.stringify({id: u.id, name: u.name, exp: Date.now() + DAYS * 864e5})).toString('base64url');
  return cookie(SESSION_COOKIE, body + '.' + sign(body), DAYS * 86400);
}

export const clearSession = () => cookie(SESSION_COOKIE, '', 0);

export function currentUser(req: Request): User | null {
  const v = cookies(req)[SESSION_COOKIE];
  if (!v) return null;
  const [body, sig] = v.split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as {id: number; name: string; exp: number};
    return p.exp > Date.now() ? {id: p.id, name: p.name} : null;
  } catch { return null; }
}

export function requireUser(req: Request): User {
  const u = currentUser(req);
  if (!u) throw new HttpError(401, '로그인이 필요해요.');
  return u;
}
