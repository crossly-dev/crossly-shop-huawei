# Platform notes: Crossly Shop on Huawei watches

What the platform allows, what the buyer glance asks of it, and what was decided because of both. Written on
2026-12-30.

The research into Huawei's watches (which models run what, the network rules, storage, tooling, distribution, each
claim with its source) was done for the seller app and is not repeated here: it is in
[crossly-huawei/PLATFORM-NOTES.md](https://github.com/crossly-dev/crossly-huawei/blob/main/PLATFORM-NOTES.md).
Section numbers below that say "seller notes" point into that file. Nothing in it is specific to sellers.

Marks used here: **Proven here** is something this repository's CI does on every push. **Not proven** is
everything about real hardware, and everything about the live route.

## 1. Verdict

| | State |
| --- | --- |
| HUAWEI WATCH GT 5, GT 6, GT 7 and WATCH FIT 4, FIT 5 (and Pro): lite wearable, JS, FA model | **Built.** Compiles to an installable package in CI. Never run on a watch. |
| The same watches in Europe, and a GT 5 or older paired with an iPhone | The watch cannot make network requests there (Huawei's statement, seller notes section 4). The app says "Can't reach Crossly". |
| WATCH 5, WATCH Ultimate 2 (smart wearables, ArkTS) | Not built. |
| The data | `GET https://crossly.net/api/v1/buyer/glance` is **not deployed** (it answered 404 on 2026-12-30). The app is written against the contract's examples and has never read a real answer. |

## 2. What the platform gives an app (short form)

All from the seller notes, sections 3 to 6:

- JavaScript on a small engine: ES5.1 plus a short list of ES6 syntax. No Promise, no async, no `Intl`. This app
  also uses no regular expressions and no `Date` parsing. **Proven here:** `scripts/check-app.mjs` fails the build
  on any of them, and `scripts/check-build.mjs` fails if anything newer than ES5 survives compilation.
- One page at a time: only `router.replace` exists, and opening a page destroys the one before it. Pages share
  nothing in memory.
- `@system.fetch` for HTTPS. A request header may not exceed 2 KB. No documented response size limit; one
  community report measured a 1.3 MB response arriving on a FIT 5 Pro.
- `@system.storage`: a value must be shorter than 128 bytes. `@system.file`: text files private to the app.
  No encrypted storage.
- Memory: no official figure. Community: about 715 KB of JavaScript heap on a FIT 5 Pro; a compiled page file
  should stay under 48 KB to be safe.
- No background service for a lite wearable app, no notifications of its own, no remote images.

## 3. The glance on this platform

The app makes one request and draws every screen from it:

```
GET https://crossly.net/api/v1/buyer/glance?orders=10&limit=5
```

### Why orders=10 and limit=5

The contract says a watch with 32 KB or less for the whole response should ask for `orders=3&limit=2` (about
2 KB), and that the largest answer (`orders=10&limit=5`) is about 6.5 KB with text ceilings that will not be
raised.

A lite wearable is not a 32 KB device. The numbers that exist (section 2) put its heap in the hundreds of KB, and
the seller app already parses order lists of about 12 KB per request on the same watches. 6.5 KB is about half of
that, parsed once per refresh, so the app asks for the maximum and a buyer sees up to 10 orders, 5 offers and
5 price drops without the phone. The request header is about 200 bytes, far under the 2 KB cap.

This is a decision from documents, not from a measurement. Both numbers are `GLANCE_ORDERS` and `GLANCE_LIMIT` in
`common/config.js`; lower them if a real watch runs short (TESTING.md, part 5, step 15). The counts do not depend
on them: a list shorter than its count says "Showing 3 of 7. See the rest in Crossly Shop on your phone."

The token check on the keypad is the same call with `orders=0&limit=0`: the counts only, about 0.4 KB.

### Storage

| What | Where | Size |
| --- | --- | --- |
| The token | `@system.storage`, key `token` | 58 characters (limit 127 bytes). **Proven here** by a test. |
| A half-typed token | `@system.storage`, key `draft` | At most 40 characters |
| After a 429, when the watch may ask again | `@system.storage`, key `retry` | 13 digits |
| The last answer and when it was read | `@system.file`, `internal://app/glance.json` | About 2 KB for the contract's busy example; under 8 KB at the maximum. **Proven here** by a test. |

The answer is far over what one storage value may hold, so it goes in a file, written once per successful refresh.
It is not split across storage values: a file is the platform's own way to keep something larger, and one write is
kinder to the device than fifty.

What is kept is not the raw answer. `common/lib/glance.js` keeps only the fields a screen shows, under the
contract's own names, and reads the file back through the same function as a fresh answer. A damaged file is
therefore no worse than a strange answer, and neither can put anything odd on a screen.

Because a page is destroyed when another opens, each page reads the file when it opens. An answer younger than two
minutes is shown as it is (Crossly reuses one answer per person for 120 seconds, so asking sooner returns the same
numbers); an older one is shown at once and replaced when the fresh one arrives.

### The contract's rules, and where each is held

Each line has a test in `test/lib.test.mjs`, and where a screen is involved another through the page in
`test/pages.test.mjs`.

| The answer carries | The watch |
| --- | --- |
| a field it does not know | ignores it (and does not keep it) |
| a `stage` it does not know | draws it as "On its way" |
| an offer `kind` it does not know | leaves that entry out; the counts stay |
| a `headline.kind` it does not know | shows the headline's `text`. It shows `text` for the known kinds too: the app is in English and the server's line is ready. `none` reads "Nothing new". |
| a price drop `source` it does not know | treats it as a watched item |
| a section that is `null` or of the wrong type | shows `--` for its count, and its list says the token is not allowed to read it |
| an entry with no `id` / `slug` | drops that entry, keeps the rest |
| a count that is not a number, is negative or is infinite | reads it as missing (`--`); one beyond 99,999 is held there |
| an amount with no `currency`, or a code that is not three letters A to Z | shows no amount. Nothing assumes dollars. |
| an object with none of the glance's fields | fails the read ("Crossly's answer could not be read."), never an empty account |
| a list shorter than its count, or a count with no list | "Showing N of M. See the rest in Crossly Shop on your phone." |

| Status | The watch |
| --- | --- |
| `401` | forgets the token, the last answer and the draft, and returns to Not connected |
| `403` | keeps the token and names the missing permission when the body's `error.required` gives one |
| `429` | keeps the last answer; waits `Retry-After` seconds, else the body's `retryAfter` (the rate limiter's body, where `error` is a string), else 60 seconds; does not ask by itself before then, also after reopening |
| `404`, `5xx`, anything else | keeps the token and the last answer, says "Crossly couldn't load this right now." and "Not updated since ..." |
| no answer within 40 seconds, or no route to the network | the same, with "Can't reach Crossly" |

On the keypad the same statuses mean: `200` connect; `401` "Not accepted"; `403` the token is known but can read
nothing, so it is not saved and the missing permission is named; anything else "Can't check it right now", with
nothing rejected and nothing typed discarded. That last case is what happens today, while the route is not
deployed.

Only the status is read from an error. `message` is never parsed and never shown.

### `refreshAfterSeconds`

A lite wearable app cannot refresh in the background, so there is no complication or tile to feed. The value is
used for the one thing the platform allows: while Today stays open, the watch asks again after
`refreshAfterSeconds`, held between 2 minutes and 1 hour. The timer stops when the page goes.

## 4. What was awkward on a lite wearable

- **Money without `Intl`.** The watch cannot format a currency, and its font is not known to carry currency signs.
  So: `$` for `USD`, and the ISO code in front for everything else (`EUR 52.00`). The number of minor digits comes
  from a small table in `common/lib/format.js` (none for JPY, KRW and 14 others; three for KWD, BHD and 5 others;
  two otherwise). A currency that changes its minor unit, or a new one with other than two digits, needs that
  table edited. The contract gives no exponent per row.
- **Time zones.** `eta` is a calendar day and is compared with the watch's own date for "today", "tomorrow" and
  "yesterday". Instants are UTC and are shifted by `Date.getTimezoneOffset()`, the only zone information the
  engine is documented to give. Whether a lite wearable reports the paired phone's zone correctly, and follows
  daylight saving changes, is **not proven**: if it reports 0, times show in UTC and the arrival-day words can be
  off by one around midnight. Times are always 12-hour: no API for the watch's 12/24 hour setting was found.
- **U+2026.** The server ends a clipped text with the ellipsis character, inside the contract's ceilings. Whether
  the watch font draws it is unknown, so it is replaced with three dots before anything is shown or kept (and the
  text is cut again to the ceiling, so a clipped 64 character title stays 64). Typographic quotes and dashes get
  the same treatment. Titles in other scripts are passed through as they are: what the font does with them is
  **not proven**.
- **Long lines.** A `<text>` needs an explicit width and height and does not grow. The headline (up to 80
  characters) gets four lines; a title in a list gets two and is cut at 44 characters with three dots; the
  carrier's latest line (up to 80) gets four on the detail screen.
- **No conditional rows inside a list item.** A row of Offers always has five lines and a row of Price drops four;
  a line with nothing to say is empty rather than absent. This keeps to the HML the build tools are known to
  accept.
- **One page at a time.** Order detail cannot look the order up: the Orders page passes every string to it as
  page parameters.
- **Typing a token.** 40 characters on a watch keypad is the weakest part, as for the seller app.
- **Nothing in the background.** The glance was designed with a complication or a tile in mind (`headline`,
  `refreshAfterSeconds`). A lite wearable third-party app has neither.

## 5. Tooling and CI

As the seller app (seller notes section 7), unchanged:

- **Proven here:** Huawei's Command Line Tools 5.1.0.840 from Huawei's public mirror build this app with
  `hvigorw assembleHap` in debug and release mode on a stock `ubuntu-latest` runner, with no account and no
  signing material, and produce `entry-default-unsigned.hap`.
- **Proven here:** the largest page bundle of the release build is about 33 KB (Today); CI fails above 48 KB.
- A watch refuses an unsigned package. Signing needs a Huawei developer account.
- Huawei's own test runner does not work on Linux, and there is no headless previewer or emulator for lite
  wearables. So the logic is plain JavaScript tested with Node's built-in runner, the pages run in the tests
  against stand-ins for the watch modules, and **no screenshot exists**.

## 6. Not built

- **A phone companion** that hands the watch its token (Huawei Wear Engine), which would also serve Europe. The
  seller repository specifies one for the seller app
  ([docs/PHONE-COMPANION.md](https://github.com/crossly-dev/crossly-huawei/blob/main/docs/PHONE-COMPANION.md)); the
  same constraints apply to a buyer one (per-app approval by Huawei, not offered in the United States, 1 KB per
  message). Nothing exists for it on either side.
- **Connecting with a short code** instead of a typed token. Not specified for this app.
- **Smart wearables** (WATCH 5, WATCH Ultimate 2): a second app in ArkTS.
- **Translations.** Every string is in `i18n/en-US.json`; the headline's text comes from the server in English.

## 7. Still unknown or untested

- Everything on hardware: layout, scrolling, memory with 10 orders loaded, fetch behaviour, the file cache.
- The live route: the app has only ever seen the contract's examples.
- Whether `Retry-After` reaches the app in `response.headers` on a watch (the app also reads the body).
- The watch's time zone offset (section 4).
- Which characters the watch font draws.
- Everything the seller notes list in their section 11 (what "Europe" means for the fetch limit, whether a new
  overseas account can release, the launcher icon size).
