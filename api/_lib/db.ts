/* Database: Neon Postgres in production (DATABASE_URL, set by Vercel's Neon integration), PGlite in local tests. */
import {neon} from '@neondatabase/serverless';
import {HttpError} from './http.js';

export interface Db { query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>; }

let db: Db | null = null;
let ready: Promise<void> | null = null;

/** Tests hand in their own database. */
export function useDb(d: Db) { db = d; ready = null; }

export async function getDb(): Promise<Db> {
  if (!db) {
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!url) throw new HttpError(503, '랭킹 DB가 아직 연결되지 않았어요.');
    const sql = neon(url);
    db = {query: async <T>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[]};
  }
  ready ??= migrate(db);
  await ready;
  return db;
}

const SCHEMA = [
  `create table if not exists s88_users (
     id bigserial primary key, provider text not null, provider_id text not null, name text not null,
     created_at timestamptz not null default now(), unique (provider, provider_id))`,
  /* the operator's own board program, for replaying sessions; never sent to players */
  `create table if not exists s88_rom (id int primary key, program text not null, uploaded_at timestamptz not null default now())`,
  `create table if not exists s88_runs (
     id bigserial primary key, user_id bigint not null references s88_users(id), score int not null, credits int not null,
     keyed_in int not null, frames int not null, hash text not null, created_at timestamptz not null default now(),
     unique (user_id, hash))`,
  `create index if not exists s88_runs_score on s88_runs (score desc, created_at)`,
  /* all parts, for the owner's own devices only */
  `alter table s88_rom add column if not exists parts text`,
  /* secrets the server makes for itself, so nothing has to be typed into the Vercel settings */
  `create table if not exists s88_config (key text primary key, value text not null)`,
  /* each player's own cabinet: the memory a session started from (base), where the last verified save left it (last) */
  `create table if not exists s88_boards (
     user_id bigint primary key references s88_users(id), base_hash text not null, base text, sess_frames int not null default 0,
     last text not null, last_hash text not null, credits int not null, keyed_in int not null, net int not null, peak int not null,
     play_frames bigint not null default 0, updated_at timestamptz not null default now())`,
  `create index if not exists s88_boards_peak on s88_boards (peak desc, updated_at)`,
  /* the whole board at the last save of the session in progress, so the next save replays only what came after */
  `alter table s88_boards add column if not exists ck text`,
  /* the device that switched the account's board on last; only it may save (a newer login takes over, like a game portal) */
  `alter table s88_users add column if not exists board_lease text`,
];

async function migrate(d: Db) { for (const q of SCHEMA) await d.query(q); }

/** A value kept in s88_config; with make(), created once if it is missing. */
export async function config(key: string, make?: () => string): Promise<string | null> {
  const db = await getDb();
  if (make) await db.query(`insert into s88_config (key, value) values ($1, $2) on conflict (key) do nothing`, [key, make()]);
  const [r] = await db.query<{value: string}>(`select value from s88_config where key = $1`, [key]);
  return r?.value ?? null;
}
