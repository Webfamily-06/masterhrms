/**
 * FIX-035 (GAP-028 / GAP-031): DPDP Biometric Attendance Consent Service
 *
 * Security & Compliance invariants:
 * - Zero new DB tables/migrations: stores structured consent state in existing `Setting`
 *   table (`scope: "TENANT"`, `scopeId: tenantId`, `group: "dpdp_biometric_consent"`,
 *   `key: "employee:<employeeId>"`) and writes tamper-evident `AuditService.logMutation` entries.
 * - Strictly self-only for employee endpoints: enforces `employee.userId === userId && employee.tenantId === tenantId`.
 * - NEVER stores, returns, or logs biometric templates, face embeddings, or raw selfie images.
 * - Explicit opt-in required: `explicitConfirmation === true` is mandatory to record `"granted"`.
 * - Never activates paid PAD providers or production face recognition automatically.
 * - Documents honest processing mode based on actual server configuration.
 */

import { AuditService } from "../audit.service";

export const BIOMETRIC_CONSENT_GROUP = "dpdp_biometric_consent";
export const BIOMETRIC_CONSENT_POLICY_VERSION = "DPDP-BIO-2026.1";
export const BIOMETRIC_CONSENT_PURPOSE = "workplace_attendance_verification";

export type BiometricConsentStatus = "not_recorded" | "granted" | "declined" | "withdrawn";
export type NonBiometricFallbackMethod = "web_check_in" | "regularization_approval" | "kiosk_pin";

export interface BiometricConsentHistoryEntry {
  action: "granted" | "declined" | "withdrawn";
  timestamp: string;
  actorUserId: string;
  policyVersion: string;
  fallbackMethod?: NonBiometricFallbackMethod;
  reason?: string;
}

export interface BiometricConsentRecord {
  employeeId: string;
  tenantId: string;
  purpose: string;
  status: BiometricConsentStatus;
  policyVersion: string;
  consentedAt: string | null;
  declinedAt: string | null;
  withdrawnAt: string | null;
  actorUserId: string | null;
  preferredFallbackMethod: NonBiometricFallbackMethod;
  updatedAt: string | null;
  history: BiometricConsentHistoryEntry[];
}

export interface BiometricConsentNotice {
  policyVersion: string;
  purpose: string;
  processingMode: "unconfigured_fail_closed" | "self_hosted_private_service" | "sandbox_non_production";
  processingDescription: string;
  dataCollected: string;
  usageScope: string;
  accessRestrictions: string;
  retentionPolicyNote: string;
  withdrawalInstructions: string;
  declineConsequences: string;
  legalReviewDisclaimer: string;
  supportedFallbacks: Array<{
    method: NonBiometricFallbackMethod;
    label: string;
    route: string;
    description: string;
  }>;
}

export function buildBiometricConsentKey(employeeId: string): string {
  return `employee:${employeeId}`;
}

export function buildBiometricConsentNotice(): BiometricConsentNotice {
  const provider = String(process.env.FACE_MATCH_PROVIDER || "").trim().toLowerCase();
  const hasSelfHostedUrl = Boolean(String(process.env.FACE_RECOGNITION_SERVICE_URL || "").trim());

  let processingMode: BiometricConsentNotice["processingMode"] = "unconfigured_fail_closed";
  let processingDescription =
    "Production biometric face matching is currently disabled (fail-closed) pending commercial anti-spoof (PAD) and infrastructure readiness. No external third-party biometric API is invoked.";

  if (provider === "self_hosted_http" && hasSelfHostedUrl) {
    processingMode = "self_hosted_private_service";
    processingDescription =
      "Processed by the organization's private self-hosted face verification microservice over internal authenticated transport; no public third-party biometric SaaS is called.";
  } else if (process.env.NODE_ENV !== "production" && provider === "sandbox_face_v1") {
    processingMode = "sandbox_non_production";
    processingDescription =
      "Non-production sandbox environment only. Production matching remains fail-closed until verified self-hosted PAD and legal sign-off are completed.";
  }

  return {
    policyVersion: BIOMETRIC_CONSENT_POLICY_VERSION,
    purpose: BIOMETRIC_CONSENT_PURPOSE,
    processingMode,
    processingDescription,
    dataCollected:
      "A reference facial verification descriptor derived from your live enrollment photo, used strictly to verify attendance punches when you opt in.",
    usageScope:
      "Used solely for workplace attendance verification within your employer's MasterHRMS workspace. Never used for marketing, profiling, or cross-employer tracking.",
    accessRestrictions:
      "Restricted to authorized HR/Attendance Administrators within your tenant workspace. Consent status views never expose facial templates or raw biometric payloads.",
    retentionPolicyNote:
      "Consent and withdrawal records are maintained in your tenant audit trail. Statutory attendance muster rolls follow applicable employer/labour retention rules; biometric enrollment templates are deactivated upon withdrawal and subject to your organization's approved DPO retention schedule.",
    withdrawalInstructions:
      "You may withdraw biometric consent at any time from Smart Attendance or Privacy settings without penalty. Withdrawal immediately marks your face profile inactive and switches you to a non-biometric attendance method.",
    declineConsequences:
      "Declining biometric enrollment carries zero employment or payroll penalty. You can immediately record attendance using standard Web Check-In, Supervisor-Approved Regularization, or Kiosk Employee Code/PIN mode where enabled.",
    legalReviewDisclaimer:
      "This interface records explicit employee consent and non-biometric preferences; employer legal/DPO policy sign-off and production PAD readiness remain governed separately.",
    supportedFallbacks: [
      {
        method: "web_check_in",
        label: "Standard Web Check-In / Check-Out",
        route: "/me/attendance",
        description: "Mark daily attendance through the authenticated web or mobile portal without face capture.",
      },
      {
        method: "regularization_approval",
        label: "Supervisor-Approved Attendance Regularization",
        route: "/me/attendance/regularizations",
        description: "Submit attendance entries for reporting manager or HR approval when biometric capture is declined.",
      },
      {
        method: "kiosk_pin",
        label: "Shared Kiosk Employee Code / PIN Mode",
        route: "/hr/attendance/kiosk",
        description: "Use branch kiosk terminal with Employee ID and PIN where selfie-exempt kiosk mode is configured.",
      },
    ],
  };
}

