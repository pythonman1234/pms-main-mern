import { useEffect, useState } from "react";
import api from "../api/client";

const EXCLUDED_KEYS = [
  "dates_found",
  "amounts_found",
  "emails_found",
  "phones_found",
  "possible_issue_date",
  "possible_expiry_date",
];

const FILE_URL_BASE =
  import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const FALLBACK_DOC_TYPES = [{ slug: "generic", label: "Generic" }];

/**
 * Shared form for both:
 *  - Adding a new document (existingDoc not passed): upload -> review -> save
 *  - Editing an existing document (existingDoc passed): starts straight on
 *    the review step, pre-filled, and PUTs instead of POSTs on save.
 *
 * Supports attaching MULTIPLE files (e.g. several photos of one document,
 * front+back of a card, multi-page scan) — each gets extracted and the
 * results are merged, but every file is kept and shown individually.
 *
 * The "Document type" dropdown is also fully editable per-category (rename,
 * add, delete) via a small inline manager instead of a hardcoded list.
 */
export default function DocumentUploadForm({
  moduleType,
  onSaved,
  onCancel,
  existingDoc,
}) {
  const isEditMode = !!existingDoc;

  const [step, setStep] = useState(isEditMode ? "review" : "upload"); // upload -> review -> saving
  const [pendingFiles, setPendingFiles] = useState([]); // File[] chosen but not yet uploaded/extracted
  const [docSubtype, setDocSubtype] = useState(
    existingDoc?.doc_subtype || "generic",
  );
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [extractionWarnings, setExtractionWarnings] = useState([]);

  // Document-type options for this category, fetched from its Category doc.
  const [categoryId, setCategoryId] = useState(null);
  const [docTypes, setDocTypes] = useState(FALLBACK_DOC_TYPES);
  const [manageTypesOpen, setManageTypesOpen] = useState(false);
  const [newTypeLabel, setNewTypeLabel] = useState("");
  const [savingType, setSavingType] = useState(false);

  useEffect(() => {
    fetchCategoryInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleType]);

  async function fetchCategoryInfo() {
    try {
      const res = await api.get("/categories");
      const match = res.data.categories.find((c) => c.slug === moduleType);
      if (match) {
        setCategoryId(match.id);
        setDocTypes(
          match.doc_subtypes && match.doc_subtypes.length > 0
            ? match.doc_subtypes
            : FALLBACK_DOC_TYPES,
        );
        setDocSubtype(
          (prev) => prev || match.doc_subtypes?.[0]?.slug || "generic",
        );
        return match.id;
      }
      return null;
    } catch (err) {
      setError(
        "Could not load document types for this category. Try reloading the page.",
      );
      return null;
    }
  }

  // categoryId is normally already set by the effect above, but if a click
  // ever beats that fetch (or it silently missed), re-resolve it here rather
  // than failing with no feedback.
  async function resolveCategoryId() {
    if (categoryId) return categoryId;
    return fetchCategoryInfo();
  }

  // Files already uploaded (and, for edit mode, previously saved) — each is
  // { id, name }. This is what actually gets sent as file_ids on save.
  const [attachedFiles, setAttachedFiles] = useState(() => {
    if (!existingDoc) return [];
    const ids =
      existingDoc.file_ids && existingDoc.file_ids.length > 0
        ? existingDoc.file_ids
        : existingDoc.file_id
          ? [existingDoc.file_id]
          : [];
    return ids.map((id, i) => ({ id, name: `File ${i + 1}` }));
  });

  // Editable form fields.
  const [title, setTitle] = useState(existingDoc?.title || "");
  const [issueDate, setIssueDate] = useState(existingDoc?.issue_date || "");
  const [expiryDate, setExpiryDate] = useState(existingDoc?.expiry_date || "");
  const [renewalType, setRenewalType] = useState(
    existingDoc?.renewal_type || "manual",
  );
  const [amount, setAmount] = useState(
    existingDoc?.amount != null ? String(existingDoc.amount) : "",
  );
  // Array (not a plain object) so both the field NAME and its value are
  // independently editable, and the user can add/remove fields freely.
  const [extraFields, setExtraFields] = useState(() => {
    if (!existingDoc?.fields) return [];
    return Object.entries(existingDoc.fields)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => ({
        id: `${k}-${Math.random().toString(36).slice(2, 8)}`,
        label: k, // already a human-typed label from when it was saved
        value: v ?? "",
      }));
  });

  // Uploads + extracts every selected file, merging the suggested fields
  // (first non-empty value found wins — never overwrites something already
  // filled in) and appending each file to attachedFiles. Used both for the
  // initial upload step and for "add more files" while reviewing/editing.
  async function runExtraction(filesToProcess) {
    if (!filesToProcess.length) return;
    setError("");
    setExtracting(true);
    try {
      const newAttached = [];
      const mergedFields = {};
      const warnings = [];
      let shouldSetTitle = !title;

      for (const f of filesToProcess) {
        const form = new FormData();
        form.append("file", f);
        form.append("doc_subtype", docSubtype);
        const res = await api.post("/documents/extract", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        newAttached.push({
          id: res.data.file_id,
          name: res.data.file_name || f.name,
        });

        const extractedFields = res.data.extraction?.fields || {};
        if (res.data.extraction?.warning)
          warnings.push(res.data.extraction.warning);

        Object.entries(extractedFields).forEach(([k, v]) => {
          if (v && !mergedFields[k]) mergedFields[k] = v;
        });

        if (shouldSetTitle) {
          setTitle(f.name.replace(/\.[^.]+$/, ""));
          shouldSetTitle = false;
        }
      }

      setAttachedFiles((prev) => [...prev, ...newAttached]);
      setIssueDate(
        (prev) => prev || normalizeDateGuess(mergedFields.possible_issue_date),
      );
      setExpiryDate(
        (prev) => prev || normalizeDateGuess(mergedFields.possible_expiry_date),
      );
      setAmount((prev) => prev || firstAmount(mergedFields.amounts_found));
      setExtraFields((prev) => {
        const existingLabels = new Set(prev.map((f) => f.label.toLowerCase()));
        const additions = Object.entries(mergedFields)
          .filter(([k]) => !EXCLUDED_KEYS.includes(k))
          .filter(
            ([k]) => !existingLabels.has(k.replace(/_/g, " ").toLowerCase()),
          )
          .map(([k, v]) => ({
            id: `${k}-${Math.random().toString(36).slice(2, 8)}`,
            label: k.replace(/_/g, " "),
            value: v ?? "",
          }));
        return [...prev, ...additions];
      });
      setExtractionWarnings((prev) => [...prev, ...warnings]);
      setStep("review");
    } catch (err) {
      setError(err.response?.data?.error || "Extraction failed.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleExtract(e) {
    e.preventDefault();
    if (!pendingFiles.length)
      return setError("Please choose at least one file.");
    const files = pendingFiles;
    setPendingFiles([]);
    await runExtraction(files);
  }

  async function handleAddMoreFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = ""; // allow re-selecting the same file later
    if (files.length) await runExtraction(files);
  }

  // Lets the user skip file upload entirely and fill everything in by hand.
  function handleManualEntry() {
    setError("");
    setPendingFiles([]);
    setStep("review");
  }

  function removeAttachedFile(id) {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleConfirmSave(e) {
    e.preventDefault();
    setError("");
    setStep("saving");
    try {
      // Convert the editable [{label, value}] rows back into a plain object
      // keyed by whatever field name the user settled on. Rows with a blank
      // name are dropped (nothing meaningful to save them under).
      const fieldsObject = {};
      extraFields.forEach(({ label, value }) => {
        const key = label.trim();
        if (!key) return;
        fieldsObject[key] = value;
      });
      const fileIds = attachedFiles.map((f) => f.id);

      if (isEditMode) {
        await api.put(`/documents/${existingDoc.id}`, {
          title,
          doc_subtype: docSubtype,
          fields: fieldsObject,
          file_ids: fileIds,
          issue_date: issueDate || null,
          expiry_date: expiryDate || null,
          renewal_type: renewalType,
          amount: amount ? Number(amount) : null,
        });
      } else {
        await api.post("/documents", {
          module_type: moduleType,
          doc_subtype: docSubtype,
          title,
          fields: fieldsObject,
          file_ids: fileIds,
          issue_date: issueDate || null,
          expiry_date: expiryDate || null,
          renewal_type: renewalType,
          amount: amount ? Number(amount) : null,
        });
      }
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save document.");
      setStep("review");
    }
  }

  function updateExtraFieldLabel(id, label) {
    setExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, label } : f)),
    );
  }

  function updateExtraFieldValue(id, value) {
    setExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, value } : f)),
    );
  }

  function removeExtraField(id) {
    setExtraFields((prev) => prev.filter((f) => f.id !== id));
  }

  function addExtraField() {
    setExtraFields((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: "",
        value: "",
      },
    ]);
  }

  // --- Document-type management (add / rename / delete for this category) ---

  function handleRenameTypeLocal(slug, label) {
    setDocTypes((prev) =>
      prev.map((d) => (d.slug === slug ? { ...d, label } : d)),
    );
  }

  async function saveRenameType(slug, label) {
    if (!label.trim()) return;
    const id = await resolveCategoryId();
    if (!id)
      return setError("Could not find this category — try reloading the page.");
    try {
      await api.put(`/categories/${id}/doc-types/${slug}`, {
        label: label.trim(),
      });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to rename document type.");
    }
  }

  async function handleDeleteType(slug) {
    if (!confirm("Remove this document type option?")) return;
    const id = await resolveCategoryId();
    if (!id)
      return setError("Could not find this category — try reloading the page.");
    try {
      await api.delete(`/categories/${id}/doc-types/${slug}`);
      setDocTypes((prev) => {
        const next = prev.filter((d) => d.slug !== slug);
        if (docSubtype === slug) setDocSubtype(next[0]?.slug || "generic");
        return next.length ? next : FALLBACK_DOC_TYPES;
      });
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete document type.");
    }
  }

  async function handleAddType(e) {
    if (e) e.preventDefault();
    if (!newTypeLabel.trim()) return;
    setSavingType(true);
    setError("");
    try {
      const id = await resolveCategoryId();
      if (!id) {
        setError("Could not find this category — try reloading the page.");
        return;
      }
      const res = await api.post(`/categories/${id}/doc-types`, {
        label: newTypeLabel.trim(),
      });
      setDocTypes(res.data.category.doc_subtypes);
      setNewTypeLabel("");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add document type.");
    } finally {
      setSavingType(false);
    }
  }

  // Make sure the currently-selected subtype always appears as an option,
  // even if it was since renamed/removed from the category's list elsewhere.
  const selectableDocTypes = docTypes.some((d) => d.slug === docSubtype)
    ? docTypes
    : docSubtype
      ? [...docTypes, { slug: docSubtype, label: docSubtype }]
      : docTypes;

  function renderDocTypeField() {
    return (
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="block text-sm font-medium text-slate-700">
            Document type
          </label>
          <button
            type="button"
            onClick={() => setManageTypesOpen((v) => !v)}
            className="text-xs font-medium text-brand-600 hover:underline"
          >
            {manageTypesOpen ? "Done" : "Manage types"}
          </button>
        </div>
        <select
          value={docSubtype}
          onChange={(e) => setDocSubtype(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        >
          {selectableDocTypes.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.label}
            </option>
          ))}
        </select>

        {manageTypesOpen && (
          <div className="mt-2 space-y-2 rounded border border-slate-200 p-3">
            {docTypes.map((d) => (
              <div key={d.slug} className="flex items-center gap-2">
                <input
                  value={d.label}
                  onChange={(e) =>
                    handleRenameTypeLocal(d.slug, e.target.value)
                  }
                  onBlur={(e) => saveRenameType(d.slug, e.target.value)}
                  className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
                />
                <button
                  type="button"
                  onClick={() => handleDeleteType(d.slug)}
                  title="Delete this type"
                  className="text-sm text-red-500 hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <input
                value={newTypeLabel}
                onChange={(e) => setNewTypeLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddType();
                  }
                }}
                placeholder="New document type"
                className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
              />
              <button
                type="button"
                onClick={() => handleAddType()}
                disabled={savingType || !newTypeLabel.trim()}
                className="rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                + Add
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      {error && (
        <div className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {step === "upload" && (
        <form onSubmit={handleExtract} className="space-y-4">
          {renderDocTypeField()}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              File(s) — PDF, image(s), or DOCX
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.doc"
              multiple
              onChange={(e) =>
                setPendingFiles(Array.from(e.target.files || []))
              }
              className="w-full text-sm"
            />
            <p className="mt-1 text-xs text-slate-400">
              You can select multiple images at once (e.g. front &amp; back of a
              card, or several pages). Images use OCR. PDFs/DOCX use text
              extraction. Scanned (image-only) PDFs may need manual entry.
            </p>
            {pendingFiles.length > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                {pendingFiles.length} file(s) selected.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={extracting}
              className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {extracting ? "Extracting…" : "Upload & Extract"}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded px-4 py-2 text-sm text-slate-500 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">or</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleManualEntry}
            className="w-full rounded border border-dashed border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Enter details manually (no file)
          </button>
        </form>
      )}

      {(step === "review" || step === "saving") && (
        <form onSubmit={handleConfirmSave} className="space-y-4">
          {extractionWarnings.map((w, i) => (
            <div
              key={i}
              className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              {w}
            </div>
          ))}
          <p className="text-sm text-slate-500">
            {isEditMode
              ? "Edit any of the details below and save your changes."
              : attachedFiles.length > 0
                ? "Review the auto-extracted details below and correct anything before saving."
                : "Fill in the details below, then save."}
          </p>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {renderDocTypeField()}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Issue date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Renewal / Expiry date
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-400">
                Drives the live countdown and renewal reminders.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Renewal Type
            </label>
            <div className="flex gap-3">
              <label
                className={`flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  renewalType === "manual"
                    ? "border-brand-500 bg-brand-50 text-brand-700"
                    : "border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="renewalType"
                  value="manual"
                  checked={renewalType === "manual"}
                  onChange={() => setRenewalType("manual")}
                  className="accent-brand-600"
                />
                <span>
                  ✋ Manual Renewal
                  <span className="block text-xs font-normal text-slate-400">
                    You'll renew this yourself
                  </span>
                </span>
              </label>
              <label
                className={`flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  renewalType === "auto"
                    ? "border-brand-500 bg-brand-50 text-brand-700"
                    : "border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="renewalType"
                  value="auto"
                  checked={renewalType === "auto"}
                  onChange={() => setRenewalType("auto")}
                  className="accent-brand-600"
                />
                <span>
                  🔄 Auto Renewal
                  <span className="block text-xs font-normal text-slate-400">
                    Renews automatically — fewer alerts
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Amount (if applicable)
            </label>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 5000"
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* Attached files: view/remove existing ones, and add more (images
              or other files) without starting over. */}
          <div className="rounded border border-slate-200 p-3">
            <p className="mb-2 text-xs font-semibold uppercase text-slate-400">
              Attached files
            </p>
            {attachedFiles.length === 0 && (
              <p className="mb-2 text-xs text-slate-400">No files attached.</p>
            )}
            <div className="mb-2 space-y-1">
              {attachedFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <a
                    href={`${FILE_URL_BASE}/documents/file/${f.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-brand-600 hover:underline"
                  >
                    {f.name}
                  </a>
                  <button
                    type="button"
                    onClick={() => removeAttachedFile(f.id)}
                    title="Remove this file"
                    className="shrink-0 text-red-500 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <label className="inline-block cursor-pointer rounded border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
              {extracting ? "Uploading…" : "+ Add image(s) / file(s)"}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.doc"
                multiple
                disabled={extracting}
                onChange={handleAddMoreFiles}
                className="hidden"
              />
            </label>
          </div>

          {/* Subtype-specific extracted fields — both the field NAME and value
              are editable, and rows can be added/removed freely. */}
          <div className="rounded border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Other detected fields
              </p>
              <button
                type="button"
                onClick={addExtraField}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                + Add field
              </button>
            </div>

            {extraFields.length === 0 && (
              <p className="text-xs text-slate-400">
                No extra fields yet. Click "+ Add field" to add one manually.
              </p>
            )}

            <div className="space-y-2">
              {extraFields.map((field) => (
                <div key={field.id} className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-500">
                      Field name
                    </label>
                    <input
                      value={field.label}
                      onChange={(e) =>
                        updateExtraFieldLabel(field.id, e.target.value)
                      }
                      placeholder="e.g. Passport Number"
                      className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-500">
                      Value
                    </label>
                    <input
                      value={field.value ?? ""}
                      onChange={(e) =>
                        updateExtraFieldValue(field.id, e.target.value)
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExtraField(field.id)}
                    title="Remove field"
                    className="mb-0.5 rounded px-2 py-1.5 text-sm text-red-500 hover:bg-red-50"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={step === "saving" || extracting}
              className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {step === "saving"
                ? "Saving…"
                : isEditMode
                  ? "Save changes"
                  : "Confirm & Save"}
            </button>
            {isEditMode ? (
              onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded px-4 py-2 text-sm text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setStep("upload")}
                className="rounded px-4 py-2 text-sm text-slate-500 hover:bg-slate-100"
              >
                Back
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function normalizeDateGuess(raw) {
  if (!raw) return "";
  // Already ISO (yyyy-mm-dd) — what the <input type="date"> picker expects.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  // Common extracted formats: dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy.
  const dmy = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // Fall back to whatever Date can parse (e.g. "14 Jan 2032").
  const parsed = new Date(raw);
  if (!isNaN(parsed)) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  // Couldn't confidently parse it — leave blank rather than feed the date
  // picker something it will silently reject; the user can pick manually.
  return "";
}

function firstAmount(amounts) {
  if (!amounts || !amounts.length) return "";
  const digits = amounts[0].replace(/[^\d.]/g, "");
  return digits || "";
}
