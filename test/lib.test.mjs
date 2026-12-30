// The pure logic in common/lib: money, time, the token, URLs, failures, reading the glance and wording a screen.
// The glance fixtures are the examples of the buyer glance contract, verbatim.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import errors from '../entry/src/main/js/MainAbility/common/lib/errors.js';
import format from '../entry/src/main/js/MainAbility/common/lib/format.js';
import glanceLib from '../entry/src/main/js/MainAbility/common/lib/glance.js';
import read from '../entry/src/main/js/MainAbility/common/lib/read.js';
import time from '../entry/src/main/js/MainAbility/common/lib/time.js';
import tokenLib from '../entry/src/main/js/MainAbility/common/lib/token.js';
import url from '../entry/src/main/js/MainAbility/common/lib/url.js';
import view from '../entry/src/main/js/MainAbility/common/lib/view.js';
import { t } from './harness.mjs';
import { fixture, NOW, TOKEN, TYPED } from './helpers.mjs';

const WORDS = { today: 'today', tomorrow: 'tomorrow', yesterday: 'yesterday' };
const busy = () => glanceLib.normalize(fixture('busy'));

// ---------- money

test('money: dollars carry the dollar sign and always show cents', () => {
  assert.equal(format.money(5200, 'USD'), '$52.00');
  assert.equal(format.money(54000, 'USD'), '$540.00');
  assert.equal(format.money(123456789, 'USD'), '$1,234,567.89');
  assert.equal(format.money(5, 'USD'), '$0.05');
  assert.equal(format.money(0, 'USD'), '$0.00');
  assert.equal(format.money(100000, 'USD'), '$1,000.00');
});

test('money: any other currency is written with its own code', () => {
  assert.equal(format.money(5200, 'EUR'), 'EUR 52.00');
  assert.equal(format.money(5200, 'GBP'), 'GBP 52.00');
  assert.equal(format.money(123456, 'CAD'), 'CAD 1,234.56');
  assert.equal(format.money(5200, 'XYZ'), 'XYZ 52.00', 'a code the watch has never heard of still shows as itself');
});

test('money: currencies with no minor unit and with three minor digits', () => {
  assert.equal(format.money(5200, 'JPY'), 'JPY 5,200');
  assert.equal(format.money(46500, 'KRW'), 'KRW 46,500');
  assert.equal(format.money(0, 'JPY'), 'JPY 0');
  assert.equal(format.money(5200, 'KWD'), 'KWD 5.200');
  assert.equal(format.money(1234567, 'BHD'), 'BHD 1,234.567');
  assert.equal(format.money(5, 'TND'), 'TND 0.005');
  assert.equal(format.minorDigits('JPY'), 0);
  assert.equal(format.minorDigits('OMR'), 3);
  assert.equal(format.minorDigits('USD'), 2);
});

test('money: no currency, or one that is not a three-letter code, shows no amount', () => {
  for (const currency of [null, undefined, '', 'usd', 'Usd', 'US', 'USDX', 'U$D', 'U D', 840, {}, ['USD']]) {
    assert.equal(format.money(5200, currency), null, JSON.stringify(currency));
  }
});

test('money: an amount that is not a whole number of minor units from zero up shows nothing', () => {
  for (const amount of [null, undefined, NaN, Infinity, -Infinity, -1, -5200, 12.5, '5200', 1e18, {}]) {
    assert.equal(format.money(amount, 'USD'), null, String(amount));
  }
});

test('count: grouped, never negative, never NaN', () => {
  assert.equal(format.count(0), '0');
  assert.equal(format.count(7), '7');
  assert.equal(format.count(1234), '1,234');
  assert.equal(format.count(3.9), '3');
  for (const value of [null, undefined, -1, NaN, Infinity, '4']) assert.equal(format.count(value), null, String(value));
});

test('text: the server ellipsis and typographic marks become keyboard characters; clip ends in three dots', () => {
  assert.equal(format.plain('Nike Dunk Low Panda, men’s 10…'), "Nike Dunk Low Panda, men's 10...");
  assert.equal(format.plain('“New” – boxed — mint'), '"New" - boxed - mint');
  assert.equal(format.plain('Café crème'), 'Café crème', 'other characters are left alone');
  assert.equal(format.plain(null), '');
  assert.equal(format.clip('abcdefghij', 10), 'abcdefghij');
  assert.equal(format.clip('abcdefghijk', 10), 'abcdefg...');
  assert.equal(format.clip('abcdef', 3), 'abc');
  assert.equal(format.clip(undefined, 5), '');
});

// ---------- time

test('time: an ISO 8601 instant is read without Date parsing', () => {
  assert.equal(time.parseIso('2026-12-30T18:04:11.482Z'), Date.parse('2026-12-30T18:04:11.482Z'));
  assert.equal(time.parseIso('2026-12-31T03:15:00.000Z'), Date.parse('2026-12-31T03:15:00.000Z'));
  assert.equal(time.parseIso('2026-12-28T17:00:00+02:00'), Date.parse('2026-12-28T15:00:00Z'));
  assert.equal(time.parseIso('2024-02-29T00:00:00Z'), Date.parse('2024-02-29T00:00:00Z'));
  for (const bad of [null, undefined, '', 'soon', '2026-12-30', '2026-12-30T18:04:11', '2026-13-30T18:04:11Z', 20261230]) {
    assert.equal(time.parseIso(bad), null, String(bad));
  }
});

