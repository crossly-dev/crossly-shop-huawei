// Lenient readers for the JSON the Crossly API sends. Every field is optional on the way in: the public API is
// additive, and a field that is missing, null or of another type becomes null here instead of failing a screen.

function isObject(value) {
  return value !== null && typeof value === 'object' && Object.prototype.toString.call(value) !== '[object Array]';
}

/** A non-empty trimmed string, else null. */
function str(source, key) {
  if (!isObject(source)) return null;
  const value = source[key];
  if (typeof value !== 'string') return null;
  const trimmed = trim(value);
  return trimmed.length > 0 ? trimmed : null;
}

/** A finite number. Numeric strings count: some routes send decimals as strings. */
function num(source, key) {
  if (!isObject(source)) return null;
  let value = source[key];
  if (typeof value === 'string' && trim(value).length > 0) value = Number(value);
  if (typeof value !== 'number' || !isFinite(value)) return null;
  return value;
}

function int(source, key) {
  const value = num(source, key);
  if (value === null) return null;
  return value < 0 ? Math.ceil(value) : Math.floor(value);
}

function bool(source, key) {
  if (!isObject(source)) return null;
  const value = source[key];
  return typeof value === 'boolean' ? value : null;
}

function obj(source, key) {
  if (!isObject(source)) return null;
  const value = source[key];
  return isObject(value) ? value : null;
}

function arr(source, key) {
  if (!isObject(source)) return [];
  const value = source[key];
  return Object.prototype.toString.call(value) === '[object Array]' ? value : [];
}

function trim(text) {
  let start = 0;
  let end = text.length;
  while (start < end && isSpace(text.charCodeAt(start))) start += 1;
  while (end > start && isSpace(text.charCodeAt(end - 1))) end -= 1;
  return text.substring(start, end);
}

function isSpace(code) {
  return code === 32 || (code >= 9 && code <= 13) || code === 160;
}

/** Parse JSON text into an object. Anything else (HTML from a captive portal, an array, a number) is null. */
function parseObject(body) {
  if (isObject(body)) return body;
  if (typeof body !== 'string' || body.length === 0) return null;
  let parsed = null;
  try {
    parsed = JSON.parse(body);
  } catch (e) {
    return null;
  }
  return isObject(parsed) ? parsed : null;
}

export default { isObject, str, num, int, bool, obj, arr, trim, parseObject };
