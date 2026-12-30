// The first page: decides between Today and Not connected, then gets out of the way.

import router from '@system.router';
import session from '../../common/data/session.js';

let alive = false;

export default {
  data: {},
  onInit() {
    alive = true;
    session.store().getToken(function (token) {
      if (!alive) return;
      router.replace({ uri: token === null ? 'pages/connect/connect' : 'pages/today/today' });
    });
  },
  onDestroy() {
    alive = false;
  },
};
