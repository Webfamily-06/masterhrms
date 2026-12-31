import crypto from "crypto";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { CredentialVaultService } from "./security/credential-vault.service";
import { resolveTenantCoreModules } from "./core-modules.service";
import { AttendanceService } from "./attendance.service";

/**
 * MASTERHRMS — Unified Mobile Super-App Orchestration Service (Phase 6 Wave 1)
 *
 * Replaces WorkDo's 5 fragmented single-purpose mobile apps (Attendance, Projects,
 * Sales, CRM Leads, Support Tickets) with a single dynamic RBAC-driven Expo
 * Super-App backend providing:
 *  1. Dynamic RBAC & Tenant-Entitlement Bootstrap Manifest (`buildBootstrapManifest`)
 *     — unauthorized or unentitled modules are strictly omitted.
 *  2. GPS-Validated Idempotent Offline Punch Sync (`syncOfflinePunches`)
 *     — bounds-checks latitude [-90, 90] & longitude [-180, 180], rejects future
 *       skew > 24h, and deduplicates replays by `${tenantId}:${userId}:${offlineClientUuid}`.
 *  3. Vault-Encrypted Push Device Registry (`registerPushDevice`, `listPushDevices`,
 *     `unregisterPushDevice`)
 *     — encrypts Expo/FCM/APNs tokens with AES-256-GCM bound to
 *       `${tenantId}:mobile_push:${userId}:${deviceId}` AAD and returns strictly
 *       masked tokens on every read/write API.
 *  4. Cross-Tenant-Isolated Unified Approvals (`listUnifiedApprovals`,
 *     `createMobileApprovalItem`, `decideApproval`)
 *     — enforces HTTP 409 `ALREADY_DECIDED` double-decision idempotency.
 */

export const MOBILE_SUPERAPP_SETTING_GROUP = "mobile_superapp";

const KEY_OFFLINE_PUNCHES = "mobile_offline_punches";
const KEY_PUSH_DEVICES = "mobile_push_devices";
const KEY_UNIFIED_APPROVALS = "mobile_unified_approvals";

const MAX_OFFLINE_QUEUE_SIZE = 50;
const MAX_FUTURE_PUNCH_SKEW_MS = 24 * 60 * 60 * 1000; // 24 hours
const MIN_VALID_PUNCH_TIMESTAMP_MS = Date.UTC(2000, 0, 1);

