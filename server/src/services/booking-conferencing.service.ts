import crypto from "crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { getTenantContext, getTenantDb } from "../context/tenant-context";
import { CalendarExportService } from "./calendar-export.service";
import { CalendarConflictService } from "./calendar-conflict.service";
import { NotificationService } from "./notification.service";
import { MeetingOAuthBridgeService, type MeetingOptionsInput } from "./meeting-oauth-bridge.service";
import { getConferencingFetchTransport } from "./video-conferencing/adapters/adapter-utils";
import "./video-conferencing/adapters";
import { VideoConferenceProviderRegistry } from "./video-conferencing/provider-registry";
import { emitCalendarRealtime } from "../lib/calendar-feed-helpers";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  isValidIanaTimezone,
  resolveEffectiveTimezone,
  zonedWallClockToUtcIso,
} from "../lib/calendar-timezone";

const bookingTxStorage = new AsyncLocalStorage<any>();

export { isValidIanaTimezone, zonedWallClockToUtcIso };
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  type DnsLookupFn,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";

/**
 * MASTERHRMS — Appointment / Bookings Slot Engine & Unified 4-Provider Video Conferencing Hub
 *
 * Consolidates Zoom Meeting, Zoho Meeting, Microsoft Teams, and Google Meet into:
 *  1. Unified 4-Provider Video Conferencing Hub with AES-256-GCM tenant-bound
 *     CredentialVaultService secret encryption, strictly masked reads, SSRF
 *     egress validation on webhook URLs, OAuth live room creation, and RFC-5545 `.ics` invite generation.
 *  2. Timezone-safe Appointment / Booking Slot Engine with weekday availability
 *     windows, before/after buffer enforcement, daily capacity caps, HTTP 409
 *     double-booking locks, hashed cancellation tokens, and immediate slot
 *     release upon cancellation.
 */

function getDb(tenantId?: string) {
  const activeTx = bookingTxStorage.getStore();
  if (activeTx) {
    return activeTx;
  }
  const activeTenantId = getTenantContext()?.tenantId;
  if (activeTenantId && (!tenantId || activeTenantId === tenantId)) {
    return getTenantDb() as any;
  }
  return rawPrisma || proxiedPrisma;
}

export const BOOKING_CONFERENCING_SETTING_GROUP = "booking_conferencing";
export const CONFERENCING_PROVIDERS_SETTING_KEY = "conferencing_providers";
export const BOOKING_TYPES_SETTING_KEY = "booking_types";
export const BOOKING_APPOINTMENTS_SETTING_KEY = "booking_appointments";

// ─── Video Conferencing Provider Catalog (4 OAuth Providers + Live Jitsi) ────

export const VIDEO_CONFERENCING_PROVIDER_IDS = [
  "zoom",
  "zoho_meeting",
  "microsoft_teams",
  "google_meet",
  "jitsi",
] as const;

export type VideoConferencingProviderId = (typeof VIDEO_CONFERENCING_PROVIDER_IDS)[number];

export type VideoConferencingAuthType =
  | "oauth_s2s"
  | "oauth2"
  | "custom_server_jwt"
  | "api_token"
  | "api_key";

export interface VideoConferencingFieldDefinition {
  key: string;
  label: string;
  type: "text" | "password" | "url" | "email" | "select";
  required: boolean;
  secret: boolean;
  isCustomUrl?: boolean;
  defaultValue?: string;
  options?: readonly string[];
  placeholder?: string;
}

export interface VideoConferencingProviderDefinition {
  id: VideoConferencingProviderId;
  name: string;
  description: string;
  authType: VideoConferencingAuthType;
  supportsPasscode: boolean;
  supportsCustomServerUrl: boolean;
  fields: readonly VideoConferencingFieldDefinition[];
}

const ZOHO_DATA_CENTERS = ["com", "eu", "in", "com.au", "jp", "ca", "sa", "com.cn"] as const;
const DEFAULT_JITSI_SERVER_URL = "https://meet.jit.si";

export const VIDEO_CONFERENCING_PROVIDERS: readonly VideoConferencingProviderDefinition[] = [
  {
    id: "zoom",
    name: "Zoom Meetings",
    description: "Zoom OAuth & Server-to-Server meetings with passcode and host join links.",
    authType: "oauth_s2s",
    supportsPasscode: true,
    supportsCustomServerUrl: false,
    fields: [
      { key: "accountId", label: "Account ID (S2S optional)", type: "text", required: false, secret: false },
      { key: "clientId", label: "Client ID", type: "text", required: true, secret: false },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
      { key: "webhookSecret", label: "Webhook Secret Token", type: "password", required: false, secret: true },
    ],
  },
  {
    id: "zoho_meeting",
    name: "Zoho Meeting",
    description: "Zoho Meeting regional rooms with OAuth credentials and data center routing.",
    authType: "oauth2",
    supportsPasscode: true,
    supportsCustomServerUrl: false,
    fields: [
      { key: "clientId", label: "Client ID", type: "text", required: true, secret: false },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
      { key: "orgId", label: "Organization ID", type: "text", required: false, secret: false },
      {
        key: "dataCenter",
        label: "Data Center",
        type: "select",
        required: false,
        secret: false,
        defaultValue: "com",
        options: ZOHO_DATA_CENTERS,
      },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
    ],
  },
  {
    id: "microsoft_teams",
    name: "Microsoft Teams",
    description: "Microsoft Teams Online Meetings provisioned through Microsoft Entra ID & Graph API.",
    authType: "oauth2",
    supportsPasscode: false,
    supportsCustomServerUrl: false,
    fields: [
      { key: "clientId", label: "Application (Client) ID", type: "text", required: true, secret: false },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
      { key: "azureTenantId", label: "Azure Tenant ID", type: "text", required: false, secret: false, defaultValue: "common" },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
    ],
  },
  {
    id: "google_meet",
    name: "Google Meet",
    description: "Google Workspace Calendar & Meet conference room provisioning.",
    authType: "oauth2",
    supportsPasscode: false,
    supportsCustomServerUrl: false,
    fields: [
      { key: "clientId", label: "OAuth Client ID", type: "text", required: true, secret: false },
      { key: "clientSecret", label: "OAuth Client Secret", type: "password", required: true, secret: true },
      { key: "calendarId", label: "Calendar ID", type: "text", required: false, secret: false, defaultValue: "primary" },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
    ],
  },
  {
    id: "jitsi",
    name: "Jitsi Meet",
    description: "Built-in instant live Jitsi Meet rooms (meet.jit.si or SSRF-validated custom server).",
    authType: "custom_server_jwt",
    supportsPasscode: true,
    supportsCustomServerUrl: true,
    fields: [
      {
        key: "serverUrl",
        label: "Jitsi Server URL",
        type: "url",
        required: true,
        secret: false,
        isCustomUrl: true,
        defaultValue: DEFAULT_JITSI_SERVER_URL,
        placeholder: DEFAULT_JITSI_SERVER_URL,
      },
      { key: "appId", label: "JWT App ID (optional)", type: "text", required: false, secret: false },
      { key: "jwtSecret", label: "JWT Secret (optional)", type: "password", required: false, secret: true },
    ],
  },
] as const;

export const VIDEO_CONFERENCING_PROVIDER_MAP: Readonly<
  Record<VideoConferencingProviderId, VideoConferencingProviderDefinition>
> = Object.freeze(
  VIDEO_CONFERENCING_PROVIDERS.reduce((acc, def) => {
    acc[def.id] = def;
    return acc;
  }, {} as Record<VideoConferencingProviderId, VideoConferencingProviderDefinition>)
);

// ─── Error Type ───────────────────────────────────────────────────────────────

export type BookingConferencingErrorCode =
  | "INVALID_TENANT"
  | "INVALID_INPUT"
  | "INVALID_PROVIDER"
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_NOT_CONNECTED"
  | "ACCOUNT_NOT_CONNECTED"
  | "PROVIDER_API_ERROR"
  | "INVALID_TIMEZONE"
  | "INVALID_DATE"
  | "INVALID_TIME"
  | "BOOKING_TYPE_NOT_FOUND"
  | "BOOKING_NOT_FOUND"
  | "DUPLICATE_SLUG"
  | "DUPLICATE_BOOKING"
  | "SLOT_OUTSIDE_AVAILABILITY"
  | "SLOT_IN_PAST"
  | "SLOT_ALREADY_BOOKED"
  | "HOST_CALENDAR_CONFLICT";

export class BookingConferencingError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly code: BookingConferencingErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: BookingConferencingErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "BookingConferencingError";
    this.code = code;
    this.statusCode = statusCode;
    this.status = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, BookingConferencingError.prototype);
  }
}

// ─── Domain Types ─────────────────────────────────────────────────────────────

export interface StoredProviderConfig {
  providerId: VideoConferencingProviderId;
  enabled: boolean;
  config: Record<string, string>;
  encryptedSecrets: string | null;
  secretKeys: string[];
  updatedAt: string;
  updatedBy: string | null;
}

export interface SaveProviderConfigInput {
  enabled?: boolean;
  config?: Record<string, unknown>;
  secrets?: Record<string, unknown>;
  clearSecrets?: string[];
  [key: string]: unknown;
}

export interface MaskedVideoProviderView {
  id: VideoConferencingProviderId;
  name: string;
  description: string;
  authType: VideoConferencingAuthType;
  supportsPasscode: boolean;
  supportsCustomServerUrl: boolean;
  fields: readonly VideoConferencingFieldDefinition[];
  configured: boolean;
  enabled: boolean;
  oauthConnected: boolean;
  readiness: "live" | "unconfigured";
  isSimulated: false;
  config: Record<string, string>;
  maskedSecrets: Record<string, string>;
  hasSecrets: Record<string, boolean>;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface ProvisionMeetingRoomInput {
  providerId: VideoConferencingProviderId | string;
  title: string;
  startIso: string;
  durationMinutes: number;
  hostEmail?: string;
  hostName?: string;
  passcodeProtected?: boolean;
  passcode?: string;
  referenceId?: string;
  meetingOptions?: MeetingOptionsInput;
}

export interface ProvisionedMeetingRoom {
  providerId: VideoConferencingProviderId;
  providerName: string;
  providerConfigured: boolean;
  isSimulated: false;
  readiness: "live";
  externalMeetingId?: string | null;
  title: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  joinUrl: string;
  hostUrl: string;
  roomCode: string;
  passcode: string | null;
  ics: string;
}

export interface AvailabilityWindow {
  start: string; // HH:mm
  end: string; // HH:mm
}

export type WeekdayKey = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type WeeklyAvailability = Record<WeekdayKey, AvailabilityWindow[]>;
export type WeeklyAvailabilityInput = Partial<Record<WeekdayKey | string, AvailabilityWindow[]>>;

export interface BookingTypeRecord {
  id: string;
  tenantId: string;
  slug: string;
  title: string;
  description: string;
  hostUserId?: string | null;
  hostName: string;
  hostEmail: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  maxBookingsPerDay: number;
  conferenceProvider: VideoConferencingProviderId | null;
  weeklyAvailability: WeeklyAvailability;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicBookingTypeView {
  id: string;
  slug: string;
  title: string;
  description: string;
  hostName: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  maxBookingsPerDay: number;
  conferenceProvider: VideoConferencingProviderId | null;
  weeklyAvailability: WeeklyAvailability;
  isActive: boolean;
}

export interface SaveBookingTypeInput {
  id?: string;
  slug?: string;
  title: string;
  description?: string;
  hostUserId?: string | null;
  hostName: string;
  hostEmail?: string;
  timezone?: string;
  durationMinutes?: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  maxBookingsPerDay?: number;
  conferenceProvider?: VideoConferencingProviderId | string | null;
  weeklyAvailability?: WeeklyAvailabilityInput;
  isActive?: boolean;
}

export interface AvailableSlot {
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
}

export interface ComputeAvailableSlotsResult {
  bookingTypeId: string;
  slug: string;
  dateYmd: string;
  weekday: WeekdayKey;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  maxBookingsPerDay: number;
  confirmedCount: number;
  dailyLimitReached: boolean;
  remainingCapacity: number | null;
  slots: AvailableSlot[];
}

export type BookingAppointmentStatus = "confirmed" | "cancelled";

export interface StoredBookingAppointment {
  id: string;
  tenantId: string;
  bookingTypeId: string;
  bookingTypeSlug: string;
  bookingTypeTitle: string;
  hostUserId?: string | null;
  linkedEventId?: string | null;
  dateYmd: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  timezone: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  inviteeName: string;
  inviteeEmail: string;
  notes: string;
  status: BookingAppointmentStatus;
  conferenceProvider: VideoConferencingProviderId | null;
  joinUrl: string | null;
  roomCode: string | null;
  passcode: string | null;
  cancelTokenHash: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BookingAppointmentView = Omit<StoredBookingAppointment, "cancelTokenHash">;

export interface BookAppointmentInput {
  dateYmd: string;
  startTime: string;
  inviteeName: string;
  inviteeEmail: string;
  notes?: string;
}

export interface BookAppointmentResult {
  booking: BookingAppointmentView;
  joinUrl: string | null;
  roomCode: string | null;
  passcode: string | null;
  cancelToken: string;
  ics: string;
}

export interface ListBookingsFilters {
  status?: BookingAppointmentStatus | "all";
  dateYmd?: string;
  bookingTypeId?: string;
  bookingTypeSlug?: string;
}

export interface CancelAppointmentResult {
  booking: BookingAppointmentView;
  alreadyCancelled: boolean;
  slotReleased: boolean;
}

// ─── Storage Abstraction (Prisma Setting + Injectable In-Memory Store) ────────

export interface BookingConferencingStore {
  getProviderConfigs(tenantId: string): Promise<Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>>;
  saveProviderConfigs(
    tenantId: string,
    configs: Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>,
    updatedBy?: string | null
  ): Promise<void>;
  getBookingTypes(tenantId: string): Promise<BookingTypeRecord[]>;
  saveBookingTypes(tenantId: string, types: BookingTypeRecord[], updatedBy?: string | null): Promise<void>;
  getBookingTypeBySlug?(tenantId: string, slug: string, activeOnly?: boolean): Promise<BookingTypeRecord | null>;
  upsertBookingType?(tenantId: string, record: BookingTypeRecord, updatedBy?: string | null): Promise<BookingTypeRecord>;
  deleteBookingType?(
    tenantId: string,
    idOrSlug: string,
    updatedBy?: string | null
  ): Promise<{ deleted: true; id: string; slug: string } | null>;
  getAppointments(tenantId: string): Promise<StoredBookingAppointment[]>;
  saveAppointments(
    tenantId: string,
    appointments: StoredBookingAppointment[],
    updatedBy?: string | null
  ): Promise<void>;
  listAppointments?(tenantId: string, filters?: ListBookingsFilters): Promise<StoredBookingAppointment[]>;
  createAppointment?(
    tenantId: string,
    record: StoredBookingAppointment,
    meta: { hostUserId: string; linkedEventId?: string | null }
  ): Promise<StoredBookingAppointment>;
  findAppointmentByIdOrToken?(
    tenantId: string,
    idOrToken: string,
    tokenHash: string,
    tokenOnly: boolean
  ): Promise<StoredBookingAppointment | null>;
  updateAppointmentStatus?(
    tenantId: string,
    appointmentId: string,
    data: {
      status: BookingAppointmentStatus;
      cancelledAt: string | null;
      cancellationReason: string | null;
    },
    updatedBy?: string | null
  ): Promise<StoredBookingAppointment>;
  linkAppointmentEvent?(tenantId: string, appointmentId: string, linkedEventId: string): Promise<void>;
  getTenantTimezone?(tenantId: string): Promise<string | null>;
  withTenantTransaction?<T>(tenantId: string, fn: () => Promise<T>): Promise<T>;
  checkHostCalendarConflict?(params: {
    tenantId: string;
    bookingType: BookingTypeRecord;
    windowStart: Date;
    windowEnd: Date;
  }): Promise<{ hasConflict: boolean; reason?: string; hostUserId?: string | null }>;
  onAppointmentConfirmed?(params: {
    tenantId: string;
    bookingType: BookingTypeRecord;
    appointment: StoredBookingAppointment;
    hostUserId?: string | null;
  }): Promise<void>;
  onAppointmentCancelled?(params: {
    tenantId: string;
    appointment: StoredBookingAppointment;
  }): Promise<void>;
  resolveTenantBySlugOrId?(identifier: string): Promise<string | null>;
  findTenantZoomCandidates?(
    accountId?: string
  ): Promise<Array<{ tenantId: string; stored: StoredProviderConfig }>>;
  getSettingJson?<T>(tenantId: string, key: string, fallback: T): Promise<T>;
  saveSettingJson?(
    tenantId: string,
    key: string,
    valueJson: unknown,
    isSecret?: boolean,
    updatedBy?: string | null
  ): Promise<void>;
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

export class InMemoryBookingConferencingStore implements BookingConferencingStore {
  private providers = new Map<string, Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>>();
  private bookingTypes = new Map<string, BookingTypeRecord[]>();
  private appointments = new Map<string, StoredBookingAppointment[]>();
  private tenantTimezones = new Map<string, string>();
  private tenantSlugs = new Map<string, string>();
  private customSettings = new Map<string, Map<string, unknown>>();