function defaultConsentRecord(tenantId: string, employeeId: string): BiometricConsentRecord {
  return {
    employeeId,
    tenantId,
    purpose: BIOMETRIC_CONSENT_PURPOSE,
    status: "not_recorded",
    policyVersion: BIOMETRIC_CONSENT_POLICY_VERSION,
    consentedAt: null,
    declinedAt: null,
    withdrawnAt: null,
    actorUserId: null,
    preferredFallbackMethod: "web_check_in",
    updatedAt: null,
    history: [],
  };
}

function sanitizeStoredConsentRecord(
  tenantId: string,
  employeeId: string,
  raw: unknown
): BiometricConsentRecord {
  const base = defaultConsentRecord(tenantId, employeeId);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const validStatuses: BiometricConsentStatus[] = ["not_recorded", "granted", "declined", "withdrawn"];
  const validFallbacks: NonBiometricFallbackMethod[] = [
    "web_check_in",
    "regularization_approval",
    "kiosk_pin",
  ];
  const status = validStatuses.includes(r.status as BiometricConsentStatus)
    ? (r.status as BiometricConsentStatus)
    : "not_recorded";
  const preferredFallbackMethod = validFallbacks.includes(r.preferredFallbackMethod as NonBiometricFallbackMethod)
    ? (r.preferredFallbackMethod as NonBiometricFallbackMethod)
    : "web_check_in";

  return {
    employeeId,
    tenantId,
    purpose: typeof r.purpose === "string" ? r.purpose : BIOMETRIC_CONSENT_PURPOSE,
    status,
    policyVersion: typeof r.policyVersion === "string" ? r.policyVersion : BIOMETRIC_CONSENT_POLICY_VERSION,
    consentedAt: typeof r.consentedAt === "string" ? r.consentedAt : null,
    declinedAt: typeof r.declinedAt === "string" ? r.declinedAt : null,
    withdrawnAt: typeof r.withdrawnAt === "string" ? r.withdrawnAt : null,
    actorUserId: typeof r.actorUserId === "string" ? r.actorUserId : null,
    preferredFallbackMethod,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : null,
    history: Array.isArray(r.history)
      ? (r.history as BiometricConsentHistoryEntry[]).slice(0, 20)
      : [],
  };
}

async function assertSelfEmployeeOwnership(
  db: any,
  tenantId: string,
  employeeId: string,
  userId: string
) {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { id: true, tenantId: true, userId: true, employeeCode: true },
  });
  if (!employee) {
    const err: any = new Error("Employee record not found in your organization.");
    err.statusCode = 404;
    err.code = "EMPLOYEE_NOT_FOUND";
    throw err;
  }
  if (employee.userId !== userId) {
    const err: any = new Error("Forbidden: You may only manage biometric consent for your own account.");
    err.statusCode = 403;
    err.code = "BIOMETRIC_CONSENT_IDENTITY_MISMATCH";
    throw err;
  }
  return employee;
}

