"use strict";
/**
 * FIX-081 (GAP-069): Shared Incorporation Date & Financial Year Start-Month Validators
 * Zero-migration compatible: validated on both Onboarding Company Profile and Settings Company Profile.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FINANCIAL_YEAR_MONTHS = void 0;
exports.validateIncorporationDate = validateIncorporationDate;
exports.validateFinancialYearStartMonth = validateFinancialYearStartMonth;
exports.FINANCIAL_YEAR_MONTHS = [
    { month: 1, name: "January", cycleLabel: "January – December (Calendar Year)" },
    { month: 2, name: "February", cycleLabel: "February – January" },
    { month: 3, name: "March", cycleLabel: "March – February" },
    { month: 4, name: "April", cycleLabel: "April – March (India / UK Standard)" },
    { month: 5, name: "May", cycleLabel: "May – April" },
    { month: 6, name: "June", cycleLabel: "June – May" },
    { month: 7, name: "July", cycleLabel: "July – June (Australia Standard)" },
    { month: 8, name: "August", cycleLabel: "August – July" },
    { month: 9, name: "September", cycleLabel: "September – August" },
    { month: 10, name: "October", cycleLabel: "October – September" },
    { month: 11, name: "November", cycleLabel: "November – October" },
    { month: 12, name: "December", cycleLabel: "December – November" },
];
function validateIncorporationDate(raw, referenceNow = new Date()) {
    if (raw === undefined || raw === null || String(raw).trim() === "") {
        return { valid: true, value: null };
    }
    const str = String(raw).trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!match) {
        return {
            valid: false,
            value: null,
            error: "Incorporation date must be in YYYY-MM-DD format.",
        };
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 1800) {
        return {
            valid: false,
            value: null,
            error: "Incorporation date cannot be earlier than year 1800.",
        };
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return {
            valid: false,
            value: null,
            error: "Incorporation date is not a valid calendar date.",
        };
    }
    // Verify exact calendar validity (e.g., reject Feb 30 or Apr 31)
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (Number.isNaN(parsed.getTime()) ||
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() !== month - 1 ||
        parsed.getUTCDate() !== day) {
        return {
            valid: false,
            value: null,
            error: "Incorporation date is not a valid calendar date.",
        };
    }
    // Compare against today's UTC calendar date (never allow future incorporation dates)
    const todayUtc = new Date(Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth(), referenceNow.getUTCDate()));
    if (parsed.getTime() > todayUtc.getTime()) {
        return {
            valid: false,
            value: null,
            error: "Incorporation date cannot be in the future.",
        };
    }
    return { valid: true, value: str };
}
function validateFinancialYearStartMonth(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") {
        return { valid: true, value: 4 }; // Default Indian Financial Year (April)
    }
    const num = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!Number.isInteger(num) || num < 1 || num > 12) {
        return {
            valid: false,
            value: 4,
            error: "Financial year start month must be an integer between 1 (January) and 12 (December).",
        };
    }
    return { valid: true, value: num };
}
