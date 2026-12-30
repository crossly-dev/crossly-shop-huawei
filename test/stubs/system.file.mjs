import { watch } from './watch.mjs';

export default {
  readText(options) {
    if (!watch.files.has(options.uri)) {
      if (options.fail) options.fail('no such file', 301);
      return;
    }
    if (options.success) options.success({ text: watch.files.get(options.uri) });
  },
  writeText(options) {
    watch.files.set(options.uri, options.text);
    if (options.success) options.success();
  },
  delete(options) {
    if (!watch.files.has(options.uri)) {
      if (options.fail) options.fail('no such file', 301);
      return;
    }
    watch.files.delete(options.uri);
    if (options.success) options.success();
  },
};
