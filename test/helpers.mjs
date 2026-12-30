// Shared by the test files: the contract's example answers and a fixed clock.

import fs from 'node:fs';

/** One of test/fixtures/*.json: the examples of the buyer glance contract, verbatim. A fresh copy each call. */
export function fixture(name) {
  return JSON.parse(fs.readFileSync(new URL('./fixtures/' + name + '.json', import.meta.url), 'utf8'));
}

/** The moment the contract's examples were generated, a minute later: 2026-12-30 18:05 UTC, a Wednesday. */
export const NOW = Date.parse('2026-12-30T18:05:00.000Z');

export const TOKEN = 'crossly_pat_live_a3b1c2d4_k9x0m1n2p3q4r5s6t7u8v9w0y1z2a3b4';
export const TYPED = 'a3b1c2d4' + 'k9x0m1n2p3q4r5s6t7u8v9w0y1z2a3b4';

/** The one data request and the token check, as the paths `serve` keys on. */
export const GLANCE = '/buyer/glance?orders=10&limit=5';
export const CHECK = '/buyer/glance?orders=0&limit=0';
