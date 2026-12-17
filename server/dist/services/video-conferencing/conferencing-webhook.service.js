"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingWebhookService = void 0;
const prisma_1 = require("../../prisma");
const zoom_webhook_service_1 = require("../zoom-webhook.service");
const conferencing_sync_service_1 = require("./conferencing-sync.service");
const conferencing_audit_service_1 = require("./conferencing-audit.service");
const token_helpers_1 = require("./token-helpers");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
class ConferencingWebhookService {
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
