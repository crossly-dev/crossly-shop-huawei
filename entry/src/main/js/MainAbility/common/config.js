// Build-time constants. Nothing here is a secret.

export default {
  /** The Crossly API. TLS only: the token is a bearer secret. */
  API_BASE: 'https://crossly.net/api',

  /** Sent as User-Agent so Crossly can tell this client apart in its logs. */
  USER_AGENT: 'CrosslyShopHuawei/1.0 (HarmonyOS lite wearable)',

  /**
   * How many orders the one request asks for (the API allows 0 to 10), and how many offers and price drops
   * (0 to 5 each). At these maxima the whole answer is about 6.5 KB, which is less than one page of the order
   * list the Crossly seller watch app already parses on the same watches. PLATFORM-NOTES.md, section 6, has the
   * reasoning; lower both here if a real watch runs short of memory.
   */
  GLANCE_ORDERS: 10,
  GLANCE_LIMIT: 5,

  /**
   * An answer older than this is asked for again when a screen opens. Crossly builds one answer per person and
   * reuses it for 120 seconds, so asking sooner only returns the same numbers.
   */
  STALE_AFTER_MS: 120000,

  /**
   * While Today stays open the watch asks again after the answer's own refreshAfterSeconds, held between these
   * two bounds. A lite wearable app has no background service: nothing is refreshed while the app is closed.
   */
  AUTO_REFRESH_MIN_S: 120,
  AUTO_REFRESH_MAX_S: 3600,

  /** After a 429 without a Retry-After the watch waits this long before it asks by itself again. */
  RETRY_DEFAULT_S: 60,

  /** A request that has not answered after this long counts as a network failure. */
  REQUEST_TIMEOUT_MS: 40000,
};
