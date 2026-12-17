/* Reading the user's own original board data. Nothing from the board is stored in this project. */

export const PARTS = [
  'am27c512.u02', 'amic_a277308-90.u07', 'mx_28f1000ppc.u43',
  ...Array.from({length: 7}, (_, i) => '88-s' + (i + 1) + '.bin'),
] as const;
export const SIZES = [65536, 131072, 131072, 256, 256, 256, 256, 256, 256, 256];

export type RomSet = Record<string, Uint8Array>;

/** MAME-style seoul88.zip */
export async function parseZip(b: Uint8Array): Promise<RomSet> {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 1e6) throw Error('seoul88.zip 파일이 아니에요.');
  let e = b.length - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('ZIP 파일을 읽지 못했어요.');
  let p = d.getUint32(e + 16, true);
  const res: RomSet = {};
  for (let j = 0; j < d.getUint16(e + 10, true); j++) {
    if (d.getUint32(p, true) !== 0x02014b50) throw Error('ZIP 목록이 손상됐어요.');
    const n = d.getUint16(p + 28, true);
    const name = new TextDecoder().decode(b.slice(p + 46, p + 46 + n)).split('/').pop() ?? '';
    const k = (PARTS as readonly string[]).indexOf(name);
    if (k >= 0) {
      const off = d.getUint32(p + 42, true), len = d.getUint32(p + 20, true), method = d.getUint16(p + 10, true);
      if (d.getUint32(p + 24, true) !== SIZES[k] || ![0, 8].includes(method)) throw Error('seoul88 원본 ZIP 형식이 아니에요.');
      const st = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true), raw = b.slice(st, st + len);
      res[name] = method === 0 ? raw
        : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return res;
}

/** An HTML page that carries the board data as `const gameData={...}` (base64 per part) */
export function parseGameDataHtml(text: string): RomSet {
  const m = text.match(/const gameData=(\{[\s\S]*?\});/);
  if (!m) throw Error('이 HTML에서 원본 데이터를 찾지 못했어요.');
  const o = JSON.parse(m[1]) as Record<string, unknown>, res: RomSet = {};
  for (const n of PARTS) { const v = o[n]; if (typeof v === 'string') res[n] = Uint8Array.from(atob(v), c => c.charCodeAt(0)); }
  return res;
}

export function checkRom(r: RomSet): RomSet {
  PARTS.forEach((n, i) => { if (!r[n] || r[n].length !== SIZES[i]) throw Error('원본 데이터가 빠져 있거나 크기가 달라요: ' + n); });
  return r;
}

/** Either kind of file, by content */
export async function parseRomFile(bytes: Uint8Array): Promise<RomSet> {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  return checkRom(zip ? await parseZip(bytes) : parseGameDataHtml(new TextDecoder().decode(bytes)));
}
