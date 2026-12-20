import { ConferencingTokenService } from "../conferencing-token.service";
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

export const MICROSOFT_TEAMS_CAPABILITIES: ProviderCapabilities = {
  supportsCreate: true,
  supportsGet: true,
  supportsUpdate: true,
  supportsCancel: true,
  supportsRecurrence: false,
  supportsExternalAttendees: true,
  supportsPasscode: false,
  supportsWaitingRoom: true,
  supportsAutoRecording: true,
  supportsHostSelection: false,
  supportsWebhook: true,
  supportsCalendarSync: true,
  supportsMuteOnEntry: false,
  oauthScopes: ["OnlineMeetings.ReadWrite", "Calendars.ReadWrite", "User.Read", "offline_access"],
  webhookEvents: ["communications/callRecords", "me/onlineMeetings"],
};

export const MICROSOFT_TEAMS_DESCRIPTOR: VideoConferenceProviderDescriptor = {
  id: "microsoft-teams",
  conferencingId: "microsoft_teams",
  oauthId: "microsoft-teams",
  addonSlug: "microsoft-teams",
  addonSlugs: ["microsoft-teams", "teams"],
  platformVendorKey: "onenote",
  name: "Microsoft Teams",
  shortName: "Teams",
  vendor: "Microsoft 365",
  icon: "/addons-icons/MicrosoftTeams.svg",
  tagline: "Microsoft Graph online Teams meetings with lobby controls, auto-recording, and calendar sync.",
  description:
    "Create, reschedule, and cancel Microsoft Teams online meetings via Microsoft Graph v1.0 across interviews, HR reviews, projects, and customer calls.",
  oauthStrategyNote:
    "Microsoft Identity v2.0 + Graph `/me/onlineMeetings` (`OnlineMeetings.ReadWrite`) with optional Outlook Calendar event invites and lobby bypass settings.",
  capabilities: MICROSOFT_TEAMS_CAPABILITIES,
  supportedModules: DEFAULT_SUPPORTED_MODULES,
};

export class MicrosoftTeamsProviderAdapter implements VideoConferenceProviderAdapter {
  readonly descriptor = MICROSOFT_TEAMS_DESCRIPTOR;

  getCapabilities(): ProviderCapabilities {
    return MICROSOFT_TEAMS_CAPABILITIES;
  }

  async getConnectionStatus(tenantId: string): Promise<ProviderConnectionStatus> {
    return buildProviderConnectionStatus(tenantId, this.descriptor);
  }

  async healthCheck(tenantId: string): Promise<ProviderHealthCheckResult> {
    const checkedAt = new Date().toISOString();
    try {
      const { token, hostEmail } = await ConferencingTokenService.getValidAccessToken(
        tenantId,
        "microsoft-teams",
      );
      const { data } = await providerFetchJson({
        providerId: "microsoft-teams",
        url: "https://graph.microsoft.com/v1.0/me",
        init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
        operation: "health check",
      });
      return {
        providerId: "microsoft-teams",
        healthy: true,
        status: "healthy",
        message: "Microsoft Teams Graph connection verified.",
        checkedAt,
        accountEmail: data?.mail || data?.userPrincipalName || hostEmail || null,
      };
    } catch (err: any) {
      return {
        providerId: "microsoft-teams",
        healthy: false,
        status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
        message: err?.message || "Microsoft Teams health check failed.",
        checkedAt,
      };
    }
  }

  async disconnect(tenantId: string, actorUserId?: string | null): Promise<void> {
    await ConferencingTokenService.disconnectProvider(tenantId, "microsoft-teams", actorUserId);
  }

  async refreshToken(tenantId: string): Promise<boolean> {
    await ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
    return true;
  }

  async createMeeting(tenantId: string, input: CreateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
    const opts = input.options || {};

    const { data } = await providerFetchJson({
      providerId: "microsoft-teams",
      url: "https://graph.microsoft.com/v1.0/me/onlineMeetings",
      init: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          subject: input.topic,
          startDateTime: input.startIso,
          endDateTime: input.endIso,
          ...(opts.waitingRoom !== undefined
            ? {
                lobbyBypassSettings: {
                  scope: opts.waitingRoom ? "organizer" : "everyone",
                  isDialInBypassEnabled: !opts.waitingRoom,
                },
              }
            : {}),
          ...(opts.autoRecording && opts.autoRecording !== "none" ? { recordAutomatically: true } : {}),
        }),
      },
      operation: "create meeting",
    });

    const joinUrl = data?.joinWebUrl || data?.joinUrl;
    if (!joinUrl || !data?.id) {
      throw new VideoConferenceError(
        "PROVIDER_API_ERROR",
        "Microsoft Graph returned an incomplete onlineMeeting response without id or joinWebUrl.",
        502,
        { providerId: "microsoft-teams", retryable: true },
      );
    }

    return {
      externalMeetingId: String(data.id),
      roomCode: String(data.videoTeleconferenceId || data.id).slice(0, 24) || "teams-meeting",
      joinUrl: String(joinUrl),
      hostUrl: String(joinUrl),
      providerStatus: "scheduled",
      readiness: "live",
      isSimulated: false,
      rawMetadata: { onlineMeetingId: data.id },
    };
  }

  async getMeeting(tenantId: string, externalMeetingId: string): Promise<ProviderMeetingResult | null> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
    const { ok, status, data } = await providerFetchJson({
      providerId: "microsoft-teams",
      url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(externalMeetingId)}`,
      init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
      operation: "get meeting",
      allow404: true,
    });
    if (!ok || status === 404 || !data?.id) return null;
    const joinUrl = data?.joinWebUrl || data?.joinUrl || "";
    return {
      externalMeetingId: String(data.id),
      roomCode: String(data.videoTeleconferenceId || data.id).slice(0, 24),
      joinUrl: String(joinUrl),
      hostUrl: joinUrl ? String(joinUrl) : null,
      providerStatus: "scheduled",
      readiness: "live",
      isSimulated: false,
    };
  }

  async updateMeeting(tenantId: string, input: UpdateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
    const opts = input.options || {};
    const patchBody: Record<string, any> = {
      ...(input.topic ? { subject: input.topic } : {}),
      ...(input.startIso ? { startDateTime: input.startIso } : {}),
      ...(input.endIso ? { endDateTime: input.endIso } : {}),
      ...(opts.waitingRoom !== undefined
        ? {
            lobbyBypassSettings: {
              scope: opts.waitingRoom ? "organizer" : "everyone",
              isDialInBypassEnabled: !opts.waitingRoom,
            },
          }
        : {}),
      ...(opts.autoRecording !== undefined
        ? { recordAutomatically: opts.autoRecording !== "none" }
        : {}),
    };

    const { data } = await providerFetchJson({
      providerId: "microsoft-teams",
      url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(input.externalMeetingId)}`,
      init: {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patchBody),
      },
      operation: "update meeting",
    });

    const joinUrl = data?.joinWebUrl || data?.joinUrl || "";
    return {
      externalMeetingId: String(data?.id || input.externalMeetingId),
      roomCode: String(data?.videoTeleconferenceId || input.externalMeetingId).slice(0, 24),
      joinUrl: String(joinUrl),
      hostUrl: joinUrl ? String(joinUrl) : null,
      providerStatus: "updated",
      readiness: "live",
      isSimulated: false,
    };
  }

  async cancelMeeting(tenantId: string, externalMeetingId: string): Promise<boolean> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
    await providerFetchJson({
      providerId: "microsoft-teams",
      url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(externalMeetingId)}`,
      init: { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
      operation: "cancel meeting",
      allow404: true,
    });
    return true;
  }
}
