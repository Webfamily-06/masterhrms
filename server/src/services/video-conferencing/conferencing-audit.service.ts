import { AuditService } from "../audit.service";
import { VideoProviderId } from "./types";

const REDACTED_KEYS = new Set([
  "accessToken",
  "refreshToken",
  "accessTokenEnc",
  "refreshTokenEnc",
  "clientSecret",
  "clientSecretEnc",
  "hostUrl",
  "startUrl",
  "passcode",
  "authorization",
]);

function sanitizeAuditPayload(input: unknown): unknown {
  if (!input || typeof input !== "object") return input;
  if (Array.isArray(input)) return input.map(sanitizeAuditPayload);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k) || k.toLowerCase().includes("secret") || k.toLowerCase().includes("token")) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object") {
      out[k] = sanitizeAuditPayload(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class ConferencingAuditService {
  static async log(params: {
    tenantId: string;
    actorId?: string | null;
    actorEmail?: string | null;
    action:
      | "CONFERENCING_PROVIDER_CONNECTED"
      | "CONFERENCING_PROVIDER_DISCONNECTED"
      | "CONFERENCING_HOST_ADDED"
      | "CONFERENCING_HOST_REMOVED"
      | "VIDEO_MEETING_CREATED"
      | "VIDEO_MEETING_RESCHEDULED"
      | "VIDEO_MEETING_CANCELLED"
      | "VIDEO_MEETING_INVITES_SENT"
      | "VIDEO_MEETING_RSVP_UPDATED"
      | "VIDEO_MEETING_WEBHOOK_SYNCED"
      | "VIDEO_MEETING_ACCESS_DENIED"
      | "VIDEO_MEETING_PROVIDER_FAILED";
    entityType: string;
    entityId: string;
    providerId?: VideoProviderId | string | null;
    before?: unknown;
    after?: unknown;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  }) {
    return AuditService.logMutation({
      tenantId: params.tenantId,
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      oldState: sanitizeAuditPayload(params.before),
      newState: sanitizeAuditPayload(params.after),
      metadata: sanitizeAuditPayload({
        providerId: params.providerId ?? null,
        ...(params.metadata || {}),
      }),
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    });
  }
}
