// The data layer: the HTTP provider, the one-call API client and what the watch stores, against the fake watch
// in test/stubs. Error bodies are the contract's own examples.

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import config from '../entry/src/main/js/MainAbility/common/config.js';
import apiLib from '../entry/src/main/js/MainAbility/common/data/api.js';
import providerLib from '../entry/src/main/js/MainAbility/common/data/provider.js';
import storeLib from '../entry/src/main/js/MainAbility/common/data/store.js';
import errors from '../entry/src/main/js/MainAbility/common/lib/errors.js';
import glanceLib from '../entry/src/main/js/MainAbility/common/lib/glance.js';
import { CHECK, fixture, GLANCE, NOW, TOKEN, TYPED } from './helpers.mjs';
import fetchStub from './stubs/system.fetch.mjs';
import fileStub from './stubs/system.file.mjs';
import storageStub from './stubs/system.storage.mjs';
import { answer, reply, resetWatch, serve, watch } from './stubs/watch.mjs';

const GLANCE_FILE = 'internal://app/glance.json';
const NO_INFO = { required: null, retryAfter: null };

function provider(extra = {}) {
  return providerLib.createHttpProvider({ fetch: fetchStub, base: config.API_BASE, token: TOKEN, userAgent: config.USER_AGENT, ...extra });
}

function api(extra = {}) {
  return apiLib.createApi(provider(extra), config);
}

function store() {
  return storeLib.createStore(storageStub, fileStub);
}

/** Call an (args..., done) function and return what done received, which must have been called exactly once. */
function once(run) {
  const calls = [];
  run((...args) => calls.push(args));
  assert.equal(calls.length, 1, 'the callback runs exactly once');
  return calls[0];
}

function get(extra) {
  return once((done) => provider(extra).get(['buyer', 'glance'], [['orders', '10'], ['limit', '5']], done));
}

beforeEach(resetWatch);

// ---------- provider

test('provider: one GET with the bearer token, over HTTPS, asking for JSON', () => {
  serve({ [GLANCE]: fixture('empty') });
  const [failure, body, info] = get();
  assert.equal(failure, null);
  assert.deepEqual(body, fixture('empty'));
  assert.deepEqual(info, NO_INFO);
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5');
  assert.equal(watch.requests[0].method, 'GET');
  assert.equal(watch.requests[0].header.Authorization, 'Bearer ' + TOKEN);
  assert.equal(watch.requests[0].header.Accept, 'application/json');
  assert.equal(watch.requests[0].header['User-Agent'], config.USER_AGENT);
  assert.ok(JSON.stringify(watch.requests[0].header).length < 2048, 'Huawei caps a request header at 2 KB');
});

test('provider: a base that is not https is refused before anything is sent', () => {
  for (const base of ['http://crossly.net/api', 'crossly.net/api', '', 'ftp://crossly.net']) {
    const [failure] = get({ base });
    assert.equal(failure, errors.NETWORK, base);
  }
  assert.equal(watch.requests.length, 0);
});

test('provider: every status has its failure', () => {
  const cases = [
    [401, errors.UNAUTHORIZED],
    [403, errors.FORBIDDEN],
    [429, errors.LIMITED],
    [400, errors.SERVER],
    [404, errors.SERVER],
    [500, errors.SERVER],
    [502, errors.SERVER],
    [503, errors.SERVER],
  ];
  for (const [status, expected] of cases) {
    answer(status);
    const [failure, body] = get();
    assert.equal(failure, expected, String(status));
    assert.equal(body, null);
  }
});

test('provider: the 401 bodies of both doors are a 401 whatever they say', () => {
  for (const name of ['401-invalid-token', '401-missing-authorization', '401-phone-door']) {
    answer(reply(401, fixture(name)));
    assert.deepEqual(get(), [errors.UNAUTHORIZED, null, NO_INFO], name);
  }
  answer(reply(401, '<html>login</html>'));
  assert.equal(get()[0], errors.UNAUTHORIZED, 'the status decides, never the body');
});

test('provider: a 403 says which permission is missing when Crossly names it', () => {
  answer(reply(403, fixture('403-insufficient-scope')));
  assert.deepEqual(get(), [errors.FORBIDDEN, null, { required: 'buyer:orders:read', retryAfter: null }]);
  for (const required of [undefined, null, 5, '', '<b>x</b>', 'buyer:orders:read and more', 'x'.repeat(60), 'BUYER:ORDERS:READ']) {
    answer(reply(403, { error: { code: 'insufficient_scope', message: 'x', required, have: [] } }));
    assert.deepEqual(get(), [errors.FORBIDDEN, null, NO_INFO], JSON.stringify(required));
  }
  answer(reply(403, 'Forbidden'));
  assert.deepEqual(get(), [errors.FORBIDDEN, null, NO_INFO]);
});

