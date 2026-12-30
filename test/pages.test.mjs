// The pages themselves, driven through a stand-in for the page runtime (test/harness.mjs) against a fake watch
// (test/stubs). These cover what a shopper goes through: connect, Today, Orders and one order, Offers, Price
// drops, a dead token, a watch that cannot reach Crossly. The clock is fixed at 2026-12-30 18:05 UTC and timers
// only move when a test moves them.

import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';

import config from '../entry/src/main/js/MainAbility/common/config.js';
import glanceLib from '../entry/src/main/js/MainAbility/common/lib/glance.js';
import view from '../entry/src/main/js/MainAbility/common/lib/view.js';
import { loadPage, mount, t, unmount } from './harness.mjs';
import { CHECK, fixture, GLANCE, NOW, TOKEN, TYPED } from './helpers.mjs';
import { answer, reply, resetWatch, serve, watch } from './stubs/watch.mjs';

const GLANCE_FILE = 'internal://app/glance.json';
const MINUTE = 60000;
const NOT_DEPLOYED = reply(404, { message: 'Route GET:/api/v1/buyer/glance not found', error: 'Not Found', statusCode: 404 });

const index = await loadPage('index');
const connect = await loadPage('connect');
const keypad = await loadPage('keypad');
const today = await loadPage('today');
const orders = await loadPage('orders');
const detail = await loadPage('detail');
const offers = await loadPage('offers');
const drops = await loadPage('drops');

function lastRoute() {
  return watch.routes[watch.routes.length - 1];
}

function type(page, text) {
  for (const ch of text) page.press(page.keys.indexOf(ch));
}

/** A connected watch: the token in storage and, unless `body` is null, a last answer read `ageMs` ago. */
function connected(body = null, ageMs = MINUTE) {
  watch.storage.set('token', TOKEN);
  if (body !== null) {
    watch.files.set(GLANCE_FILE, JSON.stringify({ v: 1, at: NOW - ageMs, glance: glanceLib.normalize(body) }));
  }
}

function numbers(page) {
  return { orders: page.orders, offers: page.offers, drops: page.drops, unread: page.unread };
}

const BUSY_NUMBERS = { orders: '4', offers: '2', drops: '3', unread: '2' };
const UNKNOWN = { orders: '--', offers: '--', drops: '--', unread: '--' };

beforeEach(() => {
  resetWatch();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
});

afterEach(() => {
  mock.timers.reset();
});

// ---------- start and connect

test('start: no token goes to Not connected, a token goes to Today, and neither makes a request', () => {
  unmount(mount(index));
  assert.equal(lastRoute().uri, 'pages/connect/connect');
  watch.storage.set('token', TOKEN);
  unmount(mount(index));
  assert.equal(lastRoute().uri, 'pages/today/today');
  watch.storage.set('token', 'something else');
  unmount(mount(index));
  assert.equal(lastRoute().uri, 'pages/connect/connect', 'a stored value that is not a Crossly token is no token');
  assert.equal(watch.requests.length, 0);
});

test('connect: explains how, says when the old token was refused, and opens the keypad', () => {
  const page = mount(connect);
  assert.equal(page.rejected, false);
  page.enterToken();
  assert.equal(lastRoute().uri, 'pages/keypad/keypad');
  assert.equal(mount(connect, { reason: 'rejected' }).rejected, true);
  assert.equal(mount(connect, { reason: '' }).rejected, false);
  for (const step of ['connect_step_1', 'connect_step_2', 'connect_step_3', 'connect_step_4']) {
    assert.ok(t('strings.' + step).length <= 104, step + ' fits its four lines');
  }
});

// ---------- keypad

test('keypad: typing 40 characters connects the watch, checked with the glance itself', () => {
  serve({ [CHECK]: fixture('empty') });
  const page = mount(keypad);
  assert.equal(page.keys.length, 36);
  assert.equal(watch.keepScreenOn, true);
  assert.equal(page.progress, '0 of 40');
  type(page, TYPED.slice(0, 10));
  assert.equal(page.progress, '10 of 40');
  assert.equal(page.shown, 'a3b1 c2d4 k9');
  assert.equal(page.hint, t('strings.keypad_part_secret'));
  page.submit();
  assert.equal(watch.requests.length, 0, 'an incomplete token is never sent');
  type(page, TYPED.slice(10));
  assert.equal(page.progress, '40 of 40');
  assert.equal(page.hint, t('strings.keypad_ready'));
  type(page, 'zz');
  assert.equal(page.typed, TYPED, 'nothing is added past 40');
  page.submit();
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=0&limit=0');
  assert.equal(watch.requests[0].method, 'GET');
  assert.equal(watch.requests[0].header.Authorization, 'Bearer ' + TOKEN);
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.storage.has('draft'), false);
  assert.equal(lastRoute().uri, 'pages/today/today');
  unmount(page);
  assert.equal(watch.keepScreenOn, false);
  assert.equal(watch.storage.has('draft'), false, 'leaving the page does not write the secret back as a draft');
});

