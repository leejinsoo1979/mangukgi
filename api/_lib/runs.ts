/* Scores: only sessions the server has replayed itself make it into the ranking. */
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {scoreSession, type PlayLog} from '../../src/emu/seoul88.js';
import {getDb, config} from './db.js';
import {checkRom, PARTS, type RomSet} from '../../src/emu/rom.js';
import {HttpError} from './http.js';
import type {User} from './session.js';

/** Longest session the server replays: 60 minutes of play (a few tens of seconds of work). */
export const MAX_FRAMES = 60 * 60 * 60;
const TOP = 50;

let program: Uint8Array | null = null;

export async function hasRom() {
  const db = await getDb();
  return (await db.query(`select 1 from s88_rom where id = 1`)).length > 0;
}

export async function loadRom(): Promise<Uint8Array> {
  if (program) return program;
  const db = await getDb();
  const [r] = await db.query<{program: string}>(`select program from s88_rom where id = 1`);
  if (!r) throw new HttpError(503, '서버에 원본 기판 프로그램이 아직 없어서 점수를 확인할 수 없어요.');
  return program = new Uint8Array(Buffer.from(r.program, 'base64'));
}

/* ADMIN_TOKEN if set; otherwise the first device that stores the board data becomes the owner and gets a token */
async function adminToken(): Promise<string | null> { return process.env.ADMIN_TOKEN ?? await config('admin_token'); }

export async function isAdmin(token: string | null): Promise<boolean> {
  const want = await adminToken();
  return !!want && !!token && token.length === want.length && timingSafeEqual(Buffer.from(token), Buffer.from(want));
}
export async function canClaim() { return !(await adminToken()); }

/** The owner stores their board data once. The program is used to replay sessions; the whole set goes back only to
 *  requests that carry the admin token (the owner's own devices), never to players. Returns a new owner token when
 *  this upload made the device the owner. */
export async function saveRom(token: string | null, parts: Record<string, string>): Promise<string | null> {
  let issued: string | null = null;
  if (!(await isAdmin(token))) {
    if (!(await canClaim())) throw new HttpError(403, '관리자만 올릴 수 있어요.');
    issued = randomBytes(18).toString('base64url');
  }
  let set: RomSet;
  try { set = checkRom(Object.fromEntries(PARTS.map(n => [n, new Uint8Array(Buffer.from(String(parts?.[n] ?? ''), 'base64'))]))); }
  catch (e) { throw new HttpError(400, (e as Error).message); }
  const prog = set[PARTS[0]];
  /* the Seoul 88 program: the baked-in DIPSW5 value sits at its two known places */
  if (prog[0x1261] !== 0xe6 || prog[0x1880] !== 0xe6) throw new HttpError(400, 'Seoul 88 기판 프로그램이 아니에요.');
  const db = await getDb();
  if (issued) {
    await db.query(`insert into s88_config (key, value) values ('admin_token', $1) on conflict (key) do nothing`, [issued]);
    if ((await config('admin_token')) !== issued) throw new HttpError(403, '관리자만 올릴 수 있어요.');
  }
  await db.query(`insert into s88_rom (id, program, parts) values (1, $1, $2)
                  on conflict (id) do update set program = excluded.program, parts = excluded.parts, uploaded_at = now()`,
    [Buffer.from(prog).toString('base64'), JSON.stringify(parts)]);
  program = null;
  return issued;
}

export async function ownerRom(token: string | null): Promise<Record<string, string> | null> {
  if (!(await isAdmin(token))) throw new HttpError(403, '관리자만 받을 수 있어요.');
  const db = await getDb();
  const [r] = await db.query<{parts: string | null}>(`select parts from s88_rom where id = 1`);
  return r?.parts ? JSON.parse(r.parts) : null;
}

