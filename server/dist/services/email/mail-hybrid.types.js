"use strict";
/**
 * MASTERHRMS — Hybrid Mail Architecture: shared types
 *
 * Centralized default-mail + optional external provider addons.
 * These types are the single contract used by the delivery engine, sender routing,
 * entitlement checks, settings APIs, and the client sender dropdown.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailDeliveryError = exports.SIMPLE_EMAIL_REGEX = exports.MAIL_UNIVERSAL_ADDON_SLUG = exports.MAIL_ADDON_SLUGS = exports.MAIL_MODULES = void 0;
exports.senderRefToId = senderRefToId;
exports.parseSenderId = parseSenderId;
exports.isValidEmail = isValidEmail;
exports.sanitizeHeaderValue = sanitizeHeaderValue;
exports.normalizeEmail = normalizeEmail;
exports.normalizeMailModule = normalizeMailModule;
/** Modules recognized by the sender routing admin UI. Unknown module keys are still accepted but flagged. */
exports.MAIL_MODULES = [
    "finance",
    "crm",
    "recruitment",
    "hr",
    "projects",
    "helpdesk",
    "procurement",
    "training",
    "performance",
    "calendar",
    "payroll",
    "attendance",
    "general",
];
/** Addon slugs that unlock external mailbox connections. */
exports.MAIL_ADDON_SLUGS = ["email-box", "outlook-mail", "zoho-mail", "icloud-mail"];
/** The all-provider unlock addon. */
exports.MAIL_UNIVERSAL_ADDON_SLUG = "email-box";
function senderRefToId(ref) {
    if (!ref)
        return "platform";
    if (ref.kind === "platform")
        return "platform";
    if (ref.kind === "account" && ref.accountId)
        return `account:${ref.accountId}`;
    if (ref.kind === "shared" && ref.mailboxId)
        return `shared:${ref.mailboxId}`;
    return "platform";
}
function parseSenderId(id) {
    if (!id)
        return null;
    const raw = String(id).trim();
    if (raw === "platform")
        return { kind: "platform" };
    if (raw.startsWith("account:")) {
        const accountId = raw.slice("account:".length).trim();
        return accountId ? { kind: "account", accountId } : null;
    }
    if (raw.startsWith("shared:")) {
        const mailboxId = raw.slice("shared:".length).trim();
        return mailboxId ? { kind: "shared", mailboxId } : null;
    }
    return null;
}
exports.SIMPLE_EMAIL_REGEX = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/;
function isValidEmail(value) {
    return typeof value === "string" && value.length <= 320 && exports.SIMPLE_EMAIL_REGEX.test(value.trim());
}
/** Strip CR/LF and control characters from header values (header-injection defense). */
function sanitizeHeaderValue(value, maxLength = 255) {
    return String(value ?? "")
        .replace(/[\r\n\t\0]+/g, " ")
        .replace(/[<>"]/g, "")
        .trim()
        .slice(0, maxLength);
}
function normalizeEmail(value) {
    return String(value ?? "").trim().toLowerCase();
}
function normalizeMailModule(value) {
    const raw = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    return raw || "general";
}
class MailDeliveryError extends Error {
    status;
    code;
    details;
    constructor(message, code, status = 400, details) {
        super(message);
        this.name = "MailDeliveryError";
        this.code = code;
        this.status = status;
        this.details = details;
    }
}
exports.MailDeliveryError = MailDeliveryError;
