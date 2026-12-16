"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TodoService = exports.TodoAuthorizationError = void 0;
const tenant_context_1 = require("../context/tenant-context");
const todos_routes_1 = require("../routes/todos.routes");
class TodoAuthorizationError extends Error {
    statusCode;
    code;
    constructor(message, statusCode, code) {
        super(message);
        this.name = "TodoAuthorizationError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.TodoAuthorizationError = TodoAuthorizationError;
function isActorExplicitlyDeniedTodo(actor, codes) {
    if (!actor)
        return false;
    return codes.some((c) => actor.isExplicitlyDenied(c));
}
function isCallerAssignedToWorkspaceTodo(description, userId, employeeId) {
    if (!description || (!userId && !employeeId))
        return false;
    const meta = (0, todos_routes_1.parseTodoMeta)(description);
    const candidates = [
        ...(Array.isArray(meta.assignees) ? meta.assignees : []),
        ...(meta.assignee ? [meta.assignee] : []),
    ];
    return candidates.some((a) => {
        const aId = String(a?.id || "").trim();
        const aUserId = String(a?.userId || "").trim();
        const aEmpId = String(a?.employeeId || "").trim();
        if (userId && (aId === userId || aUserId === userId))
            return true;
        if (employeeId && (aId === employeeId || aEmpId === employeeId))
            return true;
        return false;
    });
}
class TodoService {
    /**
     * Projects a unified index of actionable enterprise work:
     * 1. Meeting Action Items (Phase P7)
     * 2. Pending Approval Requests (Phase P1 Workflow)
     * 3. Asset Handover Acknowledgements (Phase P7 Assets)
     * 4. Policy Document Sign-Off Campaigns (Phase P7 Documents)
     * 5. Personal Workspace Todos
     */
    static async getTodoItems(tenantId, options = {}) {
        const db = (0, tenant_context_1.getTenantDb)();
        const { userId, employeeId, isHR = false, statusFilter = "all" } = options;
        const items = [];
        // 1. MEETING ACTION ITEMS
        try {
            const actionWhere = { tenantId };
            if (!isHR) {
                if (employeeId) {
                    actionWhere.OR = [
                        { assigneeId: employeeId },
                        { creatorId: employeeId },
                    ];
                }
                else {
                    actionWhere.id = "__none__";
                }
            }
            if (statusFilter === "pending") {
                actionWhere.status = { in: ["open", "in_progress"] };
            }
            else if (statusFilter === "completed") {
                actionWhere.status = { in: ["completed", "cancelled"] };
            }
            const actions = await db.meetingActionItem.findMany({
                where: actionWhere,
                include: {
                    meeting: true,
                    assignee: true,
                },
                orderBy: { dueDate: "asc" },
                take: 100,
            });
            for (const a of actions) {
                const isDone = a.status === "completed" || a.status === "cancelled";
                items.push({
                    id: `meeting-action-${a.id}`,
                    title: a.title,
                    description: a.description || (a.meeting ? `Meeting: ${a.meeting.title}` : undefined),
                    priority: a.priority || "medium",
                    dueDate: a.dueDate ? a.dueDate.toISOString() : undefined,
                    status: a.status,
                    completed: isDone,
                    sourceDomain: "meeting_action",
                    sourceId: a.id,
                    linkTo: isHR ? `/hr/meetings/action-items` : `/me/meetings/action-items`,
                    canComplete: true,
                    badgeLabel: "Meeting Action",
                    badgeColor: "bg-blue-500/15 text-blue-700 border-blue-500/30",
                    assigneeName: a.assignee ? `${a.assignee.firstName} ${a.assignee.lastName}` : undefined,
                });
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project meeting action items:", err);
        }
        // 2. PENDING WORKFLOW APPROVALS
        try {
            if (statusFilter !== "completed") {
                const approvalWhere = {
                    tenantId,
                    status: "PENDING",
                };
                if (!isHR && userId) {
                    // Find if user is requester or can approve
                    approvalWhere.requesterId = userId;
                }
                const approvals = await db.approvalRequest.findMany({
                    where: approvalWhere,
                    orderBy: { createdAt: "desc" },
                    take: 50,
                });
                for (const req of approvals) {
                    items.push({
                        id: `approval-${req.id}`,
                        title: `Approval Required: ${req.entityType} #${req.entityId.slice(0, 8)}`,
                        description: `Workflow Step ${req.currentStep}`,
                        priority: "high",
                        dueDate: undefined,
                        status: "pending_approval",
                        completed: false,
                        sourceDomain: "approval",
                        sourceId: req.id,
                        linkTo: isHR ? `/hr/approvals` : `/me/approvals`,
                        canComplete: false, // Must be executed via approval action dialog
                        badgeLabel: "Approval Task",
                        badgeColor: "bg-amber-500/15 text-amber-700 border-amber-500/30",
                    });
                }
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project approvals:", err);
        }
        // 3. ASSET HANDOVER ACKNOWLEDGEMENTS
        try {
            if (statusFilter !== "completed") {
                const assetWhere = {
                    asset: { tenantId },
                    status: "active",
                    acknowledgedAt: null,
                };
                if (!isHR && employeeId) {
                    assetWhere.employeeId = employeeId;
                }
                else if (!isHR && !employeeId) {
                    assetWhere.id = "__none__";
                }
                const pendingAssets = await db.assetAssignment.findMany({
                    where: assetWhere,
                    include: {
                        asset: true,
                        employee: true,
                    },
                    take: 50,
                });
                for (const assign of pendingAssets) {
                    items.push({
                        id: `asset-handover-${assign.id}`,
                        title: `Digital Custody Handover: ${assign.asset?.name || "Equipment"} (${assign.asset?.brand || "Asset"})`,
                        description: "Signature and condition acknowledgement required",
                        priority: "urgent",
                        dueDate: assign.assignedAt ? assign.assignedAt.toISOString() : undefined,
                        status: "pending_ack",
                        completed: false,
                        sourceDomain: "asset_handover",
                        sourceId: assign.id,
                        linkTo: isHR ? `/hr/assets` : `/me/assets`,
                        canComplete: true,
                        badgeLabel: "Asset Sign-off",
                        badgeColor: "bg-purple-500/15 text-purple-700 border-purple-500/30",
                        assigneeName: assign.employee ? `${assign.employee.firstName} ${assign.employee.lastName}` : undefined,
                    });
                }
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project asset handovers:", err);
        }
        // 4. DOCUMENT ACKNOWLEDGEMENT CAMPAIGNS
        try {
            if (statusFilter !== "completed") {
                const ackWhere = {
                    tenantId,
                    acknowledgedAt: null,
                };
                if (!isHR && employeeId) {
                    ackWhere.employeeId = employeeId;
                }
                else if (!isHR && !employeeId) {
                    ackWhere.id = "__none__";
                }
                const pendingAcks = await db.documentAcknowledgement.findMany({
                    where: ackWhere,
                    include: {
                        document: true,
                        employee: true,
                    },
                    take: 50,
                });
                for (const ack of pendingAcks) {
                    items.push({
                        id: `doc-ack-${ack.id}`,
                        title: `Policy Sign-Off: ${ack.document?.title || "Company Policy"}`,
                        description: "Mandatory compliance acknowledgement campaign",
                        priority: "high",
                        status: "pending_ack",
                        completed: false,
                        sourceDomain: "document_ack",
                        sourceId: ack.id,
                        linkTo: isHR ? `/hr/documents/acknowledgements` : `/me/documents/acknowledgements`,
                        canComplete: true,
                        badgeLabel: "Policy Sign-off",
                        badgeColor: "bg-rose-500/15 text-rose-700 border-rose-500/30",
                        assigneeName: ack.employee ? `${ack.employee.firstName} ${ack.employee.lastName}` : undefined,
                    });
                }
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project document acks:", err);
        }
        // 5. WORKSPACE PERSONAL TODOS (Strict personal ownership — never expose colleagues' private todos)
        try {
            const todoWhere = { tenantId };
            if (userId) {
                todoWhere.userId = userId;
            }
            else {
                todoWhere.id = "__none__";
            }
            if (statusFilter === "pending") {
                todoWhere.completed = false;
            }
            else if (statusFilter === "completed") {
                todoWhere.completed = true;
            }
            const personalTodos = await db.workspaceTodo.findMany({
                where: todoWhere,
                orderBy: { dueDate: "asc" },
                take: 50,
            });
            for (const t of personalTodos) {
                items.push({
                    id: `todo-${t.id}`,
                    title: t.title,
                    description: t.description || undefined,
                    priority: t.priority || "medium",
                    dueDate: t.dueDate ? t.dueDate.toISOString() : undefined,
                    status: t.completed ? "completed" : "open",
                    completed: t.completed,
                    sourceDomain: "workspace_todo",
                    sourceId: t.id,
                    linkTo: isHR ? `/hr/todo` : `/me/todo`,
                    canComplete: true,
                    badgeLabel: "Personal Todo",
                    badgeColor: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
                });
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project personal todos:", err);
        }
        // 6. ASSIGNED PROJECT TASKS
        try {
            const taskWhere = {
                tenantId,
                project: { isDeleted: false, isArchived: false, isTemplate: false },
            };
            if (statusFilter === "pending") {
                taskWhere.status = { notIn: ["done", "completed", "cancelled"] };
            }
            else if (statusFilter === "completed") {
                taskWhere.status = { in: ["done", "completed"] };
            }
            const pTasks = await db.projectTask.findMany({
                where: taskWhere,
                include: { project: { select: { id: true, name: true } } },
                orderBy: { dueDate: "asc" },
                take: 100,
            });
            for (const pt of pTasks) {
                if (!isHR && userId) {
                    const assignees = Array.isArray(pt.assignees) ? pt.assignees : [];
                    const matchesMe = assignees.some((a) => String(a?.userId || "") === String(userId) || (employeeId && String(a?.employeeId || "") === String(employeeId))) ||
                        String(pt.assignedTo || "") === String(userId) ||
                        (employeeId && String(pt.assignedTo || "") === String(employeeId));
                    if (!matchesMe)
                        continue;
                }
                const stLower = String(pt.status || "todo").toLowerCase();
                const isDone = stLower === "done" || stLower === "completed";
                items.push({
                    id: `project-task-${pt.id}`,
                    title: pt.title,
                    description: pt.project?.name ? `Project: ${pt.project.name}` : pt.description || undefined,
                    priority: (pt.priority === "critical" ? "urgent" : pt.priority) || "medium",
                    dueDate: pt.dueDate ? pt.dueDate.toISOString() : undefined,
                    status: isDone ? "completed" : stLower === "in_progress" ? "in_progress" : "open",
                    completed: isDone,
                    sourceDomain: "project_task",
                    sourceId: pt.id,
                    linkTo: isHR ? `/projects?project=${pt.projectId}&tab=tasks` : `/me/projects?project=${pt.projectId}&tab=tasks`,
                    canComplete: false,
                    badgeLabel: "Project Task",
                    badgeColor: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
                    assigneeName: pt.assignedTo || undefined,
                });
            }
        }
        catch (err) {
            console.warn("TodoService: Failed to project project tasks:", err);
        }
        return items;
    }
    /**
     * Delegates status mutations back to owning authoritative domain models with explicit RBAC & ownership checks:
     * (P8-BR-006 + CAL-DEF-001: No cross-user IDOR and no broad `if (isHR)` bypass on personal Todos)
     */
    static async updateTaskStatus(tenantId, params) {
        const db = params.dbOverride || (0, tenant_context_1.getTenantDb)();
        const { sourceDomain, sourceId, status, completed, employeeId, actor } = params;
        const callerUserId = String(actor?.userId || params.userId || "").trim();
        if (!sourceId || typeof sourceId !== "string") {
            throw new TodoAuthorizationError("Invalid todo item identifier", 400, "INVALID_TODO_ID");
        }
        switch (sourceDomain) {
            case "meeting_action": {
                if (isActorExplicitlyDeniedTodo(actor, [
                    "hrm.meetings.manage",
                    "hrm.todo.manage",
                    "hrm.todo.edit",
                    "hrm.todo.view",
                ])) {
                    throw new TodoAuthorizationError("Forbidden: Explicitly denied access to update meeting action items.", 403, "RBAC_EXPLICIT_DENY");
                }
                const existing = await db.meetingActionItem.findFirst({
                    where: { id: sourceId, tenantId },
                    include: { meeting: true },
                });
                if (!existing || (existing.meeting?.tenantId && existing.meeting.tenantId !== tenantId)) {
                    throw new TodoAuthorizationError("Meeting action item not found", 404, "MEETING_ACTION_NOT_FOUND");
                }
                const isAssignee = Boolean(employeeId && existing.assigneeId && String(existing.assigneeId) === String(employeeId));
                const isCreator = Boolean(employeeId && existing.creatorId && String(existing.creatorId) === String(employeeId));
                const isOrganizer = Boolean(employeeId && existing.meeting?.organizerId && String(existing.meeting.organizerId) === String(employeeId));
                const isAuthorizedMeetingAdmin = Boolean(actor &&
                    (actor.isTenantAdmin ||
                        actor.isHrAdmin ||
                        actor.hasAnyPermission(["hrm.meetings.manage", "hrm.meetings.manage_all", "hrm.todo.manage_all"])));
                if (!isAssignee && !isCreator && !isOrganizer && !isAuthorizedMeetingAdmin) {
                    throw new TodoAuthorizationError("Forbidden: Only the assignee, creator, organizer, or authorized administrator can update this meeting action item.", 403, "MEETING_ACTION_FORBIDDEN");
                }
                const nextStatus = completed ? "completed" : status || (completed === false ? "open" : "completed");
                return await db.meetingActionItem.updateMany({
                    where: { id: existing.id, tenantId },
                    data: {
                        status: nextStatus,
                        completedAt: nextStatus === "completed" ? new Date() : null,
                    },
                });
            }
            case "workspace_todo": {
                if (isActorExplicitlyDeniedTodo(actor, ["hrm.todo.manage", "hrm.todo.edit", "hrm.todo.view"])) {
                    throw new TodoAuthorizationError("Forbidden: Explicitly denied access to update todo items.", 403, "RBAC_EXPLICIT_DENY");
                }
                if (!callerUserId) {
                    throw new TodoAuthorizationError("Authentication required to update todo status", 403, "TODO_FORBIDDEN");
                }
                const existing = await db.workspaceTodo.findFirst({
                    where: { id: sourceId, tenantId },
                });
                if (!existing) {
                    throw new TodoAuthorizationError("Todo item not found", 404, "TODO_NOT_FOUND");
                }
                const isOwner = String(existing.userId) === callerUserId;
                const isAssignee = isCallerAssignedToWorkspaceTodo(existing.description, callerUserId, employeeId);
                if (!isOwner && !isAssignee) {
                    throw new TodoAuthorizationError("Forbidden: Personal workspace todos can only be updated by their owner or assigned recipient.", 403, "TODO_FORBIDDEN");
                }
                const nextCompleted = completed !== undefined ? completed : status === "completed";
                return await db.workspaceTodo.updateMany({
                    where: { id: existing.id, tenantId },
                    data: {
                        completed: nextCompleted,
                    },
                });
            }
            case "asset_handover": {
                if (!employeeId)
                    throw new Error("Employee credentials required for asset handover acknowledgement");
                return await db.assetAssignment.updateMany({
                    where: { id: sourceId, employeeId, asset: { tenantId } },
                    data: {
                        acknowledgedAt: new Date(),
                        acknowledgementSignature: "Digital Sign-off via Unified Todo",
                    },
                });
            }
            case "document_ack": {
                if (!employeeId)
                    throw new Error("Employee credentials required for policy acknowledgement");
                return await db.documentAcknowledgement.updateMany({
                    where: { id: sourceId, tenantId, employeeId },
                    data: {
                        status: "acknowledged",
                        acknowledgedAt: new Date(),
                        ipAddress: "System Digital Sign-off",
                    },
                });
            }
            default:
                throw new Error(`Unsupported domain for Todo status delegation: ${sourceDomain}`);
        }
    }
    /**
     * Creates an ad-hoc personal workspace todo.
     */
    static async createPersonalTodo(tenantId, userId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.workspaceTodo.create({
            data: {
                tenantId,
                userId,
                title: data.title,
                description: data.description,
                priority: data.priority || "medium",
                dueDate: data.dueDate,
                tag: data.tag || "general",
                completed: false,
            },
        });
    }
    /**
     * Deletes an ad-hoc personal todo. Personal WorkspaceTodo ownership is strictly enforced —
     * HR/Admin permissions alone do not permit deleting another employee's personal todo.
     */
    static async deletePersonalTodo(tenantId, todoId, userId, actorOrLegacyFlag, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const actor = typeof actorOrLegacyFlag === "object" && actorOrLegacyFlag !== null ? actorOrLegacyFlag : undefined;
        const callerUserId = String(actor?.userId || userId || "").trim();
        if (isActorExplicitlyDeniedTodo(actor, ["hrm.todo.delete", "hrm.todo.manage", "hrm.todo.view"])) {
            throw new TodoAuthorizationError("Forbidden: Explicitly denied permission to delete todo items.", 403, "RBAC_EXPLICIT_DENY");
        }
        if (!callerUserId) {
            throw new TodoAuthorizationError("Authentication required to delete personal todo", 403, "TODO_FORBIDDEN");
        }
        const existing = await db.workspaceTodo.findFirst({
            where: { id: todoId, tenantId },
        });
        if (!existing) {
            throw new TodoAuthorizationError("Todo item not found", 404, "TODO_NOT_FOUND");
        }
        if (String(existing.userId) !== callerUserId) {
            throw new TodoAuthorizationError("Forbidden: Personal workspace todos can only be deleted by their owner.", 403, "TODO_FORBIDDEN");
        }
        return await db.workspaceTodo.deleteMany({
            where: { id: existing.id, tenantId, userId: existing.userId },
        });
    }
}
exports.TodoService = TodoService;