export async function getEmployeeBiometricConsent(
  db: any,
  params: { tenantId: string; employeeId: string; userId?: string; enforceSelf?: boolean }
): Promise<{ consent: BiometricConsentRecord; notice: BiometricConsentNotice }> {
  const { tenantId, employeeId, userId, enforceSelf = true } = params;
  if (enforceSelf) {
    if (!userId) {
      const err: any = new Error("Authenticated user required.");
      err.statusCode = 401;
      throw err;
    }
    await assertSelfEmployeeOwnership(db, tenantId, employeeId, userId);
  }

  const row = await db.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: BIOMETRIC_CONSENT_GROUP,
      key: buildBiometricConsentKey(employeeId),
    },
    select: { valueJson: true },
  });

  return {
    consent: sanitizeStoredConsentRecord(tenantId, employeeId, row?.valueJson),
    notice: buildBiometricConsentNotice(),
  };
}

export async function hasActiveBiometricConsent(
  db: any,
  tenantId: string,
  employeeId: string
): Promise<boolean> {
  const { consent } = await getEmployeeBiometricConsent(db, {
    tenantId,
    employeeId,
    enforceSelf: false,
  });
  return consent.status === "granted";
}

export async function recordEmployeeBiometricConsentDecision(
  db: any,
  params: {
    tenantId: string;
    employeeId: string;
    userId: string;
    actorEmail?: string;
    decision: "granted" | "declined";
    explicitConfirmation?: boolean;
    policyVersion?: string;
    preferredFallbackMethod?: NonBiometricFallbackMethod;
    reason?: string;
  }
): Promise<{ consent: BiometricConsentRecord; notice: BiometricConsentNotice }> {
  const { tenantId, employeeId, userId, actorEmail, decision } = params;
  await assertSelfEmployeeOwnership(db, tenantId, employeeId, userId);

  if (decision !== "granted" && decision !== "declined") {
    const err: any = new Error("Consent decision must be 'granted' or 'declined'.");
    err.statusCode = 400;
    err.code = "INVALID_CONSENT_DECISION";
    throw err;
  }

  if (decision === "granted" && params.explicitConfirmation !== true) {
    const err: any = new Error("Explicit opt-in confirmation is required before granting biometric consent.");
    err.statusCode = 400;
    err.code = "EXPLICIT_CONSENT_REQUIRED";
    throw err;
  }

  const validFallbacks: NonBiometricFallbackMethod[] = [
    "web_check_in",
    "regularization_approval",
    "kiosk_pin",
  ];
  const preferredFallbackMethod: NonBiometricFallbackMethod =
    params.preferredFallbackMethod && validFallbacks.includes(params.preferredFallbackMethod)
      ? params.preferredFallbackMethod
      : "web_check_in";

  const key = buildBiometricConsentKey(employeeId);
  const existingRow = await db.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: BIOMETRIC_CONSENT_GROUP,
      key,
    },
  });

  const previous = sanitizeStoredConsentRecord(tenantId, employeeId, existingRow?.valueJson);
  const nowIso = new Date().toISOString();
  const policyVersion = String(params.policyVersion || BIOMETRIC_CONSENT_POLICY_VERSION).trim().slice(0, 64);

  const historyEntry: BiometricConsentHistoryEntry = {
    action: decision,
    timestamp: nowIso,
    actorUserId: userId,
    policyVersion,
    fallbackMethod: preferredFallbackMethod,
    ...(params.reason ? { reason: String(params.reason).trim().slice(0, 300) } : {}),
  };

  const nextRecord: BiometricConsentRecord = {
    employeeId,
    tenantId,
    purpose: BIOMETRIC_CONSENT_PURPOSE,
    status: decision,
    policyVersion,
    consentedAt: decision === "granted" ? nowIso : previous.consentedAt,
    declinedAt: decision === "declined" ? nowIso : previous.declinedAt,
    withdrawnAt: decision === "granted" ? null : previous.withdrawnAt,
    actorUserId: userId,
    preferredFallbackMethod,
    updatedAt: nowIso,
    history: [historyEntry, ...previous.history].slice(0, 20),
  };

  if (existingRow?.id) {
    await db.setting.update({
      where: { id: existingRow.id },
      data: {
        valueJson: nextRecord,
        valueType: "json",
        updatedBy: userId,
      },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: BIOMETRIC_CONSENT_GROUP,
        key,
        valueJson: nextRecord,
        valueType: "json",
        isSecret: false,
        updatedBy: userId,
      },
    });
  }

  // Audit event NEVER includes any biometric template or photo payload
  await AuditService.logMutation(
    {
      tenantId,
      actorId: userId,
      actorEmail,
      action: decision === "granted" ? "DPDP_BIOMETRIC_CONSENT_GRANTED" : "DPDP_BIOMETRIC_CONSENT_DECLINED",
      entityType: "Employee",
      entityId: employeeId,
      newState: {
        purpose: BIOMETRIC_CONSENT_PURPOSE,
        status: decision,
        policyVersion,
        preferredFallbackMethod,
        timestamp: nowIso,
      },
    },
    db
  );

  return { consent: nextRecord, notice: buildBiometricConsentNotice() };
}