function getDb(): any {
  return proxiedPrisma as any;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type MobileSuperappErrorCode =
  | "INVALID_TENANT"
  | "INVALID_USER"
  | "INVALID_INPUT"
  | "BATCH_LIMIT_EXCEEDED"
  | "INVALID_DEVICE_ID"
  | "INVALID_PLATFORM"
  | "INVALID_PUSH_TOKEN"
  | "DEVICE_NOT_FOUND"
  | "INVALID_DECISION"
  | "APPROVAL_FORBIDDEN"
  | "APPROVAL_NOT_FOUND"
  | "ALREADY_DECIDED";

export class MobileSuperappError extends Error {
  public readonly code: MobileSuperappErrorCode;
  public readonly statusCode: number;

  constructor(code: MobileSuperappErrorCode, message: string, statusCode = 400) {
    super(message);
    this.name = "MobileSuperappError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// ─── Super-App Module Catalog (9 Modules Consolidating 5 WorkDo Apps) ────────

export const MOBILE_SUPERAPP_MODULE_KEYS = [
  "attendance",
  "projects",
  "sales",
  "leads",
  "tickets",
  "ess",
  "approvals",
  "chat",
  "calendar",
] as const;

export type MobileSuperAppModuleKey = (typeof MOBILE_SUPERAPP_MODULE_KEYS)[number];

export interface MobileSuperAppModuleDefinition {
  key: MobileSuperAppModuleKey;
  label: string;
  route: string;
  icon: string;
  description: string;
  /** True for the 5 consolidated WorkDo single-purpose mobile apps. */
  workdoMobileApp: boolean;
  workdoEquivalent?: string;
  /** Empty means always entitled as part of core HRMS platform. */
  entitlementSlugs: readonly string[];
  /** RBAC permissions that grant view access to non-admin users. */
  viewPermissions: readonly string[];
  createPermissions: readonly string[];
  approvePermissions: readonly string[];
}

export const MOBILE_SUPERAPP_MODULES: readonly MobileSuperAppModuleDefinition[] = [
  {
    key: "attendance",
    label: "Attendance",
    route: "/(tabs)/attendance",
    icon: "map-pin",
    description: "Geo-fenced, biometric, selfie, and offline-resilient attendance tracking.",
    workdoMobileApp: true,
    workdoEquivalent: "WorkDo Attendance App",
    entitlementSlugs: [],
    viewPermissions: [],
    createPermissions: [],
    approvePermissions: [
      "hrm.attendance.approve",
      "attendance.approve",
      "hrm.attendance.manage",
      "approvals.manage",
    ],
  },
  {
    key: "projects",
    label: "Projects",
    route: "/apps/projects",
    icon: "briefcase",
    description: "Project workspaces, task boards, milestone progress, and team execution.",
    workdoMobileApp: true,
    workdoEquivalent: "WorkDo Project Management App",
    entitlementSlugs: [
      "projects",
      "project",
      "product_projects",
      "project-management",
      "project-workspace",
    ],
    viewPermissions: [
      "project.dashboard.view",
      "project.projects.view",
      "project.tasks.view",
      "projects.view",
      "project.view",
    ],
    createPermissions: [
      "project.projects.create",
      "project.tasks.create",
      "project.tasks.manage",
      "project.manage",
      "projects.create",
      "projects.manage",
    ],
    approvePermissions: [
      "project.projects.manage",
      "project.tasks.approve",
      "project.manage",
    ],
  },
  {
    key: "sales",
    label: "Sales & Orders",
    route: "/apps/sales",
    icon: "shopping-bag",
    description: "Field sales orders, POS billing summaries, and invoice management.",
    workdoMobileApp: true,
    workdoEquivalent: "WorkDo Field Sales App",
    entitlementSlugs: [
      "commerce",
      "sales",
      "pos",
      "ecommerce",
      "e-commerce",
      "invoicing",
      "product_sales",
      "product_pos",
      "commerce-sales",
      "field-sales",
    ],
    viewPermissions: [
      "sales.view",
      "commerce.sales.view",
      "invoices.view",
      "finance.invoices.view",
      "pos.sales.view",
      "commerce.orders.view",
    ],
    createPermissions: [
      "sales.create",
      "sales.manage",
      "commerce.sales.create",
      "commerce.sales.manage",
      "invoices.create",
      "finance.invoices.create",
      "pos.sales.create",
    ],
    approvePermissions: [
      "sales.approve",
      "sales.manage",
      "commerce.sales.approve",
      "invoices.approve",
    ],
  },
  {
    key: "leads",
    label: "CRM Leads",
    route: "/apps/leads",
    icon: "target",
    description: "CRM lead capture, qualification pipelines, stage transitions, and follow-ups.",
    workdoMobileApp: true,
    workdoEquivalent: "WorkDo CRM Lead Management App",
    entitlementSlugs: ["crm", "leads", "product_crm", "sales-crm", "crm-leads"],
    viewPermissions: ["crm.leads.view", "crm.deals.view", "crm.view", "leads.view"],
    createPermissions: [
      "crm.leads.create",
      "crm.leads.manage",
      "crm.deals.create",
      "crm.manage",
      "leads.create",
    ],
    approvePermissions: ["crm.leads.manage", "crm.deals.approve", "crm.manage"],
  },
  {
    key: "tickets",
    label: "Support Tickets",
    route: "/apps/tickets",
    icon: "life-buoy",
    description: "Internal IT/HR helpdesk tickets, SLA tracking, and support replies.",
    workdoMobileApp: true,
    workdoEquivalent: "WorkDo Support Ticket App",
    entitlementSlugs: [
      "support",
      "helpdesk",
      "tickets",
      "support-ticket",
      "service-requests",
      "product_support",
    ],
    viewPermissions: [
      "support.tickets.view",
      "support.view",
      "hrm.helpdesk",
      "hrm.helpdesk.view",
      "helpdesk.view",
      "tickets.view",
    ],
    createPermissions: [
      "support.tickets.create",
      "hrm.helpdesk",
      "hrm.helpdesk.create",
      "tickets.create",
    ],
    approvePermissions: [
      "support.tickets.manage",
      "support.tickets.approve",
      "hrm.helpdesk.manage",
      "helpdesk.manage",
    ],
  },
  {
    key: "ess",
    label: "Self-Service",
    route: "/(tabs)/home",
    icon: "user",
    description: "Employee self-service hub for payslips, leave requests, profile, and EWA.",
    workdoMobileApp: false,
    entitlementSlugs: [],
    viewPermissions: [],
    createPermissions: [],
    approvePermissions: ["approvals.manage", "leave.approve", "hrm.leave.approve"],
  },
  {
    key: "approvals",
    label: "Approvals",
    route: "/(tabs)/requests",
    icon: "check-circle",
    description: "Unified manager and HR approval inbox for leave, expenses, and regularizations.",
    workdoMobileApp: false,
    entitlementSlugs: [],
    viewPermissions: [
      "approvals.manage",
      "approvals.view",
      "leave.approve",
      "hrm.leave.approve",
      "hrm.attendance.approve",
      "expense.approve",
    ],
    createPermissions: ["approvals.manage"],
    approvePermissions: [
      "approvals.manage",
      "leave.approve",
      "hrm.leave.approve",
      "hrm.attendance.approve",
      "expense.approve",
    ],
  },
  {
    key: "chat",
    label: "Team Chat",
    route: "/chat",
    icon: "message-circle",
    description: "Real-time workspace messaging, channels, and company announcements.",
    workdoMobileApp: false,
    entitlementSlugs: [],
    viewPermissions: [],
    createPermissions: [],
    approvePermissions: [],
  },
  {
    key: "calendar",
    label: "Calendar",
    route: "/apps/calendar",
    icon: "calendar",
    description: "Shift rosters, holidays, team meetings, and booking schedules.",
    workdoMobileApp: false,
    entitlementSlugs: [],
    viewPermissions: [],
    createPermissions: [],
    approvePermissions: [],
  },
] as const;

export const MOBILE_SUPERAPP_MODULES_BY_KEY: Readonly<
  Record<MobileSuperAppModuleKey, MobileSuperAppModuleDefinition>
> = MOBILE_SUPERAPP_MODULES.reduce(
  (acc, def) => {
    acc[def.key] = def;
    return acc;
  },
  {} as Record<MobileSuperAppModuleKey, MobileSuperAppModuleDefinition>
);

const DEFAULT_ENTITLED_SLUGS = [
  "hrms",
  "projects",
  "commerce",
  "sales",
  "crm",
  "support",
  "helpdesk",
] as const;

const WORKSPACE_ADMIN_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "company_admin",
  "owner",
  "administrator",
]);

const HR_ROLES = new Set([
  "hr",
  "hr_admin",
  "hr_manager",
  "hr_administrator",
  "human_resources",
  "people_ops",
]);

const MANAGER_ROLES = new Set([
  "manager",
  "reporting_manager",
  "team_lead",
  "department_head",
]);

const RESTRICTED_EXTERNAL_ROLES = new Set([
  "guest",
  "external",
  "external_viewer",
  "readonly_auditor",
  "client_readonly",
]);

// ─── Data Models & Contracts ─────────────────────────────────────────────────

export interface MobileSuperAppModuleDescriptor {
  key: MobileSuperAppModuleKey;
  label: string;
  route: string;
  enabled: boolean;
  canCreate: boolean;
  canApprove: boolean;
  badgeCount?: number;
  description?: string;
  icon?: string;
  workdoMobileApp?: boolean;
}

export interface MobileBootstrapInput {
  tenantId: string;
  userId: string;
  roles?: readonly string[];
  permissions?: readonly string[];
  entitledSlugs?: readonly string[];
  tenantName?: string;
  primaryColor?: string;
  timezone?: string;
}

export interface MobileBootstrapManifest {
  tenantId: string;
  userId: string;
  generatedAt: string;
  branding: {
    tenantName: string;
    primaryColor: string;
    timezone: string;
  };
  modules: MobileSuperAppModuleDescriptor[];
  enabledModuleKeys: MobileSuperAppModuleKey[];
  offlinePolicy: {
    maxQueueSize: number;
    requireGpsOnFieldVisit: boolean;
  };
  counts: {
    pendingApprovals: number;
    registeredDevices: number;
  };
}

export type OfflinePunchType = "check_in" | "check_out";
export type OfflineCaptureMode = "offline_sync" | "selfie_mobile" | "field_gps" | "office_gps" | "wfh";

export interface OfflinePunchSyncInput {
  offlineClientUuid?: string;
  clientPunchId?: string;
  punchType?: string;
  direction?: string;
  type?: string;
  captureMode?: string;
  punchTime?: string;
  punchedAt?: string;
  latitude?: number | null;
  longitude?: number | null;
  note?: string | null;
}

export interface StoredOfflinePunchRecord {
  punchId: string;
  dedupeKey: string;
  tenantId: string;
  userId: string;
  employeeId?: string | null;
  attendanceId?: string | null;
  offlineClientUuid: string;
  punchType: OfflinePunchType;
  captureMode: OfflineCaptureMode;
  punchTime: string;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  syncedAt: string;
}

export interface OfflinePunchSyncItemResult {
  offlineClientUuid: string;
  status: "synced" | "duplicate" | "rejected";
  punchId?: string;
  attendanceId?: string;
  syncedToCoreAttendance?: boolean;
  dedupeKey?: string;
  punchType?: OfflinePunchType;
  punchTime?: string;
  latitude?: number | null;
  longitude?: number | null;
  syncedAt?: string;
  code?: string;
  reason?: string;
  retryable?: boolean;
}

export interface OfflinePunchSyncSummary {
  total: number;
  syncedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  results: OfflinePunchSyncItemResult[];
}

export type PushDevicePlatform = "ios" | "android" | "web";

export interface RegisterPushDeviceInput {
  deviceId: string;
  platform: PushDevicePlatform | string;
  pushToken: string;
  appVersion?: string | null;
  deviceName?: string | null;
}

export interface StoredPushDeviceRecord {
  id: string;
  tenantId: string;
  userId: string;
  deviceId: string;
  platform: PushDevicePlatform;
  /** AES-256-GCM versioned Vault envelope (`v1:<iv>:<tag>:<cipher>`). Plaintext push token is NEVER stored. */
  encryptedTokenEnvelope: string;
  maskedPushToken: string;
  appVersion: string | null;
  deviceName: string | null;
  registeredAt: string;
  updatedAt: string;
}

export interface SafePushDeviceRegistration {
  id: string;
  tenantId: string;
  userId: string;
  deviceId: string;
  platform: PushDevicePlatform;
  maskedPushToken: string;
  hasPushToken: true;
  appVersion: string | null;
  deviceName: string | null;
  registeredAt: string;
  updatedAt: string;
}

export type MobileApprovalCategory =
  | "leave"
  | "regularization"
  | "expense"
  | "profile_change"
  | "purchase_order"
  | "timesheet"
  | "other";

export type MobileApprovalStatus = "pending" | "approved" | "rejected";

export interface MobileApprovalItem {
  id: string;
  tenantId: string;
  category: MobileApprovalCategory;
  title: string;
  description: string | null;
  requesterId: string;
  requesterName: string;
  assignedApproverId: string | null;
  amount: number | null;
  currency: string | null;
  metadata: Record<string, unknown>;
  status: MobileApprovalStatus;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionComment: string | null;
}

export interface CreateMobileApprovalInput {
  id?: string;
  category?: MobileApprovalCategory;
  title: string;
  description?: string | null;
  requesterId: string;
  requesterName: string;
  assignedApproverId?: string | null;
  amount?: number | null;
  currency?: string | null;
  metadata?: Record<string, unknown>;
}

export interface ListUnifiedApprovalsOptions {
  roles?: readonly string[];
  permissions?: readonly string[];
  status?: MobileApprovalStatus | "all";
}

export interface UnifiedApprovalsResult {
  items: MobileApprovalItem[];
  summary: {
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    total: number;
  };
  canApprove: boolean;
}

export interface DecideApprovalInput {
  actorId: string;
  decision: "approved" | "rejected" | string;
  comment?: string | null;
  roles?: readonly string[];
  permissions?: readonly string[];
}

export type TenantEntitlementResolverFn = (tenantId: string) => Promise<string[] | undefined>;

// ─── Persistence Store Interface (Prisma Setting + Injectable In-Memory) ─────

export interface MobileSuperappStore {
  loadOfflinePunches(tenantId: string): Promise<Record<string, StoredOfflinePunchRecord>>;
  saveOfflinePunches(
    tenantId: string,
    punches: Record<string, StoredOfflinePunchRecord>,
    actorId?: string | null
  ): Promise<void>;

  loadPushDevices(tenantId: string): Promise<StoredPushDeviceRecord[]>;
  savePushDevices(
    tenantId: string,
    devices: StoredPushDeviceRecord[],
    actorId?: string | null
  ): Promise<void>;

  loadApprovals(tenantId: string): Promise<MobileApprovalItem[]>;
  saveApprovals(
    tenantId: string,
    approvals: MobileApprovalItem[],
    actorId?: string | null
  ): Promise<void>;
}

// ─── Validation & Normalization Helpers ──────────────────────────────────────

function validateTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new MobileSuperappError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
    throw new MobileSuperappError(
      "INVALID_TENANT",
      "Valid isolated tenantId is required and cannot contain ':' or null bytes.",
      400
    );
  }
  return clean;
}

