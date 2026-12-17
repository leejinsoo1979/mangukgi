/* Plays a scripted session on a recording board, then replays its log on a fresh board and checks that both end
   in exactly the same state. Needs your own board data (not in this project):
   S88_ROM=<seoul88.zip or HTML> npm run selftest */
import {readFileSync} from 'node:fs';
import {parseRomFile, PARTS} from '../src/emu/rom';
import {Seoul88, replay, ramHash, scoreSession, type InputKey} from '../src/emu/seoul88';

const path = process.env.S88_ROM ?? process.argv[2];
if (!path) { console.log('S88_ROM이 없어 건너뜀 (원본 파일 경로를 주면 실행돼요)'); process.exit(0); }
const program = (await parseRomFile(new Uint8Array(readFileSync(path))))[PARTS[0]];

const live = new Seoul88(program, {arcade: true, record: true});
const run = (n: number) => { for (let i = 0; i < n; i++) live.step(); };
const tap = (k: InputKey, hold = 6) => { live.set(k, true); run(hold); live.set(k, false); run(6); };
const credit = () => live.credits;

run(100); tap('coin', 9); run(60);
let rnd = 12345; const r = () => (rnd = (rnd * 1103515245 + 12345) >>> 0) / 2 ** 32;
for (let g = 0; g < 40; g++) {
  if (credit() < 100) tap('coin', 9);
  for (let i = 0; i < 10; i++) tap('bet');
  tap('start'); run(30 + (r() * 40 | 0));
  if (r() < .5) live.stopReels();               // early stop, as the START button does while spinning
  run(400);
  if (live.mem[0xf2ea] === 4) { if (r() < .6) tap(r() < .5 ? 'h1' : 'h3'); tap('start'); run(420); }
  if (live.mem[0xf8a5] | live.mem[0xf8a6] | live.mem[0xf8a7]) {
    if (r() < .5) { tap('double'); run(90); tap(r() < .5 ? 'big' : 'small'); run(200); }
    tap('take'); run(400);
  }
}

const again = replay(program, live.log!);
const a = {frames: live.frame, credits: live.credits, hash: ramHash(live)};
const b = {frames: again.frame, credits: again.credits, hash: ramHash(again)};
const sc = scoreSession(program, live.log!);
const ok = a.frames === b.frames && a.credits === b.credits && a.hash === b.hash && sc.hash === a.hash && live.keyedIn === sc.keyedIn;
console.log(JSON.stringify({live: a, replay: b, score: sc.score, keyedIn: sc.keyedIn, net: live.net, ports: live.log!.ports.length, stops: live.log!.stops.length, ok}));
process.exit(ok ? 0 : 1);