test('keypad: the first 8 characters only take 0-9 and a-f', () => {
  const page = mount(keypad);
  type(page, 'a3');
  page.press(page.keys.indexOf('g'));
  assert.equal(page.typed, 'a3');
  assert.equal(page.hint, t('strings.keypad_bad_id'));
  page.press(page.keys.indexOf('f'));
  assert.equal(page.typed, 'a3f');
  page.press(99);
  assert.equal(page.typed, 'a3f');
  unmount(page);
});

test('keypad: delete, clear, and a draft that survives leaving the page', () => {
  const first = mount(keypad);
  type(first, 'a3b1c2');
  first.erase();
  assert.equal(first.typed, 'a3b1c');
  unmount(first);
  assert.equal(watch.storage.get('draft'), 'a3b1c');
  const second = mount(keypad);
  assert.equal(second.typed, 'a3b1c');
  assert.equal(second.progress, '5 of 40');
  second.eraseAll();
  assert.equal(second.typed, '');
  assert.equal(watch.storage.has('draft'), false);
  second.erase();
  assert.equal(second.typed, '');
  second.back();
  assert.equal(lastRoute().uri, 'pages/connect/connect');
  unmount(second);
});

test('keypad: a token Crossly rejects (401) is not saved and stays editable', () => {
  serve({ [CHECK]: reply(401, fixture('401-invalid-token')) });
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  assert.equal(page.hint, t('strings.keypad_rejected'));
  assert.equal(page.busy, false);
  assert.equal(watch.storage.has('token'), false);
  assert.equal(page.typed, TYPED);
  assert.equal(watch.routes.length, 0);
  page.erase();
  assert.equal(page.typed.length, 39);
  unmount(page);
});

test('keypad: a token with none of the read permissions (403) is not saved, and the hint names what is missing', () => {
  serve({ [CHECK]: reply(403, fixture('403-insufficient-scope')) });
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  assert.equal(page.hint, 'Needs buyer:orders:read');
  assert.equal(page.busy, false);
  assert.equal(watch.storage.has('token'), false);
  assert.equal(page.typed, TYPED);
  assert.equal(watch.routes.length, 0);
  serve({ [CHECK]: reply(403, { error: { code: 'insufficient_scope', message: 'x' } }) });
  page.submit();
  assert.equal(page.hint, t('strings.keypad_no_scope'));
  assert.equal(watch.storage.has('token'), false);
  unmount(page);
});

test('keypad: a 404 (the route is not live yet) rejects nothing and discards nothing; it works once the route answers', () => {
  answer(NOT_DEPLOYED);
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  assert.equal(watch.requests.length, 1);
  assert.equal(page.hint, t('strings.keypad_failed'));
  assert.notEqual(page.hint, t('strings.keypad_rejected'));
  assert.equal(page.busy, false);
  assert.equal(page.typed, TYPED, 'what was typed is kept');
  assert.equal(watch.storage.get('draft'), TYPED, 'also across a screen timeout');
  assert.equal(watch.storage.has('token'), false);
  assert.equal(watch.routes.length, 0);
  // The same app, unchanged, on the day the route is deployed.
  serve({ [CHECK]: fixture('orders-only') });
  page.submit();
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.storage.has('draft'), false);
  assert.equal(lastRoute().uri, 'pages/today/today');
  unmount(page);
});

test('keypad: a server error, a rate limit or an unreadable answer cannot check the token either', () => {
  for (const response of [500, 503, reply(429, fixture('429-rate-limiter')), reply(200, '<html>Wi-Fi sign in</html>'), reply(200, {})]) {
    resetWatch();
    answer(response);
    const page = mount(keypad);
    type(page, TYPED);
    page.submit();
    assert.equal(page.hint, t('strings.keypad_failed'), JSON.stringify(response));
    assert.equal(page.typed, TYPED);
    assert.equal(watch.storage.has('token'), false);
    assert.equal(watch.routes.length, 0);
    unmount(page);
  }
});

test('keypad: with no connection the token is kept for another try', () => {
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  assert.equal(page.hint, t('strings.keypad_no_network'));
  assert.equal(page.typed, TYPED);
  assert.equal(watch.storage.has('token'), false);
  unmount(page);
  assert.equal(watch.storage.get('draft'), TYPED);
});

test('keypad: while Crossly has not answered the keys do nothing, and the wait ends after 40 seconds', () => {
  watch.respond = () => null;
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  assert.equal(page.busy, true);
  assert.equal(page.hint, t('strings.keypad_checking'));
  page.erase();
  page.eraseAll();
  page.submit();
  page.back();
  assert.equal(page.typed, TYPED);
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.routes.length, 0);
  mock.timers.tick(config.REQUEST_TIMEOUT_MS);
  assert.equal(page.busy, false);
  assert.equal(page.hint, t('strings.keypad_no_network'));
  unmount(page);
});

