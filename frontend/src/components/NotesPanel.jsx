import { useMemo, useState } from "react";
import api from "../api/client";

function formatTimestamp(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Full Notes CRUD UI for a single document/module record. Renders as
 * animated, expandable cards (fade in + slide up on mount, hover
 * elevation), with search, add, edit, and delete.
 *
 * `documentId` + `notes` (already loaded on the parent doc) + `onChange`
 * (called with the updated document after any mutation) keep this a
 * "dumb-ish" controlled component — the parent owns the source of truth.
 */
export default function NotesPanel({ documentId, notes, onChange }) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const filteredNotes = useMemo(() => {
    const list = notes || [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        (n.description || "").toLowerCase().includes(q),
    );
  }, [notes, search]);

  function toggleExpanded(id) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.post(`/documents/${documentId}/notes`, {
        title: newTitle.trim(),
        description: newDescription,
      });
      onChange?.(res.data.document);
      setNewTitle("");
      setNewDescription("");
      setAdding(false);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add note.");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(note) {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditDescription(note.description || "");
  }

  async function saveEdit(noteId) {
    if (!editTitle.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.put(`/documents/${documentId}/notes/${noteId}`, {
        title: editTitle.trim(),
        description: editDescription,
      });
      onChange?.(res.data.document);
      setEditingId(null);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(noteId) {
    if (!confirm("Delete this note?")) return;
    setError("");
    try {
      const res = await api.delete(`/documents/${documentId}/notes/${noteId}`);
      onChange?.(res.data.document);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete note.");
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase text-slate-400">
          Notes {notes?.length ? `(${notes.length})` : ""}
        </p>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="rounded bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600 hover:bg-brand-100"
        >
          {adding ? "Cancel" : "+ Add Note"}
        </button>
      </div>

      {notes && notes.length > 1 && (
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes…"
          className="mb-3 w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
        />
      )}

      {error && (
        <div className="mb-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {adding && (
        <form
          onSubmit={handleAddNote}
          className="animate-pop-in mb-3 space-y-2 rounded border border-dashed border-brand-300 bg-brand-50/40 p-3"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Note title"
            autoFocus
            required
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <textarea
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Description (optional)"
            rows={3}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving || !newTitle.trim()}
              className="rounded bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save note"}
            </button>
          </div>
        </form>
      )}

      {(!notes || notes.length === 0) && !adding && (
        <p className="text-xs text-slate-400">
          No notes yet. Click "+ Add Note" to jot something down.
        </p>
      )}

      {notes && notes.length > 0 && filteredNotes.length === 0 && (
        <p className="text-xs text-slate-400">No notes match your search.</p>
      )}

      <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
        {filteredNotes.map((note) => {
          const isEditing = editingId === note.id;
          const isExpanded = expandedIds.has(note.id);
          return (
            <div
              key={note.id}
              className="note-card rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
            >
              {isEditing ? (
                <div className="space-y-2">
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-medium"
                  />
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={3}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => saveEdit(note.id)}
                      disabled={saving || !editTitle.trim()}
                      className="rounded bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded px-3 py-1 text-xs text-slate-500 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(note.id)}
                      className="flex flex-1 items-start gap-1.5 text-left"
                    >
                      <span
                        className={`mt-0.5 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isExpanded ? "rotate-90" : ""
                        }`}
                      >
                        ▸
                      </span>
                      <span className="text-sm font-medium text-slate-800">
                        {note.title}
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        className="text-xs text-brand-600 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(note.id)}
                        className="text-xs text-red-500 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className={`note-card-body ${isExpanded ? "is-open" : ""}`}>
                    <div>
                      {note.description && (
                        <p className="mt-2 whitespace-pre-wrap pl-4 text-sm text-slate-600">
                          {note.description}
                        </p>
                      )}
                      <p className="mt-2 pl-4 text-[11px] text-slate-400">
                        Created {formatTimestamp(note.created_at)}
                        {note.updated_at &&
                          note.updated_at !== note.created_at &&
                          ` · Updated ${formatTimestamp(note.updated_at)}`}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
