import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { emitCalendarRealtime } from "../../lib/calendar-feed-helpers";
import {
  CanonicalVideoMeetingRecord,
  VideoConferenceError,
  VideoProviderId,
} from "./types";
import {
  VIDEO_MEETINGS_STORE_GROUP,
  VIDEO_MEETINGS_STORE_KEY,
  VIDEO_RETRY_QUEUE_GROUP,
  VIDEO_RETRY_QUEUE_KEY,
} from "./token-helpers";

const prisma = rawPrisma || proxiedPrisma;

export interface ConferencingRetryJob {
  id: string;
  tenantId: string;
  meetingRecordId: string;
  operation: "create" | "update" | "cancel" | "send_invites" | "calendar_sync";
  providerId: VideoProviderId | null;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  status: "queued" | "completed" | "dead_letter";
  createdAt: string;
  updatedAt: string;
}

export class ConferencingSyncService {
  static async listMeetings(tenantId: string): Promise<CanonicalVideoMeetingRecord[]> {
    const row = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_MEETINGS_STORE_GROUP,
        key: VIDEO_MEETINGS_STORE_KEY,
      },
    });
    const raw = (row?.valueJson as any)?.meetings;
    return Array.isArray(raw) ? (raw as CanonicalVideoMeetingRecord[]) : [];
  }

  static async saveMeetings(
    tenantId: string,
    meetings: CanonicalVideoMeetingRecord[],
  ): Promise<void> {
    const existing = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_MEETINGS_STORE_GROUP,
        key: VIDEO_MEETINGS_STORE_KEY,
      },
    });

    const trimmed = meetings.slice(-1000);
    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: { meetings: trimmed, updatedAt: new Date().toISOString() } as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: VIDEO_MEETINGS_STORE_GROUP,
          key: VIDEO_MEETINGS_STORE_KEY,
          valueType: "json",
          valueJson: { meetings: trimmed, updatedAt: new Date().toISOString() } as any,
        },
      });
    }
  }

  static async findById(tenantId: string, meetingId: string): Promise<CanonicalVideoMeetingRecord | null> {
    const all = await this.listMeetings(tenantId);
    return (
      all.find(
        (m) =>
          m.id === meetingId ||
          m.hrMeetingId === meetingId ||
          m.interviewId === meetingId ||
          m.externalMeetingId === meetingId,
      ) || null
    );
  }

  static async findByIdempotencyKey(
    tenantId: string,
    idempotencyKey?: string | null,
  ): Promise<CanonicalVideoMeetingRecord | null> {
    if (!idempotencyKey) return null;
    const all = await this.listMeetings(tenantId);
    return all.find((m) => m.idempotencyKey === idempotencyKey) || null;
  }

  static async findByRsvpToken(
    tenantId: string,
    rsvpToken: string,
  ): Promise<{ meeting: CanonicalVideoMeetingRecord; invitationIndex: number } | null> {
    const all = await this.listMeetings(tenantId);
    for (const m of all) {
      const idx = m.externalInvitations.findIndex((i) => i.rsvpToken === rsvpToken);
      if (idx >= 0) return { meeting: m, invitationIndex: idx };
    }
    return null;
  }

  static async upsertMeeting(record: CanonicalVideoMeetingRecord): Promise<CanonicalVideoMeetingRecord> {
    const all = await this.listMeetings(record.tenantId);
    const idx = all.findIndex((m) => m.id === record.id);
    if (idx >= 0) all[idx] = record;
    else all.push(record);
    await this.saveMeetings(record.tenantId, all);
    return record;
  }

  static async syncToCalendarEvent(params: {
    meeting: CanonicalVideoMeetingRecord;
    userIds?: string[];
  }): Promise<string | null> {
    const { meeting } = params;
    const db = prisma as any;
    if (!db?.calendarEvent) return null;

    const categoryByModule: Record<string, string> = {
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
      } else {
        const created = await db.calendarEvent.create({ data: payload });
        calId = created?.id || null;
      }

      emitCalendarRealtime({
        tenantId: meeting.tenantId,
        event:
          meeting.status === "cancelled"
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
    } catch {
      return meeting.calendarEventId || null;
    }
  }

  static async listRetryJobs(tenantId: string): Promise<ConferencingRetryJob[]> {
    const row = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_RETRY_QUEUE_GROUP,
        key: VIDEO_RETRY_QUEUE_KEY,
      },
    });
    const raw = (row?.valueJson as any)?.jobs;
    return Array.isArray(raw) ? (raw as ConferencingRetryJob[]) : [];
  }

  static async saveRetryJobs(tenantId: string, jobs: ConferencingRetryJob[]): Promise<void> {
    const existing = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_RETRY_QUEUE_GROUP,
        key: VIDEO_RETRY_QUEUE_KEY,
      },
    });
    const trimmed = jobs.slice(-300);
    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: { jobs: trimmed, updatedAt: new Date().toISOString() } as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: VIDEO_RETRY_QUEUE_GROUP,
          key: VIDEO_RETRY_QUEUE_KEY,
          valueType: "json",
          valueJson: { jobs: trimmed, updatedAt: new Date().toISOString() } as any,
        },
      });
    }
  }

  static async enqueueRetryJob(params: {
    tenantId: string;
    meetingRecordId: string;
    operation: ConferencingRetryJob["operation"];
    providerId: VideoProviderId | null;
    payload: Record<string, unknown>;
    error: string;
  }): Promise<ConferencingRetryJob> {
    const jobs = await this.listRetryJobs(params.tenantId);
    const existing = jobs.find(
      (j) =>
        j.meetingRecordId === params.meetingRecordId &&
        j.operation === params.operation &&
        j.status === "queued",
    );

    const now = new Date();
    if (existing) {
      existing.attempts += 1;
      existing.lastError = params.error;
      existing.updatedAt = now.toISOString();
      if (existing.attempts >= existing.maxAttempts) {
        existing.status = "dead_letter";
      } else {
        const delayMs = Math.min(3600_000, Math.pow(2, existing.attempts) * 30_000);
        existing.nextAttemptAt = new Date(now.getTime() + delayMs).toISOString();
      }
      await this.saveRetryJobs(params.tenantId, jobs);
      return existing;
    }

    const created: ConferencingRetryJob = {
      id: `vcjob-${crypto.randomUUID()}`,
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

  static assertValidScheduleRange(startIso: string, durationMinutes: number): {
    startDate: Date;
    endDate: Date;
    durationMinutes: number;
  } {
    const startDate = new Date(startIso);
    if (Number.isNaN(startDate.getTime())) {
      throw new VideoConferenceError("INVALID_TIME_RANGE", "startIso must be a valid ISO timestamp.", 400);
    }
    const cleanDuration = Number(durationMinutes);
    if (!Number.isFinite(cleanDuration) || cleanDuration < 5 || cleanDuration > 1440) {
      throw new VideoConferenceError(
        "INVALID_TIME_RANGE",
        "durationMinutes must be between 5 and 1440 minutes.",
        400,
      );
    }
    const endDate = new Date(startDate.getTime() + cleanDuration * 60_000);
    return { startDate, endDate, durationMinutes: cleanDuration };
  }
}
