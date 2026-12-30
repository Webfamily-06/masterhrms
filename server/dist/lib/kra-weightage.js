"use strict";
/**
 * FIX-058 (GAP-050): KRA Weightage Library Validator (enforces exact 100% total).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateKraWeightageTotal = validateKraWeightageTotal;
function validateKraWeightageTotal(items) {
    if (!Array.isArray(items) || items.length === 0) {
        return { ok: false, total: 0, error: "At least one KRA item is required." };
    }
    for (const it of items) {
        if (!Number.isFinite(Number(it.weightagePct)) || Number(it.weightagePct) <= 0) {
            return { ok: false, total: 0, error: `KRA '${it.title}' must have a positive weightage.` };
        }
    }
    const total = Math.round(items.reduce((s, x) => s + Number(x.weightagePct), 0) * 100) / 100;
    if (Math.abs(total - 100) > 0.01) {
        return { ok: false, total, error: `KRA weightages must sum to exactly 100% (currently ${total}%).` };
    }
    return { ok: true, total };
}
