/* The Seoul 88 Fever board: Z80 CPU, RAM, I/O ports. No DOM here, so the browser and the server run the same code. */
import Z80, {type Z80Cpu} from './z80.js';

/** DIP read at I/O 0x1F: bits 6+7 on = max bet 60, as on the machine in the reference video. */
export const DIP_1F = 0x3f;

/** Inputs found on the board: [port, bit], active low. */
export const IN = {
  coin: [16, 6], bet: [0, 5], start: [0, 7], take: [0, 4], double: [0, 3], small: [0, 0], big: [0, 1], pay: [0, 6],
  h1: [2, 6], h2: [2, 5], h3: [2, 4], h4: [16, 1], h5: [16, 0],
} as const satisfies Record<string, readonly [number, number]>;
export type InputKey = keyof typeof IN;

/** The input ports the game reads; a play log records them frame by frame. */
export const REC_PORTS = [0, 2, 16] as const;

/** BCD byte -> number */
export const bcd = (v: number) => parseInt(v.toString(16), 10) || 0;

export interface BoardOptions {
  /** Settings of a cabinet out in an arcade: double-up difficulty NORMAL and books that have taken money. */
  arcade?: boolean;
  /** Keep a play log (inputs per frame) that the server can replay. */
  record?: boolean;
}

/** Everything needed to replay a session on the server. */
export interface PlayLog {
  v: 1;
  /** frames run */
  frames: number;
  /** [frame, port0, port2, port16] whenever one of them changed before that frame */
  ports: [number, number, number, number][];
  /** frames at which START stopped the reels early */
  stops: number[];
}

/* This board has DIPSW5 baked in as the constant 0xE6 (W-UP VERY DIFFICULT, W-UP LIMIT NONE) at these two places.
   0x6E is W-UP NORMAL with W-UP LIMIT 6TIMES, the same as flipping switches 4 and 7-8 of DIPSW5 on a real board:
   the double-up game ends after six wins in a row and the score is paid out. */
const WUP_AT = [0x1261, 0x1880], WUP_ROM = 0xe6, WUP_ARCADE = 0x6e;
/** House rule of this game: the sixth double-up win in a row pays 128 times the score it started from (the board pays 64). */
export const JACKPOT_WINS = 6;
/* A wiped board has taken no money, so its payout pool (0xF8C3, worked out on every HOLD start as 50% of the money
   keyed in minus the credits held) stays 0 and it loses every double-up on purpose. A cabinet that has been running
   in an arcade has 1,000,000 credits keyed in (0xF815) and the pool the board itself works out from that. */
const BOOKS_AT = 100, SEED_KEYIN = 1_000_000;
const bcd6 = (m: Uint8Array, a: number) => parseInt(Array.from(m.slice(a, a + 6), v => v.toString(16).padStart(2, '0')).join(''), 10) || 0;

export class Seoul88 {
  readonly mem = new Uint8Array(65536);
  readonly audioRAM = new Uint8Array(4096);
  readonly port = new Uint8Array(256).fill(255);
  bank = 0;
  /** sound chip writes during the last frame: [cycle, chip, value] */
  writes: [number, number, number][] = [];
  cyc = 0;
  frame = 0;
  readonly cpu: Z80Cpu;
  readonly arcade: boolean;
  log: PlayLog | null;
  private last = [-1, -1, -1];
  private seeded = 0;
  /** best net winnings so far, sampled exactly as scoreSession() does (recording boards only) */
  peakNet = 0;
  /** double-up wins in a row in the current double-up game, and the frame of the last 128x jackpot */
  dblWins = 0;
  jackpotAt = -1;
  private stable = 0;
  private lastWin = -1;

  constructor(program: Uint8Array, opts: BoardOptions = {}) {
    this.mem.set(program);
    this.port[0x1f] = DIP_1F;
    this.arcade = !!opts.arcade;
    this.log = opts.record ? {v: 1, frames: 0, ports: [], stops: []} : null;
    if (this.arcade && WUP_AT.every(a => this.mem[a] === WUP_ROM)) WUP_AT.forEach(a => this.mem[a] = WUP_ARCADE);
    this.cpu = Z80({
      mem_read: a => { a &= 65535; return this.bank === 7 && a >= 0xc000 && a < 0xd000 ? this.audioRAM[a - 0xc000] : this.mem[a]; },
      mem_write: (a, v) => { a &= 65535; if (this.bank === 7 && a >= 0xc000 && a < 0xd000) this.audioRAM[a - 0xc000] = v; else if (a >= 0xc000) this.mem[a] = v; },
      io_read: p => this.port[p & 255],
      io_write: (p, v) => { p &= 255; if (p === 255) this.bank = v; if (this.bank === 7 && p >= 188 && p <= 191) this.writes.push([this.cyc, p - 188, v]); },
    });
  }

  /** Press (true) or release one board input. */
  set(key: InputKey, down: boolean) {
    const [p, b] = IN[key];
    if (down) this.port[p] &= ~(1 << b); else this.port[p] |= 1 << b;
  }

