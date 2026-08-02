const mongoose = require("mongoose");

// A free-form note attached to a document/module record. Each record can
// carry an unlimited number of these (Feature: Notes system). Kept as a
// subdocument array on Document itself rather than its own collection —
// notes always load/save together with their parent record, and there's
// no use case yet for querying notes independently of a document.
const noteSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
  },
  { timestamps: true },
);

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // No longer a fixed enum — module_type is validated at the route level
    // against the user's own (fully customizable) categories instead.
    moduleType: { type: String, required: true },
    docSubtype: { type: String, default: null }, // e.g. passport, driving_license, health_insurance
    title: { type: String, required: true },
    extractedFields: { type: mongoose.Schema.Types.Mixed, default: null }, // raw auto-extraction output
    fields: { type: mongoose.Schema.Types.Mixed, default: null }, // user-confirmed structured fields
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "File",
      default: null,
    }, // kept for backward compatibility (first/primary file)
    fileIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "File" }], // full list of attached files (e.g. multiple photos of one document)
    issueDate: { type: String, default: null },
    // Also used as the "Renewal Date" for renewable documents (driving
    // license, passport, insurance, property docs, etc.) — the countdown /
    // reminder system (Feature: Renewal Reminders) is driven entirely off
    // this single date field, so every module that has a renewal concept
    // just stores it here rather than needing a parallel field.
    expiryDate: { type: String, default: null, index: true },
    // Lets the user tell renewal reminders whether this document renews by
    // itself (e.g. an auto-pay insurance policy) or needs the user to
    // manually go renew it (e.g. a passport). Purely informational — it
    // doesn't change how the countdown is computed, but the dashboard and
    // notification bell use it to soften auto-renewing items instead of
    // flagging them as urgent.
    renewalType: {
      type: String,
      enum: ["manual", "auto"],
      default: "manual",
    },
    amount: { type: Number, default: null },
    status: { type: String, default: "active" },
    notes: { type: [noteSchema], default: [] },
  },
  { timestamps: true },
);

// Transform to snake_case keys so the response shape matches the API
// contract the React frontend already expects (module_type, doc_subtype,
// file_id, expiry_date, etc.) regardless of the database underneath.
documentSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret) => ({
    id: ret._id.toString(),
    module_type: ret.moduleType,
    doc_subtype: ret.docSubtype,
    title: ret.title,
    extracted_fields: ret.extractedFields,
    fields: ret.fields,
    file_id: ret.fileId ? ret.fileId.toString() : null,
    file_ids:
      Array.isArray(ret.fileIds) && ret.fileIds.length > 0
        ? ret.fileIds.map((f) => f.toString())
        : ret.fileId
          ? [ret.fileId.toString()] // back-compat: old docs only ever had a single fileId
          : [],
    issue_date: ret.issueDate,
    expiry_date: ret.expiryDate,
    renewal_type: ret.renewalType || "manual",
    amount: ret.amount,
    status: ret.status,
    notes: (ret.notes || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((n) => ({
        id: n._id.toString(),
        title: n.title,
        description: n.description,
        created_at: n.createdAt,
        updated_at: n.updatedAt,
      })),
    created_at: ret.createdAt,
    updated_at: ret.updatedAt,
  }),
});

module.exports = mongoose.model("Document", documentSchema);
