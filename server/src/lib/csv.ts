/**
 * RFC 4180 CSV cell escaping with formula-injection neutralization
 * (blocks Excel/Calc execution when cells begin with =, +, -, @, tab, or CR).
 */
export function sanitizeCsvFormula(value: unknown): string {
  const s = String(value ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function csvCell(value: unknown): string {
  return `"${sanitizeCsvFormula(value).replace(/"/g, '""')}"`;
}
