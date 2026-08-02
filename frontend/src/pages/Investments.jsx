import { useEffect, useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import api from "../api/client";
import InvestmentForm from "../components/InvestmentForm.jsx";
import RenewalBadge from "../components/RenewalBadge.jsx";
import DownloadExcelButton from "../components/DownloadExcelButton.jsx";

const TYPE_LABEL = { mutual_fund: "Mutual Fund", gold: "Gold" };
const TYPE_ICON = { mutual_fund: "📈", gold: "🪙" };
const PIE_COLORS = { mutual_fund: "#2a78d6", gold: "#eab308" };

function formatCurrency(n) {
  if (n == null) return "—";
  return `₹${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export default function Investments() {
  const [investments, setInvestments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingInv, setEditingInv] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/investments");
      setInvestments(res.data.investments);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load investments.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id) {
    if (!confirm("Delete this holding? This cannot be undone.")) return;
    await api.delete(`/investments/${id}`);
    load();
  }

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshMsg("");
    try {
      await api.post("/investments/refresh-prices");
      await load();
      setRefreshMsg("Prices refreshed just now.");
    } catch {
      setRefreshMsg("Refresh attempted — showing the latest available prices.");
    } finally {
      setRefreshing(false);
      setTimeout(() => setRefreshMsg(""), 4000);
    }
  }

  const totals = useMemo(() => {
    const invested = investments.reduce((s, i) => s + (i.invested_amount || 0), 0);
    const current = investments.reduce((s, i) => s + (i.current_value || 0), 0);
    const byType = {};
    for (const i of investments) {
      byType[i.type] = (byType[i.type] || 0) + (i.current_value || 0);
    }
    return { invested, current, gain: current - invested, byType };
  }, [investments]);

  const pieData = Object.entries(totals.byType)
    .filter(([, v]) => v > 0)
    .map(([type, value]) => ({ name: TYPE_LABEL[type] || type, type, value }));

  function buildExportRows() {
    return investments.map((inv) => ({
      Type: TYPE_LABEL[inv.type] || inv.type,
      Name: inv.name,
      Quantity: inv.quantity,
      "Avg Buy Price": inv.avg_buy_price ?? "",
      "Invested Amount": inv.invested_amount ?? "",
      "Current Price": inv.current_price_per_unit ?? "",
      "Current Value": inv.current_value ?? "",
      "Gain / Loss": inv.gain_amount ?? "",
      "Gain %": inv.gain_percent != null ? inv.gain_percent.toFixed(2) : "",
      "Purchase Date": inv.purchase_date || "",
      "Reminder Date": inv.reminder_date || "",
    }));
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-800">Investments</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "🔄 Refresh Prices"}
          </button>
          <DownloadExcelButton
            getRows={buildExportRows}
            filename="investments"
            sheetName="Investments"
            disabled={investments.length === 0}
          />
          <button
            onClick={() => {
              setEditingInv(null);
              setShowForm((s) => !s);
            }}
            className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            {showForm ? "Close" : "+ Add Investment"}
          </button>
        </div>
      </div>

      {refreshMsg && (
        <div className="animate-fade-in-up mb-4 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {refreshMsg}
        </div>
      )}

      {showForm && (
        <div className="mb-6">
          <InvestmentForm
            onSaved={() => {
              setShowForm(false);
              load();
            }}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}

      {editingInv && (
        <div className="mb-6">
          <p className="mb-2 text-sm font-medium text-slate-500">Editing: {editingInv.name}</p>
          <InvestmentForm
            existingInvestment={editingInv}
            onSaved={() => {
              setEditingInv(null);
              load();
            }}
            onCancel={() => setEditingInv(null)}
          />
        </div>
      )}

      {error && (
        <div className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">Invested</p>
          <p className="mt-1 text-2xl font-semibold text-slate-800">
            {formatCurrency(totals.invested)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">Current Value</p>
          <p className="mt-1 text-2xl font-semibold text-slate-800">
            {formatCurrency(totals.current)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">Gain / Loss</p>
          <p
            className={`mt-1 text-2xl font-semibold ${
              totals.gain >= 0 ? "text-emerald-600" : "text-red-600"
            }`}
          >
            {totals.gain >= 0 ? "+" : ""}
            {formatCurrency(totals.gain)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">Holdings</p>
          <p className="mt-1 text-2xl font-semibold text-slate-800">{investments.length}</p>
        </div>
      </div>

      {pieData.length > 0 && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-medium text-slate-800">Breakdown by type</h2>
          <div className="flex flex-wrap items-center gap-6">
            <div style={{ width: 160, height: 160 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {pieData.map((d) => (
                      <Cell key={d.type} fill={PIE_COLORS[d.type] || "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              {pieData.map((d) => (
                <span key={d.type} className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: PIE_COLORS[d.type] || "#94a3b8" }}
                  />
                  {TYPE_ICON[d.type]} {d.name} — {formatCurrency(d.value)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : investments.length === 0 ? (
        <p className="text-slate-400">
          No investments tracked yet. Click "Add Investment" to add a Mutual Fund or Gold
          holding.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {investments.map((inv) => (
            <div
              key={inv.id}
              className="animate-fade-in-up rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
            >
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3 className="font-medium text-slate-800">
                  {TYPE_ICON[inv.type]} {inv.name}
                </h3>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => {
                      setShowForm(false);
                      setEditingInv(inv);
                    }}
                    className="text-xs text-brand-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(inv.id)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <p className="mb-2 text-xs text-slate-400">
                {inv.quantity} {inv.type === "gold" ? "g" : "units"}
                {inv.current_price_per_unit != null &&
                  ` · @ ₹${inv.current_price_per_unit.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
              </p>

              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-lg font-semibold text-slate-800">
                  {formatCurrency(inv.current_value)}
                </span>
                {inv.gain_amount != null && (
                  <span
                    className={`text-sm font-medium ${
                      inv.gain_amount >= 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {inv.gain_amount >= 0 ? "+" : ""}
                    {formatCurrency(inv.gain_amount)}
                    {inv.gain_percent != null && ` (${inv.gain_percent.toFixed(1)}%)`}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {inv.price_live ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    ● Live price
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                    Manual value
                  </span>
                )}
                {inv.reminder_date && (
                  <RenewalBadge date={inv.reminder_date} renewalType={inv.reminder_type} />
                )}
              </div>

              {inv.notes && (
                <p className="mt-2 whitespace-pre-wrap text-xs text-slate-500">{inv.notes}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
