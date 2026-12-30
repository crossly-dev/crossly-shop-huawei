<p align="center">
  <a href="https://crossly.net/shop"><img src="brand/shop-icon-1024.png" alt="Crossly Shop" height="64"></a>
</p>
<h1 align="center">Crossly Shop for Huawei watches</h1>
<p align="center">Orders on the way, offers waiting on you, price drops and unread messages at a glance on HUAWEI WATCH GT and WATCH FIT. A small read-only companion for Crossly Shop buyers.</p>
<p align="center">
  <a href="https://crossly.net"><img src="https://raw.githubusercontent.com/crossly-dev/.github/main/badges/official-integration.svg" alt="Official Crossly integration" height="28"></a><br>
  <a href="https://github.com/crossly-dev/crossly-shop-huawei/actions/workflows/ci.yml"><img src="https://github.com/crossly-dev/crossly-shop-huawei/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide"><img src="https://img.shields.io/badge/HarmonyOS-lite%20wearable-0E8A5F" alt="HarmonyOS lite wearable"></a>
  <a href="https://github.com/crossly-dev/crossly-shop-huawei/blob/main/LICENSE"><img src="https://img.shields.io/github/license/crossly-dev/crossly-shop-huawei" alt="License"></a>
</p>
<p align="center">
  <a href="https://crossly.net/shop">Crossly Shop</a> ·
  <a href="https://crossly.net/shop/docs">Buyer API docs</a> ·
  <a href="https://github.com/crossly-dev/crossly-huawei">The seller watch app</a> ·
  <a href="https://github.com/crossly-dev">All Crossly repos</a>
</p>

