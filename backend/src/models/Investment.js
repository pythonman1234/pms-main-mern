const mongoose = require("mongoose");

// Investments module (Phase 1: Mutual Funds + Gold). Current value is
// computed on read from a live-refreshed price cache (see
// services/amfiCache.js and services/goldPriceCache.js) rather than stored
// on the document — that keeps every holding's value correct the instant
// prices refresh, with no batch "recompute all documents" job needed.
const investmentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["mutual_fund", "gold"], // more types (e.g. "stock") can join this list later
      required: true,
    },
    name: { type: String, required: true }, // scheme name, or a user label like "Gold — SBI locker"
    schemeCode: { type: String, default: null }, // AMFI scheme code, mutual funds only
    quantity: { type: Number, required: true }, // units (MF) or grams (gold)
    avgBuyPrice: { type: Number, default: null }, // per unit / per gram, enables gain-loss
    investedAmount: { type: Number, default: null }, // optional override of quantity * avgBuyPrice
    purchaseDate: { type: String, default: null },
    // Optional recurring/maturity date this holding should be reminded
    // about (SIP due date, gold bond maturity, etc.) — feeds the same
    // renewal-reminder system used for documents.
    reminderDate: { type: String, default: null },
    reminderType: {
      type: String,
      enum: ["manual", "auto"],
      default: "manual",
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

investmentSchema.set("toJSON", {
  transform: (_doc, ret) => ({
    id: ret._id.toString(),
    type: ret.type,
    name: ret.name,
    scheme_code: ret.schemeCode,
    quantity: ret.quantity,
    avg_buy_price: ret.avgBuyPrice,
    invested_amount: ret.investedAmount,
    purchase_date: ret.purchaseDate,
    reminder_date: ret.reminderDate,
    reminder_type: ret.reminderType || "manual",
    notes: ret.notes,
    created_at: ret.createdAt,
    updated_at: ret.updatedAt,
  }),
});

module.exports = mongoose.model("Investment", investmentSchema);
