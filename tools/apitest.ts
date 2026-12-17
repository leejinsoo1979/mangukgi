/* Runs the whole ranking flow against the real API handlers with an in-memory Postgres (PGlite):
   ROM upload, login cookie, a session that won credits, a tampered claim, the ranking.
   S88_ROM=<your board data> npm run apitest */
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {parseRomFile, PARTS} from '../src/emu/rom';
import {Seoul88, claimOf, type InputKey} from '../src/emu/seoul88';

process.env.KAKAO_CLIENT_ID = 'kakao-test';

const {useDb} = await import('../api/_lib/db.js');
const {sessionCookie} = await import('../api/_lib/session.js');
const rom = await import('../api/rom.js');
const runs = await import('../api/runs.js');
const me = await import('../api/auth/me.js');
const kakao = await import('../api/auth/kakao.js');

const pg = new PGlite();
useDb({query: async (t, p = []) => (await pg.query(t, p as any[])).rows as any[]});

const path = process.env.S88_ROM ?? process.argv[2];
if (!path) { console.log('S88_ROM이 없어 건너뜀'); process.exit(0); }
const romSet = await parseRomFile(new Uint8Array(readFileSync(path))), program = romSet[PARTS[0]];
const partsB64 = JSON.stringify({parts: Object.fromEntries(Object.entries(romSet).map(([k, v]) => [k, Buffer.from(v).toString('base64')]))});

const U = 'https://mangukgi.test';
const call = async (fn: (r: Request) => Promise<Response>, path: string, init: RequestInit = {}) => {
  const res = await fn(new Request(U + path, init));
  const text = await res.text();
  return {status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers};
};
let failed = 0;
const expect = (name: string, ok: boolean, info: unknown = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name, ok ? '' : JSON.stringify(info)); if (!ok) failed++; };

/* 1. nobody logged in, Kakao offered */
let r = await call(me.GET, '/api/auth/me');
expect('me: 로그인 전', r.status === 200 && r.body.user === null && r.body.providers.includes('kakao'), r.body);
r = await call(kakao.GET, '/api/auth/kakao');
expect('kakao: 로그인 페이지로 보냄', r.status === 302 && (r.headers.get('location') ?? '').startsWith('https://kauth.kakao.com/oauth/authorize'), r.headers.get('location'));

/* 2. ROM: no settings needed. The first upload makes that device the owner; nobody else can then upload or download */
r = await call(rom.GET, '/api/rom');
expect('rom: 처음엔 주인 없음', r.body?.ready === false && r.body?.claimable === true, r.body);
r = await call(rom.POST, '/api/rom', {method: 'POST', body: partsB64});
const owner = r.body?.adminToken as string;
expect('rom: 첫 업로드 기기가 주인이 됨', r.status === 200 && typeof owner === 'string' && owner.length >= 16, r);
r = await call(rom.POST, '/api/rom', {method: 'POST', body: partsB64});
expect('rom: 다른 기기는 이제 못 올림', r.status === 403, r.status);
r = await call(rom.POST, '/api/rom', {method: 'POST', body: partsB64, headers: {'x-admin-token': owner}});
expect('rom: 주인은 다시 올릴 수 있음', r.status === 200 && r.body.adminToken === null, r);
r = await call(rom.GET, '/api/rom');
expect('rom: 준비됨, 일반 요청엔 원본 안 줌', r.body?.ready === true && r.body?.claimable === false && !('parts' in r.body), r.body);
r = await call(rom.GET, '/api/rom', {headers: {'x-admin-token': 'wrong-token-wrong-tok'}});
expect('rom: 틀린 토큰엔 원본 안 줌', r.status === 403, r.status);
r = await call(rom.GET, '/api/rom', {headers: {'x-admin-token': owner}});
expect('rom: 주인 기기엔 원본 전체', r.status === 200 && Object.keys(r.body?.parts ?? {}).length === 10, Object.keys(r.body ?? {}));

