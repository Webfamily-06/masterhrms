import crypto from "crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { getTenantContext, getTenantDb } from "../context/tenant-context";
import { CalendarExportService } from "./calendar-export.service";
import { CalendarConflictService } from "./calendar-conflict.service";
import { NotificationService } from "./notification.service";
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
 * MASTERHRMS — Appointment / Bookings Slot Engine & Unified 6-Provider Video Conferencing Hub
 *
 * Consolidates WorkDo's Appointment, Bookings, Meeting Hub, Zoom, Google Meet,
 * Jitsi, Zoho Meeting, Livestorm, and Whereby add-ons into:
 *  1. Unified 6-Provider Video Conferencing Hub with AES-256-GCM tenant-bound
 *     CredentialVaultService secret encryption, strictly masked reads, SSRF
 *     egress validation on custom server/webhook URLs, and deterministic room
 *     provisioning + RFC-5545 `.ics` invite generation.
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

// ─── Video Conferencing Provider Catalog (Exact 6 WorkDo Providers) ───────────

export const VIDEO_CONFERENCING_PROVIDER_IDS = [
  "zoom",
  "google_meet",
  "jitsi",
  "zoho_meeting",
  "livestorm",
  "whereby",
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
const WHEREBY_ROOM_MODES = ["normal", "group"] as const;
const DEFAULT_JITSI_SERVER_URL = "https://meet.jit.si";

export const VIDEO_CONFERENCING_PROVIDERS: readonly VideoConferencingProviderDefinition[] = [
  {
    id: "zoom",
    name: "Zoom Meetings",
    description: "Zoom Server-to-Server OAuth meetings with passcode and host join links.",
    authType: "oauth_s2s",
    supportsPasscode: true,
    supportsCustomServerUrl: false,
    fields: [
      { key: "accountId", label: "Account ID", type: "text", required: true, secret: false },
      { key: "clientId", label: "Client ID", type: "text", required: true, secret: false },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
      { key: "webhookSecret", label: "Webhook Secret Token", type: "password", required: false, secret: true },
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
    description: "Hosted or self-hosted Jitsi Meet server with optional JWT authentication.",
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
        placeholder: "https://meet.jit.si",
      },
      { key: "jwtAppId", label: "JWT App ID", type: "text", required: false, secret: false },
      { key: "jwtSecret", label: "JWT Signing Secret", type: "password", required: false, secret: true },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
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
      { key: "orgId", label: "Organization ID", type: "text", required: true, secret: false },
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
    id: "livestorm",
    name: "Livestorm Webinars",
    description: "Livestorm instant webinar and video engagement rooms via API token.",
    authType: "api_token",
    supportsPasscode: false,
    supportsCustomServerUrl: false,
    fields: [
      { key: "apiToken", label: "API Token", type: "password", required: true, secret: true },
      { key: "defaultOwnerEmail", label: "Default Owner Email", type: "email", required: true, secret: false },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
    ],
  },
  {
    id: "whereby",
    name: "Whereby Embedded Rooms",
    description: "Whereby browser-native video rooms supporting normal and group room modes.",
    authType: "api_key",
    supportsPasscode: false,
    supportsCustomServerUrl: false,
    fields: [
      { key: "apiKey", label: "API Key", type: "password", required: true, secret: true },
      {
        key: "roomMode",
        label: "Room Mode",
        type: "select",
        required: false,
        secret: false,
        defaultValue: "normal",
        options: WHEREBY_ROOM_MODES,
      },
      { key: "subdomain", label: "Workspace Subdomain", type: "text", required: false, secret: false },
      { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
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
  referenceId?: string;
}

export interface ProvisionedMeetingRoom {
  providerId: VideoConferencingProviderId;
  providerName: string;
  providerConfigured: boolean;
  isSimulated: boolean;
  readiness: "live" | "planned";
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
  getAppointments(tenantId: string): Promise<StoredBookingAppointment[]>;
  saveAppointments(
    tenantId: string,
    appointments: StoredBookingAppointment[],
    updatedBy?: string | null
  ): Promise<void>;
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

class PrismaBookingConferencingStore implements BookingConferencingStore {
  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb(tenantId);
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
    const rows = await this.readSetting<BookingTypeRecord[]>(tenantId, BOOKING_TYPES_SETTING_KEY, []);
    return Array.isArray(rows) ? rows : [];
  }

  async saveBookingTypes(tenantId: string, types: BookingTypeRecord[], updatedBy?: string | null) {
    await this.writeSetting(tenantId, BOOKING_TYPES_SETTING_KEY, types, false, updatedBy);
  }

  async getAppointments(tenantId: string) {
    const rows = await this.readSetting<StoredBookingAppointment[]>(
      tenantId,
      BOOKING_APPOINTMENTS_SETTING_KEY,
      []
    );
    return Array.isArray(rows) ? rows : [];
  }

  async saveAppointments(
    tenantId: string,
    appointments: StoredBookingAppointment[],
    updatedBy?: string | null
  ) {
    await this.writeSetting(tenantId, BOOKING_APPOINTMENTS_SETTING_KEY, appointments, false, updatedBy);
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
    let hostUserId: string | null = bookingType.createdBy || null;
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
    const ownerUserId = params.hostUserId || params.bookingType.createdBy;
    if (!ownerUserId || typeof db?.calendarEvent?.create !== "function") return;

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

function deterministicDigits(seed: string, length: number): string {
  const hex = deterministicHex(seed);
  let digits = "";
  for (let i = 0; i < hex.length && digits.length < length; i += 2) {
    const byte = Number.parseInt(hex.slice(i, i + 2), 16);
    digits += String(byte % 10);
  }
  // Avoid leading zero for numeric meeting IDs
  if (digits.startsWith("0")) {
    digits = "8" + digits.slice(1);
  }
  return digits.slice(0, length);
}

function deterministicMeetCode(seed: string): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz";
  const hex = deterministicHex(seed);
  let chars = "";
  for (let i = 0; i < 10; i++) {
    const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    chars += alphabet[byte % alphabet.length];
  }
  return `${chars.slice(0, 3)}-${chars.slice(3, 7)}-${chars.slice(7, 10)}`;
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
    stored?: StoredProviderConfig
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

    return {
      id: def.id,
      name: def.name,
      description: def.description,
      authType: def.authType,
      supportsPasscode: def.supportsPasscode,
      supportsCustomServerUrl: def.supportsCustomServerUrl,
      fields: def.fields,
      configured: Boolean(stored) && allRequiredPresent,
      enabled: Boolean(stored?.enabled) && allRequiredPresent,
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
    return VIDEO_CONFERENCING_PROVIDERS.map((def) =>
      BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, storedMap[def.id])
    );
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
            if (field.key === "subdomain" && !SUBDOMAIN_REGEX.test(incoming.toLowerCase())) {
              throw new BookingConferencingError(
                "INVALID_INPUT",
                "Whereby subdomain must contain only lowercase letters, numbers, and hyphens.",
                400
              );
            }
            nextConfig[field.key] = field.key === "subdomain" ? incoming.toLowerCase() : incoming;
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

      return BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, updatedRecord);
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
    const providerView = BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, stored);

    if (def.id !== "jitsi" && (!providerView.configured || !providerView.enabled)) {
      throw new BookingConferencingError(
        "PROVIDER_NOT_CONFIGURED",
        !providerView.configured
          ? `${def.name} credentials are not configured for this workspace. Configure ${def.name} in Conferencing Settings or use Jitsi Meet.`
          : `${def.name} is currently disabled for this workspace. Enable ${def.name} in Conferencing Settings or use Jitsi Meet.`,
        422
      );
    }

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
    const passcode =
      def.supportsPasscode && passcodeProtected ? hash.slice(0, 6).toUpperCase() : null;

    let joinUrl: string;
    let hostUrl: string;
    let roomCode: string;

    switch (def.id) {
      case "zoom": {
        const meetingNum = deterministicDigits(seed, 11);
        roomCode = `${meetingNum.slice(0, 3)}-${meetingNum.slice(3, 7)}-${meetingNum.slice(7)}`;
        const pwdQuery = passcode ? `?pwd=${passcode}` : "";
        joinUrl = `https://zoom.us/j/${meetingNum}${pwdQuery}`;
        hostUrl = `https://zoom.us/s/${meetingNum}?role=host${passcode ? `&pwd=${passcode}` : ""}`;
        break;
      }
      case "google_meet": {
        roomCode = deterministicMeetCode(seed);
        joinUrl = `https://meet.google.com/${roomCode}`;
        hostUrl = `https://meet.google.com/${roomCode}?authuser=0`;
        break;
      }
      case "jitsi": {
        const serverUrl = (stored?.config?.serverUrl || DEFAULT_JITSI_SERVER_URL).replace(/\/+$/, "");
        roomCode = `mhr-${hash.slice(0, 12)}`;
        joinUrl = `${serverUrl}/${roomCode}`;
        hostUrl = `${serverUrl}/${roomCode}#config.startWithAudioMuted=false`;
        break;
      }
      case "zoho_meeting": {
        const rawDc = stored?.config?.dataCenter || "com";
        const dc = (ZOHO_DATA_CENTERS as readonly string[]).includes(rawDc) ? rawDc : "com";
        const meetingKey = deterministicDigits(seed, 10);
        roomCode = meetingKey;
        joinUrl = `https://meeting.zoho.${dc}/meeting/join?key=${meetingKey}`;
        hostUrl = `https://meeting.zoho.${dc}/meeting/start?key=${meetingKey}`;
        break;
      }
      case "livestorm": {
        roomCode = `ls-${hash.slice(0, 12)}`;
        joinUrl = `https://app.livestorm.co/p/${roomCode}`;
        hostUrl = `https://app.livestorm.co/p/${roomCode}/live`;
        break;
      }
      case "whereby": {
        const rawSub = stored?.config?.subdomain;
        const sub = rawSub && SUBDOMAIN_REGEX.test(rawSub) ? rawSub : "rooms";
        roomCode = `wb-${hash.slice(0, 12)}`;
        joinUrl = `https://${sub}.whereby.com/${roomCode}`;
        hostUrl = `https://${sub}.whereby.com/${roomCode}?roomKey=host-${hash.slice(12, 20)}`;
        break;
      }
    }

    const descriptionLines = [
      `Video Provider: ${def.name}`,
      `Join URL: ${joinUrl}`,
      `Room Code: ${roomCode}`,
      ...(passcode ? [`Passcode: ${passcode}`] : []),
    ];

    const tenantTimezone = await BookingConferencingService.store.getTenantTimezone?.(cleanTenantId);
    const resolvedTimezone = resolveEffectiveTimezone(undefined, tenantTimezone, DEFAULT_CALENDAR_TIMEZONE);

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
      providerConfigured: providerView.configured,
      isSimulated: def.id !== "jitsi",
      readiness: def.id === "jitsi" ? "live" : "planned",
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

    const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
    const found = types.find((bt) => bt.slug === cleanSlug && bt.isActive);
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
      const record: BookingTypeRecord = {
        id: existing?.id || `bt_${crypto.randomUUID()}`,
        tenantId: cleanTenantId,
        slug: rawSlug,
        title,
        description:
          input.description !== undefined ? String(input.description || "").trim() : existing?.description || "",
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

      if (existingIdx !== -1) {
        types[existingIdx] = record;
      } else {
        types.push(record);
      }

      await BookingConferencingService.store.saveBookingTypes(cleanTenantId, types, actor || null);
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
      const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
      const idx = types.findIndex((t) => t.id === lookup || t.slug === lookup.toLowerCase());
      if (idx === -1) {
        throw new BookingConferencingError(
          "BOOKING_TYPE_NOT_FOUND",
          `Booking type '${lookup}' not found.`,
          404
        );
      }
      const [removed] = types.splice(idx, 1);
      await BookingConferencingService.store.saveBookingTypes(cleanTenantId, types, actor || null);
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
    const [types, appointments] = await Promise.all([
      BookingConferencingService.store.getBookingTypes(cleanTenantId),
      BookingConferencingService.store.getAppointments(cleanTenantId),
    ]);
    const bookingType = BookingConferencingService.resolveBookingType(
      types,
      bookingTypeIdOrSlug,
      Boolean(options?.publicOnly)
    );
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

    return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
      const [types, appointments] = await Promise.all([
        BookingConferencingService.store.getBookingTypes(cleanTenantId),
        BookingConferencingService.store.getAppointments(cleanTenantId),
      ]);
      const bookingType = BookingConferencingService.resolveBookingType(
        types,
        bookingTypeIdOrSlug,
        Boolean(options?.publicOnly)
      );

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

      let resolvedHostUserId: string | null = bookingType.createdBy || null;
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
      }

      const notes = typeof input.notes === "string" ? input.notes.trim() : "";
      const nowIso = new Date().toISOString();

      const storedRecord: StoredBookingAppointment = {
        id: bookingId,
        tenantId: cleanTenantId,
        bookingTypeId: bookingType.id,
        bookingTypeSlug: bookingType.slug,
        bookingTypeTitle: bookingType.title,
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
        joinUrl: provisionedRoom?.joinUrl || null,
        roomCode: provisionedRoom?.roomCode || null,
        passcode: provisionedRoom?.passcode || null,
        cancelTokenHash,
        cancelledAt: null,
        cancellationReason: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      appointments.push(storedRecord);
      await BookingConferencingService.store.saveAppointments(cleanTenantId, appointments, null);

      if (typeof BookingConferencingService.store.onAppointmentConfirmed === "function") {
        await BookingConferencingService.store.onAppointmentConfirmed({
          tenantId: cleanTenantId,
          bookingType,
          appointment: storedRecord,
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
        booking: sanitizeAppointmentView(storedRecord),
        joinUrl: provisionedRoom?.joinUrl || null,
        roomCode: provisionedRoom?.roomCode || null,
        passcode: provisionedRoom?.passcode || null,
        cancelToken,
        ics,
      };
    });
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
      const appointments = await BookingConferencingService.store.getAppointments(cleanTenantId);
      const idx = appointments.findIndex((appt) => {
        const matchesToken = safeHashEquals(appt.cancelTokenHash, tokenDigest);
        if (options?.tokenOnly) {
          return matchesToken;
        }
        return appt.id === lookup || matchesToken;
      });

      if (idx === -1) {
        throw new BookingConferencingError(
          "BOOKING_NOT_FOUND",
          "Booking appointment not found or cancellation token is invalid.",
          404
        );
      }

      const existing = appointments[idx];
      if (existing.status === "cancelled") {
        return {
          booking: sanitizeAppointmentView(existing),
          alreadyCancelled: true,
          slotReleased: true,
        };
      }

      const nowIso = new Date().toISOString();
      const updated: StoredBookingAppointment = {
        ...existing,
        status: "cancelled",
        cancelledAt: nowIso,
        cancellationReason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
        updatedAt: nowIso,
      };
      appointments[idx] = updated;
      await BookingConferencingService.store.saveAppointments(
        cleanTenantId,
        appointments,
        options?.actor || null
      );
      if (typeof BookingConferencingService.store.onAppointmentCancelled === "function") {
        await BookingConferencingService.store.onAppointmentCancelled({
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
    const appointments = await BookingConferencingService.store.getAppointments(cleanTenantId);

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
