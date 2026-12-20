import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { ZoomWebhookService } from "../zoom-webhook.service";
import { ConferencingSyncService } from "./conferencing-sync.service";
import { ConferencingAuditService } from "./conferencing-audit.service";
import { VideoProviderId } from "./types";
import { VIDEO_WEBHOOK_LOG_GROUP, VIDEO_WEBHOOK_LOG_KEY } from "./token-helpers";

const prisma = rawPrisma || proxiedPrisma;

const PROVIDER_WEBHOOK_ENV_MAP: Record<Exclude<VideoProviderId, "zoom">, string[]> = {
  "google-meet": ["GOOGLE_MEET_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
  "microsoft-teams": ["MICROSOFT_TEAMS_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
  "zoho-meeting": ["ZOHO_MEETING_WEBHOOK_SECRET", "VIDEO_CONFERENCING_WEBHOOK_SECRET"],
};

function timingSafeStrEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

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
  /**
   * Fail-closed webhook authenticity verifier for non-Zoom normalized webhooks
   * (google-meet, microsoft-teams, zoho-meeting).
   */
  static async verifyNormalizedWebhookRequest(params: {
    providerId: Exclude<VideoProviderId, "zoom">;
    tenantId: string;
    rawBody: Buffer | string;
    headers: Record<string, string | string[] | undefined>;
    body?: Record<string, any>;
  }): Promise<{ ok: boolean; status?: number; code?: string; error?: string }> {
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
      const jsonSecret =
        typeof settingRow?.valueJson === "string"
          ? settingRow.valueJson
          : (settingRow?.valueJson as any)?.secret || (settingRow?.valueJson as any)?.webhookSecret;
      if (typeof jsonSecret === "string" && jsonSecret.trim()) {
        secret = jsonSecret.trim();
      }
    } catch {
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

    const getHeader = (name: string): string => {
      const raw = headers[name.toLowerCase()];
      if (Array.isArray(raw)) return String(raw[0] || "").trim();
      return typeof raw === "string" ? raw.trim() : "";
    };

    // 1. Check HMAC-SHA256 signature headers
    const sigHeader =
      getHeader("x-webhook-signature") ||
      getHeader("x-hub-signature-256") ||
      getHeader("x-zoho-signature") ||
      getHeader("x-teams-signature");
    if (sigHeader) {
      const normalizedSig = sigHeader.startsWith("sha256=") ? sigHeader.slice(7) : sigHeader;
      const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""), "utf8");
      const expectedHex = crypto.createHmac("sha256", secret).update(bodyBuf).digest("hex");
      const expectedB64 = crypto.createHmac("sha256", secret).update(bodyBuf).digest("base64");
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
    const channelToken =
      getHeader("x-goog-channel-token") ||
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
