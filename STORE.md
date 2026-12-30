# AppGallery submission notes

**Nothing has been submitted. No Huawei developer account exists for this project.** This file is what the account
owner needs: the steps only they can take, the listing copy, and a checklist of every asset.

Sources for every requirement are in the seller app's
[PLATFORM-NOTES.md](https://github.com/crossly-dev/crossly-huawei/blob/main/PLATFORM-NOTES.md), section 8. Huawei changes its console
often: treat the console as right where it disagrees with this file, and correct the file.

## Read this first

- **The Crossly route this app reads, `GET /v1/buyer/glance`, must be live before anything is submitted.** Until
  then a reviewer cannot connect the app, and neither can anyone else.
- Before release, the app must run on a real watch ([TESTING.md](TESTING.md), parts 4 and 5). It never has.
- Huawei blocks network requests from sports watch apps in Europe. This app depends on them. **Leave European
  countries out of the release regions**, or the listing will promise something that cannot work there.
- The listing must say that a Crossly account is needed.
- This is a second app next to the seller's `net.crossly.watch` ("Crossly"): its own app record, its own bundle
  name and its own listing, under the same developer account and the same signing key store if wanted.

## Part 1: account (owner only)

| Step | Detail |
| --- | --- |
| 1. Register | <https://developer.huawei.com/consumer/en/> with a HUAWEI ID. |
| 2. Choose the account type | **Enterprise** is the right one for Crossly: "Enterprise developers have access to more services than individual developers." It also gets the full range of Wear Engine permissions if a phone companion is built later. |
| 3. Verify identity | Enterprise: an active DUNS number (renewed within two years) or a business licence. Some countries also ask for the contact person's identity document and bank proof. Individual: passport or ID card plus a bank document. Review: "within 1 to 2 working days". |
| 4. Check the release gate | One Huawei page says an account must be "invited to use HarmonyOS-related services" before it can release, and gives agconnect@huawei.com. Newer guides do not mention it. If the console refuses to create or release a HarmonyOS app, write to that address with the account name and ID, the reason, and the device type (sports watch). |
| 5. Decide on mainland China | Releasing there needs a software copyright certificate and ICP filing. Outside it, neither. Recommended: leave mainland China out. |

## Part 2: app record and signing (owner only)

| Step | Detail |
| --- | --- |
| 1. Create the app | AppGallery Connect, My apps, New app. Platform HarmonyOS. Device type **Sports watch**. Bundle name `net.crossly.shop.watch` (it must match `entry/src/main/config.json` and `AppScope/app.json5`; change all three together if another name is wanted). |
| 2. Key and request | In DevEco Studio: Build, Generate Key and CSR. This makes a `.p12` key store and a `.csr`. Keep the `.p12` and its passwords in the company password manager. Losing them means no more updates. |
| 3. Debug certificate and profile | AppGallery Connect, Certificates, apps and profiles: a debug certificate from the `.csr`, the test watch registered by UDID, and a debug profile (`.p7b`) for both. Needed for [TESTING.md](TESTING.md), part 4. |
| 4. Release certificate and profile | The same place: a release certificate and a release profile. |
| 5. Build the release package | In DevEco Studio with the release signing config: Build, Build Hap(s)/APP(s), Build APP(s). The upload is the signed `.app` file. |

No signing file may be committed. `.gitignore` blocks `*.p12`, `*.p7b`, `*.cer` and `*.csr`.

CI could sign releases later with the files stored as GitHub secrets. That is not set up, on purpose, until there
are files to store.

## Part 3: listing copy

Language: English (United States). Huawei asks for at least English when no other language is given.

**App name**

```
Crossly Shop
```

**Brief introduction** (80 characters or fewer; this one is 68)

```
Your orders, offers and price drops from Crossly Shop on your wrist.
```

**Full introduction** (8,000 characters or fewer)

```
Crossly Shop for Huawei watches shows what is on its way to you and what is waiting on you, at a glance.

Crossly Shop is where you buy secondhand fashion, sneakers, collectibles and more from independent resellers. This watch app is a small companion to your Crossly Shop account.

WHAT YOU SEE
- Today: the one thing that matters most right now, then your orders on the way, offers waiting on you, price drops and unread messages.
- Orders: where each parcel is and the day it should arrive. Tap one for the carrier, the carrier's latest update and the order number.
- Offers: a seller's offer to answer, or an accepted offer to pay, with the price and the time it runs out.
- Price drops: items on your watchlist and wishlists that cost less now, with the old and the new price.

The watch keeps the last answer it loaded, so a glance always shows something, and tells you when it was read.

READ ONLY
The app only reads. Nothing on the watch can buy, pay or answer an offer. You do that in Crossly Shop on your phone.

LESS THAN YOUR PHONE, NEVER MORE
No address, no name, no tracking number, no payment details.

HOW TO CONNECT
You need a Crossly account. On crossly.net, open Settings, then API & developers, then Personal Access Tokens, and create a read-only token for your orders, offers, wishlists and profile. Type the last 40 characters of the token on the watch once. The steps are shown in the app.

PRIVACY
The watch talks only to crossly.net. It stores your token and the last answer on the watch, and Disconnect removes them. There are no ads and no tracking.

GOOD TO KNOW
- Keep your phone nearby and online.
- Works on HUAWEI WATCH GT 5, GT 6 and GT 7 series and on HUAWEI WATCH FIT 4 and FIT 5 series.
- With a WATCH GT 5 or older paired with an iPhone, Huawei does not let watch apps use the network, so the app cannot load anything.

The watch app is free. You need a Crossly account: crossly.net.
```

**New features** (1,000 characters or fewer outside mainland China)

```
First release: Today, Orders, Offers and Price drops for Crossly Shop buyers.
```

**Category**: Shopping, or Lifestyle or Tools if the watch tab does not offer it (watch apps take a category but no
tags).

**Price**: free. (Paid downloads for watch apps are for invited developers only.)

**Links**

| Field | Value |
| --- | --- |
| Privacy policy URL | <https://crossly.net/privacy> |
| Data subject rights URL | <https://privacy.crossly.net/> |
| Website | <https://crossly.net/shop> |
| Support | support@crossly.net |

Huawei's hosted privacy statement is only for phone, tablet and PC apps released in mainland China, so a watch app
released elsewhere must give its own URLs, as above. Check before submitting that the Crossly privacy policy
mentions the watch apps and Personal Access Tokens.

**Notes for the reviewer** (the reviewer has no Crossly account)

```
This app needs a Crossly account. Test access:
1. Sign in at https://crossly.net with the test account: <email> / <password>
2. A read-only token for the review is: <token>
3. On the watch open Crossly Shop, tap Enter token, and type the last 40 characters of the token.
The app shows the test account's orders on the way, offers, price drops and unread messages. It only reads data.
```

Create a dedicated test buyer account with sample orders, an offer and a saved item whose price dropped, and a
token with the four read scopes (`buyer:orders:read`, `buyer:offers:read`, `buyer:wishlist:read`,
`buyer:profile:read`). Delete the token after approval. Never write it in this repository.

## Part 4: asset checklist

Sports watches and smart watches share one asset set, uploaded on the Watch tab.

| Asset | Requirement | State |
| --- | --- | --- |
| App icon | 216 x 216 PNG (3 MB or less), square. 1024 x 1024 is also accepted. | **Ready:** `store/icon-216.png`, made from the brand mark by `scripts/make-icons.mjs`. Huawei's text asks for "a square-shaped icon with a transparent background"; ours is full bleed on the brand colour. If review objects, export a transparent version from the brand source. |
| Screenshots | 4 to 8, each 840 x 840 (1:1), PNG or JPG, 2 MB or less | **To make.** Capture on a real watch with the test account, then place on an 840 x 840 canvas. Suggested set: Today, Orders, Order detail, Offers, Price drops, the keypad. Nothing is drawn by hand to stand in for them. |
| App name, brief and full introduction, new features | Limits as above | **Ready**, Part 3 |
| Privacy policy URL and data rights URL | Required | **Ready**, to confirm |
| Software package | Signed `.app`, 20 MB or less for sports watches, API version 10 or later | **To build** (Part 2). The unsigned release package from CI is about 0.45 MB. |
| Permission explanation | For each sensitive permission | Not expected: the app asks only for internet access. |
| Reviewer account | A way for review to sign in | **To make** |
| Copyright certificate, ICP filing | Mainland China only | Not needed if mainland China is left out |

In-app icons are already in the package: `entry/src/main/resources/base/media/icon.png` and
`AppScope/resources/base/media/app_icon.png`, both 114 x 114. The size a watch launcher wants is not documented;
check how the icon looks in the watch's app list during testing.

## Part 5: submission checklist

- [ ] `GET https://crossly.net/api/v1/buyer/glance` is live (it answers 401 without a token, not 404)
- [ ] Test plan in TESTING.md passed on one round and one rectangular watch
- [ ] `GLANCE_ORDERS` and `GLANCE_LIMIT` confirmed or lowered after the memory check
- [ ] Version in `entry/src/main/config.json` and `AppScope/app.json5` set, and CHANGELOG.md updated
- [ ] Release package built with the release signing config
- [ ] Device type: Sports watch
- [ ] Release regions chosen: no mainland China, no European countries
- [ ] Listing text, icon and 4 to 8 screenshots uploaded on the Watch tab
- [ ] Privacy policy URL and data rights URL entered
- [ ] Reviewer notes with a working test account and token
- [ ] Submitted. Review "generally takes 3-5 working days".
- [ ] After approval: confirm the app appears in Huawei Health, Devices, AppGallery for a supported watch, install
      it from there, and delete the reviewer token
- [ ] Huawei may remove regions after review. Check the final region list.

## Not known until the owner tries

- Whether a newly verified account outside China can create and release a HarmonyOS watch app without an
  invitation.
- Whether AppGallery accepts this package as built (5.1.0 tools, compatible API 17), or asks for a newer SDK.
- Whether the Huawei Health app market shows the app to users in every chosen region.
- How review treats an app whose sign-in is a typed token.
