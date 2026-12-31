import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { requireTenantAdmin } from "../lib/super-audit";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isHrAdminActor, resolveActorEmployee } from "../middleware/domain-rbac.middleware";
import { getTenantDb, tenantStorage } from "../context/tenant-context";
import { NotificationService } from "../services/notification.service";
import { WorkflowService, resolveCurrentStepDelegate } from "../services/workflow.service";
import { AuditService } from "../services/audit.service";
import { attachAllowedActions } from "../lib/allowed-actions";
import { resolveUserSecurityContext } from "../lib/data-scope";
import { createMasterDataRouter } from "../blueprints/master-data.blueprint";
import { organizationRouter } from "./organization.routes";
import { hrEmployeesRouter } from "./hr-employees.routes";
import { hrAttendanceRouter } from "./hr-attendance.routes";
import { hrLeaveRouter } from "./hr-leave.routes";
import { meAttendanceRouter } from "./me-attendance.routes";
import { meLeaveRouter } from "./me-leave.routes";
import { hrPayrollRouter } from "./hr-payroll.routes";
import { mePayrollRouter } from "./me-payroll.routes";
import { hrRecruitmentRouter } from "./hr-recruitment.routes";
import { meRecruitmentRouter } from "./me-recruitment.routes";
import { hrLifecycleRouter } from "./hr-lifecycle.routes";
import { hrPerformanceRouter } from "./hr-performance.routes";
import { meLifecycleRouter } from "./me-lifecycle.routes";
import { mePerformanceRouter } from "./me-performance.routes";
import { hrTrainingRouter } from "./hr-training.routes";
import { meTrainingRouter } from "./me-training.routes";
import { hrAssetsRouter } from "./hr-assets.routes";
import { meAssetsRouter } from "./me-assets.routes";
import { hrMeetingsRouter } from "./hr-meetings.routes";
import { meMeetingsRouter } from "./me-meetings.routes";
import { hrZoomMeetingsRouter } from "./hr-zoom-meetings.routes";
import { hrMailTemplatesRouter } from "./hr-mail-templates.routes";
import { hrDocumentsRouter } from "./hr-documents.routes";
import { meDocumentsRouter } from "./me-documents.routes";
import { hrCollaborationRouter } from "./hr-collaboration.routes";
import { meCollaborationRouter } from "./me-collaboration.routes";
import { hrProfileChangesRouter } from "./hr-profile-changes.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const platformFoundationRouter = Router();

platformFoundationRouter.use(requireAuth, resolveTenantContext);

// =========================================================================
// P2. ORGANIZATION & EMPLOYEES BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/organization", organizationRouter);
platformFoundationRouter.use("/hr/employees", hrEmployeesRouter);
platformFoundationRouter.use("/hr/requests/profile-changes", hrProfileChangesRouter);
platformFoundationRouter.use("/hr/profile-changes", hrProfileChangesRouter);

// =========================================================================
// P3. ATTENDANCE & LEAVE BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/attendance", hrAttendanceRouter);
platformFoundationRouter.use("/hr/leave", hrLeaveRouter);
platformFoundationRouter.use("/me/attendance", meAttendanceRouter);
platformFoundationRouter.use("/me/leave", meLeaveRouter);

// =========================================================================
// P4. PAYROLL & FINANCE BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/payroll", hrPayrollRouter);
platformFoundationRouter.use("/me/payroll", mePayrollRouter);

// =========================================================================
// P5. RECRUITMENT & TALENT BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/recruitment", hrRecruitmentRouter);
platformFoundationRouter.use("/me/recruitment", meRecruitmentRouter);

// =========================================================================
// P6. LIFECYCLE & PERFORMANCE BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/lifecycle", hrLifecycleRouter);
platformFoundationRouter.use("/hr/performance", hrPerformanceRouter);
platformFoundationRouter.use("/me/lifecycle", meLifecycleRouter);
platformFoundationRouter.use("/me/performance", mePerformanceRouter);

