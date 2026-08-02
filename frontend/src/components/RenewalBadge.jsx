import { useEffect, useState } from "react";
import { renewalStatus, RENEWAL_COLOR_CLASSES } from "../utils/renewals";

// Re-derives the countdown once an hour so long-open tabs never show a
// stale "Expires Today" after midnight has passed. Day-granularity dates
// don't need anything faster than that.
const REFRESH_MS = 60 * 60 * 1000;

export default function RenewalBadge({ date, renewalType, className = "" }) {
  const [, forceTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  const status = renewalStatus(date);
  if (!status) return null;
  const colors = RENEWAL_COLOR_CLASSES[status.color];

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`animate-fade-in-up inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-300 ${colors.badge}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${colors.dot} ${status.color === "red" ? "animate-pulse-soft" : ""}`} />
        {status.label}
      </span>
      {renewalType === "auto" && (
        <span
          title="Renews automatically"
          className="animate-fade-in-up inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200"
        >
          🔄 Auto
        </span>
      )}
    </span>
  );
}
