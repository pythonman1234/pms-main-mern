// Unlike mutual funds, there's no single free, no-signup gold-rate feed
// that's reliable long-term. So this is a small pluggable provider: set
// GOLD_API_KEY in the backend .env (a free-tier key from a provider like
// goldapi.io covers this comfortably) and gold holdings auto-price exactly
// like mutual funds do. Without a key, gold holdings simply fall back to
// the value the user enters by hand — nothing breaks, it just isn't
// automatic until a key is added.

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // refresh a few times a day

let cache = {
  pricePerGramInr: null,
  fetchedAt: 0,
  lastError: null,
};

async function fetchFromProvider() {
  const apiKey = process.env.GOLD_API_KEY;
  if (!apiKey) return null; // not configured — caller falls back to manual entry

  // goldapi.io returns price per troy ounce in the requested currency;
  // 1 troy ounce = 31.1034768 grams.
  const res = await fetch("https://www.goldapi.io/api/XAU/INR", {
    headers: { "x-access-token": apiKey, "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error(`Gold price provider responded with ${res.status}`);
  const data = await res.json();
  if (!data.price) throw new Error("Gold price provider returned no price");
  return data.price / 31.1034768;
}

async function ensureFresh() {
  const isStale = Date.now() - cache.fetchedAt > CACHE_TTL_MS;
  if (cache.pricePerGramInr !== null && !isStale) return cache;

  try {
    const price = await fetchFromProvider();
    if (price !== null) {
      cache = { pricePerGramInr: price, fetchedAt: Date.now(), lastError: null };
    }
  } catch (err) {
    cache.lastError = err.message;
    // Keep serving the last known price (if any) rather than erroring out.
  }
  return cache;
}

async function getPricePerGram() {
  await ensureFresh();
  return cache.pricePerGramInr; // null if no API key configured / never succeeded
}

function status() {
  return {
    configured: Boolean(process.env.GOLD_API_KEY),
    pricePerGramInr: cache.pricePerGramInr,
    fetchedAt: cache.fetchedAt ? new Date(cache.fetchedAt).toISOString() : null,
    lastError: cache.lastError,
  };
}

module.exports = { getPricePerGram, ensureFresh, status };