> **Status: built, not yet released, and not yet able to load data.** The app compiles to an installable package
> on every push, and its logic and screens are covered by tests. Two things have not happened: it has never run on
> a real watch, and the one Crossly route it reads (`GET /v1/buyer/glance`) is not deployed yet, so no request
> from it has ever succeeded. Until that route is live, connecting says "Can't check it right now". The app needs
> no change when it goes live. See [What is and is not done](#what-is-and-is-not-done).

This is the buyer's app. The seller's is [crossly-huawei](https://github.com/crossly-dev/crossly-huawei): a
different app with a different bundle name, and the two can sit on one watch.

## What it does

| Screen | What it shows |
| --- | --- |
| **Crossly Shop** (Today) | The one thing that matters most right now, then four numbers: orders on the way, offers waiting on you, price drops, unread messages |
| **Orders** | Your orders on the way, most pressing first: the item, where it is, the day it should arrive |
| **Order detail** | Status, arrival day, carrier, the carrier's latest line, when it shipped or was delivered, the order number |
| **Offers** | Offers where the next move is yours: the price, what the items were listed at, and when to answer or pay by |
| **Price drops** | Saved items that got cheaper: the price now, the price before, and the watchlist or wishlist it is on |
| **Not connected** | How to connect the watch |

It only reads. Nothing on the watch can buy, pay, answer an offer or mark a message read: that happens in Crossly
Shop on your phone.

It shows less than the phone, never more: no address, no name, no tracking number, no payment details, no
balances and no pictures.

Every amount is shown in its own currency, exactly as Crossly sends it: `$52.00` for US dollars and the currency
code for anything else (`EUR 52.00`, `JPY 5,200`). An amount that arrives without a currency is not shown at all.

The watch keeps the last answer it loaded, so a glance shows something at once, with the time it was read. If a
refresh fails, the numbers stay and the line under them says "Not updated since 2:05 PM".

## Supported watches

| Watch | Supported |
| --- | --- |
| HUAWEI WATCH GT 5, GT 5 Pro, GT 6, GT 6 Pro, GT 7, GT 7 Pro | Yes (round layout) |
| HUAWEI WATCH FIT 4, FIT 4 Pro, FIT 5, FIT 5 Pro | Yes (rectangular layout) |
| HUAWEI WATCH 5, WATCH Ultimate 2 | Not yet. They run a different kind of app, which is not built. |
| HUAWEI WATCH GT 4 and older, WATCH FIT 3 and older, WATCH D | No |
| HUAWEI WATCH 3, WATCH 4, HUAWEI Band | No |

Two limits come from Huawei, not from this app:

- **Europe.** Huawei states that its sports watches in Europe cannot make network requests from apps. There the
  app cannot load anything and says "Can't reach Crossly".
- **iPhone with a WATCH GT 5 or older.** Same limit. A WATCH GT 6 or newer, or any supported watch paired with an
  Android or Huawei phone, is not affected.

Huawei does not document how a watch app's request travels. Keep your phone nearby, connected to the watch and
online.

"Supported" means the app is built for these models and follows Huawei's documentation for them. No model has been
tested on real hardware yet. The evidence is in [PLATFORM-NOTES.md](PLATFORM-NOTES.md).

## Connect your watch

You need a Crossly account and a read-only Personal Access Token.

1. On your phone or computer, sign in at [crossly.net](https://crossly.net) and open **Settings → API &
   developers → Personal Access Tokens**. This link opens the new-token page with the right name and permissions
   already ticked:
   <https://crossly.net/settings/api/tokens/new?name=Crossly%20Shop%20watch&scopes=buyer:orders:read,buyer:offers:read,buyer:wishlist:read,buyer:profile:read>
2. Create a token with these four read permissions and nothing else:

   | Permission | Scope | Needed for |
   | --- | --- | --- |
   | Your orders: read | `buyer:orders:read` | Orders on the way |
   | Your offers: read | `buyer:offers:read` | Offers waiting on you |
   | Your wishlists: read | `buyer:wishlist:read` | Price drops |
   | Your profile: read | `buyer:profile:read` | Unread messages |

3. Crossly shows the token once. It looks like this:

   ```
   crossly_pat_live_a3b1c2d4_k9x0m1n2p3q4r5s6t7u8v9w0y1z2a3b4
   ```

4. Open Crossly Shop on the watch and tap **Enter token**. Type the **last 40 characters**: the 8 after `live_`,
   then the 32 after the next underscore. You do not type `crossly_pat_live_` or the underscores. The watch shows
   what you typed in groups of four so you can compare.
5. Tap **OK**. The watch checks the token with Crossly, saves it and opens Today.

If the screen turns off while you type, nothing is lost: open the app again and carry on.

A missing permission does not break the app. That number shows `--`, and its list says the token is not allowed to
read it. A token with none of the four is not saved: the keypad says which permission it needs.

**To disconnect**, scroll to the bottom of Today and tap **Disconnect** twice. To cut a lost watch off, delete the
token in Crossly: the watch returns to Not connected the next time it refreshes.

## Privacy

- The watch talks to `https://crossly.net/api` and nothing else. No analytics, no ads, no third parties.
- It makes one kind of request: `GET /v1/buyer/glance`. It never sends anything about you to Crossly but the
  token, in the `Authorization` header.
- It stores three things in the app's private storage: your token, the last answer (item titles, order numbers,
  carrier names, prices of offers and saved items, counts) and when it was read. **Disconnect** deletes all of it.
  So does removing the app, and so does a token Crossly no longer accepts.
- The token is never written to a log and never shown after you type it. Lite wearables offer apps no encrypted
  storage, so the token is kept as the watch keeps any app value: private to the app. This is why the token should
  be read-only.
- The app requests one permission: internet access.

Crossly's privacy policy: <https://crossly.net/privacy>.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Can't check it right now.** on the keypad | Crossly did not give an answer about the token (the service is not reachable for this app yet, or is having trouble). Nothing was rejected and what you typed is kept. Try again later. |
| **Can't reach Crossly** | Check that the watch is connected to your phone in Huawei Health and that the phone is online. In Europe, and on a WATCH GT 5 or older paired with an iPhone, Huawei does not let watch apps use the network. |
| **Not accepted. Check each one.** | The 40 characters do not match a live token. Compare the groups of four. The first 8 use only 0-9 and a-f. |
| **Needs buyer:orders:read** (or another name) on the keypad | The token has none of the four read permissions. Create a new one with all four. |
| A number shows `--` | The token lacks the permission for that number. Create a token with all four read permissions. |
| **This token isn't allowed to read that.** on a list | The same, for that list. |
| **Not updated since ...** | The last refresh failed. The numbers are from the time shown. Tap **Try again**. |
| **Crossly is limiting requests.** | Too many requests in a short time. The watch waits by itself; tap **Try again** after the time shown. |
| Back at **Not connected** by itself | The token was deleted or expired. Create a new one and connect again. |
| "Showing 3 of 7" | The watch lists up to 10 orders, 5 offers and 5 price drops. The rest are in Crossly Shop on your phone. |
| A price drop you expect is missing | An item saved before Crossly recorded prices at save time has no starting price until the phone app has shown it once. |
| The app closes on a list | The watch may be out of memory. Please open an issue with your watch model. |

Arrival days are calendar days from the carrier, shown as that day. Times (pay by, shipped, delivered, updated) are
in the watch's own time zone, in 12-hour form.

## What is and is not done

| | State |
| --- | --- |
| The six screens, loading, error, empty and stale states, refresh, the cached last answer | Built |
| Round and rectangular layouts | Built, not yet seen on a watch |
| Reading the buyer glance from the watch | Built against the contract's examples. **The route is not deployed yet**, so it has never been read for real. |
| Connecting by typing a token on the watch | Built. Works today up to the check with Crossly, which answers "not found" until the route is live. |
| Unit tests (129) and a real package build in CI | Built, green |
| A run on a real watch | **Not done.** Needs a Huawei developer account and a watch. See [TESTING.md](TESTING.md). |
| AppGallery release | **Not done.** The steps are in [STORE.md](STORE.md). |
| Refresh while the app is closed | **Not possible.** A lite wearable app has no background service. While Today stays open it asks again by itself. |
| Connecting without typing (a phone companion, or a short code) and Europe | **Not built.** See [PLATFORM-NOTES.md](PLATFORM-NOTES.md), section 6. |
| WATCH 5 and WATCH Ultimate 2 | **Not built.** |
| Languages other than English | **Not built.** |

## For developers

```
AppScope/                         application name and icon
entry/src/main/config.json        the app manifest (lite wearable, FA model)
entry/src/main/js/MainAbility/
  app.js
  i18n/en-US.json                 every string the app shows
  common/config.js                API address, list sizes, timings
  common/lib/                     pure logic: reading the glance, money, time, wording, error mapping, the token
  common/data/                    provider (how data is fetched), API client, storage, the load-and-refresh flow
  pages/                          index (start), connect, keypad, today, orders, detail, offers, drops
brand/                            the Crossly Shop mark every icon is made from
scripts/                          icon maker and the checks CI runs (no dependencies)
test/                             Node tests of the logic, the data layer and the pages
test/fixtures/                    the example answers of the buyer glance contract, verbatim
```

Every screen is drawn from one answer:

```
GET https://crossly.net/api/v1/buyer/glance?orders=10&limit=5
Authorization: Bearer <token>
Accept: application/json
```

The watch keeps what a screen shows from that answer in one small file, and each page reads the file, so the
screens cannot disagree with each other. How the app treats everything the answer may carry (an unknown stage, a
section that is `null`, an amount without a currency, an entry without an id) is listed in
[PLATFORM-NOTES.md](PLATFORM-NOTES.md), section 3, and each rule has a test.

Run the tests with Node 22 or newer. There is nothing to install:

```bash
node --import ./test/register.mjs --test "test/*.test.mjs"
node --import ./test/register.mjs scripts/check-app.mjs
```

Open the folder in DevEco Studio to preview or build, or use the command line tools as CI does. Everything about
testing is in [TESTING.md](TESTING.md).

The code that runs on the watch is deliberately old-fashioned JavaScript: callbacks, no Promise, no regular
expressions, no `Intl`. [PLATFORM-NOTES.md](PLATFORM-NOTES.md) explains why, and `scripts/check-app.mjs` enforces
it.

## License

[MIT](LICENSE) © Crossly. HUAWEI and HarmonyOS are trademarks of Huawei. This is a Crossly project and is not made
or endorsed by Huawei.
