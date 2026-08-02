import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../api/client";
import ReorderableList from "./dnd/ReorderableList.jsx";
import SortableItem from "./dnd/SortableItem.jsx";
import NotificationBell from "./NotificationBell.jsx";

// A small palette to pick from instead of hunting for an emoji keyboard —
// the icon field just stores whatever string is chosen, so any emoji works.
const ICON_CHOICES = [
  "📁",
  "🪪",
  "🏦",
  "💳",
  "🛡️",
  "🏘️",
  "📄",
  "💻",
  "⚖️",
  "🚗",
  "🏥",
  "🎓",
  "📱",
  "🔑",
  "💼",
  "🐾",
  "✈️",
  "🎁",
  "📚",
  "⭐",
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [error, setError] = useState("");

  // Inline "add new category" row state.
  const [newLabel, setNewLabel] = useState("");
  const [newIcon, setNewIcon] = useState("📁");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  async function loadCategories() {
    setLoadingCategories(true);
    try {
      const res = await api.get("/categories");
      setCategories(res.data.categories);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load categories.");
    } finally {
      setLoadingCategories(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  async function handleRename(cat, label) {
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, label } : c)),
    );
  }

  async function saveRename(cat) {
    const trimmed = cat.label.trim();
    if (!trimmed) return; // ignore empty; leave as-is until they type something
    try {
      await api.put(`/categories/${cat.id}`, { label: trimmed });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to rename category.");
      loadCategories();
    }
  }

  async function handleIconChange(cat, icon) {
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, icon } : c)),
    );
    try {
      await api.put(`/categories/${cat.id}`, { icon });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update icon.");
      loadCategories();
    }
  }

  async function handleDelete(cat) {
    if (!confirm(`Remove "${cat.label}" from the sidebar?`)) return;
    try {
      await api.delete(`/categories/${cat.id}`);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete category.");
    }
  }

  async function handleReorder(reordered) {
    setCategories(reordered);
    try {
      await api.put("/categories/reorder", {
        order: reordered.map((c) => c.id),
      });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to reorder categories.");
      loadCategories();
    }
  }

  async function handleAddCategory(e) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setAdding(true);
    try {
      const res = await api.post("/categories", {
        label: newLabel.trim(),
        icon: newIcon,
      });
      setCategories((prev) => [...prev, res.data.category]);
      setNewLabel("");
      setNewIcon("📁");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add category.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-200 flex flex-col">
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800">
          <span className="text-xl font-semibold text-white">PMS</span>
          <div className="flex items-center gap-1.5">
            <NotificationBell categories={categories} />
            <button
              onClick={() => setEditMode((v) => !v)}
              title={editMode ? "Done editing" : "Customize sidebar"}
              className={`rounded px-2 py-1 text-xs font-medium ${
                editMode
                  ? "bg-brand-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {editMode ? "Done" : "Edit"}
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          {/* Dashboard is a fixed, non-editable entry point. */}
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                isActive ? "bg-brand-600 text-white" : "hover:bg-slate-800"
              }`
            }
          >
            <span>🏠</span>
            <span>Dashboard</span>
          </NavLink>

          {error && (
            <div className="mx-3 my-2 rounded bg-red-900/40 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {loadingCategories ? (
            <p className="px-5 py-2 text-xs text-slate-500">Loading…</p>
          ) : editMode ? (
            <div className="space-y-1 px-3 py-1">
              <ReorderableList
                items={categories}
                getId={(c) => c.id}
                onReorder={handleReorder}
                strategy="vertical"
              >
                {categories.map((cat) => (
                  <SortableItem key={cat.id} id={cat.id}>
                    {({ attributes, listeners, isDragging }) => (
                      <div
                        className={`rounded bg-slate-800/60 p-2 ${
                          isDragging ? "shadow-lg ring-1 ring-brand-500" : ""
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            {...attributes}
                            {...listeners}
                            title="Drag to reorder"
                            className="shrink-0 cursor-grab touch-none rounded px-1 py-1 text-slate-500 hover:text-white active:cursor-grabbing"
                          >
                            ⠿
                          </button>
                          <select
                            value={cat.icon}
                            onChange={(e) => handleIconChange(cat, e.target.value)}
                            className="rounded border-none bg-slate-700 px-1 py-1 text-sm"
                          >
                            {(ICON_CHOICES.includes(cat.icon)
                              ? ICON_CHOICES
                              : [cat.icon, ...ICON_CHOICES]
                            ).map((ic) => (
                              <option key={ic} value={ic}>
                                {ic}
                              </option>
                            ))}
                          </select>
                          <input
                            value={cat.label}
                            onChange={(e) => handleRename(cat, e.target.value)}
                            onBlur={() => saveRename(cat)}
                            className="min-w-0 flex-1 rounded border-none bg-slate-700 px-2 py-1 text-sm text-white"
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleDelete(cat)}
                            className="text-red-400 hover:text-red-300"
                            title="Delete"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </SortableItem>
                ))}
              </ReorderableList>

              <form
                onSubmit={handleAddCategory}
                className="mt-2 rounded border border-dashed border-slate-700 p-2"
              >
                <div className="flex items-center gap-1.5">
                  <select
                    value={newIcon}
                    onChange={(e) => setNewIcon(e.target.value)}
                    className="rounded border-none bg-slate-700 px-1 py-1 text-sm"
                  >
                    {ICON_CHOICES.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="New category name"
                    className="min-w-0 flex-1 rounded border-none bg-slate-700 px-2 py-1 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={adding || !newLabel.trim()}
                  className="mt-1.5 w-full rounded bg-brand-600 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {adding ? "Adding…" : "+ Add category"}
                </button>
              </form>
            </div>
          ) : (
            categories.map((cat) => (
              <NavLink
                key={cat.id}
                to={`/documents/${cat.slug}`}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                    isActive ? "bg-brand-600 text-white" : "hover:bg-slate-800"
                  }`
                }
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </NavLink>
            ))
          )}

          {/* Calendar & To-Do is a fixed, non-editable entry point. */}
          <NavLink
            to="/todos"
            className={({ isActive }) =>
              `flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                isActive ? "bg-brand-600 text-white" : "hover:bg-slate-800"
              }`
            }
          >
            <span>✅</span>
            <span>Calendar & To-Do</span>
          </NavLink>

          {/* Investments is a fixed, non-editable entry point (Mutual Funds + Gold). */}
          <NavLink
            to="/investments"
            className={({ isActive }) =>
              `flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                isActive ? "bg-brand-600 text-white" : "hover:bg-slate-800"
              }`
            }
          >
            <span>📈</span>
            <span>Investments</span>
          </NavLink>
        </nav>

        <div className="border-t border-slate-800 p-4 text-sm">
          <div className="mb-2 truncate">{user?.name}</div>
          <button
            onClick={handleLogout}
            className="w-full rounded bg-slate-800 px-3 py-1.5 text-left hover:bg-slate-700"
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="flex-1 bg-slate-50 overflow-y-auto">
        <div className="mx-auto max-w-6xl p-6">{children}</div>
      </main>
    </div>
  );
}
