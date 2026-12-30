import { watch } from './watch.mjs';

export default {
  setKeepScreenOn(options) {
    watch.keepScreenOn = options.keepScreenOn;
  },
};
