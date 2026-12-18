import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const rCorner = size * 0.23;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter None

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Signed distance to rounded rectangle [0.05..0.95]
      const pad = size * 0.04;
      const half = size * 0.5 - pad;
      const dx = Math.max(Math.abs(x + 0.5 - size * 0.5) - (half - rCorner), 0);
      const dy = Math.max(Math.abs(y + 0.5 - size * 0.5) - (half - rCorner), 0);
      const dist = Math.hypot(dx, dy) - rCorner;

      if (dist > 0.8) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const alpha = dist > -0.8 ? Math.round(((0.8 - dist) / 1.6) * 255) : 255;

      // Indigo -> Violet diagonal gradient
      const t = (nx * 0.55 + ny * 0.45);
      let r = Math.round(79 + (124 - 79) * t);
      let g = Math.round(70 + (58 - 70) * t);
      let b = Math.round(229 + (237 - 229) * t);

      // Draw a crisp white bookmark + highlight lines icon in the center
      const inBookmarkX = nx >= 0.28 && nx <= 0.72;
      const inBookmarkTop = ny >= 0.20;
      const notchBottom = 0.80 - Math.abs(nx - 0.5) * 0.58;
      const inBookmark = inBookmarkX && inBookmarkTop && ny <= notchBottom;

      // Cutout highlight lines inside bookmark
      const line1 = nx >= 0.36 && nx <= 0.64 && ny >= 0.33 && ny <= 0.39;
      const line2 = nx >= 0.36 && nx <= 0.57 && ny >= 0.46 && ny <= 0.52;

      if (inBookmark && !line1 && !line2) {
        r = 255;
        g = 255;
        b = 255;
      } else if (line1 || line2) {
        // Warm amber highlight accent
        r = 251;
        g = 191;
        b = 36;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = alpha;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), createIconPng(size));
}
console.log('Generated extension PNG icons (16, 32, 48, 128).');
