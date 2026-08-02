const amfiCache = require("./amfiCache");
const goldPriceCache = require("./goldPriceCache");

// Attaches live current-value / gain-loss to a plain investment JSON object
// (as returned by Investment.toJSON()). Computed on read rather than stored,
// so a single price-cache refresh instantly updates every holding for every
// user with no batch "recompute all documents" job required.
async function priceInvestment(inv) {
  let currentPricePerUnit = null;
  let priceAsOf = null;
  let priceUnavailable = false;

  if (inv.type === "mutual_fund") {
    const nav = inv.scheme_code ? await amfiCache.getNav(inv.scheme_code) : null;
    if (nav) {
      currentPricePerUnit = nav.nav;
      priceAsOf = nav.date;
    } else {
      priceUnavailable = true;
    }
  } else if (inv.type === "gold") {
    const price = await goldPriceCache.getPricePerGram();
    if (price !== null) {
      currentPricePerUnit = price;
    } else {
      priceUnavailable = true;
    }
  }

  const investedAmount =
    inv.invested_amount != null
      ? inv.invested_amount
      : inv.avg_buy_price != null
        ? inv.avg_buy_price * inv.quantity
        : null;

  // Fall back to the user's own buy price if a live price isn't available
  // yet (e.g. gold with no API key configured) so the record still shows a
  // sensible value instead of blanking out.
  const effectivePrice =
    currentPricePerUnit != null ? currentPricePerUnit : inv.avg_buy_price;
  const currentValue = effectivePrice != null ? effectivePrice * inv.quantity : null;
  const gainAmount =
    currentValue != null && investedAmount != null ? currentValue - investedAmount : null;
  const gainPercent =
    gainAmount != null && investedAmount ? (gainAmount / investedAmount) * 100 : null;

  return {
    ...inv,
    invested_amount: investedAmount,
    current_price_per_unit: currentPricePerUnit,
    price_as_of: priceAsOf,
    price_live: currentPricePerUnit != null,
    price_unavailable: priceUnavailable,
    current_value: currentValue,
    gain_amount: gainAmount,
    gain_percent: gainPercent,
  };
}

module.exports = { priceInvestment };