test('provider: a 429 gives the wait from Retry-After, else from the rate limiter\'s body', () => {
  // The rate limiter's own body: `error` is a string there, not an object.
  const limiter = fixture('429-rate-limiter');
  assert.equal(typeof limiter.error, 'string');
  answer(reply(429, limiter, { 'Retry-After': '30' }));
  assert.deepEqual(get(), [errors.LIMITED, null, { required: null, retryAfter: 30 }]);
  answer(reply(429, limiter, { 'retry-after': 45 }));
  assert.equal(get()[2].retryAfter, 45, 'the header name in any case');
  answer(reply(429, limiter));
  assert.equal(get()[2].retryAfter, 12, 'no header: the body says 12');
  answer(reply(429, { error: 'Too Many Requests' }));
  assert.equal(get()[2].retryAfter, null);
  answer(reply(429, 'slow down'));
  assert.equal(get()[2].retryAfter, null);
  answer(reply(429, limiter, { 'Retry-After': 'Wed, 30 Dec 2026 18:10:00 GMT' }));
  assert.equal(get()[2].retryAfter, 12, 'a date is not read; the body is');
  answer(reply(429, {}, { 'Retry-After': '999999999' }));
  assert.equal(get()[2].retryAfter, 86400, 'never longer than a day');
  answer(reply(429, {}, { 'Retry-After': '-5' }));
  assert.equal(get()[2].retryAfter, null);
  answer(reply(429, {}, { 'Retry-After': '0.2' }));
  assert.equal(get()[2].retryAfter, 1);
});

test('provider: a 200 that is not a JSON object could not be read', () => {
  for (const body of ['<html>Sign in to the hotel Wi-Fi</html>', '[1,2]', '"ok"', '', '{"cut":']) {
    answer(reply(200, body));
    assert.deepEqual(get(), [errors.UNREADABLE, null, NO_INFO], body);
  }
});

test('provider: no answer is a network failure; firmware that reports a status through fail keeps its meaning', () => {
  answer({ fail: 7 });
  assert.equal(get()[0], errors.NETWORK);
  watch.respond = () => ({ fail: 'timeout' });
  assert.equal(get()[0], errors.NETWORK);
  for (const [code, expected] of [[401, errors.UNAUTHORIZED], [403, errors.FORBIDDEN], [429, errors.LIMITED], [404, errors.SERVER], [503, errors.SERVER]]) {
    watch.respond = () => ({ fail: code });
    assert.equal(get()[0], expected, String(code));
  }
});

test('provider: a request that never answers fails when the watchdog fires, once', () => {
  watch.respond = () => null;
  const timers = [];
  const cleared = [];
  const calls = [];
  provider({
    timeoutMs: 40000,
    setTimer: (callback, ms) => { timers.push({ callback, ms }); return timers.length; },
    clearTimer: (id) => cleared.push(id),
  }).get(['buyer', 'glance'], null, (...args) => calls.push(args));
  assert.equal(calls.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 40000);
  timers[0].callback();
  assert.deepEqual(calls, [[errors.NETWORK, null, NO_INFO]]);
  timers[0].callback();
  assert.equal(calls.length, 1);
});

test('provider: an answer stops the watchdog, and a late second answer is ignored', () => {
  let captured = null;
  const cleared = [];
  const calls = [];
  const slow = { fetch(options) { captured = options; } };
  providerLib.createHttpProvider({
    fetch: slow, base: config.API_BASE, token: TOKEN, timeoutMs: 40000,
    setTimer: () => 'timer-1',
    clearTimer: (id) => cleared.push(id),
  }).get(['buyer', 'glance'], null, (...args) => calls.push(args));
  captured.success({ code: 200, data: JSON.stringify(fixture('empty')), headers: {} });
  captured.success({ code: 500, data: '', headers: {} });
  captured.fail('late', 7);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], null);
  assert.deepEqual(cleared, ['timer-1']);
});

