import { watch } from './watch.mjs';

export default {
  get(options) {
    const value = watch.storage.has(options.key) ? watch.storage.get(options.key) : options.default;
    if (options.success) options.success(value);
  },
  set(options) {
    // The real limit: a value must be shorter than 128 bytes.
    if (typeof options.value !== 'string' || Buffer.byteLength(options.value) >= 128) {
      if (options.fail) options.fail('value too long', 202);
      return;
    }
    watch.storage.set(options.key, options.value);
    if (options.success) options.success();
  },
  delete(options) {
    watch.storage.delete(options.key);
    if (options.success) options.success();
  },
  clear(options) {
    watch.storage.clear();
    if (options && options.success) options.success();
  },
};
