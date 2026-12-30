// What the watch keeps between launches: the token, the last answer, a half-typed token and how long Crossly
// asked it to wait. All of it lives in the app's private storage and goes away when the app is uninstalled.
//
//   @system.storage  key 'token'   the Personal Access Token (58 characters; the platform limit is 127 per value)
//                    key 'draft'   the characters typed so far on the keypad, so a screen timeout loses nothing
//                    key 'retry'   after a 429: the time (epoch milliseconds) before which the watch does not ask
//                                  again by itself
//   @system.file     internal://app/glance.json   the last answer (up to about 6.5 KB, far over the 127 bytes one
//                                  storage value may hold) and when it was read
//
// The token is never written to a log. There is no keystore API for lite wearable JavaScript apps, so the token
// is stored as the platform stores any app value: private to the app, not encrypted by us.

import glanceLib from '../lib/glance.js';
import read from '../lib/read.js';
import tokenLib from '../lib/token.js';

const KEY_TOKEN = 'token';
const KEY_DRAFT = 'draft';
const KEY_RETRY = 'retry';
const GLANCE_URI = 'internal://app/glance.json';
const MAX_VALUE = 120;

/**
 * storage  the @system.storage module
 * file     the @system.file module
 */
function createStore(storage, file) {
  function getValue(key, done) {
    let finished = false;
    function finish(value) {
      if (finished) return;
      finished = true;
      done(typeof value === 'string' ? value : '');
    }
    try {
      storage.get({
        key: key,
        default: '',
        success: function (value) {
          finish(value);
        },
        fail: function () {
          finish('');
        },
      });
    } catch (e) {
      finish('');
    }
  }

  function setValue(key, value, done) {
    let finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true;
      if (done) done(ok);
    }
    if (typeof value !== 'string' || value.length > MAX_VALUE) {
      finish(false);
      return;
    }
    try {
      storage.set({
        key: key,
        value: value,
        success: function () {
          finish(true);
        },
        fail: function () {
          finish(false);
        },
      });
    } catch (e) {
      finish(false);
    }
  }

  function deleteValue(key, done) {
    let finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      if (done) done();
    }
    try {
      storage.delete({ key: key, success: finish, fail: finish });
    } catch (e) {
      finish();
    }
  }

  /** done(token): the stored token, or null when there is none or it is not a Crossly token. */
  function getToken(done) {
    getValue(KEY_TOKEN, function (value) {
      done(tokenLib.isValid(value) ? value : null);
    });
  }

  /** done(ok) */
  function setToken(token, done) {
    if (!tokenLib.isValid(token)) {
      if (done) done(false);
      return;
    }
    setValue(KEY_TOKEN, token, done);
  }

  /** Forget the token and everything loaded with it: nothing of one account may show under another. */
  function disconnect(done) {
    deleteValue(KEY_TOKEN, function () {
      deleteValue(KEY_DRAFT, function () {
        deleteValue(KEY_RETRY, function () {
          clearGlance(done);
        });
      });
    });
  }

  /** done(epochMs): the time before which the watch does not ask again by itself, or 0. */
  function getRetryAt(done) {
    getValue(KEY_RETRY, function (value) {
      const at = value === '' ? NaN : Number(value);
      done(typeof at === 'number' && isFinite(at) && at > 0 ? at : 0);
    });
  }

  function setRetryAt(epochMs, done) {
    if (typeof epochMs !== 'number' || !isFinite(epochMs) || epochMs <= 0) deleteValue(KEY_RETRY, done);
    else setValue(KEY_RETRY, String(Math.floor(epochMs)), done);
  }

  function getDraft(done) {
    getValue(KEY_DRAFT, function (value) {
      done(tokenLib.checkTyped(value).problem === null ? value : '');
    });
  }

  function setDraft(typed, done) {
    if (typed === '') deleteValue(KEY_DRAFT, done);
    else setValue(KEY_DRAFT, typed, done);
  }

  /** done(cache): { at, glance } or null when there is no usable last answer. */
  function getGlance(done) {
    let finished = false;
    function finish(value) {
      if (finished) return;
      finished = true;
      done(value);
    }
    try {
      file.readText({
        uri: GLANCE_URI,
        success: function (data) {
          const parsed = read.parseObject(data ? data.text : null);
          if (parsed === null || read.num(parsed, 'v') !== 1) {
            finish(null);
            return;
          }
          const at = read.num(parsed, 'at');
          // The same reader as for a fresh answer: a damaged file cannot put anything odd on a screen.
          const glance = glanceLib.normalize(read.obj(parsed, 'glance'));
          finish(at === null || glance === null ? null : { at: at, glance: glance });
        },
        fail: function () {
          finish(null);
        },
      });
    } catch (e) {
      finish(null);
    }
  }

  function setGlance(cache, done) {
    let finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true;
      if (done) done(ok);
    }
    try {
      file.writeText({
        uri: GLANCE_URI,
        text: JSON.stringify({ v: 1, at: cache.at, glance: cache.glance }),
        success: function () {
          finish(true);
        },
        fail: function () {
          finish(false);
        },
      });
    } catch (e) {
      finish(false);
    }
  }

  function clearGlance(done) {
    let finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      if (done) done();
    }
    try {
      file.delete({ uri: GLANCE_URI, success: finish, fail: finish });
    } catch (e) {
      finish();
    }
  }

  return {
    getToken: getToken,
    setToken: setToken,
    disconnect: disconnect,
    getDraft: getDraft,
    setDraft: setDraft,
    getRetryAt: getRetryAt,
    setRetryAt: setRetryAt,
    getGlance: getGlance,
    setGlance: setGlance,
    clearGlance: clearGlance,
  };
}

export default { createStore };