  /** Run one video frame (1/60 s). */
  step() {
    if (this.arcade && this.frame === BOOKS_AT) this.seedBooks();
    if (this.log) {
      const [a, b, c] = REC_PORTS.map(p => this.port[p]);
      if (a !== this.last[0] || b !== this.last[1] || c !== this.last[2]) { this.log.ports.push([this.frame, a, b, c]); this.last = [a, b, c]; }
    }
    this.writes = []; this.cyc = 0;
    this.cpu.interrupt(false, 255);
    let n = 0;
    while (this.cyc < 100000 && n++ < 40000) this.cyc += this.cpu.run_instruction();
    this.frame++;
    if (this.arcade) this.watchDouble();
    if (this.log) { this.log.frames = this.frame; if (this.frame % 6 === 0) { const n = this.net; if (n > this.peakNet) this.peakNet = n; } }
  }

  /** START while the reels spin: bring each spinning reel's stop counter close, so it slows to a stop soon.
   *  Not too close, or the board redraws the result and a flag visibly changes as it stops. */
  stopReels() {
    if (this.log) this.log.stops.push(this.frame);
    let k = 0;
    for (let i = 0; i < 5; i++) { const v = this.mem[0xf20a + i]; if (v) { this.mem[0xf20a + i] = Math.min(v, 6 + k * 2); k++; } }
  }

  /* A double-up win shows as the score jumping, from one frame to the next, to exactly twice the value it had been
     resting at. The resting value is taken only once the score has held still for a frame, so a value caught halfway
     through being written never counts. The jackpot is added on that same frame, before the board starts paying out. */
  private watchDouble() {
    const st = this.mem[0xf2ea], w = this.win;
    if (st !== 10 && st !== 11) { this.dblWins = 0; this.stable = 0; this.lastWin = w; return; }
    if (w !== this.lastWin) {
      if (this.stable > 0 && w === this.stable * 2) {
        if (++this.dblWins === JACKPOT_WINS) { this.win = w * 2; this.jackpotAt = this.frame; }
        this.stable = this.win;
      }
    } else if (w !== this.stable) this.stable = w;
    if (w === 0) { this.dblWins = 0; this.stable = 0; }
    this.lastWin = this.win;
  }

  /** the score on the table (0xF8A5, 6 BCD digits) */
  get win() { return parseInt(Array.from(this.mem.slice(0xf8a5, 0xf8a8), v => v.toString(16).padStart(2, '0')).join(''), 10) || 0; }
  set win(v: number) { const d = String(Math.min(999999, v)).padStart(6, '0'); for (let i = 0; i < 3; i++) this.mem[0xf8a5 + i] = parseInt(d.slice(i * 2, i * 2 + 2), 16); }

  private seedBooks() {
    const zero = (a: number) => this.mem.slice(a, a + 6).every(v => !v);
    if (!zero(0xf815)) return;
    this.seeded = SEED_KEYIN;
    [0, 0, 1, 0, 0, 0].forEach((v, i) => this.mem[0xf815 + i] = v);
    if (zero(0xf8c0)) [0, 0, 0, 0x49, 0x70, 0].forEach((v, i) => this.mem[0xf8c0 + i] = v);
  }

  get credits() { const m = this.mem; return parseInt((m[0xf800] * 65536 + m[0xf801] * 256 + m[0xf802]).toString(16), 10) || 0; }
  get bet() { return bcd(this.mem[0xf8a1]); }
  /** Credits keyed in this session (the +100 button), without the arcade books seeded at power-on. */
  get keyedIn() { return bcd6(this.mem, 0xf815) - this.seeded; }
  /** What the player has won so far: credits held minus credits keyed in. Free +100 credits never raise it. */
  get net() { return this.credits - this.keyedIn; }
}

/** Run a recorded session again from power-on. Same board code, same inputs, same frames: same result. */
export function replay(program: Uint8Array, log: PlayLog, onFrame?: (m: Seoul88) => void): Seoul88 {
  const m = new Seoul88(program, {arcade: true});
  let pi = 0, si = 0;
  while (m.frame < log.frames) {
    while (pi < log.ports.length && log.ports[pi][0] === m.frame) {
      const [, a, b, c] = log.ports[pi++]; m.port[0] = a; m.port[2] = b; m.port[16] = c;
    }
    while (si < log.stops.length && log.stops[si] === m.frame) { si++; m.stopReels(); }
    m.step();
    onFrame?.(m);
  }
  return m;
}

/** The score this board's own session claims, to send with its log. */
export function claimOf(m: Seoul88) { return {score: Math.max(m.peakNet, m.net), credits: m.credits, hash: ramHash(m)}; }

/** Ranking score of a session: the best net winnings it reached at any moment, worked out by replaying it. */
export function scoreSession(program: Uint8Array, log: PlayLog) {
  let best = 0;
  const m = replay(program, log, b => { if (b.frame % 6 === 0) { const n = b.net; if (n > best) best = n; } });
  best = Math.max(best, m.net);
  return {score: best, credits: m.credits, keyedIn: m.keyedIn, frames: m.frame, hash: ramHash(m)};
}

/** A short fingerprint of the board's whole RAM, to compare two runs. */
export function ramHash(m: Seoul88): string {
  let h = 0x811c9dc5;
  for (let i = 0xc000; i < 0x10000; i++) { h ^= m.mem[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
