/* Check a recorded session the way the server will: replay its inputs on a fresh board and compare.
   Usage: npm run replay -- <your board data: seoul88.zip or HTML> <session.json>
   session.json is what the game exports: {log, credits}. */
import {readFileSync} from 'node:fs';
import {parseRomFile, PARTS} from '../src/emu/rom';
import {replay, ramHash, type PlayLog} from '../src/emu/seoul88';

const [romPath, sessionPath] = process.argv.slice(2);
if (!romPath || !sessionPath) { console.error('사용법: npm run replay -- <원본 파일> <세션 JSON>'); process.exit(2); }

const rom = await parseRomFile(new Uint8Array(readFileSync(romPath)));
const session = JSON.parse(readFileSync(sessionPath, 'utf8')) as {log: PlayLog; credits?: number; hash?: string};
const t = performance.now();
const m = replay(rom[PARTS[0]], session.log);
const ms = performance.now() - t;
const ok = (session.credits === undefined || session.credits === m.credits) && (session.hash === undefined || session.hash === ramHash(m));
console.log(JSON.stringify({frames: m.frame, credits: m.credits, claimed: session.credits ?? null, hash: ramHash(m), ok, ms: Math.round(ms)}));
process.exit(ok ? 0 : 1);
