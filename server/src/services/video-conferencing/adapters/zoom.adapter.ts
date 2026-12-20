import { ZoomMeetingApiService } from "../../zoom-meeting-api.service";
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

export const ZOOM_CAPABILITIES: ProviderCapabilities = {
  supportsCreate: true,
  supportsGet: true,
  supportsUpdate: true,
  supportsCancel: true,
  supportsRecurrence: true,
  supportsExternalAttendees: true,
  supportsPasscode: true,
  supportsWaitingRoom: true,
  supportsAutoRecording: true,
  supportsHostSelection: true,
  supportsWebhook: true,
  supportsCalendarSync: true,
  supportsMuteOnEntry: true,
  oauthScopes: ["meeting:write", "meeting:read", "user:read"],
  webhookEvents: [
    "meeting.started",
    "meeting.ended",
    "meeting.participant_joined",
    "meeting.participant_left",
    "recording.completed",
  ],
};

export const ZOOM_DESCRIPTOR: VideoConferenceProviderDescriptor = {
  id: "zoom",
  conferencingId: "zoom",
  oauthId: "zoom-meeting",
  addonSlug: "zoom",
  addonSlugs: ["zoom", "zoom-meeting"],
  platformVendorKey: "zoom",
  name: "Zoom Meeting",
  shortName: "Zoom",
  vendor: "Zoom Video Communications",
  icon: "/addons-icons/ZoomMeeting.png",
  tagline: "Enterprise Zoom Meetings with passcodes, waiting rooms, host controls, and live webhooks.",
  description:
    "Schedule, reschedule, cancel, and track live Zoom meetings across Recruitment Interviews, HR Meetings, Projects, CRM, Helpdesk, and Calendar.",
  oauthStrategyNote: "Zoom OAuth 2.0 or Tenant Server-to-Server OAuth with HMAC-SHA256 webhook verification.",
  capabilities: ZOOM_CAPABILITIES,
  supportedModules: DEFAULT_SUPPORTED_MODULES,
};

function formatZoomStartIso(iso: string): string {
  // Zoom expects YYYY-MM-DDTHH:mm:ss when timezone is specified cleanly
  return iso.replace(/\.\d{3}Z$/, "").replace(/Z$/, "").slice(0, 19);
}

export class ZoomProviderAdapter implements VideoConferenceProviderAdapter {
  readonly descriptor = ZOOM_DESCRIPTOR;

  getCapabilities(): ProviderCapabilities {
    return ZOOM_CAPABILITIES;
  }

  async getConnectionStatus(tenantId: string): Promise<ProviderConnectionStatus> {
    return buildProviderConnectionStatus(tenantId, this.descriptor);
  }

  async healthCheck(tenantId: string): Promise<ProviderHealthCheckResult> {
    const checkedAt = new Date().toISOString();
    try {
      const { token, hostEmail } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
      const { data } = await providerFetchJson({
        providerId: "zoom",
        url: "https://api.zoom.us/v2/users/me",
        init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
        operation: "health check",
      });
      return {
        providerId: "zoom",
        healthy: true,
        status: "healthy",
        message: "Zoom connection verified successfully.",
        checkedAt,
        accountEmail: data?.email || hostEmail || null,
      };
    } catch (err: any) {
      return {
        providerId: "zoom",
        healthy: false,
        status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
        message: err?.message || "Zoom connection check failed.",
        checkedAt,
      };
    }
  }

  async disconnect(tenantId: string, actorUserId?: string | null): Promise<void> {
    await ConferencingTokenService.disconnectProvider(tenantId, "zoom", actorUserId);
  }

  async refreshToken(tenantId: string): Promise<boolean> {
    await ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
    return true;
  }