test('keypad: a token the watch cannot store is reported, not silently dropped', () => {
  serve({ [CHECK]: fixture('empty') });
  const page = mount(keypad);
  type(page, TYPED);
  watch.storage.set = () => {
    throw new Error('storage is full');
  };
  try {
    page.submit();
  } finally {
    delete watch.storage.set;
  }
  assert.equal(page.hint, t('strings.keypad_not_saved'));
  assert.equal(page.busy, false);
  assert.equal(watch.storage.has('token'), false);
  assert.equal(watch.routes.length, 0);
  unmount(page);
});

test('keypad: an answer that arrives after the page is gone saves nothing', () => {
  let pending = null;
  watch.respond = (options) => {
    pending = options;
    return null;
  };
  const page = mount(keypad);
  type(page, TYPED);
  page.submit();
  unmount(page);
  pending.success({ code: 200, data: JSON.stringify(fixture('empty')), headers: {} });
  assert.equal(watch.storage.has('token'), false);
  assert.equal(watch.routes.length, 0);
});

// ---------- Today

test('today: a first open loads the busy account with one request', () => {
  connected();
  serve({ [GLANCE]: fixture('busy') });
  const page = mount(today);
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5');
  assert.equal(watch.requests[0].method, 'GET');
  assert.equal(watch.requests[0].header.Authorization, 'Bearer ' + TOKEN);
  assert.equal(page.headline, "Out for delivery: Nike Dunk Low Panda, men's 10.5");
  assert.equal(page.hasHeadline, true);
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.note, 'Updated 6:05 PM');
  assert.equal(page.hasNote, true);
  assert.equal(page.hasError, false);
  assert.equal(page.refreshLabel, 'Refresh');
  assert.deepEqual(JSON.parse(watch.files.get(GLANCE_FILE)), { v: 1, at: NOW, glance: glanceLib.normalize(fixture('busy')) });
  unmount(page);
});

test('today: without a token it goes to Not connected and asks nothing', () => {
  const page = mount(today);
  assert.deepEqual(lastRoute(), { uri: 'pages/connect/connect', params: { reason: '' } });
  assert.equal(watch.requests.length, 0);
  page.refresh();
  page.openOrders();
  assert.equal(watch.requests.length, 0);
  assert.equal(watch.routes.length, 1);
  unmount(page);
});

test('today: an answer read less than two minutes ago is shown as it is, with no request', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(today);
  assert.equal(watch.requests.length, 0);
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.note, 'Updated 6:04 PM');
  assert.equal(page.hasError, false);
  unmount(page);
});

test('today: an old answer shows at once and is replaced when the fresh one arrives', () => {
  connected(fixture('empty'), 10 * MINUTE);
  let pending = null;
  watch.respond = (options) => {
    pending = options;
    return null;
  };
  const page = mount(today);
  assert.equal(watch.requests.length, 1);
  assert.equal(page.headline, 'Nothing new');
  assert.deepEqual(numbers(page), { orders: '0', offers: '0', drops: '0', unread: '0' });
  assert.equal(page.note, 'Updating');
  pending.success({ code: 200, data: JSON.stringify(fixture('busy')), headers: {} });
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.note, 'Updated 6:05 PM');
  unmount(page);
});

test('today: a refresh that gets no answer keeps the last numbers and says since when', () => {
  connected(fixture('busy'), 10 * MINUTE);
  watch.respond = () => null;
  const page = mount(today);
  assert.equal(page.note, 'Updating');
  mock.timers.tick(config.REQUEST_TIMEOUT_MS);
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.note, 'Not updated since 5:55 PM');
  assert.equal(page.error, t('strings.error_network'));
  assert.equal(page.hasError, true);
  assert.equal(page.refreshLabel, 'Try again');
  assert.equal(watch.storage.get('token'), TOKEN);
  unmount(page);
});

test('today: a 401 forgets the token and everything read with it, and returns to Not connected', () => {
  connected(fixture('busy'), 10 * MINUTE);
  watch.storage.set('draft', 'a3b1');
  answer(reply(401, fixture('401-invalid-token')));
  const page = mount(today);
  assert.equal(watch.storage.size, 0);
  assert.equal(watch.files.size, 0);
  assert.deepEqual(lastRoute(), { uri: 'pages/connect/connect', params: { reason: 'rejected' } });
  page.refresh();
  assert.equal(watch.requests.length, 1, 'nothing more is asked with a dead token');
  unmount(page);
});

