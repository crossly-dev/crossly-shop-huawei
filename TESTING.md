# Testing Crossly Shop for Huawei watches

Five ways to test this app, from the one that runs on every push to the one that needs a watch on your wrist.
The first two need nothing but Node. The last two need a Huawei developer account, which this project does not
have yet.

| # | Way | Needs | Status |
| --- | --- | --- | --- |
| 1 | Unit tests and static checks | Node 22 | Runs in CI on every push |
| 2 | A real build with Huawei's command line tools | Linux or macOS, 2 GB download | Runs in CI on every push |
| 3 | DevEco Studio Previewer | DevEco Studio (Windows or macOS) | Not done yet |
| 4 | A real watch | Developer account, signing files, a watch, Huawei Health | Not done yet |
| 5 | A test plan to walk through on the watch | Way 4 | Written below |

The research behind these choices is in [PLATFORM-NOTES.md](PLATFORM-NOTES.md), section 5.

## 1. Unit tests and static checks

No install step. From the repository root, with Node 22 or newer:

```bash
node --import ./test/register.mjs --test "test/*.test.mjs"     # 129 tests
node --import ./test/register.mjs scripts/check-app.mjs        # static checks of the app
node scripts/make-icons.mjs --check                            # committed icons match the brand mark
```

One test by name:

```bash
node --import ./test/register.mjs --test --test-name-pattern "a 401" "test/*.test.mjs"
```

What the tests cover:

- `test/lib.test.mjs` (48): money (dollars, other currencies, currencies with no or three minor digits, a missing
  or malformed currency), days and times without `Intl` or `Date` parsing, the token format, URL building, failure
  mapping, lenient reading, and the glance itself: the contract's three example answers, then one test per rule
  (unknown fields, an unknown stage, offer kind, headline kind or source, a null or mistyped section, an entry
  without an id, NaN and absurd counts, text ceilings), and the wording of every row of every screen.
- `test/data.test.mjs` (27): the HTTP provider (bearer header, HTTPS only, every status, the 401 bodies of both
  doors, the 403 body's missing permission, the 429 body whose `error` is a string, `Retry-After`, an unreadable
  200, no answer, the 40 second watchdog), the API client (one GET, the token check with `orders=0&limit=0`, a
  200 that is not a glance, read-only), and storage (the 127 byte value limit, the answer in a file, a damaged
  file, disconnect).
- `test/pages.test.mjs` (54): the pages themselves. Each page object is run against stand-ins for the watch
  modules (`test/stubs/`) through a small stand-in for the page runtime (`test/harness.mjs`), with a fixed clock
  and timers the test moves: connecting with the keypad (accepted, 401, 403, a 404 while the route is not live,
  5xx, no network, no answer), Today (first load, fresh and old cache, 401, 403, 429 and its wait, 5xx, 404,
  offline, an unreadable answer, a token with one permission, an empty account, the refresh timer, Disconnect),
  Orders and Order detail, Offers, Price drops, one request serving every screen, and one test that the token
  never appears in a log, a route, a cache file or a screen.

`test/fixtures/*.json` are the examples of the buyer glance contract, verbatim, and the tests load those files.

Why Node and not Huawei's own test framework: `hvigorw test` "cannot be executed on Linux", and instrumented tests
need a device. The logic is plain JavaScript on purpose, so it runs unchanged in Node.

What `scripts/check-app.mjs` checks:

- `config.json` lists real pages, starts at `pages/index/index` and asks for exactly one permission.
- Every string the app uses exists in `i18n/en-US.json`, every string there is used, and all are plain ASCII.
- The JavaScript uses only syntax and built-ins that the lite wearable engine is documented to have (no Promise,
  no async, no regular expressions, no ES6 methods), never logs anything but fixed text, and only
  `common/data/session.js` touches network and storage modules.
- Every HML file uses only lite wearable components, and every binding, handler and class in it exists.
- Every CSS file uses only lite wearable properties, text and buttons have the explicit size the platform needs,
  and nothing is wider than the screen.