function validateUserId(userId: string): string {
  if (typeof userId !== "string") {
    throw new MobileSuperappError("INVALID_USER", "userId must be a non-empty string.", 400);
  }
  const clean = userId.trim();
  if (!clean || clean.includes("\0")) {
    throw new MobileSuperappError("INVALID_USER", "userId must be a valid non-empty string.", 400);
  }
  return clean;
}

function normalizeRoleName(role: string): string {
  return String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeRoles(roles?: readonly string[]): string[] {
  if (!Array.isArray(roles)) return [];
  return Array.from(new Set(roles.map(normalizeRoleName).filter(Boolean)));
}

function normalizePermissions(permissions?: readonly string[]): string[] {
  if (!Array.isArray(permissions)) return [];
  return Array.from(
    new Set(
      permissions
        .map((p) => String(p || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

function hasAnyPermission(
  required: readonly string[],
  granted: readonly string[]
): boolean {
  if (required.length === 0) return true;
  if (granted.length === 0) return false;
  return required.some((code) => matchesPermissionCode(code, granted));
}

function hasWorkspaceAdminRole(normalizedRoles: readonly string[]): boolean {
  return normalizedRoles.some((r) => WORKSPACE_ADMIN_ROLES.has(r));
}

function hasHrRole(normalizedRoles: readonly string[]): boolean {
  return normalizedRoles.some((r) => HR_ROLES.has(r));
}

function hasManagerRole(normalizedRoles: readonly string[]): boolean {
  return normalizedRoles.some((r) => MANAGER_ROLES.has(r));
}

function hasApproverAuthority(
  normalizedRoles: readonly string[],
  normalizedPermissions: readonly string[]
): boolean {
  if (
    hasWorkspaceAdminRole(normalizedRoles) ||
    hasHrRole(normalizedRoles) ||
    hasManagerRole(normalizedRoles)
  ) {
    return true;
  }
  return hasAnyPermission(
    MOBILE_SUPERAPP_MODULES_BY_KEY.approvals.viewPermissions,
    normalizedPermissions
  );
}

function isEssEligibleRole(normalizedRoles: readonly string[]): boolean {
  if (normalizedRoles.length === 0) return true;
  return normalizedRoles.some((r) => !RESTRICTED_EXTERNAL_ROLES.has(r));
}

function sanitizeHexColor(color: string | undefined): string {
  if (typeof color === "string" && /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(color.trim())) {
    return color.trim();
  }
  return "#0d6efd";
}

function buildPushVaultNamespace(userId: string, deviceId: string): string {
  return `mobile_push:${userId}:${deviceId}`;
}

function validatePushTokenFormat(rawToken: string): string {
  if (typeof rawToken !== "string") {
    throw new MobileSuperappError("INVALID_PUSH_TOKEN", "pushToken must be a string.", 400);
  }
  const token = rawToken.trim();
  if (!token || /[\s\x00-\x1f]/.test(token)) {
    throw new MobileSuperappError(
      "INVALID_PUSH_TOKEN",
      "pushToken must be non-empty and cannot contain whitespace or control characters.",
      400
    );
  }

  // Expo push token strict format validation when prefixed with Expo/Exponent
  if (/^expo(nent)?pushtoken\[/i.test(token)) {
    if (!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,}\]$/.test(token)) {
      throw new MobileSuperappError(
        "INVALID_PUSH_TOKEN",
        "Malformed Expo push token. Expected format: ExponentPushToken[<token>].",
        400
      );
    }
    return token;
  }

  // FCM / APNs / WebPush registration tokens must be at least 16 chars
  if (token.length < 16 || token.length > 4096) {
    throw new MobileSuperappError(
      "INVALID_PUSH_TOKEN",
      "Push token must be a valid Expo token or an FCM/APNs token between 16 and 4096 characters.",
      400
    );
  }

  return token;
}

function toSafePushDevice(record: StoredPushDeviceRecord): SafePushDeviceRegistration {
  return {
    id: record.id,
    tenantId: record.tenantId,
    userId: record.userId,
    deviceId: record.deviceId,
    platform: record.platform,
    maskedPushToken: record.maskedPushToken,
    hasPushToken: true,
    appVersion: record.appVersion,
    deviceName: record.deviceName,
    registeredAt: record.registeredAt,
    updatedAt: record.updatedAt,
  };
}

// ─── Prisma Setting Persistence Store ────────────────────────────────────────

export class PrismaMobileSuperappStore implements MobileSuperappStore {
  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb();
    if (!db?.setting?.findFirst) return deepClone(fallback);

    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: MOBILE_SUPERAPP_SETTING_GROUP,
        key,
      },
    });

    if (!row?.valueJson || typeof row.valueJson !== "object") {
      return deepClone(fallback);
    }
    const payload = row.valueJson as any;
    if (payload.data !== undefined) {
      return deepClone(payload.data as T);
    }
    return deepClone(fallback);
  }

  private async writeSetting<T>(
    tenantId: string,
    key: string,
    data: T,
    actorId?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting) return;

    const valueJson = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      data: deepClone(data),
    };

    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: MOBILE_SUPERAPP_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
        update: {
          group: MOBILE_SUPERAPP_SETTING_GROUP,
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: MOBILE_SUPERAPP_SETTING_GROUP,
        key,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: valueJson as any,
          updatedBy: actorId || null,
          version: { increment: 1 },
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: MOBILE_SUPERAPP_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
      });
    }
  }

  async loadOfflinePunches(tenantId: string): Promise<Record<string, StoredOfflinePunchRecord>> {
    return this.readSetting<Record<string, StoredOfflinePunchRecord>>(
      tenantId,
      KEY_OFFLINE_PUNCHES,
      {}
    );
  }

  async saveOfflinePunches(
    tenantId: string,
    punches: Record<string, StoredOfflinePunchRecord>,
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_OFFLINE_PUNCHES, punches, actorId);
  }

  async loadPushDevices(tenantId: string): Promise<StoredPushDeviceRecord[]> {
    return this.readSetting<StoredPushDeviceRecord[]>(tenantId, KEY_PUSH_DEVICES, []);
  }

  async savePushDevices(
    tenantId: string,
    devices: StoredPushDeviceRecord[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_PUSH_DEVICES, devices, actorId);
  }

  async loadApprovals(tenantId: string): Promise<MobileApprovalItem[]> {
    return this.readSetting<MobileApprovalItem[]>(tenantId, KEY_UNIFIED_APPROVALS, []);
  }

  async saveApprovals(
    tenantId: string,
    approvals: MobileApprovalItem[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSetting(tenantId, KEY_UNIFIED_APPROVALS, approvals, actorId);
  }
}

