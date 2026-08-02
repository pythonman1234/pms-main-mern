const express = require("express");
const mongoose = require("mongoose");
const Category = require("../models/Category");
const Document = require("../models/Document");
const { requireAuth } = require("../middleware/auth");
const { ensureCategoriesSeeded, slugify } = require("../services/categorySeed");

const router = express.Router();

// GET /api/categories
router.get("/", requireAuth, async (req, res) => {
  try {
    const categories = await ensureCategoriesSeeded(req.session.userId);
    res.json({ categories: categories.map((c) => c.toJSON()) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load categories." });
  }
});

// POST /api/categories — add a new custom sidebar item
router.post("/", requireAuth, async (req, res) => {
  try {
    const { label, icon } = req.body;
    if (!label || !label.trim())
      return res.status(400).json({ error: "label is required." });

    await ensureCategoriesSeeded(req.session.userId); // make sure order numbering is consistent

    const baseSlug = slugify(label);
    let finalSlug = baseSlug;
    let suffix = 1;
    // eslint-disable-next-line no-await-in-loop
    while (
      await Category.findOne({ userId: req.session.userId, slug: finalSlug })
    ) {
      finalSlug = `${baseSlug}_${suffix++}`;
    }

    const last = await Category.findOne({ userId: req.session.userId }).sort({
      order: -1,
    });
    const category = await Category.create({
      userId: req.session.userId,
      slug: finalSlug,
      label: label.trim(),
      icon: icon || "📁",
      order: last ? last.order + 1 : 0,
    });

    res.status(201).json({ category: category.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create category." });
  }
});

// PUT /api/categories/reorder — bulk-update order from an array of category ids.
// Registered BEFORE the "/:id" route below so Express doesn't treat
// "reorder" as an :id value.
router.put("/reorder", requireAuth, async (req, res) => {
  try {
    const { order } = req.body;
    if (!Array.isArray(order))
      return res
        .status(400)
        .json({ error: "order must be an array of category ids." });

    await Promise.all(
      order.map((id, index) =>
        mongoose.isValidObjectId(id)
          ? Category.updateOne(
              { _id: id, userId: req.session.userId },
              { order: index },
            )
          : Promise.resolve(),
      ),
    );

    const categories = await Category.find({ userId: req.session.userId }).sort(
      { order: 1 },
    );
    res.json({ categories: categories.map((c) => c.toJSON()) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to reorder categories." });
  }
});

// PUT /api/categories/:id — rename and/or change icon
router.put("/:id", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ error: "Category not found." });
    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.session.userId,
    });
    if (!category)
      return res.status(404).json({ error: "Category not found." });

    const { label, icon } = req.body;
    if (label !== undefined) {
      if (!label.trim())
        return res.status(400).json({ error: "label cannot be empty." });
      category.label = label.trim();
    }
    if (icon !== undefined) category.icon = icon || "📁";
    await category.save();

    res.json({ category: category.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update category." });
  }
});

// DELETE /api/categories/:id — refuses if documents still use this category,
// so nothing becomes silently unreachable in the sidebar.
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ error: "Category not found." });
    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.session.userId,
    });
    if (!category)
      return res.status(404).json({ error: "Category not found." });

    const docCount = await Document.countDocuments({
      userId: req.session.userId,
      moduleType: category.slug,
    });
    if (docCount > 0) {
      return res.status(400).json({
        error: `Can't delete — ${docCount} document(s) still use "${category.label}". Delete or move them first.`,
      });
    }

    await Category.deleteOne({ _id: category._id });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete category." });
  }
});

// ---------- Document-type ("Document type" dropdown) sub-routes ----------
// Nested under a category: e.g. Passport / Driving License under "Identity
// Documents". Slug stays stable on rename so extraction.js's per-slug
// heuristics (passport, bank_statement, etc.) keep working; only the label
// (display text) changes.

// POST /api/categories/:id/doc-types
router.post("/:id/doc-types", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ error: "Category not found." });
    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.session.userId,
    });
    if (!category)
      return res.status(404).json({ error: "Category not found." });

    // Self-heal legacy categories that predate this field (defensive, in
    // case ensureCategoriesSeeded's backfill hasn't run for this one yet).
    if (!category.docSubtypes || category.docSubtypes.length === 0) {
      category.docSubtypes = [];
    }

    const { label } = req.body;
    if (!label || !label.trim())
      return res.status(400).json({ error: "label is required." });

    const baseSlug = slugify(label);
    let finalSlug = baseSlug;
    let suffix = 1;
    while (category.docSubtypes.some((d) => d.slug === finalSlug)) {
      finalSlug = `${baseSlug}_${suffix++}`;
    }

    category.docSubtypes.push({ slug: finalSlug, label: label.trim() });
    category.markModified("docSubtypes"); // guarantee the push is detected & persisted
    await category.save();
    res.status(201).json({ category: category.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add document type." });
  }
});

// PUT /api/categories/:id/doc-types/:slug — rename only (slug stays put)
router.put("/:id/doc-types/:slug", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ error: "Category not found." });
    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.session.userId,
    });
    if (!category)
      return res.status(404).json({ error: "Category not found." });

    const subtype = category.docSubtypes.find(
      (d) => d.slug === req.params.slug,
    );
    if (!subtype)
      return res.status(404).json({ error: "Document type not found." });

    const { label } = req.body;
    if (!label || !label.trim())
      return res.status(400).json({ error: "label is required." });
    subtype.label = label.trim();
    category.markModified("docSubtypes");
    await category.save();
    res.json({ category: category.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to rename document type." });
  }
});

// DELETE /api/categories/:id/doc-types/:slug — refuses if documents use it
router.delete("/:id/doc-types/:slug", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ error: "Category not found." });
    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.session.userId,
    });
    if (!category)
      return res.status(404).json({ error: "Category not found." });

    const exists = category.docSubtypes.some((d) => d.slug === req.params.slug);
    if (!exists)
      return res.status(404).json({ error: "Document type not found." });

    const docCount = await Document.countDocuments({
      userId: req.session.userId,
      moduleType: category.slug,
      docSubtype: req.params.slug,
    });
    if (docCount > 0) {
      return res.status(400).json({
        error: `Can't delete — ${docCount} document(s) still use this document type. Delete or move them first.`,
      });
    }

    category.docSubtypes = category.docSubtypes.filter(
      (d) => d.slug !== req.params.slug,
    );
    category.markModified("docSubtypes");
    await category.save();
    res.json({ category: category.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete document type." });
  }
});

module.exports = router;
