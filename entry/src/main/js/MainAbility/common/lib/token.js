// Crossly Personal Access Tokens, as the watch needs to know them.
//
//   crossly_pat_<env>_<id>_<secret>
//     env     "live" (a real account) or "test" (a sandbox account)
//     id      8 characters, 0-9 and a-f. Public: Crossly shows it next to the token's name.
//     secret  32 characters, 0-9 and a-z
//
// The fixed parts never need typing: the shopper enters the 40 characters of id + secret on the watch keypad and
// this module puts the token together. The token is a secret: nothing here logs it, and `describe` is the only
// form that may reach a screen.

const PREFIX = 'crossly_pat_';
const ID_LENGTH = 8;
const SECRET_LENGTH = 32;
const TYPED_LENGTH = ID_LENGTH + SECRET_LENGTH;

function isDigit(code) {
  return code >= 48 && code <= 57;
}

function isLowerAlnum(code) {
  return isDigit(code) || (code >= 97 && code <= 122);
}

function isLowerHex(code) {
  return isDigit(code) || (code >= 97 && code <= 102);
}

function all(text, test) {
  for (let i = 0; i < text.length; i += 1) {
    if (!test(text.charCodeAt(i))) return false;
  }
  return true;
}

/**
 * Check what has been typed so far (id then secret, no separators).
 * Returns { complete, problem } where problem is null, 'id' (a letter after f among the first 8) or 'chars'.
 */
function checkTyped(typed) {
  if (typeof typed !== 'string') return { complete: false, problem: 'chars' };
  if (typed.length > TYPED_LENGTH || !all(typed, isLowerAlnum)) return { complete: false, problem: 'chars' };
  if (!all(typed.substring(0, ID_LENGTH), isLowerHex)) return { complete: false, problem: 'id' };
  return { complete: typed.length === TYPED_LENGTH, problem: null };
}

/** The full token for 40 typed characters, or null when they cannot be one. */
function fromTyped(typed, env) {
  const check = checkTyped(typed);
  if (!check.complete || check.problem !== null) return null;
  const environment = env === 'test' ? 'test' : 'live';
  return PREFIX + environment + '_' + typed.substring(0, ID_LENGTH) + '_' + typed.substring(ID_LENGTH);
}

/** Split a stored token into its parts, or null when it does not look like a Crossly token. */
function parse(token) {
  if (typeof token !== 'string' || token.indexOf(PREFIX) !== 0) return null;
  const rest = token.substring(PREFIX.length);
  const firstBar = rest.indexOf('_');
  if (firstBar < 0) return null;
  const env = rest.substring(0, firstBar);
  if (env !== 'live' && env !== 'test') return null;
  const tail = rest.substring(firstBar + 1);
  const secondBar = tail.indexOf('_');
  if (secondBar !== ID_LENGTH) return null;
  const id = tail.substring(0, ID_LENGTH);
  const secret = tail.substring(ID_LENGTH + 1);
  if (!all(id, isLowerHex) || secret.length !== SECRET_LENGTH || !all(secret, isLowerAlnum)) return null;
  return { env: env, id: id, secret: secret };
}

function isValid(token) {
  return parse(token) !== null;
}

/** What may be shown or logged about a token: its public id only. Never the secret. */
function describe(token) {
  const parts = parse(token);
  return parts === null ? '' : parts.id;
}

/** "a3b1 c2d4 x9k2 ..." so the shopper can compare what was typed with the token on the phone, four at a time. */
function grouped(typed) {
  let out = '';
  for (let i = 0; i < typed.length; i += 1) {
    if (i > 0 && i % 4 === 0) out += ' ';
    out += typed.charAt(i);
  }
  return out;
}

export default {
  PREFIX,
  ID_LENGTH,
  SECRET_LENGTH,
  TYPED_LENGTH,
  checkTyped,
  fromTyped,
  parse,
  isValid,
  describe,
  grouped,
};
