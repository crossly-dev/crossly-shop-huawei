// Offers where the next move is yours: a seller's offer to answer, or an accepted offer to pay before it runs
// out. Read only: answering and paying happen in Crossly Shop on the phone.

import router from '@system.router';
import flowLib from '../../common/data/flow.js';
import session from '../../common/data/session.js';
import glanceLib from '../../common/lib/glance.js';
import view from '../../common/lib/view.js';

let flow = null;

export default {
  data: {
    rows: [],
    note: '',
    hasNote: false,
    error: '',
    hasError: false,
    isEmpty: false,
    denied: false,
    more: '',
    hasMore: false,
    hasRows: false,
    refreshLabel: '',
  },

  onInit() {
    const page = this;
    flow = flowLib.attach(this, function (glance) {
      page.render(glance);
    });
    flow.start();
  },

  onDestroy() {
    if (flow !== null) flow.stop();
    flow = null;
  },

  render(glance) {
    const page = this;
    const t = function (key, params) {
      return page.$t(key, params);
    };
    const section = glance.offers;
    const rows = [];
    if (section !== null) {
      for (let i = 0; i < section.items.length; i += 1) {
        rows.push(view.offerRow(section.items[i], t, session.now(), session.utcOffsetMinutes()));
      }
    }
    this.rows = rows;
    // A section the token may not read is not an empty one: it says so.
    this.denied = section === null;
    // More than the list shows (or a count with no list at all) points at the phone.
    this.more = section === null ? '' : view.more(rows.length, glanceLib.offersWaiting(glance), t);
    this.hasMore = this.more !== '';
    this.isEmpty = section !== null && rows.length === 0 && !this.hasMore;
    this.hasRows = rows.length > 0;
  },

  refresh() {
    if (flow !== null) flow.refresh();
  },

  back() {
    router.replace({ uri: 'pages/today/today' });
  },
};
