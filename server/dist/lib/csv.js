"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeCsvFormula = sanitizeCsvFormula;
exports.csvCell = csvCell;
/**
 * RFC 4180 CSV cell escaping with formula-injection neutralization
 * (blocks Excel/Calc execution when cells begin with =, +, -, @, tab, or CR).
 */
function sanitizeCsvFormula(value) {
    const s = String(value ?? "");
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
function csvCell(value) {
    return `"${sanitizeCsvFormula(value).replace(/"/g, '""')}"`;
}
