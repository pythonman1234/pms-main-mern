// Shared helpers for the Document Renewal Reminder System. Any card, modal,
// or widget that shows a renewal/expiry date should go through these so the
// countdown text, color-coding, and thresholds stay consistent everywhere.

// Notifications start showing once a renewal is within this many days
// (mirrors REMINDER_WINDOW_DAYS on the backend's dashboard route).
export const REMINDER_WINDOW_DAYS = 10;

// Parses a stored expiry/renewal date string and returns whole days
// remaining (negative = already expired), or null if there's no date or it
// can't be parsed.
export function daysRemaining(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (isNaN(target)) return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target - startOfToday) / (1000 * 60 * 60 * 24));
}

// Maps days-remaining to a status object: label, and a color key that maps
// to Tailwind classes via RENEWAL_COLOR_CLASSES below.
//   green  -> safe (30+ days)
//   yellow -> < 30 days
//   orange -> < 15 days
//   red    -> < 10 days
//   grey   -> expired
export function renewalStatus(dateStr) {
  const days = daysRemaining(dateStr);
  if (days === null) return null;

  if (days < 0) {
    return {
      days,
      color: "grey",
      label: days === -1 ? "Expired 1 Day Ago" : `Expired ${Math.abs(days)} Days Ago`,
    };
  }
  if (days === 0) {
    return { days, color: "red", label: "Expires Today" };
  }

  let color;
  if (days < 10) color = "red";
  else if (days < 15) color = "orange";
  else if (days < 30) color = "yellow";
  else color = "green";

  return {
    days,
    color,
    label: days === 1 ? "1 Day Remaining" : `${days} Days Remaining`,
  };
}

// Tailwind class sets keyed by the `color` returned above — badge (solid
// pill) and text-only variants, plus a matching accent for left borders.
export const RENEWAL_COLOR_CLASSES = {
  green: {
    badge: "bg-emerald-100 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    text: "text-emerald-600",
    dot: "bg-emerald-500",
    border: "border-l-emerald-500",
  },
  yellow: {
    badge: "bg-amber-100 text-amber-700 ring-1 ring-inset ring-amber-200",
    text: "text-amber-600",
    dot: "bg-amber-500",
    border: "border-l-amber-500",
  },
  orange: {
    badge: "bg-orange-100 text-orange-700 ring-1 ring-inset ring-orange-200",
    text: "text-orange-600",
    dot: "bg-orange-500",
    border: "border-l-orange-500",
  },
  red: {
    badge: "bg-red-100 text-red-700 ring-1 ring-inset ring-red-200",
    text: "text-red-600",
    dot: "bg-red-500",
    border: "border-l-red-500",
  },
  grey: {
    badge: "bg-slate-200 text-slate-500 ring-1 ring-inset ring-slate-300",
    text: "text-slate-400",
    dot: "bg-slate-400",
    border: "border-l-slate-400",
  },
};

export function isReminderDue(dateStr) {
  const days = daysRemaining(dateStr);
  return days !== null && days <= REMINDER_WINDOW_DAYS;
}

// Renewal-reminder items can come from documents (module_type is a
// category slug) or from investments (module_type is literally
// 'investment', with doc_subtype holding 'mutual_fund' | 'gold'). This
// gives a consistent, readable label for either.
const INVESTMENT_TYPE_LABELS = { mutual_fund: "Mutual Fund", gold: "Gold" };

export function reminderSourceLabel(reminder, categories) {
  if (reminder.module_type === "investment") {
    return INVESTMENT_TYPE_LABELS[reminder.doc_subtype] || "Investment";
  }
  const match = categories?.find((c) => c.slug === reminder.module_type);
  return match ? match.label : reminder.module_type.replace(/_/g, " ");
}
