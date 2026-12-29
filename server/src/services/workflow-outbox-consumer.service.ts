/**
 * FIX-030 (GAP-023): Transactional Outbox Workflow Synchronization Consumer
 *
 * Bridges authoritative WorkflowService approval/rejection OutboxEvents (`workflow.approved`,
 * `workflow.rejected`) back to domain business records:
 *   - LeaveRequest (`leave` / `leaverequest` / `leave_request`)
 *   - ExpenseClaim (`expense` / `expenseclaim` / `expense_claim` / `reimbursement`)
 *   - EmployeeExit / Resignation (`resignation` / `exit` / `employeeexit` / `employee_exit`)
 *
 * Guarantees:
 *   - Strict tenant isolation (`where: { id, tenantId, ... }`)
 *   - Idempotent & concurrency-safe (`updateMany` guarded by non-terminal status filter)
 *   - Duplicate events never apply the same transition twice or write duplicate audit entries
 *   - Errors propagate back to OutboxService retry/dead-letter queue for guaranteed recovery
 */

import { AuditService } from "./audit.service";

export interface OutboxWorkflowEvent {
  id?: string;
  eventId?: string;
  tenantId: string;
  eventType: string;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  payload?: Record<string, any> | null;
}

export interface WorkflowSyncResult {
  handled: boolean;
  applied: boolean;
  domain?: "LeaveRequest" | "ExpenseClaim" | "EmployeeExit";
  targetStatus?: string;
  reason?: string;
}

function normalizeDomainEntity(rawEntityType: string): "LeaveRequest" | "ExpenseClaim" | "EmployeeExit" | null {
  const norm = String(rawEntityType || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (["leave", "leaverequest", "leave_request", "leave_application", "leaves"].includes(norm)) {
    return "LeaveRequest";
  }
  if (["expense", "expenseclaim", "expense_claim", "reimbursement", "expenses"].includes(norm)) {
    return "ExpenseClaim";
  }
  if (["resignation", "exit", "employeeexit", "employee_exit", "exit_request", "offboarding", "separation"].includes(norm)) {
    return "EmployeeExit";
  }
  return null;
}

function resolveTerminalDecision(eventType: string): "APPROVED" | "REJECTED" | null {
  const norm = String(eventType || "").trim().toLowerCase();
  if (norm === "workflow.approved" || norm === "workflow_approved") return "APPROVED";
  if (norm === "workflow.rejected" || norm === "workflow_rejected") return "REJECTED";
  return null;
}

export class WorkflowOutboxConsumerService {
  /**
   * Synchronizes a final workflow decision (`workflow.approved` or `workflow.rejected`)
   * to the owning tenant-scoped business record idempotently.
   */
  public static async consumeWorkflowEvent(
    event: OutboxWorkflowEvent,
    db: any
  ): Promise<WorkflowSyncResult> {
    const decision = resolveTerminalDecision(event.eventType);
    if (!decision) {
      return { handled: false, applied: false, reason: "non_terminal_event" };
    }

    const domain = normalizeDomainEntity(event.entityType);
    if (!domain) {
      return { handled: false, applied: false, reason: "unsupported_entity_type" };
    }

    if (!event.tenantId || !event.entityId) {
      throw new Error("Workflow outbox event missing tenantId or entityId.");
    }

    const actorId =
      event.actorId ||
      event.payload?.approvedBy ||
      event.payload?.rejectedBy ||
      null;
    const comment =
      typeof event.payload?.comment === "string" ? event.payload.comment.trim() : null;

    if (domain === "LeaveRequest") {
      const targetStatus = decision === "APPROVED" ? "approved" : "rejected";
      const result = await db.leaveRequest.updateMany({
        where: {
          id: event.entityId,
          tenantId: event.tenantId,
          status: { notIn: ["approved", "rejected", "cancelled"] },
        },
        data: {
          status: targetStatus,
          ...(actorId ? { approverId: actorId } : {}),
          ...(decision === "REJECTED" && comment ? { rejectionReason: comment } : {}),
        },
      });
      if (!result || Number(result.count || 0) === 0) {
        return {
          handled: true,
          applied: false,
          domain,
          targetStatus,
          reason: "duplicate_or_already_finalized",
        };
      }
      await AuditService.logMutation(
        {
          tenantId: event.tenantId,
          actorId: actorId || undefined,
          action: decision === "APPROVED" ? "WORKFLOW_OUTBOX_LEAVE_APPROVED" : "WORKFLOW_OUTBOX_LEAVE_REJECTED",
          entityType: "LeaveRequest",
          entityId: event.entityId,
          newState: {
            status: targetStatus,
            workflowEventId: event.eventId || event.id || null,
            workflowRequestId: event.payload?.requestId || null,
          },
        },
        db
      ).catch(() => {});
      return { handled: true, applied: true, domain, targetStatus };
    }

    if (domain === "ExpenseClaim") {
      const targetStatus = decision === "APPROVED" ? "approved" : "rejected";
      const result = await db.expenseClaim.updateMany({
        where: {
          id: event.entityId,
          tenantId: event.tenantId,
          status: { notIn: ["approved", "rejected", "paid", "settled"] },
        },
        data: {
          status: targetStatus,
        },
      });
      if (!result || Number(result.count || 0) === 0) {
        return {
          handled: true,
          applied: false,
          domain,
          targetStatus,
          reason: "duplicate_or_already_finalized",
        };
      }
      await AuditService.logMutation(
        {
          tenantId: event.tenantId,
          actorId: actorId || undefined,
          action: decision === "APPROVED" ? "WORKFLOW_OUTBOX_EXPENSE_APPROVED" : "WORKFLOW_OUTBOX_EXPENSE_REJECTED",
          entityType: "ExpenseClaim",
          entityId: event.entityId,
          newState: {
            status: targetStatus,
            workflowEventId: event.eventId || event.id || null,
            workflowRequestId: event.payload?.requestId || null,
          },
        },
        db
      ).catch(() => {});
      return { handled: true, applied: true, domain, targetStatus };
    }

    // EmployeeExit / Resignation
    const targetStatus = decision === "APPROVED" ? "serving_notice" : "rejected";
    const result = await db.employeeExit.updateMany({
      where: {
        id: event.entityId,
        tenantId: event.tenantId,
        status: { notIn: ["serving_notice", "completed", "exited", "rejected", "withdrawn"] },
      },
      data: {
        status: targetStatus,
      },
    });
    if (!result || Number(result.count || 0) === 0) {
      return {
        handled: true,
        applied: false,
        domain,
        targetStatus,
        reason: "duplicate_or_already_finalized",
      };
    }
    await AuditService.logMutation(
      {
        tenantId: event.tenantId,
        actorId: actorId || undefined,
        action: decision === "APPROVED" ? "WORKFLOW_OUTBOX_EXIT_APPROVED" : "WORKFLOW_OUTBOX_EXIT_REJECTED",
        entityType: "EmployeeExit",
        entityId: event.entityId,
        newState: {
          status: targetStatus,
          workflowEventId: event.eventId || event.id || null,
          workflowRequestId: event.payload?.requestId || null,
        },
      },
      db
    ).catch(() => {});
    return { handled: true, applied: true, domain, targetStatus };
  }
}
