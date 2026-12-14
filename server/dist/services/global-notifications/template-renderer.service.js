"use strict";
/**
 * MasterHRMS — Safe Global Notification Template Renderer
 * =======================================================
 * Supports strictly whitelisted {{placeholder}} tokens with HTML/XSS sanitization.
 * Never evaluates expressions or executes embedded HTML/scripts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GLOBAL_TEMPLATES = exports.ALLOWED_TEMPLATE_PLACEHOLDERS = void 0;
exports.sanitizePlainText = sanitizePlainText;
exports.escapeHtml = escapeHtml;
exports.sanitizeSafeUrl = sanitizeSafeUrl;
exports.renderSafeTemplate = renderSafeTemplate;
exports.extractTemplatePlaceholders = extractTemplatePlaceholders;
exports.ALLOWED_TEMPLATE_PLACEHOLDERS = [
    "employee_name",
    "tenant_name",
    "event_date",
    "maintenance_start",
    "maintenance_end",
    "years_of_service",
    "support_contact",
    "festival_name",
    "affected_modules",
];
/**
 * Strips script/style tags and dangerous event handlers/protocols from plain text fields.
 */
function sanitizePlainText(input) {
    if (!input)
        return "";
    return String(input)
        .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
        .replace(/<\s*style[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, "")
        .replace(/<[^>]+>/g, "")
        .replace(/javascript:/gi, "")
        .replace(/vbscript:/gi, "")
        .replace(/data:\s*text\/html/gi, "")
        .trim();
}
/**
 * Escapes HTML special characters for safe embedding inside outbound HTML emails.
 */
function escapeHtml(input) {
    return String(input || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
/**
 * Validates that a link/image URL uses only safe relative or http(s) schemes.
 */
function sanitizeSafeUrl(url) {
    if (!url)
        return null;
    const trimmed = String(url).trim();
    if (!trimmed)
        return null;
    if (/^(javascript|vbscript|data):/i.test(trimmed))
        return null;
    if (trimmed.startsWith("//"))
        return null;
    if (trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return null;
}
/**
 * Safely substitutes whitelisted {{placeholder}} tokens.
 * Unknown placeholders are left untouched as literal text (never evaluated).
 */
function renderSafeTemplate(template, variables) {
    const cleanTemplate = sanitizePlainText(template);
    const allowedSet = new Set(exports.ALLOWED_TEMPLATE_PLACEHOLDERS);
    return cleanTemplate.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, keyRaw) => {
        const key = keyRaw.toLowerCase();
        if (!allowedSet.has(key)) {
            return match;
        }
        const rawVal = variables[key];
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === "") {
            return "";
        }
        return sanitizePlainText(String(rawVal));
    });
}
/**
 * Extracts all recognized placeholder keys used in a template string.
 */
function extractTemplatePlaceholders(template) {
    const allowedSet = new Set(exports.ALLOWED_TEMPLATE_PLACEHOLDERS);
    const found = new Set();
    const regex = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
    let m;
    while ((m = regex.exec(template || "")) !== null) {
        const key = m[1].toLowerCase();
        if (allowedSet.has(key)) {
            found.add(key);
        }
    }
    return Array.from(found);
}
/**
 * Default starter templates seeded lazily when global_notification_templates is empty.
 */
exports.DEFAULT_GLOBAL_TEMPLATES = [
    {
        name: "Scheduled Platform Maintenance",
        category: "maintenance",
        title: "Scheduled Maintenance Window — {{maintenance_start}}",
        shortDescription: "Planned MasterHRMS platform upgrade with brief service interruption.",
        message: "MasterHRMS will undergo scheduled maintenance from {{maintenance_start}} to {{maintenance_end}}. Affected modules: {{affected_modules}}. Please save your work in advance. For assistance contact {{support_contact}}.",
        defaultPriority: "high",
        defaultCtaLabel: "View Status Details",
        defaultCtaUrl: "/me/notifications",
        language: "en",
        isSystem: true,
        defaultChannelsJson: { inApp: true, mobilePush: true, inAppPopup: true, webPush: true, email: false },
        defaultPopupConfigJson: {
            showInNotificationCenter: true,
            showAsPopup: true,
            showAsPush: true,
            showOnDashboard: true,
            showOnLogin: false,
            pinAnnouncement: true,
            allowDismiss: true,
            requireAcknowledgement: true,
            popupFrequency: "every_login_until_acknowledged",
            popupType: "maintenance_warning",
        },
    },
    {
        name: "Happy Birthday Wishes",
        category: "birthday_wishes",
        title: "Happy Birthday, {{employee_name}}!",
        shortDescription: "Warm birthday wishes from {{tenant_name}}.",
        message: "Wishing you a wonderful birthday filled with joy, health, and success, {{employee_name}}! Everyone at {{tenant_name}} appreciates your dedication and spirit.",
        defaultPriority: "normal",
        defaultCtaLabel: "Open Workspace",
        defaultCtaUrl: "/me/dashboard",
        language: "en",
        isSystem: true,
        defaultChannelsJson: { inApp: true, mobilePush: true, inAppPopup: true, webPush: false, email: false },
        defaultPopupConfigJson: {
            showInNotificationCenter: true,
            showAsPopup: true,
            showAsPush: true,
            showOnDashboard: false,
            showOnLogin: false,
            pinAnnouncement: false,
            allowDismiss: true,
            requireAcknowledgement: false,
            popupFrequency: "once_per_user",
            popupType: "birthday_wishes",
        },
    },
    {
        name: "Work Anniversary Celebration",
        category: "work_anniversary",
        title: "Happy {{years_of_service}} Work Anniversary, {{employee_name}}!",
        shortDescription: "Celebrating your milestone with {{tenant_name}}.",
        message: "Congratulations on completing {{years_of_service}} with {{tenant_name}}, {{employee_name}}! Thank you for your continued impact and excellence.",
        defaultPriority: "normal",
        defaultCtaLabel: "View Profile",
        defaultCtaUrl: "/me/profile",
        language: "en",
        isSystem: true,
        defaultChannelsJson: { inApp: true, mobilePush: true, inAppPopup: true, webPush: false, email: false },
        defaultPopupConfigJson: {
            showInNotificationCenter: true,
            showAsPopup: true,
            showAsPush: true,
            showOnDashboard: false,
            showOnLogin: false,
            pinAnnouncement: false,
            allowDismiss: true,
            requireAcknowledgement: false,
            popupFrequency: "once_per_user",
            popupType: "work_anniversary",
        },
    },
    {
        name: "Festival Greetings Broadcast",
        category: "festival_wishes",
        title: "Warm {{festival_name}} Wishes from MasterHRMS",
        shortDescription: "Season's greetings to your entire organization.",
        message: "Wishing everyone at {{tenant_name}} a joyful, prosperous, and safe {{festival_name}} on {{event_date}}!",
        defaultPriority: "normal",
        defaultCtaLabel: "View Holiday Calendar",
        defaultCtaUrl: "/me/holidays",
        language: "en",
        isSystem: true,
        defaultChannelsJson: { inApp: true, mobilePush: true, inAppPopup: true, webPush: true, email: false },
        defaultPopupConfigJson: {
            showInNotificationCenter: true,
            showAsPopup: true,
            showAsPush: true,
            showOnDashboard: false,
            showOnLogin: false,
            pinAnnouncement: false,
            allowDismiss: true,
            requireAcknowledgement: false,
            popupFrequency: "once_per_user",
            popupType: "festival_wishes",
        },
    },
    {
        name: "Critical Security Advisory",
        category: "security_alerts",
        title: "Important Security Update Required",
        shortDescription: "Action required to keep your MasterHRMS account protected.",
        message: "We have released an important security enhancement on {{event_date}}. Please review your active sessions and enable two-factor authentication immediately. Support: {{support_contact}}.",
        defaultPriority: "critical",
        defaultCtaLabel: "Review Security",
        defaultCtaUrl: "/me/security",
        language: "en",
        isSystem: true,
        defaultChannelsJson: { inApp: true, mobilePush: true, inAppPopup: true, webPush: true, email: true },
        defaultPopupConfigJson: {
            showInNotificationCenter: true,
            showAsPopup: true,
            showAsPush: true,
            showOnDashboard: true,
            showOnLogin: true,
            pinAnnouncement: true,
            allowDismiss: false,
            requireAcknowledgement: true,
            popupFrequency: "every_login_until_acknowledged",
            popupType: "critical_emergency",
        },
    },
];