  async createMeeting(tenantId: string, input: CreateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const hostTarget = input.hostEmail ? encodeURIComponent(input.hostEmail) : "me";
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoom");

    const opts = input.options || {};
    const passcode = opts.passcode?.trim().slice(0, 10) || undefined;
    const payload = {
      topic: input.topic.slice(0, 200),
      type: 2,
      start_time: formatZoomStartIso(input.startIso),
      duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)),
      timezone: input.timezone || "UTC",
      ...(passcode ? { password: passcode } : {}),
      ...(input.description || opts.description
        ? { agenda: String(input.description || opts.description).slice(0, 2000) }
        : {}),
      settings: {
        host_video: opts.hostVideo ?? true,
        participant_video: opts.participantVideo ?? true,
        join_before_host: opts.joinBeforeHost ?? false,
        waiting_room: opts.waitingRoom ?? true,
        mute_upon_entry: opts.muteOnEntry ?? false,
        ...(opts.autoRecording && opts.autoRecording !== "none"
          ? { auto_recording: opts.autoRecording }
          : {}),
      },
    };

    const { data } = await providerFetchJson({
      providerId: "zoom",
      url: `https://api.zoom.us/v2/users/${hostTarget}/meetings`,
      init: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
      operation: "create meeting",
    });

    if (!data?.id || !data?.join_url) {
      throw new VideoConferenceError(
        "PROVIDER_API_ERROR",
        "Zoom returned an incomplete meeting payload without ID or join_url.",
        502,
        { providerId: "zoom", retryable: true },
      );
    }

    const meetingId = String(data.id);
    const digits = meetingId.replace(/\D/g, "");
    return {
      externalMeetingId: meetingId,
      roomCode:
        digits.length >= 10
          ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
          : meetingId,
      joinUrl: String(data.join_url),
      hostUrl: String(data.start_url || data.join_url),
      passcode: data.password ? String(data.password) : passcode || null,
      providerStatus: String(data.status || "waiting"),
      readiness: "live",
      isSimulated: false,
      rawMetadata: { hostId: data.host_id, hostEmail: data.host_email },
    };
  }

  async getMeeting(tenantId: string, externalMeetingId: string): Promise<ProviderMeetingResult | null> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
    const { ok, status, data } = await providerFetchJson({
      providerId: "zoom",
      url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(externalMeetingId)}`,
      init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
      operation: "get meeting",
      allow404: true,
    });
    if (!ok || status === 404 || !data?.id) return null;
    const meetingId = String(data.id);
    const digits = meetingId.replace(/\D/g, "");
    return {
      externalMeetingId: meetingId,
      roomCode: digits.length >= 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : meetingId,
      joinUrl: String(data.join_url || `https://zoom.us/j/${meetingId}`),
      hostUrl: data.start_url ? String(data.start_url) : null,
      passcode: data.password ? String(data.password) : null,
      providerStatus: String(data.status || "waiting"),
      readiness: "live",
      isSimulated: false,
    };
  }

  async updateMeeting(tenantId: string, input: UpdateProviderMeetingInput): Promise<ProviderMeetingResult> {
    const { token } = await ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
    const opts = input.options || {};
    const patchBody: Record<string, any> = {
      ...(input.topic ? { topic: input.topic.slice(0, 200) } : {}),
      ...(input.startIso
        ? {
            start_time: formatZoomStartIso(input.startIso),
            timezone: input.timezone || "UTC",
          }
        : {}),
      ...(input.durationMinutes !== undefined
        ? { duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)) }
        : {}),
      ...(opts.passcode ? { password: opts.passcode.trim().slice(0, 10) } : {}),
      ...(input.description !== undefined ? { agenda: String(input.description || "").slice(0, 2000) } : {}),
    };

    if (Object.keys(patchBody).length > 0) {
      await providerFetchJson({
        providerId: "zoom",
        url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(input.externalMeetingId)}`,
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
    }

    const updated = await this.getMeeting(tenantId, input.externalMeetingId);
    if (!updated) {
      return {
        externalMeetingId: input.externalMeetingId,
        roomCode: input.externalMeetingId,
        joinUrl: "",
        providerStatus: "updated",
        readiness: "live",
        isSimulated: false,
      };
    }
    return updated;
  }

  async cancelMeeting(tenantId: string, externalMeetingId: string): Promise<boolean> {
    try {
      const ok = await ZoomMeetingApiService.deleteZoomApiMeeting(tenantId, externalMeetingId);
      if (!ok) {
        await providerFetchJson({
          providerId: "zoom",
          url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(externalMeetingId)}`,
          init: {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${(await ConferencingTokenService.getValidAccessToken(tenantId, "zoom")).token}`,
            },
          },
          operation: "cancel meeting",
          allow404: true,
        });
      }
      return true;
    } catch (err: any) {
      if (err instanceof VideoConferenceError) throw err;
      throw new VideoConferenceError(
        "PROVIDER_API_ERROR",
        err?.message || "Failed to cancel Zoom meeting.",
        err?.statusCode || 502,
        { providerId: "zoom", retryable: true },
      );
    }
  }
}
