"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractSecretString = extractSecretString;
exports.normalizeMetaPhone = normalizeMetaPhone;
exports.resolveWhatsAppGatewayConfig = resolveWhatsAppGatewayConfig;
exports.verifyMetaWebhookSignature = verifyMetaWebhookSignature;
exports.sendMetaWhatsAppText = sendMetaWhatsAppText;
exports.uploadMetaResumableFile = uploadMetaResumableFile;
exports.uploadMetaWhatsAppMedia = uploadMetaWhatsAppMedia;
exports.sendMetaWhatsAppTemplate = sendMetaWhatsAppTemplate;
const crypto_1 = __importDefault(require("crypto"));
const settings_service_1 = require("./settings/settings.service");
const META_GRAPH_VERSION = "v20.0";
/**
 * Safely extract a raw decrypted secret string (ignoring masked objects like { set: false }).
 */
function extractSecretString(val) {
    if (!val || typeof val !== "string")
        return "";
    const trimmed = val.trim();
    if (!trimmed || trimmed.includes("••••") || trimmed === "[object Object]")
        return "";
    return trimmed;
}
/**
 * Normalize a phone number to Meta Cloud API digits-only E.164 format (no leading '+').
 */
function normalizeMetaPhone(phone) {
    return String(phone || "").replace(/[^\d]/g, "");
}
/**
 * Resolve effective Meta WhatsApp Cloud API credentials with STRICT organization isolation:
 * - When `tenantId` is supplied (TENANT scope):
 *     explicit overrides -> THAT tenant's own TENANT settings ONLY (noFallback: true).
 *     Super Admin's personal PLATFORM WhatsApp Business Gateway (Phone Number ID, WABA ID, Access Token)
 *     is strictly for Super Admin / platform-level messaging and is NEVER exposed or used as fallback for tenants.
 * - When `tenantId` is omitted (PLATFORM / Super Admin scope):
 *     explicit overrides -> PLATFORM settings -> process.env
 */
