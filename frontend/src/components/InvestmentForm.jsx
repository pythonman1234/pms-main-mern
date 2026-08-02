import { useEffect, useRef, useState } from "react";
import api from "../api/client";

// Debounced mutual-fund scheme search — waits for the user to pause typing
// before hitting the backend, which itself is backed by the cached AMFI
// scheme list (so this is fast and free, no per-keystroke external calls).
function useSchemeSearch(query, enabled) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !query || query.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.get("/investments/mf-schemes", {
          params: { search: query.trim() },
        });
        setResults(res.data.schemes);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query, enabled]);

  return { results, loading };
}

export default function InvestmentForm({ existingInvestment, onSaved, onCancel }) {
  const isEditMode = Boolean(existingInvestment);

  const [type, setType] = useState(existingInvestment?.type || "mutual_fund");
  const [name, setName] = useState(existingInvestment?.name || "");
  const [schemeCode, setSchemeCode] = useState(existingInvestment?.scheme_code || "");
  const [schemeQuery, setSchemeQuery] = useState(existingInvestment?.name || "");
  const [showSchemeResults, setShowSchemeResults] = useState(false);
  const [quantity, setQuantity] = useState(
    existingInvestment?.quantity != null ? String(existingInvestment.quantity) : "",
  );
  const [avgBuyPrice, setAvgBuyPrice] = useState(
    existingInvestment?.avg_buy_price != null ? String(existingInvestment.avg_buy_price) : "",
  );
  const [investedAmount, setInvestedAmount] = useState(
    existingInvestment?.invested_amount != null
      ? String(existingInvestment.invested_amount)
      : "",
  );
  const [purchaseDate, setPurchaseDate] = useState(existingInvestment?.purchase_date || "");
  const [reminderDate, setReminderDate] = useState(existingInvestment?.reminder_date || "");
  const [reminderType, setReminderType] = useState(existingInvestment?.reminder_type || "manual");
  const [notes, setNotes] = useState(existingInvestment?.notes || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const boxRef = useRef(null);
  const { results: schemeResults, loading: schemeLoading } = useSchemeSearch(
    schemeQuery,
    type === "mutual_fund" && !isEditMode,
  );

  useEffect(() => {
    function handleClickOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setShowSchemeResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function pickScheme(scheme) {
    setSchemeCode(scheme.scheme_code);
    setName(scheme.name);
    setSchemeQuery(scheme.name);
    setShowSchemeResults(false);
    // Pre-fill the buy price with today's NAV as a starting point — the
    // user can still adjust it to their real historical buy price.
    if (!avgBuyPrice) setAvgBuyPrice(String(scheme.nav));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (type === "mutual_fund" && !schemeCode) {
      setError("Please search and select a mutual fund scheme.");
      return;
    }
    if (!quantity || Number(quantity) <= 0) {
      setError(type === "gold" ? "Please enter grams." : "Please enter units.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type,
        name: type === "gold" ? name.trim() || "Gold" : name,
        scheme_code: type === "mutual_fund" ? schemeCode : undefined,
        quantity: Number(quantity),
        avg_buy_price: avgBuyPrice ? Number(avgBuyPrice) : null,
        invested_amount: investedAmount ? Number(investedAmount) : null,
        purchase_date: purchaseDate || null,
        reminder_date: reminderDate || null,
        reminder_type: reminderType,
        notes,
      };

      if (isEditMode) {
        await api.put(`/investments/${existingInvestment.id}`, payload);
      } else {
        await api.post("/investments", payload);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save investment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="animate-fade-in-up space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
    >
      {error && (
        <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      {!isEditMode && (
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Investment Type
          </label>
          <div className="flex gap-3">
            <label
              className={`flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm transition ${
                type === "mutual_fund"
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="invType"
                checked={type === "mutual_fund"}
                onChange={() => {
                  setType("mutual_fund");
                  setName("");
                  setSchemeCode("");
                  setSchemeQuery("");
                }}
                className="accent-brand-600"
              />
              📈 Mutual Fund
            </label>
            <label
              className={`flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm transition ${
                type === "gold"
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="invType"
                checked={type === "gold"}
                onChange={() => {
                  setType("gold");
                  setSchemeCode("");
                }}
                className="accent-brand-600"
              />
              🪙 Gold
            </label>
          </div>
        </div>
      )}

      {type === "mutual_fund" ? (
        <div ref={boxRef} className="relative">
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Scheme name
          </label>
          <input
            value={schemeQuery}
            onChange={(e) => {
              setSchemeQuery(e.target.value);
              setSchemeCode("");
              setShowSchemeResults(true);
            }}
            onFocus={() => setShowSchemeResults(true)}
            placeholder="Start typing a fund name…"
            disabled={isEditMode}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500"
          />
          {isEditMode && (
            <p className="mt-1 text-xs text-slate-400">
              Scheme can't be changed after adding — delete and re-add if needed.
            </p>
          )}
          {showSchemeResults && !isEditMode && (schemeLoading || schemeResults.length > 0) && (
            <div className="animate-pop-in absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded border border-slate-200 bg-white shadow-lg">
              {schemeLoading && (
                <p className="px-3 py-2 text-xs text-slate-400">Searching…</p>
              )}
              {!schemeLoading &&
                schemeResults.map((s) => (
                  <button
                    type="button"
                    key={s.scheme_code}
                    onClick={() => pickScheme(s)}
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-brand-50"
                  >
                    <span className="block truncate font-medium text-slate-800">{s.name}</span>
                    <span className="text-xs text-slate-400">NAV ₹{s.nav}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      ) : (
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Label</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Gold — SBI locker"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            {type === "gold" ? "Grams" : "Units"}
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Avg. buy price {type === "gold" ? "(per gram)" : "(per unit)"}
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={avgBuyPrice}
            onChange={(e) => setAvgBuyPrice(e.target.value)}
            placeholder="Optional — enables gain/loss"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Invested amount
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={investedAmount}
            onChange={(e) => setInvestedAmount(e.target.value)}
            placeholder="Auto = qty × buy price"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Purchase date
          </label>
          <input
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Reminder date <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            type="date"
            value={reminderDate}
            onChange={(e) => setReminderDate(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="mt-1 text-xs text-slate-400">
            e.g. next SIP due date, or bond maturity.
          </p>
        </div>
        {reminderDate && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Reminder type
            </label>
            <div className="flex gap-2">
              <label
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border px-2 py-2 text-xs transition ${
                  reminderType === "manual"
                    ? "border-brand-500 bg-brand-50 text-brand-700"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                <input
                  type="radio"
                  name="reminderType"
                  checked={reminderType === "manual"}
                  onChange={() => setReminderType("manual")}
                  className="accent-brand-600"
                />
                ✋ Manual
              </label>
              <label
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border px-2 py-2 text-xs transition ${
                  reminderType === "auto"
                    ? "border-brand-500 bg-brand-50 text-brand-700"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                <input
                  type="radio"
                  name="reminderType"
                  checked={reminderType === "auto"}
                  onChange={() => setReminderType("auto")}
                  className="accent-brand-600"
                />
                🔄 Auto
              </label>
            </div>
          </div>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Notes <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? "Saving…" : isEditMode ? "Save changes" : "Add investment"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded bg-slate-100 px-4 py-2 text-sm text-slate-600 hover:bg-slate-200"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
