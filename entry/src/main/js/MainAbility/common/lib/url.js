// Build request URLs without relying on URL or encodeURIComponent being present in the watch's engine.

const HEX = '0123456789ABCDEF';

function isUnreserved(code) {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 45 ||
    code === 46 ||
    code === 95 ||
    code === 126
  );
}

function percent(byte) {
  return '%' + HEX.charAt((byte >> 4) & 15) + HEX.charAt(byte & 15);
}

/** Percent-encode one path segment or query value (UTF-8). */
function encode(text) {
  const value = String(text);
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    let code = value.charCodeAt(i);
    if (isUnreserved(code)) {
      out += value.charAt(i);
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const low = value.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      out += percent(code);
    } else if (code < 0x800) {
      out += percent(0xc0 | (code >> 6)) + percent(0x80 | (code & 63));
    } else if (code < 0x10000) {
      out += percent(0xe0 | (code >> 12)) + percent(0x80 | ((code >> 6) & 63)) + percent(0x80 | (code & 63));
    } else {
      out +=
        percent(0xf0 | (code >> 18)) +
        percent(0x80 | ((code >> 12) & 63)) +
        percent(0x80 | ((code >> 6) & 63)) +
        percent(0x80 | (code & 63));
    }
  }
  return out;
}

/**
 * base + "/v1/" + path + "?query". `path` is a list of segments, each encoded on its own, so an id can never
 * add a path level. `query` is a list of [name, value] pairs, kept in order.
 */
function build(base, segments, query) {
  let url = base;
  while (url.length > 0 && url.charAt(url.length - 1) === '/') url = url.substring(0, url.length - 1);
  url += '/v1';
  for (let i = 0; i < segments.length; i += 1) url += '/' + encode(segments[i]);
  const pairs = query || [];
  for (let i = 0; i < pairs.length; i += 1) {
    url += (i === 0 ? '?' : '&') + encode(pairs[i][0]) + '=' + encode(pairs[i][1]);
  }
  return url;
}

export default { encode, build };
