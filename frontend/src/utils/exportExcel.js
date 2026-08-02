import * as XLSX from "xlsx";

/**
 * Exports an array of plain objects to a downloadable .xlsx file, entirely
 * client-side (no backend round-trip needed). Column headers come from the
 * keys of the first row's object shape, in insertion order — so callers
 * should build each row as a plain object with the exact column names/order
 * they want to see in Excel.
 *
 * @param {Array<Object>} rows - data rows to export
 * @param {string} filename - without extension, e.g. "passport-documents"
 * @param {string} sheetName - Excel tab name (max 31 chars, auto-trimmed)
 */
export function exportToExcel(rows, filename, sheetName = "Sheet1") {
  const worksheet = XLSX.utils.json_to_sheet(rows && rows.length ? rows : [{}]);

  // Auto-size columns roughly based on content length so the sheet isn't
  // all default-width columns of squashed text.
  if (rows && rows.length) {
    const keys = Object.keys(rows[0]);
    worksheet["!cols"] = keys.map((key) => {
      const longest = rows.reduce(
        (max, row) => Math.max(max, String(row[key] ?? "").length),
        key.length,
      );
      return { wch: Math.min(Math.max(longest + 2, 10), 50) };
    });
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${filename}-${stamp}.xlsx`);
}
