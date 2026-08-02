const express = require("express");
const multer = require("multer");
const path = require("path");
const mongoose = require("mongoose");
const Document = require("../models/Document");
const FileModel = require("../models/File");
const { requireAuth } = require("../middleware/auth");
const storage = require("../services/storage");
const { runExtraction } = require("../services/extraction");
const Category = require("../models/Category");
const { ensureCategoriesSeeded } = require("../services/categorySeed");

const router = express.Router();

const MAX_UPLOAD_MB = 50;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /pdf|image\/(png|jpe?g|webp)|wordprocessingml|msword/i;
    if (
      allowed.test(file.mimetype) ||
      /\.(pdf|jpe?g|png|webp|docx?)$/i.test(file.originalname)
    ) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Unsupported file type. Please upload a PDF, image, or Word document.",
        ),
      );
    }
  },
});

// ---------------------------------------------------------------------------
// POST /api/documents/extract
// Step 1 of the upload flow: accept a file, run OCR/text-extraction on it,
// and return suggested structured fields WITHOUT saving a document record
// yet. The uploaded file itself IS saved to storage + the `files` collection
// so it isn't lost if the user navigates away; it gets linked to a document
// record on confirm.
// ---------------------------------------------------------------------------
router.post(
  "/extract",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file)
        return res.status(400).json({ error: "No file uploaded." });
      const docSubtype = req.body.doc_subtype || "generic";

      const savedFile = storage.saveFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
      });

      const fileDoc = await FileModel.create({
        userId: req.session.userId,
        originalName: savedFile.original_name,
        storedName: savedFile.stored_name,
        mimeType: savedFile.mime_type,
        sizeBytes: savedFile.size_bytes,
        storageProvider: savedFile.storage_provider,
        storagePath: savedFile.storage_path,
      });

      const extraction = await runExtraction({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        docSubtype,
      });

      res.json({
        file_id: fileDoc._id.toString(),
        file_name: savedFile.original_name,
        extraction,
      });
    } catch (err) {
      console.error("Extraction error:", err);
      res.status(500).json({ error: err.message || "Failed to process file." });
    }
  },
);

// ---------------------------------------------------------------------------
// POST /api/documents
// Step 2: user has reviewed/edited the suggested fields and confirms save.
// Creates the actual document record, linked to the file from /extract.
// ---------------------------------------------------------------------------
router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      module_type,
      doc_subtype,
      title,
      fields,
      extracted_fields,
      file_id,
      file_ids,
      issue_date,
      expiry_date,
      renewal_type,
      amount,
    } = req.body;

    if (!module_type) {
      return res.status(400).json({ error: "module_type is required." });
    }
    await ensureCategoriesSeeded(req.session.userId);
    const category = await Category.findOne({
      userId: req.session.userId,
      slug: module_type,
    });
    if (!category) {
      return res
        .status(400)
        .json({ error: "Invalid module_type — no matching category found." });
    }
    if (!title) return res.status(400).json({ error: "title is required." });
    if (renewal_type && !["manual", "auto"].includes(renewal_type)) {
      return res
        .status(400)
        .json({ error: "renewal_type must be 'manual' or 'auto'." });
    }

    // file_ids (array) is the modern path — supports multiple attached
    // images/pages per document. file_id (single) is still accepted for
    // back-compat with older clients/requests.
    const rawFileIds =
      Array.isArray(file_ids) && file_ids.length > 0
        ? file_ids
        : file_id
          ? [file_id]
          : [];

    const validatedFileIds = [];
    for (const id of rawFileIds) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ error: "Invalid file_id." });
      }
      const owned = await FileModel.findOne({
        _id: id,
        userId: req.session.userId,
      });
      if (!owned) return res.status(400).json({ error: "Invalid file_id." });
      validatedFileIds.push(id);
    }

    const doc = await Document.create({
      userId: req.session.userId,
      moduleType: module_type,
      docSubtype: doc_subtype || null,
      title,
      extractedFields: extracted_fields || null,
      fields: fields || null,
      fileId: validatedFileIds[0] || null,
      fileIds: validatedFileIds,
      issueDate: issue_date || null,
      expiryDate: expiry_date || null,
      renewalType: renewal_type === "auto" ? "auto" : "manual",
      amount: amount || null,
    });

    res.status(201).json({ document: doc.toJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to save document." });
  }
});

// GET /api/documents?module_type=identity&search=passport
router.get("/", requireAuth, async (req, res) => {
  const { module_type, search } = req.query;
  const query = { userId: req.session.userId };

  if (module_type) query.moduleType = module_type;
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ title: re }, { docSubtype: re }];
  }

  const docs = await Document.find(query).sort({ createdAt: -1 });
  res.json({ documents: docs.map((d) => d.toJSON()) });
});