  setTenantTimezone(tenantId: string, timezone: string) {
    this.tenantTimezones.set(tenantId, timezone);
  }

  setTenantSlug(tenantId: string, slug: string) {
    this.tenantSlugs.set(slug.trim().toLowerCase(), tenantId);
  }

  async getTenantTimezone(tenantId: string) {
    return this.tenantTimezones.get(tenantId) || null;
  }

  async getProviderConfigs(tenantId: string) {
    return deepClone(this.providers.get(tenantId) || {});
  }

  async saveProviderConfigs(
    tenantId: string,
    configs: Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>
  ) {
    this.providers.set(tenantId, deepClone(configs));
  }

  async getBookingTypes(tenantId: string) {
    return deepClone(this.bookingTypes.get(tenantId) || []);
  }

  async saveBookingTypes(tenantId: string, types: BookingTypeRecord[]) {
    this.bookingTypes.set(tenantId, deepClone(types));
  }

  async getAppointments(tenantId: string) {
    return deepClone(this.appointments.get(tenantId) || []);
  }

  async saveAppointments(tenantId: string, appointments: StoredBookingAppointment[]) {
    this.appointments.set(tenantId, deepClone(appointments));
  }

  /** Inspection helper for tests verifying encrypted storage at rest. */
  getRawProviderConfigs(tenantId: string) {
    return deepClone(this.providers.get(tenantId) || {});
  }

  async resolveTenantBySlugOrId(identifier: string): Promise<string | null> {
    const clean = String(identifier || "").trim();
    if (!clean) return null;
    if (this.providers.has(clean) || this.customSettings.has(clean)) {
      return clean;
    }
    return this.tenantSlugs.get(clean.toLowerCase()) || null;
  }

  async findTenantZoomCandidates(
    accountId?: string
  ): Promise<Array<{ tenantId: string; stored: StoredProviderConfig }>> {
    const cleanAccountId = String(accountId || "").trim();
    const out: Array<{ tenantId: string; stored: StoredProviderConfig }> = [];
    for (const [tenantId, cfgMap] of this.providers.entries()) {
      const zoom = cfgMap?.zoom;
      if (!zoom) continue;
      const storedAcct = String(zoom.config?.accountId || "").trim();
      if (cleanAccountId && storedAcct !== cleanAccountId) continue;
      out.push({ tenantId, stored: deepClone(zoom) });
    }
    return out;
  }

  async getSettingJson<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const map = this.customSettings.get(tenantId);
    if (!map || !map.has(key)) return deepClone(fallback);
    return deepClone(map.get(key) as T);
  }

  async saveSettingJson(
    tenantId: string,
    key: string,
    valueJson: unknown
  ): Promise<void> {
    let map = this.customSettings.get(tenantId);
    if (!map) {
      map = new Map<string, unknown>();
      this.customSettings.set(tenantId, map);
    }
    map.set(key, deepClone(valueJson));
  }

  clear() {
    this.providers.clear();
    this.bookingTypes.clear();
    this.appointments.clear();
    this.tenantSlugs.clear();
    this.customSettings.clear();
  }
}

export function isPrismaUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as any).code;
  if (code === "P2002") return true;
  const causeCode = (err as any).cause?.code ?? (err as any).meta?.code;
  if (causeCode === "23505") return true;
  return false;
}

function isMissingRelationalTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as any).code;
  return code === "P2021" || code === "P2022";
}

function resolveAppointmentHostKey(
  bookingType: BookingTypeRecord,
  resolvedHostUserId?: string | null
): string {
  const candidate =
    (typeof resolvedHostUserId === "string" && resolvedHostUserId.trim()) ||
    (typeof bookingType.hostUserId === "string" && bookingType.hostUserId.trim()) ||
    (typeof bookingType.createdBy === "string" && bookingType.createdBy.trim()) ||
    "";
  if (candidate) return candidate.slice(0, 64);
  const email = typeof bookingType.hostEmail === "string" ? bookingType.hostEmail.trim().toLowerCase() : "";
  if (email) {
    const emailKey = `email:${email}`;
    return emailKey.length <= 64
      ? emailKey
      : `email:${crypto.createHash("sha256").update(email).digest("hex").slice(0, 48)}`;
  }
  return `bt:${bookingType.id}`.slice(0, 64);
}

class PrismaBookingConferencingStore implements BookingConferencingStore {
  private hasRelationalBookingTypes(db: any): boolean {
    return Boolean(
      db?.bookingType &&
        typeof db.bookingType.findMany === "function" &&
        typeof db.bookingType.upsert === "function"
    );
  }

  private hasRelationalAppointments(db: any): boolean {
    return Boolean(
      db?.bookingAppointment &&
        typeof db.bookingAppointment.findMany === "function" &&
        typeof db.bookingAppointment.create === "function"
    );
  }

  private mapBookingTypeRow(row: any): BookingTypeRecord {
    const rawAvail =
      row.weeklyAvailability && typeof row.weeklyAvailability === "object"
        ? (row.weeklyAvailability as WeeklyAvailabilityInput)
        : undefined;
    let weeklyAvailability: WeeklyAvailability;
    try {
      weeklyAvailability = normalizeWeeklyAvailability(rawAvail);
    } catch {
      weeklyAvailability = createDefaultWeeklyAvailability();
    }
    return {
      id: String(row.id),
      tenantId: String(row.tenantId),
      slug: String(row.slug),
      title: String(row.title),
      description: typeof row.description === "string" ? row.description : "",
      hostUserId: typeof row.hostUserId === "string" && row.hostUserId ? row.hostUserId : null,
      hostName: String(row.hostName),
      hostEmail: typeof row.hostEmail === "string" ? row.hostEmail : "",
      timezone: typeof row.timezone === "string" && row.timezone ? row.timezone : DEFAULT_CALENDAR_TIMEZONE,
      durationMinutes: Number(row.durationMinutes ?? 30),
      bufferBeforeMinutes: Number(row.bufferBeforeMinutes ?? 0),
      bufferAfterMinutes: Number(row.bufferAfterMinutes ?? 0),
      maxBookingsPerDay: Number(row.maxBookingsPerDay ?? 0),
      conferenceProvider: isValidVideoProviderId(row.conferenceProvider) ? row.conferenceProvider : null,
      weeklyAvailability,
      isActive: Boolean(row.isActive ?? true),
      createdBy: typeof row.createdBy === "string" && row.createdBy ? row.createdBy : null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : typeof row.createdAt === "string"
            ? row.createdAt
            : new Date().toISOString(),
      updatedAt:
        row.updatedAt instanceof Date
          ? row.updatedAt.toISOString()
          : typeof row.updatedAt === "string"
            ? row.updatedAt
            : new Date().toISOString(),
    };
  }

