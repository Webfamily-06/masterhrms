import { PrismaClient } from "@prisma/client";
import { getTenantDb } from "../context/tenant-context";
import { prisma, rawPrisma } from "../prisma";
import { logger, requestContextStorage } from "../lib/logger";
import { createBoundedSecurityCache } from "../lib/security-cache";
import { redactAuditPayload } from "../lib/audit-redaction";

export { redactAuditPayload, isSensitiveAuditKey, scrubSensitiveAuditString } from "../lib/audit-redaction";

export type SecurityAuditCategory =
  | "auth"
  | "mfa"
  | "session"
  | "rbac"
  | "tenant_config"
  | "security_failure"
  | "admin";

export type SecurityAuditOutcome = "SUCCESS" | "FAILURE" | "DENIED";
export type SecurityAuditSeverity = "info" | "warn" | "high" | "critical";

export interface CreateAuditLogParams {
  tenantId: string;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldState?: any;
  newState?: any;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: any;
  outcome?: SecurityAuditOutcome;
  category?: SecurityAuditCategory;
  severity?: SecurityAuditSeverity;
  requestId?: string | null;
}

export interface SecurityAuditEventParams {
  tenantId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  category: SecurityAuditCategory;
  outcome: SecurityAuditOutcome;
  severity?: SecurityAuditSeverity;
  entityType?: string;
  entityId?: string | null;
  oldState?: any;
  newState?: any;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, any>;
  throttleKey?: string;
}

// Column VarChar ceilings matching server/prisma/schema.prisma (prevents silent P2000 drops)
const MAX_ACTION_LEN = 50;
const MAX_ENTITY_TYPE_LEN = 50;
const MAX_ENTITY_ID_LEN = 64;
const MAX_IP_LEN = 45;
const MAX_UA_LEN = 255;
const MAX_EMAIL_LEN = 255;
const MAX_ACTOR_ID_LEN = 36;
const MAX_SETTING_AUDIT_KEY_LEN = 100;

// Throttling cache exclusively for noisy 429 denial floods (1 row per (ip, action, userId) per 15s)
const RATE_LIMIT_THROTTLE_TTL_MS = 15_000;
const securityAuditThrottleCache = createBoundedSecurityCache<number>({
  namespace: "audit:security_throttle",
  maxKeys: 10_000,
  defaultTtlMs: RATE_LIMIT_THROTTLE_TTL_MS,
  serialize: (v) => String(v),
  deserialize: (raw) => {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  },
});

let auditWriteFailureCount = 0;

export function getAuditWriteFailureCount(): number {
  return auditWriteFailureCount;
}

export function resetAuditServiceTestState(): void {
  auditWriteFailureCount = 0;
  securityAuditThrottleCache.clear();
}

function normalizeIp(ip?: string | null): string | null {
  if (!ip) return null;
  const trimmed = String(ip).split(",")[0].trim().replace(/^::ffff:/, "");
  return trimmed ? trimmed.slice(0, MAX_IP_LEN) : null;
}

