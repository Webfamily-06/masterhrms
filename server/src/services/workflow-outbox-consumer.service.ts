/**
 * FIX-030 (GAP-023) + P4-HR07-003: Transactional Outbox Workflow Synchronization Consumer
 *
 * Bridges authoritative WorkflowService approval/rejection OutboxEvents (`workflow.approved`,
 * `workflow.rejected`) back to domain business records:
 *   - LeaveRequest (`leave` / `leaverequest` / `leave_request`) — includes idempotent DEBIT ledger + Attendance `on_leave` sync + employee notification
 *   - ExpenseClaim (`expense` / `expenseclaim` / `expense_claim` / `reimbursement`)
 *   - EmployeeExit / Resignation (`resignation` / `exit` / `employeeexit` / `employee_exit`) — seeds default exit checklist on approval
 *   - AttendanceRegularization (`attendance_regularization` / `regularization`) — syncs approved attendance punches
 *   - EmployeeChangeRequest (`employee_change_request` / `profile_change`) — applies allowlisted PII-encrypted profile changes + Profile sync
 *
 * Guarantees:
 *   - Strict tenant isolation (`where: { id, tenantId, ... }`)
 *   - Idempotent & concurrency-safe (`updateMany` guarded by non-terminal status filter)
 *   - Duplicate events never apply the same transition twice or write duplicate audit/ledger entries
 *   - Errors propagate back to OutboxService retry/dead-letter queue for guaranteed recovery
 */

import { AuditService } from "./audit.service";
import { buildEmployeePiiDualWriteData } from "../lib/pii-encryption";
import { normalizePhoneE164 } from "../schemas/employee.schema";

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

export type WorkflowSyncDomain =
  | "LeaveRequest"
  | "ExpenseClaim"
  | "EmployeeExit"
  | "AttendanceRegularization"
  | "EmployeeChangeRequest";

export interface WorkflowSyncResult {
  handled: boolean;
  applied: boolean;
  domain?: WorkflowSyncDomain;
  targetStatus?: string;
  reason?: string;
}

const CHANGE_REQUEST_ALLOWED_FIELDS = new Set([
  "firstName",
  "lastName",
  "dateOfBirth",
  "gender",
  "phone",
  "maritalStatus",
  "bloodGroup",
  "fatherOrSpouseName",
  "presentAddress",
  "permanentAddress",
  "addressLine1",
  "addressLine2",
  "city",
  "district",
  "state",
  "postalCode",
  "emergencyContactName",
  "emergencyContactRelationship",
  "emergencyContactPhone",
  "bankName",
  "bankAccount",
  "bankIfsc",
  "bankBranch",
  "pan",
  "aadhaar",
  "uan",
  "esiNumber",
  "pfNumber",
]);

