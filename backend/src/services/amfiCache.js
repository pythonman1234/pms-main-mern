// Mutual fund data source: AMFI's public NAVAll.txt feed. It's free, needs
// no API key, and is updated once daily by AMFI itself — and conveniently
// it's *both* the full searchable scheme list (for the "add holding"
// autocomplete) and the price source (NAV per unit), so one fetch serves
// both jobs.
//
// Format (pipe-delimited, roughly): SchemeCode;ISIN Div Payout;ISIN Growth;
// SchemeName;NAV;Date  — with blank lines separating AMC/category sections,
// and some header-only lines with no NAV. We parse defensively and skip
// anything that doesn't look like a real row.

const AMFI_URL = "https://www.amfiindia.com/spuploads/NAVAll.txt";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // AMFI publishes once a day

let cache = {
  schemes: [], // [{ code, name, nav, date }]
  byCode: new Map(),
  fetchedAt: 0,
  lastError: null,
};

function parseNavAllText(text) {
  const schemes = [];
  const byCode = new Map();

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || !line.includes(";")) continue;

    const parts = line.split(";");
    if (parts.length < 6) continue;

    const [code, , , name, navStr, date] = parts;
    const nav = parseFloat(navStr);
    if (!code || !name || isNaN(nav)) continue; // header/section rows, "N.A." NAVs, etc.

    const entry = { code: code.trim(), name: name.trim(), nav, date: (date || "").trim() };
    schemes.push(entry);
    byCode.set(entry.code, entry);
  }

  return { schemes, byCode };
}

// Fetches fresh data from AMFI and replaces the cache. Throws on failure —
// callers should catch and fall back to whatever is already cached.
async function refresh() {
  const res = await fetch(AMFI_URL, { headers: { "User-Agent": "pms-app/1.0" } });
  if (!res.ok) throw new Error(`AMFI feed responded with ${res.status}`);
  const text = await res.text();
  const { schemes, byCode } = parseNavAllText(text);
  if (schemes.length === 0) throw new Error("AMFI feed parsed to zero schemes");

  cache = { schemes, byCode, fetchedAt: Date.now(), lastError: null };
  return cache;
}

// Ensures the cache is populated and not older than the TTL. If a refresh
// fails but we still have older cached data, we keep serving that rather
// than failing the whole request — a day-old NAV is far more useful than
// an error.
async function ensureFresh() {
  const isStale = Date.now() - cache.fetchedAt > CACHE_TTL_MS;
  if (cache.schemes.length > 0 && !isStale) return cache;

  try {
    await refresh();
  } catch (err) {
    cache.lastError = err.message;
    if (cache.schemes.length === 0) throw err; // nothing to fall back to
  }
  return cache;
}

async function searchSchemes(query, limit = 15) {
  await ensureFresh();
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  const matches = [];
  for (const scheme of cache.schemes) {
    if (scheme.name.toLowerCase().includes(q)) {
      matches.push(scheme);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

async function getNav(schemeCode) {
  await ensureFresh();
  return cache.byCode.get(schemeCode) || null;
}

function status() {
  return {
    schemeCount: cache.schemes.length,
    fetchedAt: cache.fetchedAt ? new Date(cache.fetchedAt).toISOString() : null,
    lastError: cache.lastError,
  };
}

module.exports = {
  searchSchemes,
  getNav,
  ensureFresh,
  refresh,
  status,
  _parseNavAllText: parseNavAllText,
};