// ─── Injectable In-Memory Store (Deterministic DB-Free Testing) ──────────────

export class InMemoryMobileSuperappStore implements MobileSuperappStore {
  private readonly offlinePunchesByTenant = new Map<
    string,
    Record<string, StoredOfflinePunchRecord>
  >();
  private readonly pushDevicesByTenant = new Map<string, StoredPushDeviceRecord[]>();
  private readonly approvalsByTenant = new Map<string, MobileApprovalItem[]>();

  async loadOfflinePunches(tenantId: string): Promise<Record<string, StoredOfflinePunchRecord>> {
    return deepClone(this.offlinePunchesByTenant.get(tenantId) || {});
  }

  async saveOfflinePunches(
    tenantId: string,
    punches: Record<string, StoredOfflinePunchRecord>
  ): Promise<void> {
    this.offlinePunchesByTenant.set(tenantId, deepClone(punches));
  }

  async loadPushDevices(tenantId: string): Promise<StoredPushDeviceRecord[]> {
    return deepClone(this.pushDevicesByTenant.get(tenantId) || []);
  }

  async savePushDevices(tenantId: string, devices: StoredPushDeviceRecord[]): Promise<void> {
    this.pushDevicesByTenant.set(tenantId, deepClone(devices));
  }

  async loadApprovals(tenantId: string): Promise<MobileApprovalItem[]> {
    return deepClone(this.approvalsByTenant.get(tenantId) || []);
  }

  async saveApprovals(tenantId: string, approvals: MobileApprovalItem[]): Promise<void> {
    this.approvalsByTenant.set(tenantId, deepClone(approvals));
  }

  getRawSnapshot() {
    return {
      offlinePunches: Object.fromEntries(this.offlinePunchesByTenant.entries()),
      pushDevices: Object.fromEntries(this.pushDevicesByTenant.entries()),
      approvals: Object.fromEntries(this.approvalsByTenant.entries()),
    };
  }
}

// ─── MobileSuperappService ───────────────────────────────────────────────────

export class MobileSuperappService {
  private static store: MobileSuperappStore = new PrismaMobileSuperappStore();
  private static entitlementResolver: TenantEntitlementResolverFn | null = null;

  static setStore(store: MobileSuperappStore): void {
    MobileSuperappService.store = store;
  }

  static getStore(): MobileSuperappStore {
    return MobileSuperappService.store;
  }

  static resetStore(): void {
    MobileSuperappService.store = new PrismaMobileSuperappStore();
  }

  static setEntitlementResolver(resolver: TenantEntitlementResolverFn | null): void {
    MobileSuperappService.entitlementResolver = resolver;
  }

  static resetEntitlementResolver(): void {
    MobileSuperappService.entitlementResolver = null;
  }

  /**
   * Resolves active tenant suite/addon slugs from Core Modules + active TenantAddons.
   * Returns `undefined` when DB tables are not available (e.g. minimal DB-free mocks),
   * letting `buildBootstrapManifest` fall back to default core platform entitlements.
   */
  static async resolveTenantEntitlements(tenantId: string): Promise<string[] | undefined> {
    const cleanTenantId = validateTenantId(tenantId);
    if (MobileSuperappService.entitlementResolver) {
      return MobileSuperappService.entitlementResolver(cleanTenantId);
    }

    const db = getDb();
    if (typeof db?.tenantModule?.findMany !== "function") {
      return undefined;
    }

    try {
      const slugs = new Set<string>(["hrms"]);
      const coreModules = await resolveTenantCoreModules(cleanTenantId);
      for (const mod of coreModules) {
        if (mod.effectiveEnabled) {
          slugs.add(mod.key.toLowerCase());
          if (mod.key === "commerce") {
            slugs.add("sales");
            slugs.add("pos");
          }
          if (mod.key === "support") {
            slugs.add("helpdesk");
          }
        }
      }

      if (typeof db?.tenantAddon?.findMany === "function") {
        const now = new Date();
        const activeAddons = await db.tenantAddon.findMany({
          where: {
            tenantId: cleanTenantId,
            status: { in: ["active", "trial"] },
          },
          select: { addonSlug: true, trialEndsAt: true },
        });
        for (const addon of activeAddons) {
          if (!addon.trialEndsAt || new Date(addon.trialEndsAt) > now) {
            if (typeof addon.addonSlug === "string" && addon.addonSlug.trim()) {
              slugs.add(addon.addonSlug.trim().toLowerCase());
            }
          }
        }
      }

      return Array.from(slugs);
    } catch {
      return undefined;
    }
  }

