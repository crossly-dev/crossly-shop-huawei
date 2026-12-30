// The token keypad. A lite wearable has no dependable keyboard, so the app brings its own: 36 keys, 0-9 and
// a-z. The shopper types the 40 characters that differ from token to token (8 of id, 32 of secret); the fixed
// parts of the token are added by common/lib/token.js. What is typed is kept across a screen timeout, checked
// with Crossly before it is saved, and never logged.

import brightness from '@system.brightness';
import router from '@system.router';
import session from '../../common/data/session.js';
import errors from '../../common/lib/errors.js';
import tokenLib from '../../common/lib/token.js';

const NEUTRAL = '#a0a0a0';
const GOOD = '#10b981';
const WARN = '#ffb74d';

let alive = false;
let api = null;

function keepScreenOn(on) {
  try {
    brightness.setKeepScreenOn({ keepScreenOn: on });
  } catch (e) {
    // Not every watch honours this. Typing still works; the draft survives a timeout.
  }
}

export default {
  data: {
    keys: [
      '0', '1', '2', '3', '4', '5',
      '6', '7', '8', '9', 'a', 'b',
      'c', 'd', 'e', 'f', 'g', 'h',
      'i', 'j', 'k', 'l', 'm', 'n',
      'o', 'p', 'q', 'r', 's', 't',
      'u', 'v', 'w', 'x', 'y', 'z',
    ],
    typed: '',
    progress: '',
    shown: '',
    hint: '',
    hintColor: NEUTRAL,
    busy: false,
  },

  onInit() {
    alive = true;
    api = null;
    this.update();
    const page = this;
    session.store().getDraft(function (draft) {
      if (!alive || page.typed !== '') return;
      page.typed = draft;
      page.update();
    });
  },

  onShow() {
    keepScreenOn(true);
  },

  onHide() {
    keepScreenOn(false);
    this.saveDraft();
  },

  onDestroy() {
    alive = false;
    if (api !== null) api.cancel();
    keepScreenOn(false);
  },

  saveDraft() {
    session.store().setDraft(this.typed);
  },

  /** Refresh the three lines above the keys from what has been typed. */
  update() {
    const length = this.typed.length;
    this.progress = this.$t('strings.keypad_progress', [length]);
    // The last three groups of four: enough to compare with the token on the phone, short enough for the screen.
    const grouped = tokenLib.grouped(this.typed);
    this.shown = grouped.length > 14 ? grouped.substring(grouped.length - 14) : grouped;
    if (length >= tokenLib.TYPED_LENGTH) this.setHint('strings.keypad_ready', GOOD);
    else if (length < tokenLib.ID_LENGTH) this.setHint('strings.keypad_part_id', NEUTRAL);
    else this.setHint('strings.keypad_part_secret', NEUTRAL);
  },

  setHint(key, color) {
    this.hint = this.$t(key);
    this.hintColor = color;
  },

  press(index) {
    if (this.busy || this.typed.length >= tokenLib.TYPED_LENGTH) return;
    const key = this.keys[index];
    if (typeof key !== 'string') return;
    const next = this.typed + key;
    const check = tokenLib.checkTyped(next);
    if (check.problem !== null) {
      this.setHint('strings.keypad_bad_id', WARN);
      return;
    }
    this.typed = next;
    this.update();
    // Every fourth character, and the last one, go to storage so a screen timeout loses at most three.
    if (next.length % 4 === 0) this.saveDraft();
  },

  erase() {
    if (this.busy || this.typed === '') return;
    this.typed = this.typed.substring(0, this.typed.length - 1);
    this.update();
  },

  eraseAll() {
    if (this.busy) return;
    this.typed = '';
    this.update();
    this.saveDraft();
  },

  submit() {
    if (this.busy) return;
    const token = tokenLib.fromTyped(this.typed, 'live');
    if (token === null) {
      this.update();
      return;
    }
    this.busy = true;
    this.setHint('strings.keypad_checking', NEUTRAL);
    this.saveDraft();
    const page = this;
    api = session.api(token);
    api.checkToken(function (failure, info) {
      if (!alive) return;
      if (failure === errors.UNAUTHORIZED) {
        page.busy = false;
        page.setHint('strings.keypad_rejected', WARN);
        return;
      }
      if (failure === errors.FORBIDDEN) {
        // Crossly knows the token, but it holds none of the read permissions: saving it would connect the
        // watch to nothing. What was typed stays, so nothing is lost if this was a mistake.
        page.busy = false;
        if (info && info.required !== null) {
          page.hint = page.$t('strings.keypad_needs_scope', [info.required]);
          page.hintColor = WARN;
        } else page.setHint('strings.keypad_no_scope', WARN);
        return;
      }
      if (failure === errors.NETWORK) {
        page.busy = false;
        page.setHint('strings.keypad_no_network', WARN);
        return;
      }
      if (failure !== null) {
        // 404, 5xx, 429 or an answer that is not Crossly's: this says nothing about the token. Nothing is
        // rejected and nothing typed is discarded.
        page.busy = false;
        page.setHint('strings.keypad_failed', WARN);
        return;
      }
      // Accepted. Save it, forget the draft, show Today.
      const store = session.store();
      store.setToken(token, function (ok) {
        if (!alive) return;
        if (!ok) {
          page.busy = false;
          page.setHint('strings.keypad_not_saved', WARN);
          return;
        }
        // Cleared here too, so leaving the page cannot write the secret back as a draft.
        page.typed = '';
        store.setDraft('', function () {
          if (!alive) return;
          router.replace({ uri: 'pages/today/today' });
        });
      });
    });
  },

  back() {
    if (this.busy) return;
    this.saveDraft();
    router.replace({ uri: 'pages/connect/connect' });
  },
};