async function resolveWhatsAppGatewayConfig(options) {
    const isTenantScoped = Boolean(options?.tenantId && String(options.tenantId).trim());
    const [platformGroup, tenantGroup] = await Promise.all([
        settings_service_1.SettingsService.getGroup("PLATFORM", null, "messaging", { decryptSecrets: true }).catch(() => null),
        isTenantScoped
            ? settings_service_1.SettingsService.getGroup("TENANT", String(options.tenantId).trim(), "messaging", {
                decryptSecrets: true,
                noFallback: true,
            }).catch(() => null)
            : Promise.resolve(null),
    ]);
    const pv = platformGroup?.values || {};
    const tv = tenantGroup?.values || {};
    const overridePhone = String(options?.overridePhoneNumberId || "").trim();
    const overrideToken = extractSecretString(options?.overrideAccessToken);
    const overrideVerify = String(options?.overrideVerifyToken || "").trim();
    const tenantPhone = String(tv["messaging.whatsapp_phone_number_id"] || "").trim();
    const tenantToken = extractSecretString(tv["messaging.whatsapp_access_token"]);
    const platformPhone = String(pv["messaging.whatsapp_phone_number_id"] || "").trim();
    const platformToken = extractSecretString(pv["messaging.whatsapp_access_token"]);
    const platformEnabled = Boolean(pv["messaging.whatsapp_enabled"]);
    const envPhone = String(process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
    const envToken = extractSecretString(process.env.WHATSAPP_ACCESS_TOKEN);
    let phoneNumberId = "";
    let accessToken = "";
    let source = "none";
    if (isTenantScoped) {
        // STRICT TENANT ISOLATION: never fall back to Super Admin's personal PLATFORM phone/WABA/token
        if (overridePhone && overrideToken) {
            phoneNumberId = overridePhone;
            accessToken = overrideToken;
            source = "override";
        }
        else if (tenantPhone && tenantToken) {
            phoneNumberId = tenantPhone;
            accessToken = tenantToken;
            source = "tenant";
        }
        else {
            phoneNumberId = overridePhone || tenantPhone;
            accessToken = overrideToken || tenantToken;
        }
    }
    else {
        // PLATFORM / Super Admin personal gateway scope
        if (overridePhone && overrideToken) {
            phoneNumberId = overridePhone;
            accessToken = overrideToken;
            source = "override";
        }
        else if (platformPhone && platformToken) {
            phoneNumberId = platformPhone;
            accessToken = platformToken;
            source = "platform";
        }
        else if (envPhone && envToken) {
            phoneNumberId = envPhone;
            accessToken = envToken;
            source = "env";
        }
        else {
            phoneNumberId = overridePhone || platformPhone || envPhone;
            accessToken = overrideToken || platformToken || envToken;
        }
    }
    // Meta Tech Provider App webhook signature & app metadata (fail-closed: no hardcoded fallback token)
    const verifyToken = overrideVerify ||
        String(tv["messaging.whatsapp_verify_token"] || "").trim() ||
        String(pv["messaging.whatsapp_verify_token"] || "").trim() ||
        String(process.env.WHATSAPP_VERIFY_TOKEN || "").trim();
    const appSecret = extractSecretString(tv["messaging.whatsapp_app_secret"]) ||
        extractSecretString(pv["messaging.whatsapp_app_secret"]) ||
        extractSecretString(process.env.WHATSAPP_APP_SECRET);
    // WABA ID is strictly scoped (tenant never inherits Super Admin's personal WABA)
    const wabaId = isTenantScoped
        ? String(tv["messaging.whatsapp_business_account_id"] || "").trim()
        : String(pv["messaging.whatsapp_business_account_id"] || "").trim();
    const appId = String(tv["messaging.whatsapp_meta_app_id"] || "").trim() ||
        String(pv["messaging.whatsapp_meta_app_id"] || "").trim() ||
        String(process.env.META_APP_ID || process.env.WHATSAPP_META_APP_ID || "").trim();
    const defaultTemplate = isTenantScoped
        ? String(tv["messaging.whatsapp_default_template"] || "").trim() || "hello_world"
        : String(pv["messaging.whatsapp_default_template"] || "").trim() || "hello_world";
    const templateLanguage = isTenantScoped
        ? String(tv["messaging.whatsapp_template_language"] || "").trim() || "en_US"
        : String(pv["messaging.whatsapp_template_language"] || "").trim() || "en_US";
    const enabled = isTenantScoped
        ? source === "override" || (Boolean(tv["messaging.whatsapp_enabled"]) && Boolean(tenantPhone && tenantToken))
        : source === "override" || platformEnabled || Boolean(envPhone && envToken);
    return {
        enabled,
        phoneNumberId,
        wabaId,
        appId,
        accessToken,
        verifyToken,
        appSecret,
        defaultTemplate,
        templateLanguage,
        source,
    };
}
/**
 * Fail-closed Meta X-Hub-Signature-256 HMAC verification.
 */
function verifyMetaWebhookSignature(rawBody, signatureHeader, appSecret) {
    if (!appSecret || !signatureHeader || !rawBody)
        return false;
    const expected = "sha256=" +
        crypto_1.default
            .createHmac("sha256", appSecret)
            .update(typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody)
            .digest("hex");
    try {
        const sigBuf = Buffer.from(signatureHeader, "utf8");
        const expBuf = Buffer.from(expected, "utf8");
        if (sigBuf.length !== expBuf.length)
            return false;
        return crypto_1.default.timingSafeEqual(sigBuf, expBuf);
    }
    catch {
        return false;
    }
}
/**
 * Send a free-form WhatsApp session text reply via Meta Cloud API (valid inside 24h customer reply window).
 */
async function sendMetaWhatsAppText(params) {
    const recipient = normalizeMetaPhone(params.to);
    if (!recipient || recipient.length < 10) {
        return { ok: false, error: "Invalid recipient phone number (use E.164 digits, e.g. 919876543210)." };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
        const res = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(params.phoneNumberId)}/messages`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${params.accessToken}`,
            },
            body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: recipient,
                type: "text",
                text: {
                    preview_url: false,
                    body: String(params.body || "").slice(0, 4096),
                },
            }),
            signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return {
                ok: false,
                statusCode: res.status,
                error: data?.error?.message || `Meta WhatsApp API error (HTTP ${res.status})`,
                raw: data,
            };
        }
        return {
            ok: true,
            statusCode: res.status,
            messageId: data?.messages?.[0]?.id,
            raw: data,
        };
    }
    catch (err) {
        clearTimeout(timeout);
        return { ok: false, error: err?.message || "Failed to connect to Meta Graph API." };
    }
}
/**
 * Upload a sample PDF/media file via Meta Resumable Upload API to obtain an official
 * `header_handle` ("4::...") required when submitting DOCUMENT/IMAGE header templates for Meta approval.
 */
