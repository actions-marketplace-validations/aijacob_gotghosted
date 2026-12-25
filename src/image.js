// Reads the small PNG screenshots Chrome hands over and compares them block by
// block. Only what Chrome produces is supported: 8 bit RGB or RGBA, no interlacing.
import { inflateSync } from 'node:zlib';

const MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function readPng(buffer) {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(MAGIC)) throw new Error('not a PNG');
  let at = 8;
  let head = null;
  const parts = [];
  while (at + 8 <= buffer.length) {
    const size = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    if (at + 12 + size > buffer.length) throw new Error('cut-off PNG');
    const data = buffer.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') head = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], lace: data[12] };
    if (type === 'IDAT') parts.push(data);
    if (type === 'IEND') break;
    at += 12 + size;
  }
  if (!head || head.depth !== 8 || ![2, 6].includes(head.color) || head.lace) throw new Error('unsupported PNG');
  const { width, height } = head;
  if (!width || !height || width * height > 40e6) throw new Error('PNG too large');
  const bpp = head.color === 6 ? 4 : 3;
  const line = width * bpp;
  const raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (line + 1) * height });
  if (raw.length < (line + 1) * height) throw new Error('cut-off PNG');
  const px = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    const src = y * (line + 1) + 1;
    const dst = y * line;
    for (let x = 0; x < line; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0;
      const b = y ? px[dst + x - line] : 0;
      const c = y && x >= bpp ? px[dst + x - line - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[dst + x] = (raw[src + x] + add) & 255;
    }
  }
  return { width, height, bpp, px };
}

const SIZE = 8;

/** Average colour and busyness of every 8x8 block. */
export function blocks(image) {
  const { width, height, bpp, px } = image;
  const cols = Math.ceil(width / SIZE);
  const rows = Math.ceil(height / SIZE);
  const out = new Float32Array(cols * rows * 4);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let n = 0; let R = 0; let G = 0; let B = 0; let lo = 255; let hi = 0;
    for (let y = r * SIZE; y < Math.min(height, (r + 1) * SIZE); y++) for (let x = c * SIZE; x < Math.min(width, (c + 1) * SIZE); x++) {
      const i = (y * width + x) * bpp;
      R += px[i]; G += px[i + 1]; B += px[i + 2]; n++;
      const l = (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
      if (l < lo) lo = l;
      if (l > hi) hi = l;
    }
    out.set([R / n, G / n, B / n, hi - lo], (r * cols + c) * 4);
  }
  return { cols, rows, data: out };
}

/** Share of the picture that is not just flat background, from 0 to 1. */
export function ink(grid) {
  const { data } = grid;
  const count = data.length / 4;
  // The most common flat colour is the background.
  const tally = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 6) continue;
    const key = `${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`;
    tally.set(key, (tally.get(key) || 0) + 1);
  }
  const back = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
  let busy = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 6 || `${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}` !== back) busy++;
  }
  return busy / count;
}

const differs = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36 || Math.abs(a[i + 3] - b[i + 3]) > 48;

/** Blocks that change between two normal visits: carousels, videos, clocks. */
export function restless(a, b) {
  const out = new Uint8Array(a.data.length / 4);
  if (a.cols !== b.cols || a.rows !== b.rows) return out;
  for (let i = 0; i < out.length; i++) if (differs(a.data, b.data, i * 4)) out[i] = 1;
  return out;
}

/** Share of blocks that look different, leaving out the restless ones. */
export function changed(a, b, ignore) {
  if (!a || !b || a.cols !== b.cols || a.rows !== b.rows) return 1;
  let n = 0; let d = 0;
  for (let i = 0; i < a.data.length / 4; i++) {
    if (ignore?.[i]) continue;
    n++;
    if (differs(a.data, b.data, i * 4)) d++;
  }
  return n ? d / n : 0;
}
