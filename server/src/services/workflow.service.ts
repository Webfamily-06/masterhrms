import { getTenantDb, tenantStorage } from "../context/tenant-context";
import { rawPrisma } from "../prisma";
import { AuditService } from "./audit.service";
import { OutboxService } from "./outbox.service";

export type WorkflowState =
  | "DRAFT"
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN"
  | "CANCELLED"
  | "EXPIRED"
  | "COMPLETED";

export interface SubmitWorkflowParams {
  tenantId: string;
  module?: string;
  entityType: string;
  entityId: string;
  requesterId: string;
  workflowId?: string;
  payloadSnapshot?: any;
}

export interface ApprovalActionParams {
  tenantId: string;
  requestId: string;
  actorId: string;
  actorRoles?: string[];
  comment?: string;
}

export interface DelegateActionParams extends ApprovalActionParams {
  delegateToUserId: string;
}

const ELEVATED_APPROVAL_ROLES = new Set([
  "super_admin",
  "admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "hr_administrator",
]);

function normalizeRoleToken(role: unknown): string {
  return String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, "_");
}

function createWorkflowError(message: string, statusCode: number, code: string): Error & { statusCode: number; code: string } {
  const err: any = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export function resolveCurrentStepDelegate(request: any): string | null {
  const stepKey = String(request?.currentStep ?? 1);
  const payload = request?.payloadJson && typeof request.payloadJson === "object" ? request.payloadJson : null;
  const fromPayload = payload?._delegations?.[stepKey]?.delegatedTo;
  if (typeof fromPayload === "string" && fromPayload.trim()) {
    return fromPayload.trim();
  }
  const actions = Array.isArray(request?.actions) ? request.actions : [];
  const latestDelegate = actions.find(
    (a: any) =>
      String(a?.action || "").toUpperCase() === "DELEGATE" &&
      Number(a?.stepNumber) === Number(request?.currentStep) &&
      typeof a?.metadataJson?.delegatedTo === "string" &&
      a.metadataJson.delegatedTo.trim().length > 0
  );
  return latestDelegate ? String(latestDelegate.metadataJson.delegatedTo).trim() : null;
}

export class WorkflowService {
  private static async resolveActorRoleTokens(
    db: any,
    tenantId: string,
    actorId: string,
    explicitRoles?: string[]
  ): Promise<Set<string>> {
    const tokens = new Set<string>();
    const contextRoles = Array.isArray((tenantStorage.getStore() as any)?.actorRoles)
      ? ((tenantStorage.getStore() as any).actorRoles as string[])
      : [];
    for (const r of [...(explicitRoles || []), ...contextRoles]) {
      const norm = normalizeRoleToken(r);
      if (norm) tokens.add(norm);
    }
    try {
      if (typeof db?.userRole?.findMany === "function") {
        const rows = await db.userRole.findMany({
          where: { tenantId, userId: actorId },
          select: { role: true },
        });
        for (const row of rows || []) {
          const norm = normalizeRoleToken(row?.role);
          if (norm) tokens.add(norm);
        }
      }
    } catch {
      // Ignore optional lookup errors in mocked environments
    }
    try {
      const assignmentClient = db?.userRoleAssignment || rawPrisma?.userRoleAssignment;
      if (typeof assignmentClient?.findUnique === "function") {
        const assignment = await assignmentClient.findUnique({
          where: { userId_tenantId: { userId: actorId, tenantId } },
          include: { role: { select: { name: true, templateKey: true, isActive: true } } },
        });
        if (assignment?.role?.isActive !== false) {
          const nameTok = normalizeRoleToken(assignment?.role?.name);
          const tplTok = normalizeRoleToken(assignment?.role?.templateKey);
          if (nameTok) tokens.add(nameTok);
          if (tplTok) tokens.add(tplTok);
        }
      }
    } catch {
      // Ignore optional lookup errors in mocked environments
    }
    return tokens;
  }

  private static isElevatedAdmin(roleTokens: Set<string>): boolean {
    for (const token of roleTokens) {
      if (ELEVATED_APPROVAL_ROLES.has(token)) return true;
    }
    return false;
  }

  private static async assertCanActOnStep(
    db: any,
    request: any,
    tenantId: string,
    actorId: string,
    explicitRoles?: string[]
  ): Promise<void> {
    if (actorId === request.requesterId) {
      throw createWorkflowError(
        "Forbidden: Segregation of duties violation — you cannot act on your own approval request.",
        403,
        "SELF_APPROVAL_FORBIDDEN"
      );
    }

    // Check active delegation for current step first
    const delegatedTo = resolveCurrentStepDelegate(request);
    if (delegatedTo && delegatedTo === actorId) {
      return;
    }

    const actorRoles = await this.resolveActorRoleTokens(db, tenantId, actorId, explicitRoles);
    if (this.isElevatedAdmin(actorRoles)) {
      return;
    }

    const steps = Array.isArray(request?.workflow?.steps) ? request.workflow.steps : [];
    const step = steps.find((s: any) => Number(s.stepOrder) === Number(request.currentStep));
    if (!step) {
      throw createWorkflowError(
        "Forbidden: You are not authorized to act on this workflow step.",
        403,
        "APPROVER_UNAUTHORIZED"
      );
    }

    const approverType = String(step.approverType || "").toUpperCase().trim();
    const approverValue = String(step.approverValue || "").trim();

    if (approverType === "USER" || approverType === "SPECIFIC_USER") {
      if (approverValue && approverValue === actorId) return;
    } else if (approverType === "ROLE") {
      const targetRole = normalizeRoleToken(approverValue);
      if (targetRole && actorRoles.has(targetRole)) return;
    } else if (approverType.includes("MANAGER")) {
      if (typeof db?.employee?.findFirst === "function") {
        const [actorEmp, requesterEmp] = await Promise.all([
          db.employee.findFirst({ where: { tenantId, userId: actorId }, select: { id: true } }),
          db.employee.findFirst({
            where: { tenantId, userId: request.requesterId },
            select: { id: true, managerId: true, manager: { select: { userId: true } } },
          }),
        ]);
        if (
          (actorEmp?.id && requesterEmp?.managerId && requesterEmp.managerId === actorEmp.id) ||
          (requesterEmp?.manager?.userId && requesterEmp.manager.userId === actorId)
        ) {
          return;
        }
      }
    }

    throw createWorkflowError(
      "Forbidden: You are not an assigned approver or delegate for the current workflow step.",
      403,
      "APPROVER_UNAUTHORIZED"
    );
  }
  /**
   * Submits an entity for workflow approval.
   */
  public static async submit(params: SubmitWorkflowParams): Promise<any> {
    const db = getTenantDb();

    // 1. Locate Workflow Definition
    let workflow: any = null;
    if (params.workflowId) {
      workflow = await db.workflowDefinition.findFirst({
        where: { id: params.workflowId, tenantId: params.tenantId, isActive: true },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });
    }

    if (!workflow) {
      workflow = await db.workflowDefinition.findFirst({
        where: {
          tenantId: params.tenantId,
          entityType: params.entityType,
          isActive: true,
        },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });
    }

    // If no workflow definition configured, auto-create a single-step default workflow
    // REM-002 (DEFECT-011): Create parent & WorkflowStep separately so tenant-extension never injects tenantId into WorkflowStep
    if (!workflow) {
      const createdDef = await rawPrisma.workflowDefinition.create({
        data: {
          tenantId: params.tenantId,
          module: params.module || "SYSTEM",
          entityType: params.entityType,
          name: `Default ${params.entityType} Workflow`,
          isActive: true,
        },
      });
      await rawPrisma.workflowStep.create({
        data: {
          workflowId: createdDef.id,
          stepOrder: 1,
          name: "Manager Approval",
          approverType: "MANAGER",
        },
      });
      workflow = await rawPrisma.workflowDefinition.findUnique({
        where: { id: createdDef.id },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });
    }

    // 2. Create approval request and audit inside interactive transaction
    return await db.$transaction(async (tx: any) => {
      const request = await tx.approvalRequest.create({
        data: {
          tenantId: params.tenantId,
          workflowId: workflow.id,
          entityType: params.entityType,
          entityId: params.entityId,
          requesterId: params.requesterId,
          status: "PENDING",
          currentStep: 1,
          payloadJson: params.payloadSnapshot ?? {},
          actions: {
            create: {
              tenantId: params.tenantId,
              stepNumber: 1,
              actorId: params.requesterId,
              action: "SUBMIT",
              comment: "Request submitted for approval",
            },
          },
        },
        include: {
          workflow: { include: { steps: true } },
          actions: true,
        },
      });

      // 3. Write Audit Log
      await AuditService.logMutation(
        {
          tenantId: params.tenantId,
          actorId: params.requesterId,
          action: "WORKFLOW_SUBMIT",
          entityType: params.entityType,
          entityId: params.entityId,
          newState: { requestId: request.id, status: "PENDING", step: 1 },
        },
        tx
      );

      // 4. Persist Outbox Event
      await OutboxService.createOutboxEvent(
        {
          tenantId: params.tenantId,
          eventType: "workflow.submitted",
          entityType: params.entityType,
          entityId: params.entityId,
          actorId: params.requesterId,
          payload: {
            requestId: request.id,
            status: "PENDING",
            currentStep: 1,
            requesterId: params.requesterId,
          },
          metadata: {
            targetUserId: params.requesterId,
          },
        },
        tx
      );

      return request;
    });
  }

  /**
   * Approves the current step in a workflow request.
   */
  public static async approveStep(params: ApprovalActionParams): Promise<any> {
    const db = getTenantDb();

    const request = await db.approvalRequest.findFirst({
      where: { id: params.requestId, tenantId: params.tenantId },
      include: {
        workflow: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
        actions: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!request) {
      throw createWorkflowError("Approval request not found", 404, "APPROVAL_NOT_FOUND");
    }

    if (request.status !== "PENDING") {
      throw createWorkflowError(
        `Cannot approve request in ${request.status} status`,
        409,
        "APPROVAL_NOT_PENDING"
      );
    }

    await this.assertCanActOnStep(db, request, params.tenantId, params.actorId, params.actorRoles);

    const currentStep = request.currentStep;
    const allSteps = request.workflow?.steps || [];
    const isLastStep = allSteps.length === 0 || currentStep >= allSteps.length;
    const nextStatus: WorkflowState = isLastStep ? "APPROVED" : "PENDING";
    const nextStep = isLastStep ? currentStep : currentStep + 1;

    return await db.$transaction(async (tx: any) => {
      // Atomic concurrency guard: ensure status & step have not changed since read
      if (typeof tx.approvalRequest?.updateMany === "function") {
        const claimed = await tx.approvalRequest.updateMany({
          where: {
            id: request.id,
            tenantId: params.tenantId,
            status: "PENDING",
            currentStep,
          },
          data: {
            status: nextStatus,
            currentStep: nextStep,
            ...(isLastStep ? { completedAt: new Date() } : {}),
          },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          throw createWorkflowError(
            "Approval request step was already processed by another reviewer.",
            409,
            "APPROVAL_CONFLICT"
          );
        }
      } else {
        await tx.approvalRequest.update({
          where: { id: request.id },
          data: {
            status: nextStatus,
            currentStep: nextStep,
            ...(isLastStep ? { completedAt: new Date() } : {}),
          },
        });
      }

      // 1. Record Action
      await tx.approvalAction.create({
        data: {
          tenantId: params.tenantId,
          requestId: request.id,
          stepNumber: currentStep,
          actorId: params.actorId,
          action: "APPROVE",
          comment: params.comment ?? null,
        },
      });

      const updated =
        (typeof tx.approvalRequest?.findFirst === "function"
          ? await tx.approvalRequest.findFirst({
              where: { id: request.id, tenantId: params.tenantId },
              include: { actions: true },
            })
          : null) || {
          ...request,
          status: nextStatus,
          currentStep: nextStep,
          completedAt: isLastStep ? new Date() : null,
        };

      // 3. Write Audit Log
      await AuditService.logMutation(
        {
          tenantId: params.tenantId,
          actorId: params.actorId,
          action: isLastStep ? "WORKFLOW_APPROVED" : "WORKFLOW_STEP_APPROVED",
          entityType: request.entityType,
          entityId: request.entityId,
          oldState: { status: request.status, step: currentStep },
          newState: { status: nextStatus, step: nextStep },
        },
        tx
      );

      // 4. Persist Outbox Event
      await OutboxService.createOutboxEvent(
        {
          tenantId: params.tenantId,
          eventType: isLastStep ? "workflow.approved" : "workflow.step_approved",
          entityType: request.entityType,
          entityId: request.entityId,
          actorId: params.actorId,
          payload: {
            requestId: request.id,
            status: nextStatus,
            currentStep: nextStep,
            approvedBy: params.actorId,
            comment: params.comment ?? null,
            requesterId: request.requesterId,
          },
          metadata: {
            targetUserId: request.requesterId,
          },
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Rejects a workflow request.
   */
  public static async rejectStep(params: ApprovalActionParams): Promise<any> {
    const db = getTenantDb();

    const request = await db.approvalRequest.findFirst({
      where: { id: params.requestId, tenantId: params.tenantId },
      include: {
        workflow: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
        actions: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!request) {
      throw createWorkflowError("Approval request not found", 404, "APPROVAL_NOT_FOUND");
    }

    if (request.status !== "PENDING") {
      throw createWorkflowError(
        `Cannot reject request in ${request.status} status`,
        409,
        "APPROVAL_NOT_PENDING"
      );
    }

    await this.assertCanActOnStep(db, request, params.tenantId, params.actorId, params.actorRoles);

    return await db.$transaction(async (tx: any) => {
      if (typeof tx.approvalRequest?.updateMany === "function") {
        const claimed = await tx.approvalRequest.updateMany({
          where: {
            id: request.id,
            tenantId: params.tenantId,
            status: "PENDING",
          },
          data: {
            status: "REJECTED",
            completedAt: new Date(),
          },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          throw createWorkflowError(
            "Approval request was already finalized by another reviewer.",
            409,
            "APPROVAL_CONFLICT"
          );
        }
      } else {
        await tx.approvalRequest.update({
          where: { id: request.id },
          data: {
            status: "REJECTED",
            completedAt: new Date(),
          },
        });
      }

      // 1. Record Action
      await tx.approvalAction.create({
        data: {
          tenantId: params.tenantId,
          requestId: request.id,
          stepNumber: request.currentStep,
          actorId: params.actorId,
          action: "REJECT",
          comment: params.comment ?? null,
        },
      });

      const updated =
        (typeof tx.approvalRequest?.findFirst === "function"
          ? await tx.approvalRequest.findFirst({
              where: { id: request.id, tenantId: params.tenantId },
              include: { actions: true },
            })
          : null) || {
          ...request,
          status: "REJECTED",
          completedAt: new Date(),
        };

      // 3. Audit Log
      await AuditService.logMutation(
        {
          tenantId: params.tenantId,
          actorId: params.actorId,
          action: "WORKFLOW_REJECTED",
          entityType: request.entityType,
          entityId: request.entityId,
          oldState: { status: request.status },
          newState: { status: "REJECTED" },
        },
        tx
      );

      // 4. Outbox Event
      await OutboxService.createOutboxEvent(
        {
          tenantId: params.tenantId,
          eventType: "workflow.rejected",
          entityType: request.entityType,
          entityId: request.entityId,
          actorId: params.actorId,
          payload: {
            requestId: request.id,
            status: "REJECTED",
            rejectedBy: params.actorId,
            comment: params.comment,
            requesterId: request.requesterId,
          },
          metadata: {
            targetUserId: request.requesterId,
          },
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Withdraws a pending request by the requester (or an elevated workspace administrator).
   */
  public static async withdrawRequest(params: ApprovalActionParams): Promise<any> {
    const db = getTenantDb();

    const request = await db.approvalRequest.findFirst({
      where: { id: params.requestId, tenantId: params.tenantId },
    });

    if (!request) {
      throw createWorkflowError("Approval request not found", 404, "APPROVAL_NOT_FOUND");
    }

    if (request.status !== "PENDING") {
      throw createWorkflowError(
        `Cannot withdraw request in ${request.status} status`,
        409,
        "APPROVAL_NOT_PENDING"
      );
    }

    if (params.actorId !== request.requesterId) {
      const actorRoles = await this.resolveActorRoleTokens(db, params.tenantId, params.actorId, params.actorRoles);
      if (!this.isElevatedAdmin(actorRoles)) {
        throw createWorkflowError(
          "Forbidden: Only the original requester or a workspace administrator can withdraw this request.",
          403,
          "WITHDRAW_FORBIDDEN"
        );
      }
    }

    return await db.$transaction(async (tx: any) => {
      if (typeof tx.approvalRequest?.updateMany === "function") {
        const claimed = await tx.approvalRequest.updateMany({
          where: { id: request.id, tenantId: params.tenantId, status: "PENDING" },
          data: { status: "WITHDRAWN", completedAt: new Date() },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          throw createWorkflowError("Approval request is no longer pending.", 409, "APPROVAL_CONFLICT");
        }
      } else {
        await tx.approvalRequest.update({
          where: { id: request.id },
          data: { status: "WITHDRAWN", completedAt: new Date() },
        });
      }

      await tx.approvalAction.create({
        data: {
          tenantId: params.tenantId,
          requestId: request.id,
          stepNumber: request.currentStep,
          actorId: params.actorId,
          action: "WITHDRAW",
          comment: params.comment ?? "Withdrawn by requester",
        },
      });

      const updated =
        (typeof tx.approvalRequest?.findFirst === "function"
          ? await tx.approvalRequest.findFirst({ where: { id: request.id, tenantId: params.tenantId } })
          : null) || { ...request, status: "WITHDRAWN", completedAt: new Date() };

      await AuditService.logMutation(
        {
          tenantId: params.tenantId,
          actorId: params.actorId,
          action: "WORKFLOW_WITHDRAWN",
          entityType: request.entityType,
          entityId: request.entityId,
          oldState: { status: "PENDING" },
          newState: { status: "WITHDRAWN" },
        },
        tx
      );

      await OutboxService.createOutboxEvent(
        {
          tenantId: params.tenantId,
          eventType: "workflow.withdrawn",
          entityType: request.entityType,
          entityId: request.entityId,
          actorId: params.actorId,
          payload: { requestId: request.id, status: "WITHDRAWN" },
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Delegates approval step to another user within the same tenant and persists routing state.
   */
  public static async delegateStep(params: DelegateActionParams): Promise<any> {
    const db = getTenantDb();

    const request = await db.approvalRequest.findFirst({
      where: { id: params.requestId, tenantId: params.tenantId },
      include: {
        workflow: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
        actions: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!request) {
      throw createWorkflowError("Approval request not found", 404, "APPROVAL_NOT_FOUND");
    }
    if (request.status !== "PENDING") {
      throw createWorkflowError("Request is not pending approval", 409, "APPROVAL_NOT_PENDING");
    }

    await this.assertCanActOnStep(db, request, params.tenantId, params.actorId, params.actorRoles);

    const delegateId = String(params.delegateToUserId || "").trim();
    if (!delegateId) {
      throw createWorkflowError("delegateToUserId is required", 400, "INVALID_DELEGATE");
    }
    if (delegateId === params.actorId) {
      throw createWorkflowError("Cannot delegate an approval step to yourself.", 400, "INVALID_DELEGATE");
    }
    if (delegateId === request.requesterId) {
      throw createWorkflowError(
        "Forbidden: Cannot delegate an approval step back to the requester.",
        403,
        "SELF_APPROVAL_FORBIDDEN"
      );
    }

    // Verify delegate belongs to the same tenant and is active
    const [delegateEmp, delegateRole, delegateProfile] = await Promise.all([
      typeof db?.employee?.findFirst === "function"
        ? db.employee.findFirst({
            where: { tenantId: params.tenantId, userId: delegateId },
            select: { id: true, status: true },
          })
        : Promise.resolve(null),
      typeof db?.userRole?.findFirst === "function"
        ? db.userRole.findFirst({
            where: { tenantId: params.tenantId, userId: delegateId },
            select: { id: true },
          })
        : Promise.resolve(null),
      typeof db?.profile?.findFirst === "function"
        ? db.profile.findFirst({
            where: { tenantId: params.tenantId, userId: delegateId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (delegateEmp && ["terminated", "inactive"].includes(String(delegateEmp.status || "").toLowerCase())) {
      throw createWorkflowError(
        "Cannot delegate approval to an inactive or terminated employee.",
        400,
        "INVALID_DELEGATE"
      );
    }

    if (!delegateEmp && !delegateRole && !delegateProfile) {
      throw createWorkflowError(
        "Delegate user does not belong to this workspace.",
        400,
        "DELEGATE_NOT_IN_TENANT"
      );
    }

    const existingPayload =
      request.payloadJson && typeof request.payloadJson === "object" && !Array.isArray(request.payloadJson)
        ? { ...(request.payloadJson as Record<string, any>) }
        : {};
    const existingDelegations =
      existingPayload._delegations && typeof existingPayload._delegations === "object"
        ? { ...existingPayload._delegations }
        : {};
    existingDelegations[String(request.currentStep)] = {
      delegatedTo: delegateId,
      delegatedBy: params.actorId,
      delegatedAt: new Date().toISOString(),
    };
    const nextPayload = {
      ...existingPayload,
      _delegations: existingDelegations,
    };

    return await db.$transaction(async (tx: any) => {
      await tx.approvalRequest.update({
        where: { id: request.id },
        data: { payloadJson: nextPayload },
      });

      await tx.approvalAction.create({
        data: {
          tenantId: params.tenantId,
          requestId: request.id,
          stepNumber: request.currentStep,
          actorId: params.actorId,
          action: "DELEGATE",
          comment: params.comment ?? null,
          metadataJson: { delegatedTo: delegateId },
        },
      });

      await AuditService.logMutation(
        {
          tenantId: params.tenantId,
          actorId: params.actorId,
          action: "WORKFLOW_DELEGATED",
          entityType: request.entityType,
          entityId: request.entityId,
          metadata: { delegatedTo: delegateId, stepNumber: request.currentStep },
        },
        tx
      );

      await OutboxService.createOutboxEvent(
        {
          tenantId: params.tenantId,
          eventType: "workflow.delegated",
          entityType: request.entityType,
          entityId: request.entityId,
          actorId: params.actorId,
          payload: {
            requestId: request.id,
            delegatedTo: delegateId,
            delegatedBy: params.actorId,
            stepNumber: request.currentStep,
          },
          metadata: {
            targetUserId: delegateId,
          },
        },
        tx
      );

      return { success: true, requestId: request.id, delegatedTo: delegateId, stepNumber: request.currentStep };
    });
  }
}
