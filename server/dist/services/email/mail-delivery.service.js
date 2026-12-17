"use strict";
/**
 * MASTERHRMS — Central Mail Delivery Engine (Hybrid Mail Architecture)
 *
 * One unified send contract for every module:
 *   validate → resolve tenant/user/module → resolve sender → enforce entitlement & quota
 *   → render template + signature → dispatch through the resolved provider
 *   (platform default mail OR authorized connected mailbox) → record delivery + audit.
 *
 * Delivery records reuse the existing OutboxEvent table with entityType "MAIL_DELIVERY"
 * (no schema change / no migration required). The delivery row's lifecycle:
 *   PENDING -> SENT | FAILED
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_STORED_BODY_CHARS = exports.MAX_TOTAL_ATTACHMENT_BYTES = exports.MAX_ATTACHMENT_BYTES = exports.MAX_ATTACHMENTS = exports.MAX_BCC_RECIPIENTS = exports.MAX_CC_RECIPIENTS = exports.MAX_TO_RECIPIENTS = exports.DEFAULT_DAILY_QUOTA = exports.MAIL_DELIVERY_ENTITY_TYPE = exports.MailDeliveryError = void 0;
exports.escapeHtml = escapeHtml;
exports.stripHtml = stripHtml;
exports.textToHtml = textToHtml;
exports.sanitizeOutboundHtml = sanitizeOutboundHtml;
exports.parseRecipientList = parseRecipientList;
exports.resolveMailTemplateContent = resolveMailTemplateContent;
exports.listMailDeliveries = listMailDeliveries;
exports.getMailDeliveryById = getMailDeliveryById;
exports.sendMail = sendMail;
exports.retryMailDelivery = retryMailDelivery;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const audit_service_1 = require("../audit.service");
const mailer_factory_1 = require("../factories/mailer.factory");
const mail_oauth_service_1 = require("./mail-oauth.service");
const user_mail_client_service_1 = require("./user-mail-client.service");
const mail_entitlement_service_1 = require("./mail-entitlement.service");
const mail_sender_routing_service_1 = require("./mail-sender-routing.service");
const mail_settings_store_1 = require("./mail-settings.store");
const email_templates_registry_1 = require("../../lib/email-templates-registry");
const mail_hybrid_types_1 = require("./mail-hybrid.types");
var mail_hybrid_types_2 = require("./mail-hybrid.types");
Object.defineProperty(exports, "MailDeliveryError", { enumerable: true, get: function () { return mail_hybrid_types_2.MailDeliveryError; } });
exports.MAIL_DELIVERY_ENTITY_TYPE = "MAIL_DELIVERY";
exports.DEFAULT_DAILY_QUOTA = 500;
exports.MAX_TO_RECIPIENTS = 50;
exports.MAX_CC_RECIPIENTS = 50;
exports.MAX_BCC_RECIPIENTS = 20;
exports.MAX_ATTACHMENTS = 5;
exports.MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
exports.MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024;
exports.MAX_STORED_BODY_CHARS = 200_000;
/* ─────────────────────────────── HTML / text helpers ─────────────────────────────── */
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
function stripHtml(value) {
    return String(value ?? "")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, " ")
        .trim();
}
function textToHtml(text) {
    const safe = escapeHtml(text || "").replace(/\r\n|\r|\n/g, "<br>");
    return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1f2937">${safe}</div>`;
}
/** Defensive outbound HTML sanitization: removes active content while preserving layout/styling. */
function sanitizeOutboundHtml(html) {
    return String(html ?? "")
        .replace(/<\s*(script|iframe|object|embed|form|meta|base)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
        .replace(/<\s*(script|iframe|object|embed|form|meta|base)\b[^>]*\/?>/gi, "")
        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, '$1="#"');
}
function sanitizeSignatureHtml(html) {
    return sanitizeOutboundHtml(html).slice(0, 20000);
}
function sanitizeSubject(value) {
    return String(value ?? "")
        .replace(/[\r\n\0]+/g, " ")
        .trim()
        .slice(0, 300);
}
function sanitizeSmtpError(message) {
    return String(message || "Mail delivery failed")
        .replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***")
        .slice(0, 500);
}
/* ─────────────────────────────── Recipient helpers ─────────────────────────────── */
function extractAddress(raw) {
    let value = String(raw ?? "").trim();
    if (!value)
        return "";
    const angle = value.match(/<([^<>]+)>\s*$/);
    if (angle)
        value = angle[1].trim();
    return value;
}
function parseRecipientList(raw, max, fieldName) {
    const parts = [];
    if (Array.isArray(raw)) {
        for (const item of raw)
            parts.push(...String(item ?? "").split(/[,;]+/));
    }
    else if (typeof raw === "string") {
        parts.push(...raw.split(/[,;]+/));
    }
    else if (raw !== null && raw !== undefined) {
        throw new mail_hybrid_types_1.MailDeliveryError(`Invalid ${fieldName} recipient list.`, "INVALID_RECIPIENT", 400);
    }
    const seen = new Set();
    const out = [];
    for (const part of parts) {
        const addr = extractAddress(part);
        if (!addr)
            continue;
        if (!(0, mail_hybrid_types_1.isValidEmail)(addr)) {
            throw new mail_hybrid_types_1.MailDeliveryError(`Invalid ${fieldName} email address.`, "INVALID_RECIPIENT", 400, {
                field: fieldName,
            });
        }
        const key = (0, mail_hybrid_types_1.normalizeEmail)(addr);
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(addr);
    }
    if (out.length > max) {
        throw new mail_hybrid_types_1.MailDeliveryError(`${fieldName.toUpperCase()} recipient list exceeds the ${max}-recipient limit.`, "RECIPIENT_LIMIT_EXCEEDED", 400, { field: fieldName, max });
    }
    return out;
}
function validateAttachments(attachments) {
    if (!attachments || attachments.length === 0)
        return [];
    if (attachments.length > exports.MAX_ATTACHMENTS) {
        throw new mail_hybrid_types_1.MailDeliveryError(`A maximum of ${exports.MAX_ATTACHMENTS} attachments is allowed per message.`, "ATTACHMENT_LIMIT_EXCEEDED", 400);
    }
    let total = 0;
    const out = [];
    for (const att of attachments) {
        if (!att || typeof att !== "object")
            continue;
        const content = att.content;
        const isBinaryLike = Buffer.isBuffer(content) || ArrayBuffer.isView(content);
        if (!isBinaryLike) {
            throw new mail_hybrid_types_1.MailDeliveryError("Attachment content must be provided as a Buffer.", "INVALID_ATTACHMENT", 400);
        }
        const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
        if (buf.length > exports.MAX_ATTACHMENT_BYTES) {
            throw new mail_hybrid_types_1.MailDeliveryError(`Attachment "${String(att.filename || "file").slice(0, 120)}" exceeds the 15 MB per-file limit.`, "ATTACHMENT_TOO_LARGE", 400);
        }
        total += buf.length;
        if (total > exports.MAX_TOTAL_ATTACHMENT_BYTES) {
            throw new mail_hybrid_types_1.MailDeliveryError("Combined email attachments must be 20 MB or smaller.", "ATTACHMENT_TOTAL_TOO_LARGE", 400);
        }
        const filename = String(att.filename || "attachment")
            .replace(/[\r\n\0/\\]+/g, "_")
            .trim()
            .slice(0, 200) || "attachment";
        out.push({
            filename,
            content: buf,
            contentType: String(att.contentType || "application/octet-stream").slice(0, 120),
        });
    }
    return out;
}
function renderTemplateString(template, vars) {
    if (!template)
        return "";
    let out = (0, email_templates_registry_1.substituteTemplateVars)(template, vars);
    for (const [key, val] of Object.entries(vars)) {
        // Also support spaced placeholders like {{ key }}
        out = out.replace(new RegExp(`\\{\\{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\}\\}`, "g"), val ?? "");
    }
    return out;
}
async function resolveMailTemplateContent(tenantId, input) {
    const vars = {};
    for (const [k, v] of Object.entries(input.templateVariables || {})) {
        if (typeof k === "string" && k.trim())
            vars[k.trim()] = String(v ?? "");
    }
    if (input.templateId) {
        const ref = String(input.templateId).trim();
        const cleanVars = vars;
        // 1) Tenant-specific template (eventKey or id)
        try {
            const tenantTpl = await prisma_1.prisma.tenantMailTemplate
                .findFirst({
                where: {
                    tenantId,
                    isActive: true,
                    OR: [{ id: ref }, { eventKey: ref }],
                },
            })
                .catch(() => null);
            if (tenantTpl) {
                const renderedSubject = renderTemplateString(tenantTpl.subject || "", cleanVars);
                const renderedBody = renderTemplateString(tenantTpl.body || "", cleanVars);
                const html = stripHtml(renderedBody) === renderedBody && !/<[a-z][\s\S]*>/i.test(renderedBody)
                    ? textToHtml(renderedBody)
                    : renderedBody;
                return {
                    source: "tenant",
                    templateId: tenantTpl.id,
                    subject: sanitizeSubject(renderedSubject || input.subject || ""),
                    html,
                    text: stripHtml(html),
                };
            }
        }
        catch {
            // Fall through to system templates.
        }
        // 2) Authoritative system template
        const sys = email_templates_registry_1.AUTHORITATIVE_EMAIL_TEMPLATES.find((t) => t.id === ref);
        if (sys) {
            const renderedSubject = renderTemplateString(sys.subject || "", cleanVars);
            const renderedBody = renderTemplateString(sys.html_body || "", cleanVars);
            return {
                source: "system",
                templateId: sys.id,
                subject: sanitizeSubject(renderedSubject || input.subject || ""),
                html: renderedBody,
                text: stripHtml(renderedBody),
            };
        }
        throw new mail_hybrid_types_1.MailDeliveryError(`Mail template '${ref}' was not found.`, "MAIL_TEMPLATE_NOT_FOUND", 404);
    }
    const subject = sanitizeSubject(input.subject || "");
    let html = input.html || "";
    let text = input.text || "";
    if (!html && text) {
        html = textToHtml(text);
    }
    if (!text && html) {
        text = stripHtml(html);
    }
    return { source: "inline", subject, html, text };
}
/* ─────────────────────────────── Delivery logging (OutboxEvent) ─────────────────────────────── */
function parsePayload(row) {
    try {
        return typeof row?.payload === "string" ? JSON.parse(row.payload) : row?.payload || {};
    }
    catch {
        return {};
    }
}
function mapDeliveryRecord(row) {
    const p = parsePayload(row);
    return {
        id: row.id,
        tenantId: row.tenantId,
        status: row.status,
        eventType: row.eventType,
        classification: (p.classification || (String(row.eventType).includes("TRANSACTIONAL") ? "transactional" : "business")),
        sourceModule: p.sourceModule || "general",
        sourceResourceId: p.sourceResourceId ?? null,
        senderId: p.sender?.id ?? p.senderId ?? null,
        senderKind: p.sender?.kind ?? null,
        senderEmail: p.sender?.email ?? null,
        senderName: p.sender?.name ?? null,
        senderSource: p.senderSource ?? p.sender?.source ?? null,
        requestedSenderId: p.requestedSenderId ?? null,
        fallbackApplied: Boolean(p.fallbackApplied),
        warning: p.warning ?? null,
        to: Array.isArray(p.to) ? p.to : p.request?.to || [],
        cc: Array.isArray(p.cc) ? p.cc : p.request?.cc || [],
        bcc: Array.isArray(p.bcc) ? p.bcc : p.request?.bcc || [],
        subject: p.subject || p.request?.subject || "",
        provider: p.provider ?? null,
        messageId: p.messageId ?? p.result?.messageId ?? null,
        error: row.error ?? null,
        retryCount: Number(row.retryCount || 0),
        createdAt: toIso(row.createdAt),
        processedAt: toIso(row.processedAt),
        actorId: row.actorId ?? null,
    };
}
function toIso(value) {
    if (!value)
        return null;
    try {
        return new Date(value).toISOString();
    }
    catch {
        return null;
    }
}
async function listMailDeliveries(params) {
    const limit = Math.min(Math.max(Number(params.limit) || 25, 1), 100);
    const where = { tenantId: params.tenantId, entityType: exports.MAIL_DELIVERY_ENTITY_TYPE };
    if (params.status)
        where.status = String(params.status).toUpperCase().slice(0, 20);
    const rows = await prisma_1.prisma.outboxEvent.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
    });
    const total = await prisma_1.prisma.outboxEvent.count({ where }).catch(() => rows.length);
    let deliveries = rows.map(mapDeliveryRecord);
    const moduleFilter = (0, mail_hybrid_types_1.normalizeMailModule)(params.module || "");
    if (params.module) {
        deliveries = deliveries.filter((d) => d.sourceModule === moduleFilter);
    }
    return { deliveries, total, limit };
}
async function getMailDeliveryById(tenantId, deliveryId) {
    const row = await prisma_1.prisma.outboxEvent
        .findFirst({ where: { id: deliveryId, tenantId, entityType: exports.MAIL_DELIVERY_ENTITY_TYPE } })
        .catch(() => null);
    return row ? mapDeliveryRecord(row) : null;
}
async function dispatchPlatformDefault(platformIdentity, fromName, replyTo, payload) {
    const result = await mailer_factory_1.MailerFactory.sendMail({
        scope: "PLATFORM",
        to: payload.to,
        cc: payload.cc.length > 0 ? payload.cc : undefined,
        bcc: payload.bcc.length > 0 ? payload.bcc : undefined,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        fromName,
        fromEmail: platformIdentity.fromEmail,
        replyTo: replyTo || platformIdentity.replyTo,
        attachments: payload.attachments.map((a) => ({
            filename: a.filename,
            content: a.content,
            contentType: a.contentType,
        })),
    });
    return {
        success: Boolean(result?.success),
        messageId: result?.messageId,
        error: result?.success ? undefined : sanitizeSmtpError(result?.error),
        provider: platformIdentity.provider === "resend" ? "resend" : "platform_smtp",
    };
}
async function dispatchConnectedAccount(sender, tenantId, isSuperAdmin, payload) {
    const accountId = sender.accountId;
    if (!accountId) {
        return { success: false, error: "Sender account reference is missing.", provider: sender.provider };
    }
    const acc = await prisma_1.prisma.userEmailAccount.findFirst({ where: { id: accountId, tenantId } });
    if (!acc) {
        return { success: false, error: "Connected mailbox account was not found.", provider: sender.provider };
    }
    // Re-validate entitlement server-side on every send (never trust cached UI state).
    const entitlement = await (0, mail_entitlement_service_1.checkAccountMailboxEntitlement)(tenantId, acc, isSuperAdmin);
    if (!entitlement.entitled) {
        throw new mail_hybrid_types_1.MailDeliveryError(entitlement.reason || "Mailbox add-on entitlement missing.", "MAIL_ADDON_REQUIRED", 403, { requiredAddon: entitlement.requiredAddon, accountId });
    }
    const normalizedStatus = String(acc.status || "").toUpperCase();
    if (!["CONNECTED", "SYNCING"].includes(normalizedStatus)) {
        return {
            success: false,
            error: `Mailbox connection is not ready (${normalizedStatus.toLowerCase()}). Reconnect the account and retry.`,
            provider: (0, mail_entitlement_service_1.resolveAccountProvider)(acc),
            accountStatus: normalizedStatus,
            requiresReauth: normalizedStatus === "REAUTH_REQUIRED",
            authExpired: normalizedStatus === "AUTH_EXPIRED",
        };
    }
    const emailData = {
        to: payload.to,
        cc: payload.cc.length > 0 ? payload.cc : undefined,
        bcc: payload.bcc.length > 0 ? payload.bcc : undefined,
        subject: payload.subject,
        body: payload.text,
        html: payload.html,
        attachments: payload.attachments,
    };
    try {
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.smtpPassCipher, acc.smtpPassIv, acc.smtpPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.sendOAuthMail(acc, oauth, emailData)
            : await user_mail_client_service_1.UserMailClientService.sendSmtp({
                host: acc.smtpHost,
                port: acc.smtpPort,
                security: acc.smtpSecurity,
                user: acc.smtpUser || acc.username || acc.email,
                pass: password,
                fromName: acc.fromName || acc.displayName || acc.email,
                fromEmail: acc.email,
            }, emailData);
        return {
            success: Boolean(result?.success),
            messageId: result?.messageId,
            error: result?.success ? undefined : sanitizeSmtpError(result?.error),
            provider: (0, mail_entitlement_service_1.resolveAccountProvider)(acc),
            requiresReauth: Boolean(result?.requiresReauth),
            authExpired: Boolean(result?.authExpired),
        };
    }
    catch (err) {
        return {
            success: false,
            error: sanitizeSmtpError(err?.message || "Mailbox dispatch failed"),
            provider: (0, mail_entitlement_service_1.resolveAccountProvider)(acc),
            accountStatus: err?.accountStatus,
            requiresReauth: Boolean(err?.requiresReauth || err?.code === "MAIL_REAUTH_REQUIRED"),
            authExpired: Boolean(err?.authExpired),
        };
    }
}
/* ─────────────────────────────── Main send ─────────────────────────────── */
function buildEventId(tenantId, idempotencyKey) {
    if (idempotencyKey) {
        return "m:" + crypto_1.default.createHash("sha256").update(`${tenantId}:${idempotencyKey}`).digest("hex").slice(0, 62);
    }
    return "m:" + crypto_1.default.randomUUID().replace(/-/g, "");
}
function buildDeliveryEntityId(input) {
    const raw = input.sourceResourceId ? `res:${input.sourceResourceId}` : `req:${crypto_1.default.randomUUID()}`;
    return raw.slice(0, 64);
}
function buildStorableRequest(input, payload) {
    const request = {
        sourceModule: (0, mail_hybrid_types_1.normalizeMailModule)(input.sourceModule),
        sourceResourceId: input.sourceResourceId || null,
        classification: input.classification || "business",
        to: payload.to,
        cc: payload.cc,
        bcc: payload.bcc,
        subject: payload.subject,
        templateId: input.templateId || null,
        templateVariables: input.templateVariables || null,
        requestedSenderId: input.requestedSenderId || null,
        replyTo: payload.replyTo || null,
        skipSignature: Boolean(input.skipSignature),
    };
    // Store the rendered body only when small enough, to keep the outbox table bounded.
    if (payload.html.length + payload.text.length <= exports.MAX_STORED_BODY_CHARS) {
        request.text = payload.text;
        request.html = payload.html;
    }
    return request;
}
async function sendMail(input) {
    if (!input || !input.tenantId) {
        throw new mail_hybrid_types_1.MailDeliveryError("Tenant context is required for mail delivery.", "TENANT_REQUIRED", 400);
    }
    const classification = input.classification === "transactional" ? "transactional" : "business";
    const toList = parseRecipientList(input.to, exports.MAX_TO_RECIPIENTS, "to");
    const ccList = parseRecipientList(input.cc, exports.MAX_CC_RECIPIENTS, "cc");
    const bccList = parseRecipientList(input.bcc, exports.MAX_BCC_RECIPIENTS, "bcc");
    if (toList.length === 0 && ccList.length === 0 && bccList.length === 0) {
        throw new mail_hybrid_types_1.MailDeliveryError("At least one recipient email is required.", "RECIPIENT_REQUIRED", 400);
    }
    if (toList.length === 0) {
        throw new mail_hybrid_types_1.MailDeliveryError("At least one 'to' recipient is required.", "RECIPIENT_REQUIRED", 400);
    }
    const attachments = validateAttachments(input.attachments);
    // Explicit replyTo is only honored for business mail and must be a valid, non-header-injected address.
    let explicitReplyTo;
    if (input.replyTo) {
        if (classification === "transactional") {
            // Ignore business reply-to overrides on transactional mail.
        }
        else if ((0, mail_hybrid_types_1.isValidEmail)(input.replyTo)) {
            explicitReplyTo = input.replyTo.trim();
        }
        else {
            throw new mail_hybrid_types_1.MailDeliveryError("Reply-To must be a valid email address.", "INVALID_REPLY_TO", 400);
        }
    }
    // Idempotency — return the original successful delivery for duplicate requests.
    const eventId = buildEventId(input.tenantId, input.idempotencyKey);
    if (input.idempotencyKey) {
        const existing = await prisma_1.prisma.outboxEvent
            .findFirst({ where: { eventId, tenantId: input.tenantId, entityType: exports.MAIL_DELIVERY_ENTITY_TYPE } })
            .catch(() => null);
        if (existing) {
            const p = parsePayload(existing);
            if (existing.status === "SENT" && p.result) {
                return { ...p.result, idempotentReplay: true };
            }
            throw new mail_hybrid_types_1.MailDeliveryError("A delivery with this idempotency key already exists and did not complete successfully.", "MAIL_DUPLICATE_REQUEST", 409, { deliveryId: existing.id, status: existing.status });
        }
    }
    // Tenant daily quota (business + transactional shared ceiling, configurable per tenant).
    const tenantSettings = await (0, mail_settings_store_1.getTenantMailSettings)(input.tenantId).catch(() => ({}));
    const dailyQuota = Number(tenantSettings.dailyQuota) > 0 ? Number(tenantSettings.dailyQuota) : exports.DEFAULT_DAILY_QUOTA;
    try {
        const startOfDay = new Date();
        startOfDay.setUTCHours(0, 0, 0, 0);
        const sentToday = await prisma_1.prisma.outboxEvent.count({
            where: {
                tenantId: input.tenantId,
                entityType: exports.MAIL_DELIVERY_ENTITY_TYPE,
                createdAt: { gte: startOfDay },
            },
        });
        if (sentToday >= dailyQuota) {
            throw new mail_hybrid_types_1.MailDeliveryError(`Daily mail quota of ${dailyQuota} messages has been reached for this workspace.`, "MAIL_QUOTA_EXCEEDED", 429, { dailyQuota });
        }
    }
    catch (err) {
        if (err instanceof mail_hybrid_types_1.MailDeliveryError)
            throw err;
        // Non-fatal quota lookup failure — do not block delivery.
    }
    // Resolve sender using the hierarchy + security policy.
    const resolved = await (0, mail_sender_routing_service_1.resolveSenderForSend)({
        tenantId: input.tenantId,
        userId: input.userId || null,
        roles: input.roles || null,
        isSuperAdmin: Boolean(input.isSuperAdmin),
        module: (0, mail_hybrid_types_1.normalizeMailModule)(input.sourceModule),
        requestedSenderId: input.requestedSenderId || null,
        classification,
    });
    // List fallback data (platform identity) for display name / reply-to.
    const listing = await (0, mail_sender_routing_service_1.listAvailableSenders)({
        tenantId: input.tenantId,
        userId: input.userId || null,
        roles: input.roles || null,
        isSuperAdmin: Boolean(input.isSuperAdmin),
        module: (0, mail_hybrid_types_1.normalizeMailModule)(input.sourceModule),
    });
    const platformIdentity = listing.platformIdentity;
    // Render template / body.
    const template = await resolveMailTemplateContent(input.tenantId, input);
    const subject = template.subject || sanitizeSubject(input.subject || "No Subject") || "No Subject";
    let html = template.html || input.html || "";
    let text = input.text || template.text || (html ? stripHtml(html) : "") || "";
    if (!html)
        html = textToHtml(text);
    text = text || stripHtml(html);
    html = sanitizeOutboundHtml(html);
    const isPlatformSender = resolved.sender.kind === "platform";
    const isTransactional = classification === "transactional";
    // Append tenant signature to business mail only.
    if (!isTransactional && !input.skipSignature && tenantSettings.signatureHtml) {
        html += `<div class="hrms-mail-signature" style="margin-top:16px">${sanitizeSignatureHtml(tenantSettings.signatureHtml)}</div>`;
        const sigText = stripHtml(tenantSettings.signatureHtml);
        if (sigText)
            text = `${text}\n\n${sigText}`;
    }
    const fromDisplayName = isPlatformSender && !isTransactional
        ? (tenantSettings.fromDisplayName || platformIdentity.fromName || "Master HRMS")
        : (platformIdentity.fromName || "Master HRMS");
    const effectiveReplyTo = isTransactional
        ? undefined
        : explicitReplyTo || (isPlatformSender ? tenantSettings.replyTo || undefined : undefined);
    const dispatchPayload = {
        to: toList,
        cc: ccList,
        bcc: bccList,
        subject,
        html,
        text,
        attachments,
        replyTo: effectiveReplyTo,
    };
    const sourceModule = (0, mail_hybrid_types_1.normalizeMailModule)(input.sourceModule);
    const basePayload = {
        classification,
        sourceModule,
        sourceResourceId: input.sourceResourceId || null,
        actorEmail: input.actorEmail || null,
        sender: {
            id: resolved.sender.id,
            kind: resolved.sender.kind,
            email: resolved.sender.email,
            name: resolved.sender.name,
            provider: resolved.sender.provider,
            source: resolved.source,
        },
        senderSource: resolved.source,
        requestedSenderId: resolved.requestedSenderId || null,
        requestedSenderLabel: resolved.requestedSenderLabel || null,
        fallbackApplied: Boolean(resolved.fallbackApplied),
        warning: resolved.warning || null,
        to: toList,
        cc: ccList,
        bcc: bccList,
        subject,
        templateId: template.templateId || input.templateId || null,
        request: buildStorableRequest(input, dispatchPayload),
        attachmentMeta: attachments.map((a) => ({
            filename: a.filename,
            size: a.content.length,
            contentType: a.contentType,
        })),
        resendable: Boolean(input.html || input.text || input.templateId),
    };
    let deliveryId;
    if (input._reuseDeliveryId) {
        const existingRow = await prisma_1.prisma.outboxEvent
            .findFirst({
            where: {
                id: input._reuseDeliveryId,
                tenantId: input.tenantId,
                entityType: exports.MAIL_DELIVERY_ENTITY_TYPE,
            },
        })
            .catch(() => null);
        if (!existingRow) {
            throw new mail_hybrid_types_1.MailDeliveryError("Delivery record not found.", "MAIL_DELIVERY_NOT_FOUND", 404);
        }
        deliveryId = existingRow.id;
        await prisma_1.prisma.outboxEvent
            .update({
            where: { id: deliveryId },
            data: {
                status: "PENDING",
                error: null,
                payload: { ...basePayload, status: "PENDING", retry: true },
            },
        })
            .catch(() => { });
    }
    else {
        let created;
        try {
            created = await prisma_1.prisma.outboxEvent.create({
                data: {
                    tenantId: input.tenantId,
                    eventId,
                    eventType: `MAIL_DELIVERY_${classification.toUpperCase()}`,
                    entityType: exports.MAIL_DELIVERY_ENTITY_TYPE,
                    entityId: buildDeliveryEntityId(input),
                    actorId: input.userId || null,
                    payload: { ...basePayload, status: "PENDING" },
                    status: "PENDING",
                },
            });
        }
        catch {
            throw new mail_hybrid_types_1.MailDeliveryError("Unable to record the mail delivery request.", "MAIL_DELIVERY_LOG_FAILED", 500);
        }
        deliveryId = created.id;
    }
    let outcome;
    try {
        outcome = isPlatformSender
            ? await dispatchPlatformDefault(platformIdentity, fromDisplayName, effectiveReplyTo, dispatchPayload)
            : await dispatchConnectedAccount(resolved.sender, input.tenantId, Boolean(input.isSuperAdmin), dispatchPayload);
    }
    catch (err) {
        outcome = {
            success: false,
            error: sanitizeSmtpError(err?.message || "Mail dispatch failed"),
            provider: resolved.sender.provider,
        };
        if (err instanceof mail_hybrid_types_1.MailDeliveryError) {
            await prisma_1.prisma.outboxEvent
                .update({
                where: { id: deliveryId },
                data: {
                    status: "FAILED",
                    error: sanitizeSmtpError(err.message),
                    processedAt: new Date(),
                    payload: { ...basePayload, status: "FAILED", error: sanitizeSmtpError(err.message), code: err.code },
                },
            })
                .catch(() => { });
            throw new mail_hybrid_types_1.MailDeliveryError(err.message, err.code, err.status, { ...(err.details || {}), deliveryId });
        }
    }
    if (!outcome.success) {
        const errorMessage = sanitizeSmtpError(outcome.error || "Mail delivery failed");
        await prisma_1.prisma.outboxEvent
            .update({
            where: { id: deliveryId },
            data: {
                status: "FAILED",
                error: errorMessage,
                processedAt: new Date(),
                payload: {
                    ...basePayload,
                    status: "FAILED",
                    provider: outcome.provider,
                    error: errorMessage,
                    requiresReauth: Boolean(outcome.requiresReauth),
                    authExpired: Boolean(outcome.authExpired),
                    accountStatus: outcome.accountStatus || null,
                },
            },
        })
            .catch(() => { });
        if (input.tenantId) {
            await audit_service_1.AuditService.logMutation({
                tenantId: input.tenantId,
                actorId: input.userId || "SYSTEM",
                actorEmail: input.actorEmail || null,
                action: "email.delivery_failed",
                entityType: "MailDelivery",
                entityId: deliveryId,
                metadata: {
                    sourceModule,
                    classification,
                    senderId: resolved.sender.id,
                    provider: outcome.provider,
                    error: errorMessage,
                },
            }).catch(() => { });
        }
        throw new mail_hybrid_types_1.MailDeliveryError(`Mail delivery failed: ${errorMessage}`, outcome.requiresReauth || outcome.authExpired ? "MAIL_REAUTH_REQUIRED" : "MAIL_DELIVERY_FAILED", outcome.requiresReauth || outcome.authExpired ? 424 : 502, {
            deliveryId,
            provider: outcome.provider,
            accountStatus: outcome.accountStatus || null,
            requiresReauth: Boolean(outcome.requiresReauth),
            authExpired: Boolean(outcome.authExpired),
        });
    }
    const result = {
        success: true,
        deliveryId,
        messageId: outcome.messageId,
        status: "SENT",
        classification,
        sender: {
            id: resolved.sender.id,
            kind: resolved.sender.kind,
            email: resolved.sender.email,
            name: resolved.sender.name,
            provider: resolved.sender.provider,
            source: resolved.source,
        },
        requestedSenderId: resolved.requestedSenderId || null,
        fallbackApplied: Boolean(resolved.fallbackApplied),
        warning: resolved.warning || null,
        recipients: { to: toList, cc: ccList, bcc: bccList },
        subject,
        sourceModule,
        sourceResourceId: input.sourceResourceId || null,
    };
    await prisma_1.prisma.outboxEvent
        .update({
        where: { id: deliveryId },
        data: {
            status: "SENT",
            processedAt: new Date(),
            error: null,
            payload: {
                ...basePayload,
                status: "SENT",
                provider: outcome.provider,
                messageId: outcome.messageId || null,
                result,
            },
        },
    })
        .catch(() => { });
    if (input.tenantId) {
        await audit_service_1.AuditService.logMutation({
            tenantId: input.tenantId,
            actorId: input.userId || "SYSTEM",
            actorEmail: input.actorEmail || null,
            action: "email.delivery_sent",
            entityType: "MailDelivery",
            entityId: deliveryId,
            metadata: {
                sourceModule,
                classification,
                senderId: resolved.sender.id,
                senderSource: resolved.source,
                requestedSenderId: resolved.requestedSenderId || null,
                fallbackApplied: Boolean(resolved.fallbackApplied),
                provider: outcome.provider,
                recipientCount: toList.length + ccList.length + bccList.length,
                subject,
            },
        }).catch(() => { });
    }
    return result;
}
/**
 * Retry a previously FAILED delivery. Re-resolves the sender against current state
 * (never re-using stale authorization) and updates the same delivery record.
 */