// =========================================================================
// P7. TRAINING, ASSETS, MEETINGS, DOCUMENTS BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr/training", hrTrainingRouter);
platformFoundationRouter.use("/me/training", meTrainingRouter);
platformFoundationRouter.use("/hr/assets", hrAssetsRouter);
platformFoundationRouter.use("/me/assets", meAssetsRouter);
platformFoundationRouter.use("/hr/meetings", hrMeetingsRouter);
platformFoundationRouter.use("/me/meetings", meMeetingsRouter);
platformFoundationRouter.use("/hr/zoom-meetings", hrZoomMeetingsRouter);
platformFoundationRouter.use("/hr/documents", hrDocumentsRouter);
platformFoundationRouter.use("/me/documents", meDocumentsRouter);
platformFoundationRouter.use("/hr/mail-templates", hrMailTemplatesRouter);

// =========================================================================
// P8. COLLABORATION & FINAL POLISH BUSINESS LAYER
// =========================================================================
platformFoundationRouter.use("/hr", hrCollaborationRouter);
platformFoundationRouter.use("/me", meCollaborationRouter);


// =========================================================================
// 0. MASTER DATA BLUEPRINTS
// =========================================================================
platformFoundationRouter.use(
  "/hr/masters/departments",
  createMasterDataRouter({
    modelName: "department",
    entityName: "Department",
    searchFields: ["name"],
    uniqueFields: ["name"],
  })
);

platformFoundationRouter.use(
  "/hr/masters/branches",
  createMasterDataRouter({
    modelName: "branch",
    entityName: "Branch",
    searchFields: ["name", "code"],
    uniqueFields: ["code"],
  })
);

platformFoundationRouter.use(
  "/hr/masters/designations",
  createMasterDataRouter({
    modelName: "designation",
    entityName: "Designation",
    searchFields: ["name"],
    uniqueFields: ["name"],
  })
);


