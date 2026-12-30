// The read-only Crossly client of the watch. One GET, nothing else: this app writes nothing.
//
//   GET /v1/buyer/glance?orders=&limit=    a Personal Access Token with at least one of
//                                          buyer:orders:read, buyer:offers:read, buyer:wishlist:read,
//                                          buyer:profile:read
//
// Every screen is drawn from that one answer, so the screens cannot disagree with each other. The same call
// with orders=0 and limit=0 (the counts only, about 0.4 KB) checks a token that was just typed.
// Everything is callback based because the engine has no Promise.

import errors from '../lib/errors.js';
import glanceLib from '../lib/glance.js';

/**
 * provider  see data/provider.js
 * config    common/config.js
 */
function createApi(provider, config) {
  let cancelled = false;

  /** Stop delivering results. Call it when the page goes away. */
  function cancel() {
    cancelled = true;
  }

  function ask(orders, limit, done) {
    const query = [
      ['orders', String(orders)],
      ['limit', String(limit)],
    ];
    provider.get(['buyer', 'glance'], query, function (failure, body, info) {
      if (cancelled) return;
      if (failure !== null) {
        done(failure, null, info);
        return;
      }
      const glance = glanceLib.normalize(body);
      // An object with none of the glance's fields is a failed read, not an empty account.
      if (glance === null) done(errors.UNREADABLE, null, info);
      else done(null, glance, info);
    });
  }

  /** done(failure, glance, info): the glance every screen is drawn from. */
  function glance(done) {
    ask(config.GLANCE_ORDERS, config.GLANCE_LIMIT, done);
  }

  /**
   * done(failure, info): null when Crossly answers this token with a glance. 401 means the token is not one
   * Crossly knows; 403 that it is known but holds none of the read permissions. Anything else (404, 5xx, no
   * answer, an unreadable body) says nothing about the token.
   */
  function checkToken(done) {
    ask(0, 0, function (failure, glanceBody, info) {
      done(failure, info);
    });
  }

  return { cancel: cancel, glance: glance, checkToken: checkToken };
}

export default { createApi };
