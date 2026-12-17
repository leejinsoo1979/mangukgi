/* Check a recorded session the way the server will: replay its inputs on a fresh board and compare.
   Usage: npm run replay -- <your board data: seoul88.zip or HTML> <session.json>
   session.json is what the game exports: {log, claim: {score, credits, hash}}. */
import {readFileSync} from 'node:fs';
import {parseRomFile, PARTS} from '../src/emu/rom';
import {scoreSession, type PlayLog} from '../src/emu/seoul88';

const [romPath, sessionPath] = process.argv.slice(2);
if (!romPath || !sessionPath) { console.error('사용법: npm run replay -- <원본 파일> <세션 JSON>'); process.exit(2); }

const rom = await parseRomFile(new Uint8Array(readFileSync(romPath)));
const session = JSON.parse(readFileSync(sessionPath, 'utf8')) as {log: PlayLog; claim?: {score: number; credits: number; hash: string}};
const t = performance.now();
const r = scoreSession(rom[PARTS[0]], session.log);
const ms = performance.now() - t, c = session.claim;
const ok = !c || (c.score === r.score && c.credits === r.credits && c.hash === r.hash);
console.log(JSON.stringify({...r, claimed: c ?? null, ok, ms: Math.round(ms)}));
process.exit(ok ? 0 : 1);
