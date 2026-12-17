import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { ZoomWebhookService } from "../zoom-webhook.service";
import { ConferencingSyncService } from "./conferencing-sync.service";
import { ConferencingAuditService } from "./conferencing-audit.service";
import { VideoProviderId } from "./types";
import { VIDEO_WEBHOOK_LOG_GROUP, VIDEO_WEBHOOK_LOG_KEY } from "./token-helpers";

const prisma = rawPrisma || proxiedPrisma;

export interface NormalizedWebhookInput {
  providerId: VideoProviderId;
  tenantId: string;
  eventId: string;
  eventType: string;
  externalMeetingId: string;
  status?: "live" | "completed" | "cancelled" | "scheduled";
  recordingUrl?: string;
  participantEmail?: string;
  rawSummary?: Record<string, unknown>;
}

export class ConferencingWebhookService {
  static async isDuplicateWebhookEvent(tenantId: string, eventId: string): Promise<boolean> {
    const row = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_WEBHOOK_LOG_GROUP,
        key: VIDEO_WEBHOOK_LOG_KEY,
      },
    });
    const list = Array.isArray((row?.valueJson as any)?.events) ? ((row?.valueJson as any).events as any[]) : [];
    return list.some((e) => e.eventId === eventId);
  }

  static async recordWebhookEvent(
    tenantId: string,
    event: { eventId: string; providerId: VideoProviderId; eventType: string; externalMeetingId: string },
  ) {
    const row = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VIDEO_WEBHOOK_LOG_GROUP,
        key: VIDEO_WEBHOOK_LOG_KEY,
      },
    });
    const existing = Array.isArray((row?.valueJson as any)?.events)
      ? ([...(row?.valueJson as any).events] as any[])
      : [];
    existing.push({ ...event, receivedAt: new Date().toISOString() });
    const trimmed = existing.slice(-200);
    if (row) {
      await prisma.setting.update({
        where: { id: row.id },
        data: { valueJson: { events: trimmed } as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: VIDEO_WEBHOOK_LOG_GROUP,
          key: VIDEO_WEBHOOK_LOG_KEY,
          valueType: "json",
          valueJson: { events: trimmed } as any,
        },
      });
    }
  }

  static async handleNormalizedWebhook(input: NormalizedWebhookInput) {
    if (await this.isDuplicateWebhookEvent(input.tenantId, input.eventId)) {
      return { deduplicated: true, updated: false };
    }

    await this.recordWebhookEvent(input.tenantId, {
      eventId: input.eventId,
      providerId: input.providerId,
      eventType: input.eventType,
      externalMeetingId: input.externalMeetingId,
    });

    const meetings = await ConferencingSyncService.listMeetings(input.tenantId);
    const matched = meetings.find(
      (m) =>
        m.providerId === input.providerId &&
        m.externalMeetingId === input.externalMeetingId,
    );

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
    await ConferencingSyncService.upsertMeeting(matched);

    // Sync cancelled / live state back to recruitment interview if linked
    if (matched.interviewId && (input.status === "cancelled" || input.status === "completed")) {
      const db = prisma as any;
      if (db?.jobCandidateInterview) {
        await db.jobCandidateInterview
          .updateMany({
            where: { id: matched.interviewId, tenantId: input.tenantId },
            data: { status: input.status === "cancelled" ? "cancelled" : "completed" },
          })
          .catch(() => {});
      }
    }

    await ConferencingAuditService.log({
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
    return ZoomWebhookService;
  }
}
