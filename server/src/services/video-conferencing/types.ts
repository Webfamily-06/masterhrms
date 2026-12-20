export type VideoProviderId = "zoom" | "google-meet" | "zoho-meeting" | "microsoft-teams";

export type LegacyVideoProviderId =
  | VideoProviderId
  | "zoom-meeting"
  | "zoho"
  | "zoho_meeting"
  | "google_meet"
  | "microsoft_teams"
  | "teams";

export type MeetingSourceModule =
  | "recruitment"
  | "hr_meetings"
  | "projects"
  | "crm"
  | "helpdesk"
  | "calendar"
  | "chat"
  | "training"
  | "onboarding"
  | "performance"
  | "booking"
  | "custom";

export type MeetingMode = "online" | "in_person" | "hybrid";

export interface ProviderCapabilities {
  supportsCreate: boolean;
  supportsGet: boolean;
  supportsUpdate: boolean;
  supportsCancel: boolean;
  supportsRecurrence: boolean;
  supportsExternalAttendees: boolean;
  supportsPasscode: boolean;
  supportsWaitingRoom: boolean;
  supportsAutoRecording: boolean;
  supportsHostSelection: boolean;
  supportsWebhook: boolean;
  supportsCalendarSync: boolean;
  supportsMuteOnEntry: boolean;
  oauthScopes: string[];
  webhookEvents: string[];
}

export interface ProviderHostAccount {
  id: string;
  providerId: VideoProviderId;
  email: string;
  displayName?: string | null;
  accountLabel?: string | null;
  isDefault: boolean;
  connected: boolean;
  lastVerifiedAt?: string | null;
  tokenExpiresAt?: string | null;
}

export interface ProviderConnectionStatus {
  providerId: VideoProviderId;
  oauthId: "zoom-meeting" | "google-meet" | "zoho-meeting" | "microsoft-teams";
  name: string;
  icon: string;
  platformReady: boolean;
  connected: boolean;
  readiness: "live" | "unconfigured" | "needs_reconnect";
  isSimulated: false;
  connectionMode: "platform" | "manual" | null;
  connectedAccountEmail: string | null;
  tokenExpiresAt: string | null;
  tokenExpired: boolean;
  healthStatus: "healthy" | "needs_reconnect" | "not_connected" | "platform_unconfigured";
  lastError: string | null;
  lastVerifiedAt: string | null;
  hosts: ProviderHostAccount[];
  scopes: string[];
  dataCenter?: string | null;
}

export interface ExternalAttendeeInput {
  email: string;
  name?: string;
  role?: "candidate" | "interviewer" | "external_panelist" | "client" | "vendor" | "guest" | "attendee";
  sendInvite?: boolean;
}

export interface VideoMeetingOptions {
  waitingRoom?: boolean;
  hostVideo?: boolean;
  participantVideo?: boolean;
  muteOnEntry?: boolean;
  autoRecording?: "none" | "local" | "cloud";
  joinBeforeHost?: boolean;
  passcode?: string;
  agenda?: string;
  description?: string;
  attendeeEmails?: string[];
  hostAccountId?: string;
  hostEmail?: string;
}

export interface CreateProviderMeetingInput {
  topic: string;
  description?: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  timezone: string;
  hostEmail?: string;
  hostAccountId?: string;
  options?: VideoMeetingOptions;
}

export interface UpdateProviderMeetingInput {
  externalMeetingId: string;
  topic?: string;
  description?: string;
  startIso?: string;
  endIso?: string;
  durationMinutes?: number;
  timezone?: string;
  hostEmail?: string;
  hostAccountId?: string;
  options?: VideoMeetingOptions;
}

export interface ProviderMeetingResult {
  externalMeetingId: string;
  roomCode: string;
  joinUrl: string;
  /** Security rule: never expose hostUrl to external guests or unauthorized non-host viewers */
  hostUrl?: string | null;
  passcode?: string | null;
  providerStatus?: string;
  readiness?: "live";
  isSimulated?: false;
  rawMetadata?: Record<string, unknown>;
}

export interface ProviderHealthCheckResult {
  providerId: VideoProviderId;
  healthy: boolean;
  status: ProviderConnectionStatus["healthStatus"];
  message: string;
  checkedAt: string;
  accountEmail?: string | null;
}

export interface VideoConferenceProviderDescriptor {
  id: VideoProviderId;
  conferencingId: "zoom" | "google_meet" | "zoho_meeting" | "microsoft_teams";
  oauthId: "zoom-meeting" | "google-meet" | "zoho-meeting" | "microsoft-teams";
  addonSlug: string;
  addonSlugs: string[];
  platformVendorKey: "zoom" | "google" | "zoho" | "onenote";
  name: string;
  shortName: string;
  vendor: string;
  icon: string;
  tagline: string;
  description: string;
  oauthStrategyNote: string;
  capabilities: ProviderCapabilities;
  supportedModules: Array<{
    module: MeetingSourceModule;
    label: string;
    route: string;
  }>;
}