test('today: a 403 keeps the token and says which permission is missing', () => {
  connected();
  answer(reply(403, fixture('403-insufficient-scope')));
  const page = mount(today);
  assert.equal(page.error, t('strings.error_forbidden') + ' Missing: buyer:orders:read.');
  assert.deepEqual(numbers(page), UNKNOWN);
  assert.equal(page.hasHeadline, false);
  assert.equal(page.hasNote, false);
  assert.equal(page.refreshLabel, 'Try again');
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.routes.length, 0);
  assert.equal(watch.files.size, 0);
  unmount(page);
});

test('today: a 429 keeps the last answer and waits as long as Crossly said, also across reopening', () => {
  connected(fixture('busy'), 10 * MINUTE);
  answer(reply(429, fixture('429-rate-limiter'), { 'Retry-After': '30' }));
  const first = mount(today);
  assert.equal(watch.requests.length, 1);
  assert.deepEqual(numbers(first), BUSY_NUMBERS);
  assert.equal(first.error, 'Crossly is limiting requests. Try again in 30 s.');
  assert.equal(first.note, 'Not updated since 5:55 PM');
  assert.equal(watch.storage.get('retry'), String(NOW + 30000));
  unmount(first);

  const second = mount(today);
  assert.equal(watch.requests.length, 1, 'reopening inside the wait asks nothing');
  assert.deepEqual(numbers(second), BUSY_NUMBERS);
  unmount(second);

  mock.timers.tick(31000);
  serve({ [GLANCE]: fixture('empty') });
  const third = mount(today);
  assert.equal(watch.requests.length, 2, 'after the wait it asks again');
  assert.equal(third.headline, 'Nothing new');
  assert.equal(watch.storage.has('retry'), false);
  unmount(third);
});

test('today: a 429 that names no wait still backs off', () => {
  connected(fixture('busy'), 10 * MINUTE);
  answer(reply(429, { error: 'Too Many Requests' }));
  const page = mount(today);
  assert.equal(page.error, 'Crossly is limiting requests.');
  assert.equal(watch.storage.get('retry'), String(NOW + config.RETRY_DEFAULT_S * 1000));
  unmount(page);
  // The rate limiter's body carries the wait when there is no header.
  resetWatch();
  connected(fixture('busy'), 10 * MINUTE);
  answer(reply(429, fixture('429-rate-limiter')));
  const again = mount(today);
  assert.equal(again.error, 'Crossly is limiting requests. Try again in 12 s.');
  assert.equal(watch.storage.get('retry'), String(NOW + 12000));
  unmount(again);
});

test('today: a server error keeps the last answer; Try again recovers', () => {
  connected(fixture('busy'), 10 * MINUTE);
  answer(500);
  const page = mount(today);
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.headline, "Out for delivery: Nike Dunk Low Panda, men's 10.5");
  assert.equal(page.error, "Crossly couldn't load this right now.");
  assert.equal(page.note, 'Not updated since 5:55 PM');
  assert.equal(page.refreshLabel, 'Try again');
  serve({ [GLANCE]: fixture('empty') });
  page.refresh();
  assert.equal(watch.requests.length, 2);
  assert.equal(page.hasError, false);
  assert.equal(page.headline, 'Nothing new');
  assert.equal(page.note, 'Updated 6:05 PM');
  assert.equal(page.refreshLabel, 'Refresh');
  unmount(page);
});

test('today: while the route is not deployed (404) the watch stays connected and says it could not load', () => {
  connected();
  answer(NOT_DEPLOYED);
  const page = mount(today);
  assert.equal(page.error, "Crossly couldn't load this right now.");
  assert.deepEqual(numbers(page), UNKNOWN);
  assert.equal(page.hasHeadline, false);
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.routes.length, 0);
  // The day it is deployed, the same page loads.
  serve({ [GLANCE]: fixture('busy') });
  page.refresh();
  assert.deepEqual(numbers(page), BUSY_NUMBERS);
  assert.equal(page.hasError, false);
  unmount(page);
});

test('today: with no connection and nothing cached it says so and offers Try again', () => {
  connected();
  const page = mount(today);
  assert.equal(page.error, t('strings.error_network'));
  assert.deepEqual(numbers(page), UNKNOWN);
  assert.equal(page.hasNote, false);
  assert.equal(page.refreshLabel, 'Try again');
  unmount(page);
});

test('today: an answer that is not the glance is a failed read, never an empty account', () => {
  for (const response of [reply(200, {}), reply(200, { ok: true }), reply(200, '<html>portal</html>'), reply(200, '[]')]) {
    resetWatch();
    connected();
    answer(response);
    const page = mount(today);
    assert.equal(page.error, "Crossly's answer could not be read.", JSON.stringify(response));
    assert.deepEqual(numbers(page), UNKNOWN, 'not zeros');
    assert.equal(page.hasHeadline, false);
    assert.equal(watch.files.size, 0, 'and it is not kept');
    unmount(page);
  }
});

