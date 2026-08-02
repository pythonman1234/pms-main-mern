import { exportToExcel } from "../utils/exportExcel";

/**
 * A "Download Excel" button used across pages (module pages, to-dos,
 * dashboard) to export whatever the user currently has saved as a real
 * .xlsx file — generated entirely in the browser, no server round-trip.
 *
 * `getRows` is called lazily on click so callers can pass a function that
 * builds the export rows from current state, rather than recomputing them
 * on every render.
 */
export default function DownloadExcelButton({
  getRows,
  filename,
  sheetName,
  label = "Download Excel",
  disabled = false,
  className = "",
}) {
  function handleClick() {
    const rows = getRows();
    if (!rows || rows.length === 0) return;
    exportToExcel(rows, filename, sheetName);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      title="Download this data as an Excel file"
      className={`inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      <span aria-hidden>📊</span> {label}
    </button>
  );
}
