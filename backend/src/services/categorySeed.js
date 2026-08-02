const Category = require("../models/Category");

// The app's original fixed module list — now just the starting point new
// (or pre-existing) users get seeded with, fully editable afterwards.
const DEFAULT_CATEGORIES = [
  {
    slug: "identity",
    label: "Identity Documents",
    icon: "🪪",
    docSubtypes: [
      { slug: "passport", label: "Passport" },
      { slug: "driving_license", label: "Driving License" },
      { slug: "national_id", label: "National ID" },
      { slug: "generic", label: "Generic" },
    ],
  },
  {
    slug: "bank",
    label: "Bank Accounts",
    icon: "🏦",
    docSubtypes: [
      { slug: "bank_statement", label: "Bank Statement" },
      { slug: "generic", label: "Generic" },
    ],
  },
  {
    slug: "bill",
    label: "Bills & Subscriptions",
    icon: "💳",
    docSubtypes: [
      { slug: "invoice", label: "Invoice" },
      { slug: "generic", label: "Generic" },
    ],
  },
  {
    slug: "insurance",
    label: "Insurance",
    icon: "🛡️",
    docSubtypes: [
      { slug: "insurance", label: "Insurance" },
      { slug: "generic", label: "Generic" },
    ],
  },
  {
    slug: "asset",
    label: "Assets",
    icon: "🏘️",
    docSubtypes: [{ slug: "generic", label: "Generic" }],
  },
  {
    slug: "tenancy",
    label: "Tenancy",
    icon: "📄",
    docSubtypes: [{ slug: "generic", label: "Generic" }],
  },
  {
    slug: "device",
    label: "Devices",
    icon: "💻",
    docSubtypes: [
      { slug: "invoice", label: "Invoice" },
      { slug: "generic", label: "Generic" },
    ],
  },
  {
    slug: "legal",
    label: "Will / Legal",
    icon: "⚖️",
    docSubtypes: [{ slug: "generic", label: "Generic" }],
  },
];

// Lazily seeds a user's categories the first time they're needed, so
// existing users (who signed up before this feature existed) transparently
// get the original modules instead of an empty sidebar.
//
// Also backfills docSubtypes on any category that predates that field being
// added to the schema — those documents never had it actually persisted in
// Mongo, so we fix them up (and save) the first time we see them, instead of
// leaving them in a half-migrated state.
async function ensureCategoriesSeeded(userId) {
  const existing = await Category.find({ userId }).sort({ order: 1 });

  if (existing.length === 0) {
    const seeded = DEFAULT_CATEGORIES.map((c, i) => ({
      ...c,
      userId,
      order: i,
    }));
    return Category.insertMany(seeded);
  }

  await Promise.all(
    existing.map(async (cat) => {
      if (!cat.docSubtypes || cat.docSubtypes.length === 0) {
        const defaults = DEFAULT_CATEGORIES.find((c) => c.slug === cat.slug);
        cat.docSubtypes = defaults
          ? defaults.docSubtypes
          : [{ slug: "generic", label: "Generic" }];
        cat.markModified("docSubtypes");
        await cat.save();
      }
    }),
  );

  return existing;
}

function slugify(label) {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || `category_${Date.now()}`;
}

module.exports = { DEFAULT_CATEGORIES, ensureCategoriesSeeded, slugify };
