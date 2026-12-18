/* Each logged-in player has a cabinet of their own on the server, like an account on a game portal.
   The game sends the inputs of the session in progress; the server replays them on the player's stored board and
   keeps the result only if it matches what the game claims. Rankings come from these verified boards. */
import {createHash, randomBytes} from 'node:crypto';
import {scoreSession, type PlayLog, type Snapshot, type BoardState} from '../../src/emu/seoul88.js';
import {getDb} from './db.js';
import {HttpError} from './http.js';
import {loadRom, checkLog} from './runs.js';
import type {User} from './session.js';

const FRESH = 'fresh';
/** one sitting at most 6 hours; the game restarts itself (keeping the credits) long before that */
export const BOARD_MAX_FRAMES = 6 * 60 * 60 * 60;
/** play between two saves the server replays in one go (about 100 s of work); the game saves every 2 minutes */
const MAX_GAP = 60 * 60 * 60;
const snapHash = (s: Snapshot | undefined | null) => s ? createHash('sha256').update(s.ram).update(':' + s.seeded).digest('base64url') : FRESH;

interface Row { ck: string | null; base_hash: string; sess_frames: number; last: string; last_hash: string; credits: number; keyed_in: number; net: number; peak: number; play_frames: string }

/** Where this player's cabinet stands: the memory to switch it on with (null: a brand-new cabinet). */
export async function getBoard(user: User) {
  const db = await getDb();
  /* this device now holds the board: saves from any device that switched it on earlier are turned away */
  const lease = randomBytes(12).toString('base64url');
  if (!(await db.query(`update s88_users set board_lease = $2 where id = $1 returning id`, [user.id, lease])).length) throw new HttpError(401, '다시 로그인해 주세요.');
  const [r] = await db.query<Row>(`select * from s88_boards where user_id = $1`, [user.id]);
  if (!r) return {lease, snapshot: null, credits: null, net: null, peak: null};
  return {lease, snapshot: JSON.parse(r.last) as Snapshot, credits: Number(r.credits), net: Number(r.net), peak: Number(r.peak)};
}

/** Save the session in progress. Its log starts at power-on from the board's stored memory. */
export async function saveBoard(user: User, body: unknown) {
  const b = body as {log?: unknown; lease?: unknown; claim?: {credits?: unknown; hash?: unknown}};
  const log = checkLog(b?.log, true, BOARD_MAX_FRAMES) as PlayLog;
  const db = await getDb();
  const [u] = await db.query<{board_lease: string | null}>(`select board_lease from s88_users where id = $1`, [user.id]);
  if (!u) throw new HttpError(401, '다시 로그인해 주세요.');
  if (typeof b?.lease !== 'string' || b.lease !== u.board_lease) throw new HttpError(409, '다른 기기(또는 다른 창)에서 이 계정으로 게임을 켜서, 이 화면은 저장을 멈췄어요. 새로고침하면 마지막 저장부터 이어서 해요.');
  const [row] = await db.query<Row>(`select * from s88_boards where user_id = $1`, [user.id]);
  const sh = snapHash(log.start);
  /* the session must start where this cabinet was left: the last verified save, or the session already being saved */
  const fromLast = row ? sh === row.last_hash : sh === FRESH;
  const sameSession = !!row && sh === row.base_hash;
  if (!fromLast && !sameSession) throw new HttpError(409, '다른 기기에서 더 진행된 기록이 있어요. 새로고침하면 거기서 이어서 해요.');
  if (sameSession && !fromLast && log.frames < Number(row!.sess_frames)) throw new HttpError(409, '이미 더 뒤까지 저장돼 있어요.');

  /* carrying on the same session: start from the checkpoint of its last save and replay only the inputs after it */
  const ck = sameSession && row!.ck && log.frames >= Number(row!.sess_frames) ? JSON.parse(row!.ck) as BoardState : undefined;
  if (log.frames - (ck?.frame ?? 0) > MAX_GAP) throw new HttpError(413, '마지막 저장 뒤로 너무 오래 지나 저장할 수 없어요.');
  const r = scoreSession(await loadRom(), log, ck);
  if (r.credits !== b?.claim?.credits || (b.claim.hash !== undefined && r.hash !== b.claim.hash))
    throw new HttpError(409, '서버에서 다시 돌려 본 결과가 게임과 달라서 저장하지 않았어요.');

  const newSession = fromLast && !(sameSession && Number(row!.sess_frames) > 0 && log.frames >= Number(row!.sess_frames));
  const prevFrames = row ? Number(row.play_frames) - (newSession ? 0 : Number(row.sess_frames)) : 0;
  const peak = Math.max(row ? Number(row.peak) : 0, r.score);
  const endJson = JSON.stringify(r.end);
  await db.query(
    `insert into s88_boards (user_id, base_hash, sess_frames, last, last_hash, credits, keyed_in, net, peak, play_frames, ck, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
     on conflict (user_id) do update set base_hash = excluded.base_hash, sess_frames = excluded.sess_frames, last = excluded.last,
       last_hash = excluded.last_hash, credits = excluded.credits, keyed_in = excluded.keyed_in, net = excluded.net,
       peak = excluded.peak, play_frames = excluded.play_frames, ck = excluded.ck, updated_at = now()`,
    [user.id, sh, r.frames, endJson, snapHash(r.end), r.credits, r.keyedIn, r.net, peak, prevFrames + r.frames, JSON.stringify(r.state)]);
  const [k] = await db.query<{rank: string}>(`select count(*) + 1 as rank from s88_boards where peak > $1`, [peak]);
  return {credits: r.credits, net: r.net, peak, rank: Number(k.rank)};
}

/** The ranking: each player's best verified winnings (credits won minus credits keyed in). */
export async function boardRanking(me: User | null, top = 50) {
  const db = await getDb();
  const rows = await db.query<{user_id: string; name: string; peak: number; credits: number}>(
    `select b.user_id, u.name, b.peak, b.credits from s88_boards b join s88_users u on u.id = b.user_id
     where b.peak > 0 order by b.peak desc, b.updated_at asc limit $1`, [top]);
  const list = rows.map((r, i) => ({rank: i + 1, name: r.name, score: Number(r.peak), credits: Number(r.credits), me: me != null && Number(r.user_id) === me.id}));
  let mine = null;
  if (me) {
    const [m] = await db.query<{peak: number; credits: number; net: number}>(`select peak, credits, net from s88_boards where user_id = $1`, [me.id]);
    if (m) {
      const [k] = await db.query<{rank: string}>(`select count(*) + 1 as rank from s88_boards where peak > $1`, [m.peak]);
      mine = {score: Number(m.peak), credits: Number(m.credits), net: Number(m.net), rank: Number(m.peak) > 0 ? Number(k.rank) : null};
    }
  }
  return {top: list, mine};
}