  private mapAppointmentRow(row: any): StoredBookingAppointment {
    const startIso =
      row.startDate instanceof Date
        ? row.startDate.toISOString()
        : typeof row.startDate === "string"
          ? row.startDate
          : typeof row.startIso === "string"
            ? row.startIso
            : new Date().toISOString();
    const endIso =
      row.endDate instanceof Date
        ? row.endDate.toISOString()
        : typeof row.endDate === "string"
          ? row.endDate
          : typeof row.endIso === "string"
            ? row.endIso
            : startIso;
    return {
      id: String(row.id),
      tenantId: String(row.tenantId),
      bookingTypeId: typeof row.bookingTypeId === "string" ? row.bookingTypeId : "",
      bookingTypeSlug: String(row.bookingTypeSlug || ""),
      bookingTypeTitle: String(row.bookingTypeTitle || ""),
      hostUserId: typeof row.hostUserId === "string" && row.hostUserId ? row.hostUserId : null,
      linkedEventId: typeof row.linkedEventId === "string" && row.linkedEventId ? row.linkedEventId : null,
      dateYmd: String(row.dateYmd),
      startTime: String(row.startTime),
      endTime: String(row.endTime),
      startIso,
      endIso,
      timezone: typeof row.timezone === "string" && row.timezone ? row.timezone : DEFAULT_CALENDAR_TIMEZONE,
      durationMinutes: Number(row.durationMinutes ?? 30),
      bufferBeforeMinutes: Number(row.bufferBeforeMinutes ?? 0),
      bufferAfterMinutes: Number(row.bufferAfterMinutes ?? 0),
      inviteeName: String(row.inviteeName),
      inviteeEmail: String(row.inviteeEmail),
      notes: typeof row.notes === "string" ? row.notes : "",
      status: row.status === "cancelled" ? "cancelled" : "confirmed",
      conferenceProvider: isValidVideoProviderId(row.conferenceProvider) ? row.conferenceProvider : null,
      joinUrl: typeof row.joinUrl === "string" && row.joinUrl ? row.joinUrl : null,
      roomCode: typeof row.roomCode === "string" && row.roomCode ? row.roomCode : null,
      passcode: typeof row.passcode === "string" && row.passcode ? row.passcode : null,
      cancelTokenHash: String(row.cancelTokenHash || ""),
      cancelledAt: row.cancelledAt
        ? row.cancelledAt instanceof Date
          ? row.cancelledAt.toISOString()
          : String(row.cancelledAt)
        : null,
      cancellationReason:
        typeof row.cancellationReason === "string" && row.cancellationReason ? row.cancellationReason : null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : typeof row.createdAt === "string"
            ? row.createdAt
            : new Date().toISOString(),
      updatedAt:
        row.updatedAt instanceof Date
          ? row.updatedAt.toISOString()
          : typeof row.updatedAt === "string"
            ? row.updatedAt
            : new Date().toISOString(),
    };
  }

  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb(tenantId);
    if (typeof db?.setting?.findFirst !== "function") {
      return fallback;
    }
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: BOOKING_CONFERENCING_SETTING_GROUP,
        key,
      },
    });
    if (!row || row.valueJson === null || row.valueJson === undefined) {
      return fallback;
    }
    return deepClone(row.valueJson as T);
  }

  private async writeSetting(
    tenantId: string,
    key: string,
    valueJson: unknown,
    isSecret: boolean,
    updatedBy?: string | null
  ): Promise<void> {
    const db = getDb(tenantId);
    if (!db?.setting) return;
    const payload = deepClone(valueJson) as any;
    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key,
          },
        },
        update: {
          group: BOOKING_CONFERENCING_SETTING_GROUP,
          valueJson: payload,
          valueType: "JSON",
          isSecret,
          updatedBy: updatedBy || null,
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: BOOKING_CONFERENCING_SETTING_GROUP,
          key,
          valueJson: payload,
          valueType: "JSON",
          isSecret,
          updatedBy: updatedBy || null,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: BOOKING_CONFERENCING_SETTING_GROUP,
        key,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: payload,
          isSecret,
          updatedBy: updatedBy || null,
          updatedAt: new Date(),
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: BOOKING_CONFERENCING_SETTING_GROUP,
          key,
          valueJson: payload,
          valueType: "JSON",
          isSecret,
          updatedBy: updatedBy || null,
        },
      });
    }
  }

  /**
   * One-time lazy migration from legacy Setting JSON (`booking_types`) into normalized `booking_types`.
   * Replaces legacy JSON array with a migration sentinel so deleted booking types are never resurrected.
   */
  private async migrateLegacyBookingTypesIfNeeded(db: any, tenantId: string): Promise<void> {
    if (!this.hasRelationalBookingTypes(db) || typeof db?.setting?.findFirst !== "function") return;
    const raw = await this.readSetting<unknown>(tenantId, BOOKING_TYPES_SETTING_KEY, null);
    if (!Array.isArray(raw) || raw.length === 0) return;

    const existingRows = await db.bookingType.findMany({
      where: { tenantId },
      select: { id: true, slug: true },
    });
    const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
    const existingSlugs = new Set((existingRows || []).map((r: any) => String(r.slug).toLowerCase()));

    let migratedCount = 0;
    for (const item of raw as BookingTypeRecord[]) {
      if (!item || typeof item !== "object" || !item.id || !item.slug) continue;
      const slug = String(item.slug).trim().toLowerCase();
      if (existingIds.has(String(item.id)) || existingSlugs.has(slug)) continue;
      try {
        const weeklyAvailability = normalizeWeeklyAvailability(item.weeklyAvailability);
        await db.bookingType.create({
          data: {
            id: String(item.id).slice(0, 64),
            tenantId,
            slug: slug.slice(0, 100),
            title: String(item.title || slug).slice(0, 255),
            description: typeof item.description === "string" ? item.description : "",
            hostUserId:
              typeof item.hostUserId === "string" && item.hostUserId
                ? item.hostUserId.slice(0, 64)
                : typeof item.createdBy === "string" && item.createdBy
                  ? item.createdBy.slice(0, 64)
                  : null,
            hostName: String(item.hostName || "Host").slice(0, 255),
            hostEmail: typeof item.hostEmail === "string" ? item.hostEmail.slice(0, 255) : "",
            timezone: isValidIanaTimezone(item.timezone) ? item.timezone : DEFAULT_CALENDAR_TIMEZONE,
            durationMinutes: Number.isInteger(item.durationMinutes) ? item.durationMinutes : 30,
            bufferBeforeMinutes: Number.isInteger(item.bufferBeforeMinutes) ? item.bufferBeforeMinutes : 0,
            bufferAfterMinutes: Number.isInteger(item.bufferAfterMinutes) ? item.bufferAfterMinutes : 0,
            maxBookingsPerDay: Number.isInteger(item.maxBookingsPerDay) ? item.maxBookingsPerDay : 0,
            conferenceProvider: isValidVideoProviderId(item.conferenceProvider) ? item.conferenceProvider : null,
            weeklyAvailability: deepClone(weeklyAvailability) as any,
            isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
            createdBy: typeof item.createdBy === "string" && item.createdBy ? item.createdBy.slice(0, 64) : null,
            ...(item.createdAt && !Number.isNaN(new Date(item.createdAt).getTime())
              ? { createdAt: new Date(item.createdAt) }
              : {}),
          },
        });
        existingIds.add(String(item.id));
        existingSlugs.add(slug);
        migratedCount++;
      } catch (err) {
        if (!isPrismaUniqueConstraintError(err)) {
          console.warn("[BookingConferencingService] Legacy BookingType lazy migration skipped row:", err);
        }
      }
    }

    await this.writeSetting(
      tenantId,
      BOOKING_TYPES_SETTING_KEY,
      {
        __migratedToRelational: true,
        migratedAt: new Date().toISOString(),
        migratedCount,
      },
      false,
      null
    ).catch(() => {});
  }

  /**
   * One-time lazy migration from legacy Setting JSON (`booking_appointments`) into normalized `booking_appointments`.
   */
  private async migrateLegacyAppointmentsIfNeeded(db: any, tenantId: string): Promise<void> {
    if (!this.hasRelationalAppointments(db) || typeof db?.setting?.findFirst !== "function") return;
    await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);

    const raw = await this.readSetting<unknown>(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, null);
    if (!Array.isArray(raw) || raw.length === 0) return;

    const [existingTypes, existingAppts] = await Promise.all([
      this.hasRelationalBookingTypes(db)
        ? db.bookingType.findMany({ where: { tenantId }, select: { id: true, hostUserId: true, createdBy: true, hostEmail: true } })
        : Promise.resolve([]),
      db.bookingAppointment.findMany({ where: { tenantId }, select: { id: true } }),
    ]);
    const typeById = new Map<string, any>((existingTypes || []).map((t: any) => [String(t.id), t]));
    const existingApptIds = new Set((existingAppts || []).map((a: any) => String(a.id)));

    let migratedCount = 0;
    for (const item of raw as StoredBookingAppointment[]) {
      if (!item || typeof item !== "object" || !item.id || !item.startIso || !item.endIso) continue;
      if (existingApptIds.has(String(item.id))) continue;

      const startDate = new Date(item.startIso);
      const endDate = new Date(item.endIso);
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) continue;

      const matchedType = item.bookingTypeId ? typeById.get(String(item.bookingTypeId)) : null;
      const hostUserId =
        (typeof item.hostUserId === "string" && item.hostUserId.trim()) ||
        (matchedType?.hostUserId ? String(matchedType.hostUserId) : "") ||
        (matchedType?.createdBy ? String(matchedType.createdBy) : "") ||
        `bt:${item.bookingTypeId || item.bookingTypeSlug || item.id}`;

      try {
        await db.bookingAppointment.create({
          data: {
            id: String(item.id).slice(0, 64),
            tenantId,
            bookingTypeId: matchedType ? String(matchedType.id) : null,
            bookingTypeSlug: String(item.bookingTypeSlug || "").slice(0, 100),
            bookingTypeTitle: String(item.bookingTypeTitle || "").slice(0, 255),
            hostUserId: hostUserId.slice(0, 64),
            linkedEventId: typeof item.linkedEventId === "string" ? item.linkedEventId.slice(0, 36) : null,
            dateYmd: String(item.dateYmd || startDate.toISOString().slice(0, 10)).slice(0, 10),
            startTime: String(item.startTime || "00:00").slice(0, 5),
            endTime: String(item.endTime || "00:30").slice(0, 5),
            startDate,
            endDate,
            timezone: isValidIanaTimezone(item.timezone) ? item.timezone : DEFAULT_CALENDAR_TIMEZONE,
            durationMinutes: Number.isInteger(item.durationMinutes) ? item.durationMinutes : 30,
            bufferBeforeMinutes: Number.isInteger(item.bufferBeforeMinutes) ? item.bufferBeforeMinutes : 0,
            bufferAfterMinutes: Number.isInteger(item.bufferAfterMinutes) ? item.bufferAfterMinutes : 0,
            inviteeName: String(item.inviteeName || "Invitee").slice(0, 255),
            inviteeEmail: String(item.inviteeEmail || "").slice(0, 255),
            notes: typeof item.notes === "string" ? item.notes : "",
            status: item.status === "cancelled" ? "cancelled" : "confirmed",
            conferenceProvider: isValidVideoProviderId(item.conferenceProvider) ? item.conferenceProvider : null,
            joinUrl: typeof item.joinUrl === "string" && item.joinUrl ? item.joinUrl.slice(0, 1000) : null,
            roomCode: typeof item.roomCode === "string" && item.roomCode ? item.roomCode.slice(0, 100) : null,
            passcode: typeof item.passcode === "string" && item.passcode ? item.passcode.slice(0, 64) : null,
            cancelTokenHash: String(item.cancelTokenHash || "").slice(0, 128),
            cancelledAt:
              item.cancelledAt && !Number.isNaN(new Date(item.cancelledAt).getTime())
                ? new Date(item.cancelledAt)
                : null,
            cancellationReason: typeof item.cancellationReason === "string" ? item.cancellationReason : null,
            ...(item.createdAt && !Number.isNaN(new Date(item.createdAt).getTime())
              ? { createdAt: new Date(item.createdAt) }
              : {}),
          },
        });
        existingApptIds.add(String(item.id));
        migratedCount++;
      } catch (err) {
        if (!isPrismaUniqueConstraintError(err)) {
          console.warn("[BookingConferencingService] Legacy BookingAppointment lazy migration skipped row:", err);
        }
      }
    }

    await this.writeSetting(
      tenantId,
      BOOKING_APPOINTMENTS_SETTING_KEY,
      {
        __migratedToRelational: true,
        migratedAt: new Date().toISOString(),
        migratedCount,
      },
      false,
      null
    ).catch(() => {});
  }

  async getProviderConfigs(tenantId: string) {
    return this.readSetting<Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>>(
      tenantId,
      CONFERENCING_PROVIDERS_SETTING_KEY,
      {}
    );
  }

  async saveProviderConfigs(
    tenantId: string,
    configs: Partial<Record<VideoConferencingProviderId, StoredProviderConfig>>,
    updatedBy?: string | null
  ) {
    await this.writeSetting(tenantId, CONFERENCING_PROVIDERS_SETTING_KEY, configs, true, updatedBy);
  }

  async getBookingTypes(tenantId: string) {
    const db = getDb(tenantId);
    if (this.hasRelationalBookingTypes(db)) {
      try {
        await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);
        const rows = await db.bookingType.findMany({
          where: { tenantId },
          orderBy: { createdAt: "asc" },
        });
        return (rows || []).map((r: any) => this.mapBookingTypeRow(r));
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }
    const rows = await this.readSetting<unknown>(tenantId, BOOKING_TYPES_SETTING_KEY, []);
    return Array.isArray(rows) ? (rows as BookingTypeRecord[]) : [];
  }

  async getBookingTypeBySlug(tenantId: string, slug: string, activeOnly = false): Promise<BookingTypeRecord | null> {
    const db = getDb(tenantId);
    const cleanSlug = slug.trim().toLowerCase();
    if (this.hasRelationalBookingTypes(db) && typeof db.bookingType.findFirst === "function") {
      try {
        await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);
        const row = await db.bookingType.findFirst({
          where: {
            tenantId,
            slug: cleanSlug,
            ...(activeOnly ? { isActive: true } : {}),
          },
        });
        return row ? this.mapBookingTypeRow(row) : null;
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }
    const all = await this.getBookingTypes(tenantId);
    return all.find((bt) => bt.slug === cleanSlug && (!activeOnly || bt.isActive)) || null;
  }

  async saveBookingTypes(tenantId: string, types: BookingTypeRecord[], updatedBy?: string | null) {
    const db = getDb(tenantId);
    if (this.hasRelationalBookingTypes(db)) {
      try {
        await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);
        for (const rec of types) {
          await this.upsertBookingType(tenantId, rec, updatedBy);
        }
        return;
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }
    await this.writeSetting(tenantId, BOOKING_TYPES_SETTING_KEY, types, false, updatedBy);
  }

  async upsertBookingType(
    tenantId: string,
    record: BookingTypeRecord,
    updatedBy?: string | null
  ): Promise<BookingTypeRecord> {
    const db = getDb(tenantId);
    if (this.hasRelationalBookingTypes(db)) {
      try {
        await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);
        const hostIdentity = await this.resolveHostIdentity(db, tenantId, record);
        const resolvedHostUserId = record.hostUserId ?? hostIdentity.hostUserId ?? record.createdBy ?? null;
        const saved = await db.bookingType.upsert({
          where: { id: record.id },
          update: {
            slug: record.slug,
            title: record.title,
            description: record.description,
            hostUserId: resolvedHostUserId,
            hostName: record.hostName,
            hostEmail: record.hostEmail,
            timezone: record.timezone,
            durationMinutes: record.durationMinutes,
            bufferBeforeMinutes: record.bufferBeforeMinutes,
            bufferAfterMinutes: record.bufferAfterMinutes,
            maxBookingsPerDay: record.maxBookingsPerDay,
            conferenceProvider: record.conferenceProvider,
            weeklyAvailability: deepClone(record.weeklyAvailability) as any,
            isActive: record.isActive,
          },
          create: {
            id: record.id,
            tenantId,
            slug: record.slug,
            title: record.title,
            description: record.description,
            hostUserId: resolvedHostUserId,
            hostName: record.hostName,
            hostEmail: record.hostEmail,
            timezone: record.timezone,
            durationMinutes: record.durationMinutes,
            bufferBeforeMinutes: record.bufferBeforeMinutes,
            bufferAfterMinutes: record.bufferAfterMinutes,
            maxBookingsPerDay: record.maxBookingsPerDay,
            conferenceProvider: record.conferenceProvider,
            weeklyAvailability: deepClone(record.weeklyAvailability) as any,
            isActive: record.isActive,
            createdBy: record.createdBy ?? updatedBy ?? null,
          },
        });
        return this.mapBookingTypeRow(saved);
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          throw new BookingConferencingError(
            "DUPLICATE_SLUG",
            `A booking type with slug '${record.slug}' already exists in this tenant.`,
            409
          );
        }
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const legacy = await this.readSetting<unknown>(tenantId, BOOKING_TYPES_SETTING_KEY, []);
    const list = Array.isArray(legacy) ? [...(legacy as BookingTypeRecord[])] : [];
    const idx = list.findIndex((t) => t.id === record.id);
    if (idx >= 0) {
      list[idx] = deepClone(record);
    } else {
      list.push(deepClone(record));
    }
    await this.writeSetting(tenantId, BOOKING_TYPES_SETTING_KEY, list, false, updatedBy);
    return deepClone(record);
  }

  async deleteBookingType(
    tenantId: string,
    idOrSlug: string,
    updatedBy?: string | null
  ): Promise<{ deleted: true; id: string; slug: string } | null> {
    const db = getDb(tenantId);
    const lookup = idOrSlug.trim();
    const lower = lookup.toLowerCase();
    if (
      this.hasRelationalBookingTypes(db) &&
      typeof db.bookingType.findFirst === "function" &&
      typeof db.bookingType.delete === "function"
    ) {
      try {
        await this.migrateLegacyBookingTypesIfNeeded(db, tenantId);
        const found = await db.bookingType.findFirst({
          where: {
            tenantId,
            OR: [{ id: lookup }, { slug: lower }],
          },
        });
        if (!found) return null;
        await db.bookingType.delete({ where: { id: found.id } });
        return { deleted: true, id: String(found.id), slug: String(found.slug) };
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const legacy = await this.readSetting<unknown>(tenantId, BOOKING_TYPES_SETTING_KEY, []);
    const list = Array.isArray(legacy) ? [...(legacy as BookingTypeRecord[])] : [];
    const idx = list.findIndex((t) => t.id === lookup || t.slug === lower);
    if (idx === -1) return null;
    const [removed] = list.splice(idx, 1);
    await this.writeSetting(tenantId, BOOKING_TYPES_SETTING_KEY, list, false, updatedBy);
    return { deleted: true, id: removed.id, slug: removed.slug };
  }

  async getAppointments(tenantId: string) {
    return this.listAppointments(tenantId);
  }

  async listAppointments(tenantId: string, filters?: ListBookingsFilters): Promise<StoredBookingAppointment[]> {
    const db = getDb(tenantId);
    if (this.hasRelationalAppointments(db)) {
      try {
        await this.migrateLegacyAppointmentsIfNeeded(db, tenantId);
        const where: Record<string, any> = { tenantId };
        if (filters?.status && filters.status !== "all") {
          where.status = filters.status;
        }
        if (filters?.dateYmd) {
          where.dateYmd = filters.dateYmd;
        }
        if (filters?.bookingTypeId) {
          where.bookingTypeId = filters.bookingTypeId;
        }
        if (filters?.bookingTypeSlug) {
          where.bookingTypeSlug = filters.bookingTypeSlug.trim().toLowerCase();
        }
        const rows = await db.bookingAppointment.findMany({
          where,
          orderBy: { startDate: "asc" },
        });
        return (rows || []).map((r: any) => this.mapAppointmentRow(r));
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const rows = await this.readSetting<unknown>(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, []);
    const list = Array.isArray(rows) ? (rows as StoredBookingAppointment[]) : [];
    return list.filter((appt) => {
      if (filters?.status && filters.status !== "all" && appt.status !== filters.status) return false;
      if (filters?.dateYmd && appt.dateYmd !== filters.dateYmd) return false;
      if (filters?.bookingTypeId && appt.bookingTypeId !== filters.bookingTypeId) return false;
      if (filters?.bookingTypeSlug && appt.bookingTypeSlug !== filters.bookingTypeSlug.trim().toLowerCase()) {
        return false;
      }
      return true;
    });
  }

  async saveAppointments(
    tenantId: string,
    appointments: StoredBookingAppointment[],
    updatedBy?: string | null
  ) {
    const db = getDb(tenantId);
    if (this.hasRelationalAppointments(db)) {
      try {
        await this.migrateLegacyAppointmentsIfNeeded(db, tenantId);
        for (const appt of appointments) {
          if (typeof db.bookingAppointment.upsert === "function") {
            await db.bookingAppointment.upsert({
              where: { id: appt.id },
              update: {
                status: appt.status,
                cancelledAt: appt.cancelledAt ? new Date(appt.cancelledAt) : null,
                cancellationReason: appt.cancellationReason,
                linkedEventId: appt.linkedEventId || null,
              },
              create: {
                id: appt.id,
                tenantId,
                bookingTypeId: appt.bookingTypeId || null,
                bookingTypeSlug: appt.bookingTypeSlug,
                bookingTypeTitle: appt.bookingTypeTitle,
                hostUserId: appt.hostUserId || `bt:${appt.bookingTypeId || appt.bookingTypeSlug || appt.id}`,
                linkedEventId: appt.linkedEventId || null,
                dateYmd: appt.dateYmd,
                startTime: appt.startTime,
                endTime: appt.endTime,
                startDate: new Date(appt.startIso),
                endDate: new Date(appt.endIso),
                timezone: appt.timezone,
                durationMinutes: appt.durationMinutes,
                bufferBeforeMinutes: appt.bufferBeforeMinutes,
                bufferAfterMinutes: appt.bufferAfterMinutes,
                inviteeName: appt.inviteeName,
                inviteeEmail: appt.inviteeEmail,
                notes: appt.notes,
                status: appt.status,
                conferenceProvider: appt.conferenceProvider,
                joinUrl: appt.joinUrl,
                roomCode: appt.roomCode,
                passcode: appt.passcode,
                cancelTokenHash: appt.cancelTokenHash,
                cancelledAt: appt.cancelledAt ? new Date(appt.cancelledAt) : null,
                cancellationReason: appt.cancellationReason,
              },
            });
          }
        }
        return;
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          throw new BookingConferencingError(
            "SLOT_ALREADY_BOOKED",
            "Selected time slot conflicts with an existing active booking.",
            409
          );
        }
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }
    await this.writeSetting(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, appointments, false, updatedBy);
  }

  async createAppointment(
    tenantId: string,
    record: StoredBookingAppointment,
    meta: { hostUserId: string; linkedEventId?: string | null }
  ): Promise<StoredBookingAppointment> {
    const db = getDb(tenantId);
    if (this.hasRelationalAppointments(db)) {
      try {
        await this.migrateLegacyAppointmentsIfNeeded(db, tenantId);
        const created = await db.bookingAppointment.create({
          data: {
            id: record.id,
            tenantId,
            bookingTypeId: record.bookingTypeId || null,
            bookingTypeSlug: record.bookingTypeSlug,
            bookingTypeTitle: record.bookingTypeTitle,
            hostUserId: meta.hostUserId,
            linkedEventId: meta.linkedEventId || null,
            dateYmd: record.dateYmd,
            startTime: record.startTime,
            endTime: record.endTime,
            startDate: new Date(record.startIso),
            endDate: new Date(record.endIso),
            timezone: record.timezone,
            durationMinutes: record.durationMinutes,
            bufferBeforeMinutes: record.bufferBeforeMinutes,
            bufferAfterMinutes: record.bufferAfterMinutes,
            inviteeName: record.inviteeName,
            inviteeEmail: record.inviteeEmail,
            notes: record.notes,
            status: record.status,
            conferenceProvider: record.conferenceProvider,
            joinUrl: record.joinUrl,
            roomCode: record.roomCode,
            passcode: record.passcode,
            cancelTokenHash: record.cancelTokenHash,
            cancelledAt: record.cancelledAt ? new Date(record.cancelledAt) : null,
            cancellationReason: record.cancellationReason,
          },
        });
        return this.mapAppointmentRow(created);
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          throw new BookingConferencingError(
            "SLOT_ALREADY_BOOKED",
            `Slot ${record.startTime} on ${record.dateYmd} conflicts with an existing active booking.`,
            409,
            {
              dateYmd: record.dateYmd,
              startTime: record.startTime,
              constraint: "booking_appointments_active_slot_unique_idx",
            }
          );
        }
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const legacy = await this.readSetting<unknown>(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, []);
    const list = Array.isArray(legacy) ? [...(legacy as StoredBookingAppointment[])] : [];
    const nextRecord: StoredBookingAppointment = {
      ...deepClone(record),
      hostUserId: meta.hostUserId,
      linkedEventId: meta.linkedEventId || null,
    };
    list.push(nextRecord);
    await this.writeSetting(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, list, false, null);
    return nextRecord;
  }

  async findAppointmentByIdOrToken(
    tenantId: string,
    idOrToken: string,
    tokenHash: string,
    tokenOnly: boolean
  ): Promise<StoredBookingAppointment | null> {
    const db = getDb(tenantId);
    if (this.hasRelationalAppointments(db) && typeof db.bookingAppointment.findFirst === "function") {
      try {
        await this.migrateLegacyAppointmentsIfNeeded(db, tenantId);
        const found = await db.bookingAppointment.findFirst({
          where: tokenOnly
            ? { tenantId, cancelTokenHash: tokenHash }
            : {
                tenantId,
                OR: [{ id: idOrToken }, { cancelTokenHash: tokenHash }],
              },
        });
        if (!found) return null;
        if (tokenOnly && !safeHashEquals(String(found.cancelTokenHash || ""), tokenHash)) {
          return null;
        }
        return this.mapAppointmentRow(found);
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const appointments = await this.listAppointments(tenantId);
    return (
      appointments.find((appt) => {
        const matchesToken = safeHashEquals(appt.cancelTokenHash, tokenHash);
        if (tokenOnly) return matchesToken;
        return appt.id === idOrToken || matchesToken;
      }) || null
    );
  }

  async updateAppointmentStatus(
    tenantId: string,
    appointmentId: string,
    data: {
      status: BookingAppointmentStatus;
      cancelledAt: string | null;
      cancellationReason: string | null;
    },
    updatedBy?: string | null
  ): Promise<StoredBookingAppointment> {
    const db = getDb(tenantId);
    if (this.hasRelationalAppointments(db) && typeof db.bookingAppointment.update === "function") {
      try {
        const updated = await db.bookingAppointment.update({
          where: { id: appointmentId },
          data: {
            status: data.status,
            cancelledAt: data.cancelledAt ? new Date(data.cancelledAt) : null,
            cancellationReason: data.cancellationReason,
          },
        });
        return this.mapAppointmentRow(updated);
      } catch (err) {
        if (!isMissingRelationalTableError(err)) throw err;
      }
    }

    const legacy = await this.readSetting<unknown>(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, []);
    const list = Array.isArray(legacy) ? [...(legacy as StoredBookingAppointment[])] : [];
    const idx = list.findIndex((a) => a.id === appointmentId);
    if (idx === -1) {
      throw new BookingConferencingError("BOOKING_NOT_FOUND", "Booking appointment not found.", 404);
    }
    const updated: StoredBookingAppointment = {
      ...list[idx],
      status: data.status,
      cancelledAt: data.cancelledAt,
      cancellationReason: data.cancellationReason,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    await this.writeSetting(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, list, false, updatedBy);
    return deepClone(updated);
  }

  async linkAppointmentEvent(tenantId: string, appointmentId: string, linkedEventId: string): Promise<void> {
    const db = getDb(tenantId);
    if (!this.hasRelationalAppointments(db)) return;
    try {
      if (typeof db.bookingAppointment.updateMany === "function") {
        await db.bookingAppointment.updateMany({
          where: { id: appointmentId, tenantId },
          data: { linkedEventId },
        });
      } else if (typeof db.bookingAppointment.update === "function") {
        await db.bookingAppointment.update({
          where: { id: appointmentId },
          data: { linkedEventId },
        });
      }
    } catch {
      // Non-fatal linkage update
    }
  }

  async getSettingJson<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    return this.readSetting<T>(tenantId, key, fallback);
  }

  async saveSettingJson(
    tenantId: string,
    key: string,
    valueJson: unknown,
    isSecret = false,
    updatedBy?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, key, valueJson, isSecret, updatedBy);
  }

  async resolveTenantBySlugOrId(identifier: string): Promise<string | null> {
    const clean = String(identifier || "").trim();
    if (!clean) return null;
    const db = rawPrisma || proxiedPrisma;
    if (typeof db?.tenant?.findFirst !== "function") return null;
    const tenant = await db.tenant.findFirst({
      where: {
        OR: [{ id: clean }, { slug: clean.toLowerCase() }],
      },
      select: { id: true },
    });
    return tenant?.id ? String(tenant.id) : null;
  }

  async findTenantZoomCandidates(
    accountId?: string
  ): Promise<Array<{ tenantId: string; stored: StoredProviderConfig }>> {
    const cleanAccountId = String(accountId || "").trim();
    const db = rawPrisma || proxiedPrisma;
    if (typeof db?.setting?.findMany !== "function") return [];
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        group: BOOKING_CONFERENCING_SETTING_GROUP,
        key: CONFERENCING_PROVIDERS_SETTING_KEY,
      },
      select: {
        scopeId: true,
        valueJson: true,
      },
    });
    const out: Array<{ tenantId: string; stored: StoredProviderConfig }> = [];
    for (const row of rows || []) {
      const tenantId = typeof row?.scopeId === "string" ? row.scopeId.trim() : "";
      const zoom = (row?.valueJson as any)?.zoom as StoredProviderConfig | undefined;
      if (!tenantId || !zoom) continue;
      const storedAcct = String(zoom.config?.accountId || "").trim();
      if (cleanAccountId && storedAcct !== cleanAccountId) continue;
      out.push({ tenantId, stored: deepClone(zoom) });
    }
    return out;
  }

  async getTenantTimezone(tenantId: string): Promise<string | null> {
    try {
      const db = getDb(tenantId);
      if (typeof db?.tenant?.findUnique !== "function") return null;
      const tenant = await db.tenant.findUnique({
        where: { id: tenantId },
        select: { timezone: true },
      });
      return typeof tenant?.timezone === "string" ? tenant.timezone : null;
    } catch {
      return null;
    }
  }

  async withTenantTransaction<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    const db = getDb(tenantId);
    if (typeof db?.$transaction !== "function") {
      return fn();
    }
    return await db.$transaction(async (tx: any) => {
      if (typeof tx?.$executeRawUnsafe === "function") {
        await tx.$executeRawUnsafe(
          "SELECT pg_advisory_xact_lock(hashtext($1))",
          `booking:${tenantId}`
        );
      }
      return await bookingTxStorage.run(tx, fn);
    });
  }

  private async resolveHostIdentity(
    db: any,
    tenantId: string,
    bookingType: BookingTypeRecord
  ): Promise<{ hostUserId: string | null; hostEmployeeId: string | null }> {
    const email = typeof bookingType.hostEmail === "string" ? bookingType.hostEmail.trim().toLowerCase() : "";
    let hostUserId: string | null = bookingType.hostUserId || bookingType.createdBy || null;
    let hostEmployeeId: string | null = null;

    if (email && typeof db?.user?.findFirst === "function") {
      const u = await db.user
        .findFirst({
          where: { email: { equals: email, mode: "insensitive" }, profile: { tenantId } },
          select: { id: true },
        })
        .catch(() => null);
      if (u?.id) hostUserId = String(u.id);
    }

    if ((email || hostUserId) && typeof db?.employee?.findFirst === "function") {
      const orClauses: any[] = [];
      if (hostUserId) orClauses.push({ userId: hostUserId });
      if (email) orClauses.push({ email: { equals: email, mode: "insensitive" } });
      if (orClauses.length > 0) {
        const emp = await db.employee
          .findFirst({
            where: { tenantId, status: { notIn: ["terminated", "inactive"] }, OR: orClauses },
            select: { id: true, userId: true },
          })
          .catch(() => null);
        if (emp?.id) hostEmployeeId = String(emp.id);
        if (!hostUserId && emp?.userId) hostUserId = String(emp.userId);
      }
    }

    return { hostUserId, hostEmployeeId };
  }

  async checkHostCalendarConflict(params: {
    tenantId: string;
    bookingType: BookingTypeRecord;
    windowStart: Date;
    windowEnd: Date;
  }): Promise<{ hasConflict: boolean; reason?: string; hostUserId?: string | null }> {
    const db = getDb(params.tenantId);
    const { hostUserId } = await this.resolveHostIdentity(db, params.tenantId, params.bookingType);
    if (!hostUserId || typeof db?.calendarEvent?.findMany !== "function") {
      return { hasConflict: false, hostUserId };
    }

    const result = await CalendarConflictService.checkConflicts({
      tenantId: params.tenantId,
      callerUserId: hostUserId,
      startDate: params.windowStart,
      endDate: params.windowEnd,
      attendeeIds: [hostUserId],
      db,
    });
    if (result.hasConflict) {
      const detail = result.attendeeConflicts[0]?.conflictingEventTitle || "Scheduled commitment";
      return {
        hasConflict: true,
        hostUserId,
        reason: `Host is unavailable during this time slot (${detail}).`,
      };
    }
    return { hasConflict: false, hostUserId };
  }

  async onAppointmentConfirmed(params: {
    tenantId: string;
    bookingType: BookingTypeRecord;
    appointment: StoredBookingAppointment;
    hostUserId?: string | null;
  }): Promise<void> {
    const db = getDb(params.tenantId);
    const ownerUserId = params.hostUserId || params.bookingType.hostUserId || params.bookingType.createdBy;
    if (!ownerUserId || typeof db?.calendarEvent?.create !== "function") return;

    // On real PostgreSQL, verify the host user exists before inserting CalendarEvent inside an active TX
    // so a missing User FK cannot poison/abort the surrounding booking transaction.
    if (typeof db?.user?.findUnique === "function") {
      const userExists = await db.user
        .findUnique({ where: { id: ownerUserId }, select: { id: true } })
        .catch(() => null);
      if (!userExists) return;
    }

    try {
      const created = await db.calendarEvent.create({
        data: {
          tenantId: params.tenantId,
          userId: ownerUserId,
          title: `${params.bookingType.title} — ${params.appointment.inviteeName}`,
          description: [
            `Appointment Booking (${params.appointment.id})`,
            `Invitee: ${params.appointment.inviteeName} (${params.appointment.inviteeEmail})`,
            ...(params.appointment.joinUrl ? [`Join URL: ${params.appointment.joinUrl}`] : []),
            ...(params.appointment.notes ? [`Notes: ${params.appointment.notes}`] : []),
          ].join("\n"),
          startDate: new Date(params.appointment.startIso),
          endDate: new Date(params.appointment.endIso),
          allDay: false,
          category: "meeting",
          location: params.appointment.joinUrl || params.bookingType.hostName,
          meetingLink: params.appointment.joinUrl || null,
          sourceModule: "booking_appointment",
          sourceId: params.appointment.id,
          status: "confirmed",
          visibility: "private",
          timezone: params.appointment.timezone,
        },
      });
      if (created?.id) {
        params.appointment.linkedEventId = String(created.id);
        await this.linkAppointmentEvent(params.tenantId, params.appointment.id, String(created.id));
        await NotificationService.createNotification({
          tenantId: params.tenantId,
          userId: ownerUserId,
          title: `New Booking: ${params.appointment.inviteeName}`,
          message: `${params.appointment.inviteeName} booked "${params.bookingType.title}" on ${params.appointment.dateYmd} at ${params.appointment.startTime}.`,
          type: "CALENDAR_INVITE",
          actionUrl: `/hr/meetings`,
          metadata: { bookingId: params.appointment.id, eventId: created.id },
        }).catch(() => {});
        await emitCalendarRealtime({
          tenantId: params.tenantId,
          event: "calendar:synced",
          targetUserIds: [ownerUserId],
          broadcastTenant: false,
          payload: {
            sourceModule: "booking_appointment",
            sourceId: params.appointment.id,
            eventId: created.id,
            action: "upsert",
          },
        }).catch(() => {});
      }
    } catch (err) {
      console.warn("[BookingConferencingService] Failed to create linked CalendarEvent for booking:", err);
    }
  }

  async onAppointmentCancelled(params: {
    tenantId: string;
    appointment: StoredBookingAppointment;
  }): Promise<void> {
    const db = getDb(params.tenantId);
    if (typeof db?.calendarEvent?.updateMany !== "function") return;
    try {
      await db.calendarEvent.updateMany({
        where: {
          tenantId: params.tenantId,
          sourceModule: "booking_appointment",
          sourceId: params.appointment.id,
          status: { not: "cancelled" },
        },
        data: {
          status: "cancelled",
          cancelledAt: new Date(),
        },
      });
      await emitCalendarRealtime({
        tenantId: params.tenantId,
        event: "calendar:synced",
        targetUserIds: [],
        broadcastTenant: true,
        payload: {
          sourceModule: "booking_appointment",
          sourceId: params.appointment.id,
          action: "cancel",
        },
      }).catch(() => {});
    } catch {}
  }
}

// ─── Time, Date & Validation Utilities ────────────────────────────────────────

const WEEKDAY_KEYS: readonly WeekdayKey[] = [0, 1, 2, 3, 4, 5, 6] as const;
const DATE_YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_HM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function requireTenantId(tenantId: string): string {
  if (typeof tenantId !== "string" || !tenantId.trim() || tenantId.includes(":") || tenantId.includes("\0")) {
    throw new BookingConferencingError("INVALID_TENANT", "A valid tenantId is required.", 400);
  }
  return tenantId.trim();
}

export function isValidVideoProviderId(value: unknown): value is VideoConferencingProviderId {
  return (
    typeof value === "string" &&
    (VIDEO_CONFERENCING_PROVIDER_IDS as readonly string[]).includes(value)
  );
}

function parseDateYmd(dateYmd: string): { year: number; month: number; day: number; weekday: WeekdayKey } {
  if (typeof dateYmd !== "string") {
    throw new BookingConferencingError("INVALID_DATE", "date must be formatted as YYYY-MM-DD.", 400);
  }
  const match = DATE_YMD_REGEX.exec(dateYmd.trim());
  if (!match) {
    throw new BookingConferencingError(
      "INVALID_DATE",
      `Invalid date '${dateYmd}'; expected YYYY-MM-DD.`,
      400
    );
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new BookingConferencingError(
      "INVALID_DATE",
      `Date '${dateYmd}' is not a valid calendar date.`,
      400
    );
  }
  return { year, month, day, weekday: probe.getUTCDay() as WeekdayKey };
}

function parseTimeToMinutes(timeHm: string, allow2400 = false): number {
  if (typeof timeHm !== "string") {
    throw new BookingConferencingError("INVALID_TIME", "Time must be formatted as HH:mm.", 400);
  }
  const trimmed = timeHm.trim();
  if (allow2400 && trimmed === "24:00") {
    return 1440;
  }
  const match = TIME_HM_REGEX.exec(trimmed);
  if (!match) {
    throw new BookingConferencingError(
      "INVALID_TIME",
      `Invalid time '${timeHm}'; expected 24-hour HH:mm.`,
      400
    );
  }
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

function minutesToTimeHm(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function createDefaultWeeklyAvailability(): WeeklyAvailability {
  return {
    0: [],
    1: [{ start: "09:00", end: "17:00" }],
    2: [{ start: "09:00", end: "17:00" }],
    3: [{ start: "09:00", end: "17:00" }],
    4: [{ start: "09:00", end: "17:00" }],
    5: [{ start: "09:00", end: "17:00" }],
    6: [],
  };
}

function normalizeWeeklyAvailability(input?: WeeklyAvailabilityInput): WeeklyAvailability {
  if (!input) {
    return createDefaultWeeklyAvailability();
  }
  const normalized: WeeklyAvailability = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const dayKey of WEEKDAY_KEYS) {
    const rawWindows = input[dayKey] ?? input[String(dayKey)];
    if (!rawWindows) continue;
    if (!Array.isArray(rawWindows)) {
      throw new BookingConferencingError(
        "INVALID_INPUT",
        `weeklyAvailability[${dayKey}] must be an array of { start, end } windows.`,
        400
      );
    }
    const parsedWindows = rawWindows.map((win) => {
      if (!win || typeof win !== "object") {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          `Invalid availability window on weekday ${dayKey}.`,
          400
        );
      }
      const startMin = parseTimeToMinutes(win.start, false);
      const endMin = parseTimeToMinutes(win.end, true);
      if (endMin <= startMin) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          `Availability window end (${win.end}) must be after start (${win.start}).`,
          400
        );
      }
      return { startMin, endMin, start: minutesToTimeHm(startMin), end: endMin === 1440 ? "24:00" : minutesToTimeHm(endMin) };
    });

    parsedWindows.sort((a, b) => a.startMin - b.startMin);
    normalized[dayKey] = parsedWindows.map(({ start, end }) => ({ start, end }));
  }
  return normalized;
}

