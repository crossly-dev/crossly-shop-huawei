// Today: the one line that matters most, then orders on the way, offers waiting on you, price drops and unread
// messages. The last answer shows at once from the cache; a refresh replaces it. While this page stays open it
// asks again by itself after the answer's own refreshAfterSeconds.

import router from '@system.router';
import flowLib from '../../common/data/flow.js';
import view from '../../common/lib/view.js';

let flow = null;

export default {
  data: {
    headline: '',
    hasHeadline: false,
    orders: '--',
    offers: '--',
    drops: '--',
    unread: '--',
    note: '',
    hasNote: false,
    error: '',
    hasError: false,
    refreshLabel: '',
    disconnectLabel: '',
    confirming: false,
  },

  onInit() {
    const page = this;
    this.disconnectLabel = this.$t('strings.action_disconnect');
    this.render(null);
    flow = flowLib.attach(
      this,
      function (glance) {
        page.render(glance);
      },
      { auto: true }
    );
    flow.start();
  },

  onDestroy() {
    if (flow !== null) flow.stop();
    flow = null;
  },

  render(glance) {
    const page = this;
    const shown = view.today(glance, function (key, params) {
      return page.$t(key, params);
    });
    this.headline = shown.headline;
    this.hasHeadline = shown.headline !== '';
    this.orders = shown.orders;
    this.offers = shown.offers;
    this.drops = shown.drops;
    this.unread = shown.unread;
  },

  refresh() {
    if (flow === null) return;
    this.confirming = false;
    this.disconnectLabel = this.$t('strings.action_disconnect');
    flow.refresh();
  },

  open(uri) {
    if (flow === null || !flow.hasToken()) return;
    router.replace({ uri: uri });
  },

  openOrders() {
    this.open('pages/orders/orders');
  },

  openOffers() {
    this.open('pages/offers/offers');
  },

  openDrops() {
    this.open('pages/drops/drops');
  },

  /** Two taps: the first asks, the second forgets the token and everything loaded with it. */
  disconnect() {
    if (flow === null) return;
    if (!this.confirming) {
      this.confirming = true;
      this.disconnectLabel = this.$t('strings.action_disconnect_confirm');
      return;
    }
    flow.signOut('');
  },
};
