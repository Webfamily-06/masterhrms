import crypto from "crypto";
import https from "https";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { AuditService } from "./audit.service";
import { getSettingsEncryptionKeys, timingSafeEqualHex } from "../lib/crypto-config";
import {
  SsrfGuardService,
  SsrfGuardError,
  type DnsLookupFn,
} from "./security/ssrf-guard.service";
import * as authMiddleware from "../middleware/auth";
import {
  invalidateAuthCache,
  WORKSPACE_USER_ACCESS_GROUP,
  buildWorkspaceUserDisabledKey,
} from "../middleware/auth";
import { revokeAllSessions } from "./device-session.service";

const getDb = () => (rawPrisma || proxiedPrisma) as any;

// ─── Storage Constants (Persisted cleanly in existing `Setting` table) ─────
export const SUPERGROUP_SETTING_GROUP = "supergroups_scim";
export const SUPERGROUP_RULES_KEY = "supergroups.rules";
export const SUPERGROUP_DELEGATIONS_KEY = "supergroups.delegations";
export const SCIM_CONFIG_KEY = "supergroups.scim.config";
export const SCIM_DELIVERIES_KEY = "supergroups.scim.deliveries";

// ─── RFC 7643 / 7644 SCIM 2.0 Schema URNs ──────────────────────────────────
export const SCIM_SCHEMA_USER = "urn:ietf:params:scim:schemas:core:2.0:User";
export const SCIM_SCHEMA_ENTERPRISE_USER = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";
export const SCIM_SCHEMA_GROUP = "urn:ietf:params:scim:schemas:core:2.0:Group";
export const SCIM_SCHEMA_LIST = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
export const SCIM_SCHEMA_PATCH = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
export const SCIM_SCHEMA_ERROR = "urn:ietf:params:scim:api:messages:2.0:Error";
export const SCIM_SCHEMA_SPC = "urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig";

export const VALID_EMPLOYMENT_TYPES = [
  "full_time",
  "part_time",
  "contract",
  "intern",
  "fixed_term",
] as const;

export const VALID_EMPLOYEE_STATUSES = [
  "active",
  "on_leave",
  "terminated",
  "inactive",
] as const;

export const VALID_WORK_MODES = ["onsite", "hybrid", "remote"] as const;

export const VALID_IMPLICIT_ROLES = [
  "manager",
  "skip_level_manager",
  "department_head",
  "hrbp",
] as const;
export type ImplicitOrgRole = (typeof VALID_IMPLICIT_ROLES)[number];

export const OUTBOUND_SAAS_PROVIDERS = [
  "google_workspace",
  "microsoft_365",
  "slack",
  "github",
] as const;
export type OutboundSaasProvider = (typeof OUTBOUND_SAAS_PROVIDERS)[number];

export const OUTBOUND_PROVIDER_META: Record<
  OutboundSaasProvider,
  { label: string; description: string; defaultEvents: string[] }
> = {
  google_workspace: {
    label: "Google Workspace",
    description: "Auto-provision Gmail/Drive accounts, Org Units, and suspend departing employees.",
    defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
  },
  microsoft_365: {
    label: "Microsoft 365 / Entra ID",
    description: "Sync Microsoft Entra users, security groups, and license assignments.",
    defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
  },
  slack: {
    label: "Slack",
    description: "Provision workspace seats, map Supergroups to Slack channels/usergroups, and revoke on exit.",
    defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "scim.user.updated"],
  },
  github: {
    label: "GitHub Enterprise",
    description: "Grant engineering Supergroups GitHub team access and remove departing members.",
    defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
  },
};

export const BUILTIN_ASSET_KITS = [
  "Engineering Laptop Kit",
  "Design Workstation Kit",
  "Sales Field Mobility Kit",
  "Executive Hardware Kit",
  "Operations Badge & Tablet Kit",
  "Remote Home-Office Kit",
];

// ─── Domain Types ──────────────────────────────────────────────────────────

export interface SupergroupPredicates {
  departmentIds?: string[];
  branchIds?: string[];
  designationIds?: string[];
  employmentTypes?: string[];
  statuses?: string[];
  minTenureDays?: number | null;
  maxTenureDays?: number | null;
  workModes?: string[];
  locations?: string[];
  excludeEmployeeIds?: string[];
  includeEmployeeIds?: string[];
}

export interface SupergroupPolicyBindings {
  roleIds?: string[];
  approvalWorkflowIds?: string[];
  assetKitNames?: string[];
  lmsPlanIds?: string[];
  scimGroupSync?: boolean;
}

export interface SupergroupDefinition {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  predicates: SupergroupPredicates;
  policyBindings: SupergroupPolicyBindings;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface SupergroupMatchedMember {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  status: string;
  employmentType: string;
  departmentId: string | null;
  departmentName: string | null;
  branchId: string | null;
  branchName: string | null;
  designationId: string | null;
  designationName: string | null;
  position: string | null;
  workMode: string;
  location: string | null;
  joinedAt: string | null;
  tenureDays: number | null;
  matchSource: "rule" | "manual_include";
}

export interface SupergroupWithMembers extends SupergroupDefinition {
  matchedCount: number;
  members: SupergroupMatchedMember[];
}

export interface OooDelegationRule {
  id: string;
  tenantId: string;
  managerId: string;
  delegateId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  modules: string[]; // e.g. ["all"] or ["leave", "attendance", "expenses", "payroll"]
  autoTriggerOnLeave: boolean;
  reason: string;
  isActive: boolean;
  source?: "setting" | "approval_delegation";
  createdAt: string;
  createdBy?: string | null;
}

export interface ResolvedEmployeeRef {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  position: string | null;
  departmentName: string | null;
  designationName: string | null;
}

export interface DelegationTrailStep {
  step: number;
  fromEmployeeId: string;
  fromName: string;
  toEmployeeId: string;
  toName: string;
  trigger: "ooo_rule" | "approved_leave_delegate" | "approved_leave_escalation";
  ruleId?: string;
  leaveRequestId?: string;
  reason: string;
}

export interface ApproverResolutionResult {
  employeeId: string;
  implicitRole: ImplicitOrgRole;
  asOfDate: string;
  primaryApprover: ResolvedEmployeeRef | null;
  effectiveApprover: ResolvedEmployeeRef | null;
  delegated: boolean;
  reason:
    | "direct_resolution"
    | "active_ooo_delegation"
    | "approved_leave_ooo_handoff"
    | "approved_leave_auto_escalation"
    | "unresolved";
  activeLeave: {
    id: string;
    startDate: string;
    endDate: string;
    reason?: string | null;
  } | null;
  delegationTrail: DelegationTrailStep[];
}

interface EncryptedSecretBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
}

export interface StoredOutboundWebhookConfig {
  provider: OutboundSaasProvider;
  enabled: boolean;
  url: string;
  events: string[];
  secretEncrypted?: EncryptedSecretBlob | null;
  secretLast4?: string | null;
  updatedAt?: string | null;
}

export interface StoredScimConfig {
  enabled: boolean;
  tokenHash: string | null;
  tokenPrefix: string | null;
  tokenLast4: string | null;
  tokenCreatedAt: string | null;
  tokenCreatedBy: string | null;
  autoCreateUsers: boolean;
  defaultEmploymentType: (typeof VALID_EMPLOYMENT_TYPES)[number];
  deprovisionAction: "inactive" | "terminated";
  webhooks: Record<OutboundSaasProvider, StoredOutboundWebhookConfig>;
  updatedAt: string;
}

export interface PublicOutboundWebhookConfig {
  provider: OutboundSaasProvider;
  label: string;
  description: string;
  enabled: boolean;
  url: string;
  events: string[];
  hasSecret: boolean;
  secretMasked: string | null;
  updatedAt: string | null;
}

export interface OutboundWebhookDeliveryLog {
  id: string;
  tenantId: string;
  provider: OutboundSaasProvider;
  event: string;
  url: string;
  mode: "dry_run" | "live";
  status: "dry_run_ok" | "success" | "failed" | "blocked";
  httpStatus: number | null;
  signatureHeader: string;
  timestampHeader: string;
  durationMs: number;
  error: string | null;
  responseSnippet: string | null;
  payloadSummary: Record<string, any>;
  createdAt: string;
}

export interface ActorContext {
  userId?: string | null;
  email?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

// ─── Local AES-256-GCM Helpers (Zero transitive service side-effects) ──────

function encryptWebhookSecret(plaintext: string): EncryptedSecretBlob {
  const key = getSettingsEncryptionKeys().active;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  let ciphertext = cipher.update(plaintext, "utf8", "hex");
  ciphertext += cipher.final("hex");
  return {
    ciphertext,
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

function decryptWebhookSecret(blob: EncryptedSecretBlob | null | undefined): string | null {
  if (!blob?.ciphertext || !blob?.iv || !blob?.authTag) return null;
  const { active, legacy } = getSettingsEncryptionKeys();
  const iv = Buffer.from(blob.iv, "hex");
  const authTag = Buffer.from(blob.authTag, "hex");
  for (const key of [active, ...legacy]) {
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(authTag);
      let out = decipher.update(blob.ciphertext, "hex", "utf8");
      out += decipher.final("utf8");
      return out;
    } catch {
      // try next key
    }
  }
  return null;
}

// ─── Tenant Setting Persistence Helpers ────────────────────────────────────

async function readTenantSettingJson<T>(tenantId: string, key: string, fallback: T): Promise<T> {
  const db = getDb();
  const row = await db.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      key,
    },
    select: { valueJson: true },
  });
  if (!row || row.valueJson === null || row.valueJson === undefined) {
    return fallback;
  }
  return row.valueJson as T;
}

async function writeTenantSettingJson(
  tenantId: string,
  key: string,
  value: any,
  updatedBy?: string | null
): Promise<void> {
  const db = getDb();
  const cleanJson = JSON.parse(JSON.stringify(value));
  await db.setting.upsert({
    where: {
      scope_scopeId_key: {
        scope: "TENANT",
        scopeId: tenantId,
        key,
      },
    },
    update: {
      group: SUPERGROUP_SETTING_GROUP,
      valueJson: cleanJson,
      valueType: "json",
      isSecret: false,
      version: { increment: 1 },
      updatedBy: updatedBy ?? null,
    },
    create: {
      scope: "TENANT",
      scopeId: tenantId,
      group: SUPERGROUP_SETTING_GROUP,
      key,
      valueJson: cleanJson,
      valueType: "json",
      isSecret: false,
      version: 1,
      updatedBy: updatedBy ?? null,
    },
  });
}

// ─── Normalization & Validation Helpers ────────────────────────────────────

function sanitizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const unique = new Set<string>();
  for (const item of val) {
    const s = String(item ?? "").trim();
    if (s) unique.add(s);
  }
  return Array.from(unique);
}

function sanitizeOptionalNonNegativeInt(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export function normalizeSupergroupPredicates(raw: any): SupergroupPredicates {
  const src = raw && typeof raw === "object" ? raw : {};
  const minTenureDays = sanitizeOptionalNonNegativeInt(src.minTenureDays);
  const maxTenureDays = sanitizeOptionalNonNegativeInt(src.maxTenureDays);
  if (minTenureDays !== null && maxTenureDays !== null && minTenureDays > maxTenureDays) {
    throw Object.assign(new Error("minTenureDays cannot exceed maxTenureDays."), { status: 400 });
  }
  return {
    departmentIds: sanitizeStringArray(src.departmentIds),
    branchIds: sanitizeStringArray(src.branchIds),
    designationIds: sanitizeStringArray(src.designationIds),
    employmentTypes: sanitizeStringArray(src.employmentTypes).map((v) => v.toLowerCase()),
    statuses: sanitizeStringArray(src.statuses).map((v) => v.toLowerCase()),
    minTenureDays,
    maxTenureDays,
    workModes: sanitizeStringArray(src.workModes).map((v) => v.toLowerCase()),
    locations: sanitizeStringArray(src.locations),
    excludeEmployeeIds: sanitizeStringArray(src.excludeEmployeeIds),
    includeEmployeeIds: sanitizeStringArray(src.includeEmployeeIds),
  };
}

export function normalizePolicyBindings(raw: any): SupergroupPolicyBindings {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    roleIds: sanitizeStringArray(src.roleIds),
    approvalWorkflowIds: sanitizeStringArray(src.approvalWorkflowIds),
    assetKitNames: sanitizeStringArray(src.assetKitNames),
    lmsPlanIds: sanitizeStringArray(src.lmsPlanIds),
    scimGroupSync: Boolean(src.scimGroupSync ?? true),
  };
}

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || `sg-${crypto.randomBytes(3).toString("hex")}`
  );
}