What these cannot tell you: how anything looks, whether a list scrolls well, how much memory a page uses, how
the network behaves on a watch, or what the live route really answers. The fixtures are the contract's examples,
not captures: `GET /v1/buyer/glance` was not deployed when this was written.

## 2. A real build without a Huawei account

CI builds the app with Huawei's own tools, downloaded from Huawei's public mirror. No account, no login. To do the
same on Linux (about 2 GB of download, 6 GB unpacked):

```bash
curl -fsSL -o clt.zip https://repo.huaweicloud.com/harmonyos/ohpm/5.1.0/commandline-tools-linux-x64-5.1.0.840.zip
echo "1dcefa4741dc289277560b2802040e0c45b433898d8db453d711d5376e0478f1  clt.zip" | sha256sum -c -
unzip -q clt.zip -d "$HOME"
export PATH="$HOME/command-line-tools/bin:$PATH"
export DEVECO_SDK_HOME="$HOME/command-line-tools/sdk"

ohpm install --all
hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
hvigorw assembleHap --mode module -p product=default -p buildMode=release --no-daemon
```

Java 17 or newer must be on the path. The output is
`entry/build/default/outputs/default/entry-default-unsigned.hap`.

The build validates `config.json` against Huawei's lite wearable schema, compiles every HML, CSS and JavaScript
file with Huawei's loader, converts the images and packs the result. `scripts/check-build.mjs` then checks the
compiled output (CI copies it to `out/` first; see `.github/workflows/ci.yml`): the page list, the API level, that
the release build is not debuggable, that each page bundle is under 48 KB and that it is plain ES5.

The package is **unsigned**. A watch will not install it. CI keeps both packages as the artifact
`crossly-shop-huawei-unsigned` so a maintainer with signing files can sign one without rebuilding.

Watching CI from a terminal:

```bash
gh run list -R crossly-dev/crossly-shop-huawei
gh run watch -R crossly-dev/crossly-shop-huawei
gh run view --log-failed -R crossly-dev/crossly-shop-huawei
```

## 3. DevEco Studio Previewer

The quickest way to see the screens. Not done yet.

1. Install DevEco Studio from <https://developer.huawei.com/consumer/en/deveco-studio/> (the download may ask for
   a HUAWEI ID).
2. Open this folder. Let it sync.
3. Open a page file, for example `entry/src/main/js/MainAbility/pages/today/today.hml`, and open **Previewer**
   from the right edge. Pick a round profile (466 x 466) and a rectangular one (408 x 480).

The Previewer has no network and no storage, so the app stays on Not connected and the keypad cannot check a
token. To look at the data screens there, temporarily make `common/data/session.js` return a provider that answers
with `test/fixtures/busy.json` (do not commit that).
It is for layout: text that is cut off, rows that leave the round screen, the keypad's key size.

There is no emulator for lite wearables. Huawei's emulator covers smart wearables only.

## 4. A real watch

Needs, all from the account owner (see [STORE.md](STORE.md)), and **the route deployed**: without
`GET /v1/buyer/glance` live the keypad cannot connect and nothing below can be walked through:

- a verified Huawei developer account,
- the app created in AppGallery Connect with the bundle name `net.crossly.shop.watch`,
- a debug certificate (`.cer`), a debug profile (`.p7b`) that lists the watch's UDID, and the key store (`.p12`)
  they were made from,
- a supported watch, paired in Huawei Health.

Signing files never go into this repository. `.gitignore` blocks them. Add them to DevEco Studio under
**File, Project Structure, Signing Configs** (manual signing), which writes a local signing config.

Two ways to install, both from Huawei's documentation:

- **Through a Huawei phone.** "Running a HarmonyOS app/service on a lite wearable relies on the Huawei Health and
  DevEco Assistant apps on Huawei phones of the version earlier than HarmonyOS 5." Build the signed package in
  DevEco Studio, copy it to the phone, and install it to the watch with the DevEco Assistant app.
