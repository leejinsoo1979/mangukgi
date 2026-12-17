/* Local stand-in for Vercel: serves dist/ and the api/ handlers with an in-memory database.
   S88_ROM=<your board data> npx tsx tools/devserver.ts [port]
   /api/dev-login?name=... logs in a test player (only here, never deployed). */
import {createServer} from 'node:http';
import {readFileSync, existsSync} from 'node:fs';
import {join, extname} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {parseRomFile} from '../src/emu/rom';

process.env.SESSION_SECRET ??= 'dev-secret-dev-secret-dev-secret-0001';
process.env.ADMIN_TOKEN ??= 'dev-admin-token-0001';
process.env.KAKAO_CLIENT_ID ??= 'dev-kakao';

const {useDb, getDb} = await import('../api/_lib/db.js');
const {sessionCookie} = await import('../api/_lib/session.js');
const {saveRom} = await import('../api/_lib/runs.js');
const routes: Record<string, any> = {
  '/api/auth/me': await import('../api/auth/me.js'),
  '/api/auth/logout': await import('../api/auth/logout.js'),
  '/api/auth/kakao': await import('../api/auth/kakao.js'),
  '/api/rom': await import('../api/rom.js'),
  '/api/runs': await import('../api/runs.js'),
};

const pg = new PGlite();
useDb({query: async (t, p = []) => (await pg.query(t, p as any[])).rows as any[]});
if (process.env.S88_ROM && !process.env.EMPTY) { const set = await parseRomFile(new Uint8Array(readFileSync(process.env.S88_ROM))); await saveRom(process.env.ADMIN_TOKEN!, Object.fromEntries(Object.entries(set).map(([k, v]) => [k, Buffer.from(v).toString('base64')]))); }

const port = Number(process.argv[2] ?? 8790), dist = join(import.meta.dirname, '..', 'dist');
const TYPES: Record<string, string> = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  if (url.pathname === '/api/dev-login') {
    const db = await getDb(), name = url.searchParams.get('name') ?? '테스터';
    const [u] = await db.query<{id: string}>(`insert into s88_users (provider, provider_id, name) values ('dev', $1, $1) on conflict (provider, provider_id) do update set name = excluded.name returning id`, [name]);
    res.writeHead(302, {location: '/login-done.html?login=ok', 'set-cookie': sessionCookie({id: Number(u.id), name}).replace('; Secure', '')}); res.end(); return;
  }
  const mod = routes[url.pathname];
  if (mod) {
    const fn = mod[req.method ?? 'GET'];
    if (!fn) { res.writeHead(405); res.end(); return; }
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r: Response = await fn(new Request(url, {method: req.method, headers: req.headers as any, body: req.method === 'GET' ? undefined : body}));
    const headers: Record<string, string | string[]> = {};
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') headers[k] = v; });
    const sc = r.headers.getSetCookie(); if (sc.length) headers['set-cookie'] = sc.map(c => c.replace('; Secure', ''));
    res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  const file = join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': TYPES[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
}).listen(port, () => console.log(`http://localhost:${port}`));
