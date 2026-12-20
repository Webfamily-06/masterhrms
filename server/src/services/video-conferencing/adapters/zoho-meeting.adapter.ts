import { ConferencingTokenService, sanitizeZohoDataCenter } from "../conferencing-token.service";
import {
  CreateProviderMeetingInput,
  ProviderCapabilities,
  ProviderConnectionStatus,
  ProviderHealthCheckResult,
  ProviderMeetingResult,
  UpdateProviderMeetingInput,
  VideoConferenceError,
  VideoConferenceProviderAdapter,
  VideoConferenceProviderDescriptor,
} from "../types";
import {
  DEFAULT_SUPPORTED_MODULES,
  buildProviderConnectionStatus,
  providerFetchJson,
} from "./adapter-utils";

export const ZOHO_MEETING_CAPABILITIES: ProviderCapabilities = {
  supportsCreate: true,
  supportsGet: true,
  supportsUpdate: true,
  supportsCancel: true,
  supportsRecurrence: false,
  supportsExternalAttendees: true,
  supportsPasscode: true,
  supportsWaitingRoom: false,
  supportsAutoRecording: false,
  supportsHostSelection: false,
  supportsWebhook: false,
  supportsCalendarSync: false,
  supportsMuteOnEntry: false,
  oauthScopes: ["ZohoMeeting.meeting.ALL", "ZohoMeeting.user.READ"],
  webhookEvents: [],
};

export const ZOHO_MEETING_DESCRIPTOR: VideoConferenceProviderDescriptor = {
  id: "zoho-meeting",
  conferencingId: "zoho_meeting",
  oauthId: "zoho-meeting",
  addonSlug: "zoho",
  addonSlugs: ["zoho", "zoho-meeting"],
  platformVendorKey: "zoho",
  name: "Zoho Meeting",
  shortName: "Zoho Meeting",
  vendor: "Zoho Corporation",
  icon: "/addons-icons/ZohoMeeting.png",
  tagline: "Multi-region Zoho Meeting sessions (.com / .in / .eu / .com.au / .jp) for business calls.",
  description:
    "Provision regional Zoho Meeting sessions directly across interviews, HR reviews, projects, and CRM client demos with encrypted OAuth refresh.",
  oauthStrategyNote: "Zoho Accounts multi-DC OAuth v2 with org discovery (`user.json`) and regional session lifecycle APIs.",
  capabilities: ZOHO_MEETING_CAPABILITIES,
  supportedModules: DEFAULT_SUPPORTED_MODULES,
};

