import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api/client";
import DocumentUploadForm from "../components/DocumentUploadForm.jsx";
import RenewalBadge from "../components/RenewalBadge.jsx";
import NotesPanel from "../components/NotesPanel.jsx";
import DownloadExcelButton from "../components/DownloadExcelButton.jsx";
import { renewalStatus } from "../utils/renewals";

const FILE_URL_BASE =
  import.meta.env.VITE_API_URL || "http://localhost:4000/api";

// Returns every attached file id for a document, whether it's an old
// single-file record or a newer multi-file one.
function fileIdsOf(doc) {
  if (doc.file_ids && doc.file_ids.length > 0) return doc.file_ids;
  if (doc.file_id) return [doc.file_id];
  return [];
}

// Raw extraction leftovers that shouldn't ever be shown to the user.
const HIDDEN_FIELD_KEYS = [
  "dates_found",
  "amounts_found",
  "emails_found",
  "phones_found",
];

export default function ModulePage() {
  const { moduleType } = useParams();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [viewingDoc, setViewingDoc] = useState(null);
  const [editingDoc, setEditingDoc] = useState(null);
  const [categoryLabel, setCategoryLabel] = useState(null);

  useEffect(() => {
    api
      .get("/categories")
      .then((res) => {
        const match = res.data.categories.find((c) => c.slug === moduleType);
        setCategoryLabel(match ? match.label : null);
      })
      .catch(() => {});
  }, [moduleType]);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/documents", {
        params: { module_type: moduleType, search: search || undefined },
      });
      setDocuments(res.data.documents);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    setShowForm(false);
    setEditingDoc(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleType]);

  useEffect(() => {
    const t = setTimeout(load, 300); // debounce search
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function handleDelete(id) {
    if (!confirm("Delete this record? This cannot be undone.")) return;
    await api.delete(`/documents/${id}`);
    load();
  }

  function startEdit(doc) {
    setViewingDoc(null);
    setShowForm(false);
    setEditingDoc(doc);
  }

  // Called by the Notes panel after any note mutation — updates both the
  // list (for card previews) and, if the modal is open, the viewed doc.
  function handleDocUpdated(updatedDoc) {
    setDocuments((prev) =>
      prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)),
    );
    setViewingDoc((prev) =>
      prev && prev.id === updatedDoc.id ? updatedDoc : prev,
    );
  }

  // Builds the rows for "Download Excel" — one row per saved document in
  // this module, with human-readable column names/order.
  function buildExportRows() {
    return documents.map((doc) => {
      const status = renewalStatus(doc.expiry_date);
      return {
        Title: doc.title,
        Type: doc.doc_subtype ? doc.doc_subtype.replace(/_/g, " ") : "",
        "Issue Date": doc.issue_date || "",
        "Renewal / Expiry Date": doc.expiry_date || "",
        "Renewal Type":
          doc.renewal_type === "auto" ? "Auto Renewal" : "Manual Renewal",
        "Days Remaining": status ? status.days : "",
        Amount: doc.amount ?? "",
        Status: doc.status || "",
        Notes: doc.notes?.length || 0,
        "Created At": doc.created_at
          ? new Date(doc.created_at).toLocaleString()
          : "",
      };
    });
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-800">
          {categoryLabel || moduleType.replace(/_/g, " ")}
        </h1>
        <div className="flex items-center gap-2">
          <DownloadExcelButton
            getRows={buildExportRows}
            filename={`${moduleType}-documents`}
            sheetName={categoryLabel || moduleType}
            disabled={documents.length === 0}
          />
          <button
            onClick={() => {
              setEditingDoc(null);
              setShowForm((s) => !s);
            }}
            className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            {showForm ? "Close" : "+ Add Document"}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="mb-6">
          <DocumentUploadForm
            moduleType={moduleType}
            onSaved={() => {
              setShowForm(false);
              load();
            }}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}

      {editingDoc && (
        <div className="mb-6">
          <p className="mb-2 text-sm font-medium text-slate-500">
            Editing: {editingDoc.title}
          </p>
          <DocumentUploadForm
            moduleType={moduleType}
            existingDoc={editingDoc}
            onSaved={() => {
              setEditingDoc(null);
              load();
            }}
            onCancel={() => setEditingDoc(null)}
          />
        </div>
      )}

      <input
        placeholder="Search by title or type…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-4 w-full max-w-sm rounded border border-slate-300 px-3 py-2 text-sm"
      />

      {error && (
        <div className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : documents.length === 0 ? (
        <p className="text-slate-400">
          No records yet. Click "Add Document" to upload one.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {documents.map((doc) => {
            const fileCount = fileIdsOf(doc).length;
            const noteCount = doc.notes?.length || 0;
            return (
              <div
                key={doc.id}
                className="animate-fade-in-up rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h3 className="font-medium text-slate-800">{doc.title}</h3>
                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={() => startEdit(doc)}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {doc.doc_subtype && (
                  <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">
                    {doc.doc_subtype.replace(/_/g, " ")}
                  </p>
                )}
                {doc.expiry_date && (
                  <div className="mb-2">
                    <RenewalBadge date={doc.expiry_date} renewalType={doc.renewal_type} />
                  </div>
                )}
                {doc.amount ? (
                  <p className="mb-1 text-sm text-slate-600">
                    Amount: {doc.amount}
                  </p>
                ) : null}

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <button
                    type="button"
                    onClick={() => setViewingDoc(doc)}
                    className="text-sm font-medium text-brand-600 hover:underline"
                  >
                    View details
                  </button>
                  {fileCount > 0 && (
                    <span className="text-sm text-slate-400">
                      {fileCount} file{fileCount > 1 ? "s" : ""} attached
                    </span>
                  )}
                  {noteCount > 0 && (
                    <span className="text-sm text-slate-400">
                      📝 {noteCount} note{noteCount > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewingDoc && (
        <DocumentDetailsModal
          doc={viewingDoc}
          onClose={() => setViewingDoc(null)}
          onEdit={() => startEdit(viewingDoc)}
          onDocUpdated={handleDocUpdated}
        />
      )}
    </div>
  );
}

function DocumentDetailsModal({ doc, onClose, onEdit, onDocUpdated }) {
  const extraFieldEntries = doc.fields
    ? Object.entries(doc.fields).filter(
        ([k, v]) => v && !HIDDEN_FIELD_KEYS.includes(k),
      )
    : [];
  const fileIds = fileIdsOf(doc);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="animate-pop-in max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-lg font-semibold text-slate-800">{doc.title}</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {doc.expiry_date && (
          <div className="mb-4">
            <RenewalBadge date={doc.expiry_date} renewalType={doc.renewal_type} />
          </div>
        )}

        <dl className="space-y-2 text-sm">
          {doc.doc_subtype && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Type</dt>
              <dd className="text-right text-slate-700">
                {doc.doc_subtype.replace(/_/g, " ")}
              </dd>
            </div>
          )}
          {doc.issue_date && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Issue date</dt>
              <dd className="text-right text-slate-700">{doc.issue_date}</dd>
            </div>
          )}
          {doc.expiry_date && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Renewal / Expiry date</dt>
              <dd className="text-right text-slate-700">{doc.expiry_date}</dd>
            </div>
          )}
          {doc.expiry_date && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Renewal type</dt>
              <dd className="text-right text-slate-700">
                {doc.renewal_type === "auto"
                  ? "🔄 Auto Renewal"
                  : "✋ Manual Renewal"}
              </dd>
            </div>
          )}
          {doc.amount ? (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Amount</dt>
              <dd className="text-right text-slate-700">{doc.amount}</dd>
            </div>
          ) : null}

          {extraFieldEntries.length > 0 && (
            <>
              <div className="my-3 border-t border-slate-100" />
              {extraFieldEntries.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="capitalize text-slate-400">
                    {k.replace(/_/g, " ")}
                  </dt>
                  <dd className="text-right text-slate-700">{v}</dd>
                </div>
              ))}
            </>
          )}

          {extraFieldEntries.length === 0 &&
            !doc.issue_date &&
            !doc.expiry_date &&
            !doc.amount && (
              <p className="text-slate-400">
                No additional details were saved for this record.
              </p>
            )}
        </dl>

        {fileIds.length > 0 && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">
              Attached file{fileIds.length > 1 ? "s" : ""}
            </p>
            <div className="space-y-1">
              {fileIds.map((id, i) => (
                <a
                  key={id}
                  href={`${FILE_URL_BASE}/documents/file/${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-sm font-medium text-brand-600 hover:underline"
                >
                  View file {fileIds.length > 1 ? i + 1 : ""}
                </a>
              ))}
            </div>
          </div>
        )}
        {fileIds.length === 0 && (
          <p className="mt-4 text-xs text-slate-400">
            No file attached — entered manually.
          </p>
        )}

        <div className="my-4 border-t border-slate-100" />

        <NotesPanel
          documentId={doc.id}
          notes={doc.notes || []}
          onChange={onDocUpdated}
        />

        <div className="mt-5 flex items-center justify-between">
          <button
            onClick={onEdit}
            className="rounded bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-100"
          >
            Edit
          </button>
          <button
            onClick={onClose}
            className="rounded bg-slate-100 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