export function checkLog(x: unknown, allowStart = false, max = MAX_FRAMES): PlayLog {
  const l = x as PlayLog;
  const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  /* a board switched on with saved credits could have been handed any memory, so only brand-new boards rank */
  if (!allowStart && l && (l as {start?: unknown}).start !== undefined) throw new HttpError(422, '이어서 한 판(저장된 크레딧으로 시작한 판)은 랭킹에 올릴 수 없어요. 랭킹 창의 "랭킹전 새로 시작"으로 새 기판에서 해 주세요.');
  if (!l || l.v !== 1 || !int(l.frames, 1, max) || !Array.isArray(l.ports) || !Array.isArray(l.stops))
    throw new HttpError(400, l && int(l.frames, max + 1, 1e9) ? `${Math.round(max / 3600)}분이 넘는 판은 저장할 수 없어요. 새로고침하고 이어서 해 주세요.` : '기록 형식이 맞지 않아요.');
  let prev = -1;
  for (const p of l.ports) {
    if (!Array.isArray(p) || p.length !== 4 || !int(p[0], prev + 1, l.frames) || !p.slice(1).every(v => int(v, 0, 255))) throw new HttpError(400, '기록 형식이 맞지 않아요.');
    prev = p[0];
  }
  prev = -1;
  for (const f of l.stops) { if (!int(f, prev, l.frames)) throw new HttpError(400, '기록 형식이 맞지 않아요.'); prev = f; }
  return l;
}

export async function submitRun(user: User, body: unknown) {
  const b = body as {log?: unknown; claim?: {score?: unknown; credits?: unknown; hash?: unknown}};
  const log = checkLog(b?.log);
  const claim = b?.claim ?? {};
  if (!Number.isInteger(claim.score) || (claim.score as number) <= 0) throw new HttpError(422, '아직 딴 점수가 없어요. 넣은 크레딧보다 많이 따야 순위에 올라가요.');

  const db = await getDb();
  if (!(await db.query(`select 1 from s88_users where id = $1`, [user.id])).length) throw new HttpError(401, '다시 로그인해 주세요.');
  /* replay only what could change the ranking, so the server's work stays small */
  const [mine] = await db.query<{best: number | null}>(`select max(score) as best from s88_runs where user_id = $1`, [user.id]);
  if (mine?.best != null && (claim.score as number) <= Number(mine.best)) throw new HttpError(422, `내 최고 기록(${mine.best})보다 높아야 등록돼요.`);
  const [cut] = await db.query<{score: number}>(
    `select score from (select distinct on (user_id) user_id, score from s88_runs order by user_id, score desc) b order by score desc offset $1 limit 1`, [TOP - 1]);
  if (cut && (claim.score as number) <= Number(cut.score)) throw new HttpError(422, `순위(상위 ${TOP}명)에 들려면 ${Number(cut.score) + 1}점 이상이 필요해요.`);

  const r = scoreSession(await loadRom(), log);
  if (r.score !== claim.score || r.credits !== claim.credits || (claim.hash !== undefined && r.hash !== claim.hash))
    throw new HttpError(409, '서버에서 다시 돌려 본 결과가 보낸 점수와 달라서 등록하지 않았어요.');

  await db.query(`insert into s88_runs (user_id, score, credits, keyed_in, frames, hash) values ($1, $2, $3, $4, $5, $6) on conflict (user_id, hash) do nothing`,
    [user.id, r.score, r.credits, r.keyedIn, r.frames, r.hash]);
  const [rank] = await db.query<{rank: string}>(
    `select count(*) + 1 as rank from (select user_id, max(score) as s from s88_runs group by user_id) b where b.s > $1`, [r.score]);
  return {score: r.score, rank: Number(rank.rank), minutes: Math.round(r.frames / 3600)};
}

export async function leaderboard(me: User | null) {
  const db = await getDb();
  const rows = await db.query<{user_id: string; name: string; score: number; at: string}>(
    `select b.user_id, u.name, b.score, b.created_at as at from (
       select distinct on (user_id) user_id, score, created_at from s88_runs order by user_id, score desc, created_at asc) b
     join s88_users u on u.id = b.user_id order by b.score desc, b.created_at asc limit $1`, [TOP]);
  const top = rows.map((r, i) => ({rank: i + 1, name: r.name, score: Number(r.score), at: r.at, me: me != null && Number(r.user_id) === me.id}));
  let mine = null;
  if (me) {
    const [m] = await db.query<{best: number | null}>(`select max(score) as best from s88_runs where user_id = $1`, [me.id]);
    if (m?.best != null) {
      const [k] = await db.query<{rank: string}>(`select count(*) + 1 as rank from (select user_id, max(score) as s from s88_runs group by user_id) b where b.s > $1`, [m.best]);
      mine = {score: Number(m.best), rank: Number(k.rank)};
    }
  }
  return {top, mine};
}