test('time: a calendar day is read as that day, and only when it is one', () => {
  assert.equal(time.parseDay('1970-01-01'), 0);
  assert.equal(time.parseDay('2026-12-30'), Date.UTC(2026, 11, 30) / 86400000);
  assert.equal(time.parseDay('2024-02-29'), Date.UTC(2024, 1, 29) / 86400000);
  for (const bad of [null, undefined, '', '2026-02-31', '2026-13-01', '2026-00-10', '2026-12-00', '20261230', '2026-12-3', '2026-12-30T00:00:00Z', '2026/12/30', 'tomorrow']) {
    assert.equal(time.parseDay(bad), null, String(bad));
  }
});

test('time: an arrival day is worded against the watch\'s own today', () => {
  const today = time.parseDay('2026-12-30');
  assert.equal(time.dayText(time.parseDay('2026-12-30'), today, WORDS), 'today');
  assert.equal(time.dayText(time.parseDay('2026-12-31'), today, WORDS), 'tomorrow');
  assert.equal(time.dayText(time.parseDay('2026-12-29'), today, WORDS), 'yesterday');
  assert.equal(time.dayText(time.parseDay('2027-01-02'), today, WORDS), 'Jan 2');
  assert.equal(time.dayText(time.parseDay('2026-12-20'), today, WORDS), 'Dec 20');
  assert.equal(time.dayText(time.parseDay('2027-01-02'), null, WORDS), 'Jan 2', 'without a clock the day still shows');
  assert.equal(time.dayText(null, today, WORDS), null);
});

test('time: the watch\'s day depends on its offset from UTC', () => {
  assert.equal(time.localDay(NOW, 0), time.parseDay('2026-12-30'));
  assert.equal(time.localDay(NOW, 600), time.parseDay('2026-12-31'), '18:05 UTC is already the 31st in Sydney');
  assert.equal(time.localDay(NOW, -480), time.parseDay('2026-12-30'));
  assert.equal(time.localDay(Date.parse('2026-12-30T02:00:00Z'), -480), time.parseDay('2026-12-29'));
  assert.equal(time.localDay(NaN, 0), null);
  assert.equal(time.localDay(null, 0), null);
});

test('time: a clock time in 12-hour form, in the watch\'s zone', () => {
  assert.equal(time.clock(Date.parse('2026-12-31T03:15:00Z'), 0), '3:15 AM');
  assert.equal(time.clock(Date.parse('2026-12-31T15:15:00Z'), 0), '3:15 PM');
  assert.equal(time.clock(Date.parse('2026-12-31T00:05:00Z'), 0), '12:05 AM');
  assert.equal(time.clock(Date.parse('2026-12-31T12:00:00Z'), 0), '12:00 PM');
  assert.equal(time.clock(Date.parse('2026-12-31T03:15:00Z'), -300), '10:15 PM');
  assert.equal(time.clock(Date.parse('2026-12-31T03:15:00Z'), 330), '8:45 AM');
  assert.equal(time.clock(NaN, 0), null);
});

test('time: an instant is a time today and a date with a time on any other day', () => {
  const deadline = Date.parse('2026-12-31T03:15:00Z');
  assert.equal(time.moment(deadline, NOW, 0), 'Dec 31, 3:15 AM');
  assert.equal(time.moment(deadline, NOW, -300), '10:15 PM', 'in New York that is still tonight');
  assert.equal(time.moment(deadline, NOW, 330), 'Dec 31, 8:45 AM');
  assert.equal(time.moment(Date.parse('2026-12-30T21:00:00Z'), NOW, 0), '9:00 PM');
  assert.equal(time.shortDateTime(Date.parse('2026-12-26T14:02:00Z'), 0), 'Dec 26, 2:02 PM');
  assert.equal(time.shortDateTime(Date.parse('2027-01-01T00:30:00Z'), -60), 'Dec 31, 11:30 PM');
  assert.equal(time.moment(null, NOW, 0), null);
  assert.equal(time.shortDateTime(Infinity, 0), null);
});

test('time: civil dates and day numbers convert both ways', () => {
  for (const [y, m, d] of [[1970, 1, 1], [2000, 2, 29], [2026, 12, 31], [2027, 1, 1], [2100, 3, 1]]) {
    const days = time.daysFromCivil(y, m, d);
    assert.equal(days, Date.UTC(y, m - 1, d) / 86400000);
    assert.deepEqual(time.civilFromDays(days), { year: y, month: m, day: d });
  }
});

// ---------- token

