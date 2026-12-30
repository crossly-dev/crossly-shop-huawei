import { watch } from './watch.mjs';

export default {
  replace(options) {
    watch.routes.push({ uri: options.uri, params: options.params || {} });
  },
};