async function uploadMetaResumableFile(params) {
    const mimeType = params.mimeType || "application/pdf";
    const appId = String(params.appId || "").trim();
    if (!appId) {
        return {
            ok: false,
            error: "Meta App ID is required for Resumable Upload (configure it in Super Admin -> Platform Integrations -> Meta Embedded Signup).",
        };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        // Step 1: Create upload session
        const sessionUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(appId)}/uploads`);
        sessionUrl.searchParams.set("file_length", String(params.buffer.length));
        sessionUrl.searchParams.set("file_type", mimeType);
        sessionUrl.searchParams.set("file_name", params.filename);
        const sessionRes = await fetch(sessionUrl.toString(), {
            method: "POST",
            headers: {
                Authorization: `Bearer ${params.accessToken}`,
            },
            signal: controller.signal,
        });
        const sessionData = await sessionRes.json().catch(() => ({}));
        if (!sessionRes.ok || !sessionData?.id) {
            clearTimeout(timeout);
            return {
                ok: false,
                error: sessionData?.error?.error_user_msg ||
                    sessionData?.error?.message ||
                    `Failed to initiate Meta Resumable Upload session (HTTP ${sessionRes.status}).`,
            };
        }
        // Step 2: Upload binary bytes to session
        const uploadRes = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${sessionData.id}`, {
            method: "POST",
            headers: {
                Authorization: `OAuth ${params.accessToken}`,
                file_offset: "0",
                "Content-Type": mimeType,
            },
            body: new Uint8Array(params.buffer),
            signal: controller.signal,
        });
        clearTimeout(timeout);
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData?.h) {
            return {
                ok: false,
                error: uploadData?.error?.error_user_msg ||
                    uploadData?.error?.message ||
                    `Failed to upload sample PDF to Meta Resumable Upload API (HTTP ${uploadRes.status}).`,
            };
        }
        return { ok: true, handle: String(uploadData.h) };
    }
    catch (err) {
        clearTimeout(timeout);
        return { ok: false, error: err?.message || "Meta Resumable Upload request failed." };
    }
}
/**
 * Upload a PDF/document buffer to Meta WhatsApp Cloud Media API (`POST /{phoneNumberId}/media`)
 * so runtime template dispatches can attach private Invoice PDFs via `document.id` without exposing public URLs.
 */
async function uploadMetaWhatsAppMedia(params) {
    const mimeType = params.mimeType || "application/pdf";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const form = new FormData();
        form.append("messaging_product", "whatsapp");
        form.append("type", mimeType);
        form.append("file", new Blob([new Uint8Array(params.buffer)], { type: mimeType }), params.filename);
        const res = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(params.phoneNumberId)}/media`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${params.accessToken}`,
            },
            body: form,
            signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.id) {
            return {
                ok: false,
                error: data?.error?.error_user_msg ||
                    data?.error?.message ||
                    `Meta Media Upload failed (HTTP ${res.status}).`,
            };
        }
        return { ok: true, mediaId: String(data.id) };
    }
    catch (err) {
        clearTimeout(timeout);
        return { ok: false, error: err?.message || "Failed to upload document to Meta WhatsApp Media API." };
    }
}
/**
 * Send a Meta-approved WhatsApp Template message (required for business-initiated messages outside the 24h session window).
 * Supports optional PDF Document header attachments (`headerDocument`) and sanitized positional body parameters.
 */
async function sendMetaWhatsAppTemplate(params) {
    const recipient = normalizeMetaPhone(params.to);
    if (!recipient || recipient.length < 10) {
        return { ok: false, error: "Invalid recipient phone number (use E.164 digits, e.g. 919876543210)." };
    }
    const templatePayload = {
        name: String(params.templateName || "hello_world").trim(),
        language: { code: String(params.languageCode || "en_US").trim() || "en_US" },
    };
    const components = [];
    if (params.headerDocument && (params.headerDocument.mediaId || params.headerDocument.link)) {
        const docObj = {
            filename: String(params.headerDocument.filename || "Invoice.pdf").slice(0, 240),
        };
        if (params.headerDocument.mediaId) {
            docObj.id = params.headerDocument.mediaId;
        }
        else if (params.headerDocument.link) {
            docObj.link = params.headerDocument.link;
        }
        components.push({
            type: "header",
            parameters: [
                {
                    type: "document",
                    document: docObj,
                },
            ],
        });
    }
    if (Array.isArray(params.bodyParams) && params.bodyParams.length > 0) {
        components.push({
            type: "body",
            parameters: params.bodyParams.map((val) => ({
                type: "text",
                // Meta Graph API rejects newlines, tabs, or >4 consecutive spaces inside template body parameters (Error 132018)
                text: String(val ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim() || "-",
            })),
        });
    }
    if (components.length > 0) {
        templatePayload.components = components;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
        const res = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(params.phoneNumberId)}/messages`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${params.accessToken}`,
            },
            body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: recipient,
                type: "template",
                template: templatePayload,
            }),
            signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return {
                ok: false,
                statusCode: res.status,
                error: data?.error?.message || `Meta WhatsApp Template API error (HTTP ${res.status})`,
                raw: data,
            };
        }
        return {
            ok: true,
            statusCode: res.status,
            messageId: data?.messages?.[0]?.id,
            raw: data,
        };
    }
    catch (err) {
        clearTimeout(timeout);
        return { ok: false, error: err?.message || "Failed to connect to Meta Graph API." };
    }
}
