/**
 * MasterHRMS — DEP-002 / P1-AUDIT-005 Application-Layer AuditLog Immutability Guard
 *
 * Enforces append-only semantics for `AuditLog` across the Dynamic Prisma Proxy Facade.
 * Allows read operations and `create` / `createMany`; rejects `update`, `updateMany`,
 * `delete`, `deleteMany`, and `upsert` with HTTP 403 `AUDIT_LOG_IMMUTABLE`.
 *
 * NOTE: Database-level BEFORE UPDATE OR DELETE trigger reinforcement is staged in
 * `server/prisma/migrations/staged_p1_audit005_immutability_trigger.sql` and awaits
 * explicit DBA approval before production execution.
 */

export const AUDIT_IMMUTABLE_MODEL = "AuditLog";

export const AUDIT_MUTATION_BLOCKED_OPS = new Set([
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
]);

export class AuditLogImmutableError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly operation: string;

  constructor(operation: string, message?: string) {
    super(
      message ||
        `AUDIT_LOG_IMMUTABLE: Operation '${operation}' is forbidden on '${AUDIT_IMMUTABLE_MODEL}'. Audit logs are strictly append-only.`
    );
    this.name = "AuditLogImmutableError";
    this.status = 403;
    this.code = "AUDIT_LOG_IMMUTABLE";
    this.operation = operation;
  }
}

export function assertAuditLogAppendOnly(modelName: string, operation: string): void {
  if (modelName !== AUDIT_IMMUTABLE_MODEL) return;
  if (AUDIT_MUTATION_BLOCKED_OPS.has(operation)) {
    throw new AuditLogImmutableError(operation);
  }
}

export function wrapAuditLogDelegate<T extends object>(delegate: T): T {
  return new Proxy(delegate, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && AUDIT_MUTATION_BLOCKED_OPS.has(prop)) {
        return () => {
          assertAuditLogAppendOnly(AUDIT_IMMUTABLE_MODEL, prop);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