function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

function safeHashEquals(hexA: string, hexB: string): boolean {
  if (hexA.length !== hexB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hexA, "hex"), Buffer.from(hexB, "hex"));
  } catch {
    return false;
  }
}

function isMaskedPlaceholder(value: string): boolean {
  return value.startsWith("****") || value.includes("****...");
}

function sanitizeAppointmentView(record: StoredBookingAppointment): BookingAppointmentView {
  const { cancelTokenHash: _omit, ...view } = record;
  return view;
}

function toPublicBookingTypeView(record: BookingTypeRecord): PublicBookingTypeView {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    description: record.description,
    hostName: record.hostName,
    timezone: record.timezone,
    durationMinutes: record.durationMinutes,
    bufferBeforeMinutes: record.bufferBeforeMinutes,
    bufferAfterMinutes: record.bufferAfterMinutes,
    maxBookingsPerDay: record.maxBookingsPerDay,
    conferenceProvider: record.conferenceProvider,
    weeklyAvailability: deepClone(record.weeklyAvailability),
    isActive: record.isActive,
  };
}

function deterministicHex(seed: string): string {
  return crypto.createHash("sha256").update(seed, "utf8").digest("hex");
}

// ─── Main Service ─────────────────────────────────────────────────────────────

export class BookingConferencingService {
  private static store: BookingConferencingStore = new PrismaBookingConferencingStore();
  private static dnsLookupOverride: DnsLookupFn | undefined = undefined;
  private static tenantLocks = new Map<string, Promise<unknown>>();