test('today: a token that reads orders only shows -- for the rest', () => {
  connected();
  serve({ [GLANCE]: fixture('orders-only') });
  const page = mount(today);
  assert.equal(page.headline, 'On its way: Le Creuset Dutch oven 5.5 qt, flame');
  assert.deepEqual(numbers(page), { orders: '2', offers: '--', drops: '--', unread: '--' });
  assert.equal(page.hasError, false);
  unmount(page);
});

test('today: an empty account says Nothing new and shows zeros', () => {
  connected();
  serve({ [GLANCE]: fixture('empty') });
  const page = mount(today);
  assert.equal(page.headline, 'Nothing new');
  assert.deepEqual(numbers(page), { orders: '0', offers: '0', drops: '0', unread: '0' });
  unmount(page);
});

test('today: while it stays open it asks again after refreshAfterSeconds, and stops when the page goes', () => {
  connected();
  serve({ [GLANCE]: fixture('busy') });
  const page = mount(today);
  assert.equal(fixture('busy').refreshAfterSeconds, 900);
  mock.timers.tick(899000);
  assert.equal(watch.requests.length, 1);
  mock.timers.tick(1000);
  assert.equal(watch.requests.length, 2);
  assert.equal(page.note, 'Updated 6:20 PM');
  mock.timers.tick(900000);
  assert.equal(watch.requests.length, 3);
  unmount(page);
  mock.timers.tick(10 * 900000);
  assert.equal(watch.requests.length, 3, 'no timer outlives the page');
});

test('today: refreshAfterSeconds is held between two minutes and an hour', () => {
  connected();
  serve({ [GLANCE]: { ...fixture('busy'), refreshAfterSeconds: 5 } });
  const quick = mount(today);
  mock.timers.tick((config.AUTO_REFRESH_MIN_S - 1) * 1000);
  assert.equal(watch.requests.length, 1);
  mock.timers.tick(1000);
  assert.equal(watch.requests.length, 2);
  unmount(quick);

  resetWatch();
  connected();
  serve({ [GLANCE]: { ...fixture('busy'), refreshAfterSeconds: 999999 } });
  const slow = mount(today);
  mock.timers.tick((config.AUTO_REFRESH_MAX_S - 1) * 1000);
  assert.equal(watch.requests.length, 1);
  mock.timers.tick(1000);
  assert.equal(watch.requests.length, 2);
  unmount(slow);

  resetWatch();
  connected();
  serve({ [GLANCE]: { ...fixture('busy'), refreshAfterSeconds: null } });
  const unknown = mount(today);
  mock.timers.tick((config.AUTO_REFRESH_MAX_S - 1) * 1000);
  assert.equal(watch.requests.length, 1);
  mock.timers.tick(1000);
  assert.equal(watch.requests.length, 2);
  unmount(unknown);
});

test('today: Refresh asks once at a time', () => {
  connected(fixture('busy'), MINUTE);
  watch.respond = () => null;
  const page = mount(today);
  assert.equal(watch.requests.length, 0);
  page.refresh();
  page.refresh();
  page.refresh();
  assert.equal(watch.requests.length, 1);
  assert.equal(page.note, 'Updating');
  mock.timers.tick(config.REQUEST_TIMEOUT_MS);
  page.refresh();
  assert.equal(watch.requests.length, 2);
  unmount(page);
});

test('today: the rows and buttons open Orders, Offers and Price drops', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(today);
  page.openOrders();
  assert.equal(lastRoute().uri, 'pages/orders/orders');
  page.openOffers();
  assert.equal(lastRoute().uri, 'pages/offers/offers');
  page.openDrops();
  assert.equal(lastRoute().uri, 'pages/drops/drops');
  assert.equal(watch.requests.length, 0);
  unmount(page);
});

test('today: Disconnect takes two taps and leaves nothing of the account on the watch', () => {
  connected(fixture('busy'), MINUTE);
  watch.storage.set('retry', String(NOW + 5000));
  const page = mount(today);
  assert.equal(page.disconnectLabel, 'Disconnect');
  page.disconnect();
  assert.equal(page.disconnectLabel, 'Tap again to disconnect');
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.routes.length, 0);
  serve({ [GLANCE]: fixture('busy') });
  page.refresh();
  assert.equal(page.disconnectLabel, 'Disconnect', 'doing something else cancels the question');
  page.disconnect();
  page.disconnect();
  assert.equal(watch.storage.size, 0);
  assert.equal(watch.files.size, 0);
  assert.deepEqual(lastRoute(), { uri: 'pages/connect/connect', params: { reason: '' } });
  unmount(page);
});

