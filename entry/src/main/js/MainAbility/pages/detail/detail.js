// Order detail: where one parcel is. It makes no request: the Orders page passes everything in as page
// parameters, already worded. Read only: there is nothing to press but Back. No address, no name and no tracking
// number are shown, because the glance carries none.

import router from '@system.router';

export default {
  data: {
    // Page parameters (see common/lib/view.js, orderDetail). An empty string hides that row.
    orderTitle: '',
    status: '',
    arrives: '',
    carrier: '',
    latest: '',
    shipped: '',
    delivered: '',
    reference: '',
    // Derived in onInit: HML conditions stay plain booleans.
    found: false,
    missing: true,
    hasArrives: false,
    hasCarrier: false,
    hasLatest: false,
    hasShipped: false,
    hasDelivered: false,
    hasReference: false,
  },

  onInit() {
    this.found = this.orderTitle !== '';
    this.missing = !this.found;
    this.hasArrives = this.found && this.arrives !== '';
    this.hasCarrier = this.found && this.carrier !== '';
    this.hasLatest = this.found && this.latest !== '';
    this.hasShipped = this.found && this.shipped !== '';
    this.hasDelivered = this.found && this.delivered !== '';
    this.hasReference = this.found && this.reference !== '';
  },

  back() {
    router.replace({ uri: 'pages/orders/orders' });
  },
};
