import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '..', 'assets', 'icons');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(buf, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width) return;
  const idx = (y * width + x) * 4;
  if (idx + 3 >= buf.length) return;
  const alpha = a / 255;
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.min(255, Math.round(a + buf[idx + 3] * inv));
}

function insideRoundedRect(px, py, x, y, w, h, r) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const rx = Math.min(r, w / 2);
  const ry = Math.min(r, h / 2);
  const cx = px < x + rx ? x + rx : px > x + w - rx ? x + w - rx : px;
  const cy = py < y + ry ? y + ry : py > y + h - ry ? y + h - ry : py;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= rx * ry;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4, 0);
  const ss = 4; // 4x supersampling for crisp anti-aliased edges

  const pad = size * 0.06;
  const bgSize = size - pad * 2;
  const bgRadius = size * 0.22;

  // Document card geometry (in normalized 0..1 coordinates)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0, accG = 0, accB = 0, accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = x + (sx + 0.5) / ss;
          const py = y + (sy + 0.5) / ss;
          const nx = px / size;
          const ny = py / size;

          if (!insideRoundedRect(px, py, pad, pad, bgSize, bgSize, bgRadius)) {
            continue;
          }

          // Deep forest green background (#14452F -> #1B5E3F subtle top-to-bottom depth)
          let r = Math.round(20 + ny * 8);
          let g = Math.round(69 + ny * 16);
          let b = Math.round(47 + ny * 10);
          let a = 255;

          // White document sheet inside
          const docLeft = 0.25;
          const docRight = 0.75;
          const docTop = 0.20;
          const docBot = 0.80;
          const fold = 0.16;

          const inDoc =
            nx >= docLeft &&
            nx <= docRight &&
            ny >= docTop &&
            ny <= docBot &&
            !(nx > docRight - fold && ny < docTop + fold && nx - (docRight - fold) > ny - docTop);

          if (inDoc) {
            r = 248;
            g = 250;
            b = 249;

            // Folded corner triangle highlight (#C8DFD1)
            if (nx >= docRight - fold && nx <= docRight && ny >= docTop && ny <= docTop + fold) {
              r = 198;
              g = 223;
              b = 208;
            }

            // Three clean extracted text lines inside document (#14452F & #3D8B63 accent)
            const line1 = ny >= 0.42 && ny <= 0.475 && nx >= 0.34 && nx <= 0.65;
            const line2 = ny >= 0.54 && ny <= 0.595 && nx >= 0.34 && nx <= 0.65;
            const line3 = ny >= 0.66 && ny <= 0.715 && nx >= 0.34 && nx <= 0.55;

            if (line1) {
              r = 39;
              g = 122;
              b = 82;
            } else if (line2 || line3) {
              r = 20;
              g = 69;
              b = 47;
            }
          }

          accR += r;
          accG += g;
          accB += b;
          accA += a;
        }
      }

      const samples = ss * ss;
      const idx = (y * size + x) * 4;
      if (accA > 0) {
        rgba[idx] = Math.round(accR / accA * 255);
        rgba[idx + 1] = Math.round(accG / accA * 255);
        rgba[idx + 2] = Math.round(accB / accA * 255);
        rgba[idx + 3] = Math.round(accA / samples);
      }
    }
  }

  return encodePNG(size, size, rgba);
}

async function main() {
  await fs.mkdir(iconsDir, { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const png = renderIcon(size);
    await fs.writeFile(path.join(iconsDir, `icon${size}.png`), png);
  }
  console.log('Generated PNG icons (16, 32, 48, 128) in assets/icons.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