function toIsoDateOnly(d: Date | string): string {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())) {
    return d.trim();
  }
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return dt.toISOString().slice(0, 10);
}

function isDateWithinRange(targetYmd: string, startYmd: string, endYmd: string): boolean {
  return targetYmd >= startYmd && targetYmd <= endYmd;
}

// ─── Safe Non-PII Employee Projection for Graph Evaluation ─────────────────

const SAFE_GRAPH_EMPLOYEE_SELECT = {
  id: true,
  tenantId: true,
  userId: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  position: true,
  employmentType: true,
  employmentCategory: true,
  status: true,
  joinedAt: true,
  city: true,
  state: true,
  workStateCode: true,
  departmentId: true,
  branchId: true,
  designationId: true,
  managerId: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true, code: true, address: true } },
  designation: { select: { id: true, name: true } },
};

export interface EvaluatableEmployee {
  id: string;
  userId?: string | null;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  position?: string | null;
  employmentType?: string | null;
  employmentCategory?: string | null;
  status?: string | null;
  joinedAt?: Date | string | null;
  city?: string | null;
  state?: string | null;
  workStateCode?: string | null;
  workMode?: string | null;
  departmentId?: string | null;
  branchId?: string | null;
  designationId?: string | null;
  managerId?: string | null;
  department?: { id: string; name: string } | null;
  branch?: { id: string; name: string; code?: string | null; address?: string | null } | null;
  designation?: { id: string; name: string } | null;
  user?: {
    roles?: Array<{ role: string; tenantId?: string | null }>;
    workspaceRoleAssignments?: Array<{
      tenantId?: string | null;
      role?: { name?: string | null; isActive?: boolean } | null;
    }>;
  } | null;
}

function resolveEmployeeWorkMode(emp: EvaluatableEmployee, metaWorkMode?: string | null): string {
  const explicit = String(emp.workMode || metaWorkMode || "").trim().toLowerCase();
  if (explicit === "onsite" || explicit === "on-site" || explicit === "on_site" || explicit === "office") {
    return "onsite";
  }
  if (explicit === "hybrid") return "hybrid";
  if (explicit === "remote" || explicit === "wfh") return "remote";

  const cat = String(emp.employmentCategory || "").trim().toLowerCase();
  if (cat.includes("remote") || cat.includes("wfh")) return "remote";
  if (cat.includes("hybrid")) return "hybrid";

  return emp.branchId ? "onsite" : "remote";
}

function resolveEmployeeLocationLabel(emp: EvaluatableEmployee): string | null {
  const parts = [emp.branch?.name, emp.city, emp.state || emp.workStateCode]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return Array.from(new Set(parts)).join(", ");
}

function computeTenureDays(joinedAt: Date | string | null | undefined, refDate: Date): number | null {
  if (!joinedAt) return null;
  const dt = joinedAt instanceof Date ? joinedAt : new Date(joinedAt);
  if (Number.isNaN(dt.getTime())) return null;
  const diffMs = refDate.getTime() - dt.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

function toMatchedMember(
  emp: EvaluatableEmployee,
  matchSource: "rule" | "manual_include",
  refDate: Date,
  metaWorkMode?: string | null
): SupergroupMatchedMember {
  const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email;
  const joinedIso = emp.joinedAt
    ? (emp.joinedAt instanceof Date ? emp.joinedAt : new Date(emp.joinedAt)).toISOString()
    : null;
  return {
    id: emp.id,
    employeeCode: emp.employeeCode,
    firstName: emp.firstName,
    lastName: emp.lastName,
    fullName,
    email: emp.email,
    status: String(emp.status || "active").toLowerCase(),
    employmentType: String(emp.employmentType || "full_time").toLowerCase(),
    departmentId: emp.departmentId ?? null,
    departmentName: emp.department?.name ?? null,
    branchId: emp.branchId ?? null,
    branchName: emp.branch?.name ?? null,
    designationId: emp.designationId ?? null,
    designationName: emp.designation?.name ?? null,
    position: emp.position ?? null,
    workMode: resolveEmployeeWorkMode(emp, metaWorkMode),
    location: resolveEmployeeLocationLabel(emp),
    joinedAt: joinedIso,
    tenureDays: computeTenureDays(emp.joinedAt, refDate),
    matchSource,
  };
}

/**
 * Pure deterministic predicate evaluator for Dynamic Supergroups.
 * Combines all non-empty predicates with logical AND, applies explicit includes,
 * and enforces explicit excludes (exclusion always wins).
 */
export function evaluateSupergroupPredicates(
  employees: EvaluatableEmployee[],
  rawPredicates: SupergroupPredicates,
  options: { asOfDate?: Date | string; workModeByEmployeeId?: Map<string, string> } = {}
): SupergroupMatchedMember[] {
  const predicates = normalizeSupergroupPredicates(rawPredicates);
  const refDate = options.asOfDate ? new Date(options.asOfDate) : new Date();
  const workModeMap = options.workModeByEmployeeId || new Map<string, string>();

  const excludeSet = new Set(predicates.excludeEmployeeIds || []);
  const includeSet = new Set(predicates.includeEmployeeIds || []);
  const deptSet = new Set(predicates.departmentIds || []);
  const branchSet = new Set(predicates.branchIds || []);
  const desigSet = new Set(predicates.designationIds || []);
  const empTypeSet = new Set((predicates.employmentTypes || []).map((s) => s.toLowerCase()));
  const statusList =
    predicates.statuses && predicates.statuses.length > 0
      ? predicates.statuses.map((s) => s.toLowerCase())
      : ["active"];
  const statusSet = new Set(statusList);
  const workModeSet = new Set((predicates.workModes || []).map((s) => s.toLowerCase()));
  const locationTerms = (predicates.locations || []).map((s) => s.toLowerCase()).filter(Boolean);

  const matched: SupergroupMatchedMember[] = [];

  for (const emp of employees) {
    // Exclusion ALWAYS wins over rules and manual includes
    if (excludeSet.has(emp.id)) continue;

    const empMetaWorkMode = workModeMap.get(emp.id) ?? null;

    // Explicit include bypasses attribute predicates (while still respecting exclusion above)
    if (includeSet.has(emp.id)) {
      matched.push(toMatchedMember(emp, "manual_include", refDate, empMetaWorkMode));
      continue;
    }

    const empStatus = String(emp.status || "active").toLowerCase();
    if (!statusSet.has(empStatus)) continue;

    if (deptSet.size > 0 && (!emp.departmentId || !deptSet.has(emp.departmentId))) continue;
    if (branchSet.size > 0 && (!emp.branchId || !branchSet.has(emp.branchId))) continue;
    if (desigSet.size > 0 && (!emp.designationId || !desigSet.has(emp.designationId))) continue;

    if (empTypeSet.size > 0) {
      const et = String(emp.employmentType || "full_time").toLowerCase();
      if (!empTypeSet.has(et)) continue;
    }

    const tenureDays = computeTenureDays(emp.joinedAt, refDate);
    if (predicates.minTenureDays !== null && predicates.minTenureDays !== undefined) {
      if (tenureDays === null || tenureDays < predicates.minTenureDays) continue;
    }
    if (predicates.maxTenureDays !== null && predicates.maxTenureDays !== undefined) {
      if (tenureDays === null || tenureDays > predicates.maxTenureDays) continue;
    }

    if (workModeSet.size > 0) {
      const resolvedMode = resolveEmployeeWorkMode(emp, empMetaWorkMode);
      if (!workModeSet.has(resolvedMode)) continue;
    }

    if (locationTerms.length > 0) {
      const haystack = [
        emp.city,
        emp.state,
        emp.workStateCode,
        emp.branch?.name,
        emp.branch?.code,
        emp.branch?.address,
      ]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase());
      const locMatch = locationTerms.some((term) =>
        haystack.some((h) => h === term || h.includes(term))
      );
      if (!locMatch) continue;
    }

    matched.push(toMatchedMember(emp, "rule", refDate, empMetaWorkMode));
  }

  return matched.sort((a, b) => a.fullName.localeCompare(b.fullName));
}

async function fetchTenantEmployeesForGraph(tenantId: string): Promise<{
  employees: EvaluatableEmployee[];
  workModeMap: Map<string, string>;
}> {
  const db = getDb();
  const employees: EvaluatableEmployee[] = await db.employee.findMany({
    where: { tenantId },
    select: SAFE_GRAPH_EMPLOYEE_SELECT,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });

  const workModeMap = new Map<string, string>();
  if (employees.length > 0 && db.customFieldValue?.findMany) {
    try {
      const cfRows = await db.customFieldValue.findMany({
        where: {
          tenantId,
          entityType: "employee",
          entityId: { in: employees.map((e) => e.id) },
          field: { fieldKey: { in: ["workMode", "work_mode"] } },
        },
        select: { entityId: true, valueText: true, valueJson: true },
      });
      for (const row of cfRows || []) {
        const raw = row.valueText || (typeof row.valueJson === "string" ? row.valueJson : "");
        if (raw) workModeMap.set(row.entityId, raw.trim().toLowerCase());
      }
    } catch {
      // Optional custom field lookup — never block evaluation if table/relation unavailable
    }
  }

  return { employees, workModeMap };
}

// ─── Deliverable 1: Dynamic Supergroups CRUD & Live Preview ────────────────

export class SupergroupsService {
  static async getBuilderOptions(tenantId: string) {
    const db = getDb();
    const [departments, branches, designations, roles, workflows, lmsCourses, employees] =
      await Promise.all([
        db.department
          .findMany({
            where: { tenantId, status: "active" },
            select: { id: true, name: true, branchId: true },
            orderBy: { name: "asc" },
          })
          .catch(() => []),
        db.branch
          .findMany({
            where: { tenantId, status: "active" },
            select: { id: true, name: true, code: true, address: true },
            orderBy: { name: "asc" },
          })
          .catch(() => []),
        db.designation
          .findMany({
            where: { tenantId, status: "active" },
            select: { id: true, name: true, departmentId: true },
            orderBy: { name: "asc" },
          })
          .catch(() => []),
        db.workspaceRole
          .findMany({
            where: { tenantId, isActive: true },
            select: { id: true, name: true, description: true },
            orderBy: { name: "asc" },
          })
          .catch(() => []),
        db.workflowDefinition?.findMany
          ? db.workflowDefinition
              .findMany({
                where: { tenantId },
                select: { id: true, name: true, module: true, isActive: true },
                orderBy: { name: "asc" },
              })
              .catch(() => [])
          : Promise.resolve([]),
        db.trainingCourse?.findMany
          ? db.trainingCourse
              .findMany({
                where: { tenantId },
                select: { id: true, title: true, category: true },
                orderBy: { title: "asc" },
              })
              .catch(() => [])
          : Promise.resolve([]),
        db.employee
          .findMany({
            where: { tenantId },
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              status: true,
              departmentId: true,
              branchId: true,
              designationId: true,
              managerId: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
            },
            orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
          })
          .catch(() => []),
      ]);

