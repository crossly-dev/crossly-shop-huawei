// Data providers: how the watch reaches the Crossly API.
//
// A provider is any object with one method:
//
//   get(segments, query, done)
//     segments  path below /v1 as a list, for example ['buyer', 'glance']
//     query     list of [name, value] pairs, or null
//     done      function (failure, body, info): failure is one of lib/errors.js (or null), body is the parsed
//               JSON object of a 2xx answer (or null), info is { required, retryAfter } with what a 403 or a 429
//               said (each null when it said nothing). Called exactly once.
//
// Screens only ever talk to a provider through data/api.js, so a second transport can be added without
// touching them. createHttpProvider is the only one built: the watch calls https://crossly.net/api itself with
// @system.fetch.

import errors from '../lib/errors.js';
import read from '../lib/read.js';
import url from '../lib/url.js';

// The longest wait the watch will take from a Retry-After: a day.
const MAX_RETRY_AFTER_S = 86400;

/** A header value by name, whatever the case the platform kept. Null when it is not there. */
function header(headers, name) {
  if (!read.isObject(headers)) return null;
  for (const key in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, key) && key.toLowerCase() === name) {
      const value = headers[key];
      if (typeof value === 'string' || typeof value === 'number') return String(value);
    }
  }
  return null;
}

/** Whole seconds from 1 up to a day, else null. Retry-After as an HTTP date is not read: null. */
function seconds(value) {
  const number = typeof value === 'string' && read.trim(value).length > 0 ? Number(value) : value;
  if (typeof number !== 'number' || !isFinite(number) || number <= 0) return null;
  const whole = Math.ceil(number);
  return whole > MAX_RETRY_AFTER_S ? MAX_RETRY_AFTER_S : whole;
}

/** A scope id as Crossly writes them ("buyer:orders:read"): a-z, digits, ":" and "-", at most 48. Else null. */
function scopeId(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 48) return null;
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i);
    const ok = (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 58 || c === 45;
    if (!ok) return null;
  }
  return value;
}

/**
 * What an error answer says beyond its status. The status decides what happens; this only adds detail. The
 * body of a 429 is the rate limiter's own, where `error` is a string, so nothing here assumes an object.
 */
function detail(failure, response) {
  const info = { required: null, retryAfter: null };
  const body = read.parseObject(response ? response.data : null);
  if (failure === errors.FORBIDDEN) {
    info.required = scopeId(read.str(read.obj(body, 'error'), 'required'));
  } else if (failure === errors.LIMITED) {
    info.retryAfter = seconds(header(response ? response.headers : null, 'retry-after'));
    if (info.retryAfter === null) info.retryAfter = seconds(read.num(body, 'retryAfter'));
  }
  return info;
}

/**
 * options:
 *   fetch       the @system.fetch module
 *   base        'https://crossly.net/api'
 *   token       the bearer token. Never logged.
 *   userAgent   optional
 *   timeoutMs   optional watchdog; needs setTimer and clearTimer (setTimeout and clearTimeout)
 */
function createHttpProvider(options) {
  const fetchModule = options.fetch;
  const headers = { Authorization: 'Bearer ' + options.token, Accept: 'application/json' };
  if (options.userAgent) headers['User-Agent'] = options.userAgent;

  function get(segments, query, done) {
    let finished = false;
    let timer = null;

    function finish(failure, body, info) {
      if (finished) return;
      finished = true;
      if (timer !== null && options.clearTimer) options.clearTimer(timer);
      done(failure, body, info || { required: null, retryAfter: null });
    }

    if (options.base.indexOf('https://') !== 0) {
      finish(errors.NETWORK, null, null);
      return;
    }

    if (options.timeoutMs && options.setTimer) {
      timer = options.setTimer(function () {
        timer = null;
        finish(errors.NETWORK, null, null);
      }, options.timeoutMs);
    }

    try {
      fetchModule.fetch({
        url: url.build(options.base, segments, query),
        method: 'GET',
        header: headers,
        responseType: 'text',
        success: function (response) {
          const status = response ? Number(response.code) : NaN;
          const failure = errors.fromStatus(status);
          if (failure !== null) {
            finish(failure, null, detail(failure, response));
            return;
          }
          const body = read.parseObject(response.data);
          // Not JSON: a proxy or captive portal page answered instead of Crossly.
          if (body === null) finish(errors.UNREADABLE, null, null);
          else finish(null, body, null);
        },
        fail: function (data, code) {
          // Some firmware reports an HTTP error status here instead of in success.
          const status = Number(code);
          if (status >= 400 && status < 600) finish(errors.fromStatus(status), null, null);
          else finish(errors.NETWORK, null, null);
        },
      });
    } catch (e) {
      finish(errors.NETWORK, null, null);
    }
  }

  return { get: get };
}

export default { createHttpProvider };