  static setStore(customStore: BookingConferencingStore) {
    BookingConferencingService.store = customStore;
  }

  static resetStore() {
    BookingConferencingService.store = new PrismaBookingConferencingStore();
  }

  static setDnsLookup(fn: DnsLookupFn | undefined) {
    BookingConferencingService.dnsLookupOverride = fn;
  }

  static resetDnsLookup() {
    BookingConferencingService.dnsLookupOverride = undefined;
  }

  /** Serializes mutating tenant writes using PostgreSQL advisory transactions when available plus local serialization. */
  private static async withTenantLock<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    const prev = BookingConferencingService.tenantLocks.get(tenantId) || Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => current);
    BookingConferencingService.tenantLocks.set(tenantId, chained);
    await prev;
    try {
      const store = BookingConferencingService.store;
      if (typeof store.withTenantTransaction === "function") {
        return await store.withTenantTransaction(tenantId, fn);
      }
      return await fn();
    } finally {
      release();
      if (BookingConferencingService.tenantLocks.get(tenantId) === chained) {
        BookingConferencingService.tenantLocks.delete(tenantId);
      }
    }
  }

  private static vaultNamespace(providerId: VideoConferencingProviderId): string {
    return `conferencing:${providerId}`;
  }

  private static getSsrfOptions(): SsrfGuardOptions {
    return BookingConferencingService.dnsLookupOverride
      ? { dnsLookup: BookingConferencingService.dnsLookupOverride }
      : {};
  }

  private static decryptStoredSecrets(
    tenantId: string,
    providerId: VideoConferencingProviderId,
    stored?: StoredProviderConfig
  ): Record<string, string> {
    if (!stored?.encryptedSecrets) {
      return {};
    }
    return CredentialVaultService.decryptJson<Record<string, string>>(
      tenantId,
      BookingConferencingService.vaultNamespace(providerId),
      stored.encryptedSecrets
    );
  }

  private static buildMaskedProviderView(
    tenantId: string,
    def: VideoConferencingProviderDefinition,
    stored?: StoredProviderConfig,
    oauthConnected = false
  ): MaskedVideoProviderView {
    const publicConfig: Record<string, string> = {};
    for (const field of def.fields) {
      if (!field.secret) {
        const val = stored?.config?.[field.key] ?? field.defaultValue;
        if (typeof val === "string" && val.length > 0) {
          publicConfig[field.key] = val;
        }
      }
    }

    const maskedSecrets: Record<string, string> = {};
    const hasSecrets: Record<string, boolean> = {};
    let decrypted: Record<string, string> = {};

    if (stored?.encryptedSecrets) {
      decrypted = BookingConferencingService.decryptStoredSecrets(tenantId, def.id, stored);
    }

    for (const field of def.fields) {
      if (field.secret) {
        const rawVal = decrypted[field.key];
        const present = typeof rawVal === "string" && rawVal.trim().length > 0;
        hasSecrets[field.key] = present;
        if (present) {
          maskedSecrets[field.key] = CredentialVaultService.maskSecret(rawVal);
        }
      }
    }

    const allRequiredPresent = def.fields
      .filter((f) => f.required)
      .every((f) => (f.secret ? Boolean(hasSecrets[f.key]) : Boolean(publicConfig[f.key])));

    const isJitsi = def.id === "jitsi";
    const configured = isJitsi ? allRequiredPresent : Boolean(stored) && allRequiredPresent;
    const enabled = isJitsi
      ? stored
        ? Boolean(stored.enabled) && allRequiredPresent
        : allRequiredPresent
      : Boolean(stored?.enabled) && allRequiredPresent;

    const hasZoomS2S =
      def.id === "zoom" &&
      enabled &&
      Boolean(publicConfig.accountId) &&
      Boolean(publicConfig.clientId) &&
      Boolean(hasSecrets.clientSecret);

    const isLiveReady = isJitsi
      ? enabled
      : Boolean(oauthConnected || hasZoomS2S);

    return {
      id: def.id,
      name: def.name,
      description: def.description,
      authType: def.authType,
      supportsPasscode: def.supportsPasscode,
      supportsCustomServerUrl: def.supportsCustomServerUrl,
      fields: def.fields,
      configured: configured || oauthConnected,
      enabled: enabled || oauthConnected,
      oauthConnected: isJitsi ? false : Boolean(oauthConnected),
      readiness: isLiveReady ? "live" : "unconfigured",
      isSimulated: false,
      config: publicConfig,
      maskedSecrets,
      hasSecrets,
      updatedAt: stored?.updatedAt || null,
      updatedBy: stored?.updatedBy || null,
    };
  }

  // ─── 1. Video Conferencing Hub Methods ──────────────────────────────────────

  static async listProviders(tenantId: string): Promise<MaskedVideoProviderView[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
    return Promise.all(
      VIDEO_CONFERENCING_PROVIDERS.map(async (def) => {
        const oauthConnected =
          def.id === "jitsi"
            ? false
            : await MeetingOAuthBridgeService.hasConnectedOAuthProvider(
                cleanTenantId,
                def.id,
              ).catch(() => false);
        return BookingConferencingService.buildMaskedProviderView(
          cleanTenantId,
          def,
          storedMap[def.id],
          oauthConnected,
        );
      }),
    );
  }

  static async getProviderHubConnectionMap(
    tenantId: string,
  ): Promise<Record<VideoConferencingProviderId, boolean>> {
    const cleanTenantId = requireTenantId(tenantId);
    const views = await BookingConferencingService.listProviders(cleanTenantId);
    const out = {} as Record<VideoConferencingProviderId, boolean>;
    for (const view of views) {
      out[view.id] = view.readiness === "live";
    }
    return out;
  }

  /**
   * Internal server-only helper to inspect decrypted Zoom webhook settings/secrets.
   * Never return raw `webhookSecret` to unprivileged HTTP endpoints.
   */
  static async getZoomWebhookCredentials(tenantId: string): Promise<{
    tenantId: string;
    configured: boolean;
    enabled: boolean;
    accountId: string | null;
    webhookUrl: string | null;
    webhookSecret: string | null;
  }> {
    const cleanTenantId = requireTenantId(tenantId);
    const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
    const zoom = storedMap.zoom;
    const secrets = zoom
      ? BookingConferencingService.decryptStoredSecrets(cleanTenantId, "zoom", zoom)
      : {};
    const webhookSecret =
      typeof secrets.webhookSecret === "string" && secrets.webhookSecret.trim()
        ? secrets.webhookSecret.trim()
        : null;
    const accountId =
      typeof zoom?.config?.accountId === "string" && zoom.config.accountId.trim()
        ? zoom.config.accountId.trim()
        : null;
    const webhookUrl =
      typeof zoom?.config?.webhookUrl === "string" && zoom.config.webhookUrl.trim()
        ? zoom.config.webhookUrl.trim()
        : null;
    const view = BookingConferencingService.buildMaskedProviderView(
      cleanTenantId,
      VIDEO_CONFERENCING_PROVIDER_MAP.zoom,
      zoom
    );
    return {
      tenantId: cleanTenantId,
      configured: view.configured,
      enabled: view.enabled,
      accountId,
      webhookUrl,
      webhookSecret,
    };
  }

  /**
   * Resolves tenant candidates for inbound Zoom webhooks cleanly without cross-tenant leakage.
   */
  static async resolveZoomWebhookTenantCandidates(params: {
    tenantIdentifier?: string | null;
    accountId?: string | null;
  }): Promise<
    Array<{
      tenantId: string;
      accountId: string | null;
      webhookSecret: string | null;
      enabled: boolean;
    }>
  > {
    const identifier = String(params.tenantIdentifier || "").trim();
    const accountId = String(params.accountId || "").trim();

    if (identifier) {
      let resolvedId: string | null = identifier;
      if (typeof BookingConferencingService.store.resolveTenantBySlugOrId === "function") {
        resolvedId = await BookingConferencingService.store.resolveTenantBySlugOrId(identifier);
      }
      if (!resolvedId) return [];
      const creds = await BookingConferencingService.getZoomWebhookCredentials(resolvedId);
      if (accountId && creds.accountId && creds.accountId !== accountId) {
        return [];
      }
      return [
        {
          tenantId: creds.tenantId,
          accountId: creds.accountId,
          webhookSecret: creds.webhookSecret,
          enabled: creds.enabled,
        },
      ];
    }

    if (typeof BookingConferencingService.store.findTenantZoomCandidates !== "function") {
      return [];
    }
    const candidates = await BookingConferencingService.store.findTenantZoomCandidates(
      accountId || undefined
    );
    return candidates.map(({ tenantId, stored }) => {
      const secrets = BookingConferencingService.decryptStoredSecrets(tenantId, "zoom", stored);
      const webhookSecret =
        typeof secrets.webhookSecret === "string" && secrets.webhookSecret.trim()
          ? secrets.webhookSecret.trim()
          : null;
      return {
        tenantId,
        accountId: stored.config?.accountId ? String(stored.config.accountId).trim() : null,
        webhookSecret,
        enabled: Boolean(stored.enabled),
      };
    });
  }

  static async getTenantSettingJson<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const cleanTenantId = requireTenantId(tenantId);
    if (typeof BookingConferencingService.store.getSettingJson === "function") {
      return BookingConferencingService.store.getSettingJson(cleanTenantId, key, fallback);
    }
    return deepClone(fallback);
  }

  static async updateTenantSettingWithLock<T>(
    tenantId: string,
    key: string,
    fallback: T,
    updater: (current: T) => T,
    updatedBy?: string | null
  ): Promise<T> {
    const cleanTenantId = requireTenantId(tenantId);
    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const current = await BookingConferencingService.getTenantSettingJson<T>(
        cleanTenantId,
        key,
        fallback
      );
      const next = updater(current);
      if (typeof BookingConferencingService.store.saveSettingJson === "function") {
        await BookingConferencingService.store.saveSettingJson(
          cleanTenantId,
          key,
          next,
          false,
          updatedBy
        );
      }
      return next;
    });
  }

  static async saveProviderConfig(
    tenantId: string,
    providerIdRaw: string,
    input: SaveProviderConfigInput,
    actor?: string | null
  ): Promise<MaskedVideoProviderView> {
    const cleanTenantId = requireTenantId(tenantId);
    if (!isValidVideoProviderId(providerIdRaw)) {
      throw new BookingConferencingError(
        "INVALID_PROVIDER",
        `Unsupported video conferencing provider '${providerIdRaw}'. Supported: ${VIDEO_CONFERENCING_PROVIDER_IDS.join(", ")}.`,
        400
      );
    }
    if (!input || typeof input !== "object") {
      throw new BookingConferencingError("INVALID_INPUT", "Provider configuration payload is required.", 400);
    }

    const def = VIDEO_CONFERENCING_PROVIDER_MAP[providerIdRaw];

    // Collect candidate field values from nested `config`/`secrets` OR flat input properties
    const rawValues: Record<string, string | undefined> = {};
    const collectSource = (obj?: Record<string, unknown>) => {
      if (!obj || typeof obj !== "object") return;
      for (const field of def.fields) {
        const val = obj[field.key];
        if (typeof val === "string") {
          rawValues[field.key] = val.trim();
        }
      }
    };
    collectSource(input);
    collectSource(input.config);
    collectSource(input.secrets);

    // SSRF-validate every custom URL field (`serverUrl`, `webhookUrl`, etc.) BEFORE persisting
    for (const field of def.fields) {
      if (field.isCustomUrl) {
        const rawUrl = rawValues[field.key];
        if (rawUrl && rawUrl.length > 0) {
          const validated = await assertSafeOutboundUrl(rawUrl, BookingConferencingService.getSsrfOptions());
          rawValues[field.key] = validated.url.replace(/\/+$/, "");
        }
      }
    }

    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
      const existing = storedMap[def.id];
      const existingSecrets = BookingConferencingService.decryptStoredSecrets(cleanTenantId, def.id, existing);

      const clearSet = new Set(Array.isArray(input.clearSecrets) ? input.clearSecrets : []);
      const nextConfig: Record<string, string> = { ...(existing?.config || {}) };
      const nextSecrets: Record<string, string> = { ...existingSecrets };

      for (const field of def.fields) {
        const incoming = rawValues[field.key];

        if (field.secret) {
          if (clearSet.has(field.key)) {
            delete nextSecrets[field.key];
          } else if (incoming !== undefined && incoming.length > 0 && !isMaskedPlaceholder(incoming)) {
            nextSecrets[field.key] = incoming;
          }
          // Strictly ensure secret field never resides in unencrypted public config
          delete nextConfig[field.key];
          continue;
        }

        if (incoming !== undefined) {
          if (incoming.length === 0) {
            if (field.defaultValue) {
              nextConfig[field.key] = field.defaultValue;
            } else {
              delete nextConfig[field.key];
            }
          } else {
            if (field.type === "select" && field.options && !field.options.includes(incoming)) {
              throw new BookingConferencingError(
                "INVALID_INPUT",
                `Invalid value '${incoming}' for ${field.key}. Allowed: ${field.options.join(", ")}.`,
                400
              );
            }
            if (field.type === "email" && !EMAIL_REGEX.test(incoming)) {
              throw new BookingConferencingError(
                "INVALID_INPUT",
                `Invalid email address for ${field.key}.`,
                400
              );
            }
            nextConfig[field.key] = incoming;
          }
        } else if (!nextConfig[field.key] && field.defaultValue) {
          nextConfig[field.key] = field.defaultValue;
        }
      }

      const enabled = typeof input.enabled === "boolean" ? input.enabled : existing?.enabled ?? true;

      if (enabled) {
        const missing = def.fields
          .filter((f) => f.required)
          .filter((f) => !(f.secret ? nextSecrets[f.key] : nextConfig[f.key]))
          .map((f) => f.key);
        if (missing.length > 0) {
          throw new BookingConferencingError(
            "INVALID_INPUT",
            `Missing required fields for ${def.name}: ${missing.join(", ")}.`,
            400,
            { missingFields: missing }
          );
        }
      }

      const secretKeys = Object.keys(nextSecrets).filter((k) => nextSecrets[k].length > 0);
      const encryptedSecrets =
        secretKeys.length > 0
          ? CredentialVaultService.encryptJson(
              cleanTenantId,
              BookingConferencingService.vaultNamespace(def.id),
              nextSecrets
            )
          : null;

      const updatedRecord: StoredProviderConfig = {
        providerId: def.id,
        enabled,
        config: nextConfig,
        encryptedSecrets,
        secretKeys,
        updatedAt: new Date().toISOString(),
        updatedBy: actor || null,
      };

      storedMap[def.id] = updatedRecord;
      await BookingConferencingService.store.saveProviderConfigs(cleanTenantId, storedMap, actor || null);

      const oauthConnected =
        def.id === "jitsi"
          ? false
          : await MeetingOAuthBridgeService.hasConnectedOAuthProvider(cleanTenantId, def.id).catch(
              () => false,
            );
      return BookingConferencingService.buildMaskedProviderView(
        cleanTenantId,
        def,
        updatedRecord,
        oauthConnected,
      );
    });
  }

  static async provisionMeetingRoom(
    tenantId: string,
    input: ProvisionMeetingRoomInput
  ): Promise<ProvisionedMeetingRoom> {
    const cleanTenantId = requireTenantId(tenantId);
    if (!isValidVideoProviderId(input?.providerId)) {
      throw new BookingConferencingError(
        "INVALID_PROVIDER",
        `Unsupported video conferencing provider '${String(input?.providerId)}'.`,
        400
      );
    }

    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title) {
      throw new BookingConferencingError("INVALID_INPUT", "Meeting title is required.", 400);
    }

    const startDate = new Date(input.startIso);
    if (!input.startIso || Number.isNaN(startDate.getTime())) {
      throw new BookingConferencingError("INVALID_DATE", "Valid ISO-8601 startIso is required.", 400);
    }

    const durationMinutes = Number(input.durationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
      throw new BookingConferencingError(
        "INVALID_INPUT",
        "durationMinutes must be a number between 5 and 1440.",
        400
      );
    }

    const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);
    const startIso = startDate.toISOString();
    const endIso = endDate.toISOString();

    const def = VIDEO_CONFERENCING_PROVIDER_MAP[input.providerId];
    const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
    const stored = storedMap[def.id];
    const oauthConnected =
      def.id === "jitsi"
        ? false
        : await MeetingOAuthBridgeService.hasConnectedOAuthProvider(
            cleanTenantId,
            def.id,
          ).catch(() => false);
    const providerView = BookingConferencingService.buildMaskedProviderView(
      cleanTenantId,
      def,
      stored,
      oauthConnected,
    );

    const seed = [
      cleanTenantId,
      def.id,
      title,
      startIso,
      String(durationMinutes),
      input.referenceId || "",
    ].join("|");
    const hash = deterministicHex(seed);
    const passcodeProtected = input.passcodeProtected ?? def.supportsPasscode;
    const customPasscode =
      typeof input.passcode === "string" && input.passcode.trim()
        ? input.passcode.trim().slice(0, 12)
        : "";
    const passcode =
      def.supportsPasscode && passcodeProtected
        ? customPasscode || hash.slice(0, 6).toUpperCase()
        : null;

    const tenantTimezone = await BookingConferencingService.store.getTenantTimezone?.(cleanTenantId);
    const resolvedTimezone = resolveEffectiveTimezone(undefined, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE);

    let joinUrl: string;
    let hostUrl: string;
    let roomCode: string;
    let externalMeetingId: string | null = null;

    if (def.id === "jitsi") {
      if (stored && stored.enabled === false) {
        throw new BookingConferencingError(
          "PROVIDER_NOT_CONFIGURED",
          "Jitsi Meet is currently disabled for this workspace. Enable Jitsi Meet in Conferencing Settings.",
          422,
          { providerId: "jitsi", isSimulated: false, readiness: "unconfigured" },
        );
      }
      const serverBase = (stored?.config?.serverUrl || DEFAULT_JITSI_SERVER_URL).replace(/\/+$/, "");
      roomCode = `mhr-${hash.slice(0, 14)}`;
      externalMeetingId = roomCode;
      joinUrl = `${serverBase}/${roomCode}`;
      hostUrl = `${serverBase}/${roomCode}#config.startWithAudioMuted=false`;
    } else {
      // Non-Jitsi providers MUST provision through real live provider OAuth APIs — NEVER fabricate URLs!
      const storedSecrets = stored
        ? BookingConferencingService.decryptStoredSecrets(cleanTenantId, def.id, stored)
        : {};
      const hasZoomS2S =
        def.id === "zoom" &&
        Boolean(stored?.enabled) &&
        Boolean(stored?.config?.accountId) &&
        Boolean(stored?.config?.clientId) &&
        Boolean(storedSecrets.clientSecret);

      if (!oauthConnected && !hasZoomS2S) {
        throw new BookingConferencingError(
          "PROVIDER_NOT_CONFIGURED",
          `${def.name} is not connected for live room provisioning. Connect an authorized ${def.name} OAuth account first.`,
          422,
          {
            providerId: def.id,
            isSimulated: false,
            readiness: "unconfigured",
          },
        );
      }

      if (oauthConnected) {
        const liveRoom = await MeetingOAuthBridgeService.createLiveMeetingRoomStrict(
          cleanTenantId,
          def.id,
          {
            topic: title,
            startIso,
            endIso,
            durationMinutes,
            timezone: resolvedTimezone,
            passcode: passcode || undefined,
            meetingOptions: input.meetingOptions,
          },
        ).catch((err: any) => {
          throw new BookingConferencingError(
            err?.code || "PROVIDER_API_ERROR",
            err?.message || `Failed to create live ${def.name} meeting room.`,
            err?.statusCode || 502,
            { providerId: def.id, isSimulated: false },
          );
        });
        roomCode = liveRoom.roomCode;
        joinUrl = liveRoom.joinUrl;
        hostUrl = liveRoom.hostUrl;
        externalMeetingId = liveRoom.externalMeetingId;
      } else {
        // Real Zoom Server-to-Server OAuth live meeting provisioning (zero simulated fallback!)
        const fetchFn = getConferencingFetchTransport();
        const basic = Buffer.from(
          `${stored!.config.clientId}:${storedSecrets.clientSecret}`,
          "utf8",
        ).toString("base64");
        const tokenRes = await fetchFn(
          `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(
            stored!.config.accountId,
          )}`,
          {
            method: "POST",
            headers: { Authorization: `Basic ${basic}` },
          },
        );
        const tokenData: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData?.access_token) {
          throw new BookingConferencingError(
            "PROVIDER_API_ERROR",
            tokenData?.reason ||
              tokenData?.error_description ||
              `Zoom Server-to-Server OAuth token request failed (HTTP ${tokenRes.status}).`,
            tokenRes.status === 401 ? 422 : 502,
            { providerId: "zoom", isSimulated: false },
          );
        }

        const createRes = await fetchFn("https://api.zoom.us/v2/users/me/meetings", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            topic: title.slice(0, 200),
            type: 2,
            start_time: startIso.replace(/\.\d{3}Z$/, "").replace(/Z$/, "").slice(0, 19),
            duration: durationMinutes,
            timezone: resolvedTimezone,
            ...(passcode ? { password: passcode.slice(0, 10) } : {}),
            ...(input.meetingOptions?.description
              ? { agenda: input.meetingOptions.description.slice(0, 2000) }
              : {}),
          }),
        });
        const createdData: any = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createdData?.id || !createdData?.join_url) {
          throw new BookingConferencingError(
            "PROVIDER_API_ERROR",
            createdData?.message ||
              `Zoom live meeting creation failed (HTTP ${createRes.status}).`,
            createRes.status >= 400 && createRes.status < 600 ? createRes.status : 502,
            { providerId: "zoom", isSimulated: false },
          );
        }
        externalMeetingId = String(createdData.id);
        const digits = externalMeetingId.replace(/\D/g, "");
        roomCode =
          digits.length >= 10
            ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
            : externalMeetingId;
        joinUrl = String(createdData.join_url);
        hostUrl = String(createdData.start_url || createdData.join_url);
      }
    }

    const descriptionLines = [
      `Video Provider: ${def.name}`,
      `Join URL: ${joinUrl}`,
      `Room Code: ${roomCode}`,
      ...(passcode ? [`Passcode: ${passcode}`] : []),
    ];

    const ics = CalendarExportService.generateIcs(
      [
        {
          id: input.referenceId || `room-${def.id}-${hash.slice(0, 12)}`,
          title,
          description: descriptionLines.join("\n"),
          startDate: startIso,
          endDate: endIso,
          timezone: resolvedTimezone,
          location: joinUrl,
          meetingLink: joinUrl,
          status: "confirmed",
          organizerEmail: input.hostEmail || stored?.config?.defaultOwnerEmail || undefined,
          organizerName: input.hostName || undefined,
        },
      ],
      { calendarName: `${def.name} - ${title}`, tenantId: cleanTenantId, timezone: resolvedTimezone }
    );

    return {
      providerId: def.id,
      providerName: def.name,
      providerConfigured: providerView.configured || def.id === "jitsi",
      isSimulated: false,
      readiness: "live",
      externalMeetingId,
      title,
      startIso,
      endIso,
      durationMinutes,
      joinUrl,
      hostUrl,
      roomCode,
      passcode,
      ics,
    };
  }

  static async updateMeetingRoom(
    tenantId: string,
    providerIdRaw: string,
    input: {
      externalMeetingId: string;
      topic?: string;
      description?: string;
      startIso?: string;
      endIso?: string;
      durationMinutes?: number;
      timezone?: string;
    },
  ) {
    const cleanTenantId = requireTenantId(tenantId);
    if (!isValidVideoProviderId(providerIdRaw)) {
      throw new BookingConferencingError(
        "INVALID_PROVIDER",
        `Unsupported video conferencing provider '${providerIdRaw}'.`,
        400,
      );
    }
    if (providerIdRaw === "jitsi") {
      const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
      const serverBase = (
        storedMap.jitsi?.config?.serverUrl || DEFAULT_JITSI_SERVER_URL
      ).replace(/\/+$/, "");
      return {
        externalMeetingId: input.externalMeetingId,
        roomCode: input.externalMeetingId,
        joinUrl: `${serverBase}/${input.externalMeetingId}`,
        readiness: "live" as const,
        isSimulated: false as const,
      };
    }
    const adapter = VideoConferenceProviderRegistry.get(providerIdRaw);
    return adapter.updateMeeting(cleanTenantId, input);
  }

  static async cancelMeetingRoom(
    tenantId: string,
    providerIdRaw: string,
    externalMeetingId: string,
    reason?: string,
  ): Promise<boolean> {
    const cleanTenantId = requireTenantId(tenantId);
    if (!isValidVideoProviderId(providerIdRaw)) {
      throw new BookingConferencingError(
        "INVALID_PROVIDER",
        `Unsupported video conferencing provider '${providerIdRaw}'.`,
        400,
      );
    }
    if (providerIdRaw === "jitsi") {
      return true;
    }
    const adapter = VideoConferenceProviderRegistry.get(providerIdRaw);
    return adapter.cancelMeeting(cleanTenantId, externalMeetingId, reason);
  }

  // ─── 2. Appointment / Booking Slot Engine Methods ───────────────────────────

  static async listBookingTypes(
    tenantId: string,
    options?: { activeOnly?: boolean }
  ): Promise<BookingTypeRecord[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const all = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
    const filtered = options?.activeOnly ? all.filter((bt) => bt.isActive) : all;
    return filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  static async getPublicBookingType(tenantId: string, slug: string): Promise<PublicBookingTypeView> {
    const cleanTenantId = requireTenantId(tenantId);
    const cleanSlug = typeof slug === "string" ? slug.trim().toLowerCase() : "";
    if (!cleanSlug) {
      throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", "Booking page not found.", 404);
    }

    const store = BookingConferencingService.store;
    const found =
      typeof store.getBookingTypeBySlug === "function"
        ? await store.getBookingTypeBySlug(cleanTenantId, cleanSlug, true)
        : (await store.getBookingTypes(cleanTenantId)).find((bt) => bt.slug === cleanSlug && bt.isActive) || null;
    if (!found) {
      throw new BookingConferencingError(
        "BOOKING_TYPE_NOT_FOUND",
        `Active booking page '${cleanSlug}' was not found.`,
        404
      );
    }
    return toPublicBookingTypeView(found);
  }

  static async saveBookingType(
    tenantId: string,
    input: SaveBookingTypeInput,
    actor?: string | null
  ): Promise<BookingTypeRecord> {
    const cleanTenantId = requireTenantId(tenantId);
    if (!input || typeof input !== "object") {
      throw new BookingConferencingError("INVALID_INPUT", "Booking type payload is required.", 400);
    }

    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
      const existingIdx = input.id ? types.findIndex((t) => t.id === input.id) : -1;
      const existing = existingIdx !== -1 ? types[existingIdx] : null;

      if (input.id && !existing) {
        throw new BookingConferencingError(
          "BOOKING_TYPE_NOT_FOUND",
          `Booking type '${input.id}' not found.`,
          404
        );
      }

      const title =
        typeof input.title === "string" && input.title.trim()
          ? input.title.trim()
          : existing?.title || "";
      if (!title) {
        throw new BookingConferencingError("INVALID_INPUT", "Booking type title is required.", 400);
      }

      const hostName =
        typeof input.hostName === "string" && input.hostName.trim()
          ? input.hostName.trim()
          : existing?.hostName || "";
      if (!hostName) {
        throw new BookingConferencingError("INVALID_INPUT", "hostName is required.", 400);
      }

      const rawHostEmail = input.hostEmail !== undefined ? String(input.hostEmail || "").trim() : existing?.hostEmail || "";
      if (rawHostEmail && !EMAIL_REGEX.test(rawHostEmail)) {
        throw new BookingConferencingError("INVALID_INPUT", "hostEmail must be a valid email address.", 400);
      }

      const rawSlug =
        input.slug !== undefined && String(input.slug).trim().length > 0
          ? slugify(String(input.slug))
          : existing?.slug || slugify(title);
      if (!rawSlug || !SLUG_REGEX.test(rawSlug)) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          "A valid URL-safe slug (lowercase alphanumeric and hyphens) is required.",
          400
        );
      }

      const duplicate = types.find((t) => t.slug === rawSlug && t.id !== existing?.id);
      if (duplicate) {
        throw new BookingConferencingError(
          "DUPLICATE_SLUG",
          `A booking type with slug '${rawSlug}' already exists in this tenant.`,
          409
        );
      }

      const tenantTimezone = await BookingConferencingService.store.getTenantTimezone?.(cleanTenantId);
      const timezone =
        typeof input.timezone === "string" && input.timezone.trim()
          ? input.timezone.trim()
          : resolveEffectiveTimezone(existing?.timezone, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE);
      if (!isValidIanaTimezone(timezone)) {
        throw new BookingConferencingError(
          "INVALID_TIMEZONE",
          `Invalid IANA timezone '${timezone}'.`,
          400
        );
      }

      const durationMinutes =
        input.durationMinutes !== undefined ? Number(input.durationMinutes) : existing?.durationMinutes ?? 30;
      if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 480) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          "durationMinutes must be an integer between 5 and 480.",
          400
        );
      }

      const bufferBeforeMinutes =
        input.bufferBeforeMinutes !== undefined
          ? Number(input.bufferBeforeMinutes)
          : existing?.bufferBeforeMinutes ?? 0;
      if (!Number.isInteger(bufferBeforeMinutes) || bufferBeforeMinutes < 0 || bufferBeforeMinutes > 240) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          "bufferBeforeMinutes must be an integer between 0 and 240.",
          400
        );
      }

      const bufferAfterMinutes =
        input.bufferAfterMinutes !== undefined
          ? Number(input.bufferAfterMinutes)
          : existing?.bufferAfterMinutes ?? 0;
      if (!Number.isInteger(bufferAfterMinutes) || bufferAfterMinutes < 0 || bufferAfterMinutes > 240) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          "bufferAfterMinutes must be an integer between 0 and 240.",
          400
        );
      }

      const maxBookingsPerDay =
        input.maxBookingsPerDay !== undefined
          ? Number(input.maxBookingsPerDay)
          : existing?.maxBookingsPerDay ?? 0;
      if (!Number.isInteger(maxBookingsPerDay) || maxBookingsPerDay < 0 || maxBookingsPerDay > 500) {
        throw new BookingConferencingError(
          "INVALID_INPUT",
          "maxBookingsPerDay must be an integer between 0 and 500 (0 = unlimited).",
          400
        );
      }

      let conferenceProvider: VideoConferencingProviderId | null = existing?.conferenceProvider ?? null;
      if (input.conferenceProvider !== undefined) {
        if (input.conferenceProvider === null || input.conferenceProvider === "") {
          conferenceProvider = null;
        } else if (isValidVideoProviderId(input.conferenceProvider)) {
          conferenceProvider = input.conferenceProvider;
        } else {
          throw new BookingConferencingError(
            "INVALID_PROVIDER",
            `Unsupported conferenceProvider '${String(input.conferenceProvider)}'.`,
            400
          );
        }
      }

      const weeklyAvailability =
        input.weeklyAvailability !== undefined
          ? normalizeWeeklyAvailability(input.weeklyAvailability)
          : existing?.weeklyAvailability || createDefaultWeeklyAvailability();

      const nowIso = new Date().toISOString();
      const rawHostUserId =
        input.hostUserId !== undefined
          ? typeof input.hostUserId === "string" && input.hostUserId.trim()
            ? input.hostUserId.trim().slice(0, 64)
            : null
          : existing?.hostUserId ?? null;
      const record: BookingTypeRecord = {
        id: existing?.id || `bt_${crypto.randomUUID()}`,
        tenantId: cleanTenantId,
        slug: rawSlug,
        title,
        description:
          input.description !== undefined ? String(input.description || "").trim() : existing?.description || "",
        ...(rawHostUserId !== null ? { hostUserId: rawHostUserId } : {}),
        hostName,
        hostEmail: rawHostEmail,
        timezone,
        durationMinutes,
        bufferBeforeMinutes,
        bufferAfterMinutes,
        maxBookingsPerDay,
        conferenceProvider,
        weeklyAvailability,
        isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing?.isActive ?? true,
        createdBy: existing?.createdBy ?? actor ?? null,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const store = BookingConferencingService.store;
      if (typeof store.upsertBookingType === "function") {
        try {
          const saved = await store.upsertBookingType(cleanTenantId, record, actor || null);
          return deepClone(saved);
        } catch (err) {
          if (isPrismaUniqueConstraintError(err)) {
            throw new BookingConferencingError(
              "DUPLICATE_SLUG",
              `A booking type with slug '${rawSlug}' already exists in this tenant.`,
              409
            );
          }
          throw err;
        }
      }

      if (existingIdx !== -1) {
        types[existingIdx] = record;
      } else {
        types.push(record);
      }

      await store.saveBookingTypes(cleanTenantId, types, actor || null);
      return deepClone(record);
    });
  }

  static async deleteBookingType(
    tenantId: string,
    idOrSlug: string,
    actor?: string | null
  ): Promise<{ deleted: true; id: string; slug: string }> {
    const cleanTenantId = requireTenantId(tenantId);
    const lookup = typeof idOrSlug === "string" ? idOrSlug.trim() : "";
    if (!lookup) {
      throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", "Booking type not found.", 404);
    }

    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const store = BookingConferencingService.store;
      if (typeof store.deleteBookingType === "function") {
        const deleted = await store.deleteBookingType(cleanTenantId, lookup, actor || null);
        if (!deleted) {
          throw new BookingConferencingError(
            "BOOKING_TYPE_NOT_FOUND",
            `Booking type '${lookup}' not found.`,
            404
          );
        }
        return deleted;
      }

      const types = await store.getBookingTypes(cleanTenantId);
      const idx = types.findIndex((t) => t.id === lookup || t.slug === lookup.toLowerCase());
      if (idx === -1) {
        throw new BookingConferencingError(
          "BOOKING_TYPE_NOT_FOUND",
          `Booking type '${lookup}' not found.`,
          404
        );
      }
      const [removed] = types.splice(idx, 1);
      await store.saveBookingTypes(cleanTenantId, types, actor || null);
      return { deleted: true, id: removed.id, slug: removed.slug };
    });
  }

  private static resolveBookingType(
    types: BookingTypeRecord[],
    idOrSlug: string,
    publicOnly = false
  ): BookingTypeRecord {
    const cleanLookup = typeof idOrSlug === "string" ? idOrSlug.trim() : "";
    const lowerLookup = cleanLookup.toLowerCase();
    const found = types.find(
      (bt) => (bt.id === cleanLookup || bt.slug === lowerLookup) && (!publicOnly || bt.isActive)
    );
    if (!found) {
      throw new BookingConferencingError(
        "BOOKING_TYPE_NOT_FOUND",
        `Booking type '${idOrSlug}' not found.`,
        404
      );
    }
    return found;
  }

  private static computeSlotsFromState(
    bookingType: BookingTypeRecord,
    appointments: StoredBookingAppointment[],
    dateYmd: string,
    options?: { filterPastSlots?: boolean }
  ): ComputeAvailableSlotsResult {
    const { year, month, day, weekday } = parseDateYmd(dateYmd);
    const windows = bookingType.weeklyAvailability[weekday] || [];
    const confirmedOnDay = appointments.filter(
      (appt) =>
        appt.bookingTypeId === bookingType.id &&
        appt.dateYmd === dateYmd &&
        appt.status === "confirmed"
    );

    const maxPerDay = bookingType.maxBookingsPerDay;
    const confirmedCount = confirmedOnDay.length;
    const dailyLimitReached = maxPerDay > 0 && confirmedCount >= maxPerDay;
    const remainingCapacity = maxPerDay > 0 ? Math.max(0, maxPerDay - confirmedCount) : null;

    if (dailyLimitReached || windows.length === 0) {
      return {
        bookingTypeId: bookingType.id,
        slug: bookingType.slug,
        dateYmd,
        weekday,
        timezone: bookingType.timezone,
        durationMinutes: bookingType.durationMinutes,
        bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
        bufferAfterMinutes: bookingType.bufferAfterMinutes,
        maxBookingsPerDay: maxPerDay,
        confirmedCount,
        dailyLimitReached,
        remainingCapacity,
        slots: [],
      };
    }

    // Build expanded blocked intervals from existing confirmed bookings:
    // [existingStart - bufferBeforeMinutes, existingEnd + bufferAfterMinutes]
    const blockedIntervals = confirmedOnDay.map((appt) => {
      const bStart = parseTimeToMinutes(appt.startTime, false);
      const bEnd = parseTimeToMinutes(appt.endTime, true);
      const effectiveBefore = Math.max(bookingType.bufferBeforeMinutes, appt.bufferBeforeMinutes || 0);
      const effectiveAfter = Math.max(bookingType.bufferAfterMinutes, appt.bufferAfterMinutes || 0);
      return {
        start: bStart - effectiveBefore,
        end: bEnd + effectiveAfter,
      };
    });

    const slots: AvailableSlot[] = [];
    const seenStartMins = new Set<number>();

    for (const win of windows) {
      const winStart = parseTimeToMinutes(win.start, false);
      const winEnd = parseTimeToMinutes(win.end, true);

      for (
        let cursor = winStart;
        cursor + bookingType.durationMinutes <= winEnd;
        cursor += bookingType.durationMinutes
      ) {
        if (seenStartMins.has(cursor)) continue;
        seenStartMins.add(cursor);

        const slotStart = cursor;
        const slotEnd = cursor + bookingType.durationMinutes;

        const overlaps = blockedIntervals.some(
          (blocked) => slotStart < blocked.end && slotEnd > blocked.start
        );
        if (overlaps) continue;

        const startIso = zonedWallClockToUtcIso(year, month, day, slotStart, bookingType.timezone);
        if (options?.filterPastSlots && new Date(startIso).getTime() <= Date.now()) {
          continue;
        }
        const endIso = new Date(
          new Date(startIso).getTime() + bookingType.durationMinutes * 60_000
        ).toISOString();

        slots.push({
          startTime: minutesToTimeHm(slotStart),
          endTime: slotEnd === 1440 ? "24:00" : minutesToTimeHm(slotEnd),
          startIso,
          endIso,
        });
      }
    }

    return {
      bookingTypeId: bookingType.id,
      slug: bookingType.slug,
      dateYmd,
      weekday,
      timezone: bookingType.timezone,
      durationMinutes: bookingType.durationMinutes,
      bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
      bufferAfterMinutes: bookingType.bufferAfterMinutes,
      maxBookingsPerDay: maxPerDay,
      confirmedCount,
      dailyLimitReached,
      remainingCapacity,
      slots,
    };
  }

  static async computeAvailableSlots(
    tenantId: string,
    bookingTypeIdOrSlug: string,
    dateYmd: string,
    options?: { publicOnly?: boolean }
  ): Promise<ComputeAvailableSlotsResult> {
    const cleanTenantId = requireTenantId(tenantId);
    const store = BookingConferencingService.store;
    let bookingType: BookingTypeRecord | null = null;
    if (typeof store.getBookingTypeBySlug === "function" && !bookingTypeIdOrSlug.startsWith("bt_")) {
      bookingType = await store.getBookingTypeBySlug(
        cleanTenantId,
        bookingTypeIdOrSlug,
        Boolean(options?.publicOnly)
      );
    }
    if (!bookingType) {
      const types = await store.getBookingTypes(cleanTenantId);
      bookingType = BookingConferencingService.resolveBookingType(
        types,
        bookingTypeIdOrSlug,
        Boolean(options?.publicOnly)
      );
    }
    const appointments =
      typeof store.listAppointments === "function"
        ? await store.listAppointments(cleanTenantId, {
            bookingTypeId: bookingType.id,
            dateYmd: typeof dateYmd === "string" ? dateYmd.trim() : undefined,
            status: "confirmed",
          })
        : await store.getAppointments(cleanTenantId);
    return BookingConferencingService.computeSlotsFromState(bookingType, appointments, dateYmd, {
      filterPastSlots: Boolean(options?.publicOnly),
    });
  }

  static async bookAppointment(
    tenantId: string,
    bookingTypeIdOrSlug: string,
    input: BookAppointmentInput,
    options?: { publicOnly?: boolean }
  ): Promise<BookAppointmentResult> {
    const cleanTenantId = requireTenantId(tenantId);
    if (!input || typeof input !== "object") {
      throw new BookingConferencingError("INVALID_INPUT", "Booking details are required.", 400);
    }

    const inviteeName = typeof input.inviteeName === "string" ? input.inviteeName.trim() : "";
    const inviteeEmail = typeof input.inviteeEmail === "string" ? input.inviteeEmail.trim().toLowerCase() : "";
    if (!inviteeName) {
      throw new BookingConferencingError("INVALID_INPUT", "inviteeName is required.", 400);
    }
    if (!inviteeEmail || !EMAIL_REGEX.test(inviteeEmail)) {
      throw new BookingConferencingError("INVALID_INPUT", "A valid inviteeEmail is required.", 400);
    }

    const { year, month, day, weekday } = parseDateYmd(input.dateYmd);
    const normalizedDateYmd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const reqStartMin = parseTimeToMinutes(input.startTime, false);
    const normalizedStartTime = minutesToTimeHm(reqStartMin);

    const txOutcome = await BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const store = BookingConferencingService.store;
      const types = await store.getBookingTypes(cleanTenantId);
      const bookingType = BookingConferencingService.resolveBookingType(
        types,
        bookingTypeIdOrSlug,
        Boolean(options?.publicOnly)
      );
      const appointments =
        typeof store.listAppointments === "function"
          ? await store.listAppointments(cleanTenantId, {
              bookingTypeId: bookingType.id,
              dateYmd: normalizedDateYmd,
              status: "confirmed",
            })
          : await store.getAppointments(cleanTenantId);

      const reqEndMin = reqStartMin + bookingType.durationMinutes;
      const windows = bookingType.weeklyAvailability[weekday] || [];
      const fitsAvailabilityWindow = windows.some((win) => {
        const wStart = parseTimeToMinutes(win.start, false);
        const wEnd = parseTimeToMinutes(win.end, true);
        return reqStartMin >= wStart && reqEndMin <= wEnd;
      });

      if (!fitsAvailabilityWindow) {
        throw new BookingConferencingError(
          "SLOT_OUTSIDE_AVAILABILITY",
          `Slot ${normalizedStartTime} on ${normalizedDateYmd} is outside host availability windows.`,
          400
        );
      }

      const confirmedOnDay = appointments.filter(
        (appt) =>
          appt.bookingTypeId === bookingType.id &&
          appt.dateYmd === normalizedDateYmd &&
          appt.status === "confirmed"
      );

      if (bookingType.maxBookingsPerDay > 0 && confirmedOnDay.length >= bookingType.maxBookingsPerDay) {
        throw new BookingConferencingError(
          "SLOT_ALREADY_BOOKED",
          `Daily booking limit (${bookingType.maxBookingsPerDay}) reached for ${normalizedDateYmd}.`,
          409
        );
      }

      const overlappingExisting = confirmedOnDay.find((appt) => {
        const bStart = parseTimeToMinutes(appt.startTime, false);
        const bEnd = parseTimeToMinutes(appt.endTime, true);
        const effectiveBefore = Math.max(bookingType.bufferBeforeMinutes, appt.bufferBeforeMinutes || 0);
        const effectiveAfter = Math.max(bookingType.bufferAfterMinutes, appt.bufferAfterMinutes || 0);
        const blockedStart = bStart - effectiveBefore;
        const blockedEnd = bEnd + effectiveAfter;
        return reqStartMin < blockedEnd && reqEndMin > blockedStart;
      });

      if (overlappingExisting) {
        throw new BookingConferencingError(
          "SLOT_ALREADY_BOOKED",
          `Slot ${normalizedStartTime} on ${normalizedDateYmd} conflicts with an existing booking or buffer window.`,
          409,
          {
            dateYmd: normalizedDateYmd,
            startTime: normalizedStartTime,
          }
        );
      }

      const duplicateInviteeSlot = confirmedOnDay.find(
        (appt) =>
          appt.inviteeEmail.toLowerCase() === inviteeEmail &&
          appt.startTime === normalizedStartTime
      );
      if (duplicateInviteeSlot) {
        throw new BookingConferencingError(
          "DUPLICATE_BOOKING",
          `An active appointment already exists for ${inviteeEmail} on ${normalizedDateYmd} at ${normalizedStartTime}.`,
          409,
          { dateYmd: normalizedDateYmd, startTime: normalizedStartTime }
        );
      }

      const startIso = zonedWallClockToUtcIso(year, month, day, reqStartMin, bookingType.timezone);
      if (options?.publicOnly && new Date(startIso).getTime() <= Date.now()) {
        throw new BookingConferencingError(
          "SLOT_IN_PAST",
          "Selected time slot has already passed. Please choose an upcoming time slot.",
          400,
          { dateYmd: normalizedDateYmd, startTime: normalizedStartTime }
        );
      }
      const endIso = new Date(
        new Date(startIso).getTime() + bookingType.durationMinutes * 60_000
      ).toISOString();

      let resolvedHostUserId: string | null = bookingType.hostUserId || bookingType.createdBy || null;
      if (typeof BookingConferencingService.store.checkHostCalendarConflict === "function") {
        const bufferedStart = new Date(new Date(startIso).getTime() - bookingType.bufferBeforeMinutes * 60_000);
        const bufferedEnd = new Date(new Date(endIso).getTime() + bookingType.bufferAfterMinutes * 60_000);
        const hostCheck = await BookingConferencingService.store.checkHostCalendarConflict({
          tenantId: cleanTenantId,
          bookingType,
          windowStart: bufferedStart,
          windowEnd: bufferedEnd,
        });
        if (hostCheck.hostUserId) resolvedHostUserId = hostCheck.hostUserId;
        if (hostCheck.hasConflict) {
          throw new BookingConferencingError(
            "HOST_CALENDAR_CONFLICT",
            hostCheck.reason || `Host calendar has an overlapping commitment on ${normalizedDateYmd} at ${normalizedStartTime}.`,
            409,
            { dateYmd: normalizedDateYmd, startTime: normalizedStartTime }
          );
        }
      }

      const endTime = reqEndMin === 1440 ? "24:00" : minutesToTimeHm(reqEndMin);
      const bookingId = `bk_${crypto.randomUUID()}`;
      const cancelToken = crypto.randomBytes(24).toString("hex");
      const cancelTokenHash = hashToken(cancelToken);

      const notes = typeof input.notes === "string" ? input.notes.trim() : "";
      const nowIso = new Date().toISOString();
      const effectiveHostUserId = resolveAppointmentHostKey(bookingType, resolvedHostUserId);

      // CHK-06.09: Persist appointment inside the DB lock WITHOUT external video/Pusher HTTP I/O
      let storedRecord: StoredBookingAppointment = {
        id: bookingId,
        tenantId: cleanTenantId,
        bookingTypeId: bookingType.id,
        bookingTypeSlug: bookingType.slug,
        bookingTypeTitle: bookingType.title,
        hostUserId: effectiveHostUserId,
        linkedEventId: null,
        dateYmd: normalizedDateYmd,
        startTime: normalizedStartTime,
        endTime,
        startIso,
        endIso,
        timezone: bookingType.timezone,
        durationMinutes: bookingType.durationMinutes,
        bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
        bufferAfterMinutes: bookingType.bufferAfterMinutes,
        inviteeName,
        inviteeEmail,
        notes,
        status: "confirmed",
        conferenceProvider: bookingType.conferenceProvider,
        joinUrl: null,
        roomCode: null,
        passcode: null,
        cancelTokenHash,
        cancelledAt: null,
        cancellationReason: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (typeof store.createAppointment === "function") {
        try {
          storedRecord = await store.createAppointment(cleanTenantId, storedRecord, {
            hostUserId: effectiveHostUserId,
            linkedEventId: null,
          });
        } catch (err) {
          if (isPrismaUniqueConstraintError(err)) {
            throw new BookingConferencingError(
              "SLOT_ALREADY_BOOKED",
              `Slot ${normalizedStartTime} on ${normalizedDateYmd} conflicts with an existing active booking.`,
              409,
              {
                dateYmd: normalizedDateYmd,
                startTime: normalizedStartTime,
                constraint: "booking_appointments_active_slot_unique_idx",
              }
            );
          }
          throw err;
        }
      } else {
        appointments.push(storedRecord);
        await store.saveAppointments(cleanTenantId, appointments, null);
      }

      return {
        storedRecord,
        bookingType,
        resolvedHostUserId,
        cancelToken,
        notes,
        bookingId,
        startIso,
        endIso,
      };
    });

    // CHK-06.09: External video provisioning & Pusher broadcasts execute AFTER DB lock commits!
    const store = BookingConferencingService.store;
    const {
      storedRecord: committedRecord,
      bookingType,
      resolvedHostUserId,
      cancelToken,
      notes,
      bookingId,
      startIso,
      endIso,
    } = txOutcome;

    let finalRecord = committedRecord;
    let provisionedRoom: ProvisionedMeetingRoom | null = null;
    if (bookingType.conferenceProvider) {
      provisionedRoom = await BookingConferencingService.provisionMeetingRoom(cleanTenantId, {
        providerId: bookingType.conferenceProvider,
        title: `${bookingType.title} — ${inviteeName}`,
        startIso,
        durationMinutes: bookingType.durationMinutes,
        hostEmail: bookingType.hostEmail || undefined,
        hostName: bookingType.hostName,
        referenceId: bookingId,
      });

      if (provisionedRoom) {
        finalRecord = {
          ...committedRecord,
          joinUrl: provisionedRoom.joinUrl || null,
          roomCode: provisionedRoom.roomCode || null,
          passcode: provisionedRoom.passcode || null,
          updatedAt: new Date().toISOString(),
        };
        try {
          if (typeof (store as any).updateAppointment === "function") {
            finalRecord = await (store as any).updateAppointment(cleanTenantId, finalRecord.id, {
              joinUrl: finalRecord.joinUrl,
              roomCode: finalRecord.roomCode,
              passcode: finalRecord.passcode,
            });
          } else {
            const dbClient = getDb();
            if (dbClient?.bookingAppointment?.updateMany) {
              await dbClient.bookingAppointment.updateMany({
                where: { id: finalRecord.id, tenantId: cleanTenantId },
                data: {
                  joinUrl: finalRecord.joinUrl,
                  roomCode: finalRecord.roomCode,
                  passcode: finalRecord.passcode,
                },
              });
            }
          }
        } catch (persistErr: any) {
          console.warn("[BookingConferencing] Post-commit joinUrl update warning:", persistErr?.message);
        }
      }
    }

    if (typeof store.onAppointmentConfirmed === "function") {
      await store.onAppointmentConfirmed({
        tenantId: cleanTenantId,
        bookingType,
        appointment: finalRecord,
        hostUserId: resolvedHostUserId,
      });
    }

    const icsDescriptionLines = [
      `Appointment: ${bookingType.title}`,
      `Host: ${bookingType.hostName}`,
      `Invitee: ${inviteeName} (${inviteeEmail})`,
      ...(provisionedRoom
        ? [
            `Video Provider: ${provisionedRoom.providerName}`,
            `Join URL: ${provisionedRoom.joinUrl}`,
            `Room Code: ${provisionedRoom.roomCode}`,
            ...(provisionedRoom.passcode ? [`Passcode: ${provisionedRoom.passcode}`] : []),
          ]
        : []),
      ...(notes ? [`Notes: ${notes}`] : []),
    ];

    const ics = CalendarExportService.generateIcs(
      [
        {
          id: bookingId,
          title: `${bookingType.title} (${bookingType.hostName} / ${inviteeName})`,
          description: icsDescriptionLines.join("\n"),
          startDate: startIso,
          endDate: endIso,
          timezone: bookingType.timezone,
          location: provisionedRoom?.joinUrl || bookingType.hostName,
          meetingLink: provisionedRoom?.joinUrl || null,
          status: "confirmed",
          organizerName: bookingType.hostName,
          organizerEmail: bookingType.hostEmail || undefined,
        },
      ],
      { calendarName: bookingType.title, tenantId: cleanTenantId, timezone: bookingType.timezone }
    );

    return {
      booking: sanitizeAppointmentView(finalRecord),
      joinUrl: provisionedRoom?.joinUrl || null,
      roomCode: provisionedRoom?.roomCode || null,
      passcode: provisionedRoom?.passcode || null,
      cancelToken,
      ics,
    };
  }

  static async cancelAppointment(
    tenantId: string,
    bookingIdOrToken: string,
    reason?: string,
    options?: { tokenOnly?: boolean; actor?: string | null }
  ): Promise<CancelAppointmentResult> {
    const cleanTenantId = requireTenantId(tenantId);
    const lookup = typeof bookingIdOrToken === "string" ? bookingIdOrToken.trim() : "";
    if (!lookup) {
      throw new BookingConferencingError("BOOKING_NOT_FOUND", "Booking not found.", 404);
    }

    const tokenDigest = hashToken(lookup);

    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const store = BookingConferencingService.store;
      let existing: StoredBookingAppointment | null = null;
      let legacyAppointments: StoredBookingAppointment[] | null = null;
      let legacyIdx = -1;

      if (
        typeof store.findAppointmentByIdOrToken === "function" &&
        typeof store.updateAppointmentStatus === "function"
      ) {
        existing = await store.findAppointmentByIdOrToken(
          cleanTenantId,
          lookup,
          tokenDigest,
          Boolean(options?.tokenOnly)
        );
      } else {
        legacyAppointments = await store.getAppointments(cleanTenantId);
        legacyIdx = legacyAppointments.findIndex((appt) => {
          const matchesToken = safeHashEquals(appt.cancelTokenHash, tokenDigest);
          if (options?.tokenOnly) {
            return matchesToken;
          }
          return appt.id === lookup || matchesToken;
        });
        existing = legacyIdx !== -1 ? legacyAppointments[legacyIdx] : null;
      }

      if (!existing) {
        throw new BookingConferencingError(
          "BOOKING_NOT_FOUND",
          "Booking appointment not found or cancellation token is invalid.",
          404
        );
      }

      if (existing.status === "cancelled") {
        return {
          booking: sanitizeAppointmentView(existing),
          alreadyCancelled: true,
          slotReleased: true,
        };
      }

      const nowIso = new Date().toISOString();
      const cancellationReason = typeof reason === "string" && reason.trim() ? reason.trim() : null;
      let updated: StoredBookingAppointment;

      if (typeof store.updateAppointmentStatus === "function" && !legacyAppointments) {
        updated = await store.updateAppointmentStatus(
          cleanTenantId,
          existing.id,
          {
            status: "cancelled",
            cancelledAt: nowIso,
            cancellationReason,
          },
          options?.actor || null
        );
      } else {
        updated = {
          ...existing,
          status: "cancelled",
          cancelledAt: nowIso,
          cancellationReason,
          updatedAt: nowIso,
        };
        legacyAppointments![legacyIdx] = updated;
        await store.saveAppointments(cleanTenantId, legacyAppointments!, options?.actor || null);
      }

      if (typeof store.onAppointmentCancelled === "function") {
        await store.onAppointmentCancelled({
          tenantId: cleanTenantId,
          appointment: updated,
        });
      }

      return {
        booking: sanitizeAppointmentView(updated),
        alreadyCancelled: false,
        slotReleased: true,
      };
    });
  }

  static async listBookings(
    tenantId: string,
    filters?: ListBookingsFilters
  ): Promise<BookingAppointmentView[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const store = BookingConferencingService.store;
    const appointments =
      typeof store.listAppointments === "function"
        ? await store.listAppointments(cleanTenantId, filters)
        : await store.getAppointments(cleanTenantId);

    return appointments
      .filter((appt) => {
        if (filters?.status && filters.status !== "all" && appt.status !== filters.status) {
          return false;
        }
        if (filters?.dateYmd && appt.dateYmd !== filters.dateYmd) {
          return false;
        }
        if (filters?.bookingTypeId && appt.bookingTypeId !== filters.bookingTypeId) {
          return false;
        }
        if (
          filters?.bookingTypeSlug &&
          appt.bookingTypeSlug !== filters.bookingTypeSlug.trim().toLowerCase()
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.startIso.localeCompare(b.startIso))
      .map(sanitizeAppointmentView);
  }
}

export { SsrfGuardError };
