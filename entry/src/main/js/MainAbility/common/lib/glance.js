// The buyer glance: the one answer every screen is drawn from, read out of GET /v1/buyer/glance.
//
// `normalize` keeps only what a screen shows, under the contract's own field names, so the result can be written
// to the cache file and read back through the same function. The rules are the contract's:
//
//   a field the watch does not know        ignored
//   a section that is null or not an object  null: its count shows "--" and its list says so
//   an order with no id, an offer with no id, a price drop with no slug   that entry is dropped, the rest kept
//   an order stage the watch does not know   drawn as in_transit
//   an offer kind the watch does not know    that entry is left out; the counts stay
//   a price drop source it does not know     treated as the watchlist
//   a count that is not a number, is below zero or is not finite   missing ("--"); an absurd one is held at a ceiling
//   an object with none of the glance's fields   not a glance at all: null, a failed read

import format from './format.js';
import read from './read.js';
import time from './time.js';

const TOP_LEVEL = ['generatedAt', 'refreshAfterSeconds', 'headline', 'orders', 'offers', 'priceDrops', 'unreadMessages'];
const STAGES = ['processing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'problem'];

// More than any account has. A larger number is a mistake somewhere and is held here so a row still fits.
const MAX_COUNT = 99999;
// The contract's own maxima (orders 10, limit 5) with room for them to be raised; never an unbounded list.
const MAX_ORDERS = 20;
const MAX_ENTRIES = 10;

function has(source, key) {
  return Object.prototype.hasOwnProperty.call(source, key);
}

/** True when the object carries at least one of the glance's top-level fields. */
function isGlance(body) {
  if (!read.isObject(body)) return false;
  for (let i = 0; i < TOP_LEVEL.length; i += 1) {
    if (has(body, TOP_LEVEL[i])) return true;
  }
  return false;
}

/** A whole number from 0 up, held at the ceiling; null when the field is missing or is not such a number. */
function count(source, key) {
  const value = read.num(source, key);
  if (value === null || value < 0) return null;
  const whole = Math.floor(value);
  return whole > MAX_COUNT ? MAX_COUNT : whole;
}

/** A whole number of minor units from 0 up, or null. */
function cents(source, key) {
  const value = read.num(source, key);
  if (value === null || value < 0 || Math.floor(value) !== value) return null;
  return value;
}

/** A text field made safe for the watch font and cut to the contract's ceiling, or null. */
function text(source, key, max) {
  const value = read.str(source, key);
  if (value === null) return null;
  return format.clip(format.plain(value), max);
}

function stage(value) {
  for (let i = 0; i < STAGES.length; i += 1) {
    if (value === STAGES[i]) return value;
  }
  return 'in_transit';
}

function order(row) {
  const id = read.str(row, 'id');
  if (id === null) return null;
  const eta = read.str(row, 'eta');
  return {
    id: id,
    reference: text(row, 'reference', 40),
    title: text(row, 'title', 64),
    stage: stage(read.str(row, 'stage')),
    carrier: text(row, 'carrier', 24),
    eta: time.parseDay(eta) === null ? null : eta,
    lastEvent: text(row, 'lastEvent', 80),
    shippedAt: read.str(row, 'shippedAt'),
    deliveredAt: read.str(row, 'deliveredAt'),
  };
}

function offer(row) {
  const id = read.str(row, 'id');
  if (id === null) return null;
  const kind = read.str(row, 'kind');
  if (kind !== 'awaiting_you' && kind !== 'to_pay') return null;
  let itemCount = count(row, 'itemCount');
  if (itemCount === null || itemCount < 1) itemCount = 1;
  const currency = read.str(row, 'currency');
  return {
    id: id,
    kind: kind,
    title: text(row, 'title', 64),
    itemCount: itemCount,
    amountCents: cents(row, 'amountCents'),
    listedCents: cents(row, 'listedCents'),
    currency: format.isCurrency(currency) ? currency : null,
    expiresAt: read.str(row, 'expiresAt'),
  };
}

function priceDrop(row) {
  const slug = read.str(row, 'slug');
  if (slug === null) return null;
  const currency = read.str(row, 'currency');
  return {
    slug: slug,
    title: text(row, 'title', 64),
    source: read.str(row, 'source') === 'wishlist' ? 'wishlist' : 'watchlist',
    listName: text(row, 'listName', 40),
    wasCents: cents(row, 'wasCents'),
    nowCents: cents(row, 'nowCents'),
    currency: format.isCurrency(currency) ? currency : null,
  };
}

function entries(section, pick, max) {
  const rows = read.arr(section, 'items');
  const out = [];
  for (let i = 0; i < rows.length && out.length < max; i += 1) {
    const parsed = pick(rows[i]);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}

/** The glance the screens use, or null when `body` is not one. */
function normalize(body) {
  if (!isGlance(body)) return null;

  const headline = read.obj(body, 'headline');
  const orders = read.obj(body, 'orders');
  const offers = read.obj(body, 'offers');
  const priceDrops = read.obj(body, 'priceDrops');

  return {
    generatedAt: read.str(body, 'generatedAt'),
    refreshAfterSeconds: count(body, 'refreshAfterSeconds'),
    headline: {
      kind: read.str(headline, 'kind'),
      text: text(headline, 'text', 80),
    },
    orders: orders === null ? null : { count: count(orders, 'count'), items: entries(orders, order, MAX_ORDERS) },
    offers:
      offers === null
        ? null
        : {
            awaitingYou: count(offers, 'awaitingYou'),
            toPay: count(offers, 'toPay'),
            items: entries(offers, offer, MAX_ENTRIES),
          },
    priceDrops:
      priceDrops === null
        ? null
        : { count: count(priceDrops, 'count'), items: entries(priceDrops, priceDrop, MAX_ENTRIES) },
    unreadMessages: count(body, 'unreadMessages'),
  };
}

/** How many offers wait on the buyer: to answer plus to pay. Null when neither number is known. */
function offersWaiting(glance) {
  if (!glance || glance.offers === null) return null;
  const a = glance.offers.awaitingYou;
  const b = glance.offers.toPay;
  if (a === null && b === null) return null;
  return (a === null ? 0 : a) + (b === null ? 0 : b);
}

export default { MAX_COUNT, isGlance, normalize, offersWaiting };
