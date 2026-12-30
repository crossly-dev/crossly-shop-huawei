// Price drops: saved items, from the watchlist and your wishlists, that cost less now than when you saved them.
// Biggest saving first, as Crossly ordered them. Each row shows its own currency.

import router from '@system.router';
import flowLib from '../../common/data/flow.js';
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
    const section = glance.priceDrops;
    const rows = [];
    if (section !== null) {
      for (let i = 0; i < section.items.length; i += 1) rows.push(view.dropRow(section.items[i], t));
    }
    this.rows = rows;
    // A section the token may not read is not an empty one: it says so.
    this.denied = section === null;
    // More than the list shows (or a count with no list at all) points at the phone.
    this.more = section === null ? '' : view.more(rows.length, section.count, t);
    this.hasMore = this.more !== '';
    this.isEmpty = section !== null && rows.length === 0 && !this.hasMore;
  },

  refresh() {
    if (flow !== null) flow.refresh();
  },

  back() {
    router.replace({ uri: 'pages/today/today' });
  },
};