test('provider: a fetch module that throws, or answers with nothing, is a failure and not a crash', () => {
  const throwing = { fetch() { throw new Error('no network stack'); } };
  const [failure] = once((done) => providerLib.createHttpProvider({ fetch: throwing, base: config.API_BASE, token: TOKEN }).get(['buyer', 'glance'], null, done));
  assert.equal(failure, errors.NETWORK);
  const empty = { fetch(options) { options.success(undefined); } };
  const [second] = once((done) => providerLib.createHttpProvider({ fetch: empty, base: config.API_BASE, token: TOKEN }).get(['buyer', 'glance'], null, done));
  assert.equal(second, errors.NETWORK);
});

// ---------- api

test('api: the glance is one request with the configured sizes, read into what the screens use', () => {
  serve({ [GLANCE]: fixture('busy') });
  const [failure, glance] = once((done) => api().glance(done));
  assert.equal(failure, null);
  assert.deepEqual(glance, glanceLib.normalize(fixture('busy')));
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=' + config.GLANCE_ORDERS + '&limit=' + config.GLANCE_LIMIT);
  assert.ok(config.GLANCE_ORDERS >= 0 && config.GLANCE_ORDERS <= 10, 'orders is 0 to 10');
  assert.ok(config.GLANCE_LIMIT >= 0 && config.GLANCE_LIMIT <= 5, 'limit is 0 to 5');
});

test('api: a token check asks for the counts only', () => {
  serve({ [CHECK]: fixture('orders-only') });
  assert.deepEqual(once((done) => api().checkToken(done)), [null, NO_INFO]);
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=0&limit=0');
  assert.equal(watch.requests[0].header.Authorization, 'Bearer ' + TOKEN);
});

test('api: a token check tells a bad token from a token it could not check', () => {
  const cases = [
    [reply(401, fixture('401-invalid-token')), errors.UNAUTHORIZED],
    [reply(403, fixture('403-insufficient-scope')), errors.FORBIDDEN],
    [reply(404, { message: 'Route GET:/api/v1/buyer/glance not found', error: 'Not Found', statusCode: 404 }), errors.SERVER],
    [reply(429, fixture('429-rate-limiter')), errors.LIMITED],
    [500, errors.SERVER],
    [{ fail: 7 }, errors.NETWORK],
    [reply(200, '<html></html>'), errors.UNREADABLE],
    [reply(200, {}), errors.UNREADABLE],
  ];
  for (const [response, expected] of cases) {
    answer(response);
    assert.equal(once((done) => api().checkToken(done))[0], expected, JSON.stringify(response));
  }
  answer(reply(403, fixture('403-insufficient-scope')));
  assert.equal(once((done) => api().checkToken(done))[1].required, 'buyer:orders:read');
});

test('api: a 200 with none of the glance\'s fields could not be read; it is never an empty account', () => {
  for (const body of [{}, { ok: true }, { data: fixture('busy') }, { error: { code: 'x' } }]) {
    answer(reply(200, body));
    const [failure, glance] = once((done) => api().glance(done));
    assert.equal(failure, errors.UNREADABLE, JSON.stringify(body));
    assert.equal(glance, null);
  }
});

test('api: failures pass through with what they said', () => {
  answer(reply(429, fixture('429-rate-limiter'), { 'Retry-After': '12' }));
  assert.deepEqual(once((done) => api().glance(done)), [errors.LIMITED, null, { required: null, retryAfter: 12 }]);
  answer(reply(401, fixture('401-invalid-token')));
  assert.deepEqual(once((done) => api().glance(done)), [errors.UNAUTHORIZED, null, NO_INFO]);
  answer({ fail: 7 });
  assert.deepEqual(once((done) => api().glance(done)), [errors.NETWORK, null, NO_INFO]);
});

test('api: a cancelled client delivers nothing', () => {
  let captured = null;
  const calls = [];
  const client = apiLib.createApi(providerLib.createHttpProvider({ fetch: { fetch(options) { captured = options; } }, base: config.API_BASE, token: TOKEN }), config);
  client.glance((...args) => calls.push(args));
  client.cancel();
  captured.success({ code: 200, data: JSON.stringify(fixture('busy')), headers: {} });
  assert.equal(calls.length, 0);
});

