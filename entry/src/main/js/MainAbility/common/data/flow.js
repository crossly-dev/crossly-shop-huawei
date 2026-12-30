// How every data screen gets the glance: the last answer from the cache at once, then a fresh one when the
// cached one is old. Today, Orders, Offers and Price drops all run this, so they behave the same and never
// disagree about a number.
//
//   const flow = flowLib.createFlow({
//     signedOut: function (reason) {},        no token, or Crossly answered 401 (reason 'rejected')
//     show: function (glance, at) {},         an answer to draw, and when it was read
//     status: function (state) {},            { busy, failure, info }: what the refresh is doing
//   }, { auto: true });                       auto: ask again by itself while the page stays open
//   flow.start();   in onInit
//   flow.stop();    in onDestroy

import router from '@system.router';
import errors from '../lib/errors.js';
import view from '../lib/view.js';
import session from './session.js';

function createFlow(handlers, options) {
  const auto = !!(options && options.auto);
  let alive = true;
  let token = null;
  let api = null;
  let busy = false;
  let glance = null;
  let at = null;
  let timer = null;

  function clearTimer() {
    if (timer !== null) session.cancelTimer(timer);
    timer = null;
  }

  /** While the page stays open: ask again after the answer's own refreshAfterSeconds, within the bounds. */
  function schedule(seconds) {
    clearTimer();
    if (!auto || !alive) return;
    const config = session.config;
    let wait = typeof seconds === 'number' && seconds > 0 ? seconds : config.AUTO_REFRESH_MAX_S;
    if (wait < config.AUTO_REFRESH_MIN_S) wait = config.AUTO_REFRESH_MIN_S;
    if (wait > config.AUTO_REFRESH_MAX_S) wait = config.AUTO_REFRESH_MAX_S;
    timer = session.timer(function () {
      timer = null;
      if (alive) refresh();
    }, wait * 1000);
  }

  function signOut(reason) {
    clearTimer();
    if (api !== null) api.cancel();
    token = null;
    session.store().disconnect(function () {
      if (alive) handlers.signedOut(reason);
    });
  }

  function refresh() {
    if (busy || token === null || !alive) return;
    busy = true;
    clearTimer();
    handlers.status({ busy: true, failure: null, info: null });
    api = session.api(token);
    api.glance(function (failure, fresh, info) {
      if (!alive) return;
      busy = false;
      if (failure === errors.UNAUTHORIZED) {
        // Signed out: forget the token and everything read with it.
        signOut('rejected');
        return;
      }
      const store = session.store();
      if (failure !== null) {
        let wait = null;
        if (failure === errors.LIMITED) {
          wait = info && info.retryAfter !== null ? info.retryAfter : session.config.RETRY_DEFAULT_S;
          store.setRetryAt(session.now() + wait * 1000);
        }
        // The last answer stays on screen; the page says how old it is.
        handlers.status({ busy: false, failure: failure, info: info });
        schedule(wait === null ? (glance === null ? null : glance.refreshAfterSeconds) : wait);
        return;
      }
      glance = fresh;
      at = session.now();
      store.setGlance({ at: at, glance: glance });
      store.setRetryAt(0);
      handlers.show(glance, at);
      handlers.status({ busy: false, failure: null, info: null });
      schedule(glance.refreshAfterSeconds);
    });
  }

  function start() {
    const store = session.store();
    store.getToken(function (stored) {
      if (!alive) return;
      if (stored === null) {
        handlers.signedOut('');
        return;
      }
      token = stored;
      store.getGlance(function (cache) {
        if (!alive) return;
        if (cache !== null) {
          glance = cache.glance;
          at = cache.at;
          handlers.show(glance, at);
          handlers.status({ busy: false, failure: null, info: null });
        }
        if (cache !== null && !session.isStale(cache.at)) {
          schedule(glance.refreshAfterSeconds);
          return;
        }
        // Old or missing. Ask now, unless Crossly said to wait and there is something to show meanwhile.
        store.getRetryAt(function (retryAt) {
          if (!alive) return;
          const wait = retryAt - session.now();
          if (cache !== null && wait > 0) {
            schedule(wait / 1000);
            return;
          }
          refresh();
        });
      });
    });
  }

  function stop() {
    alive = false;
    clearTimer();
    if (api !== null) api.cancel();
  }

  return {
    start: start,
    refresh: refresh,
    signOut: signOut,
    stop: stop,
    isBusy: function () {
      return busy;
    },
    hasToken: function () {
      return token !== null;
    },
    current: function () {
      return glance;
    },
    loadedAt: function () {
      return at;
    },
  };
}

/**
 * The flow wired to a page the way all four data screens use it. The page needs the data fields note, hasNote,
 * error, hasError and refreshLabel; `render(glance)` fills in the rest. Returns the flow: call start() in
 * onInit and stop() in onDestroy.
 */
function attach(page, render, options) {
  function t(key, params) {
    return page.$t(key, params);
  }
  function note(text) {
    page.note = text;
    page.hasNote = text !== '';
  }
  function error(text) {
    page.error = text;
    page.hasError = text !== '';
  }
  const flow = createFlow(
    {
      signedOut: function (reason) {
        router.replace({ uri: 'pages/connect/connect', params: { reason: reason } });
      },
      show: function (glance) {
        render(glance);
      },
      status: function (state) {
        if (state.busy) {
          error('');
          note(t(flow.current() === null ? 'strings.loading' : 'strings.updating'));
          return;
        }
        const failed = state.failure !== null;
        error(view.failure(state.failure, state.info, t));
        // After a failed refresh the last answer stays, with the time it was really read.
        note(view.age(flow.loadedAt(), failed, t, session.now(), session.utcOffsetMinutes()));
        page.refreshLabel = t(failed ? 'strings.action_retry' : 'strings.action_refresh');
      },
    },
    options
  );
  page.refreshLabel = t('strings.action_refresh');
  note(t('strings.loading'));
  return flow;
}

export default { createFlow, attach };