test('token: 40 typed characters make a token; anything else does not', () => {
  assert.equal(tokenLib.fromTyped(TYPED, 'live'), TOKEN);
  assert.equal(tokenLib.fromTyped(TYPED, 'test'), TOKEN.replace('_live_', '_test_'));
  assert.equal(tokenLib.fromTyped(TYPED.slice(0, 39), 'live'), null);
  assert.equal(tokenLib.fromTyped(TYPED + 'a', 'live'), null);
  assert.equal(tokenLib.fromTyped('g' + TYPED.slice(1), 'live'), null, 'the id is hexadecimal');
  assert.equal(tokenLib.fromTyped(TYPED.toUpperCase(), 'live'), null);
  assert.equal(TOKEN.length, 58, 'a token fits one storage value (the platform limit is 127 bytes)');
});

test('token: what is typed is checked as it grows', () => {
  assert.deepEqual(tokenLib.checkTyped(''), { complete: false, problem: null });
  assert.deepEqual(tokenLib.checkTyped('a3b1'), { complete: false, problem: null });
  assert.deepEqual(tokenLib.checkTyped('a3g'), { complete: false, problem: 'id' });
  assert.deepEqual(tokenLib.checkTyped('a3b1c2d4zz'), { complete: false, problem: null });
  assert.deepEqual(tokenLib.checkTyped(TYPED), { complete: true, problem: null });
  assert.deepEqual(tokenLib.checkTyped('A3'), { complete: false, problem: 'chars' });
  assert.deepEqual(tokenLib.checkTyped('a3_b'), { complete: false, problem: 'chars' });
  assert.deepEqual(tokenLib.checkTyped(null), { complete: false, problem: 'chars' });
});

test('token: a stored token is parsed strictly, and only its public id is ever described', () => {
  assert.deepEqual(tokenLib.parse(TOKEN), { env: 'live', id: 'a3b1c2d4', secret: TYPED.slice(8) });
  assert.equal(tokenLib.isValid(TOKEN), true);
  assert.equal(tokenLib.describe(TOKEN), 'a3b1c2d4');
  for (const bad of ['', null, 'crossly_pat_', 'crossly_pat_prod_a3b1c2d4_' + TYPED.slice(8), TOKEN + 'x', TOKEN.slice(0, 57), 'Bearer ' + TOKEN, 'eyJhbGciOi.J9.x']) {
    assert.equal(tokenLib.isValid(bad), false, String(bad));
    assert.equal(tokenLib.describe(bad), '');
  }
  assert.equal(tokenLib.grouped('a3b1c2d4k9'), 'a3b1 c2d4 k9');
  assert.equal(tokenLib.grouped(''), '');
});

// ---------- url, failures, lenient reads

test('url: the one request, built without URL or encodeURIComponent', () => {
  assert.equal(
    url.build('https://crossly.net/api', ['buyer', 'glance'], [['orders', '10'], ['limit', '5']]),
    'https://crossly.net/api/v1/buyer/glance?orders=10&limit=5'
  );
  assert.equal(url.build('https://crossly.net/api/', ['buyer', 'glance'], null), 'https://crossly.net/api/v1/buyer/glance');
  assert.equal(url.build('https://x.test', ['a/b', 'c d'], [['q', 'café&1']]), 'https://x.test/v1/a%2Fb/c%20d?q=caf%C3%A9%261');
  assert.equal(url.encode('\u{1F600}'), '%F0%9F%98%80');
});

test('failures: every status has one meaning, and every meaning has a message', () => {
  assert.equal(errors.fromStatus(200), null);
  assert.equal(errors.fromStatus(204), null);
  assert.equal(errors.fromStatus(401), errors.UNAUTHORIZED);
  assert.equal(errors.fromStatus(403), errors.FORBIDDEN);
  assert.equal(errors.fromStatus(429), errors.LIMITED);
  for (const status of [400, 404, 418, 500, 502, 503, 301]) assert.equal(errors.fromStatus(status), errors.SERVER, String(status));
  for (const status of [NaN, undefined, null, '200', Infinity]) assert.equal(errors.fromStatus(status), errors.NETWORK, String(status));
  for (const failure of [errors.FORBIDDEN, errors.LIMITED, errors.NETWORK, errors.SERVER, errors.UNREADABLE, errors.UNAUTHORIZED]) {
    assert.ok(t(errors.messageKey(failure)).length > 0, failure);
  }
  assert.notEqual(errors.messageKey(errors.UNREADABLE), errors.messageKey(errors.SERVER));
});

