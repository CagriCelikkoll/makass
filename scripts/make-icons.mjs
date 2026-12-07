import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, crc]);
}

const table = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return crc ^ 0xffffffff;
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const margin = Math.round(size * 0.22);
  const thickness = Math.max(8, Math.round(size * 0.08));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x += 1) {
      const on = letterM(x, y, size, margin, thickness);
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      const color = on ? 250 : 23;
      raw[offset] = color;
      raw[offset + 1] = color;
      raw[offset + 2] = color;
      raw[offset + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function letterM(x, y, size, margin, thickness) {
  const top = margin;
  const bottom = size - margin;
  const left = margin;
  const right = size - margin;
  const mid = size / 2;
  if (y < top || y > bottom || x < left || x > right) return false;
  if (x <= left + thickness || x >= right - thickness) return true;
  const progress = (y - top) / (bottom - top);
  const valley = left + (mid - left) * progress;
  const valleyRight = right - (right - mid) * progress;
  return Math.abs(x - valley) <= thickness / 1.4 || Math.abs(x - valleyRight) <= thickness / 1.4;
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192));
writeFileSync("public/icons/icon-512.png", png(512));
