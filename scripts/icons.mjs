// Generates the app icons procedurally (no image assets, no dependencies):
// a golden hundred-square on a deep green tile. PNGs are encoded by hand
// with node:zlib. Run with `npm run icons`; the output is committed.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/icons/', import.meta.url));
mkdirSync(out, { recursive: true });

const BG = [0x1f, 0x4e, 0x47];
const GOLD = [0xe0, 0xa5, 0x26];
const LIGHT = [0xfb, 0xe6, 0xb5];
const DARK = [0x81, 0x5f, 0x16];

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Colour of a point (unit square coords) — `square` = fraction of the tile the grid covers. */
function sample(u, v, square) {
  const start = (1 - square) / 2;
  const pitch = square / 10;
  const gx = (u - start) / pitch;
  const gy = (v - start) / pitch;
  if (gx < 0 || gy < 0 || gx >= 10 || gy >= 10) return BG;
  const fx = gx - Math.floor(gx) - 0.5;
  const fy = gy - Math.floor(gy) - 0.5;
  const d = Math.hypot(fx, fy);
  if (d > 0.47) return Math.abs(fy) < 0.05 ? DARK : BG; // the wire between beads
  const hl = Math.hypot(fx + 0.17, fy + 0.2) / 0.62;
  return hl < 0.42 ? mixc(LIGHT, GOLD, hl / 0.42) : mixc(GOLD, DARK, Math.min(1, (hl - 0.42) / 0.75));
}

function render(size, square) {
  const buf = Buffer.alloc(size * size * 4);
  const ss = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < ss; j++) {
        for (let i = 0; i < ss; i++) {
          const c = sample((x + (i + 0.5) / ss) / size, (y + (j + 0.5) / ss) / size, square);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const o = (y * size + x) * 4;
      buf[o] = Math.round(r / ss / ss);
      buf[o + 1] = Math.round(g / ss / ss);
      buf[o + 2] = Math.round(b / ss / ss);
      buf[o + 3] = 255;
    }
  }
  return png(size, buf);
}

writeFileSync(out + 'apple-touch-icon.png', render(180, 0.72));
writeFileSync(out + 'icon-192.png', render(192, 0.72));
writeFileSync(out + 'icon-512.png', render(512, 0.72));
writeFileSync(out + 'icon-maskable-512.png', render(512, 0.56)); // inside the maskable safe zone

// SVG favicon with the same design
let beads = '';
for (let r = 0; r < 10; r++) {
  beads += `<line x1="15" y1="${18 + r * 7.2}" x2="85" y2="${18 + r * 7.2}" stroke="#815f16" stroke-width="0.8"/>`;
  for (let c = 0; c < 10; c++) beads += `<circle cx="${17.6 + c * 7.2}" cy="${18 + r * 7.2}" r="3.4" fill="url(#g)"/>`;
}
writeFileSync(
  out + 'icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx=".33" cy=".3" r=".75"><stop offset="0" stop-color="#fbe6b5"/><stop offset=".45" stop-color="#e0a526"/><stop offset="1" stop-color="#815f16"/></radialGradient></defs><rect width="100" height="100" rx="22" fill="#1f4e47"/>${beads}</svg>\n`,
);
console.log('icons written to public/icons/');