// GET /api/documents/:id
router.get("/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Document not found." });
  const doc = await Document.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });
  res.json({ document: doc.toJSON() });
});

// PUT /api/documents/:id
router.put("/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Document not found." });
  const doc = await Document.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const {
    title,
    fields,
    issue_date,
    expiry_date,
    renewal_type,
    amount,
    status,
    doc_subtype,
    file_ids,
  } = req.body;
  if (title !== undefined) doc.title = title;
  if (doc_subtype !== undefined) doc.docSubtype = doc_subtype;
  if (fields !== undefined) doc.fields = fields;
  if (issue_date !== undefined) doc.issueDate = issue_date;
  if (expiry_date !== undefined) doc.expiryDate = expiry_date;
  if (renewal_type !== undefined) {
    if (!["manual", "auto"].includes(renewal_type)) {
      return res
        .status(400)
        .json({ error: "renewal_type must be 'manual' or 'auto'." });
    }
    doc.renewalType = renewal_type;
  }
  if (amount !== undefined) doc.amount = amount;
  if (status !== undefined) doc.status = status;

  if (file_ids !== undefined) {
    if (!Array.isArray(file_ids)) {
      return res.status(400).json({ error: "file_ids must be an array." });
    }
    const validatedFileIds = [];
    for (const id of file_ids) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ error: "Invalid file_id." });
      }
      const owned = await FileModel.findOne({
        _id: id,
        userId: req.session.userId,
      });
      if (!owned) return res.status(400).json({ error: "Invalid file_id." });
      validatedFileIds.push(id);
    }
    doc.fileIds = validatedFileIds;
    doc.fileId = validatedFileIds[0] || null;
  }

  await doc.save();

  res.json({ document: doc.toJSON() });
});

// DELETE /api/documents/:id
router.delete("/:id", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Document not found." });
  const doc = await Document.findOneAndDelete({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });
  // Note: intentionally leaving the underlying file record/blob in place in
  // case other records reference it; add a reference-count check if desired.
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Notes sub-resource — unlimited free-form notes per document/module record.
// ---------------------------------------------------------------------------

// POST /api/documents/:id/notes
router.post("/:id/notes", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(404).json({ error: "Document not found." });
  const doc = await Document.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const { title, description } = req.body;
  if (!title || !title.trim())
    return res.status(400).json({ error: "Note title is required." });

  doc.notes.push({ title: title.trim(), description: description || "" });
  await doc.save();

  res.status(201).json({ document: doc.toJSON() });
});

// PUT /api/documents/:id/notes/:noteId
router.put("/:id/notes/:noteId", requireAuth, async (req, res) => {
  if (
    !mongoose.isValidObjectId(req.params.id) ||
    !mongoose.isValidObjectId(req.params.noteId)
  )
    return res.status(404).json({ error: "Note not found." });
  const doc = await Document.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const note = doc.notes.id(req.params.noteId);
  if (!note) return res.status(404).json({ error: "Note not found." });

  const { title, description } = req.body;
  if (title !== undefined) {
    if (!title.trim())
      return res.status(400).json({ error: "Note title cannot be empty." });
    note.title = title.trim();
  }
  if (description !== undefined) note.description = description;
  await doc.save();

  res.json({ document: doc.toJSON() });
});

// DELETE /api/documents/:id/notes/:noteId
router.delete("/:id/notes/:noteId", requireAuth, async (req, res) => {
  if (
    !mongoose.isValidObjectId(req.params.id) ||
    !mongoose.isValidObjectId(req.params.noteId)
  )
    return res.status(404).json({ error: "Note not found." });
  const doc = await Document.findOne({
    _id: req.params.id,
    userId: req.session.userId,
  });
  if (!doc) return res.status(404).json({ error: "Document not found." });

  const note = doc.notes.id(req.params.noteId);
  if (!note) return res.status(404).json({ error: "Note not found." });

  note.deleteOne();
  await doc.save();

  res.json({ document: doc.toJSON() });
});

// GET /api/documents/file/:fileId - download/view the original uploaded file
router.get("/file/:fileId", requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.fileId))
    return res.status(404).json({ error: "File not found." });
  const file = await FileModel.findOne({
    _id: req.params.fileId,
    userId: req.session.userId,
  });
  if (!file) return res.status(404).json({ error: "File not found." });

  res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${path.basename(file.originalName)}"`,
  );
  res.send(storage.getFileBuffer(file.storagePath));
});

module.exports = router;