  /**
   * Dynamically builds the tenant + RBAC gated Super-App manifest.
   * Unauthorized or unentitled modules are strictly excluded from `modules` and `enabledModuleKeys`.
   */
  static async buildBootstrapManifest(
    input: MobileBootstrapInput
  ): Promise<MobileBootstrapManifest> {
    const tenantId = validateTenantId(input.tenantId);
    const userId = validateUserId(input.userId);
    const normalizedRoles = normalizeRoles(input.roles);
    const normalizedPermissions = normalizePermissions(input.permissions);

    const isAdmin = hasWorkspaceAdminRole(normalizedRoles);
    const isHr = hasHrRole(normalizedRoles);
    const isManager = hasManagerRole(normalizedRoles);
    const isApprover = hasApproverAuthority(normalizedRoles, normalizedPermissions);
    const essEligible = isEssEligibleRole(normalizedRoles);
    const isSalesManagerRole = normalizedRoles.some((r) =>
      ["sales_manager", "crm_manager", "sales_lead", "account_executive"].includes(r)
    );

    const effectiveEntitledSet = new Set<string>(
      (input.entitledSlugs !== undefined ? input.entitledSlugs : DEFAULT_ENTITLED_SLUGS)
        .map((s) => String(s || "").trim().toLowerCase())
        .filter(Boolean)
    );

    const isTenantEntitled = (def: MobileSuperAppModuleDefinition): boolean => {
      if (def.entitlementSlugs.length === 0) return true;
      return def.entitlementSlugs.some((slug) => effectiveEntitledSet.has(slug));
    };

    const [devices, approvalsView] = await Promise.all([
      MobileSuperappService.listPushDevices(tenantId, userId),
      isApprover
        ? MobileSuperappService.listUnifiedApprovals(tenantId, userId, {
            roles: normalizedRoles,
            permissions: normalizedPermissions,
            status: "pending",
          })
        : Promise.resolve<UnifiedApprovalsResult>({
            items: [],
            summary: { pendingCount: 0, approvedCount: 0, rejectedCount: 0, total: 0 },
            canApprove: false,
          }),
    ]);

    const pendingApprovalsCount = isApprover ? approvalsView.summary.pendingCount : 0;

    const modules: MobileSuperAppModuleDescriptor[] = [];

    for (const def of MOBILE_SUPERAPP_MODULES) {
      const tenantEntitled = isTenantEntitled(def);
      if (!tenantEntitled) {
        continue;
      }

      let enabled = false;
      let canCreate = false;
      let canApprove = false;

      switch (def.key) {
        case "attendance": {
          enabled = true;
          canCreate = true;
          canApprove =
            isApprover || hasAnyPermission(def.approvePermissions, normalizedPermissions);
          break;
        }
        case "projects": {
          enabled = isAdmin || isHr || hasAnyPermission(def.viewPermissions, normalizedPermissions);
          canCreate =
            enabled && (isAdmin || isHr || hasAnyPermission(def.createPermissions, normalizedPermissions));
          canApprove =
            enabled &&
            (isAdmin || isHr || isManager || hasAnyPermission(def.approvePermissions, normalizedPermissions));
          break;
        }
        case "sales": {
          enabled = isAdmin || hasAnyPermission(def.viewPermissions, normalizedPermissions);
          canCreate =
            enabled &&
            (isAdmin ||
              isSalesManagerRole ||
              hasAnyPermission(def.createPermissions, normalizedPermissions));
          canApprove =
            enabled &&
            (isAdmin || hasAnyPermission(def.approvePermissions, normalizedPermissions));
          break;
        }
        case "leads": {
          enabled = isAdmin || hasAnyPermission(def.viewPermissions, normalizedPermissions);
          canCreate =
            enabled &&
            (isAdmin ||
              isSalesManagerRole ||
              hasAnyPermission(def.createPermissions, normalizedPermissions));
          canApprove =
            enabled &&
            (isAdmin || hasAnyPermission(def.approvePermissions, normalizedPermissions));
          break;
        }
        case "tickets": {
          const hasExplicitTicketPerm = hasAnyPermission(
            def.viewPermissions,
            normalizedPermissions
          );
          enabled = isAdmin || hasExplicitTicketPerm || essEligible;
          canCreate =
            enabled &&
            (isAdmin ||
              essEligible ||
              hasAnyPermission(def.createPermissions, normalizedPermissions));
          canApprove =
            enabled &&
            (isAdmin || hasAnyPermission(def.approvePermissions, normalizedPermissions));
          break;
        }
        case "ess": {
          enabled = isAdmin || essEligible;
          canCreate = enabled;
          canApprove = isApprover;
          break;
        }
        case "approvals": {
          enabled = isApprover;
          canCreate = isAdmin;
          canApprove = enabled;
          break;
        }
        case "chat": {
          enabled = isAdmin || essEligible;
          canCreate = enabled;
          canApprove = isAdmin;
          break;
        }
        case "calendar": {
          enabled = isAdmin || essEligible;
          canCreate = enabled;
          canApprove = isAdmin || isHr || isManager;
          break;
        }
      }

      if (!enabled) {
        continue;
      }

      modules.push({
        key: def.key,
        label: def.label,
        route: def.route,
        enabled: true,
        canCreate,
        canApprove,
        ...(def.key === "approvals" ? { badgeCount: pendingApprovalsCount } : {}),
        description: def.description,
        icon: def.icon,
        workdoMobileApp: def.workdoMobileApp,
      });
    }

    return {
      tenantId,
      userId,
      generatedAt: new Date().toISOString(),
      branding: {
        tenantName: input.tenantName?.trim() || "Master HRMS",
        primaryColor: sanitizeHexColor(input.primaryColor),
        timezone: input.timezone?.trim() || "Asia/Kolkata",
      },
      modules,
      enabledModuleKeys: modules.map((m) => m.key),
      offlinePolicy: {
        maxQueueSize: MAX_OFFLINE_QUEUE_SIZE,
        requireGpsOnFieldVisit: true,
      },
      counts: {
        pendingApprovals: pendingApprovalsCount,
        registeredDevices: devices.length,
      },
    };
  }

