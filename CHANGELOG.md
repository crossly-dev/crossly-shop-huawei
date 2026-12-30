# Changelog

All notable changes to Crossly Shop for Huawei watches. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

Nothing has been released to AppGallery yet. Version 1.0.0 below is what the repository builds.

## [1.0.0] - not released

### Added

- Lite wearable app for HUAWEI WATCH GT 5, GT 6, GT 7 and WATCH FIT 4, FIT 5 (and their Pro models), for buyers
  on Crossly Shop. Bundle name `net.crossly.shop.watch`.
- Today: the most pressing thing in one line, then orders on the way, offers waiting on you, price drops and
  unread messages, with the last answer shown at once.
- Orders and Order detail: stage, arrival day, carrier, the carrier's latest line, shipped and delivered times,
  order number.
- Offers: price, listed price, items, and when to answer or pay by.
- Price drops: the price now, the price before, and the watchlist or wishlist the item is on.
- Every amount in its own currency; no amount when the currency is missing.
- Not connected: how to connect, and a keypad to type a read-only Personal Access Token, checked with Crossly
  before it is saved.
- Loading, empty, error and stale states ("Not updated since ..."), Refresh, and Disconnect.
- Round and rectangular layouts.
- Unit tests of the logic, the data layer and the pages, and static checks of the app, all run in CI.
- A real `hvigorw assembleHap` build (debug and release) in CI with Huawei's public command line tools.

### Known limits

- The Crossly route this app reads, `GET /v1/buyer/glance`, is not deployed yet. Until it is, the app cannot
  connect or load anything.
- Not yet run on a real watch.
- Huawei blocks network requests from watch apps in Europe, and on a WATCH GT 5 or older paired with an iPhone.
- No refresh while the app is closed.
- English only.