test('today: an answer that arrives after the page is gone changes nothing', () => {
  connected();
  let pending = null;
  watch.respond = (options) => {
    pending = options;
    return null;
  };
  const page = mount(today);
  unmount(page);
  pending.success({ code: 401, data: JSON.stringify(fixture('401-invalid-token')), headers: {} });
  assert.equal(watch.storage.get('token'), TOKEN);
  assert.equal(watch.routes.length, 0);
  assert.equal(watch.files.size, 0);
});

// ---------- Orders and one order

test('orders: drawn from the same answer as Today, with no request while it is fresh', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(orders);
  assert.equal(watch.requests.length, 0);
  assert.deepEqual(page.rows, [
    { id: '5b0c7a52-3d1e-4c58-9a44-0f6f2f7f1a10', title: "Nike Dunk Low Panda, men's 10.5", meta: 'Out for delivery, arrives today' },
    { id: '0e4d9b13-77aa-4f0e-b0f1-6f0a1c2d3e4f', title: 'Le Creuset Dutch oven 5.5 qt, flame', meta: 'On its way, arrives Jan 2' },
    { id: '9a1f6c20-1b2c-4d3e-8f90-a1b2c3d4e5f6', title: 'Vintage Pyrex mixing bowl set', meta: 'Delivered' },
  ]);
  assert.equal(page.more, 'Showing 3 of 4. See the rest in Crossly Shop on your phone.');
  assert.equal(page.hasMore, true);
  assert.equal(page.isEmpty, false);
  assert.equal(page.denied, false);
  assert.equal(page.note, 'Updated 6:04 PM');
  unmount(page);
});

test('orders: opened first, it makes the one request itself and keeps the answer for the other screens', () => {
  connected();
  serve({ [GLANCE]: fixture('busy') });
  const page = mount(orders);
  assert.equal(watch.requests.length, 1);
  assert.equal(watch.requests[0].url, 'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5');
  assert.equal(page.rows.length, 3);
  assert.ok(watch.files.has(GLANCE_FILE));
  unmount(page);
});

test('orders: no orders on the way, and orders the token may not read, are told apart', () => {
  connected(fixture('empty'), MINUTE);
  const empty = mount(orders);
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.denied, false);
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.hasMore, false);
  unmount(empty);

  resetWatch();
  connected({ ...fixture('busy'), orders: null }, MINUTE);
  const denied = mount(orders);
  assert.equal(denied.denied, true);
  assert.equal(denied.isEmpty, false);
  assert.deepEqual(denied.rows, []);
  assert.equal(denied.hasMore, false);
  unmount(denied);
});

test('orders: the count only (orders=0 style answer) says where the rest is without listing any', () => {
  connected(fixture('orders-only'), MINUTE);
  const page = mount(orders);
  assert.deepEqual(page.rows, []);
  assert.equal(page.isEmpty, false, 'two orders are on the way: it must not say there are none');
  assert.equal(page.more, 'Showing 0 of 2. See the rest in Crossly Shop on your phone.');
  assert.equal(page.hasMore, true);
  unmount(page);
});

test('orders: tapping an order opens its details from what is already loaded', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(orders);
  page.openOrder(1);
  assert.deepEqual(lastRoute(), {
    uri: 'pages/detail/detail',
    params: {
      orderTitle: 'Le Creuset Dutch oven 5.5 qt, flame',
      status: 'On its way',
      arrives: 'Jan 2',
      carrier: 'USPS',
      latest: 'Arrived at USPS regional facility',
      shipped: 'Dec 28, 8:40 PM',
      delivered: '',
      reference: '112-9988776-5544332',
    },
  });
  const before = watch.routes.length;
  page.openOrder(7);
  page.openOrder(-1);
  assert.equal(watch.routes.length, before);
  page.back();
  assert.equal(lastRoute().uri, 'pages/today/today');
  assert.equal(watch.requests.length, 0);
  unmount(page);
});

test('orders: a failed refresh keeps the list and says since when; a 401 signs out', () => {
  connected(fixture('busy'), 10 * MINUTE);
  answer(503);
  const page = mount(orders);
  assert.equal(page.rows.length, 3);
  assert.equal(page.error, "Crossly couldn't load this right now.");
  assert.equal(page.note, 'Not updated since 5:55 PM');
  assert.equal(page.refreshLabel, 'Try again');
  answer(reply(401, fixture('401-invalid-token')));
  page.refresh();
  assert.equal(watch.storage.size, 0);
  assert.equal(watch.files.size, 0);
  assert.deepEqual(lastRoute(), { uri: 'pages/connect/connect', params: { reason: 'rejected' } });
  unmount(page);
});

test('orders: without a token it goes to Not connected', () => {
  const page = mount(orders);
  assert.equal(lastRoute().uri, 'pages/connect/connect');
  page.openOrder(0);
  page.refresh();
  assert.equal(watch.requests.length, 0);
  assert.equal(watch.routes.length, 1);
  unmount(page);
});

