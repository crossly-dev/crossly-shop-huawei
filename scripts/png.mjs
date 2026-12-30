// A tiny PNG reader, resizer and writer with no dependencies (Node's zlib only).
// Enough for app icons: 8-bit, non-interlaced, colour types 2 (RGB), 3 (palette) and 6 (RGBA).

import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Decode a PNG file into { width, height, data } where data is RGBA, 4 bytes per pixel. */
export function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let offset = 8;
  let header = null;
  let palette = null;
  let transparency = null;
  const idat = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: body.readUInt32BE(0),
        height: body.readUInt32BE(4),
        depth: body[8],
        colorType: body[9],
        interlace: body[12],
      };
    } else if (type === 'PLTE') {
      palette = body;
    } else if (type === 'tRNS') {
      transparency = body;
    } else if (type === 'IDAT') {
      idat.push(body);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (!header) throw new Error('PNG has no IHDR chunk');
  if (header.depth !== 8) throw new Error('only 8-bit PNGs are supported, got depth ' + header.depth);
  if (header.interlace !== 0) throw new Error('interlaced PNGs are not supported');
  const channels = { 2: 3, 3: 1, 6: 4 }[header.colorType];
  if (!channels) throw new Error('unsupported PNG colour type ' + header.colorType);
  if (header.colorType === 3 && !palette) throw new Error('palette PNG without a PLTE chunk');

  const { width, height } = header;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  if (raw.length < (stride + 1) * height) throw new Error('PNG image data is truncated');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const lineStart = y * (stride + 1) + 1;
    const out = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[lineStart + x];
      const left = x >= channels ? pixels[out + x - channels] : 0;
      const up = y > 0 ? pixels[out + x - stride] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[out + x - stride - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      } else if (filter !== 0) throw new Error('bad PNG filter type ' + filter);
      pixels[out + x] = (value + predicted) & 0xff;
    }
  }

  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    if (header.colorType === 3) {
      const index = pixels[i];
      data[i * 4] = palette[index * 3];
      data[i * 4 + 1] = palette[index * 3 + 1];
      data[i * 4 + 2] = palette[index * 3 + 2];
      data[i * 4 + 3] = transparency && index < transparency.length ? transparency[index] : 255;
    } else if (header.colorType === 2) {
      data[i * 4] = pixels[i * 3];
      data[i * 4 + 1] = pixels[i * 3 + 1];
      data[i * 4 + 2] = pixels[i * 3 + 2];
      data[i * 4 + 3] = 255;
    } else {
      pixels.copy(data, i * 4, i * 4, i * 4 + 4);
    }
  }
  return { width, height, data };
}

/** Resize with area averaging (premultiplied alpha), which is what a downscaled icon wants. */
export function resize(image, width, height) {
  const out = Buffer.alloc(width * height * 4);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  for (let y = 0; y < height; y += 1) {
    const y0 = y * scaleY;
    const y1 = (y + 1) * scaleY;
    for (let x = 0; x < width; x += 1) {
      const x0 = x * scaleX;
      const x1 = (x + 1) * scaleX;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      for (let sy = Math.floor(y0); sy < Math.min(Math.ceil(y1), image.height); sy += 1) {
        const weightY = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = Math.floor(x0); sx < Math.min(Math.ceil(x1), image.width); sx += 1) {
          const weight = weightY * (Math.min(x1, sx + 1) - Math.max(x0, sx));
          const at = (sy * image.width + sx) * 4;
          const alpha = image.data[at + 3] / 255;
          r += image.data[at] * alpha * weight;
          g += image.data[at + 1] * alpha * weight;
          b += image.data[at + 2] * alpha * weight;
          a += alpha * weight;
          area += weight;
        }
      }
      const at = (y * width + x) * 4;
      if (a > 0) {
        out[at] = Math.round(r / a);
        out[at + 1] = Math.round(g / a);
        out[at + 2] = Math.round(b / a);
      }
      out[at + 3] = area > 0 ? Math.round((a / area) * 255) : 0;
    }
  }
  return { width, height, data: out };
}

/** Cut a centred square out of the image: `fraction` of its width (1 = everything). */
export function cropCentre(image, fraction) {
  const size = Math.round(Math.min(image.width, image.height) * fraction);
  const left = Math.floor((image.width - size) / 2);
  const top = Math.floor((image.height - size) / 2);
  const data = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    image.data.copy(data, y * size * 4, ((top + y) * image.width + left) * 4, ((top + y) * image.width + left + size) * 4);
  }
  return { width: size, height: size, data };
}

/** Put the image on a solid background colour ([r, g, b]) so the result has no transparency. */
export function flatten(image, background) {
  const data = Buffer.alloc(image.data.length);
  for (let i = 0; i < image.width * image.height; i += 1) {
    const alpha = image.data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c += 1) {
      data[i * 4 + c] = Math.round(image.data[i * 4 + c] * alpha + background[c] * (1 - alpha));
    }
    data[i * 4 + 3] = 255;
  }
  return { width: image.width, height: image.height, data };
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
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

/** Encode { width, height, data: RGBA } as a PNG. `alpha: false` writes 24-bit RGB. */
export function encodePng(image, { alpha = true } = {}) {
  const channels = alpha ? 4 : 3;
  const stride = image.width * channels;
  const raw = Buffer.alloc((stride + 1) * image.height);
  for (let y = 0; y < image.height; y += 1) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < image.width; x += 1) {
      const from = (y * image.width + x) * 4;
      const to = y * (stride + 1) + 1 + x * channels;
      raw[to] = image.data[from];
      raw[to + 1] = image.data[from + 1];
      raw[to + 2] = image.data[from + 2];
      if (alpha) raw[to + 3] = image.data[from + 3];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(image.width, 0);
  header.writeUInt32BE(image.height, 4);
  header[8] = 8;
  header[9] = alpha ? 6 : 2;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
