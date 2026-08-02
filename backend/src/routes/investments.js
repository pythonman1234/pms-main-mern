const express = require("express");
const mongoose = require("mongoose");
const Investment = require("../models/Investment");
const { requireAuth } = require("../middleware/auth");
const amfiCache = require("../services/amfiCache");
const goldPriceCache = require("../services/goldPriceCache");
const { priceInvestment } = require("../services/investmentPricing");

const router = express.Router();

// GET /api/investments — all of the user's holdings, priced live.
router.get("/", requireAuth, async (req, res) => {
  const investments = await Investment.find({ userId: req.session.userId }).sort({
    createdAt: -1,
  });
  const priced = await Promise.all(investments.map((i) => priceInvestment(i.toJSON())));
  res.json({ investments: priced });
});

// GET /api/investments/summary — totals for the dashboard / net worth card.
router.get("/summary", requireAuth, async (req, res) => {
  const investments = await Investment.find({ userId: req.session.userId });
  const priced = await Promise.all(investments.map((i) => priceInvestment(i.toJSON())));

  const totalInvested = priced.reduce((sum, i) => sum + (i.invested_amount || 0), 0);
  const totalCurrentValue = priced.reduce((sum, i) => sum + (i.current_value || 0), 0);
  const byType = {};
  for (const i of priced) {
    byType[i.type] = (byType[i.type] || 0) + (i.current_value || 0);
  }

  res.json({
    totalInvested,
    totalCurrentValue,
    totalGain: totalCurrentValue - totalInvested,
    byType,
    holdingCount: priced.length,
  });
});

// GET /api/investments/mf-schemes?search=... — autocomplete for adding a
// mutual fund holding, backed by the cached AMFI scheme list.
router.get("/mf-schemes", requireAuth, async (req, res) => {
  try {
    const results = await amfiCache.searchSchemes(req.query.search, 15);
    res.json({
      schemes: results.map((s) => ({ scheme_code: s.code, name: s.name, nav: s.nav })),
    });
  } catch (err) {
    res.status(503).json({
      error: "Mutual fund scheme data is temporarily unavailable. Please try again shortly.",
    });
  }
});

// POST /api/investments/refresh-prices — force-refresh the shared price
// caches (bypasses their TTL) for the "Refresh Now" button.
router.post("/refresh-prices", requireAuth, async (req, res) => {
  const results = { mutualFunds: null, gold: null };
  try {
    await amfiCache.refresh();
    results.mutualFunds = amfiCache.status();
  } catch (err) {
    results.mutualFunds = { error: err.message };
  }
  try {
    await goldPriceCache.ensureFresh();
    results.gold = goldPriceCache.status();
  } catch (err) {
    results.gold = { error: err.message };
  }
  res.json(results);
});

// POST /api/investments — add a new holding.
router.post("/", requireAuth, async (req, res) => {
  const {
    type,
    name,
    scheme_code,
    quantity,
    avg_buy_price,
    invested_amount,
    purchase_date,
    reminder_date,
    reminder_type,
    notes,
  } = req.body;

  if (!["mutual_fund", "gold"].includes(type)) {
    return res.status(400).json({ error: "type must be 'mutual_fund' or 'gold'." });
  }
  if (!name || !name.trim()) return res.status(400).json({ error: "name is required." });
  if (quantity == null || isNaN(Number(quantity)) || Number(quantity) <= 0) {
    return res.status(400).json({ error: "quantity must be a positive number." });
  }
  if (type === "mutual_fund" && !scheme_code) {
    return res
      .status(400)
      .json({ error: "scheme_code is required for mutual fund holdings — pick one from search." });
  }
  if (reminder_type && !["manual", "auto"].includes(reminder_type)) {
    return res.status(400).json({ error: "reminder_type must be 'manual' or 'auto'." });
  }

  const investment = await Investment.create({
    userId: req.session.userId,
    type,
    name: name.trim(),
    schemeCode: type === "mutual_fund" ? scheme_code : null,
    quantity: Number(quantity),
    avgBuyPrice: avg_buy_price != null ? Number(avg_buy_price) : null,
    investedAmount: invested_amount != null ? Number(invested_amount) : null,
    purchaseDate: purchase_date || null,
    reminderDate: reminder_date || null,
    reminderType: reminder_type === "auto" ? "auto" : "manual",
    notes: notes || "",
  });

  const priced = await priceInvestment(investment.toJSON());
  res.status(201).json({ investment: priced });
});

// PUT /api/investments/:id — edit a holding.
router.put("/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Investment not found." });
  const investment = await Investment.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!investment) return res.status(404).json({ error: "Investment not found." });

  const {
    name,
    quantity,
    avg_buy_price,
    invested_amount,
    purchase_date,
    reminder_date,
    reminder_type,
    notes,
  } = req.body;

  if (name !== undefined) {
    if (!name.trim()) return res.status(400).json({ error: "name cannot be empty." });
    investment.name = name.trim();
  }
  if (quantity !== undefined) {
    if (isNaN(Number(quantity)) || Number(quantity) <= 0) {
      return res.status(400).json({ error: "quantity must be a positive number." });
    }
    investment.quantity = Number(quantity);
  }
  if (avg_buy_price !== undefined)
    investment.avgBuyPrice = avg_buy_price != null ? Number(avg_buy_price) : null;
  if (invested_amount !== undefined)
    investment.investedAmount = invested_amount != null ? Number(invested_amount) : null;
  if (purchase_date !== undefined) investment.purchaseDate = purchase_date;
  if (reminder_date !== undefined) investment.reminderDate = reminder_date;
  if (reminder_type !== undefined) {
    if (!["manual", "auto"].includes(reminder_type)) {
      return res.status(400).json({ error: "reminder_type must be 'manual' or 'auto'." });
    }
    investment.reminderType = reminder_type;
  }
  if (notes !== undefined) investment.notes = notes;

  await investment.save();
  const priced = await priceInvestment(investment.toJSON());
  res.json({ investment: priced });
});

// DELETE /api/investments/:id
router.delete("/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Investment not found." });
  const investment = await Investment.findOneAndDelete({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!investment) return res.status(404).json({ error: "Investment not found." });
  res.json({ ok: true });
});

module.exports = router;
