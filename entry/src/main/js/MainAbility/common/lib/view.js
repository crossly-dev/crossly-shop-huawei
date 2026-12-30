// What each screen says, as plain strings: the glance in, rows out. `t` is the page's $t. Every time and day is
// worded for the watch: `nowMs` is the watch's clock and `offsetMinutes` its offset from UTC (east positive).

import errors from './errors.js';
import format from './format.js';
import glanceLib from './glance.js';
import time from './time.js';

/** The string-resource key of a stage. A stage this watch does not know reads "On its way". */
function stageKey(stage) {
  if (stage === 'processing') return 'strings.stage_processing';
  if (stage === 'shipped') return 'strings.stage_shipped';
  if (stage === 'out_for_delivery') return 'strings.stage_out_for_delivery';
  if (stage === 'delivered') return 'strings.stage_delivered';
  if (stage === 'problem') return 'strings.stage_problem';
  return 'strings.stage_in_transit';
}

function dayWords(t) {
  return { today: t('strings.day_today'), tomorrow: t('strings.day_tomorrow'), yesterday: t('strings.day_yesterday') };
}

function numberText(value, t) {
  const text = format.count(value);
  return text === null ? t('strings.value_unknown') : text;
}

/** Today: the headline and the four counts. A count the token may not read shows "--". */
function today(glance, t) {
  const unknown = t('strings.value_unknown');
  if (!glance) return { headline: '', orders: unknown, offers: unknown, drops: unknown, unread: unknown };
  let headline = '';
  if (glance.headline.kind === 'none') headline = t('strings.home_quiet');
  else if (glance.headline.text !== null) headline = glance.headline.text;
  return {
    headline: headline,
    orders: glance.orders === null ? unknown : numberText(glance.orders.count, t),
    offers: numberText(glanceLib.offersWaiting(glance), t),
    drops: glance.priceDrops === null ? unknown : numberText(glance.priceDrops.count, t),
    unread: numberText(glance.unreadMessages, t),
  };
}

/** The arrival day of an order in words ("today", "Jan 2"), or '' without one. */
function arrival(order, t, nowMs, offsetMinutes) {
  const day = time.parseDay(order.eta);
  if (day === null) return '';
  const text = time.dayText(day, time.localDay(nowMs, offsetMinutes), dayWords(t));
  return text === null ? '' : text;
}

/** One row of Orders: { id, title, meta }. */
function orderRow(order, t, nowMs, offsetMinutes) {
  const stage = t(stageKey(order.stage));
  const day = order.stage === 'delivered' ? '' : arrival(order, t, nowMs, offsetMinutes);
  return {
    id: order.id,
    title: format.clip(order.title === null ? t('strings.order_untitled') : order.title, 44),
    meta: day === '' ? stage : t('strings.order_status_arrives', [stage, day]),
  };
}

function instant(text, nowMs, offsetMinutes) {
  const at = time.parseIso(text);
  if (at === null) return '';
  const shown = time.moment(at, nowMs, offsetMinutes);
  return shown === null ? '' : shown;
}

/**
 * The detail screen of one order as flat strings, ready to pass as page parameters. An empty string means "do
 * not show this row". No address, no name and no tracking number: the glance carries none.
 */
function orderDetail(order, t, nowMs, offsetMinutes) {
  return {
    orderTitle: order.title === null ? t('strings.order_untitled') : order.title,
    status: t(stageKey(order.stage)),
    arrives: order.stage === 'delivered' ? '' : arrival(order, t, nowMs, offsetMinutes),
    carrier: order.carrier === null ? '' : order.carrier,
    latest: order.lastEvent === null ? '' : order.lastEvent,
    shipped: instant(order.shippedAt, nowMs, offsetMinutes),
    delivered: instant(order.deliveredAt, nowMs, offsetMinutes),
    reference: order.reference === null ? '' : order.reference,
  };
}

/** One row of Offers: { id, title, amount, state, by, listed }. An amount without a currency is not shown. */
function offerRow(offer, t, nowMs, offsetMinutes) {
  const toPay = offer.kind === 'to_pay';
  const price = format.money(offer.amountCents, offer.currency);
  const items = offer.itemCount > 1 ? t('strings.offer_items', [offer.itemCount]) : '';
  let amount = price === null ? '' : price;
  if (items !== '') amount = amount === '' ? items : t('strings.offer_amount_items', [amount, items]);
  const deadline = instant(offer.expiresAt, nowMs, offsetMinutes);
  const listed = format.money(offer.listedCents, offer.currency);
  let by = '';
  if (deadline !== '') by = t(toPay ? 'strings.offer_pay_by' : 'strings.offer_answer_by', [deadline]);
  return {
    id: offer.id,
    title: format.clip(offer.title === null ? t('strings.offer_untitled') : offer.title, 44),
    amount: amount,
    state: t(toPay ? 'strings.offer_to_pay' : 'strings.offer_awaiting_you'),
    by: by,
    listed: listed === null ? '' : t('strings.offer_listed_at', [listed]),
  };
}

/** One row of Price drops: { slug, title, now, was, source }. */
function dropRow(drop, t) {
  const now = format.money(drop.nowCents, drop.currency);
  const was = format.money(drop.wasCents, drop.currency);
  let source = t('strings.price_drop_watchlist');
  if (drop.source === 'wishlist') source = drop.listName === null ? t('strings.price_drop_wishlist') : drop.listName;
  return {
    slug: drop.slug,
    title: format.clip(drop.title === null ? t('strings.price_drop_untitled') : drop.title, 44),
    now: now === null ? '' : now,
    was: was === null ? '' : t('strings.price_drop_was', [was]),
    source: format.clip(source, 30),
  };
}

/**
 * "Showing 3 of 7. See the rest in Crossly Shop on your phone." when the list is shorter than the count. Also
 * when nothing is listed but the count is not zero, so a count is never contradicted by "none".
 */
function more(shown, total, t) {
  if (typeof total !== 'number' || !isFinite(total) || total <= shown) return '';
  return t('strings.list_more', [shown, total]);
}

/** "Updated 2:05 PM", or "Not updated since 2:05 PM" after a refresh that failed. '' without a time. */
function age(at, failed, t, nowMs, offsetMinutes) {
  if (typeof at !== 'number') return '';
  const shown = time.moment(at, nowMs, offsetMinutes);
  if (shown === null) return '';
  return t(failed ? 'strings.not_updated_since' : 'strings.updated', [shown]);
}

/**
 * The message for a failed refresh. A 403 names the permission Crossly asked for when it said which; a 429
 * says how long to wait when Crossly said so. `info` is { required, retryAfter } from the provider, or null.
 */
function failure(code, info, t) {
  if (code === null) return '';
  let text = t(errors.messageKey(code));
  if (code === errors.FORBIDDEN && info && typeof info.required === 'string' && info.required !== '') {
    text += ' ' + t('strings.error_missing', [info.required]);
  }
  if (code === errors.LIMITED && info && typeof info.retryAfter === 'number' && info.retryAfter > 0) {
    text += ' ' + wait(info.retryAfter, t);
  }
  return text;
}

function wait(seconds, t) {
  if (seconds < 90) return t('strings.retry_seconds', [Math.ceil(seconds)]);
  return t('strings.retry_minutes', [Math.ceil(seconds / 60)]);
}

export default { stageKey, today, orderRow, orderDetail, offerRow, dropRow, more, age, failure };