function sliceNullable(value: string | null | undefined, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  return str ? str.slice(0, maxLen) : null;
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function buildSanitizedAfterJson(
  newState: unknown,
  metadata: unknown,
  enrichment: Record<string, any>
): any {
  const cleanNew = newState !== undefined ? redactAuditPayload(newState) : undefined;
  const cleanMeta = metadata !== undefined ? redactAuditPayload(metadata) : undefined;
  const cleanEnrichment = redactAuditPayload(enrichment);
  const hasEnrichment = isPlainObject(cleanEnrichment) && Object.keys(cleanEnrichment).length > 0;

  if (isPlainObject(cleanNew) && isPlainObject(cleanMeta)) {
    return { ...cleanNew, ...cleanMeta, ...(hasEnrichment ? cleanEnrichment : {}) };
  }
  if (isPlainObject(cleanNew)) {
    return hasEnrichment ? { ...cleanNew, ...cleanEnrichment } : cleanNew;
  }
  if (isPlainObject(cleanMeta)) {
    return hasEnrichment ? { ...cleanMeta, ...cleanEnrichment } : cleanMeta;
  }
  if (cleanNew !== undefined && cleanNew !== null) {
    return hasEnrichment ? { value: cleanNew, ...cleanEnrichment } : cleanNew;
  }
  if (cleanMeta !== undefined && cleanMeta !== null) {
    return hasEnrichment ? { value: cleanMeta, ...cleanEnrichment } : cleanMeta;
  }
  return hasEnrichment ? cleanEnrichment : null;
}

function resolveRequestEnrichment(params: {
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}) {
  const reqCtx = requestContextStorage.getStore();
  const ipAddress = normalizeIp(params.ipAddress ?? reqCtx?.ipAddress ?? null);
  const userAgent = sliceNullable(params.userAgent ?? reqCtx?.userAgent ?? null, MAX_UA_LEN);
  const requestId = params.requestId ?? reqCtx?.requestId ?? null;
  return { ipAddress, userAgent, requestId };
}

function recordAuditWriteFailure(err: unknown, context: { action: string; entityType: string; target: string }) {
  auditWriteFailureCount += 1;
  logger.error(
    {
      err,
      action: context.action,
      entityType: context.entityType,
      auditTarget: context.target,
      auditWriteFailureCount,
    },
    "audit_write_failure"
  );
}

export class AuditService {
  /**
   * Records an immutable, append-only tenant audit log entry with:
   * - Write-time recursive sensitive-data scrubbing (P1-AUDIT-002)
   * - Safe VarChar column slicing preventing silent P2000 drops (P1-AUDIT-004)
   * - Automatic requestId / ipAddress / userAgent enrichment from AsyncLocalStorage (P1-AUDIT-004)
   * - Structured failure telemetry without crashing business transactions
   */
  public static async logMutation(
    params: CreateAuditLogParams,
    tx?: PrismaClient | any
  ): Promise<any> {
    let db: any = tx;
    if (!db) {
      try {
        db = getTenantDb();
      } catch {
        db = rawPrisma || prisma;
      }
    }

    const rawAction = String(params.action || "UNKNOWN_ACTION").trim() || "UNKNOWN_ACTION";
    const safeAction = rawAction.slice(0, MAX_ACTION_LEN);
    const rawEntityType = String(params.entityType || "SYSTEM").trim() || "SYSTEM";
    const safeEntityType = rawEntityType.slice(0, MAX_ENTITY_TYPE_LEN);
    const safeEntityId = sliceNullable(params.entityId, MAX_ENTITY_ID_LEN);
    const safeActorId = sliceNullable(params.actorId, MAX_ACTOR_ID_LEN);
    const safeActorEmail = sliceNullable(params.actorEmail, MAX_EMAIL_LEN);
    const { ipAddress, userAgent, requestId } = resolveRequestEnrichment(params);

    const enrichment: Record<string, any> = {};
    if (requestId) enrichment.requestId = requestId;
    if (params.outcome) enrichment.outcome = params.outcome;
    if (params.category) enrichment.category = params.category;
    if (params.severity) enrichment.severity = params.severity;
    if (rawAction.length > MAX_ACTION_LEN) enrichment.fullAction = rawAction;

    const beforeJson =
      params.oldState !== undefined && params.oldState !== null
        ? redactAuditPayload(params.oldState)
        : null;
    const afterJson = buildSanitizedAfterJson(params.newState, params.metadata, enrichment);

    const data = {
      tenantId: params.tenantId,
      actorId: safeActorId,
      actorEmail: safeActorEmail,
      action: safeAction,
      entityType: safeEntityType,
      entityId: safeEntityId,
      beforeJson,
      afterJson,
      ipAddress,
      userAgent,
    };

    try {
      return await db.auditLog.create({ data });
    } catch (err: any) {
      if (err?.message?.includes("TENANT_CONTEXT_REQUIRED")) {
        try {
          const fallbackDb = rawPrisma || prisma;
          return await fallbackDb.auditLog.create({ data });
        } catch (innerErr: any) {
          recordAuditWriteFailure(innerErr, {
            action: safeAction,
            entityType: safeEntityType,
            target: "audit_logs_fallback",
          });
          return null;
        }
      }
      recordAuditWriteFailure(err, {
        action: safeAction,
        entityType: safeEntityType,
        target: "audit_logs",
      });
      // Audit failure must never crash business transactions unless strict mode is enforced
      return null;
    }
  }

  /**
   * Unified security audit trail writer (P1-AUDIT-001 & P1-AUDIT-003).
   * - Tenant-scoped events (`tenantId` present) -> `audit_logs` via `AuditService.logMutation`
   * - Platform / Super Admin / pre-tenant events (`!tenantId`) -> `setting_audits`
   *   (`scope: "PLATFORM"`, `key: "super_audit.security.<action>"`) so 100% of security
   *   events persist cleanly without violating `AuditLog.tenantId` NOT NULL FK!
   * - Automatically throttles noisy `RATE_LIMIT_EXCEEDED` floods to max 1 row per
   *   `(ip, action, userId)` per 15s while never dropping auth/MFA/RBAC/session events.
   */
  public static async logSecurityEvent(params: SecurityAuditEventParams): Promise<any> {
    const rawAction = String(params.action || "SECURITY_EVENT").trim() || "SECURITY_EVENT";
    const { ipAddress, userAgent, requestId } = resolveRequestEnrichment(params);

    if (rawAction === "RATE_LIMIT_EXCEEDED") {
      const throttleKey =
        params.throttleKey ||
        `${ipAddress || "anon"}:${rawAction}:${params.actorId || "anon"}`;
      if (securityAuditThrottleCache.get(throttleKey)) {
        return null;
      }
      securityAuditThrottleCache.set(throttleKey, Date.now(), RATE_LIMIT_THROTTLE_TTL_MS);
    }

    const severity: SecurityAuditSeverity =
      params.severity ||
      (params.outcome === "DENIED" ? "warn" : params.outcome === "FAILURE" ? "warn" : "info");
    const entityType = String(params.entityType || "SecurityEvent").trim() || "SecurityEvent";
    const entityId = params.entityId ? String(params.entityId) : params.actorId || rawAction;

    if (params.tenantId) {
      return this.logMutation({
        tenantId: params.tenantId,
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        action: rawAction,
        entityType,
        entityId,
        oldState: params.oldState,
        newState: params.newState,
        metadata: params.metadata,
        ipAddress,
        userAgent,
        requestId,
        outcome: params.outcome,
        category: params.category,
        severity,
      });
    }

    // Platform / Super Admin / pre-tenant security event -> SettingAudit (`scope: "PLATFORM"`)
    const db: any = rawPrisma || prisma;
    if (!db?.settingAudit?.create) {
      return null;
    }

    const key = `super_audit.security.${rawAction}`.slice(0, MAX_SETTING_AUDIT_KEY_LEN);
    const oldValueMasked =
      params.oldState !== undefined && params.oldState !== null
        ? redactAuditPayload(params.oldState)
        : null;
    const newValueMasked = redactAuditPayload({
      action: rawAction,
      category: params.category,
      outcome: params.outcome,
      severity,
      entityType: entityType.slice(0, MAX_ENTITY_TYPE_LEN),
      entityId: sliceNullable(entityId, MAX_ENTITY_ID_LEN),
      actorEmail: sliceNullable(params.actorEmail, MAX_EMAIL_LEN),
      ...(requestId ? { requestId } : {}),
      after: params.newState ?? params.metadata ?? null,
      ...(params.newState !== undefined && params.metadata !== undefined
        ? { metadata: params.metadata }
        : {}),
    });

    try {
      return await db.settingAudit.create({
        data: {
          scope: "PLATFORM",
          scopeId: null,
          key,
          oldValueMasked,
          newValueMasked,
          changedBy: (sliceNullable(params.actorId, MAX_ACTOR_ID_LEN) || "SYSTEM"),
          ipAddress,
          userAgent,
        },
      });
    } catch (err: any) {
      recordAuditWriteFailure(err, {
        action: rawAction,
        entityType,
        target: "setting_audits",
      });
      return null;
    }
  }

  public static async record(params: {
    tenantId: string;
    actorId?: string | null;
    actorEmail?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    oldState?: any;
    oldValues?: any;
    newState?: any;
    newValues?: any;
    details?: any;
    metadata?: any;
    ipAddress?: string | null;
    userAgent?: string | null;
    outcome?: SecurityAuditOutcome;
    category?: SecurityAuditCategory;
    severity?: SecurityAuditSeverity;
    requestId?: string | null;
  }) {
    return this.logMutation({
      tenantId: params.tenantId,
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      oldState: params.oldState ?? params.oldValues,
      newState: params.newState ?? params.newValues,
      metadata: params.metadata ?? params.details,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      outcome: params.outcome,
      category: params.category,
      severity: params.severity,
      requestId: params.requestId,
    });
  }

  public static async log(
    params: {
      tenantId: string;
      actorId?: string | null;
      userId?: string | null;
      actorEmail?: string | null;
      action: string;
      entity?: string;
      entityType?: string;
      resourceType?: string;
      changes?: any;
      entityId?: string;
      resourceId?: string;
      oldState?: any;
      newState?: any;
      details?: any;
      metadata?: any;
      ipAddress?: string | null;
      userAgent?: string | null;
      outcome?: SecurityAuditOutcome;
      category?: SecurityAuditCategory;
      severity?: SecurityAuditSeverity;
      requestId?: string | null;
    },
    tx?: PrismaClient | any
  ) {
    return this.logMutation(
      {
        tenantId: params.tenantId,
        actorId: params.actorId || params.userId,
        actorEmail: params.actorEmail,
        action: params.action,
        entityType: params.entityType || params.resourceType || params.entity || "SYSTEM",
        entityId: params.entityId || params.resourceId || "unknown",
        oldState: params.oldState,
        newState: params.newState,
        metadata: params.metadata || params.details || params.changes,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        outcome: params.outcome,
        category: params.category,
        severity: params.severity,
        requestId: params.requestId,
      },
      tx
    );
  }

  public static async logAudit(
    paramsOrTenantId: any,
    actorIdOrTx?: any,
    action?: string,
    entityType?: string,
    entityId?: string,
    details?: any
  ) {
    if (typeof paramsOrTenantId === "object") {
      const p = paramsOrTenantId;
      return this.log(
        {
          tenantId: p.tenantId,
          actorId: p.actorId || p.userId,
          actorEmail: p.actorEmail,
          action: p.action,
          entityType: p.entityType || p.entity,
          entityId: p.entityId,
          oldState: p.oldState,
          newState: p.newState,
          details: p.details || p.afterState || p.metadata,
          ipAddress: p.ipAddress,
          userAgent: p.userAgent,
          outcome: p.outcome,
          category: p.category,
          severity: p.severity,
        },
        actorIdOrTx
      );
    }
    return this.log({
      tenantId: paramsOrTenantId,
      actorId: actorIdOrTx,
      action: action!,
      entityType: entityType!,
      entityId: entityId!,
      details,
    });
  }

  /**
   * Retrieves audit log trail for a specific entity (redacted).
   */
  public static async getEntityAuditTrail(
    tenantId: string,
    entityType: string,
    entityId: string,
    limit = 50
  ): Promise<any[]> {
    const db = getTenantDb();
    const rows = await db.auditLog.findMany({
      where: {
        tenantId,
        entityType,
        entityId,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map((row: any) => ({
      ...row,
      beforeJson: redactAuditPayload(row.beforeJson),
      afterJson: redactAuditPayload(row.afterJson),
    }));
  }
}

export const SecurityAuditService = {
  logSecurityEvent: AuditService.logSecurityEvent.bind(AuditService),
};
