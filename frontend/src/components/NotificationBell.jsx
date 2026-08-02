import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { renewalStatus, RENEWAL_COLOR_CLASSES, reminderSourceLabel } from "../utils/renewals";

// Polling interval for refreshing reminder data in the background so the
// badge count stays reasonably fresh during a long session.
const POLL_MS = 5 * 60 * 1000;

export default function NotificationBell({ categories }) {
  const [reminders, setReminders] = useState([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const containerRef = useRef(null);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function load() {
    try {
      const res = await api.get("/dashboard/summary");
      setReminders(res.data.renewalReminders || []);
    } catch {
      // Silently ignore — the bell just stays at its last-known state.
    }
  }

  function goToDoc(reminder) {
    setOpen(false);
    navigate(
      reminder.module_type === "investment"
        ? "/investments"
        : `/documents/${reminder.module_type}`,
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Renewal reminders"
        className="relative rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        <span className="text-lg">🔔</span>
        {reminders.length > 0 && (
          <span className="animate-pop-in absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white">
            {reminders.length}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-pop-in absolute right-0 z-50 mt-2 w-80 origin-top-right rounded-lg border border-slate-200 bg-white p-2 text-slate-800 shadow-lg">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-sm font-semibold text-slate-700">
              Renewal Reminders
            </p>
            {reminders.length > 0 && (
              <span className="text-xs text-slate-400">
                {reminders.length} due soon
              </span>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto">
            {reminders.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-400">
                Nothing needs renewing in the next 10 days. 🎉
              </p>
            ) : (
              reminders.map((r) => {
                const status = renewalStatus(r.expiry_date);
                const colors = status ? RENEWAL_COLOR_CLASSES[status.color] : null;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => goToDoc(r)}
                    className={`mb-1 flex w-full items-start gap-2 rounded border-l-4 bg-slate-50 px-2.5 py-2 text-left text-sm hover:bg-slate-100 ${
                      colors ? colors.border : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800">
                        {r.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {reminderSourceLabel(r, categories)} ·{" "}
                        {status?.days < 0
                          ? `expired ${Math.abs(status.days)}d ago`
                          : status?.days === 0
                            ? "expires today"
                            : `will expire in ${status.days} day${status.days === 1 ? "" : "s"}`}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