/* 3. play until the session is ahead (won more than it keyed in) */
function play(seed: number) {
  const b = new Seoul88(program, {arcade: true, record: true});
  const run = (n: number) => { for (let i = 0; i < n; i++) b.step(); };
  const tap = (k: InputKey, hold = 6) => { b.set(k, true); run(hold); b.set(k, false); run(6); };
  let x = seed; const rnd = () => (x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32;
  run(100); tap('coin', 9); run(60);
  for (let g = 0; g < 60 && b.net <= 0; g++) {
    if (b.credits < 60) tap('coin', 9);
    for (let i = 0; i < 10; i++) tap('bet');
    tap('start'); run(430);
    if (b.mem[0xf2ea] === 4 && !(b.mem[0xf8a5] | b.mem[0xf8a6] | b.mem[0xf8a7])) { if (rnd() < .5) tap('h1'); tap('start'); run(430); }
    if (b.mem[0xf8a5] | b.mem[0xf8a6] | b.mem[0xf8a7]) {
      if (rnd() < .7) { tap('double'); run(90); tap(rnd() < .5 ? 'big' : 'small'); run(200); }
      tap('take'); run(420);
    }
  }
  return b;
}
let board: Seoul88 | null = null;
for (let s = 1; s < 40 && !board; s++) { const b = play(s * 7919); if (b.net > 0) board = b; }
expect('따는 세션 찾음', !!board, null);
if (!board) process.exit(1);
const claim = claimOf(board);
console.log('     세션', {frames: board.frame, credits: board.credits, keyedIn: board.keyedIn, claim: claim.score});

const signed = (await sessionCookie({id: 1, name: '테스터'})).split(';')[0];
const auth = {cookie: signed.slice(0, -3) + (signed.endsWith('AAA') ? 'BBB' : 'AAA')};
const user = await pg.query(`insert into s88_users (provider, provider_id, name) values ('kakao', 't1', '테스터') returning id`) as any;
const cookie = (await sessionCookie({id: Number(user.rows[0].id), name: '테스터'})).split(';')[0];

/* 4. not logged in -> refused; tampered claim -> refused; honest claim -> ranked */
r = await call(runs.POST, '/api/runs', {method: 'POST', body: JSON.stringify({log: board.log, claim})});
expect('등록: 로그인 없으면 거절', r.status === 401, r);
r = await call(runs.POST, '/api/runs', {method: 'POST', headers: {cookie: auth.cookie}, body: JSON.stringify({log: board.log, claim})});
expect('등록: 서명 안 맞는(가짜) 쿠키 거절', r.status === 401, r);
const forged = structuredClone(board.log!);
r = await call(runs.POST, '/api/runs', {method: 'POST', headers: {cookie}, body: JSON.stringify({log: board.log, claim: {...claim, score: claim.score + 5000, credits: claim.credits + 5000}})});
expect('등록: 점수 부풀리면 거절(409)', r.status === 409, r);
forged.ports.splice(Math.floor(forged.ports.length / 2), 1);
r = await call(runs.POST, '/api/runs', {method: 'POST', headers: {cookie}, body: JSON.stringify({log: forged, claim})});
expect('등록: 기록을 고치면 거절(409)', r.status === 409, r);
const t = performance.now();
r = await call(runs.POST, '/api/runs', {method: 'POST', headers: {cookie}, body: JSON.stringify({log: board.log, claim})});
expect('등록: 정상 세션 1위', r.status === 200 && r.body.rank === 1 && r.body.score === claim.score, r);
console.log('     서버 재생', Math.round(performance.now() - t), 'ms');
r = await call(runs.POST, '/api/runs', {method: 'POST', headers: {cookie}, body: JSON.stringify({log: board.log, claim})});
expect('등록: 같은 점수 다시 보내면 거절', r.status === 422, r);

/* 5. ranking */
r = await call(runs.GET, '/api/runs', {headers: {cookie}});
expect('랭킹: 1위에 내 이름', r.body.top[0]?.name === '테스터' && r.body.top[0].me === true && r.body.mine?.rank === 1, r.body);

console.log(failed ? `\n${failed}개 실패` : '\n전부 통과');
process.exit(failed ? 1 : 0);
