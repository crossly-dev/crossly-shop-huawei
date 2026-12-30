// Display helpers shared by the screens: money, counts, text.

// Minor units per ISO 4217. Every code that is not listed has two.
const NO_MINOR = {
  BIF: true, CLP: true, DJF: true, GNF: true, ISK: true, JPY: true, KMF: true, KRW: true,
  PYG: true, RWF: true, UGX: true, VND: true, VUV: true, XAF: true, XOF: true, XPF: true,
};
const THREE_MINOR = { BHD: true, IQD: true, JOD: true, KWD: true, LYD: true, OMR: true, TND: true };

// Larger than any price; beyond it a double no longer holds every cent.
const MAX_MINOR_UNITS = 900000000000000;

/** True for an ISO 4217 code as the API sends it: exactly three letters A to Z, upper case. */
function isCurrency(code) {
  if (typeof code !== 'string' || code.length !== 3) return false;
  for (let i = 0; i < 3; i += 1) {
    const c = code.charCodeAt(i);
    if (c < 65 || c > 90) return false;
  }
  return true;
}

function minorDigits(code) {
  if (NO_MINOR[code] === true) return 0;
  if (THREE_MINOR[code] === true) return 3;
  return 2;
}

/**
 * An amount in minor units (cents) of its own currency, as text: "$52.00" for USD, "EUR 52.00" for any other
 * code, because the watch font is not known to carry every currency sign. The minor digits are always shown.
 *
 * Null (show nothing) when the amount is not a whole number of minor units at or above zero, or when the
 * currency is missing or is not a three-letter code. Nothing here assumes dollars.
 */
function money(minorUnits, currency) {
  if (typeof minorUnits !== 'number' || !isFinite(minorUnits)) return null;
  if (minorUnits < 0 || minorUnits > MAX_MINOR_UNITS || Math.floor(minorUnits) !== minorUnits) return null;
  if (!isCurrency(currency)) return null;
  const digits = minorDigits(currency);
  let scale = 1;
  for (let i = 0; i < digits; i += 1) scale = scale * 10;
  const whole = Math.floor(minorUnits / scale);
  let text = group(whole);
  if (digits > 0) {
    let fraction = String(minorUnits - whole * scale);
    while (fraction.length < digits) fraction = '0' + fraction;
    text += '.' + fraction;
  }
  return currency === 'USD' ? '$' + text : currency + ' ' + text;
}

function group(whole) {
  const digits = String(whole);
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits.charAt(i);
  }
  return out;
}

/** "1,234" for a count, or null when there is none to show. */
function count(value) {
  if (typeof value !== 'number' || !isFinite(value) || value < 0) return null;
  return group(Math.floor(value));
}

/**
 * Text from the API made safe for the watch font: the ellipsis character the server ends a clipped text with
 * (U+2026) becomes three dots, and the typographic quotes and dashes become their keyboard forms. Other
 * characters are left alone.
 */
function plain(text) {
  if (typeof text !== 'string') return '';
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0x2026) out += '...';
    else if (code === 0x2018 || code === 0x2019) out += "'";
    else if (code === 0x201c || code === 0x201d) out += '"';
    else if (code === 0x2013 || code === 0x2014) out += '-';
    else out += text.charAt(i);
  }
  return out;
}

/** Cut a string to at most `max` characters, ending in "..." when it was cut. */
function clip(text, max) {
  if (typeof text !== 'string') return '';
  if (text.length <= max) return text;
  if (max <= 3) return text.substring(0, max);
  return text.substring(0, max - 3) + '...';
}

export default { isCurrency, minorDigits, money, count, plain, clip };
