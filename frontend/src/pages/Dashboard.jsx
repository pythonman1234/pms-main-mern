import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import RenewalBadge from "../components/RenewalBadge.jsx";
import ReorderableList from "../components/dnd/ReorderableList.jsx";
import SortableItem from "../components/dnd/SortableItem.jsx";
import DownloadExcelButton from "../components/DownloadExcelButton.jsx";
import { renewalStatus, RENEWAL_COLOR_CLASSES, reminderSourceLabel } from "../utils/renewals";

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, []);

  function load() {
    Promise.all([api.get("/dashboard/summary"), api.get("/categories")])
      .then(([summaryRes, catRes]) => {
        setSummary(summaryRes.data);
        setCategories(catRes.data.categories);
      })
      .catch((err) =>
        setError(err.response?.data?.error || "Failed to load dashboard."),
      );
  }

  async function handleReorder(reordered) {
    setCategories(reordered);
    try {
      await api.put("/categories/reorder", {
        order: reordered.map((c) => c.id),
      });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to reorder modules.");
      load();
    }
  }

  if (error)
    return (
      <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
        {error}
      </div>
    );
  if (!summary) return <p className="text-slate-400">Loading…</p>;

  const docCounts = Object.fromEntries(
    summary.docCountsByModule.map((row) => [row.module_type, row.c]),
  );

  // Renewals list sorted with the most urgent first, capped for display.
  const renewals = (summary.renewals || []).slice(0, 8);

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-slate-800">Dashboard</h1>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Pending To-Dos" value={summary.pendingTodos} />
        <StatCard label="Devices Tracked" value={summary.deviceCount} />
        <StatCard
          label="Total Net Worth"
          value={summary.netWorth != null ? `₹${summary.netWorth.toLocaleString()}` : "—"}
        />
        <StatCard
          label="Investments"
          value={
            summary.investments?.currentValue != null
              ? `₹${summary.investments.currentValue.toLocaleString()}`
              : "—"
          }
          onClick={() => navigate("/investments")}
        />
        <StatCard
          label="Renewals Due Soon"
          value={(summary.renewalReminders || []).length}
          accent
        />
      </div>

      {/* Upcoming Renewals widget — Feature: Document Renewal Reminder System */}
      <div className="mb-8 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium text-slate-800">
            Upcoming Renewals
          </h2>
          <div className="flex items-center gap-2">
            {(summary.renewalReminders || []).length > 0 && (
              <span className="animate-pulse-soft rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                {summary.renewalReminders.length} need attention
              </span>
            )}
            <DownloadExcelButton
              getRows={() =>
                renewals.map((r) => {
                  const status = renewalStatus(r.expiry_date);
                  const label = reminderSourceLabel(r, categories);
                  return {
                    Title: r.title,
                    Module: label,
                    "Renewal Date": r.expiry_date,
                    "Days Remaining": status ? status.days : "",
                    "Renewal Type":
                      r.renewal_type === "auto"
                        ? "Auto Renewal"
                        : "Manual Renewal",
                  };
                })
              }
              filename="upcoming-renewals"
              sheetName="Renewals"
              label="Download Excel"
              disabled={renewals.length === 0}
            />
          </div>
        </div>
        {renewals.length === 0 ? (
          <p className="text-sm text-slate-400">
            No renewal dates on file yet. Add a renewal date to any document
            to see it tracked here.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {renewals.map((r) => {
              const status = renewalStatus(r.expiry_date);
              const colors = status ? RENEWAL_COLOR_CLASSES[status.color] : null;
              const label = reminderSourceLabel(r, categories);
              return (
                <li
                  key={r.id}
                  className={`animate-fade-in-up flex cursor-pointer items-center justify-between gap-3 border-l-4 py-3 pl-3 pr-1 transition hover:bg-slate-50 ${
                    colors ? colors.border : "border-l-transparent"
                  }`}
                  onClick={() =>
                    navigate(
                      r.module_type === "investment"
                        ? "/investments"
                        : `/documents/${r.module_type}`,
                    )
                  }
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {r.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {label} · Renews {r.expiry_date}
                    </p>
                  </div>
                  <RenewalBadge date={r.expiry_date} renewalType={r.renewal_type} />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Documents by Module — drag-and-drop reorderable, Feature: Dashboard reordering */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium text-slate-800">
            Documents by Module
          </h2>
          <span className="text-xs text-slate-400">Drag cards to reorder</span>
        </div>
        {categories.length === 0 ? (
          <p className="text-sm text-slate-400">No modules yet.</p>
        ) : (
          <ReorderableList
            items={categories}
            getId={(c) => c.id}
            onReorder={handleReorder}
            strategy="grid"
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {categories.map((cat) => (
                <SortableItem key={cat.id} id={cat.id}>
                  {({ attributes, listeners, isDragging }) => (
                    <div
                      {...attributes}
                      {...listeners}
                      onClick={() => navigate(`/documents/${cat.slug}`)}
                      className={`flex cursor-grab select-none flex-col items-start gap-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50 active:cursor-grabbing ${
                        isDragging ? "shadow-lg ring-2 ring-brand-400" : ""
                      }`}
                    >
                      <span className="text-xl">{cat.icon}</span>
                      <span className="truncate text-sm font-medium text-slate-700">
                        {cat.label}
                      </span>
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
                        {docCounts[cat.slug] || 0}
                      </span>
                    </div>
                  )}
                </SortableItem>
              ))}
            </div>
          </ReorderableList>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, accent, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      type={onClick ? "button" : undefined}
      className={`rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm ${
        onClick ? "cursor-pointer transition hover:shadow-md hover:border-brand-300" : ""
      }`}
    >
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold ${accent ? "text-red-600" : "text-slate-800"}`}
      >
        {value ?? 0}
      </p>
    </Tag>
  );
}
