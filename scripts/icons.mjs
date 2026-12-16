import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outputDir = join(scriptDir, '..', 'public', 'icons');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const orbRadius = 0.215;
  const ringRadius = 0.32;
  const tickInner = 0.385;
  const tickOuter = 0.45;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size - 0.5;
      const ny = (y + 0.5) / size - 0.5;
      const dist = Math.hypot(nx, ny);
      const vertical = (y + 0.5) / size;
      const halo = Math.exp(-dist * dist * 9) * 0.5;

      let r = mix(4, 12, vertical) + 18 * halo;
      let g = mix(18, 62, vertical) + 78 * halo;
      let b = mix(43, 118, vertical) + 128 * halo;

      const orbEdge = 1 - smoothstep(orbRadius - 0.018, orbRadius + 0.012, dist);
      if (orbEdge > 0) {
        const core = Math.max(0, 1 - dist / orbRadius);
        const orbR = mix(56, 255, Math.pow(core, 1.6));
        const orbG = mix(189, 255, Math.pow(core, 1.1));
        const orbB = mix(248, 255, Math.pow(core, 0.9));
        r = mix(r, orbR, orbEdge);
        g = mix(g, orbG, orbEdge);
        b = mix(b, orbB, orbEdge);
      }

      const ringEdge = 1 - smoothstep(0.012, 0.026, Math.abs(dist - ringRadius));
      if (ringEdge > 0) {
        r = mix(r, 125, ringEdge * 0.85);
        g = mix(g, 211, ringEdge * 0.85);
        b = mix(b, 252, ringEdge * 0.85);
      }

      const tickWidth = 0.018;
      const axisAligned =
        (Math.abs(nx) < tickWidth && Math.abs(ny) > tickInner && Math.abs(ny) < tickOuter) ||
        (Math.abs(ny) < tickWidth && Math.abs(nx) > tickInner && Math.abs(nx) < tickOuter);
      if (axisAligned) {
        r = mix(r, 230, 0.85);
        g = mix(g, 242, 0.85);
        b = mix(b, 255, 0.85);
      }

      const index = (y * size + x) * 4;
      rgba[index] = Math.round(Math.min(255, Math.max(0, r)));
      rgba[index + 1] = Math.round(Math.min(255, Math.max(0, g)));
      rgba[index + 2] = Math.round(Math.min(255, Math.max(0, b)));
      rgba[index + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(outputDir, { recursive: true });
for (const size of [192, 512]) {
  const output = join(outputDir, `icon-${size}.png`);
  writeFileSync(output, drawIcon(size));
  console.log(`wrote ${output}`);
}