test('order detail: shows what it was given and hides what is missing', () => {
  const items = glanceLib.normalize(fixture('busy')).orders.items;
  const moving = mount(detail, view.orderDetail(items[0], t, NOW, 0));
  assert.equal(moving.found, true);
  assert.equal(moving.missing, false);
  assert.equal(moving.orderTitle, "Nike Dunk Low Panda, men's 10.5");
  assert.equal(moving.status, 'Out for delivery');
  assert.deepEqual(
    [moving.hasArrives, moving.hasCarrier, moving.hasLatest, moving.hasShipped, moving.hasDelivered, moving.hasReference],
    [true, true, true, true, false, true]
  );
  const done = mount(detail, view.orderDetail(items[2], t, NOW, 0));
  assert.equal(done.hasArrives, false);
  assert.equal(done.hasDelivered, true);
  assert.equal(done.delivered, 'Dec 29, 5:31 PM');
  done.back();
  assert.equal(lastRoute().uri, 'pages/orders/orders');
  assert.equal(watch.requests.length, 0, 'the detail page never asks Crossly anything');
});

test('order detail: opened with nothing, it says the order is gone', () => {
  const page = mount(detail);
  assert.equal(page.found, false);
  assert.equal(page.missing, true);
  assert.deepEqual(
    [page.hasArrives, page.hasCarrier, page.hasLatest, page.hasShipped, page.hasDelivered, page.hasReference],
    [false, false, false, false, false, false]
  );
});

// ---------- Offers

test('offers: what each seller is waiting for, soonest to expire first as Crossly ordered them', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(offers);
  assert.equal(watch.requests.length, 0);
  assert.deepEqual(page.rows, [
    {
      id: 'c2f0a8d4-6b5e-4a39-9c1d-7e8f9a0b1c2d',
      title: 'Patagonia Better Sweater, medium',
      amount: '$52.00',
      state: 'Accepted, waiting for payment',
      by: 'Pay by Dec 31, 3:15 AM',
      listed: 'Listed at $68.00',
    },
    {
      id: '7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a',
      title: "Levi's 501 jeans, 32x32",
      amount: '$64.00, 2 items',
      state: 'Waiting for your answer',
      by: 'Answer by Dec 31, 4:00 PM',
      listed: 'Listed at $80.00',
    },
  ]);
  assert.equal(page.hasRows, true);
  assert.equal(page.hasMore, false);
  assert.equal(page.isEmpty, false);
  assert.equal(page.denied, false);
  page.back();
  assert.equal(lastRoute().uri, 'pages/today/today');
  unmount(page);
});

test('offers: more waiting than listed says so, counting both kinds', () => {
  const body = fixture('busy');
  body.offers.awaitingYou = 3;
  body.offers.toPay = 2;
  connected(body, MINUTE);
  const page = mount(offers);
  assert.equal(page.more, 'Showing 2 of 5. See the rest in Crossly Shop on your phone.');
  assert.equal(page.hasMore, true);
  unmount(page);
});

test('offers: none waiting, and offers the token may not read, are told apart', () => {
  connected(fixture('empty'), MINUTE);
  const empty = mount(offers);
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.denied, false);
  assert.equal(empty.hasRows, false);
  unmount(empty);

  resetWatch();
  connected(fixture('orders-only'), MINUTE);
  const denied = mount(offers);
  assert.equal(denied.denied, true);
  assert.equal(denied.isEmpty, false);
  assert.equal(denied.hasRows, false);
  assert.equal(denied.hasMore, false);
  unmount(denied);
});

test('offers: every amount carries its own currency, and a row without one shows no amount', () => {
  const body = fixture('busy');
  body.offers.items[0].currency = 'EUR';
  body.offers.items[1].currency = null;
  connected(body, MINUTE);
  const page = mount(offers);
  assert.equal(page.rows[0].amount, 'EUR 52.00');
  assert.equal(page.rows[0].listed, 'Listed at EUR 68.00');
  assert.equal(page.rows[1].amount, '2 items');
  assert.equal(page.rows[1].listed, '');
  assert.equal(JSON.stringify(page.rows).includes('$'), false, 'nothing assumes dollars');
  unmount(page);
});

test('offers: Refresh asks again and shows the new answer', () => {
  connected(fixture('busy'), MINUTE);
  serve({ [GLANCE]: fixture('empty') });
  const page = mount(offers);
  assert.equal(page.rows.length, 2);
  page.refresh();
  assert.equal(watch.requests.length, 1);
  assert.deepEqual(page.rows, []);
  assert.equal(page.isEmpty, true);
  assert.equal(page.note, 'Updated 6:05 PM');
  unmount(page);
});

// ---------- Price drops