  /**
   * Synchronizes queued offline attendance punches with strict GPS bounds validation,
   * future-timestamp protection (>24h rejected), idempotent deduplication keyed by
   * `${tenantId}:${userId}:${offlineClientUuid}`, and authoritative core Attendance
   * persistence via `AttendanceService.recordPunch`.
   */
  static async syncOfflinePunches(
    tenantId: string,
    userId: string,
    punches: readonly OfflinePunchSyncInput[],
    options?: { now?: Date; employeeId?: string; ipAddress?: string }
  ): Promise<OfflinePunchSyncSummary> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);

    if (!Array.isArray(punches)) {
      throw new MobileSuperappError("INVALID_INPUT", "punches must be an array.", 400);
    }
    if (punches.length > MAX_OFFLINE_QUEUE_SIZE) {
      throw new MobileSuperappError(
        "BATCH_LIMIT_EXCEEDED",
        `Offline sync batch size (${punches.length}) exceeds maximum allowed limit of ${MAX_OFFLINE_QUEUE_SIZE}.`,
        400
      );
    }

    const now = options?.now instanceof Date ? options.now : new Date();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();

    const storedPunches = await MobileSuperappService.store.loadOfflinePunches(cleanTenantId);
    const results: OfflinePunchSyncItemResult[] = [];

    const RETRYABLE_ERROR_CODES = new Set([
      "RATE_LIMITED",
      "TEMPORARY_FAILURE",
      "DB_TIMEOUT",
      "SERVICE_UNAVAILABLE",
      "NETWORK_ERROR",
      "LOCK_TIMEOUT",
      "TRY_AGAIN",
      "P1001",
      "P1002",
      "P1008",
      "P2024",
      "P2034",
      "ETIMEDOUT",
      "ECONNRESET",
      "ECONNREFUSED",
      "DEADLOCK",
    ]);

    const classifyCoreAttendanceError = (
      err: unknown
    ): { code: string; reason: string; retryable: boolean } => {
      const anyErr = err as { code?: unknown; statusCode?: unknown; status?: unknown; message?: unknown } | null;
      const rawCode = typeof anyErr?.code === "string" ? anyErr.code.trim().toUpperCase() : "";
      const statusNum =
        typeof anyErr?.statusCode === "number"
          ? anyErr.statusCode
          : typeof anyErr?.status === "number"
            ? anyErr.status
            : undefined;
      const rawMsg =
        typeof anyErr?.message === "string" && anyErr.message.trim()
          ? anyErr.message.trim()
          : "Failed to persist offline attendance punch.";

      if (rawCode && RETRYABLE_ERROR_CODES.has(rawCode)) {
        const mappedCode =
          rawCode.startsWith("P10") || rawCode === "P2024" || rawCode === "ETIMEDOUT"
            ? "DB_TIMEOUT"
            : rawCode === "P2034" || rawCode === "DEADLOCK"
              ? "LOCK_TIMEOUT"
              : rawCode;
        return { code: mappedCode, reason: rawMsg, retryable: true };
      }
      if (statusNum === 429) {
        return { code: rawCode || "RATE_LIMITED", reason: rawMsg, retryable: true };
      }
      if (statusNum !== undefined && statusNum >= 500) {
        return { code: rawCode || "SERVICE_UNAVAILABLE", reason: rawMsg, retryable: true };
      }
      if (/timeout|deadlock|rate limit|temporar|econnreset|unavailable|too many connections/i.test(rawMsg)) {
        return { code: rawCode || "DB_TIMEOUT", reason: rawMsg, retryable: true };
      }
      if (rawCode === "PERIOD_LOCKED" || statusNum === 423) {
        return { code: "PERIOD_LOCKED", reason: rawMsg, retryable: false };
      }
      if (statusNum !== undefined && statusNum >= 400 && statusNum < 500) {
        return { code: rawCode || "ATTENDANCE_REJECTED", reason: rawMsg, retryable: false };
      }
      if (/not found/i.test(rawMsg)) {
        return { code: rawCode || "EMPLOYEE_NOT_FOUND", reason: rawMsg, retryable: false };
      }
      return { code: rawCode || "TEMPORARY_FAILURE", reason: rawMsg, retryable: true };
    };

    const normalizePunchDirection = (raw: OfflinePunchSyncInput): OfflinePunchType | null => {
      const candidate = String(raw?.punchType ?? raw?.direction ?? raw?.type ?? "")
        .trim()
        .toLowerCase();
      if (candidate === "check_in" || candidate === "in" || candidate === "checkin") {
        return "check_in";
      }
      if (candidate === "check_out" || candidate === "out" || candidate === "checkout") {
        return "check_out";
      }
      return null;
    };

    let resolvedEmployeeId: string | null =
      typeof options?.employeeId === "string" && options.employeeId.trim()
        ? options.employeeId.trim()
        : null;
    let employeeLookupError: { code: string; reason: string; retryable: boolean } | null = null;

    if (!resolvedEmployeeId) {
      try {
        const emp = await rawPrisma.employee?.findFirst?.({
          where: { tenantId: cleanTenantId, userId: cleanUserId },
          select: { id: true },
        });
        resolvedEmployeeId = emp?.id ?? null;
      } catch (err) {
        employeeLookupError = classifyCoreAttendanceError(err);
      }
    }

    let syncedCount = 0;
    let duplicateCount = 0;
    let rejectedCount = 0;
    let shouldSaveStore = false;

    interface ValidatedPunch {
      index: number;
      rawUuid: string;
      punchType: OfflinePunchType;
      captureMode: OfflineCaptureMode;
      parsedDate: Date;
      parsedMs: number;
      latitude: number | null;
      longitude: number | null;
      note: string | null;
    }

    const validatedPunches: ValidatedPunch[] = [];

    for (let i = 0; i < punches.length; i += 1) {
      const rawPunch = punches[i];
      const rawUuid =
        rawPunch && typeof rawPunch.offlineClientUuid === "string" && rawPunch.offlineClientUuid.trim()
          ? rawPunch.offlineClientUuid.trim()
          : rawPunch && typeof rawPunch.clientPunchId === "string"
            ? rawPunch.clientPunchId.trim()
            : "";

      if (!rawUuid || rawUuid.length > 128 || /[\x00-\x1f]/.test(rawUuid)) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: rawUuid,
          status: "rejected",
          code: "INVALID_CLIENT_UUID",
          reason: "offlineClientUuid must be a non-empty string up to 128 characters.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      const normalizedPunchType = normalizePunchDirection(rawPunch);
      if (!normalizedPunchType) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: rawUuid,
          status: "rejected",
          code: "INVALID_PUNCH_TYPE",
          reason: "punchType must be 'check_in' or 'check_out'.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      const rawCaptureMode = rawPunch.captureMode ?? "offline_sync";
      if (
        rawCaptureMode !== "offline_sync" &&
        rawCaptureMode !== "selfie_mobile" &&
        rawCaptureMode !== "field_gps" &&
        rawCaptureMode !== "office_gps" &&
        rawCaptureMode !== "wfh"
      ) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: rawUuid,
          status: "rejected",
          code: "INVALID_CAPTURE_MODE",
          reason: "captureMode must be 'offline_sync', 'selfie_mobile', 'field_gps', 'office_gps', or 'wfh'.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      const rawTimestamp =
        typeof rawPunch.punchTime === "string" && rawPunch.punchTime.trim().length > 0
          ? rawPunch.punchTime.trim()
          : typeof rawPunch.punchedAt === "string" && rawPunch.punchedAt.trim().length > 0
            ? rawPunch.punchedAt.trim()
            : "";
      const parsedDate = rawTimestamp ? new Date(rawTimestamp) : new Date(NaN);
      const parsedMs = parsedDate.getTime();
      if (
        Number.isNaN(parsedMs) ||
        parsedMs < MIN_VALID_PUNCH_TIMESTAMP_MS ||
        parsedMs > nowMs + MAX_FUTURE_PUNCH_SKEW_MS
      ) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: rawUuid,
          status: "rejected",
          code: "INVALID_PUNCH_TIME",
          reason: "punchTime must be a valid ISO timestamp and cannot be more than 24 hours in the future.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      const hasLat = rawPunch.latitude !== undefined && rawPunch.latitude !== null;
      const hasLon = rawPunch.longitude !== undefined && rawPunch.longitude !== null;

      let latitude: number | null = null;
      let longitude: number | null = null;

      if (hasLat || hasLon) {
        if (
          !hasLat ||
          !hasLon ||
          typeof rawPunch.latitude !== "number" ||
          typeof rawPunch.longitude !== "number" ||
          !Number.isFinite(rawPunch.latitude) ||
          !Number.isFinite(rawPunch.longitude) ||
          rawPunch.latitude < -90 ||
          rawPunch.latitude > 90 ||
          rawPunch.longitude < -180 ||
          rawPunch.longitude > 180
        ) {
          rejectedCount += 1;
          results.push({
            offlineClientUuid: rawUuid,
            status: "rejected",
            code: "INVALID_GPS_COORDINATES",
            reason:
              "GPS coordinates must be finite numbers within latitude [-90, 90] and longitude [-180, 180].",
            retryable: false,
            syncedToCoreAttendance: false,
          });
          continue;
        }
        latitude = rawPunch.latitude;
        longitude = rawPunch.longitude;
      } else if (rawCaptureMode === "field_gps") {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: rawUuid,
          status: "rejected",
          code: "GPS_REQUIRED_FOR_FIELD_VISIT",
          reason: "latitude and longitude are required when captureMode is 'field_gps'.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      validatedPunches.push({
        index: i,
        rawUuid,
        punchType: normalizedPunchType,
        captureMode: rawCaptureMode,
        parsedDate,
        parsedMs,
        latitude,
        longitude,
        note: typeof rawPunch.note === "string" && rawPunch.note.trim() ? rawPunch.note.trim() : null,
      });
    }

    // Process valid punches chronologically so check_in precedes check_out for the same shift
    validatedPunches.sort((a, b) => a.parsedMs - b.parsedMs || a.index - b.index);

    for (const item of validatedPunches) {
      const dedupeKey = `${cleanTenantId}:${cleanUserId}:${item.rawUuid}`;
      const existing = storedPunches[dedupeKey];
      if (existing) {
        duplicateCount += 1;
        results.push({
          offlineClientUuid: item.rawUuid,
          status: "duplicate",
          punchId: existing.punchId,
          attendanceId: existing.attendanceId ?? undefined,
          syncedToCoreAttendance: true,
          dedupeKey,
          punchType: existing.punchType,
          punchTime: existing.punchTime,
          latitude: existing.latitude,
          longitude: existing.longitude,
          syncedAt: existing.syncedAt,
        });
        continue;
      }

      if (employeeLookupError) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: item.rawUuid,
          status: "rejected",
          code: employeeLookupError.code,
          reason: employeeLookupError.reason,
          retryable: employeeLookupError.retryable,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      if (!resolvedEmployeeId) {
        rejectedCount += 1;
        results.push({
          offlineClientUuid: item.rawUuid,
          status: "rejected",
          code: "EMPLOYEE_NOT_FOUND",
          reason: "Employee profile not found for authenticated user.",
          retryable: false,
          syncedToCoreAttendance: false,
        });
        continue;
      }

      const clientPunchMarker = `[OfflineSync:${item.rawUuid}]`;

      // Guard against replay when a previous call persisted to core Attendance before saving store mirror
      try {
        const existingCoreAttendance = await rawPrisma.attendance?.findFirst?.({
          where: {
            tenantId: cleanTenantId,
            employeeId: resolvedEmployeeId,
            notes: { contains: clientPunchMarker },
          },
          select: { id: true },
        });
        if (existingCoreAttendance?.id) {
          const repairedRecord: StoredOfflinePunchRecord = {
            punchId: crypto.randomUUID(),
            dedupeKey,
            tenantId: cleanTenantId,
            userId: cleanUserId,
            employeeId: resolvedEmployeeId,
            attendanceId: existingCoreAttendance.id,
            offlineClientUuid: item.rawUuid,
            punchType: item.punchType,
            captureMode: item.captureMode,
            punchTime: item.parsedDate.toISOString(),
            latitude: item.latitude,
            longitude: item.longitude,
            note: item.note,
            syncedAt: nowIso,
          };
          storedPunches[dedupeKey] = repairedRecord;
          shouldSaveStore = true;
          duplicateCount += 1;
          results.push({
            offlineClientUuid: item.rawUuid,
            status: "duplicate",
            punchId: repairedRecord.punchId,
            attendanceId: existingCoreAttendance.id,
            syncedToCoreAttendance: true,
            dedupeKey,
            punchType: repairedRecord.punchType,
            punchTime: repairedRecord.punchTime,
            latitude: repairedRecord.latitude,
            longitude: repairedRecord.longitude,
            syncedAt: repairedRecord.syncedAt,
          });
          continue;
        }
      } catch {
        // Non-fatal fallback: proceed to authoritative AttendanceService.recordPunch
      }

      const noteSegments = [
        clientPunchMarker,
        item.captureMode !== "offline_sync" ? `[Mode:${item.captureMode}]` : "",
        item.note || "",
      ].filter(Boolean);

      try {
        const coreResult = (await AttendanceService.recordPunch(cleanTenantId, resolvedEmployeeId, {
          type: item.punchType,
          timestamp: item.parsedDate,
          latitude: item.latitude ?? undefined,
          longitude: item.longitude ?? undefined,
          notes: noteSegments.join(" ").trim(),
          source: "MOBILE_OFFLINE_SYNC",
          ipAddress: options?.ipAddress,
        })) as { attendance?: { id?: string }; id?: string } | null;

        const attendanceId = coreResult?.attendance?.id || coreResult?.id || null;

        const record: StoredOfflinePunchRecord = {
          punchId: crypto.randomUUID(),
          dedupeKey,
          tenantId: cleanTenantId,
          userId: cleanUserId,
          employeeId: resolvedEmployeeId,
          attendanceId,
          offlineClientUuid: item.rawUuid,
          punchType: item.punchType,
          captureMode: item.captureMode,
          punchTime: item.parsedDate.toISOString(),
          latitude: item.latitude,
          longitude: item.longitude,
          note: item.note,
          syncedAt: nowIso,
        };

        storedPunches[dedupeKey] = record;
        shouldSaveStore = true;
        syncedCount += 1;
        results.push({
          offlineClientUuid: item.rawUuid,
          status: "synced",
          punchId: record.punchId,
          attendanceId: attendanceId ?? undefined,
          syncedToCoreAttendance: true,
          dedupeKey,
          punchType: record.punchType,
          punchTime: record.punchTime,
          latitude: record.latitude,
          longitude: record.longitude,
          syncedAt: record.syncedAt,
        });
      } catch (err) {
        const classified = classifyCoreAttendanceError(err);
        rejectedCount += 1;
        results.push({
          offlineClientUuid: item.rawUuid,
          status: "rejected",
          code: classified.code,
          reason: classified.reason,
          retryable: classified.retryable,
          syncedToCoreAttendance: false,
        });
      }
    }

    if (shouldSaveStore) {
      await MobileSuperappService.store.saveOfflinePunches(
        cleanTenantId,
        storedPunches,
        cleanUserId
      );
    }

    return {
      total: punches.length,
      syncedCount,
      duplicateCount,
      rejectedCount,
      results,
    };
  }

  static async listSyncedOfflinePunches(
    tenantId: string,
    userId?: string
  ): Promise<StoredOfflinePunchRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = userId !== undefined ? validateUserId(userId) : undefined;
    const punchesMap = await MobileSuperappService.store.loadOfflinePunches(cleanTenantId);
    return Object.values(punchesMap).filter(
      (p) => p.tenantId === cleanTenantId && (!cleanUserId || p.userId === cleanUserId)
    );
  }

  /**
   * Registers or refreshes a mobile push notification token.
   * Raw push tokens are encrypted via `CredentialVaultService.encryptJson` bound to
   * `${tenantId}:mobile_push:${userId}:${deviceId}` AAD and NEVER returned in plaintext.
   */
  static async registerPushDevice(
    tenantId: string,
    userId: string,
    input: RegisterPushDeviceInput
  ): Promise<SafePushDeviceRegistration> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);

    const cleanDeviceId =
      typeof input?.deviceId === "string" ? input.deviceId.trim() : "";
    if (!cleanDeviceId || cleanDeviceId.length > 128 || /[\x00-\x1f]/.test(cleanDeviceId)) {
      throw new MobileSuperappError(
        "INVALID_DEVICE_ID",
        "deviceId must be a non-empty string up to 128 characters.",
        400
      );
    }

    const platform =
      typeof input?.platform === "string" ? input.platform.trim().toLowerCase() : "";
    if (platform !== "ios" && platform !== "android" && platform !== "web") {
      throw new MobileSuperappError(
        "INVALID_PLATFORM",
        "platform must be one of 'ios', 'android', or 'web'.",
        400
      );
    }

    const cleanToken = validatePushTokenFormat(input?.pushToken);
    const namespace = buildPushVaultNamespace(cleanUserId, cleanDeviceId);
    const encryptedTokenEnvelope = CredentialVaultService.encryptJson(
      cleanTenantId,
      namespace,
      {
        pushToken: cleanToken,
        platform,
        deviceId: cleanDeviceId,
        userId: cleanUserId,
      }
    );
    const maskedPushToken = CredentialVaultService.maskSecret(cleanToken);
    const nowIso = new Date().toISOString();

    const devices = await MobileSuperappService.store.loadPushDevices(cleanTenantId);
    const existingIndex = devices.findIndex(
      (d) =>
        d.tenantId === cleanTenantId &&
        d.userId === cleanUserId &&
        d.deviceId === cleanDeviceId
    );
    const existing = existingIndex >= 0 ? devices[existingIndex] : null;

    const record: StoredPushDeviceRecord = {
      id: existing?.id || crypto.randomUUID(),
      tenantId: cleanTenantId,
      userId: cleanUserId,
      deviceId: cleanDeviceId,
      platform,
      encryptedTokenEnvelope,
      maskedPushToken,
      appVersion:
        typeof input.appVersion === "string" && input.appVersion.trim()
          ? input.appVersion.trim()
          : existing?.appVersion ?? null,
      deviceName:
        typeof input.deviceName === "string" && input.deviceName.trim()
          ? input.deviceName.trim()
          : existing?.deviceName ?? null,
      registeredAt: existing?.registeredAt || nowIso,
      updatedAt: nowIso,
    };

    if (existingIndex >= 0) {
      devices[existingIndex] = record;
    } else {
      devices.push(record);
    }

    await MobileSuperappService.store.savePushDevices(cleanTenantId, devices, cleanUserId);
    return toSafePushDevice(record);
  }

  static async listPushDevices(
    tenantId: string,
    userId: string
  ): Promise<SafePushDeviceRegistration[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);
    const devices = await MobileSuperappService.store.loadPushDevices(cleanTenantId);
    return devices
      .filter((d) => d.tenantId === cleanTenantId && d.userId === cleanUserId)
      .map(toSafePushDevice);
  }

  static async unregisterPushDevice(
    tenantId: string,
    userId: string,
    deviceId: string
  ): Promise<{ removed: true; deviceId: string }> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);
    const cleanDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";

    if (!cleanDeviceId) {
      throw new MobileSuperappError("INVALID_DEVICE_ID", "deviceId is required.", 400);
    }

    const devices = await MobileSuperappService.store.loadPushDevices(cleanTenantId);
    const next = devices.filter(
      (d) =>
        !(
          d.tenantId === cleanTenantId &&
          d.userId === cleanUserId &&
          d.deviceId === cleanDeviceId
        )
    );

    if (next.length === devices.length) {
      throw new MobileSuperappError(
        "DEVICE_NOT_FOUND",
        `Push device '${cleanDeviceId}' was not found for this user.`,
        404
      );
    }

    await MobileSuperappService.store.savePushDevices(cleanTenantId, next, cleanUserId);
    return { removed: true, deviceId: cleanDeviceId };
  }

  /**
   * Internal server-only push token decryptor for notification dispatchers.
   * Never exposed on HTTP read APIs.
   */
  static async decryptPushToken(
    tenantId: string,
    userId: string,
    deviceId: string
  ): Promise<string> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);
    const cleanDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";
    const devices = await MobileSuperappService.store.loadPushDevices(cleanTenantId);
    const found = devices.find(
      (d) =>
        d.tenantId === cleanTenantId &&
        d.userId === cleanUserId &&
        d.deviceId === cleanDeviceId
    );
    if (!found) {
      throw new MobileSuperappError(
        "DEVICE_NOT_FOUND",
        `Push device '${cleanDeviceId}' not found.`,
        404
      );
    }
    const payload = CredentialVaultService.decryptJson<{ pushToken: string }>(
      cleanTenantId,
      buildPushVaultNamespace(cleanUserId, cleanDeviceId),
      found.encryptedTokenEnvelope
    );
    return payload.pushToken;
  }

  /**
   * Seed/ingestion helper to enqueue a cross-module approval item into the
   * tenant's unified mobile approvals queue.
   */
  static async createMobileApprovalItem(
    tenantId: string,
    input: CreateMobileApprovalInput
  ): Promise<MobileApprovalItem> {
    const cleanTenantId = validateTenantId(tenantId);
    const title = typeof input?.title === "string" ? input.title.trim() : "";
    const requesterId = typeof input?.requesterId === "string" ? input.requesterId.trim() : "";
    const requesterName =
      typeof input?.requesterName === "string" ? input.requesterName.trim() : "";

    if (!title || !requesterId || !requesterName) {
      throw new MobileSuperappError(
        "INVALID_INPUT",
        "title, requesterId, and requesterName are required for a mobile approval item.",
        400
      );
    }

    const allowedCategories = new Set<MobileApprovalCategory>([
      "leave",
      "regularization",
      "expense",
      "profile_change",
      "purchase_order",
      "timesheet",
      "other",
    ]);
    const category: MobileApprovalCategory =
      input.category && allowedCategories.has(input.category) ? input.category : "other";

    const approvals = await MobileSuperappService.store.loadApprovals(cleanTenantId);
    const item: MobileApprovalItem = {
      id: input.id?.trim() || crypto.randomUUID(),
      tenantId: cleanTenantId,
      category,
      title,
      description:
        typeof input.description === "string" && input.description.trim()
          ? input.description.trim()
          : null,
      requesterId,
      requesterName,
      assignedApproverId:
        typeof input.assignedApproverId === "string" && input.assignedApproverId.trim()
          ? input.assignedApproverId.trim()
          : null,
      amount:
        typeof input.amount === "number" && Number.isFinite(input.amount) ? input.amount : null,
      currency:
        typeof input.currency === "string" && input.currency.trim()
          ? input.currency.trim().toUpperCase()
          : null,
      metadata:
        input.metadata && typeof input.metadata === "object" ? deepClone(input.metadata) : {},
      status: "pending",
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
      decisionComment: null,
    };

    approvals.push(item);
    await MobileSuperappService.store.saveApprovals(cleanTenantId, approvals, requesterId);
    return deepClone(item);
  }

  /**
   * Aggregates tenant-isolated mobile approvals for authorized managers/HR/admins.
   */
  static async listUnifiedApprovals(
    tenantId: string,
    userId: string,
    options?: ListUnifiedApprovalsOptions
  ): Promise<UnifiedApprovalsResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanUserId = validateUserId(userId);
    const normalizedRoles = normalizeRoles(options?.roles);
    const normalizedPermissions = normalizePermissions(options?.permissions);

    const canApprove = hasApproverAuthority(normalizedRoles, normalizedPermissions);
    if (!canApprove) {
      return {
        items: [],
        summary: { pendingCount: 0, approvedCount: 0, rejectedCount: 0, total: 0 },
        canApprove: false,
      };
    }

    const isAdminOrHr =
      hasWorkspaceAdminRole(normalizedRoles) || hasHrRole(normalizedRoles);
    const allApprovals = await MobileSuperappService.store.loadApprovals(cleanTenantId);

    const visible = allApprovals.filter(
      (item) =>
        item.tenantId === cleanTenantId &&
        (isAdminOrHr || !item.assignedApproverId || item.assignedApproverId === cleanUserId)
    );

    const pendingCount = visible.filter((i) => i.status === "pending").length;
    const approvedCount = visible.filter((i) => i.status === "approved").length;
    const rejectedCount = visible.filter((i) => i.status === "rejected").length;

    const targetStatus = options?.status || "pending";
    const filtered =
      targetStatus === "all"
        ? visible
        : visible.filter((item) => item.status === targetStatus);

    return {
      items: deepClone(filtered),
      summary: {
        pendingCount,
        approvedCount,
        rejectedCount,
        total: visible.length,
      },
      canApprove: true,
    };
  }

  /**
   * Processes a single approve/reject decision with strict cross-tenant isolation
   * and HTTP 409 `ALREADY_DECIDED` double-decision guard.
   */
  static async decideApproval(
    tenantId: string,
    approvalId: string,
    input: DecideApprovalInput
  ): Promise<MobileApprovalItem> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanApprovalId = typeof approvalId === "string" ? approvalId.trim() : "";
    const cleanActorId = validateUserId(input?.actorId);

    if (!cleanApprovalId) {
      throw new MobileSuperappError("INVALID_INPUT", "approvalId is required.", 400);
    }

    if (input?.decision !== "approved" && input?.decision !== "rejected") {
      throw new MobileSuperappError(
        "INVALID_DECISION",
        "decision must be strictly 'approved' or 'rejected'.",
        400
      );
    }

    if (input.roles !== undefined || input.permissions !== undefined) {
      const normalizedRoles = normalizeRoles(input.roles);
      const normalizedPermissions = normalizePermissions(input.permissions);
      if (!hasApproverAuthority(normalizedRoles, normalizedPermissions)) {
        throw new MobileSuperappError(
          "APPROVAL_FORBIDDEN",
          "Forbidden: Approver role or approval permission is required to decide approval requests.",
          403
        );
      }
    }

    const approvals = await MobileSuperappService.store.loadApprovals(cleanTenantId);
    const idx = approvals.findIndex(
      (item) => item.id === cleanApprovalId && item.tenantId === cleanTenantId
    );

    if (idx < 0) {
      throw new MobileSuperappError(
        "APPROVAL_NOT_FOUND",
        `Approval item '${cleanApprovalId}' was not found in this workspace.`,
        404
      );
    }

    const target = approvals[idx];
    if (target.status !== "pending") {
      throw new MobileSuperappError(
        "ALREADY_DECIDED",
        `Approval item '${cleanApprovalId}' has already been ${target.status}.`,
        409
      );
    }

    const updated: MobileApprovalItem = {
      ...target,
      status: input.decision,
      decidedAt: new Date().toISOString(),
      decidedBy: cleanActorId,
      decisionComment:
        typeof input.comment === "string" && input.comment.trim() ? input.comment.trim() : null,
    };

    approvals[idx] = updated;
    await MobileSuperappService.store.saveApprovals(cleanTenantId, approvals, cleanActorId);
    return deepClone(updated);
  }
}