- **Directly from DevEco Studio 26.0.1 or later**, for newer watches. Only manual signing is supported and the
  debugger does not attach. The watch UDID for the profile comes from:

  ```bash
  hdc shell hidumper -s 4606 -a "-b hybrid mcuUdid"
  ```

Neither way has been tried by this project. Community notes that may save time:

- A debug build marks the package debuggable in `config.json`, and some watches refuse that. Install the release
  build if the debug one fails with an install error.
- Install error codes are collected in <https://github.com/lantianhcgp/elcton>.

For smart wearables (WATCH 5), which this app does not target yet, installing is different: wireless debugging and
`hdc tconn <ip:port>`, then `hdc install`.

## 5. Test plan for a real watch

Nothing below has been done. It needs the glance route live. Run it on one round watch and one rectangular watch,
with a test buyer account that has: an order in transit, an order delivered yesterday, a seller's counter-offer
waiting, an accepted offer not yet paid, a watched item whose price was lowered, a wishlist item whose price was
lowered, and two unread messages. Before starting, note what the account should show:

```bash
TOKEN=<the token made for the watch>
curl -s -H "Authorization: Bearer $TOKEN" "https://crossly.net/api/v1/buyer/glance?orders=10&limit=5"
```

**Connect**

1. Fresh install. The app opens on Not connected. All four steps are readable and nothing is cut off.
2. Tap Enter token. All 36 keys are inside the screen and can be hit with a finger.
3. Type 8 characters, including one wrong key after `f`. The hint says the first 8 use only 0-9 and a-f.
4. Let the screen time out mid-token. Open the app again: Enter token still shows what was typed.
5. Finish with one wrong character. Tap OK: "Not accepted. Check each one." Fix it. Tap OK: Today opens.
6. Type a token made with no buyer permission: the hint names the permission and the token is not saved.
7. Note how long typing took.

**Today**

8. The headline and the four numbers match the curl output and the phone app's Orders widget and Me tab badges
   (the watch can lag by two minutes).
9. Close and reopen within two minutes: the numbers appear at once with "Updated ...", and nothing is loaded.
   Reopen after five minutes: the old numbers appear, then refresh.
10. Leave Today open for 20 minutes with the screen kept awake: it refreshes by itself after about 15.
11. Turn the phone's network off. Refresh: the old numbers stay, with "Can't reach Crossly" and "Not updated
    since ...".
12. Create a token with `buyer:orders:read` only and connect with it: orders shows its number, the other three
    show `--`, and Offers and Price drops say the token is not allowed to read that.

**Orders, Offers, Price drops**

13. Orders lists the most pressing first. Each row shows the stage and the arrival day. "today" and "tomorrow"
    are right for the watch's date, also just after midnight.
14. Open an order: status, arrival, carrier, the carrier's latest line (a long one is not cut off), shipped,
    order number. No address, no name, no tracking number. Back returns to the list without a request.
15. With an account that has 10 orders on the way: the list scrolls, with a finger and with the crown, and the
    watch does not restart. If it does, lower `GLANCE_ORDERS` and `GLANCE_LIMIT` in `common/config.js` and note
    the model.
16. Offers: the price, "Pay by" or "Answer by" in the watch's time zone, the listed price, "2 items" on a bundle.
17. Price drops: the price now, "Was ...", and "Watchlist" or the wishlist's name.
18. Every time shown is the phone's local time, not UTC. Note what the watch reports if it is not.
19. A title with an accent, an emoji and a non-Latin script: note what the watch font draws.

**Dead token**

20. Delete the token in Crossly. Refresh on the watch: Not connected, with the line that the token no longer works.
21. Connect again, then Disconnect (two taps). Reopen the app: Not connected, and no old numbers anywhere.

**Region**

22. If a watch bought in Europe is at hand, or a GT 5 with an iPhone: confirm what Huawei states, that every
    request fails, and write down what "Europe" turned out to mean.

Record for each watch: model, firmware version, phone and its system, Huawei Health version, region of the HUAWEI
ID, and the result of each step. Add what you learn to PLATFORM-NOTES.md, section 7.