// =========================================================================
// 1. REALTIME CATCH-UP (GET /api/v1/shared/events)
// =========================================================================
platformFoundationRouter.get(
  "/shared/events",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(403).json({ error: "Tenant context required" });
      }

      const since = req.query.since as string | undefined;
      const limit = Math.min(Number(req.query.limit) || 50, 100);

      const db = getTenantDb();
      const where: any = { tenantId };

      if (since) {
        const sinceDate = new Date(since);
        if (!isNaN(sinceDate.getTime())) {
          where.createdAt = { gt: sinceDate };
        }
      }

      const events = await db.outboxEvent.findMany({
        where,
        orderBy: { createdAt: "asc" },
        take: limit,
      });

      return res.json({
        events: events.map((e) => ({
          eventId: e.id,
          eventType: e.eventType,
          entityType: e.entityType,
          entityId: e.entityId,
          occurredAt: e.createdAt,
          payload: e.payload,
          metadata: (e.payload as any)?._metadata || null,
        })),
        cursor: events.length > 0 ? events[events.length - 1].createdAt : since,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// =========================================================================
// 2. NOTIFICATIONS (GET & POST /api/v1/shared/notifications)
// =========================================================================
platformFoundationRouter.get(
  ["/shared/notifications", "/notifications"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      if (!tenantId || !userId) {
        return res.status(403).json({ error: "Context required" });
      }

      const unreadOnly = req.query.unread === "true";
      const limit = Math.min(Number(req.query.limit) || 20, 50);
      const offset = Number(req.query.offset) || 0;
      const moduleParam = req.query.module ? String(req.query.module) : undefined;

      const result = await NotificationService.getUserNotifications(tenantId, userId, {
        unreadOnly,
        limit,
        offset,
        module: moduleParam,
      });

      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

const handleMarkAllRead = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
    await NotificationService.markAllAsRead(tenantId, userId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

const handleMarkRead = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
    await NotificationService.markAsRead(tenantId, req.params.id, userId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

const handleMarkUnread = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
    await NotificationService.markAsUnread(tenantId, req.params.id, userId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

platformFoundationRouter.post(
  ["/shared/notifications/read-all", "/notifications/read-all"],
  requireAuth,
  handleMarkAllRead
);
platformFoundationRouter.put(
  ["/shared/notifications/read-all", "/notifications/read-all"],
  requireAuth,
  handleMarkAllRead
);

platformFoundationRouter.post(
  ["/shared/notifications/:id/read", "/notifications/:id/read"],
  requireAuth,
  handleMarkRead
);
platformFoundationRouter.put(
  ["/shared/notifications/:id/read", "/notifications/:id/read"],
  requireAuth,
  handleMarkRead
);

platformFoundationRouter.post(
  ["/shared/notifications/:id/unread", "/notifications/:id/unread"],
  requireAuth,
  handleMarkUnread
);
platformFoundationRouter.put(
  ["/shared/notifications/:id/unread", "/notifications/:id/unread"],
  requireAuth,
  handleMarkUnread
);
platformFoundationRouter.patch(
  ["/shared/notifications/:id/unread", "/notifications/:id/unread"],
  requireAuth,
  handleMarkUnread
);

platformFoundationRouter.delete(
  ["/shared/notifications/clear-read", "/notifications/clear-read"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
      await NotificationService.clearRead(tenantId, userId);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

platformFoundationRouter.delete(
  ["/shared/notifications/clear-all", "/notifications/clear-all"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
      await NotificationService.clearAll(tenantId, userId);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

platformFoundationRouter.delete(
  ["/shared/notifications/:id", "/notifications/:id"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      if (!tenantId || !userId) return res.status(403).json({ error: "Context required" });
      await NotificationService.deleteNotification(tenantId, req.params.id, userId);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// =========================================================================
// 3. WORKFLOW DEFINITIONS & APPROVAL INBOX
// =========================================================================

// List workflow definitions (HR / workspace administrators only)
platformFoundationRouter.get(
  "/hr/workflows",
  requireTenantAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const db = getTenantDb();
      const workflows = await db.workflowDefinition.findMany({
        where: { tenantId },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      });
      return res.json({ workflows });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// Create workflow definition (HR / workspace administrators only)
platformFoundationRouter.post(
  "/hr/workflows",
  requireTenantAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const { entityType, name, description, steps } = req.body;
      if (!entityType || !name) {
        return res.status(400).json({ error: "entityType and name are required." });
      }
      const db = getTenantDb();

      // P4-HR07-005: Compute max(version) + 1 per (tenantId, entityType) to avoid P2002 unique collision
      let nextVersion = 1;
      if (typeof db.workflowDefinition?.findFirst === "function") {
        const latest = await db.workflowDefinition.findFirst({
          where: { tenantId, entityType },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        nextVersion = Number(latest?.version || 0) + 1;
      }

      const created = await db.workflowDefinition.create({
        data: {
          tenantId,
          module: req.body.module || "SYSTEM",
          entityType,
          name,
          description: description ?? null,
          version: nextVersion,
          isActive: true,
          steps: {
            create: (Array.isArray(steps) ? steps : []).map((step: any, index: number) => ({
              stepOrder: Number(step.stepOrder) || index + 1,
              name: step.name || `Step ${index + 1}`,
              approverType: String(step.approverType || "ROLE").toUpperCase(),
              // Schema column is approverValue (role key, user id, or MANAGER marker)
              approverValue: step.approverValue ?? step.approverRole ?? step.specificUserId ?? null,
              approvalMode: step.approvalMode || "ANY",
              slaHours: step.slaHours ?? null,
              escalateTo: step.escalateTo ?? null,
              canSkip: Boolean(step.canSkip),
            })),
          },
        },
        include: { steps: true },
      });

      return res.status(201).json(created);
    } catch (err: any) {
      if (err?.code === "P2002") {
        return res.status(409).json({ error: "A workflow definition version conflict occurred. Please retry." });
      }
      return res.status(500).json({ error: err.message });
    }
  }
);

// FIX-030: Update/toggle workflow definition (HR / workspace administrators only)
platformFoundationRouter.patch(
  "/hr/workflows/:id",
  requireTenantAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const db = getTenantDb();
      const existing = await db.workflowDefinition.findFirst({
        where: { id: req.params.id, tenantId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ error: "Workflow definition not found." });
      }
      const data: Record<string, any> = {};
      if (req.body.name !== undefined) data.name = String(req.body.name).trim();
      if (req.body.description !== undefined) data.description = req.body.description ?? null;
      if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);
      const updated = await db.workflowDefinition.update({
        where: { id: existing.id },
        data,
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });
      return res.json(updated);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// FIX-030: Delete workflow definition (HR / workspace administrators only)
platformFoundationRouter.delete(
  "/hr/workflows/:id",
  requireTenantAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const db = getTenantDb();
      const existing = await db.workflowDefinition.findFirst({
        where: { id: req.params.id, tenantId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ error: "Workflow definition not found." });
      }
      await db.workflowDefinition.delete({ where: { id: existing.id } });
      return res.json({ deleted: true, id: existing.id });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// Unified HR Approval Inbox (All pending requests in tenant — HR / workspace administrators only)
platformFoundationRouter.get(
  "/hr/approvals",
  requireTenantAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const db = getTenantDb();
      const userContext = await resolveUserSecurityContext(
        req.user?.userId!,
        tenantId,
        req.user?.roles || [],
        db
      );

      const status = req.query.status as string | undefined;
      const where: any = { tenantId };
      if (status) {
        where.status = status;
      }

      const requests = await db.approvalRequest.findMany({
        where,
        include: {
          workflow: { include: { steps: true } },
          actions: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      const withAllowedActions = attachAllowedActions(
        "ApprovalRequest",
        requests,
        userContext,
        req.user?.permissions || []
      );

      return res.json({ requests: withAllowedActions });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// Employee Self-Service My Approvals / My Requests
platformFoundationRouter.get(
  "/me/approvals",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const userId = req.user?.userId!;
      const db = getTenantDb();
      const userContext = await resolveUserSecurityContext(
        userId,
        tenantId,
        req.user?.roles || [],
        db
      );

      // 1. Requests submitted by me
      const mySubmitted = await db.approvalRequest.findMany({
        where: { tenantId, requesterId: userId },
        include: { workflow: true, actions: { orderBy: { createdAt: "desc" } } },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
      });

      // 2. Requests awaiting MY action: current step must target me (USER), one of my roles (ROLE),
      //    or me as the requester's reporting manager (MANAGER). Own requests are excluded.
      const pendingCandidates = await db.approvalRequest.findMany({
        where: {
          tenantId,
          status: "PENDING",
          requesterId: { not: userId },
        },
        include: {
          workflow: { include: { steps: true } },
          actions: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      const myRoleKeys = new Set(
        (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-\s]/g, "_"))
      );
      const needsManagerCheck = pendingCandidates.some((r: any) => {
        const step = r.workflow?.steps?.find((s: any) => s.stepOrder === r.currentStep);
        return step && /MANAGER/i.test(String(step.approverType));
      });
      const reportUserIds = new Set<string>();
      if (needsManagerCheck) {
        const me = await db.employee.findFirst({ where: { tenantId, userId }, select: { id: true } });
        if (me) {
          const reports = await db.employee.findMany({
            where: { tenantId, managerId: me.id, userId: { not: null } },
            select: { userId: true },
            take: resolveSafeTake(req),
          });
          reports.forEach((e: any) => e.userId && reportUserIds.add(e.userId));
        }
      }

      const toApprove = pendingCandidates.filter((r: any) => {
        const delegatedTo = resolveCurrentStepDelegate(r);
        if (delegatedTo) {
          return delegatedTo === userId;
        }
        const step = r.workflow?.steps?.find((s: any) => s.stepOrder === r.currentStep);
        if (!step) return false;
        const type = String(step.approverType || "").toUpperCase();
        const value = String(step.approverValue || "");
        if (type === "USER" || type === "SPECIFIC_USER") return value === userId;
        if (type === "ROLE") return myRoleKeys.has(value.toLowerCase().replace(/[-\s]/g, "_"));
        if (type.includes("MANAGER")) return reportUserIds.has(r.requesterId);
        return false;
      });

      return res.json({
        submitted: attachAllowedActions("ApprovalRequest", mySubmitted, userContext),
        pendingAction: attachAllowedActions("ApprovalRequest", toApprove, userContext),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

function extractApprovalComment(body: any): string | undefined {
  const raw = body?.comment ?? body?.comments ?? body?.remarks;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function collectActorRoles(req: AuthRequest): string[] {
  const roles = Array.isArray(req.user?.roles) ? [...req.user!.roles] : [];
  const wsRole = (req.user as any)?.workspaceRole;
  if (typeof wsRole === "string" && wsRole.trim()) roles.push(wsRole.trim());
  return roles;
}

function attachRequestActorRolesToContext(req: AuthRequest): void {
  const store = tenantStorage.getStore() as any;
  if (store) {
    store.actorRoles = collectActorRoles(req);
  }
}

// Workflow Action: Approve (supports both /shared/approvals/:id/approve & /me/approvals/:id/approve)
platformFoundationRouter.post(
  ["/shared/approvals/:id/approve", "/me/approvals/:id/approve"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const actorId = req.user?.userId!;
      const comment = extractApprovalComment(req.body);
      attachRequestActorRolesToContext(req);

      const result = await WorkflowService.approveStep({
        tenantId,
        requestId: req.params.id,
        actorId,
        comment,
      });

      return res.json({ success: true, request: result });
    } catch (err: any) {
      const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 400;
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
  }
);

// Workflow Action: Reject (supports both /shared/approvals/:id/reject & /me/approvals/:id/reject)
platformFoundationRouter.post(
  ["/shared/approvals/:id/reject", "/me/approvals/:id/reject"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const actorId = req.user?.userId!;
      const comment = extractApprovalComment(req.body);
      attachRequestActorRolesToContext(req);

      const result = await WorkflowService.rejectStep({
        tenantId,
        requestId: req.params.id,
        actorId,
        comment,
      });

      return res.json({ success: true, request: result });
    } catch (err: any) {
      const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 400;
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
  }
);

// Workflow Action: Withdraw
platformFoundationRouter.post(
  ["/shared/approvals/:id/withdraw", "/me/approvals/:id/withdraw"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const actorId = req.user?.userId!;
      const comment = extractApprovalComment(req.body);
      attachRequestActorRolesToContext(req);

      const result = await WorkflowService.withdrawRequest({
        tenantId,
        requestId: req.params.id,
        actorId,
        comment,
      });

      return res.json({ success: true, request: result });
    } catch (err: any) {
      const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 400;
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
  }
);

// Workflow Action: Delegate
platformFoundationRouter.post(
  ["/shared/approvals/:id/delegate", "/me/approvals/:id/delegate"],
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const actorId = req.user?.userId!;
      const { delegateToUserId } = req.body;
      const comment = extractApprovalComment(req.body);

      if (!delegateToUserId) {
        return res.status(400).json({ error: "delegateToUserId is required" });
      }
      attachRequestActorRolesToContext(req);

      const result = await WorkflowService.delegateStep({
        tenantId,
        requestId: req.params.id,
        actorId,
        delegateToUserId,
        comment,
      });

      return res.json(result);
    } catch (err: any) {
      const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 400;
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
  }
);

// Entity Audit Trail (P3-CA09-001: Restricted to Workspace/HR Admin or tenant.audit-logs.view,
// with strict self-owned Employee record fallback for regular employees)
platformFoundationRouter.get(
  "/shared/audit-trail",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const entityType = String(req.query.entityType || "").trim();
      const entityId = String(req.query.entityId || "").trim();

      if (!entityType || !entityId) {
        return res.status(400).json({ error: "entityType and entityId are required" });
      }

      const isAuditAuthorized = isHrAdminActor(req, [
        "tenant.audit-logs.view",
        "tenant.audit.view",
        "activity_logs.view",
      ]);

      if (!isAuditAuthorized) {
        const normalizedEntity = entityType.toLowerCase();
        const selfEmp = await resolveActorEmployee(tenantId, req.user?.userId);
        const isOwnEmployeeRecord =
          normalizedEntity === "employee" && Boolean(selfEmp?.id && selfEmp.id === entityId);

        if (!isOwnEmployeeRecord) {
          return res.status(403).json({
            error: "Forbidden: Workspace Admin, HR Admin, or audit log viewing privileges are required.",
            code: "AUDIT_TRAIL_FORBIDDEN",
          });
        }
      }

      const trail = await AuditService.getEntityAuditTrail(tenantId, entityType, entityId);
      return res.json({ auditTrail: trail });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);