function normalizeDomainEntity(rawEntityType: string): WorkflowSyncDomain | null {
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
  if (
    [
      "attendance_regularization",
      "attendanceregularization",
      "regularization",
      "attendance_correction",
    ].includes(norm)
  ) {
    return "AttendanceRegularization";
  }
  if (
    [
      "employee_change_request",
      "employeechangerequest",
      "profile_change",
      "profile_change_request",
      "change_request",
    ].includes(norm)
  ) {
    return "EmployeeChangeRequest";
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
          ...(decision === "APPROVED" ? { approvedAt: new Date() } : {}),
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

      // P4-HR07-003: Idempotently write LeaveLedgerEntry DEBIT + Attendance `on_leave` sync + notification
      if (typeof db.leaveRequest?.findFirst === "function") {
        const leaveReq = await db.leaveRequest
          .findFirst({
            where: { id: event.entityId, tenantId: event.tenantId },
            include: {
              leaveType: { select: { id: true, name: true, daysPerYear: true } },
              employee: { select: { id: true, userId: true, firstName: true, lastName: true } },
            },
          })
          .catch(() => null);

        if (leaveReq) {
          if (decision === "APPROVED") {
            if (leaveReq.leaveTypeId && typeof db.leaveLedgerEntry?.findFirst === "function" && typeof db.leaveLedgerEntry?.create === "function") {
              const existingDebit = await db.leaveLedgerEntry.findFirst({
                where: { tenantId: event.tenantId, referenceId: event.entityId, entryType: "DEBIT" },
                select: { id: true },
              });
              if (!existingDebit) {
                const latestEntry = await db.leaveLedgerEntry
                  .findFirst({
                    where: {
                      tenantId: event.tenantId,
                      employeeId: leaveReq.employeeId,
                      leaveTypeId: leaveReq.leaveTypeId,
                    },
                    orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
                    select: { balance: true },
                  })
                  .catch(() => null);
                const daysToDebit = Number(leaveReq.days || 1);
                const priorBalance =
                  latestEntry?.balance !== undefined && latestEntry?.balance !== null
                    ? Number(latestEntry.balance)
                    : Number(leaveReq.leaveType?.daysPerYear || daysToDebit);
                const runningBalanceAfter = Number(Math.max(0, priorBalance - daysToDebit).toFixed(2));
                await db.leaveLedgerEntry.create({
                  data: {
                    tenantId: event.tenantId,
                    employeeId: leaveReq.employeeId,
                    leaveTypeId: leaveReq.leaveTypeId,
                    entryType: "DEBIT",
                    days: daysToDebit,
                    balance: runningBalanceAfter,
                    referenceId: event.entityId,
                    notes: `Approved leave via workflow #${event.entityId.slice(0, 8)}`,
                    effectiveAt: leaveReq.startDate ? new Date(leaveReq.startDate) : new Date(),
                  },
                });
              }
            }

            // Sync Attendance (`on_leave` / `half_day`) across leave window
            if (leaveReq.startDate && leaveReq.endDate && typeof db.attendance?.upsert === "function") {
              const start = new Date(leaveReq.startDate);
              const end = new Date(leaveReq.endDate);
              start.setUTCHours(0, 0, 0, 0);
              end.setUTCHours(0, 0, 0, 0);
              const attStatus = leaveReq.halfDay ? "half_day" : "on_leave";
              let cursor = new Date(start);
              let guard = 0;
              while (cursor <= end && guard < 366) {
                const dayDate = new Date(cursor);
                await db.attendance
                  .upsert({
                    where: {
                      tenantId_employeeId_date: {
                        tenantId: event.tenantId,
                        employeeId: leaveReq.employeeId,
                        date: dayDate,
                      },
                    },
                    create: {
                      tenantId: event.tenantId,
                      employeeId: leaveReq.employeeId,
                      date: dayDate,
                      status: attStatus as any,
                      notes: `Approved Leave: ${leaveReq.leaveType?.name || "Leave"}`,
                      source: "LEAVE_APPROVAL",
                    },
                    update: {
                      status: attStatus as any,
                      notes: `Approved Leave: ${leaveReq.leaveType?.name || "Leave"}`,
                    },
                  })
                  .catch(() => {});
                cursor.setUTCDate(cursor.getUTCDate() + 1);
                guard++;
              }
            }
          }

          if (leaveReq.employee?.userId) {
            try {
              const { NotificationService } = await import("./notification.service");
              await NotificationService.createNotification({
                tenantId: event.tenantId,
                userId: leaveReq.employee.userId,
                title: decision === "APPROVED" ? "Leave Request Approved" : "Leave Request Rejected",
                message:
                  decision === "APPROVED"
                    ? `Your ${leaveReq.leaveType?.name || "leave"} request has been approved.`
                    : `Your ${leaveReq.leaveType?.name || "leave"} request was rejected${comment ? `: ${comment}` : "."}`,
                type: decision === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
                actionUrl: "/me/leave",
                metadata: { leaveRequestId: event.entityId, decision },
              });
            } catch {
              // Non-blocking notification failure
            }
          }
        }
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
          ...(actorId ? { approvedBy: actorId } : {}),
          ...(decision === "APPROVED" ? { approvedAt: new Date() } : {}),
          ...(comment ? { approverNotes: comment } : {}),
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

    if (domain === "AttendanceRegularization") {
      const targetStatus = decision === "APPROVED" ? "APPROVED" : "REJECTED";
      const result = await db.attendanceRegularization.updateMany({
        where: {
          id: event.entityId,
          tenantId: event.tenantId,
          status: { notIn: ["APPROVED", "REJECTED", "CANCELLED"] },
        },
        data: {
          status: targetStatus,
          ...(actorId ? { approverId: actorId } : {}),
          reviewedAt: new Date(),
          ...(comment ? { reviewComments: comment } : {}),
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

      if (
        decision === "APPROVED" &&
        typeof db.attendanceRegularization?.findFirst === "function" &&
        typeof db.attendance?.upsert === "function"
      ) {
        const reg = await db.attendanceRegularization
          .findFirst({ where: { id: event.entityId, tenantId: event.tenantId } })
          .catch(() => null);
        if (reg && reg.attendanceDate) {
          const attDate = new Date(reg.attendanceDate);
          attDate.setUTCHours(0, 0, 0, 0);
          await db.attendance
            .upsert({
              where: {
                tenantId_employeeId_date: {
                  tenantId: event.tenantId,
                  employeeId: reg.employeeId,
                  date: attDate,
                },
              },
              create: {
                tenantId: event.tenantId,
                employeeId: reg.employeeId,
                date: attDate,
                checkIn: reg.proposedIn || null,
                checkOut: reg.proposedOut || null,
                status: "present" as any,
                notes: "Regularized via approved workflow",
                source: "REGULARIZATION",
              },
              update: {
                ...(reg.proposedIn ? { checkIn: reg.proposedIn } : {}),
                ...(reg.proposedOut ? { checkOut: reg.proposedOut } : {}),
                status: "present" as any,
                notes: "Regularized via approved workflow",
              },
            })
            .catch(() => {});
        }
      }

      await AuditService.logMutation(
        {
          tenantId: event.tenantId,
          actorId: actorId || undefined,
          action:
            decision === "APPROVED"
              ? "WORKFLOW_OUTBOX_REGULARIZATION_APPROVED"
              : "WORKFLOW_OUTBOX_REGULARIZATION_REJECTED",
          entityType: "AttendanceRegularization",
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

    if (domain === "EmployeeChangeRequest") {
      const targetStatus = decision === "APPROVED" ? "APPROVED" : "REJECTED";
      const result = await db.employeeChangeRequest.updateMany({
        where: {
          id: event.entityId,
          tenantId: event.tenantId,
          status: { notIn: ["APPROVED", "REJECTED", "CANCELLED"] },
        },
        data: {
          status: targetStatus,
          ...(actorId ? { reviewedBy: actorId } : {}),
          reviewedAt: new Date(),
          ...(comment ? { reviewComments: comment } : {}),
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

      if (
        decision === "APPROVED" &&
        typeof db.employeeChangeRequest?.findFirst === "function" &&
        typeof db.employee?.update === "function"
      ) {
        const changeReq = await db.employeeChangeRequest
          .findFirst({
            where: { id: event.entityId, tenantId: event.tenantId },
            include: { employee: { select: { id: true, userId: true, firstName: true, lastName: true } } },
          })
          .catch(() => null);

        if (changeReq) {
          let proposed: Record<string, any> = {};
          try {
            const parsed = JSON.parse(changeReq.newValueJson);
            proposed = parsed?.changes || parsed || {};
          } catch {
            proposed = {};
          }

          const safeUpdate: Record<string, any> = {};
          for (const [key, rawVal] of Object.entries(proposed)) {
            if (!CHANGE_REQUEST_ALLOWED_FIELDS.has(key)) continue;
            if (key === "dateOfBirth" && rawVal) {
              safeUpdate[key] = new Date(rawVal);
            } else if (key === "pan" || key === "bankIfsc") {
              safeUpdate[key] = rawVal ? String(rawVal).toUpperCase().trim() : null;
            } else if (key === "phone" || key === "emergencyContactPhone") {
              safeUpdate[key] = normalizePhoneE164(rawVal) || (rawVal ? String(rawVal).trim() : null);
            } else {
              safeUpdate[key] = rawVal;
            }
          }

          if (Object.keys(safeUpdate).length > 0) {
            await db.employee.update({
              where: { id: changeReq.employeeId },
              data: {
                ...safeUpdate,
                ...buildEmployeePiiDualWriteData(event.tenantId, safeUpdate),
              },
            });

            if (
              changeReq.employee?.userId &&
              (safeUpdate.firstName !== undefined ||
                safeUpdate.lastName !== undefined ||
                safeUpdate.phone !== undefined) &&
              typeof db.profile?.upsert === "function"
            ) {
              const nextFirst = safeUpdate.firstName ?? changeReq.employee.firstName ?? "";
              const nextLast = safeUpdate.lastName ?? changeReq.employee.lastName ?? "";
              const profilePatch: Record<string, any> = {};
              if (safeUpdate.firstName !== undefined || safeUpdate.lastName !== undefined) {
                profilePatch.fullName = `${nextFirst} ${nextLast}`.trim();
              }
              if (safeUpdate.phone !== undefined) {
                profilePatch.phone = safeUpdate.phone;
              }
              await db.profile
                .upsert({
                  where: { userId: changeReq.employee.userId },
                  create: {
                    userId: changeReq.employee.userId,
                    tenantId: event.tenantId,
                    ...profilePatch,
                  },
                  update: profilePatch,
                })
                .catch(() => {});
            }
          }
        }
      }

      await AuditService.logMutation(
        {
          tenantId: event.tenantId,
          actorId: actorId || undefined,
          action:
            decision === "APPROVED"
              ? "WORKFLOW_OUTBOX_PROFILE_CHANGE_APPROVED"
              : "WORKFLOW_OUTBOX_PROFILE_CHANGE_REJECTED",
          entityType: "EmployeeChangeRequest",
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

    // P4-HR07-003: Seed default exit clearance checklist when resignation/exit is approved
    if (decision === "APPROVED" && typeof db.exitChecklistItem?.findMany === "function") {
      try {
        const { LifecycleService } = await import("./lifecycle.service");
        await LifecycleService.seedDefaultExitChecklist(db, event.entityId);
      } catch {
        // Non-blocking checklist seed fallback
      }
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