test('api: read only. Every request is a GET of the glance and nothing else', () => {
  serve({ [GLANCE]: fixture('busy'), [CHECK]: fixture('empty') });
  const client = api();
  client.glance(() => {});
  client.checkToken(() => {});
  client.glance(() => {});
  assert.equal(watch.requests.length, 3);
  for (const request of watch.requests) {
    assert.equal(request.method, 'GET');
    assert.ok(request.url.startsWith('https://crossly.net/api/v1/buyer/glance?'), request.url);
  }
  assert.deepEqual(Object.keys(client).sort(), ['cancel', 'checkToken', 'glance']);
});

// ---------- store

test('store: the token round-trips through one storage value, and only a Crossly token is kept', () => {
  assert.deepEqual(once((done) => store().getToken(done)), [null]);
  assert.deepEqual(once((done) => store().setToken(TOKEN, done)), [true]);
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.ok(Buffer.byteLength(TOKEN) < 128, 'a storage value must be shorter than 128 bytes');
  assert.deepEqual(once((done) => store().getToken(done)), [TOKEN]);
  for (const bad of ['', 'not a token', TOKEN + 'x', 'Bearer ' + TOKEN, null]) {
    assert.deepEqual(once((done) => store().setToken(bad, done)), [false], String(bad));
  }
  assert.equal(watch.storage.get('token'), TOKEN);
  watch.storage.set('token', 'garbage');
  assert.deepEqual(once((done) => store().getToken(done)), [null], 'a damaged value is not a token');
});

test('store: a half-typed token is kept as a draft, and a damaged draft is dropped', () => {
  assert.deepEqual(once((done) => store().getDraft(done)), ['']);
  store().setDraft('a3b1c2');
  assert.equal(watch.storage.get('draft'), 'a3b1c2');
  assert.deepEqual(once((done) => store().getDraft(done)), ['a3b1c2']);
  store().setDraft(TYPED);
  assert.deepEqual(once((done) => store().getDraft(done)), [TYPED]);
  store().setDraft('');
  assert.equal(watch.storage.has('draft'), false);
  watch.storage.set('draft', 'NOT-A-DRAFT');
  assert.deepEqual(once((done) => store().getDraft(done)), ['']);
});

test('store: the time Crossly asked the watch to wait until', () => {
  assert.deepEqual(once((done) => store().getRetryAt(done)), [0]);
  store().setRetryAt(NOW + 12000);
  assert.equal(watch.storage.get('retry'), String(NOW + 12000));
  assert.deepEqual(once((done) => store().getRetryAt(done)), [NOW + 12000]);
  store().setRetryAt(0);
  assert.equal(watch.storage.has('retry'), false);
  for (const junk of ['soon', '-5', 'NaN', '']) {
    watch.storage.set('retry', junk);
    assert.deepEqual(once((done) => store().getRetryAt(done)), [0], junk);
  }
  store().setRetryAt(NaN);
  assert.equal(watch.storage.has('retry'), false);
});

test('store: the last answer goes to a file, because it is far larger than one storage value may be', () => {
  const glance = glanceLib.normalize(fixture('busy'));
  assert.deepEqual(once((done) => store().getGlance(done)), [null]);
  assert.deepEqual(once((done) => store().setGlance({ at: NOW, glance }, done)), [true]);
  const text = watch.files.get(GLANCE_FILE);
  assert.ok(Buffer.byteLength(text) > 127, 'more than a storage value holds');
  assert.ok(Buffer.byteLength(text) < 8192, 'and small: ' + Buffer.byteLength(text) + ' bytes');
  assert.equal(watch.storage.size, 0, 'nothing of it is put in storage values');
  assert.deepEqual(once((done) => store().getGlance(done)), [{ at: NOW, glance }]);
  // The largest answer the API gives (orders=10, limit=5) still fits comfortably.
  const big = fixture('busy');
  big.orders.items = Array.from({ length: 10 }, (unused, i) => ({ ...big.orders.items[0], id: 'order-' + i, title: 'T'.repeat(64), lastEvent: 'E'.repeat(80) }));
  big.offers.items = Array.from({ length: 5 }, (unused, i) => ({ ...big.offers.items[0], id: 'offer-' + i, title: 'T'.repeat(64) }));
  big.priceDrops.items = Array.from({ length: 5 }, (unused, i) => ({ ...big.priceDrops.items[1], slug: 'slug-' + i, title: 'T'.repeat(64), listName: 'L'.repeat(40) }));
  store().setGlance({ at: NOW, glance: glanceLib.normalize(big) });
  assert.ok(Buffer.byteLength(watch.files.get(GLANCE_FILE)) < 8192);
  assert.equal(once((done) => store().getGlance(done))[0].glance.orders.items.length, 10);
});

