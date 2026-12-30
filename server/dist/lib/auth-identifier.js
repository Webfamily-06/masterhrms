"use strict";
/**
 * Pure phone/email login identifier normalization helpers.
 * Supports Indian (+91) and international E.164 phone login without schema changes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeDialCode = normalizeDialCode;
exports.buildPhoneLookupCandidates = buildPhoneLookupCandidates;
function normalizeDialCode(rawDialCode) {
    const digits = String(rawDialCode || "+91").replace(/\D/g, "");
    return digits ? `+${digits}` : "+91";
}
/**
 * Generates deterministic phone lookup variants matching how Profile.phone and Employee.phone
 * are stored across existing MasterHRMS records (E.164, spaced E.164, country-prefixed digits, local 10-digit).
 */
function buildPhoneLookupCandidates(rawPhone, rawDialCode) {
    const trimmed = String(rawPhone || "").trim();
    if (!trimmed)
        return null;
    const dialCode = normalizeDialCode(rawDialCode);
    const dialDigits = dialCode.slice(1);
    const digitsOnly = trimmed.replace(/\D/g, "");
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        return null;
    }
    let localDigits = digitsOnly;
    let canonicalE164 = "";
    if (trimmed.startsWith("+")) {
        canonicalE164 = `+${digitsOnly}`;
        if (digitsOnly.startsWith(dialDigits) && digitsOnly.length - dialDigits.length >= 7) {
            localDigits = digitsOnly.slice(dialDigits.length);
        }
    }
    else if (digitsOnly.startsWith("0") && digitsOnly.length === 11 && dialDigits === "91") {
        localDigits = digitsOnly.slice(1);
        canonicalE164 = `+${dialDigits}${localDigits}`;
    }
    else if (digitsOnly.startsWith(dialDigits) && digitsOnly.length === dialDigits.length + 10) {
        localDigits = digitsOnly.slice(dialDigits.length);
        canonicalE164 = `+${digitsOnly}`;
    }
    else {
        canonicalE164 = `+${dialDigits}${digitsOnly}`;
    }
    const candidateSet = new Set([
        trimmed,
        canonicalE164,
        canonicalE164.slice(1),
        `${dialCode} ${localDigits}`,
        `${dialCode}-${localDigits}`,
        localDigits,
    ]);
    if (localDigits.length === 10) {
        candidateSet.add(`0${localDigits}`);
        candidateSet.add(`${dialCode} ${localDigits.slice(0, 5)} ${localDigits.slice(5)}`);
    }
    return {
        canonicalE164,
        localDigits,
        candidates: Array.from(candidateSet).filter((v) => v.length >= 7),
    };
}