async function resolveZohoOrgUser(token: string, dc: string) {
  const { data } = await providerFetchJson({
    providerId: "zoho-meeting",
    url: `https://meeting.zoho.${dc}/api/v2/user.json`,
    init: { method: "GET", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
    operation: "resolve user organization",
  });
  const zsoid = data?.userDetails?.zsoid;
  const zuid = data?.userDetails?.zuid;
  const email = data?.userDetails?.email || null;
  if (!zsoid) {
    throw new VideoConferenceError(
      "PROVIDER_API_ERROR",
      "Zoho Meeting user lookup succeeded without organization identifier (zsoid).",
      502,
      { providerId: "zoho-meeting", retryable: true },
    );
  }
  return { zsoid: String(zsoid), zuid, email };
}

export class ZohoMeetingProviderAdapter implements VideoConferenceProviderAdapter {
  readonly descriptor = ZOHO_MEETING_DESCRIPTOR;

  getCapabilities(): ProviderCapabilities {
    return ZOHO_MEETING_CAPABILITIES;
  }

  async getConnectionStatus(tenantId: string): Promise<ProviderConnectionStatus> {
    return buildProviderConnectionStatus(tenantId, this.descriptor);
  }

  async healthCheck(tenantId: string): Promise<ProviderHealthCheckResult> {
    const checkedAt = new Date().toISOString();
    try {
      const { token, dataCenter } = await ConferencingTokenService.getValidAccessToken(
        tenantId,
        "zoho-meeting",
      );
      const dc = sanitizeZohoDataCenter(dataCenter);
      const user = await resolveZohoOrgUser(token, dc);
      return {
        providerId: "zoho-meeting",
        healthy: true,
        status: "healthy",
        message: `Zoho Meeting (.${dc}) connection verified.`,
        checkedAt,
        accountEmail: user.email,
      };
    } catch (err: any) {
      return {
        providerId: "zoho-meeting",
        healthy: false,
        status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
        message: err?.message || "Zoho Meeting health check failed.",
        checkedAt,
      };
    }
  }

  async disconnect(tenantId: string, actorUserId?: string | null): Promise<void> {
    await ConferencingTokenService.disconnectProvider(tenantId, "zoho-meeting", actorUserId);
  }

  async refreshToken(tenantId: string): Promise<boolean> {
    await ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
    return true;
  }

  async createMeeting(tenantId: string, input: CreateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const { token, dataCenter } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
    const dc = sanitizeZohoDataCenter(dataCenter);
    const { zsoid, zuid } = await resolveZohoOrgUser(token, dc);

    const participantEmails = (input.options?.attendeeEmails || [])
      .map((e) => String(e || "").trim())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      .map((email) => ({ email }));

    const { data } = await providerFetchJson({
      providerId: "zoho-meeting",
      url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions.json`,
      init: {
        method: "POST",
        headers: {
          Authorization: `Zoho-oauthtoken ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session: {
            topic: input.topic,
            agenda: input.description || input.options?.description || input.topic,
            presenter: zuid,
            startTime: input.startIso,
            duration: Math.max(15, Number(input.durationMinutes) || 60) * 60_000,
            timezone: input.timezone || "UTC",
            ...(participantEmails.length > 0 ? { participants: participantEmails } : {}),
          },
        }),
      },
      operation: "create session",
    });

    const session = data?.session || data;
    const joinUrl = session?.joinLink;
    const meetingKey = String(session?.meetingKey || session?.sessionKey || "");
    if (!joinUrl || !meetingKey) {
      throw new VideoConferenceError(
        "PROVIDER_API_ERROR",
        "Zoho Meeting returned an incomplete session response without joinLink or meetingKey.",
        502,
        { providerId: "zoho-meeting", retryable: true },
      );
    }

    return {
      externalMeetingId: meetingKey,
      roomCode: meetingKey,
      joinUrl: String(joinUrl),
      hostUrl: String(session?.startLink || joinUrl),
      passcode: session?.pwd ? String(session.pwd) : null,
      providerStatus: "scheduled",
      readiness: "live",
      isSimulated: false,
      rawMetadata: { zsoid, dc },
    };
  }

  async getMeeting(tenantId: string, externalMeetingId: string): Promise<ProviderMeetingResult | null> {
    const { token, dataCenter } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
    const dc = sanitizeZohoDataCenter(dataCenter);
    const { zsoid } = await resolveZohoOrgUser(token, dc);

    const { ok, status, data } = await providerFetchJson({
      providerId: "zoho-meeting",
      url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(externalMeetingId)}.json`,
      init: { method: "GET", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
      operation: "get session",
      allow404: true,
    });
    if (!ok || status === 404 || !data) return null;
    const session = data?.session || data;
    if (!session?.joinLink && !session?.meetingKey) return null;
    const key = String(session.meetingKey || externalMeetingId);
    return {
      externalMeetingId: key,
      roomCode: key,
      joinUrl: String(session.joinLink || ""),
      hostUrl: session.startLink ? String(session.startLink) : null,
      providerStatus: String(session.status || "scheduled"),
      readiness: "live",
      isSimulated: false,
    };
  }

  async updateMeeting(tenantId: string, input: UpdateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const { token, dataCenter } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
    const dc = sanitizeZohoDataCenter(dataCenter);
    const { zsoid, zuid } = await resolveZohoOrgUser(token, dc);

    const sessionPatch: Record<string, any> = {
      presenter: zuid,
      ...(input.topic ? { topic: input.topic } : {}),
      ...(input.description !== undefined ? { agenda: input.description } : {}),
      ...(input.startIso ? { startTime: input.startIso, timezone: input.timezone || "UTC" } : {}),
      ...(input.durationMinutes !== undefined
        ? { duration: Math.max(15, Number(input.durationMinutes) || 60) * 60_000 }
        : {}),
    };

    const { data } = await providerFetchJson({
      providerId: "zoho-meeting",
      url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(input.externalMeetingId)}.json`,
      init: {
        method: "PUT",
        headers: {
          Authorization: `Zoho-oauthtoken ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ session: sessionPatch }),
      },
      operation: "update session",
    });

    const session = data?.session || data;
    const key = String(session?.meetingKey || input.externalMeetingId);
    return {
      externalMeetingId: key,
      roomCode: key,
      joinUrl: String(session?.joinLink || ""),
      hostUrl: session?.startLink ? String(session.startLink) : null,
      providerStatus: "updated",
      readiness: "live",
      isSimulated: false,
    };
  }

  async cancelMeeting(tenantId: string, externalMeetingId: string): Promise<boolean> {
    const { token, dataCenter } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
    const dc = sanitizeZohoDataCenter(dataCenter);
    const { zsoid } = await resolveZohoOrgUser(token, dc);

    await providerFetchJson({
      providerId: "zoho-meeting",
      url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(externalMeetingId)}.json`,
      init: { method: "DELETE", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
      operation: "cancel session",
      allow404: true,
    });
    return true;
  }
}
