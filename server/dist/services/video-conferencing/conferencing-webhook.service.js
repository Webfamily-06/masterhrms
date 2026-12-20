"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingWebhookService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const zoom_webhook_service_1 = require("../zoom-webhook.service");
const conferencing_sync_service_1 = require("./conferencing-sync.service");
const conferencing_audit_service_1 = require("./conferencing-audit.service");
const token_helpers_1 = require("./token-helpers");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const PROVIDER_WEBHOOK_ENV_MAP = {
    "google-meet": ["GOOGLE_MEET_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
    "microsoft-teams": ["MICROSOFT_TEAMS_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
    "zoho-meeting": ["ZOHO_MEETING_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
};
function timingSafeStrEqual(a, b) {
    if (!a || !b)
        return false;
    const ba = Buffer.from(a, "utf8");
    const bb = Buffer.from(b, "utf8");
    if (ba.length !== bb.length)
        return false;
    return crypto_1.default.timingSafeEqual(ba, bb);
}
class ConferencingWebhookService {
    /**
     * Fail-closed webhook authenticity verifier for non-Zoom normalized webhooks
     * (google-meet, microsoft-teams, zoho-meeting).
     */
    static async verifyNormalizedWebhookRequest(params) {
        const { providerId, tenantId, rawBody, headers, body } = params;
        // Resolve configured webhook secret: tenant-specific setting first, then provider/global env
        let secret = "";
        try {
            const settingRow = await prisma.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "video_conferencing_webhooks",
                    key: `${providerId}.webhook_secret`,
                },
                select: { valueJson: true },
            });
            const jsonSecret = typeof settingRow?.valueJson === "string"
                ? settingRow.valueJson
                : settingRow?.valueJson?.secret || settingRow?.valueJson?.webhookSecret;
            if (typeof jsonSecret === "string" && jsonSecret.trim()) {
                secret = jsonSecret.trim();
            }
        }
        catch {
            // Ignore DB lookup errors and fall back to env
        }
        if (!secret) {
            for (const envKey of PROVIDER_WEBHOOK_ENV_MAP[providerId] || []) {
                const val = String(process.env[envKey] || "").trim();
                if (val) {
                    secret = val;
                    break;
                }
            }
        }
        // FAIL CLOSED: If no webhook secret is configured, reject all incoming unsigned webhooks
        if (!secret) {
            return {
                ok: false,
                status: 503,
                code: "WEBHOOK_SECRET_NOT_CONFIGURED",
                error: `Webhook verification secret is not configured for ${providerId}.`,
            };
        }
        const getHeader = (name) => {
            const raw = headers[name.toLowerCase()];
            if (Array.isArray(raw))
                return String(raw[0] || "").trim();
            return typeof raw === "string" ? raw.trim() : "";
        };
        // 1. Check HMAC-SHA256 signature headers
        const sigHeader = getHeader("x-webhook-signature") ||
            getHeader("x-hub-signature-256") ||
            getHeader("x-zoho-signature") ||
            getHeader("x-teams-signature");
        if (sigHeader) {
            const normalizedSig = sigHeader.startsWith("sha256=") ? sigHeader.slice(7) : sigHeader;
            const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""), "utf8");
            const expectedHex = crypto_1.default.createHmac("sha256", secret).update(bodyBuf).digest("hex");
            const expectedB64 = crypto_1.default.createHmac("sha256", secret).update(bodyBuf).digest("base64");
            if (timingSafeStrEqual(normalizedSig, expectedHex) || timingSafeStrEqual(normalizedSig, expectedB64)) {
                return { ok: true };
            }
            return {
                ok: false,
                status: 401,
                code: "INVALID_WEBHOOK_SIGNATURE",
                error: "Invalid webhook cryptographic signature.",
            };
        }
        // 2. Check provider-native channel / clientState secret headers
        const channelToken = getHeader("x-goog-channel-token") ||
            getHeader("x-teams-webhook-secret") ||
            getHeader("x-zoho-webhook-secret") ||
            getHeader("x-webhook-secret") ||
            (providerId === "microsoft-teams" && typeof body?.clientState === "string" ? body.clientState.trim() : "");
        if (channelToken && timingSafeStrEqual(channelToken, secret)) {
            return { ok: true };
        }
        return {
            ok: false,
            status: 401,
            code: "INVALID_WEBHOOK_SIGNATURE",
            error: "Missing or invalid webhook signature/secret.",
        };
    }
    static async isDuplicateWebhookEvent(tenantId, eventId) {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_WEBHOOK_LOG_GROUP,
                key: token_helpers_1.VIDEO_WEBHOOK_LOG_KEY,
            },
        });
        const list = Array.isArray(row?.valueJson?.events) ? (row?.valueJson).events : [];
        return list.some((e) => e.eventId === eventId);
    }
    static async recordWebhookEvent(tenantId, event) {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_WEBHOOK_LOG_GROUP,
                key: token_helpers_1.VIDEO_WEBHOOK_LOG_KEY,
            },
        });
        const existing = Array.isArray(row?.valueJson?.events)
            ? [...(row?.valueJson).events]
            : [];
        existing.push({ ...event, receivedAt: new Date().toISOString() });
        const trimmed = existing.slice(-200);
        if (row) {
            await prisma.setting.update({
                where: { id: row.id },
                data: { valueJson: { events: trimmed } },
            });
        }
        else {
            await prisma.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: token_helpers_1.VIDEO_WEBHOOK_LOG_GROUP,
                    key: token_helpers_1.VIDEO_WEBHOOK_LOG_KEY,
                    valueType: "json",
                    valueJson: { events: trimmed },
                },
            });
        }
    }
    static async handleNormalizedWebhook(input) {
        if (await this.isDuplicateWebhookEvent(input.tenantId, input.eventId)) {
            return { deduplicated: true, updated: false };
        }
        await this.recordWebhookEvent(input.tenantId, {
            eventId: input.eventId,
            providerId: input.providerId,
            eventType: input.eventType,
            externalMeetingId: input.externalMeetingId,
        });
        const meetings = await conferencing_sync_service_1.ConferencingSyncService.listMeetings(input.tenantId);
        const matched = meetings.find((m) => m.providerId === input.providerId &&
            m.externalMeetingId === input.externalMeetingId);
        if (!matched) {
            return { deduplicated: false, updated: false };
        }
        if (input.status) {
            matched.status = input.status;
        }
        if (input.recordingUrl) {
            matched.options = {
                ...matched.options,
                description: `${matched.options?.description || ""}\nRecording: ${input.recordingUrl}`.trim(),
            };
        }
        matched.updatedAt = new Date().toISOString();
        await conferencing_sync_service_1.ConferencingSyncService.upsertMeeting(matched);
        // Sync cancelled / live state back to recruitment interview if linked
        if (matched.interviewId && (input.status === "cancelled" || input.status === "completed")) {
            const db = prisma;
            if (db?.jobCandidateInterview) {
                await db.jobCandidateInterview
                    .updateMany({
                    where: { id: matched.interviewId, tenantId: input.tenantId },
                    data: { status: input.status === "cancelled" ? "cancelled" : "completed" },
                })
                    .catch(() => { });
            }
        }
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: input.tenantId,
            action: "VIDEO_MEETING_WEBHOOK_SYNCED",
            entityType: "video_conference_meeting",
            entityId: matched.id,
            providerId: input.providerId,
            metadata: { eventId: input.eventId, eventType: input.eventType, status: input.status || null },
        });
        return { deduplicated: false, updated: true, meetingId: matched.id };
    }
    static getZoomWebhookService() {
        return zoom_webhook_service_1.ZoomWebhookService;
    }
}
exports.ConferencingWebhookService = ConferencingWebhookService;