test('read: a field that is missing, null or of another type is null, never a crash', () => {
  const source = { s: ' hi ', n: 3, ns: '4.5', b: true, o: { a: 1 }, a: [1], e: '', nil: null, inf: Infinity };
  assert.equal(read.str(source, 's'), 'hi');
  assert.equal(read.str(source, 'e'), null);
  assert.equal(read.str(source, 'n'), null);
  assert.equal(read.num(source, 'n'), 3);
  assert.equal(read.num(source, 'ns'), 4.5);
  assert.equal(read.num(source, 'inf'), null);
  assert.equal(read.num(source, 'b'), null);
  assert.equal(read.int(source, 'ns'), 4);
  assert.deepEqual(read.obj(source, 'o'), { a: 1 });
  assert.equal(read.obj(source, 'a'), null);
  assert.equal(read.obj(source, 'nil'), null);
  assert.deepEqual(read.arr(source, 'a'), [1]);
  assert.deepEqual(read.arr(source, 'o'), []);
  for (const notObject of [null, undefined, 5, 'x', [1]]) {
    assert.equal(read.str(notObject, 's'), null);
    assert.equal(read.num(notObject, 'n'), null);
    assert.deepEqual(read.arr(notObject, 'a'), []);
  }
  assert.deepEqual(read.parseObject('{"a":1}'), { a: 1 });
  for (const bad of ['<html>', '[1]', '5', '', 'null', null, undefined, 5]) assert.equal(read.parseObject(bad), null, String(bad));
});

// ---------- the glance

test('glance: the busy account of the contract', () => {
  const glance = busy();
  assert.equal(glance.generatedAt, '2026-12-30T18:04:11.482Z');
  assert.equal(glance.refreshAfterSeconds, 900);
  assert.deepEqual(glance.headline, { kind: 'order_out_for_delivery', text: "Out for delivery: Nike Dunk Low Panda, men's 10.5" });
  assert.equal(glance.orders.count, 4);
  assert.equal(glance.orders.items.length, 3);
  assert.deepEqual(glance.orders.items[0], {
    id: '5b0c7a52-3d1e-4c58-9a44-0f6f2f7f1a10',
    reference: '112-4567890-1234567',
    title: "Nike Dunk Low Panda, men's 10.5",
    stage: 'out_for_delivery',
    carrier: 'UPS',
    eta: '2026-12-30',
    lastEvent: 'Out for delivery',
    shippedAt: '2026-12-27T15:12:00.000Z',
    deliveredAt: null,
  });
  assert.deepEqual(glance.orders.items.map((o) => o.stage), ['out_for_delivery', 'in_transit', 'delivered']);
  assert.equal(glance.offers.awaitingYou, 1);
  assert.equal(glance.offers.toPay, 1);
  assert.deepEqual(glance.offers.items[0], {
    id: 'c2f0a8d4-6b5e-4a39-9c1d-7e8f9a0b1c2d',
    kind: 'to_pay',
    title: 'Patagonia Better Sweater, medium',
    itemCount: 1,
    amountCents: 5200,
    listedCents: 6800,
    currency: 'USD',
    expiresAt: '2026-12-31T03:15:00.000Z',
  });
  assert.equal(glance.offers.items[1].kind, 'awaiting_you');
  assert.equal(glance.offers.items[1].itemCount, 2);
  assert.equal(glance.priceDrops.count, 3);
  assert.deepEqual(glance.priceDrops.items[1], {
    slug: 'kitchenaid-artisan-mixer-5qt-1203',
    title: 'KitchenAid Artisan mixer, 5 qt',
    source: 'wishlist',
    listName: 'New kitchen',
    wasCents: 27900,
    nowCents: 24900,
    currency: 'USD',
  });
  assert.equal(glance.unreadMessages, 2);
  assert.equal(glanceLib.offersWaiting(glance), 2);
});

test('glance: the empty account is zeros and empty lists, not unknowns', () => {
  const glance = glanceLib.normalize(fixture('empty'));
  assert.deepEqual(glance.headline, { kind: 'none', text: 'Nothing new' });
  assert.deepEqual(glance.orders, { count: 0, items: [] });
  assert.deepEqual(glance.offers, { awaitingYou: 0, toPay: 0, items: [] });
  assert.deepEqual(glance.priceDrops, { count: 0, items: [] });
  assert.equal(glance.unreadMessages, 0);
  assert.equal(glanceLib.offersWaiting(glance), 0);
});

test('glance: a token with the orders permission only leaves the other sections null', () => {
  const glance = glanceLib.normalize(fixture('orders-only'));
  assert.deepEqual(glance.orders, { count: 2, items: [] });
  assert.equal(glance.offers, null);
  assert.equal(glance.priceDrops, null);
  assert.equal(glance.unreadMessages, null);
  assert.equal(glance.headline.kind, 'order_on_the_way');
  assert.equal(glanceLib.offersWaiting(glance), null);
});

test('glance: fields the watch does not know are ignored', () => {
  const body = fixture('busy');
  body.newTopLevel = { anything: [1, 2, 3] };
  body.cashback = 1200;
  body.headline.emoji = 'x';
  body.orders.nextPage = 'abc';
  body.orders.items[0].trackingNumber = '1Z999';
  body.orders.items[0].address = { city: 'Nowhere' };
  body.offers.items[0].sellerName = 'someone';
  body.priceDrops.items[0].thumbnail = 'https://example.test/a.jpg';
  assert.deepEqual(glanceLib.normalize(body), busy());
  assert.equal(JSON.stringify(glanceLib.normalize(body)).includes('1Z999'), false);
});

