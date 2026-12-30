// The fake watch behind the @system.* stubs. Tests reset it, script its network, then read what the app did.

export const watch = {
  storage: new Map(),
  files: new Map(),
  routes: [],
  requests: [],
  keepScreenOn: null,
  /** (request) => { code, data, headers } to answer, { fail: code } to fail, or null to never answer. */
  respond: () => ({ fail: 7 }),
};

export function resetWatch() {
  watch.storage.clear();
  watch.files.clear();
  watch.routes.length = 0;
  watch.requests.length = 0;
  watch.keepScreenOn = null;
  watch.respond = () => ({ fail: 7 });
}

/** An answer with a status, a JSON body and headers, for `serve` and `answer`. */
export function reply(status, body = { error: { code: 'x', message: 'x' } }, headers = {}) {
  return { reply: true, status, body, headers };
}

function toResponse(answer, request) {
  if (typeof answer === 'function') answer = answer(request);
  if (answer === null) return null;
  if (typeof answer === 'number') answer = reply(answer);
  if (answer && answer.fail !== undefined) return answer;
  if (answer && answer.reply === true) {
    const data = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body);
    return { code: answer.status, data, headers: answer.headers };
  }
  return { code: 200, data: JSON.stringify(answer), headers: {} };
}

/**
 * Answer requests from a table of "path?query" (below /api/v1) -> a body (sent as a 200), a status, a reply(),
 * { fail: code }, null (never answers) or a function returning one of those. A path that is not in the table
 * is a 404, which is also what production answers for a route that is not deployed.
 */
export function serve(table) {
  watch.respond = (request) => {
    const key = request.url.replace('https://crossly.net/api/v1', '');
    if (!(key in table)) return toResponse(reply(404, { message: 'Route GET:' + key + ' not found', error: 'Not Found', statusCode: 404 }), request);
    return toResponse(table[key], request);
  };
}

/** The same answer to every request. */
export function answer(value) {
  watch.respond = (request) => toResponse(value, request);
}
