const mongoose = require("mongoose");

// A user's custom sidebar categories (replaces the old hardcoded module
// list). `slug` is what gets stored on Document.moduleType and used in the
// /documents/:moduleType route — it's generated from the label but kept
// stable even if the label is renamed later, so existing documents don't
// get orphaned by a rename.
const categorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    slug: { type: String, required: true },
    label: { type: String, required: true },
    icon: { type: String, default: "📁" },
    order: { type: Number, default: 0 },
    // "Document type" dropdown options for this category (e.g. Passport,
    // Driving License under "Identity Documents"). Same slug/label split as
    // categories: slug stays stable (extraction.js matches on it) even if
    // the label is renamed.
    docSubtypes: {
      type: [
        {
          slug: { type: String, required: true },
          label: { type: String, required: true },
        },
      ],
      default: () => [{ slug: "generic", label: "Generic" }],
    },
  },
  { timestamps: true },
);

categorySchema.index({ userId: 1, slug: 1 }, { unique: true });

categorySchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret) => ({
    id: ret._id.toString(),
    slug: ret.slug,
    label: ret.label,
    icon: ret.icon,
    order: ret.order,
    doc_subtypes: (ret.docSubtypes || []).map((d) => ({
      slug: d.slug,
      label: d.label,
    })),
  }),
});

module.exports = mongoose.model("Category", categorySchema);
