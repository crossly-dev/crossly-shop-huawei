import { watch } from './watch.mjs';

export default {
  fetch(options) {
    watch.requests.push({ url: options.url, method: options.method, header: { ...options.header } });
    const answer = watch.respond(options);
    if (answer === null) return;
    if (answer.fail !== undefined) {
      if (options.fail) options.fail(undefined, answer.fail);
    } else if (options.success) {
      options.success({ code: answer.code, data: answer.data, headers: answer.headers || {} });
    }
    if (options.complete) options.complete();
  },
};