test('glance: a stage the watch does not know is drawn as in transit', () => {
  const body = fixture('busy');
  body.orders.items[0].stage = 'at_pickup_point';
  body.orders.items[1].stage = null;
  delete body.orders.items[2].stage;
  assert.deepEqual(glanceLib.normalize(body).orders.items.map((o) => o.stage), ['in_transit', 'in_transit', 'in_transit']);
  for (const stage of ['processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'problem']) {
    body.orders.items[0].stage = stage;
    assert.equal(glanceLib.normalize(body).orders.items[0].stage, stage);
  }
});

test('glance: an offer of a kind the watch does not know is left out and the counts stay', () => {
  const body = fixture('busy');
  body.offers.items[0].kind = 'auction_won';
  body.offers.items.push({ ...body.offers.items[1], id: 'x', kind: null });
  const glance = glanceLib.normalize(body);
  assert.deepEqual(glance.offers.items.map((o) => o.kind), ['awaiting_you']);
  assert.equal(glance.offers.awaitingYou, 1);
  assert.equal(glance.offers.toPay, 1);
});

test('glance: a price drop source the watch does not know is treated as the watchlist', () => {
  const body = fixture('busy');
  body.priceDrops.items[0].source = 'saved_search';
  body.priceDrops.items[1].source = null;
  assert.deepEqual(glanceLib.normalize(body).priceDrops.items.map((d) => d.source), ['watchlist', 'watchlist']);
});

test('glance: a section that is null or of the wrong type is null', () => {
  for (const wrong of [null, 'none', 5, true, [], [{ count: 1 }]]) {
    const body = fixture('busy');
    body.orders = wrong;
    body.offers = wrong;
    body.priceDrops = wrong;
    const glance = glanceLib.normalize(body);
    assert.equal(glance.orders, null, JSON.stringify(wrong));
    assert.equal(glance.offers, null);
    assert.equal(glance.priceDrops, null);
    assert.equal(glance.unreadMessages, 2, 'the other sections still answer');
  }
  for (const wrong of [null, 'two', true, {}, [], -1]) {
    const body = fixture('busy');
    body.unreadMessages = wrong;
    assert.equal(glanceLib.normalize(body).unreadMessages, null, JSON.stringify(wrong));
  }
});

test('glance: an entry with no id or slug is dropped and the rest are kept', () => {
  const body = fixture('busy');
  delete body.orders.items[0].id;
  body.orders.items[1].id = '';
  body.orders.items.push(null, 'x', 7);
  body.offers.items[0].id = null;
  body.priceDrops.items[0].slug = 42;
  const glance = glanceLib.normalize(body);
  assert.deepEqual(glance.orders.items.map((o) => o.id), ['9a1f6c20-1b2c-4d3e-8f90-a1b2c3d4e5f6']);
  assert.equal(glance.orders.count, 4, 'the count is the server\'s, not the list\'s length');
  assert.deepEqual(glance.offers.items.map((o) => o.id), ['7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a']);
  assert.deepEqual(glance.priceDrops.items.map((d) => d.slug), ['kitchenaid-artisan-mixer-5qt-1203']);
});

test('glance: NaN, infinity and absurd counts never reach a screen', () => {
  const body = JSON.parse(JSON.stringify(fixture('busy')).replace('"count":4', '"count":1e999'));
  assert.equal(glanceLib.normalize(body).orders.count, null, 'infinity is read as missing');
  const odd = fixture('busy');
  odd.orders.count = 'many';
  odd.offers.awaitingYou = -3;
  odd.offers.toPay = 5000000000;
  odd.priceDrops.count = 3.7;
  odd.unreadMessages = 1e12;
  odd.refreshAfterSeconds = null;
  const glance = glanceLib.normalize(odd);
  assert.equal(glance.orders.count, null);
  assert.equal(glance.offers.awaitingYou, null);
  assert.equal(glance.offers.toPay, glanceLib.MAX_COUNT);
  assert.equal(glance.priceDrops.count, 3);
  assert.equal(glance.unreadMessages, glanceLib.MAX_COUNT);
  assert.equal(glance.refreshAfterSeconds, null);
  assert.equal(glanceLib.offersWaiting(glance), glanceLib.MAX_COUNT, 'one known number is still shown');
});

test('glance: amounts keep their own currency, and a bad currency or amount is kept out', () => {
  const body = fixture('busy');
  body.offers.items[0].currency = 'EUR';
  body.offers.items[1].currency = 'usd';
  body.priceDrops.items[0].currency = null;
  delete body.priceDrops.items[1].currency;
  body.offers.items[0].amountCents = 52.5;
  body.offers.items[0].listedCents = null;
  body.priceDrops.items[0].nowCents = -1;
  const glance = glanceLib.normalize(body);
  assert.equal(glance.offers.items[0].currency, 'EUR');
  assert.equal(glance.offers.items[0].amountCents, null);
  assert.equal(glance.offers.items[0].listedCents, null);
  assert.equal(glance.offers.items[1].currency, null);
  assert.equal(glance.priceDrops.items[0].currency, null);
  assert.equal(glance.priceDrops.items[0].nowCents, null);
  assert.equal(glance.priceDrops.items[1].currency, null);
});

test('glance: an object with none of the glance\'s fields is a failed read, not an empty account', () => {
  for (const body of [{}, { error: { code: 'not_found' } }, { message: 'Route not found', statusCode: 404 }, fixture('401-invalid-token'), fixture('429-rate-limiter'), [], null, undefined, 'ok', 5]) {
    assert.equal(glanceLib.normalize(body), null, JSON.stringify(body));
    assert.equal(glanceLib.isGlance(body), false);
  }
  assert.notEqual(glanceLib.normalize({ unreadMessages: 0 }), null, 'one known field is enough to be a glance');
});

test('glance: what the watch keeps reads back the same through the same reader', () => {
  for (const name of ['busy', 'empty', 'orders-only']) {
    const once = glanceLib.normalize(fixture(name));
    assert.deepEqual(glanceLib.normalize(once), once, name);
    assert.deepEqual(glanceLib.normalize(JSON.parse(JSON.stringify(once))), once, name);
  }
  assert.ok(JSON.stringify(busy()).length < JSON.stringify(fixture('busy')).length, 'the kept form is no larger than the answer');
});

test('glance: text is held to the contract\'s ceilings and lists to a bound', () => {
  const body = fixture('busy');
  body.orders.items[0].title = 'T'.repeat(200);
  body.orders.items[0].lastEvent = 'E'.repeat(200);
  body.orders.items[0].carrier = 'C'.repeat(200);
  body.orders.items[1].title = 'Le Creuset Dutch oven 5.5 qt, flame, with the lid and the origina…';
  body.headline.text = 'H'.repeat(200);
  body.priceDrops.items[1].listName = 'L'.repeat(200);
  const glance = glanceLib.normalize(body);
  assert.equal(glance.orders.items[0].title.length, 64);
  assert.ok(glance.orders.items[0].title.endsWith('...'));
  assert.equal(glance.orders.items[0].lastEvent.length, 80);
  assert.equal(glance.orders.items[0].carrier.length, 24);
  assert.ok(glance.orders.items[1].title.endsWith('...'));
  assert.equal(glance.orders.items[1].title.includes('…'), false);
  assert.equal(glance.headline.text.length, 80);
  assert.equal(glance.priceDrops.items[1].listName.length, 40);

  const many = fixture('busy');
  const row = many.orders.items[0];
  many.orders.items = Array.from({ length: 50 }, (unused, i) => ({ ...row, id: 'o' + i }));
  many.offers.items = Array.from({ length: 50 }, (unused, i) => ({ ...many.offers.items[0], id: 'f' + i }));
  assert.equal(glanceLib.normalize(many).orders.items.length, 20);
  assert.equal(glanceLib.normalize(many).offers.items.length, 10);
});

test('glance: an arrival day that is not a calendar day is dropped', () => {
  const body = fixture('busy');
  body.orders.items[0].eta = 'soon';
  body.orders.items[1].eta = '2026-02-31';
  body.orders.items[2].eta = null;
  assert.deepEqual(glanceLib.normalize(body).orders.items.map((o) => o.eta), [null, null, null]);
});

// ---------- what the screens say

test('today: the headline and the four counts of the busy account', () => {
  assert.deepEqual(view.today(busy(), t), {
    headline: "Out for delivery: Nike Dunk Low Panda, men's 10.5",
    orders: '4',
    offers: '2',
    drops: '3',
    unread: '2',
  });
});

test('today: an empty account says Nothing new and shows zeros', () => {
  assert.deepEqual(view.today(glanceLib.normalize(fixture('empty')), t), {
    headline: 'Nothing new',
    orders: '0',
    offers: '0',
    drops: '0',
    unread: '0',
  });
});

test('today: a section the token may not read shows --', () => {
  assert.deepEqual(view.today(glanceLib.normalize(fixture('orders-only')), t), {
    headline: 'On its way: Le Creuset Dutch oven 5.5 qt, flame',
    orders: '2',
    offers: '--',
    drops: '--',
    unread: '--',
  });
  assert.deepEqual(view.today(null, t), { headline: '', orders: '--', offers: '--', drops: '--', unread: '--' });
});

test('today: a headline kind the watch does not know shows its text; none without text still reads', () => {
  const body = fixture('busy');
  body.headline = { kind: 'auction_ending', text: 'Auction ending: Rolex Datejust', title: 'Rolex Datejust', count: 1, ref: 'a' };
  assert.equal(view.today(glanceLib.normalize(body), t).headline, 'Auction ending: Rolex Datejust');
  body.headline = { kind: 'none', text: null, title: null, count: 0, ref: null };
  assert.equal(view.today(glanceLib.normalize(body), t).headline, 'Nothing new');
  body.headline = null;
  assert.equal(view.today(glanceLib.normalize(body), t).headline, '');
  body.headline = { kind: 'price_drop', text: 'Price drop: Herman Miller Aeron, size B' };
  assert.equal(view.today(glanceLib.normalize(body), t).headline, 'Price drop: Herman Miller Aeron, size B');
});

test('orders: each row says the stage and the arrival day', () => {
  const rows = busy().orders.items.map((o) => view.orderRow(o, t, NOW, 0));
  assert.deepEqual(rows, [
    { id: '5b0c7a52-3d1e-4c58-9a44-0f6f2f7f1a10', title: "Nike Dunk Low Panda, men's 10.5", meta: 'Out for delivery, arrives today' },
    { id: '0e4d9b13-77aa-4f0e-b0f1-6f0a1c2d3e4f', title: 'Le Creuset Dutch oven 5.5 qt, flame', meta: 'On its way, arrives Jan 2' },
    { id: '9a1f6c20-1b2c-4d3e-8f90-a1b2c3d4e5f6', title: 'Vintage Pyrex mixing bowl set', meta: 'Delivered' },
  ]);
});

test('orders: every stage has its words, and the day is the watch\'s own', () => {
  const order = busy().orders.items[0];
  const meta = (changes, offset = 0) => view.orderRow({ ...order, ...changes }, t, NOW, offset).meta;
  assert.equal(meta({ stage: 'processing', eta: null }), 'Getting ready');
  assert.equal(meta({ stage: 'shipped', eta: '2026-12-31' }), 'Shipped, arrives tomorrow');
  assert.equal(meta({ stage: 'in_transit', eta: '2027-01-05' }), 'On its way, arrives Jan 5');
  assert.equal(meta({ stage: 'problem', eta: '2026-12-29' }), 'Delivery problem, arrives yesterday');
  assert.equal(meta({ stage: 'out_for_delivery', eta: null }), 'Out for delivery');
  assert.equal(meta({ stage: 'delivered', eta: '2026-12-29' }), 'Delivered');
  assert.equal(meta({ stage: 'something_new', eta: null }), 'On its way');
  assert.equal(meta({ eta: '2026-12-30' }, 600), 'Out for delivery, arrives yesterday', 'in Sydney it is already the 31st');
  assert.equal(meta({ eta: '2026-12-30' }, -480), 'Out for delivery, arrives today');
  assert.equal(view.orderRow({ ...order, title: null }, t, NOW, 0).title, 'Order');
  assert.equal(view.orderRow({ ...order, title: 'T'.repeat(64) }, t, NOW, 0).title.length, 44);
  for (const stage of ['processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'problem', 'x']) {
    assert.ok(t(view.stageKey(stage)).length > 0, stage);
  }
});

test('order detail: status, arrival, carrier, the carrier\'s latest line, times and the order number', () => {
  const items = busy().orders.items;
  assert.deepEqual(view.orderDetail(items[0], t, NOW, 0), {
    orderTitle: "Nike Dunk Low Panda, men's 10.5",
    status: 'Out for delivery',
    arrives: 'today',
    carrier: 'UPS',
    latest: 'Out for delivery',
    shipped: 'Dec 27, 3:12 PM',
    delivered: '',
    reference: '112-4567890-1234567',
  });
  assert.deepEqual(view.orderDetail(items[2], t, NOW, 0), {
    orderTitle: 'Vintage Pyrex mixing bowl set',
    status: 'Delivered',
    arrives: '',
    carrier: 'FedEx',
    latest: 'Delivered, front door',
    shipped: 'Dec 26, 2:02 PM',
    delivered: 'Dec 29, 5:31 PM',
    reference: '112-1029384-7565748',
  });
  const bare = { id: 'x', reference: null, title: null, stage: 'processing', carrier: null, eta: null, lastEvent: null, shippedAt: null, deliveredAt: 'yesterday' };
  assert.deepEqual(view.orderDetail(bare, t, NOW, 0), {
    orderTitle: 'Order', status: 'Getting ready', arrives: '', carrier: '', latest: '', shipped: '', delivered: '', reference: '',
  });
  assert.equal(view.orderDetail(items[0], t, NOW, -480).shipped, 'Dec 27, 7:12 AM', 'times are in the watch\'s zone');
  const keys = Object.keys(view.orderDetail(items[0], t, NOW, 0)).join(' ');
  for (const absent of ['address', 'name', 'tracking', 'price']) assert.equal(keys.includes(absent), false);
});

test('offers: price, what is asked of you, the deadline and the listed price', () => {
  const rows = busy().offers.items.map((o) => view.offerRow(o, t, NOW, 0));
  assert.deepEqual(rows, [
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
});

test('offers: each row shows its own currency, and none when the row has none', () => {
  const offer = busy().offers.items[1];
  const row = (changes, offset = 0) => view.offerRow({ ...offer, ...changes }, t, NOW, offset);
  assert.equal(row({ currency: 'EUR' }).amount, 'EUR 64.00, 2 items');
  assert.equal(row({ currency: 'EUR' }).listed, 'Listed at EUR 80.00');
  assert.equal(row({ currency: 'JPY', itemCount: 1 }).amount, 'JPY 6,400');
  assert.equal(row({ currency: null }).amount, '2 items', 'no currency: no amount, and nothing assumes dollars');
  assert.equal(row({ currency: null }).listed, '');
  assert.equal(row({ currency: null, itemCount: 1 }).amount, '');
  assert.equal(row({ listedCents: null }).listed, '');
  assert.equal(row({ amountCents: null }).amount, '2 items');
  assert.equal(row({ expiresAt: null }).by, '');
  assert.equal(row({ expiresAt: 'soon' }).by, '');
  assert.equal(row({ expiresAt: '2026-12-30T21:00:00.000Z' }).by, 'Answer by 9:00 PM', 'a deadline today is a time');
  assert.equal(row({ kind: 'to_pay', expiresAt: '2026-12-31T03:15:00.000Z' }, -300).by, 'Pay by 10:15 PM');
  assert.equal(row({ title: null }).title, 'Offer');
});

test('price drops: the price now, the price before and where it was saved', () => {
  const rows = busy().priceDrops.items.map((d) => view.dropRow(d, t));
  assert.deepEqual(rows, [
    { slug: 'herman-miller-aeron-size-b-8842', title: 'Herman Miller Aeron, size B', now: '$465.00', was: 'Was $540.00', source: 'Watchlist' },
    { slug: 'kitchenaid-artisan-mixer-5qt-1203', title: 'KitchenAid Artisan mixer, 5 qt', now: '$249.00', was: 'Was $279.00', source: 'New kitchen' },
  ]);
  const drop = busy().priceDrops.items[1];
  assert.equal(view.dropRow({ ...drop, listName: null }, t).source, 'Wishlist');
  assert.equal(view.dropRow({ ...drop, source: 'watchlist' }, t).source, 'Watchlist');
  assert.equal(view.dropRow({ ...drop, currency: 'GBP' }, t).now, 'GBP 249.00');
  assert.equal(view.dropRow({ ...drop, currency: 'GBP' }, t).was, 'Was GBP 279.00');
  assert.equal(view.dropRow({ ...drop, currency: 'KWD' }, t).now, 'KWD 24.900');
  assert.deepEqual(
    [view.dropRow({ ...drop, currency: null }, t).now, view.dropRow({ ...drop, currency: null }, t).was],
    ['', '']
  );
  assert.equal(view.dropRow({ ...drop, title: null }, t).title, 'Untitled');
});

test('lists: a list shorter than its count says so', () => {
  assert.equal(view.more(3, 4, t), 'Showing 3 of 4. See the rest in Crossly Shop on your phone.');
  assert.equal(view.more(2, 12, t), 'Showing 2 of 12. See the rest in Crossly Shop on your phone.');
  assert.equal(view.more(3, 3, t), '');
  assert.equal(view.more(3, 2, t), '');
  assert.equal(view.more(0, 4, t), 'Showing 0 of 4. See the rest in Crossly Shop on your phone.', 'a count is never contradicted by "none"');
  assert.equal(view.more(0, 0, t), '');
  assert.equal(view.more(0, NaN, t), '');
  assert.equal(view.more(3, null, t), '');
});

test('age: when the answer was read, and that it is old after a failed refresh', () => {
  const at = Date.parse('2026-12-30T18:04:00Z');
  assert.equal(view.age(at, false, t, NOW, 0), 'Updated 6:04 PM');
  assert.equal(view.age(at, true, t, NOW, 0), 'Not updated since 6:04 PM');
  assert.equal(view.age(at, true, t, NOW, -480), 'Not updated since 10:04 AM');
  assert.equal(view.age(Date.parse('2026-12-29T14:05:00Z'), true, t, NOW, 0), 'Not updated since Dec 29, 2:05 PM');
  assert.equal(view.age(null, true, t, NOW, 0), '');
});

test('failure messages: a missing permission is named, and a wait is given when Crossly gave one', () => {
  assert.equal(view.failure(null, null, t), '');
  assert.equal(view.failure(errors.NETWORK, null, t), t('strings.error_network'));
  assert.equal(view.failure(errors.SERVER, { required: null, retryAfter: null }, t), "Crossly couldn't load this right now.");
  assert.equal(view.failure(errors.UNREADABLE, null, t), "Crossly's answer could not be read.");
  assert.equal(
    view.failure(errors.FORBIDDEN, { required: 'buyer:orders:read', retryAfter: null }, t),
    t('strings.error_forbidden') + ' Missing: buyer:orders:read.'
  );
  assert.equal(view.failure(errors.FORBIDDEN, { required: null, retryAfter: null }, t), t('strings.error_forbidden'));
  assert.equal(view.failure(errors.LIMITED, { required: null, retryAfter: 12 }, t), 'Crossly is limiting requests. Try again in 12 s.');
  assert.equal(view.failure(errors.LIMITED, { required: null, retryAfter: 600 }, t), 'Crossly is limiting requests. Try again in 10 min.');
  assert.equal(view.failure(errors.LIMITED, { required: null, retryAfter: null }, t), 'Crossly is limiting requests.');
  assert.equal(view.failure(errors.SERVER, { required: 'buyer:orders:read', retryAfter: 12 }, t), "Crossly couldn't load this right now.");
});