export interface FutureProviderCatalogEntry {
  id: string;
  name: string;
  vendor: string;
  tagline: string;
  description: string;
  status: "COMING_SOON";
  plannedCapabilities: string[];
  icon: string;
}

export interface VideoConferenceProviderAdapter {
  readonly descriptor: VideoConferenceProviderDescriptor;
  getConnectionStatus(tenantId: string): Promise<ProviderConnectionStatus>;
  healthCheck(tenantId: string): Promise<ProviderHealthCheckResult>;
  disconnect(tenantId: string, actorUserId?: string | null): Promise<void>;
  refreshToken(tenantId: string, hostEmail?: string): Promise<boolean>;
  createMeeting(tenantId: string, input: CreateProviderMeetingInput): Promise<ProviderMeetingResult>;
  getMeeting(tenantId: string, externalMeetingId: string): Promise<ProviderMeetingResult | null>;
  updateMeeting(tenantId: string, input: UpdateProviderMeetingInput): Promise<ProviderMeetingResult>;
  cancelMeeting(tenantId: string, externalMeetingId: string, reason?: string): Promise<boolean>;
  getCapabilities(): ProviderCapabilities;
}

export type ExternalInviteDeliveryStatus =
  | "pending"
  | "sent"
  | "failed"
  | "accepted"
  | "declined"
  | "tentative"
  | "cancelled";

export interface ExternalInvitationRecord {
  id: string;
  meetingRecordId: string;
  email: string;
  name: string;
  role: NonNullable<ExternalAttendeeInput["role"]>;
  rsvpToken: string;
  deliveryStatus: ExternalInviteDeliveryStatus;
  rsvpStatus: "pending" | "accepted" | "declined" | "tentative";
  sentAt: string | null;
  respondedAt: string | null;
  lastError: string | null;
  retryCount: number;
}

export interface CanonicalVideoMeetingRecord {
  id: string;
  tenantId: string;
  title: string;
  description?: string | null;
  sourceModule: MeetingSourceModule;
  sourceRecordId?: string | null;
  sourceSubType?: string | null; // e.g., sprint_planning, kickoff, technical_round, discovery_call
  projectId?: string | null;
  crmEntityType?: "lead" | "deal" | "contact" | "customer" | null;
  crmEntityId?: string | null;
  ticketId?: string | null;
  interviewId?: string | null;
  hrMeetingId?: string | null;
  calendarEventId?: string | null;
  zoomMeetingRecordId?: string | null;
  mode: MeetingMode;
  providerId: VideoProviderId | null;
  externalMeetingId: string | null;
  roomCode: string | null;
  joinUrl: string | null;
  /** Redacted for unauthorized viewers and NEVER sent to external guests */
  hostUrl?: string | null;
  passcode?: string | null;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  timezone: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
  syncStatus: "synced" | "pending_sync" | "sync_failed" | "not_applicable";
  syncError?: string | null;
  createdByUserId: string;
  hostUserId?: string | null;
  hostEmail?: string | null;
  hostName?: string | null;
  internalEmployeeIds: string[];
  externalInvitations: ExternalInvitationRecord[];
  options: VideoMeetingOptions;
  idempotencyKey?: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string | null;
  cancelReason?: string | null;
}

export class VideoConferenceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly providerId?: VideoProviderId | string | null;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    options?: {
      providerId?: VideoProviderId | string | null;
      retryable?: boolean;
      details?: Record<string, unknown>;
    },
  ) {
    super(message);
    this.name = "VideoConferenceError";
    this.code = code;
    this.statusCode = statusCode;
    this.providerId = options?.providerId ?? null;
    this.retryable = Boolean(options?.retryable);
    this.details = options?.details;
  }
}

const PROVIDER_ID_MAP: Record<string, VideoProviderId> = {
  zoom: "zoom",
  "zoom-meeting": "zoom",
  zoom_meeting: "zoom",
  "google-meet": "google-meet",
  google_meet: "google-meet",
  googlemeet: "google-meet",
  zoho: "zoho-meeting",
  "zoho-meeting": "zoho-meeting",
  zoho_meeting: "zoho-meeting",
  "microsoft-teams": "microsoft-teams",
  microsoft_teams: "microsoft-teams",
  teams: "microsoft-teams",
};

export function normalizeVideoProviderId(raw?: string | null): VideoProviderId | null {
  if (!raw) return null;
  const cleaned = String(raw).toLowerCase().trim();
  return PROVIDER_ID_MAP[cleaned] || null;
}
