// What can go wrong with the one request, reduced to what the watch does about it (docs: the buyer glance
// contract, section 5).
//
//   UNAUTHORIZED  401: the token is dead (revoked, expired, mistyped). Forget it; back to Not connected.
//   FORBIDDEN     403: the token is known but holds none of the four read permissions. Keep it and say so.
//   LIMITED       429: too many requests. Keep the last answer and wait.
//   NETWORK       no answer: the watch has no route to the internet right now. Keep the last answer.
//   SERVER        any other status (404 and 5xx included). Keep the last answer.
//   UNREADABLE    a 200 whose body is not the glance (a proxy or captive portal page, or an empty object).
//                 A failed read, never an empty account.

const UNAUTHORIZED = 'unauthorized';
const FORBIDDEN = 'forbidden';
const LIMITED = 'limited';
const NETWORK = 'network';
const SERVER = 'server';
const UNREADABLE = 'unreadable';

/** The failure for an HTTP status, or null for a 2xx. */
function fromStatus(status) {
  if (typeof status !== 'number' || !isFinite(status)) return NETWORK;
  if (status >= 200 && status < 300) return null;
  if (status === 401) return UNAUTHORIZED;
  if (status === 403) return FORBIDDEN;
  if (status === 429) return LIMITED;
  return SERVER;
}

/** The string-resource key of the message for a failure. */
function messageKey(failure) {
  if (failure === NETWORK) return 'strings.error_network';
  if (failure === FORBIDDEN) return 'strings.error_forbidden';
  if (failure === LIMITED) return 'strings.error_limited';
  if (failure === UNREADABLE) return 'strings.error_unreadable';
  // UNAUTHORIZED never reaches a message: the watch returns to the Not connected screen instead.
  return 'strings.error_server';
}

export default { UNAUTHORIZED, FORBIDDEN, LIMITED, NETWORK, SERVER, UNREADABLE, fromStatus, messageKey };