test('price drops: the price now, the price before, and where it was saved', () => {
  connected(fixture('busy'), MINUTE);
  const page = mount(drops);
  assert.equal(watch.requests.length, 0);
  assert.deepEqual(page.rows, [
    { slug: 'herman-miller-aeron-size-b-8842', title: 'Herman Miller Aeron, size B', now: '$465.00', was: 'Was $540.00', source: 'Watchlist' },
    { slug: 'kitchenaid-artisan-mixer-5qt-1203', title: 'KitchenAid Artisan mixer, 5 qt', now: '$249.00', was: 'Was $279.00', source: 'New kitchen' },
  ]);
  assert.equal(page.more, 'Showing 2 of 3. See the rest in Crossly Shop on your phone.');
  assert.equal(page.hasMore, true);
  page.back();
  assert.equal(lastRoute().uri, 'pages/today/today');
  unmount(page);
});

test('price drops: none, and drops the token may not read, are told apart', () => {
  connected(fixture('empty'), MINUTE);
  const empty = mount(drops);
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.denied, false);
  unmount(empty);

  resetWatch();
  connected(fixture('orders-only'), MINUTE);
  const denied = mount(drops);
  assert.equal(denied.denied, true);
  assert.equal(denied.isEmpty, false);
  assert.deepEqual(denied.rows, []);
  unmount(denied);
});

test('price drops: rows in different currencies each show their own', () => {
  const body = fixture('busy');
  body.priceDrops.items[0].currency = 'JPY';
  body.priceDrops.items[1].currency = 'GBP';
  body.priceDrops.items.push({ ...body.priceDrops.items[1], slug: 'no-currency', currency: '' });
  connected(body, MINUTE);
  const page = mount(drops);
  assert.deepEqual(page.rows.map((r) => [r.now, r.was]), [
    ['JPY 46,500', 'Was JPY 54,000'],
    ['GBP 249.00', 'Was GBP 279.00'],
    ['', ''],
  ]);
  assert.equal(page.hasMore, false);
  unmount(page);
});

// ---------- across the screens

test('one answer serves every screen: opening them in turn makes one request', () => {
  connected();
  serve({ [GLANCE]: fixture('busy') });
  const first = mount(today);
  unmount(first);
  for (const definition of [orders, offers, drops, today]) {
    const page = mount(definition);
    assert.equal(page.hasError, false);
    unmount(page);
  }
  assert.equal(watch.requests.length, 1);
  // Two minutes later the next screen asks again.
  mock.timers.tick(config.STALE_AFTER_MS + 1000);
  unmount(mount(drops));
  assert.equal(watch.requests.length, 2);
});

test('read only: across every flow the watch only ever sends GET requests for the glance', () => {
  serve({ [CHECK]: fixture('empty'), [GLANCE]: fixture('busy') });
  const pad = mount(keypad);
  type(pad, TYPED);
  pad.submit();
  unmount(pad);
  for (const definition of [today, orders, offers, drops]) {
    const page = mount(definition);
    page.refresh();
    unmount(page);
  }
  assert.ok(watch.requests.length >= 5);
  for (const request of watch.requests) {
    assert.equal(request.method, 'GET');
    assert.ok(request.url.startsWith('https://crossly.net/api/v1/buyer/glance?orders='), request.url);
  }
});

test('the token never reaches a log, a route, a cache file or a screen', () => {
  const secret = TYPED.slice(8);
  const logs = [];
  const original = { info: console.info, error: console.error, log: console.log, warn: console.warn };
  for (const name of Object.keys(original)) console[name] = (...args) => logs.push(args.join(' '));
  const seen = [];
  try {
    serve({ [CHECK]: fixture('empty'), [GLANCE]: fixture('busy') });
    const pad = mount(keypad);
    type(pad, TYPED);
    pad.submit();
    seen.push(JSON.stringify(pad));
    unmount(pad);
    for (const definition of [index, today, orders, offers, drops]) {
      const page = mount(definition);
      if (page.refresh) page.refresh();
      seen.push(JSON.stringify(page));
      unmount(page);
    }
    const list = mount(orders);
    list.openOrder(0);
    unmount(list);
    seen.push(JSON.stringify(watch.routes));
    seen.push(JSON.stringify([...watch.files.entries()]));
    seen.push(logs.join('\n'));
    // A dead token: sign-out must not leak it either.
    answer(reply(401, fixture('401-invalid-token')));
    const dead = mount(today);
    dead.refresh();
    seen.push(JSON.stringify(dead));
    unmount(dead);
    seen.push(JSON.stringify(watch.routes));
  } finally {
    for (const name of Object.keys(original)) console[name] = original[name];
  }
  for (const text of seen) {
    assert.equal(text.includes(secret), false);
    assert.equal(text.includes('Bearer'), false);
  }
  assert.equal(watch.storage.size, 0, 'after the 401 nothing is left');
  for (const request of watch.requests) assert.equal(request.url.includes(secret), false, 'the token travels in the header only');
});
