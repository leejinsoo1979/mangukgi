/* Kakao and Google login (OAuth 2.0 authorization code). Each provider shows up only once its keys are set. */
import {randomBytes} from 'node:crypto';
import {cookies, cookie, origin, HttpError} from './http.js';
import {getDb} from './db.js';
import {sessionCookie} from './session.js';

interface Provider {
  authorize: string; token: string; me: string; scope: string;
  clientId?: string; clientSecret?: string;
  profile(j: any): {id: string; name: string};
}

export const PROVIDERS: Record<string, Provider> = {
  kakao: {
    authorize: 'https://kauth.kakao.com/oauth/authorize', token: 'https://kauth.kakao.com/oauth/token',
    me: 'https://kapi.kakao.com/v2/user/me', scope: 'profile_nickname',
    clientId: process.env.KAKAO_CLIENT_ID, clientSecret: process.env.KAKAO_CLIENT_SECRET,
    profile: j => ({id: String(j.id), name: j.properties?.nickname ?? j.kakao_account?.profile?.nickname ?? '카카오 사용자'}),
  },
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    me: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid profile',
    clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    profile: j => ({id: String(j.sub), name: j.name ?? 'Google 사용자'}),
  },
};

export const enabledProviders = () => Object.keys(PROVIDERS).filter(k => PROVIDERS[k].clientId);

const STATE = 's88st';

/** One endpoint per provider: without ?code it sends the player to the provider, with ?code it finishes the login. */
export async function oauth(name: string, req: Request): Promise<Response> {
  const p = PROVIDERS[name];
  if (!p?.clientId) throw new HttpError(404, '이 로그인은 아직 설정되지 않았어요.');
  const url = new URL(req.url), redirect = origin(req) + '/api/auth/' + name;
  const code = url.searchParams.get('code');

  if (!code) {
    if (url.searchParams.get('error')) return back('cancel');
    const state = randomBytes(16).toString('base64url');
    const to = new URL(p.authorize);
    to.search = new URLSearchParams({client_id: p.clientId, redirect_uri: redirect, response_type: 'code', scope: p.scope, state}).toString();
    return new Response(null, {status: 302, headers: {location: to.toString(), 'set-cookie': cookie(STATE, state, 600)}});
  }

  if (!url.searchParams.get('state') || url.searchParams.get('state') !== cookies(req)[STATE]) return back('state');
  const form = new URLSearchParams({grant_type: 'authorization_code', client_id: p.clientId, redirect_uri: redirect, code});
  if (p.clientSecret) form.set('client_secret', p.clientSecret);
  const tok = await fetch(p.token, {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: form});
  if (!tok.ok) return back('token');
  const {access_token} = await tok.json() as {access_token?: string};
  const me = await fetch(p.me, {headers: {authorization: 'Bearer ' + access_token}});
  if (!me.ok) return back('profile');
  const prof = p.profile(await me.json());

  const db = await getDb();
  const [u] = await db.query<{id: string; name: string}>(
    `insert into s88_users (provider, provider_id, name) values ($1, $2, $3)
     on conflict (provider, provider_id) do update set name = excluded.name returning id, name`,
    [name, prof.id, prof.name.slice(0, 40)]);
  const headers = new Headers({location: '/login-done.html?login=ok'});
  headers.append('set-cookie', await sessionCookie({id: Number(u.id), name: u.name}));
  headers.append('set-cookie', cookie(STATE, '', 0));
  return new Response(null, {status: 302, headers});
}

const back = (why: string) => new Response(null, {status: 302, headers: {location: '/login-done.html?login=' + why}});