export async function withdrawEmployeeBiometricConsent(
  db: any,
  params: {
    tenantId: string;
    employeeId: string;
    userId: string;
    actorEmail?: string;
    preferredFallbackMethod?: NonBiometricFallbackMethod;
    reason?: string;
  }
): Promise<{ consent: BiometricConsentRecord; faceProfileDeactivated: boolean; notice: BiometricConsentNotice }> {
  const { tenantId, employeeId, userId, actorEmail } = params;
  await assertSelfEmployeeOwnership(db, tenantId, employeeId, userId);

  const validFallbacks: NonBiometricFallbackMethod[] = [
    "web_check_in",
    "regularization_approval",
    "kiosk_pin",
  ];
  const preferredFallbackMethod: NonBiometricFallbackMethod =
    params.preferredFallbackMethod && validFallbacks.includes(params.preferredFallbackMethod)
      ? params.preferredFallbackMethod
      : "web_check_in";

  const key = buildBiometricConsentKey(employeeId);
  const existingRow = await db.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: BIOMETRIC_CONSENT_GROUP,
      key,
    },
  });

  const previous = sanitizeStoredConsentRecord(tenantId, employeeId, existingRow?.valueJson);
  const nowIso = new Date().toISOString();

  const historyEntry: BiometricConsentHistoryEntry = {
    action: "withdrawn",
    timestamp: nowIso,
    actorUserId: userId,
    policyVersion: previous.policyVersion || BIOMETRIC_CONSENT_POLICY_VERSION,
    fallbackMethod: preferredFallbackMethod,
    ...(params.reason ? { reason: String(params.reason).trim().slice(0, 300) } : {}),
  };

  const nextRecord: BiometricConsentRecord = {
    ...previous,
    employeeId,
    tenantId,
    status: "withdrawn",
    withdrawnAt: nowIso,
    actorUserId: userId,
    preferredFallbackMethod,
    updatedAt: nowIso,
    history: [historyEntry, ...previous.history].slice(0, 20),
  };

  if (existingRow?.id) {
    await db.setting.update({
      where: { id: existingRow.id },
      data: {
        valueJson: nextRecord,
        valueType: "json",
        updatedBy: userId,
      },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: BIOMETRIC_CONSENT_GROUP,
        key,
        valueJson: nextRecord,
        valueType: "json",
        isSecret: false,
        updatedBy: userId,
      },
    });
  }

  // Mark any active face profile inactive without destroying statutory attendance muster records
  let faceProfileDeactivated = false;
  if (db.employeeFaceProfile?.updateMany) {
    const res = await db.employeeFaceProfile
      .updateMany({
        where: { tenantId, employeeId, status: "active" },
        data: { status: "revoked" },
      })
      .catch(() => ({ count: 0 }));
    faceProfileDeactivated = Number(res?.count || 0) > 0;
  }

  await AuditService.logMutation(
    {
      tenantId,
      actorId: userId,
      actorEmail,
      action: "DPDP_BIOMETRIC_CONSENT_WITHDRAWN",
      entityType: "Employee",
      entityId: employeeId,
      newState: {
        purpose: BIOMETRIC_CONSENT_PURPOSE,
        status: "withdrawn",
        withdrawnAt: nowIso,
        preferredFallbackMethod,
        faceProfileDeactivated,
      },
    },
    db
  );

  return { consent: nextRecord, faceProfileDeactivated, notice: buildBiometricConsentNotice() };
}

export async function listTenantBiometricConsentStatuses(
  db: any,
  tenantId: string,
  limit = 250
): Promise<Array<Omit<BiometricConsentRecord, "history">>> {
  const safeLimit = Math.min(250, Math.max(1, Number(limit) || 250));
  const rows = await db.setting.findMany({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: BIOMETRIC_CONSENT_GROUP,
      key: { startsWith: "employee:" },
    },
    select: { key: true, valueJson: true },
    orderBy: { updatedAt: "desc" },
    take: safeLimit,
  });

  return rows.map((row: { key: string; valueJson: unknown }) => {
    const empId = String(row.key || "").replace(/^employee:/, "");
    const clean = sanitizeStoredConsentRecord(tenantId, empId, row.valueJson);
    const { history: _omitHistory, ...summary } = clean;
    return summary;
  });
}
