#!/usr/bin/env node
// Draws the Signal mark with signed-distance fields and writes PNG/ICO files
// without any native image dependency. Run with `node scripts/generate-icons.mjs`.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const NAVY = [0x17, 0x30, 0x47];
const TEAL = [0x18, 0x7d, 0x78];
const CREAM = [0xf7, 0xf5, 0xef];
const AMBER = [0xe9, 0xb4, 0x4c];

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (edge, distance) => clamp(0.5 - distance / edge);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function sdRoundRect(x, y, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(x - cx) - halfW + r;
  const qy = Math.abs(y - cy) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Returns [r,g,b,a] in 0..255 for a point in 512x512 design coordinates. */
function shade(x, y) {
  // Start transparent; rounded-square app tile.
  let rgb = [0, 0, 0];
  let alpha = 0;
  const tile = sdRoundRect(x, y, 256, 256, 256, 256, 112);
  const tileA = smooth(1.2, tile);
  if (tileA <= 0) return [0, 0, 0, 0];
  rgb = mix(rgb, NAVY, tileA);
  alpha = tileA;

  const paint = (distance, edge, color) => {
    const a = smooth(edge, distance);
    if (a <= 0) return;
    rgb = mix(rgb, color, a);
    alpha = alpha + a * (1 - alpha);
  };
  const clipToTile = (a) => Math.min(a, tileA);

  // Teal sun/circle.
  paint(clipToTile(smooth(1.3, Math.hypot(x - 256, y - 272) - 148)), 1.3, TEAL);

  // Cream bell body: rounded rect from x 144..368, y 166..398, plus dome above y 272.
  const bellRect = sdRoundRect(x, y, 256, 314, 112, 84, 40);
  const dome = Math.max(Math.hypot(x - 256, y - 266) - 108, y - 266);
  const bell = Math.min(bellRect, dome);
  paint(clipToTile(smooth(1.3, bell)), 1.3, CREAM);

  // Amber signal light and navy centre.
  paint(clipToTile(smooth(1.3, Math.hypot(x - 256, y - 270) - 54)), 1.3, AMBER);
  paint(clipToTile(smooth(1.3, Math.hypot(x - 256, y - 270) - 24)), 1.3, NAVY);

  // Two signal arcs above the bell, clipped to the tile.
  const arc1 = Math.min(
    Math.abs(Math.hypot(x - 256, y - 222) - 126),
  );
  const arc1Mask = arc1 - 11;
  paint(clipToTile(smooth(1.3, arc1Mask) * (y < 100 ? 0 : 1)), 1.3, CREAM);
  const arc2 = Math.abs(Math.hypot(x - 256, y - 222) - 84) - 11;
  paint(clipToTile(smooth(1.3, arc2) * (y < 146 ? 0 : 1)), 1.3, CREAM);

  // Soft lower rim to echo the ring in the SVG mark.
  const ringDist = Math.abs(Math.hypot(x - 256, y - 272) - 148) - 4;
  const ringA = smooth(1.2, ringDist) * 0.0;
  void ringA;

  return [Math.round(clamp(rgb[0], 0, 255)), Math.round(clamp(rgb[1], 0, 255)), Math.round(clamp(rgb[2], 0, 255)), Math.round(clamp(alpha, 0, 1) * 255)];
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typed = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

function renderRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const samples = size <= 64 ? 4 : 2;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const x = (px + (sx + 0.5) / samples) / scale;
          const y = (py + (sy + 0.5) / samples) / scale;
          const c = shade(x, y);
          const ca = c[3] / 255;
          r += c[0] * ca;
          g += c[1] * ca;
          b += c[2] * ca;
          a += ca;
        }
      }
      const n = samples * samples;
      const alpha = a / n;
      const offset = (py * size + px) * 4;
      if (a > 0) {
        rgba[offset] = Math.round(r / a);
        rgba[offset + 1] = Math.round(g / a);
        rgba[offset + 2] = Math.round(b / a);
      }
      rgba[offset + 3] = Math.round(alpha * 255);
    }
  }
  return rgba;
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(6 + 16, 12);
  return Buffer.concat([header, entry, png]);
}

function writePng(path, size) {
  const png = encodePng(size, size, renderRgba(size));
  mkdirSync(resolve(path, '..'), { recursive: true });
  writeFileSync(path, png);
  return png;
}

mkdirSync(join(ROOT, 'public', 'icons'), { recursive: true });
mkdirSync(join(ROOT, 'build'), { recursive: true });
writePng(join(ROOT, 'public', 'icons', 'icon-192.png'), 192);
writePng(join(ROOT, 'public', 'icons', 'icon-512.png'), 512);
writePng(join(ROOT, 'build', 'icon.png'), 512);
const icoPng = encodePng(256, 256, renderRgba(256));
writeFileSync(join(ROOT, 'build', 'icon.ico'), encodeIco(icoPng, 256));
console.log('Wrote public/icons/icon-192.png, public/icons/icon-512.png, build/icon.png, build/icon.ico');
