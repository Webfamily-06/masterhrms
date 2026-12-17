"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingSyncService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const calendar_feed_helpers_1 = require("../../lib/calendar-feed-helpers");
const types_1 = require("./types");
const token_helpers_1 = require("./token-helpers");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
class ConferencingSyncService {
    static async listMeetings(tenantId) {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_MEETINGS_STORE_GROUP,
                key: token_helpers_1.VIDEO_MEETINGS_STORE_KEY,
            },
        });
        const raw = row?.valueJson?.meetings;
        return Array.isArray(raw) ? raw : [];
    }
    static async saveMeetings(tenantId, meetings) {
        const existing = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_MEETINGS_STORE_GROUP,
                key: token_helpers_1.VIDEO_MEETINGS_STORE_KEY,
            },
        });
        const trimmed = meetings.slice(-1000);
        if (existing) {
            await prisma.setting.update({
                where: { id: existing.id },
                data: { valueJson: { meetings: trimmed, updatedAt: new Date().toISOString() } },
            });
        }
        else {
            await prisma.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: token_helpers_1.VIDEO_MEETINGS_STORE_GROUP,
                    key: token_helpers_1.VIDEO_MEETINGS_STORE_KEY,
                    valueType: "json",
                    valueJson: { meetings: trimmed, updatedAt: new Date().toISOString() },
                },
            });
        }
    }
    static async findById(tenantId, meetingId) {
        const all = await this.listMeetings(tenantId);
        return (all.find((m) => m.id === meetingId ||
            m.hrMeetingId === meetingId ||
            m.interviewId === meetingId ||
            m.externalMeetingId === meetingId) || null);
    }
    static async findByIdempotencyKey(tenantId, idempotencyKey) {
        if (!idempotencyKey)
            return null;
        const all = await this.listMeetings(tenantId);
        return all.find((m) => m.idempotencyKey === idempotencyKey) || null;
    }
    static async findByRsvpToken(tenantId, rsvpToken) {
        const all = await this.listMeetings(tenantId);
        for (const m of all) {
            const idx = m.externalInvitations.findIndex((i) => i.rsvpToken === rsvpToken);
            if (idx >= 0)
                return { meeting: m, invitationIndex: idx };
        }
        return null;
    }
    static async upsertMeeting(record) {
        const all = await this.listMeetings(record.tenantId);
        const idx = all.findIndex((m) => m.id === record.id);
        if (idx >= 0)
            all[idx] = record;
        else
            all.push(record);
        await this.saveMeetings(record.tenantId, all);
        return record;
    }
    static async syncToCalendarEvent(params) {
        const { meeting } = params;
        const db = prisma;
        if (!db?.calendarEvent)
            return null;
        const categoryByModule = {
            recruitment: "INTERVIEW",
            hr_meetings: "MEETING",
            projects: "MEETING",
            crm: "MEETING",
            helpdesk: "MEETING",
            training: "TRAINING",
            onboarding: "MEETING",
            performance: "MEETING",
            calendar: "MEETING",
            chat: "MEETING",
            booking: "MEETING",
            custom: "MEETING",
        };
        try {
            const payload = {
                tenantId: meeting.tenantId,
                userId: meeting.createdByUserId,
                title: meeting.title,
                description: meeting.description || null,
                startDate: new Date(meeting.startIso),
                endDate: new Date(meeting.endIso),
                timezone: meeting.timezone || "UTC",
                location: meeting.joinUrl || (meeting.mode === "in_person" ? "Workspace" : null),
                meetingLink: meeting.joinUrl || null,
                category: categoryByModule[meeting.sourceModule] || "MEETING",
                status: meeting.status === "cancelled" ? "CANCELLED" : "CONFIRMED",
                sourceDomain: meeting.sourceModule,
                sourceId: meeting.sourceRecordId || meeting.id,
            };
            let calId = meeting.calendarEventId || null;
            if (calId) {
                await db.calendarEvent.updateMany({
                    where: { id: calId, tenantId: meeting.tenantId },
                    data: payload,
                });
            }
            else {
                const created = await db.calendarEvent.create({ data: payload });
                calId = created?.id || null;
            }
            (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId: meeting.tenantId,
                event: meeting.status === "cancelled"
                    ? "calendar:event:deleted"
                    : meeting.calendarEventId
                        ? "calendar:event:updated"
                        : "calendar:event:created",
                payload: {
                    eventId: calId || meeting.id,
                    sourceModule: meeting.sourceModule,
                    title: meeting.title,
                },
                targetUserIds: Array.from(new Set([meeting.createdByUserId, ...(params.userIds || [])])),
            });
            return calId;
        }
        catch {
            return meeting.calendarEventId || null;
        }
    }
    static async listRetryJobs(tenantId) {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_RETRY_QUEUE_GROUP,
                key: token_helpers_1.VIDEO_RETRY_QUEUE_KEY,
            },
        });
        const raw = row?.valueJson?.jobs;
        return Array.isArray(raw) ? raw : [];
    }
    static async saveRetryJobs(tenantId, jobs) {
        const existing = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: token_helpers_1.VIDEO_RETRY_QUEUE_GROUP,
                key: token_helpers_1.VIDEO_RETRY_QUEUE_KEY,
            },
        });
        const trimmed = jobs.slice(-300);
        if (existing) {
            await prisma.setting.update({
                where: { id: existing.id },
                data: { valueJson: { jobs: trimmed, updatedAt: new Date().toISOString() } },
            });
        }
        else {
            await prisma.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: token_helpers_1.VIDEO_RETRY_QUEUE_GROUP,
                    key: token_helpers_1.VIDEO_RETRY_QUEUE_KEY,
                    valueType: "json",
                    valueJson: { jobs: trimmed, updatedAt: new Date().toISOString() },
                },
            });
        }
    }
    static async enqueueRetryJob(params) {
        const jobs = await this.listRetryJobs(params.tenantId);
        const existing = jobs.find((j) => j.meetingRecordId === params.meetingRecordId &&
            j.operation === params.operation &&
            j.status === "queued");
        const now = new Date();
        if (existing) {
            existing.attempts += 1;
            existing.lastError = params.error;
            existing.updatedAt = now.toISOString();
            if (existing.attempts >= existing.maxAttempts) {
                existing.status = "dead_letter";
            }
            else {
                const delayMs = Math.min(3600_000, Math.pow(2, existing.attempts) * 30_000);
                existing.nextAttemptAt = new Date(now.getTime() + delayMs).toISOString();
            }
            await this.saveRetryJobs(params.tenantId, jobs);
            return existing;
        }
        const created = {
            id: `vcjob-${crypto_1.default.randomUUID()}`,
            tenantId: params.tenantId,
            meetingRecordId: params.meetingRecordId,
            operation: params.operation,
            providerId: params.providerId,
            payload: params.payload,
            attempts: 1,
            maxAttempts: 5,
            nextAttemptAt: new Date(now.getTime() + 60_000).toISOString(),
            lastError: params.error,
            status: "queued",
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
        };
        jobs.push(created);
        await this.saveRetryJobs(params.tenantId, jobs);
        return created;
    }
    static assertValidScheduleRange(startIso, durationMinutes) {
        const startDate = new Date(startIso);
        if (Number.isNaN(startDate.getTime())) {
            throw new types_1.VideoConferenceError("INVALID_TIME_RANGE", "startIso must be a valid ISO timestamp.", 400);
        }
        const cleanDuration = Number(durationMinutes);
        if (!Number.isFinite(cleanDuration) || cleanDuration < 5 || cleanDuration > 1440) {
            throw new types_1.VideoConferenceError("INVALID_TIME_RANGE", "durationMinutes must be between 5 and 1440 minutes.", 400);
        }
        const endDate = new Date(startDate.getTime() + cleanDuration * 60_000);
        return { startDate, endDate, durationMinutes: cleanDuration };
    }
}
exports.ConferencingSyncService = ConferencingSyncService;