test('store: a damaged, foreign or outdated cache file is no cache', () => {
  const good = JSON.stringify({ v: 1, at: NOW, glance: glanceLib.normalize(fixture('busy')) });
  for (const text of ['', 'not json', '[]', '{}', '{"v":2,"at":1,"glance":{}}', good.replace('"v":1', '"v":3'), '{"v":1,"at":1,"glance":{}}', '{"v":1,"glance":{"unreadMessages":1}}', '{"v":1,"at":"x","glance":{"unreadMessages":1}}', good.slice(0, 200)]) {
    watch.files.set(GLANCE_FILE, text);
    assert.deepEqual(once((done) => store().getGlance(done)), [null], text.slice(0, 40));
  }
  watch.files.set(GLANCE_FILE, good);
  assert.equal(once((done) => store().getGlance(done))[0].at, NOW);
});

test('store: what is read back from the file goes through the same reader as a fresh answer', () => {
  const stored = glanceLib.normalize(fixture('busy'));
  stored.orders.items[0].stage = 'teleporting';
  stored.orders.items.push({ title: 'no id' });
  stored.offers.items[0].kind = 'mystery';
  stored.unreadMessages = 'lots';
  stored.extra = { secret: 'x' };
  watch.files.set(GLANCE_FILE, JSON.stringify({ v: 1, at: NOW, glance: stored }));
  const [cache] = once((done) => store().getGlance(done));
  assert.equal(cache.glance.orders.items.length, 3);
  assert.equal(cache.glance.orders.items[0].stage, 'in_transit');
  assert.equal(cache.glance.offers.items.length, 1);
  assert.equal(cache.glance.unreadMessages, null);
  assert.equal('extra' in cache.glance, false);
});

test('store: disconnect forgets the token and everything read with it', () => {
  const s = store();
  s.setToken(TOKEN);
  s.setDraft('a3b1');
  s.setRetryAt(NOW + 5000);
  s.setGlance({ at: NOW, glance: glanceLib.normalize(fixture('busy')) });
  assert.equal(watch.storage.size, 3);
  assert.equal(watch.files.size, 1);
  once((done) => s.disconnect(done));
  assert.equal(watch.storage.size, 0);
  assert.equal(watch.files.size, 0);
  once((done) => s.disconnect(done));
  assert.deepEqual(once((done) => s.getToken(done)), [null]);
});

test('store: storage and file modules that fail or throw give safe defaults', () => {
  const failing = {
    get(options) { options.fail('broken', 200); },
    set(options) { options.fail('broken', 200); },
    delete(options) { options.fail('broken', 200); },
  };
  const throwing = {
    get() { throw new Error('x'); },
    set() { throw new Error('x'); },
    delete() { throw new Error('x'); },
    readText() { throw new Error('x'); },
    writeText() { throw new Error('x'); },
  };
  const failingFile = {
    readText(options) { options.fail('broken', 300); },
    writeText(options) { options.fail('broken', 300); },
    delete(options) { options.fail('broken', 300); },
  };
  for (const s of [storeLib.createStore(failing, failingFile), storeLib.createStore(throwing, throwing)]) {
    assert.deepEqual(once((done) => s.getToken(done)), [null]);
    assert.deepEqual(once((done) => s.setToken(TOKEN, done)), [false]);
    assert.deepEqual(once((done) => s.getDraft(done)), ['']);
    assert.deepEqual(once((done) => s.getRetryAt(done)), [0]);
    assert.deepEqual(once((done) => s.getGlance(done)), [null]);
    assert.deepEqual(once((done) => s.setGlance({ at: NOW, glance: glanceLib.normalize(fixture('empty')) }, done)), [false]);
    once((done) => s.disconnect(done));
  }
});

test('store: the stand-in storage holds the platform\'s line: a value of 128 bytes or more is refused', () => {
  const results = [];
  storageStub.set({ key: 'k', value: 'x'.repeat(127), success: () => results.push('ok'), fail: () => results.push('fail') });
  storageStub.set({ key: 'k', value: 'x'.repeat(128), success: () => results.push('ok'), fail: () => results.push('fail') });
  assert.deepEqual(results, ['ok', 'fail']);
  // The store itself refuses earlier, at 120 characters, and never needs more than a token (58).
  assert.deepEqual(once((done) => store().setRetryAt(Number('9'.repeat(15)), done)), [true]);
});