async function retryMailDelivery(params) {
    const row = await prisma_1.prisma.outboxEvent
        .findFirst({
        where: {
            id: params.deliveryId,
            tenantId: params.tenantId,
            entityType: exports.MAIL_DELIVERY_ENTITY_TYPE,
        },
    })
        .catch(() => null);
    if (!row) {
        throw new mail_hybrid_types_1.MailDeliveryError("Delivery record not found.", "MAIL_DELIVERY_NOT_FOUND", 404);
    }
    if (row.status === "SENT") {
        throw new mail_hybrid_types_1.MailDeliveryError("This delivery has already been sent successfully.", "MAIL_ALREADY_DELIVERED", 409);
    }
    const p = parsePayload(row);
    const request = p.request;
    if (!request || (!request.html && !request.text && !request.templateId)) {
        throw new mail_hybrid_types_1.MailDeliveryError("This delivery cannot be retried because its message body was not retained.", "MAIL_RETRY_NOT_AVAILABLE", 409);
    }
    try {
        const result = await sendMail({
            tenantId: params.tenantId,
            userId: params.userId ?? row.actorId ?? null,
            actorEmail: params.actorEmail || null,
            roles: params.roles || [],
            isSuperAdmin: Boolean(params.isSuperAdmin),
            sourceModule: request.sourceModule,
            sourceResourceId: request.sourceResourceId,
            to: request.to,
            cc: request.cc,
            bcc: request.bcc,
            subject: request.subject,
            html: request.html,
            text: request.text,
            templateId: request.templateId || null,
            templateVariables: request.templateVariables || undefined,
            requestedSenderId: request.requestedSenderId || null,
            replyTo: request.replyTo || null,
            classification: request.classification || "business",
            skipSignature: Boolean(request.skipSignature),
            _reuseDeliveryId: row.id,
        });
        await prisma_1.prisma.outboxEvent
            .update({
            where: { id: row.id },
            data: { retryCount: { increment: 1 } },
        })
            .catch(() => { });
        return { ...result, deliveryId: row.id };
    }
    catch (err) {
        await prisma_1.prisma.outboxEvent
            .update({
            where: { id: row.id },
            data: { retryCount: { increment: 1 } },
        })
            .catch(() => { });
        throw err;
    }
}