    return {
      departments,
      branches,
      designations,
      roles,
      workflows,
      lmsCourses,
      assetKits: BUILTIN_ASSET_KITS,
      employmentTypes: VALID_EMPLOYMENT_TYPES,
      statuses: VALID_EMPLOYEE_STATUSES,
      workModes: VALID_WORK_MODES,
      implicitRoles: VALID_IMPLICIT_ROLES,
      employees: employees.map((e: any) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email,
        email: e.email,
        status: e.status,
        departmentId: e.departmentId,
        departmentName: e.department?.name || null,
        designationName: e.designation?.name || null,
        managerId: e.managerId,
      })),
    };
  }

  static async previewSupergroup(
    tenantId: string,
    rawPredicates: SupergroupPredicates,
    asOfDate?: Date | string
  ) {
    const predicates = normalizeSupergroupPredicates(rawPredicates);
    const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
    const members = evaluateSupergroupPredicates(employees, predicates, {
      asOfDate,
      workModeByEmployeeId: workModeMap,
    });

    return {
      matchedCount: members.length,
      totalEvaluated: employees.length,
      predicates,
      members,
    };
  }

  static async listSupergroups(tenantId: string): Promise<{
    supergroups: SupergroupWithMembers[];
    summary: {
      totalSupergroups: number;
      activeSupergroups: number;
      scimSyncedCount: number;
      totalEmployees: number;
      uniqueCoveredEmployees: number;
    };
  }> {
    const [definitions, { employees, workModeMap }] = await Promise.all([
      readTenantSettingJson<SupergroupDefinition[]>(tenantId, SUPERGROUP_RULES_KEY, []),
      fetchTenantEmployeesForGraph(tenantId),
    ]);

    const safeDefs = Array.isArray(definitions) ? definitions : [];
    const coveredSet = new Set<string>();

    const supergroups: SupergroupWithMembers[] = safeDefs.map((def) => {
      const members = evaluateSupergroupPredicates(employees, def.predicates || {}, {
        workModeByEmployeeId: workModeMap,
      });
      if (def.isActive !== false) {
        for (const m of members) coveredSet.add(m.id);
      }
      return {
        ...def,
        matchedCount: members.length,
        members,
      };
    });

    return {
      supergroups,
      summary: {
        totalSupergroups: supergroups.length,
        activeSupergroups: supergroups.filter((s) => s.isActive !== false).length,
        scimSyncedCount: supergroups.filter(
          (s) => s.isActive !== false && s.policyBindings?.scimGroupSync !== false
        ).length,
        totalEmployees: employees.filter((e) => String(e.status || "active").toLowerCase() === "active").length,
        uniqueCoveredEmployees: coveredSet.size,
      },
    };
  }

  static async getSupergroupById(tenantId: string, id: string): Promise<SupergroupWithMembers | null> {
    const definitions = await readTenantSettingJson<SupergroupDefinition[]>(
      tenantId,
      SUPERGROUP_RULES_KEY,
      []
    );
    const found = (Array.isArray(definitions) ? definitions : []).find((s) => s.id === id);
    if (!found) return null;
    const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
    const members = evaluateSupergroupPredicates(employees, found.predicates || {}, {
      workModeByEmployeeId: workModeMap,
    });
    return {
      ...found,
      matchedCount: members.length,
      members,
    };
  }

  static async createSupergroup(
    tenantId: string,
    input: {
      name: string;
      description?: string;
      isActive?: boolean;
      predicates?: SupergroupPredicates;
      policyBindings?: SupergroupPolicyBindings;
    },
    actor: ActorContext = {}
  ): Promise<SupergroupWithMembers> {
    const name = String(input?.name || "").trim();
    if (!name || name.length < 2) {
      throw Object.assign(new Error("Supergroup name must be at least 2 characters."), { status: 400 });
    }
    if (name.length > 120) {
      throw Object.assign(new Error("Supergroup name must be at most 120 characters."), { status: 400 });
    }

    const predicates = normalizeSupergroupPredicates(input.predicates || {});
    const policyBindings = normalizePolicyBindings(input.policyBindings || {});
    const existing = await readTenantSettingJson<SupergroupDefinition[]>(
      tenantId,
      SUPERGROUP_RULES_KEY,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];

    if (list.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      throw Object.assign(new Error(`A supergroup named "${name}" already exists.`), { status: 409 });
    }

    const nowIso = new Date().toISOString();
    const record: SupergroupDefinition = {
      id: crypto.randomUUID(),
      tenantId,
      name,
      slug: slugifyName(name),
      description: String(input.description || "").trim().slice(0, 500),
      isActive: input.isActive !== false,
      predicates,
      policyBindings,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor.userId ?? null,
      updatedBy: actor.userId ?? null,
    };

    list.push(record);
    await writeTenantSettingJson(tenantId, SUPERGROUP_RULES_KEY, list, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SUPERGROUP_CREATED",
      entityType: "Supergroup",
      entityId: record.id,
      newState: { name: record.name, predicates: record.predicates, policyBindings: record.policyBindings },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
    const members = evaluateSupergroupPredicates(employees, record.predicates, {
      workModeByEmployeeId: workModeMap,
    });

    return { ...record, matchedCount: members.length, members };
  }

  static async updateSupergroup(
    tenantId: string,
    id: string,
    input: {
      name?: string;
      description?: string;
      isActive?: boolean;
      predicates?: SupergroupPredicates;
      policyBindings?: SupergroupPolicyBindings;
    },
    actor: ActorContext = {}
  ): Promise<SupergroupWithMembers> {
    const existing = await readTenantSettingJson<SupergroupDefinition[]>(
      tenantId,
      SUPERGROUP_RULES_KEY,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw Object.assign(new Error("Supergroup not found."), { status: 404 });
    }

    const before = list[idx];
    const nextName = input.name !== undefined ? String(input.name).trim() : before.name;
    if (!nextName || nextName.length < 2) {
      throw Object.assign(new Error("Supergroup name must be at least 2 characters."), { status: 400 });
    }
    if (
      nextName.toLowerCase() !== before.name.toLowerCase() &&
      list.some((s) => s.id !== id && s.name.toLowerCase() === nextName.toLowerCase())
    ) {
      throw Object.assign(new Error(`A supergroup named "${nextName}" already exists.`), { status: 409 });
    }

    const updated: SupergroupDefinition = {
      ...before,
      name: nextName,
      slug: slugifyName(nextName),
      description:
        input.description !== undefined
          ? String(input.description).trim().slice(0, 500)
          : before.description,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : before.isActive,
      predicates:
        input.predicates !== undefined
          ? normalizeSupergroupPredicates(input.predicates)
          : before.predicates,
      policyBindings:
        input.policyBindings !== undefined
          ? normalizePolicyBindings(input.policyBindings)
          : before.policyBindings,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.userId ?? null,
    };

    list[idx] = updated;
    await writeTenantSettingJson(tenantId, SUPERGROUP_RULES_KEY, list, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SUPERGROUP_UPDATED",
      entityType: "Supergroup",
      entityId: updated.id,
      oldState: { name: before.name, isActive: before.isActive },
      newState: { name: updated.name, isActive: updated.isActive, predicates: updated.predicates },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
    const members = evaluateSupergroupPredicates(employees, updated.predicates, {
      workModeByEmployeeId: workModeMap,
    });

    return { ...updated, matchedCount: members.length, members };
  }

  static async deleteSupergroup(
    tenantId: string,
    id: string,
    actor: ActorContext = {}
  ): Promise<{ deleted: boolean; id: string }> {
    const existing = await readTenantSettingJson<SupergroupDefinition[]>(
      tenantId,
      SUPERGROUP_RULES_KEY,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw Object.assign(new Error("Supergroup not found."), { status: 404 });
    }
    const [removed] = list.splice(idx, 1);
    await writeTenantSettingJson(tenantId, SUPERGROUP_RULES_KEY, list, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SUPERGROUP_DELETED",
      entityType: "Supergroup",
      entityId: id,
      oldState: { name: removed.name },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    return { deleted: true, id };
  }

  // ─── Deliverable 2: Implicit Org Roles & Automatic OOO Approval Delegation ─

  static async listOooDelegations(
    tenantId: string,
    filter: { managerId?: string; asOfDate?: Date | string } = {}
  ) {
    const db = getDb();
    const todayYmd = toIsoDateOnly(filter.asOfDate || new Date());
    const dayStart = new Date(`${todayYmd}T00:00:00.000Z`);
    const dayEnd = new Date(`${todayYmd}T23:59:59.999Z`);

    const [settingRules, dbDelegations, employees, activeLeaves] = await Promise.all([
      readTenantSettingJson<OooDelegationRule[]>(tenantId, SUPERGROUP_DELEGATIONS_KEY, []),
      db.approvalDelegation?.findMany
        ? db.approvalDelegation
            .findMany({
              where: { tenantId, status: "ACTIVE" },
              orderBy: { createdAt: "desc" },
            })
            .catch(() => [])
        : Promise.resolve([]),
      db.employee.findMany({
        where: { tenantId },
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          email: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      }),
      db.leaveRequest?.findMany
        ? db.leaveRequest
            .findMany({
              where: {
                tenantId,
                status: "approved",
                startDate: { lte: dayEnd },
                endDate: { gte: dayStart },
              },
              select: { id: true, employeeId: true, startDate: true, endDate: true, reason: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const empMap = new Map<string, any>();
    for (const e of employees || []) {
      empMap.set(e.id, {
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email,
        email: e.email,
        departmentName: e.department?.name || null,
        designationName: e.designation?.name || null,
      });
    }

    const leaveByEmp = new Map<string, any>();
    for (const lv of activeLeaves || []) {
      leaveByEmp.set(lv.employeeId, {
        id: lv.id,
        startDate: toIsoDateOnly(lv.startDate),
        endDate: toIsoDateOnly(lv.endDate),
        reason: lv.reason || null,
      });
    }

    const combined: OooDelegationRule[] = [];
    for (const r of Array.isArray(settingRules) ? settingRules : []) {
      combined.push({ ...r, source: "setting" });
    }
    for (const row of dbDelegations || []) {
      if (combined.some((r) => r.id === row.id)) continue;
      let parsedMods = ["all"];
      try {
        const parsed = JSON.parse(row.modulesJson || '["all"]');
        if (Array.isArray(parsed) && parsed.length > 0) parsedMods = parsed.map(String);
      } catch {
        parsedMods = ["all"];
      }
      combined.push({
        id: row.id,
        tenantId,
        managerId: row.managerId,
        delegateId: row.delegateId,
        startDate: toIsoDateOnly(row.startDate),
        endDate: toIsoDateOnly(row.endDate),
        modules: parsedMods,
        autoTriggerOnLeave: true,
        reason: "Approval Delegation",
        isActive: row.status === "ACTIVE",
        source: "approval_delegation",
        createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      });
    }

    const filtered = filter.managerId
      ? combined.filter((r) => r.managerId === filter.managerId || r.delegateId === filter.managerId)
      : combined;

    return filtered
      .map((rule) => {
        const inDateWindow =
          Boolean(rule.startDate && rule.endDate) &&
          isDateWithinRange(todayYmd, rule.startDate, rule.endDate);
        const activeLeave = leaveByEmp.get(rule.managerId) || null;
        const isCurrentlyActive =
          rule.isActive !== false && (inDateWindow || (rule.autoTriggerOnLeave && Boolean(activeLeave)));
        return {
          ...rule,
          manager: empMap.get(rule.managerId) || null,
          delegate: empMap.get(rule.delegateId) || null,
          isCurrentlyActive,
          managerOnApprovedLeaveToday: Boolean(activeLeave),
          activeLeave,
        };
      })
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  static async createOooDelegation(
    tenantId: string,
    input: {
      managerId: string;
      delegateId: string;
      startDate?: string;
      endDate?: string;
      modules?: string[];
      autoTriggerOnLeave?: boolean;
      reason?: string;
    },
    actor: ActorContext = {}
  ) {
    const db = getDb();
    const managerId = String(input?.managerId || "").trim();
    const delegateId = String(input?.delegateId || "").trim();
    if (!managerId || !delegateId) {
      throw Object.assign(new Error("Both managerId and delegateId are required."), { status: 400 });
    }
    if (managerId === delegateId) {
      throw Object.assign(new Error("A manager cannot delegate approvals to themselves."), { status: 400 });
    }

    const [manager, delegate] = await Promise.all([
      db.employee.findFirst({
        where: { id: managerId, tenantId },
        select: { id: true, firstName: true, lastName: true, email: true, status: true },
      }),
      db.employee.findFirst({
        where: { id: delegateId, tenantId },
        select: { id: true, firstName: true, lastName: true, email: true, status: true },
      }),
    ]);

    if (!manager) {
      throw Object.assign(new Error("Manager employee not found in this workspace."), { status: 404 });
    }
    if (!delegate) {
      throw Object.assign(new Error("Delegate employee not found in this workspace."), { status: 404 });
    }

    const autoTriggerOnLeave = Boolean(input.autoTriggerOnLeave ?? true);
    const todayYmd = toIsoDateOnly(new Date());
    const startDate = input.startDate ? toIsoDateOnly(input.startDate) : todayYmd;
    const endDate = input.endDate ? toIsoDateOnly(input.endDate) : startDate;
    if (startDate > endDate) {
      throw Object.assign(new Error("startDate must be on or before endDate."), { status: 400 });
    }

    const modules = sanitizeStringArray(input.modules);
    const finalModules = modules.length > 0 ? modules.map((m) => m.toLowerCase()) : ["all"];

    const existing = await readTenantSettingJson<OooDelegationRule[]>(
      tenantId,
      SUPERGROUP_DELEGATIONS_KEY,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];

    const rule: OooDelegationRule = {
      id: crypto.randomUUID(),
      tenantId,
      managerId,
      delegateId,
      startDate,
      endDate,
      modules: finalModules,
      autoTriggerOnLeave,
      reason: String(input.reason || "Out of Office Backup Delegation").trim().slice(0, 240),
      isActive: true,
      source: "setting",
      createdAt: new Date().toISOString(),
      createdBy: actor.userId ?? null,
    };

    list.unshift(rule);
    await writeTenantSettingJson(tenantId, SUPERGROUP_DELEGATIONS_KEY, list, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "OOO_DELEGATION_CREATED",
      entityType: "OooDelegation",
      entityId: rule.id,
      newState: {
        managerId: rule.managerId,
        delegateId: rule.delegateId,
        startDate: rule.startDate,
        endDate: rule.endDate,
        autoTriggerOnLeave: rule.autoTriggerOnLeave,
      },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    return {
      ...rule,
      manager: {
        id: manager.id,
        fullName: `${manager.firstName || ""} ${manager.lastName || ""}`.trim() || manager.email,
        email: manager.email,
      },
      delegate: {
        id: delegate.id,
        fullName: `${delegate.firstName || ""} ${delegate.lastName || ""}`.trim() || delegate.email,
        email: delegate.email,
      },
    };
  }

  static async deleteOooDelegation(
    tenantId: string,
    id: string,
    actor: ActorContext & { restrictToManagerId?: string | null } = {}
  ): Promise<{ deleted: boolean; id: string }> {
    const db = getDb();
    const existing = await readTenantSettingJson<OooDelegationRule[]>(
      tenantId,
      SUPERGROUP_DELEGATIONS_KEY,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];
    const idx = list.findIndex((r) => r.id === id);

    if (idx !== -1) {
      const target = list[idx];
      if (actor.restrictToManagerId && target.managerId !== actor.restrictToManagerId) {
        throw Object.assign(new Error("Forbidden: You may only delete your own OOO delegation rules."), {
          status: 403,
        });
      }
      list.splice(idx, 1);
      await writeTenantSettingJson(tenantId, SUPERGROUP_DELEGATIONS_KEY, list, actor.userId);
      await AuditService.logMutation({
        tenantId,
        actorId: actor.userId ?? null,
        actorEmail: actor.email ?? null,
        action: "OOO_DELEGATION_DELETED",
        entityType: "OooDelegation",
        entityId: id,
        oldState: target,
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
      });
      return { deleted: true, id };
    }

    // Fallback: revoke legacy ApprovalDelegation row if present
    if (db.approvalDelegation?.findFirst) {
      const dbRow = await db.approvalDelegation.findFirst({ where: { id, tenantId } }).catch(() => null);
      if (dbRow) {
        if (actor.restrictToManagerId && dbRow.managerId !== actor.restrictToManagerId) {
          throw Object.assign(new Error("Forbidden: You may only delete your own OOO delegation rules."), {
            status: 403,
          });
        }
        await db.approvalDelegation.update({
          where: { id },
          data: { status: "REVOKED" },
        });
        return { deleted: true, id };
      }
    }

    throw Object.assign(new Error("OOO delegation rule not found."), { status: 404 });
  }

  /**
   * Resolves the effective approver for an employee given an Implicit Org Role:
   * - `manager`: direct reporting manager
   * - `skip_level_manager`: manager's manager
   * - `department_head`: topmost manager in the employee's department or designated Dept Head
   * - `hrbp`: tenant HRBP / HR Admin / HR department lead
   *
   * Automatically checks active OOO Delegation rules AND approved LeaveRequest records
   * covering `asOfDate` (default today), handing off to the designated backup delegate
   * (or skip-level backup if on leave without an explicit delegate) with full delegation trail!
   */
  static async resolveEffectiveApprover(
    tenantId: string,
    employeeId: string,
    implicitRole: ImplicitOrgRole,
    options: { asOfDate?: Date | string; module?: string } = {}
  ): Promise<ApproverResolutionResult> {
    if (!VALID_IMPLICIT_ROLES.includes(implicitRole)) {
      throw Object.assign(
        new Error(`Invalid implicitRole "${implicitRole}". Must be one of: ${VALID_IMPLICIT_ROLES.join(", ")}`),
        { status: 400 }
      );
    }

    const db = getDb();
    const asOfYmd = toIsoDateOnly(options.asOfDate || new Date());
    const dayStart = new Date(`${asOfYmd}T00:00:00.000Z`);
    const dayEnd = new Date(`${asOfYmd}T23:59:59.999Z`);
    const targetModule = options.module ? options.module.toLowerCase().trim() : null;

    const employees: EvaluatableEmployee[] = await db.employee.findMany({
      where: { tenantId },
      select: {
        ...SAFE_GRAPH_EMPLOYEE_SELECT,
        user: {
          select: {
            roles: { select: { role: true, tenantId: true } },
            workspaceRoleAssignments: {
              select: {
                tenantId: true,
                role: { select: { name: true, isActive: true } },
              },
            },
          },
        },
      },
    });

    const empMap = new Map<string, EvaluatableEmployee>();
    for (const e of employees) empMap.set(e.id, e);

    const requester = empMap.get(employeeId);
    if (!requester) {
      throw Object.assign(new Error("Employee not found in this workspace."), { status: 404 });
    }

    const toRef = (emp: EvaluatableEmployee): ResolvedEmployeeRef => ({
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email,
      email: emp.email,
      position: emp.position ?? null,
      departmentName: emp.department?.name ?? null,
      designationName: emp.designation?.name ?? null,
    });

    const isActiveEmp = (e: EvaluatableEmployee | undefined): e is EvaluatableEmployee =>
      Boolean(e && ["active", "on_leave"].includes(String(e.status || "active").toLowerCase()));

    // 1. Resolve Primary Approver by Implicit Org Role
    let primary: EvaluatableEmployee | null = null;

    if (implicitRole === "manager") {
      if (requester.managerId && requester.managerId !== requester.id) {
        const mgr = empMap.get(requester.managerId);
        if (isActiveEmp(mgr)) primary = mgr;
      }
    } else if (implicitRole === "skip_level_manager") {
      const visited = new Set<string>([requester.id]);
      const l1 = requester.managerId ? empMap.get(requester.managerId) : undefined;
      if (l1 && !visited.has(l1.id)) {
        visited.add(l1.id);
        const l2 = l1.managerId ? empMap.get(l1.managerId) : undefined;
        if (isActiveEmp(l2) && !visited.has(l2.id)) {
          primary = l2;
        }
      }
    } else if (implicitRole === "department_head") {
      // Walk reporting chain inside same department to find top department leader
      const visited = new Set<string>([requester.id]);
      let curr: EvaluatableEmployee | undefined = requester;
      let highestInDept: EvaluatableEmployee | null = null;
      while (curr?.managerId && !visited.has(curr.managerId)) {
        const nextMgr = empMap.get(curr.managerId);
        if (!isActiveEmp(nextMgr)) break;
        visited.add(nextMgr.id);
        if (requester.departmentId && nextMgr.departmentId === requester.departmentId) {
          highestInDept = nextMgr;
          curr = nextMgr;
        } else {
          break;
        }
      }

      if (highestInDept) {
        primary = highestInDept;
      } else if (requester.departmentId) {
        // Fallback: look for explicit Department Head / Director / VP / Lead in the same department
        const deptPeers = employees.filter(
          (e) =>
            e.id !== requester.id &&
            isActiveEmp(e) &&
            e.departmentId === requester.departmentId
        );
        const headPattern = /(department\s*head|head\s*of|\bhead\b|vp|vice\s*president|director|chief)/i;
        primary =
          deptPeers.find(
            (e) =>
              headPattern.test(String(e.designation?.name || "")) ||
              headPattern.test(String(e.position || "")) ||
              (e.user?.workspaceRoleAssignments || []).some(
                (a) => a.role?.isActive && /department\s*head/i.test(String(a.role?.name || ""))
              )
          ) ||
          deptPeers.find((e) => !e.managerId) ||
          null;
      }
    } else if (implicitRole === "hrbp") {
      const candidates = employees.filter((e) => e.id !== requester.id && isActiveEmp(e));
      const hrbpPattern = /(hrbp|hr\s*business\s*partner|people\s*partner)/i;
      const hrDeptPattern = /^(hr|human\s*resources|people(\s*ops|\s*operations)?)$/i;
      const hrRoleTokens = new Set(["hr_admin", "hr_manager", "hr"]);

      primary =
        candidates.find(
          (e) =>
            hrbpPattern.test(String(e.designation?.name || "")) ||
            hrbpPattern.test(String(e.position || ""))
        ) ||
        candidates.find((e) => hrDeptPattern.test(String(e.department?.name || "").trim())) ||
        candidates.find(
          (e) =>
            (e.user?.roles || []).some((r) => hrRoleTokens.has(String(r.role || "").toLowerCase())) ||
            (e.user?.workspaceRoleAssignments || []).some(
              (a) => a.role?.isActive && /\b(hr\s*admin|hr\s*manager|human\s*resources)\b/i.test(String(a.role?.name || ""))
            )
        ) ||
        null;
    }

    if (!primary) {
      return {
        employeeId,
        implicitRole,
        asOfDate: asOfYmd,
        primaryApprover: null,
        effectiveApprover: null,
        delegated: false,
        reason: "unresolved",
        activeLeave: null,
        delegationTrail: [],
      };
    }

    // 2. Load OOO Delegation Rules (Setting + ApprovalDelegation compatibility)
    const [settingRules, dbDelegations] = await Promise.all([
      readTenantSettingJson<OooDelegationRule[]>(tenantId, SUPERGROUP_DELEGATIONS_KEY, []),
      db.approvalDelegation?.findMany
        ? db.approvalDelegation
            .findMany({ where: { tenantId, status: "ACTIVE" } })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const allRules: OooDelegationRule[] = [
      ...(Array.isArray(settingRules) ? settingRules : []),
      ...(dbDelegations || []).map((row: any): OooDelegationRule => {
        let mods = ["all"];
        try {
          const parsed = JSON.parse(row.modulesJson || '["all"]');
          if (Array.isArray(parsed) && parsed.length > 0) mods = parsed.map((m) => String(m).toLowerCase());
        } catch {}
        return {
          id: row.id,
          tenantId,
          managerId: row.managerId,
          delegateId: row.delegateId,
          startDate: toIsoDateOnly(row.startDate),
          endDate: toIsoDateOnly(row.endDate),
          modules: mods,
          autoTriggerOnLeave: true,
          reason: "Approval Delegation",
          isActive: row.status === "ACTIVE",
          source: "approval_delegation",
          createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
        };
      }),
    ];

    const matchesModule = (rule: OooDelegationRule) => {
      if (!targetModule) return true;
      const mods = (rule.modules || ["all"]).map((m) => m.toLowerCase());
      return mods.includes("all") || mods.includes(targetModule);
    };

    const findApprovedLeaveCoveringDate = async (empId: string) => {
      if (!db.leaveRequest?.findFirst) return null;
      const lv = await db.leaveRequest
        .findFirst({
          where: {
            tenantId,
            employeeId: empId,
            status: "approved",
            startDate: { lte: dayEnd },
            endDate: { gte: dayStart },
          },
          select: { id: true, startDate: true, endDate: true, reason: true },
        })
        .catch(() => null);
      if (!lv) return null;
      return {
        id: lv.id,
        startDate: toIsoDateOnly(lv.startDate),
        endDate: toIsoDateOnly(lv.endDate),
        reason: lv.reason || null,
      };
    };

    // 3. Evaluate OOO Delegation & Approved Leave Handoff Chain (max 3 hops, cycle-safe)
    const visitedApprovers = new Set<string>([employeeId, primary.id]);
    let current = primary;
    const trail: DelegationTrailStep[] = [];
    let primaryActiveLeave: ApproverResolutionResult["activeLeave"] = null;
    let finalReason: ApproverResolutionResult["reason"] = "direct_resolution";

    for (let hop = 1; hop <= 3; hop++) {
      const leaveToday = await findApprovedLeaveCoveringDate(current.id);
      if (hop === 1 && leaveToday) {
        primaryActiveLeave = leaveToday;
      }

      const rulesForCurrent = allRules.filter(
        (r) => r.isActive !== false && r.managerId === current.id && matchesModule(r)
      );

      // Date-active OOO rule covering asOfYmd
      const dateActiveRule = rulesForCurrent.find(
        (r) =>
          Boolean(r.startDate && r.endDate) &&
          isDateWithinRange(asOfYmd, r.startDate, r.endDate) &&
          !visitedApprovers.has(r.delegateId)
      );

      // Leave-triggered backup delegate rule (autoTriggerOnLeave)
      const leaveBackupRule = leaveToday
        ? dateActiveRule ||
          rulesForCurrent.find(
            (r) => r.autoTriggerOnLeave && !visitedApprovers.has(r.delegateId)
          )
        : null;

      if (leaveToday && leaveBackupRule) {
        const nextDelegate = empMap.get(leaveBackupRule.delegateId);
        if (isActiveEmp(nextDelegate) && !visitedApprovers.has(nextDelegate.id)) {
          trail.push({
            step: hop,
            fromEmployeeId: current.id,
            fromName: toRef(current).fullName,
            toEmployeeId: nextDelegate.id,
            toName: toRef(nextDelegate).fullName,
            trigger: "approved_leave_delegate",
            ruleId: leaveBackupRule.id,
            leaveRequestId: leaveToday.id,
            reason: `${toRef(current).fullName} is on approved leave (${leaveToday.startDate} to ${leaveToday.endDate}); handed off to backup delegate ${toRef(nextDelegate).fullName}.`,
          });
          visitedApprovers.add(nextDelegate.id);
          current = nextDelegate;
          if (finalReason === "direct_resolution") finalReason = "approved_leave_ooo_handoff";
          continue;
        }
      }

      if (dateActiveRule) {
        const nextDelegate = empMap.get(dateActiveRule.delegateId);
        if (isActiveEmp(nextDelegate) && !visitedApprovers.has(nextDelegate.id)) {
          trail.push({
            step: hop,
            fromEmployeeId: current.id,
            fromName: toRef(current).fullName,
            toEmployeeId: nextDelegate.id,
            toName: toRef(nextDelegate).fullName,
            trigger: "ooo_rule",
            ruleId: dateActiveRule.id,
            reason: `Active OOO delegation (${dateActiveRule.startDate} to ${dateActiveRule.endDate}): ${dateActiveRule.reason || "Delegated"}`,
          });
          visitedApprovers.add(nextDelegate.id);
          current = nextDelegate;
          if (finalReason === "direct_resolution") finalReason = "active_ooo_delegation";
          continue;
        }
      }

      if (leaveToday && current.managerId && !visitedApprovers.has(current.managerId)) {
        const escalationMgr = empMap.get(current.managerId);
        if (isActiveEmp(escalationMgr)) {
          trail.push({
            step: hop,
            fromEmployeeId: current.id,
            fromName: toRef(current).fullName,
            toEmployeeId: escalationMgr.id,
            toName: toRef(escalationMgr).fullName,
            trigger: "approved_leave_escalation",
            leaveRequestId: leaveToday.id,
            reason: `${toRef(current).fullName} is on approved leave (${leaveToday.startDate} to ${leaveToday.endDate}) with no explicit delegate; auto-escalated to ${toRef(escalationMgr).fullName}.`,
          });
          visitedApprovers.add(escalationMgr.id);
          current = escalationMgr;
          if (finalReason === "direct_resolution") finalReason = "approved_leave_auto_escalation";
          continue;
        }
      }

      break;
    }

    return {
      employeeId,
      implicitRole,
      asOfDate: asOfYmd,
      primaryApprover: toRef(primary),
      effectiveApprover: toRef(current),
      delegated: current.id !== primary.id,
      reason: finalReason,
      activeLeave: primaryActiveLeave,
      delegationTrail: trail,
    };
  }

  // ─── Deliverable 3: SCIM 2.0 Config, Bearer Auth & Outbound Webhooks ──────

  static buildDefaultScimConfig(): StoredScimConfig {
    const webhooks = {} as Record<OutboundSaasProvider, StoredOutboundWebhookConfig>;
    for (const p of OUTBOUND_SAAS_PROVIDERS) {
      webhooks[p] = {
        provider: p,
        enabled: false,
        url: "",
        events: [...OUTBOUND_PROVIDER_META[p].defaultEvents],
        secretEncrypted: null,
        secretLast4: null,
        updatedAt: null,
      };
    }
    return {
      enabled: false,
      tokenHash: null,
      tokenPrefix: null,
      tokenLast4: null,
      tokenCreatedAt: null,
      tokenCreatedBy: null,
      autoCreateUsers: true,
      defaultEmploymentType: "full_time",
      deprovisionAction: "inactive",
      webhooks,
      updatedAt: new Date().toISOString(),
    };
  }

  static async getRawScimConfig(tenantId: string): Promise<StoredScimConfig> {
    const defaults = this.buildDefaultScimConfig();
    const stored = await readTenantSettingJson<Partial<StoredScimConfig> | null>(
      tenantId,
      SCIM_CONFIG_KEY,
      null
    );
    if (!stored || typeof stored !== "object") return defaults;

    const mergedWebhooks = { ...defaults.webhooks };
    for (const p of OUTBOUND_SAAS_PROVIDERS) {
      if (stored.webhooks && stored.webhooks[p]) {
        mergedWebhooks[p] = {
          ...defaults.webhooks[p],
          ...stored.webhooks[p],
          provider: p,
        };
      }
    }

    return {
      ...defaults,
      ...stored,
      webhooks: mergedWebhooks,
    };
  }

  static formatPublicScimConfig(cfg: StoredScimConfig) {
    const webhooks: PublicOutboundWebhookConfig[] = OUTBOUND_SAAS_PROVIDERS.map((p) => {
      const w = cfg.webhooks[p];
      const meta = OUTBOUND_PROVIDER_META[p];
      const hasSecret = Boolean(w?.secretEncrypted?.ciphertext);
      return {
        provider: p,
        label: meta.label,
        description: meta.description,
        enabled: Boolean(w?.enabled),
        url: w?.url || "",
        events: Array.isArray(w?.events) && w.events.length > 0 ? w.events : [...meta.defaultEvents],
        hasSecret,
        secretMasked: hasSecret ? `whsec_••••${w?.secretLast4 || "****"}` : null,
        updatedAt: w?.updatedAt || null,
      };
    });

    return {
      enabled: Boolean(cfg.enabled),
      hasToken: Boolean(cfg.tokenHash),
      tokenMasked:
        cfg.tokenHash && cfg.tokenPrefix && cfg.tokenLast4
          ? `${cfg.tokenPrefix}••••••••${cfg.tokenLast4}`
          : null,
      tokenCreatedAt: cfg.tokenCreatedAt,
      autoCreateUsers: Boolean(cfg.autoCreateUsers),
      defaultEmploymentType: cfg.defaultEmploymentType || "full_time",
      deprovisionAction: cfg.deprovisionAction || "inactive",
      endpoints: {
        basePath: "/api/scim/v2",
        serviceProviderConfig: "/api/scim/v2/ServiceProviderConfig",
        users: "/api/scim/v2/Users",
        groups: "/api/scim/v2/Groups",
      },
      webhooks,
      updatedAt: cfg.updatedAt,
    };
  }

  static async getScimConfig(tenantId: string) {
    const [cfg, deliveries] = await Promise.all([
      this.getRawScimConfig(tenantId),
      this.listWebhookDeliveries(tenantId, 30),
    ]);
    return {
      ...this.formatPublicScimConfig(cfg),
      recentDeliveries: deliveries,
    };
  }

  /**
   * Validates an outbound SaaS provisioning webhook URL against SSRF (private/loopback/link-local IPs,
   * internal hostnames, non-HTTPS protocols, embedded credentials, and DNS rebinding).
   */
  static async validateProvisioningWebhookUrl(
    rawUrl: string,
    options: { dnsLookup?: DnsLookupFn } = {}
  ) {
    return SsrfGuardService.assertSafeOutboundUrl(rawUrl, {
      allowHttpInDev: false,
      nodeEnv: "production",
      dnsLookup: options.dnsLookup,
    });
  }

  static signProvisioningWebhookPayload(
    rawBody: string,
    secret: string,
    timestampSec: string = String(Math.floor(Date.now() / 1000))
  ): { signatureHeader: string; timestampHeader: string; digestHex: string } {
    const signingInput = `${timestampSec}.${rawBody}`;
    const digestHex = SsrfGuardService.computeHmacSignature(signingInput, secret, "sha256");
    return {
      signatureHeader: `sha256=${digestHex}`,
      timestampHeader: timestampSec,
      digestHex,
    };
  }

  static verifyProvisioningWebhookSignature(
    rawBody: string,
    signatureHeader: string,
    secret: string,
    timestampSec: string
  ): boolean {
    const signingInput = `${timestampSec}.${rawBody}`;
    return SsrfGuardService.verifyHmacSignature(signingInput, signatureHeader, secret, "sha256");
  }

  static async updateScimConfig(
    tenantId: string,
    input: {
      enabled?: boolean;
      autoCreateUsers?: boolean;
      defaultEmploymentType?: string;
      deprovisionAction?: "inactive" | "terminated";
      webhooks?: Array<{
        provider: OutboundSaasProvider;
        enabled?: boolean;
        url?: string;
        secret?: string;
        events?: string[];
      }>;
    },
    actor: ActorContext = {},
    options: { dnsLookup?: DnsLookupFn } = {}
  ) {
    const current = await this.getRawScimConfig(tenantId);
    const next: StoredScimConfig = {
      ...current,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
      autoCreateUsers:
        input.autoCreateUsers !== undefined ? Boolean(input.autoCreateUsers) : current.autoCreateUsers,
      defaultEmploymentType:
        input.defaultEmploymentType &&
        (VALID_EMPLOYMENT_TYPES as readonly string[]).includes(input.defaultEmploymentType)
          ? (input.defaultEmploymentType as StoredScimConfig["defaultEmploymentType"])
          : current.defaultEmploymentType,
      deprovisionAction:
        input.deprovisionAction === "terminated" || input.deprovisionAction === "inactive"
          ? input.deprovisionAction
          : current.deprovisionAction,
      webhooks: { ...current.webhooks },
      updatedAt: new Date().toISOString(),
    };

    if (Array.isArray(input.webhooks)) {
      for (const item of input.webhooks) {
        if (!OUTBOUND_SAAS_PROVIDERS.includes(item.provider)) {
          throw Object.assign(new Error(`Unsupported provisioning provider: ${item.provider}`), {
            status: 400,
          });
        }
        const prev = current.webhooks[item.provider];
        const nextUrl = item.url !== undefined ? String(item.url).trim() : prev.url;
        const nextEnabled = item.enabled !== undefined ? Boolean(item.enabled) : prev.enabled;

        // Enforce SSRF protection on ANY configured webhook URL
        if (nextUrl) {
          await this.validateProvisioningWebhookUrl(nextUrl, { dnsLookup: options.dnsLookup });
        } else if (nextEnabled) {
          throw Object.assign(
            new Error(`${OUTBOUND_PROVIDER_META[item.provider].label} requires a valid HTTPS webhook URL to enable.`),
            { status: 400 }
          );
        }

        let secretEncrypted = prev.secretEncrypted ?? null;
        let secretLast4 = prev.secretLast4 ?? null;

        if (typeof item.secret === "string" && item.secret.trim().length > 0 && !item.secret.includes("••••")) {
          const trimmedSecret = item.secret.trim();
          if (trimmedSecret.length < 12) {
            throw Object.assign(new Error("Webhook signing secret must be at least 12 characters."), {
              status: 400,
            });
          }
          secretEncrypted = encryptWebhookSecret(trimmedSecret);
          secretLast4 = trimmedSecret.slice(-4);
        } else if (!secretEncrypted && nextUrl) {
          // Auto-provision strong signing secret if first time setting URL
          const generatedSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
          secretEncrypted = encryptWebhookSecret(generatedSecret);
          secretLast4 = generatedSecret.slice(-4);
        }

        const events =
          Array.isArray(item.events) && item.events.length > 0
            ? sanitizeStringArray(item.events)
            : prev.events;

        next.webhooks[item.provider] = {
          provider: item.provider,
          enabled: nextEnabled,
          url: nextUrl,
          events,
          secretEncrypted,
          secretLast4,
          updatedAt: new Date().toISOString(),
        };
      }
    }

    await writeTenantSettingJson(tenantId, SCIM_CONFIG_KEY, next, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SCIM_CONFIG_UPDATED",
      entityType: "ScimConfig",
      entityId: tenantId,
      newState: {
        enabled: next.enabled,
        deprovisionAction: next.deprovisionAction,
        enabledProviders: OUTBOUND_SAAS_PROVIDERS.filter((p) => next.webhooks[p].enabled),
      },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    return this.getScimConfig(tenantId);
  }

  /**
   * Generates a crypto-random SCIM 2.0 Bearer token, persists ONLY its SHA-256 hash
   * and masked preview, and returns the plaintext token ONCE.
   */
  static async rotateScimBearerToken(tenantId: string, actor: ActorContext = {}) {
    const current = await this.getRawScimConfig(tenantId);
    const plainToken = `mhscim_${crypto.randomBytes(32).toString("hex")}`;
    const tokenHash = crypto.createHash("sha256").update(plainToken).digest("hex");
    const nowIso = new Date().toISOString();

    const next: StoredScimConfig = {
      ...current,
      enabled: true,
      tokenHash,
      tokenPrefix: plainToken.slice(0, 12),
      tokenLast4: plainToken.slice(-4),
      tokenCreatedAt: nowIso,
      tokenCreatedBy: actor.userId ?? null,
      updatedAt: nowIso,
    };

    await writeTenantSettingJson(tenantId, SCIM_CONFIG_KEY, next, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SCIM_TOKEN_ROTATED",
      entityType: "ScimConfig",
      entityId: tenantId,
      newState: { tokenPrefix: next.tokenPrefix, tokenLast4: next.tokenLast4 },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    return {
      token: plainToken, // One-time plaintext exposure! Never returned by GET /scim/config.
      ...this.formatPublicScimConfig(next),
    };
  }

  static async revokeScimBearerToken(tenantId: string, actor: ActorContext = {}) {
    const current = await this.getRawScimConfig(tenantId);
    const next: StoredScimConfig = {
      ...current,
      enabled: false,
      tokenHash: null,
      tokenPrefix: null,
      tokenLast4: null,
      tokenCreatedAt: null,
      tokenCreatedBy: null,
      updatedAt: new Date().toISOString(),
    };
    await writeTenantSettingJson(tenantId, SCIM_CONFIG_KEY, next, actor.userId);

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: actor.email ?? null,
      action: "SCIM_TOKEN_REVOKED",
      entityType: "ScimConfig",
      entityId: tenantId,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    return this.formatPublicScimConfig(next);
  }

  /**
   * Constant-time SCIM Bearer Token authenticator across tenant configs.
   * If `expectedTenantId` is provided (from workspace subdomain host), restricts lookup to that tenant.
   */
  static async authenticateScimBearerToken(
    rawToken: string,
    expectedTenantId?: string | null
  ): Promise<{ tenantId: string; config: StoredScimConfig } | null> {
    const token = String(rawToken || "").trim();
    if (!token || token.length < 16) return null;

    const incomingHash = crypto.createHash("sha256").update(token).digest("hex");
    const db = getDb();

    if (expectedTenantId) {
      const cfg = await this.getRawScimConfig(expectedTenantId);
      if (cfg.enabled && cfg.tokenHash && timingSafeEqualHex(incomingHash, cfg.tokenHash)) {
        return { tenantId: expectedTenantId, config: cfg };
      }
      return null;
    }

    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        group: SUPERGROUP_SETTING_GROUP,
        key: SCIM_CONFIG_KEY,
      },
      select: { scopeId: true, valueJson: true },
    });

    for (const row of rows || []) {
      const val = row.valueJson as Partial<StoredScimConfig> | null;
      if (
        row.scopeId &&
        val?.enabled &&
        typeof val.tokenHash === "string" &&
        timingSafeEqualHex(incomingHash, val.tokenHash)
      ) {
        const merged = await this.getRawScimConfig(row.scopeId);
        return { tenantId: row.scopeId, config: merged };
      }
    }

    return null;
  }

  static async listWebhookDeliveries(tenantId: string, limit = 50): Promise<OutboundWebhookDeliveryLog[]> {
    const rows = await readTenantSettingJson<OutboundWebhookDeliveryLog[]>(
      tenantId,
      SCIM_DELIVERIES_KEY,
      []
    );
    const list = Array.isArray(rows) ? rows : [];
    return list.slice(0, Math.max(1, Math.min(100, limit)));
  }

  private static async appendDeliveryLog(
    tenantId: string,
    entry: OutboundWebhookDeliveryLog
  ): Promise<void> {
    const existing = await readTenantSettingJson<OutboundWebhookDeliveryLog[]>(
      tenantId,
      SCIM_DELIVERIES_KEY,
      []
    );
    const list = Array.isArray(existing) ? [entry, ...existing] : [entry];
    await writeTenantSettingJson(tenantId, SCIM_DELIVERIES_KEY, list.slice(0, 100), null);
  }

  /**
   * Triggers a signed outbound SaaS provisioning webhook (dry-run or live HTTPS POST)
   * with strict SSRF validation and HMAC-SHA256 `X-MasterHRMS-Signature`.
   */
  static async triggerProvisioningWebhook(
    tenantId: string,
    provider: OutboundSaasProvider,
    event: string,
    payload: Record<string, any>,
    options: {
      dryRun?: boolean;
      overrideUrl?: string;
      overrideSecret?: string;
      dnsLookup?: DnsLookupFn;
    } = {}
  ): Promise<{
    delivery: OutboundWebhookDeliveryLog;
    signedHeaders: Record<string, string>;
    rawBody: string;
  }> {
    if (!OUTBOUND_SAAS_PROVIDERS.includes(provider)) {
      throw Object.assign(new Error(`Unsupported provisioning provider: ${provider}`), { status: 400 });
    }

    const cfg = await this.getRawScimConfig(tenantId);
    const webhook = cfg.webhooks[provider];
    const targetUrl = String(options.overrideUrl ?? webhook?.url ?? "").trim();

    if (!targetUrl) {
      throw Object.assign(
        new Error(`No webhook URL configured for ${OUTBOUND_PROVIDER_META[provider].label}.`),
        { status: 400 }
      );
    }

    const startMs = Date.now();
    // Always run SSRF guard before signing or sending
    try {
      await this.validateProvisioningWebhookUrl(targetUrl, { dnsLookup: options.dnsLookup });
    } catch (err: any) {
      const blockedEntry: OutboundWebhookDeliveryLog = {
        id: crypto.randomUUID(),
        tenantId,
        provider,
        event,
        url: targetUrl,
        mode: options.dryRun !== false ? "dry_run" : "live",
        status: "blocked",
        httpStatus: null,
        signatureHeader: "",
        timestampHeader: String(Math.floor(Date.now() / 1000)),
        durationMs: Date.now() - startMs,
        error: err?.message || "SSRF URL blocked",
        responseSnippet: null,
        payloadSummary: { event, provider },
        createdAt: new Date().toISOString(),
      };
      await this.appendDeliveryLog(tenantId, blockedEntry).catch(() => {});
      if (err instanceof SsrfGuardError) throw err;
      throw Object.assign(new Error(err?.message || "Blocked outbound URL."), {
        status: 400,
        code: "SSRF_URL_BLOCKED",
      });
    }

    const signingSecret =
      (options.overrideSecret && options.overrideSecret.trim()) ||
      decryptWebhookSecret(webhook?.secretEncrypted) ||
      `whsec_${crypto.randomBytes(24).toString("hex")}`;

    const envelope = {
      id: crypto.randomUUID(),
      event,
      provider,
      tenantId,
      dryRun: options.dryRun !== false,
      occurredAt: new Date().toISOString(),
      data: payload,
    };
    const rawBody = JSON.stringify(envelope);
    const { signatureHeader, timestampHeader } = this.signProvisioningWebhookPayload(
      rawBody,
      signingSecret
    );

    const signedHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "MasterHRMS-SCIM-Provisioner/2.0",
      "X-MasterHRMS-Signature": signatureHeader,
      "X-MasterHRMS-Timestamp": timestampHeader,
      "X-MasterHRMS-Event": event,
      "X-MasterHRMS-Provider": provider,
    };

    const isDryRun = options.dryRun !== false;
    if (isDryRun) {
      const entry: OutboundWebhookDeliveryLog = {
        id: envelope.id,
        tenantId,
        provider,
        event,
        url: targetUrl,
        mode: "dry_run",
        status: "dry_run_ok",
        httpStatus: 200,
        signatureHeader,
        timestampHeader,
        durationMs: Date.now() - startMs,
        error: null,
        responseSnippet: "Dry-run validated (SSRF-safe HTTPS URL + HMAC-SHA256 signature generated).",
        payloadSummary: { event, provider, employeeEmail: payload?.email || payload?.userName || null },
        createdAt: envelope.occurredAt,
      };
      await this.appendDeliveryLog(tenantId, entry);
      return { delivery: entry, signedHeaders, rawBody };
    }

    // Live HTTPS delivery with strict 5s timeout
    const deliveryResult = await new Promise<{
      statusCode: number | null;
      snippet: string | null;
      error: string | null;
    }>((resolve) => {
      try {
        const parsed = new URL(targetUrl);
        const req = https.request(
          {
            hostname: parsed.hostname,
            port: parsed.port ? Number(parsed.port) : 443,
            path: `${parsed.pathname}${parsed.search}`,
            method: "POST",
            headers: {
              ...signedHeaders,
              "Content-Length": Buffer.byteLength(rawBody),
            },
            timeout: 5000,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk) => {
              if (chunks.length < 4) chunks.push(Buffer.from(chunk));
            });
            res.on("end", () => {
              const bodySnippet = Buffer.concat(chunks).toString("utf8").slice(0, 300);
              resolve({ statusCode: res.statusCode || null, snippet: bodySnippet, error: null });
            });
          }
        );
        req.on("timeout", () => {
          req.destroy();
          resolve({ statusCode: null, snippet: null, error: "Request timed out after 5000ms" });
        });
        req.on("error", (err) => {
          resolve({ statusCode: null, snippet: null, error: err.message });
        });
        req.write(rawBody);
        req.end();
      } catch (err: any) {
        resolve({ statusCode: null, snippet: null, error: err?.message || "Failed to send request" });
      }
    });

    const succeeded =
      !deliveryResult.error &&
      deliveryResult.statusCode !== null &&
      deliveryResult.statusCode >= 200 &&
      deliveryResult.statusCode < 300;

    const entry: OutboundWebhookDeliveryLog = {
      id: envelope.id,
      tenantId,
      provider,
      event,
      url: targetUrl,
      mode: "live",
      status: succeeded ? "success" : "failed",
      httpStatus: deliveryResult.statusCode,
      signatureHeader,
      timestampHeader,
      durationMs: Date.now() - startMs,
      error: deliveryResult.error || (!succeeded ? `HTTP ${deliveryResult.statusCode}` : null),
      responseSnippet: deliveryResult.snippet,
      payloadSummary: { event, provider, employeeEmail: payload?.email || payload?.userName || null },
      createdAt: envelope.occurredAt,
    };
    await this.appendDeliveryLog(tenantId, entry);
    return { delivery: entry, signedHeaders, rawBody };
  }

  static async dispatchScimEventToEnabledWebhooks(
    tenantId: string,
    event: string,
    payload: Record<string, any>
  ): Promise<void> {
    try {
      const cfg = await this.getRawScimConfig(tenantId);
      for (const p of OUTBOUND_SAAS_PROVIDERS) {
        const wh = cfg.webhooks[p];
        if (!wh?.enabled || !wh.url) continue;
        if (wh.events.length > 0 && !wh.events.includes(event)) continue;
        // Fire non-blocking dry-run or live delivery depending on env (avoid external egress during vitest)
        await this.triggerProvisioningWebhook(tenantId, p, event, payload, {
          dryRun: process.env.NODE_ENV === "test",
        }).catch(() => {});
      }
    } catch {
      // Never fail primary SCIM operation due to outbound webhook delivery issues
    }
  }

  // ─── SCIM 2.0 Users & Groups Engine (RFC 7643 / 7644) ─────────────────────

  static formatScimUser(emp: any, baseUrl: string) {
    const active = String(emp.status || "active").toLowerCase() === "active";
    const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email;
    const createdIso = emp.createdAt ? new Date(emp.createdAt).toISOString() : new Date().toISOString();
    const updatedIso = emp.updatedAt ? new Date(emp.updatedAt).toISOString() : createdIso;

    const resource: Record<string, any> = {
      schemas: [SCIM_SCHEMA_USER, SCIM_SCHEMA_ENTERPRISE_USER],
      id: emp.id,
      externalId: emp.employeeCode || emp.id,
      userName: emp.email,
      name: {
        formatted: fullName,
        givenName: emp.firstName || "",
        familyName: emp.lastName || "",
      },
      displayName: fullName,
      title: emp.designation?.name || emp.position || "",
      active,
      emails: [
        {
          value: emp.email,
          type: "work",
          primary: true,
        },
      ],
      ...(emp.phone
        ? {
            phoneNumbers: [{ value: emp.phone, type: "work", primary: true }],
          }
        : {}),
      [SCIM_SCHEMA_ENTERPRISE_USER]: {
        employeeNumber: emp.employeeCode || "",
        department: emp.department?.name || "",
        division: emp.branch?.name || "",
        ...(emp.managerId
          ? {
              manager: {
                value: emp.managerId,
              },
            }
          : {}),
      },
      meta: {
        resourceType: "User",
        created: createdIso,
        lastModified: updatedIso,
        location: `${baseUrl}/Users/${emp.id}`,
      },
    };
    return resource;
  }

  static parseScimFilter(rawFilter?: string | null): Array<{
    attr: string;
    op: "eq" | "ne" | "co" | "sw" | "ew";
    value: string | boolean;
  }> {
    if (!rawFilter || !rawFilter.trim()) return [];
    const clauses = rawFilter.trim().split(/\s+and\s+/i);
    const parsed: Array<{ attr: string; op: "eq" | "ne" | "co" | "sw" | "ew"; value: string | boolean }> = [];
    const clauseRe = /^([a-zA-Z0-9_.:-]+)\s+(eq|ne|co|sw|ew)\s+(?:"([^"]*)"|'([^']*)'|(true|false)|([^\s]+))$/i;

    for (const clause of clauses) {
      const m = clause.trim().match(clauseRe);
      if (!m) continue;
      const attr = m[1].toLowerCase();
      const op = m[2].toLowerCase() as "eq" | "ne" | "co" | "sw" | "ew";
      let value: string | boolean;
      if (m[3] !== undefined) value = m[3];
      else if (m[4] !== undefined) value = m[4];
      else if (m[5] !== undefined) value = m[5].toLowerCase() === "true";
      else value = m[6] || "";
      parsed.push({ attr, op, value });
    }
    return parsed;
  }

  private static matchScimAttribute(
    actual: string | boolean,
    op: "eq" | "ne" | "co" | "sw" | "ew",
    expected: string | boolean
  ): boolean {
    if (typeof actual === "boolean" || typeof expected === "boolean") {
      const a = typeof actual === "boolean" ? actual : String(actual).toLowerCase() === "true";
      const b = typeof expected === "boolean" ? expected : String(expected).toLowerCase() === "true";
      return op === "ne" ? a !== b : a === b;
    }
    const a = String(actual || "").toLowerCase();
    const b = String(expected || "").toLowerCase();
    switch (op) {
      case "eq":
        return a === b;
      case "ne":
        return a !== b;
      case "co":
        return a.includes(b);
      case "sw":
        return a.startsWith(b);
      case "ew":
        return a.endsWith(b);
      default:
        return false;
    }
  }

  static async listScimUsers(
    tenantId: string,
    baseUrl: string,
    params: { filter?: string; startIndex?: number; count?: number } = {}
  ) {
    const db = getDb();
    const employees = await db.employee.findMany({
      where: { tenantId },
      select: SAFE_GRAPH_EMPLOYEE_SELECT,
      orderBy: [{ createdAt: "asc" }],
    });

    const filters = this.parseScimFilter(params.filter);
    const filtered =
      filters.length === 0
        ? employees
        : employees.filter((emp: any) => {
            const isActive = String(emp.status || "active").toLowerCase() === "active";
            return filters.every((f) => {
              switch (f.attr) {
                case "username":
                case "emails.value":
                case "email":
                  return this.matchScimAttribute(emp.email || "", f.op, f.value);
                case "externalid":
                case "employeenumber":
                  return this.matchScimAttribute(emp.employeeCode || "", f.op, f.value);
                case "active":
                  return this.matchScimAttribute(isActive, f.op, f.value);
                case "name.givenname":
                  return this.matchScimAttribute(emp.firstName || "", f.op, f.value);
                case "name.familyname":
                  return this.matchScimAttribute(emp.lastName || "", f.op, f.value);
                case "displayname":
                  return this.matchScimAttribute(
                    `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
                    f.op,
                    f.value
                  );
                default:
                  return true;
              }
            });
          });

    const startIndex = Math.max(1, Number(params.startIndex) || 1);
    const count = Math.max(0, Math.min(200, params.count !== undefined ? Number(params.count) : 50));
    const slice = filtered.slice(startIndex - 1, startIndex - 1 + count);

    return {
      schemas: [SCIM_SCHEMA_LIST],
      totalResults: filtered.length,
      startIndex,
      itemsPerPage: slice.length,
      Resources: slice.map((e: any) => this.formatScimUser(e, baseUrl)),
    };
  }

  static async getScimUserById(tenantId: string, id: string, baseUrl: string) {
    const db = getDb();
    const emp = await db.employee.findFirst({
      where: { id, tenantId },
      select: SAFE_GRAPH_EMPLOYEE_SELECT,
    });
    if (!emp) return null;
    return this.formatScimUser(emp, baseUrl);
  }

  static async createScimUser(
    tenantId: string,
    body: Record<string, any>,
    baseUrl: string,
    actor: ActorContext = {}
  ) {
    const db = getDb();
    const primaryEmail =
      String(
        body?.userName ||
          (Array.isArray(body?.emails)
            ? (body.emails.find((e: any) => e?.primary)?.value || body.emails[0]?.value)
            : "") ||
          ""
      )
        .trim()
        .toLowerCase();

    if (!primaryEmail || !primaryEmail.includes("@")) {
      throw Object.assign(new Error("SCIM User requires a valid email in userName or emails[0].value."), {
        status: 400,
        scimType: "invalidValue",
      });
    }

    const existing = await db.employee.findFirst({
      where: { tenantId, email: primaryEmail },
      select: { id: true },
    });
    if (existing) {
      throw Object.assign(new Error(`User with userName "${primaryEmail}" already exists.`), {
        status: 409,
        scimType: "uniqueness",
      });
    }

    const displayName = String(body?.displayName || body?.name?.formatted || "").trim();
    const nameParts = displayName ? displayName.split(/\s+/) : [];
    const firstName =
      String(body?.name?.givenName || nameParts[0] || primaryEmail.split("@")[0]).trim().slice(0, 100);
    const lastName =
      String(body?.name?.familyName || nameParts.slice(1).join(" ") || "User").trim().slice(0, 100);

    const cfg = await this.getRawScimConfig(tenantId);
    const employeeCode =
      String(body?.externalId || body?.[SCIM_SCHEMA_ENTERPRISE_USER]?.employeeNumber || "")
        .trim()
        .slice(0, 50) || `SCIM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const enterpriseExt = body?.[SCIM_SCHEMA_ENTERPRISE_USER] || {};
    let departmentId: string | null = null;
    if (enterpriseExt.department && db.department?.findFirst) {
      const dept = await db.department
        .findFirst({
          where: {
            tenantId,
            name: { equals: String(enterpriseExt.department).trim(), mode: "insensitive" },
          },
          select: { id: true },
        })
        .catch(() => null);
      if (dept?.id) departmentId = dept.id;
    }

    const active = body?.active !== false;
    const phone =
      Array.isArray(body?.phoneNumbers) && body.phoneNumbers[0]?.value
        ? String(body.phoneNumbers[0].value).trim().slice(0, 50)
        : null;

    const created = await db.employee.create({
      data: {
        tenantId,
        employeeCode,
        firstName,
        lastName,
        email: primaryEmail,
        phone,
        position: body?.title ? String(body.title).trim().slice(0, 150) : null,
        employmentType: cfg.defaultEmploymentType || "full_time",
        status: active ? "active" : "inactive",
        joinedAt: new Date(),
        ...(departmentId ? { departmentId } : {}),
      },
      select: SAFE_GRAPH_EMPLOYEE_SELECT,
    });

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: "scim-2.0@system",
      action: "SCIM_USER_CREATED",
      entityType: "Employee",
      entityId: created.id,
      newState: { email: created.email, employeeCode: created.employeeCode, status: created.status },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    void this.dispatchScimEventToEnabledWebhooks(tenantId, "scim.user.provisioned", {
      employeeId: created.id,
      employeeCode: created.employeeCode,
      email: created.email,
      fullName: `${created.firstName} ${created.lastName}`.trim(),
      active,
    });

    return this.formatScimUser(created, baseUrl);
  }

  private static async applySafeDeprovisionOrReactivate(
    tenantId: string,
    emp: { id: string; userId?: string | null; email: string },
    active: boolean,
    deprovisionAction: "inactive" | "terminated"
  ) {
    const db = getDb();
    if (!active) {
      // Safe deprovisioning: disable workspace login flag WITHOUT wiping RBAC role assignments,
      // revoke active device sessions, and invalidate auth caches!
      if (emp.userId) {
        await db.setting
          .upsert({
            where: {
              scope_scopeId_key: {
                scope: "TENANT",
                scopeId: tenantId,
                key: buildWorkspaceUserDisabledKey(emp.userId),
              },
            },
            update: {
              group: WORKSPACE_USER_ACCESS_GROUP,
              valueJson: {
                disabled: true,
                reason: "SCIM 2.0 Deprovisioned",
                disabledAt: new Date().toISOString(),
              },
              valueType: "json",
              isSecret: false,
              version: { increment: 1 },
            },
            create: {
              scope: "TENANT",
              scopeId: tenantId,
              group: WORKSPACE_USER_ACCESS_GROUP,
              key: buildWorkspaceUserDisabledKey(emp.userId),
              valueJson: {
                disabled: true,
                reason: "SCIM 2.0 Deprovisioned",
                disabledAt: new Date().toISOString(),
              },
              valueType: "json",
              isSecret: false,
              version: 1,
            },
          })
          .catch(() => {});

        try {
          const markDisabledFn = (authMiddleware as any).markWorkspaceUserDisabled;
          if (typeof markDisabledFn === "function") {
            await Promise.resolve(markDisabledFn(tenantId, emp.userId, true)).catch(() => {});
          }
        } catch {}
        invalidateAuthCache(emp.userId, tenantId);
        await Promise.resolve(revokeAllSessions(emp.userId, tenantId, { dbClient: db })).catch(() => 0);
      }
      return deprovisionAction;
    } else {
      // Re-activation: lift workspace disabled flag
      if (emp.userId) {
        await db.setting
          .deleteMany({
            where: {
              scope: "TENANT",
              scopeId: tenantId,
              key: buildWorkspaceUserDisabledKey(emp.userId),
            },
          })
          .catch(() => {});
        try {
          const markDisabledFn = (authMiddleware as any).markWorkspaceUserDisabled;
          if (typeof markDisabledFn === "function") {
            await Promise.resolve(markDisabledFn(tenantId, emp.userId, false)).catch(() => {});
          }
        } catch {}
        invalidateAuthCache(emp.userId, tenantId);
      }
      return "active";
    }
  }

  static async patchScimUser(
    tenantId: string,
    id: string,
    body: Record<string, any>,
    baseUrl: string,
    actor: ActorContext = {}
  ) {
    const db = getDb();
    const existing = await db.employee.findFirst({
      where: { id, tenantId },
      select: SAFE_GRAPH_EMPLOYEE_SELECT,
    });
    if (!existing) {
      throw Object.assign(new Error("SCIM User not found."), { status: 404 });
    }

    const cfg = await this.getRawScimConfig(tenantId);
    const updateData: Record<string, any> = {};
    let requestedActive: boolean | undefined;

    const applyKeyVal = (pathStr: string | undefined, value: any) => {
      const p = String(pathStr || "").trim().toLowerCase();
      if (!p && value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) {
          applyKeyVal(k, v);
        }
        return;
      }
      if (p === "active") {
        requestedActive = typeof value === "boolean" ? value : String(value).toLowerCase() === "true";
      } else if (p === "name.givenname" || p === "givenname") {
        if (typeof value === "string" && value.trim()) updateData.firstName = value.trim().slice(0, 100);
      } else if (p === "name.familyname" || p === "familyname") {
        if (typeof value === "string" && value.trim()) updateData.lastName = value.trim().slice(0, 100);
      } else if (p === "name" && value && typeof value === "object") {
        if (value.givenName) updateData.firstName = String(value.givenName).trim().slice(0, 100);
        if (value.familyName) updateData.lastName = String(value.familyName).trim().slice(0, 100);
      } else if (p === "title") {
        updateData.position = value ? String(value).trim().slice(0, 150) : null;
      } else if (p === "username" && typeof value === "string" && value.includes("@")) {
        updateData.email = value.trim().toLowerCase();
      } else if (p === "externalid" && typeof value === "string" && value.trim()) {
        updateData.employeeCode = value.trim().slice(0, 50);
      } else if (p === "phonenumbers" && Array.isArray(value) && value[0]?.value) {
        updateData.phone = String(value[0].value).trim().slice(0, 50);
      }
    };

    if (Array.isArray(body?.Operations)) {
      for (const op of body.Operations) {
        const opName = String(op?.op || "replace").toLowerCase();
        if (opName === "replace" || opName === "add") {
          applyKeyVal(op.path, op.value);
        } else if (opName === "remove") {
          const p = String(op?.path || "").toLowerCase();
          if (p === "title") updateData.position = null;
          if (p === "phonenumbers") updateData.phone = null;
        }
      }
    } else {
      // Support direct SCIM PUT / flat JSON PATCH payloads
      applyKeyVal("", body);
    }

    let deprovisioned = false;
    if (requestedActive !== undefined) {
      const nextStatus = await this.applySafeDeprovisionOrReactivate(
        tenantId,
        existing,
        requestedActive,
        cfg.deprovisionAction || "inactive"
      );
      updateData.status = nextStatus;
      deprovisioned = !requestedActive;
    }

    const updated =
      Object.keys(updateData).length > 0
        ? await db.employee.update({
            where: { id: existing.id },
            data: updateData,
            select: SAFE_GRAPH_EMPLOYEE_SELECT,
          })
        : existing;

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: "scim-2.0@system",
      action: deprovisioned ? "SCIM_USER_DEPROVISIONED" : "SCIM_USER_UPDATED",
      entityType: "Employee",
      entityId: updated.id,
      oldState: { status: existing.status, email: existing.email },
      newState: { status: updated.status, email: updated.email, deprovisioned },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    void this.dispatchScimEventToEnabledWebhooks(
      tenantId,
      deprovisioned ? "scim.user.deprovisioned" : "scim.user.updated",
      {
        employeeId: updated.id,
        employeeCode: updated.employeeCode,
        email: updated.email,
        status: updated.status,
        active: String(updated.status || "active").toLowerCase() === "active",
      }
    );

    return this.formatScimUser(updated, baseUrl);
  }

  static async deleteScimUser(
    tenantId: string,
    id: string,
    actor: ActorContext = {}
  ): Promise<boolean> {
    const db = getDb();
    const existing = await db.employee.findFirst({
      where: { id, tenantId },
      select: { id: true, userId: true, email: true, employeeCode: true, status: true },
    });
    if (!existing) return false;

    const cfg = await this.getRawScimConfig(tenantId);
    const nextStatus = await this.applySafeDeprovisionOrReactivate(
      tenantId,
      existing,
      false,
      cfg.deprovisionAction || "inactive"
    );

    await db.employee.update({
      where: { id: existing.id },
      data: { status: nextStatus },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: actor.userId ?? null,
      actorEmail: "scim-2.0@system",
      action: "SCIM_USER_DELETED",
      entityType: "Employee",
      entityId: existing.id,
      oldState: { status: existing.status },
      newState: { status: nextStatus },
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    });

    void this.dispatchScimEventToEnabledWebhooks(tenantId, "scim.user.deprovisioned", {
      employeeId: existing.id,
      employeeCode: existing.employeeCode,
      email: existing.email,
      status: nextStatus,
      active: false,
      trigger: "DELETE",
    });

    return true;
  }

  static formatScimGroup(sg: SupergroupWithMembers, baseUrl: string) {
    return {
      schemas: [SCIM_SCHEMA_GROUP],
      id: sg.id,
      externalId: sg.slug,
      displayName: sg.name,
      members: sg.members.map((m) => ({
        value: m.id,
        $ref: `${baseUrl}/Users/${m.id}`,
        display: m.fullName,
        type: "User",
      })),
      meta: {
        resourceType: "Group",
        created: sg.createdAt,
        lastModified: sg.updatedAt,
        location: `${baseUrl}/Groups/${sg.id}`,
      },
    };
  }

  static async listScimGroups(
    tenantId: string,
    baseUrl: string,
    params: { filter?: string; startIndex?: number; count?: number } = {}
  ) {
    const { supergroups } = await this.listSupergroups(tenantId);
    const syncable = supergroups.filter(
      (sg) => sg.isActive !== false && sg.policyBindings?.scimGroupSync !== false
    );

    const filters = this.parseScimFilter(params.filter);
    const filtered =
      filters.length === 0
        ? syncable
        : syncable.filter((sg) =>
            filters.every((f) => {
              if (f.attr === "displayname") return this.matchScimAttribute(sg.name, f.op, f.value);
              if (f.attr === "externalid") return this.matchScimAttribute(sg.slug, f.op, f.value);
              if (f.attr === "id") return this.matchScimAttribute(sg.id, f.op, f.value);
              return true;
            })
          );

    const startIndex = Math.max(1, Number(params.startIndex) || 1);
    const count = Math.max(0, Math.min(200, params.count !== undefined ? Number(params.count) : 50));
    const slice = filtered.slice(startIndex - 1, startIndex - 1 + count);

    return {
      schemas: [SCIM_SCHEMA_LIST],
      totalResults: filtered.length,
      startIndex,
      itemsPerPage: slice.length,
      Resources: slice.map((sg) => this.formatScimGroup(sg, baseUrl)),
    };
  }

  static async getScimGroupById(tenantId: string, id: string, baseUrl: string) {
    const sg = await this.getSupergroupById(tenantId, id);
    if (!sg || sg.isActive === false || sg.policyBindings?.scimGroupSync === false) return null;
    return this.formatScimGroup(sg, baseUrl);
  }

  /**
   * Static convenience wrapper for lifecycle provisioning fan-out.
   */
  static async dispatchLifecycleProvisioningEvent(
    tenantId: string,
    event: LifecycleProvisioningEvent,
    employee: LifecycleProvisioningEmployeeInput,
    options: { dryRun?: boolean; dnsLookup?: DnsLookupFn } = {}
  ) {
    return dispatchLifecycleProvisioningEvent(tenantId, event, employee, options);
  }
}

// ─── Phase 3B: Lifecycle Outbound SCIM Provisioning Fan-Out Helper ─────────

export type LifecycleProvisioningEvent =
  | "employee.created"
  | "employee.updated"
  | "employee.exited";

export interface LifecycleProvisioningEmployeeInput {
  id: string;
  employeeCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  status?: string | null;
  position?: string | null;
  employmentType?: string | null;
  departmentId?: string | null;
  branchId?: string | null;
  designationId?: string | null;
  department?: { id?: string; name?: string } | null;
  branch?: { id?: string; name?: string } | null;
  designation?: { id?: string; name?: string } | null;
  [key: string]: any;
}

const LIFECYCLE_TO_SCIM_EVENT_ALIAS: Record<LifecycleProvisioningEvent, string> = {
  "employee.created": "scim.user.provisioned",
  "employee.updated": "scim.user.updated",
  "employee.exited": "scim.user.deprovisioned",
};

/**
 * Fans out an HMAC-SHA256 signed provisioning webhook payload to every enabled
 * Google Workspace / Microsoft 365 / Slack / GitHub webhook configured for the tenant.
 * Strictly SSRF-guarded, non-PII, logged to the delivery ledger, and fail-safe (never throws).
 */
export async function dispatchLifecycleProvisioningEvent(
  tenantId: string,
  event: LifecycleProvisioningEvent,
  employee: LifecycleProvisioningEmployeeInput,
  options: { dryRun?: boolean; dnsLookup?: DnsLookupFn } = {}
): Promise<{
  event: LifecycleProvisioningEvent;
  scimEventAlias: string;
  dispatchedCount: number;
  deliveries: OutboundWebhookDeliveryLog[];
}> {
  const scimEventAlias = LIFECYCLE_TO_SCIM_EVENT_ALIAS[event] || event;
  const deliveries: OutboundWebhookDeliveryLog[] = [];

  try {
    if (!tenantId || !employee?.id) {
      return { event, scimEventAlias, dispatchedCount: 0, deliveries };
    }

    const cfg = await SupergroupsService.getRawScimConfig(tenantId);
    const fullName =
      `${employee.firstName || ""} ${employee.lastName || ""}`.trim() ||
      employee.email ||
      employee.id;
    const effectiveStatus =
      event === "employee.exited" ? "terminated" : String(employee.status || "active");
    const isActive =
      event === "employee.exited"
        ? false
        : effectiveStatus.toLowerCase() === "active";

    // Strict non-PII provisioning payload (excludes salary, PAN, Aadhaar, bank details)
    const payload: Record<string, any> = {
      employeeId: employee.id,
      employeeCode: employee.employeeCode ?? null,
      email: employee.email ?? null,
      firstName: employee.firstName ?? null,
      lastName: employee.lastName ?? null,
      fullName,
      position: employee.position ?? null,
      employmentType: employee.employmentType ?? null,
      departmentId: employee.departmentId ?? employee.department?.id ?? null,
      departmentName: employee.department?.name ?? null,
      branchId: employee.branchId ?? employee.branch?.id ?? null,
      branchName: employee.branch?.name ?? null,
      designationId: employee.designationId ?? employee.designation?.id ?? null,
      designationName: employee.designation?.name ?? null,
      status: effectiveStatus,
      active: isActive,
      lifecycleEvent: event,
      scimEvent: scimEventAlias,
    };

    const isDryRun = options.dryRun ?? process.env.NODE_ENV === "test";

    for (const provider of OUTBOUND_SAAS_PROVIDERS) {
      const wh = cfg.webhooks[provider];
      if (!wh?.enabled || !wh.url) continue;

      const subscribed = Array.isArray(wh.events) ? wh.events : [];
      const matchesEvent =
        subscribed.length === 0 ||
        subscribed.includes(event) ||
        subscribed.includes(scimEventAlias) ||
        subscribed.includes("*");
      if (!matchesEvent) continue;

      try {
        const res = await SupergroupsService.triggerProvisioningWebhook(
          tenantId,
          provider,
          event,
          payload,
          {
            dryRun: isDryRun,
            dnsLookup: options.dnsLookup,
          }
        );
        if (res?.delivery) {
          deliveries.push(res.delivery);
        }
      } catch {
        // SSRF blocks and transient delivery failures are already logged to delivery ledger;
        // never interrupt primary hire/update/exit flow.
      }
    }
  } catch {
    // Fail-safe boundary: never break employee lifecycle transactions
  }

  return {
    event,
    scimEventAlias,
    dispatchedCount: deliveries.length,
    deliveries,
  };
}
