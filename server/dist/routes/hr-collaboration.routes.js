"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrCollaborationRouter = void 0;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const hr_rbac_middleware_js_1 = require("../middleware/hr-rbac.middleware.js");
const calendar_auth_js_1 = require("../lib/calendar-auth.js");
const calendar_service_js_1 = require("../services/calendar.service.js");
const todo_service_js_1 = require("../services/todo.service.js");
const notification_service_js_1 = require("../services/notification.service.js");
const calendar_audit_service_js_1 = require("../services/calendar-audit.service.js");
const calendar_feed_helpers_js_1 = require("../lib/calendar-feed-helpers.js");
const calendar_timezone_js_1 = require("../lib/calendar-timezone.js");
const tenant_context_js_1 = require("../context/tenant-context.js");
exports.hrCollaborationRouter = (0, express_1.Router)();
const HR_COLLAB_ROUTER_PERMISSIONS = [
    "hrm.events.view_calendar",
    "hrm.events.view",
    "hrm.events.manage",
    "hrm.events.manage_all",
    "hrm.calendar.view",
    "hrm.calendar.manage",
    "hrm.todo.view",
    "hrm.collaboration.view",
];
const HR_CALENDAR_VIEW_PERMISSIONS = [
    "hrm.events.view_calendar",
    "hrm.events.view",
    "hrm.events.manage",
    "hrm.events.manage_all",
    "hrm.calendar.view",
    "hrm.calendar.manage",
];
function parseVirtualRefForCollab(rawId) {
    const clean = String(rawId || "").trim();
    if (!clean)
        return { valid: false, masterId: "" };
    if (clean.startsWith("rec-")) {
        const m = /^rec-(.+)-(\d{10,16})$/.exec(clean);
        if (!m || !m[1])
            return { valid: false, masterId: "" };
        const ts = Number.parseInt(m[2], 10);
        const dt = new Date(ts);
        return {
            valid: !isNaN(dt.getTime()),
            masterId: m[1],
            occurrenceDate: !isNaN(dt.getTime()) ? dt : undefined,
        };
    }
    if (!/^[a-zA-Z0-9._:-]{3,128}$/.test(clean)) {
        return { valid: false, masterId: "" };
    }
    return { valid: true, masterId: clean };
}
// DEFECT-041 + P0.1 + Stage B3: Enforce HR/Admin/Manager OR DB-backed custom role & explicit DENY override
exports.hrCollaborationRouter.use(auth_js_1.requireAuth, tenant_context_middleware_js_1.resolveTenantContext, async (req, res, next) => {
    try {
        const actor = await (0, calendar_auth_js_1.resolveCalendarActor)(req);
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Forbidden: Access to HR collaboration calendar is explicitly denied.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        if (actor.isAdminOrHrAdmin ||
            actor.hasAnyPermission(HR_COLLAB_ROUTER_PERMISSIONS) ||
            (0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.events", "hrm.calendar", "hrm.todo", "hrm.collaboration"])) {
            req.calendarActor = actor;
            return next();
        }
        return res.status(403).json({
            error: "Access denied: HR Administrator or Manager privileges are required for HR collaboration routes.",
            code: "HR_ROLE_REQUIRED",
        });
    }
    catch (err) {
        return res.status(403).json({ error: err?.message || "Access denied", code: "HR_ROLE_REQUIRED" });
    }
});
async function resolveEmployee(req) {
    const tenantId = req.user?.tenantId;
    const user = req.user;
    const userId = user.userId || user.id;
    const db = (0, tenant_context_js_1.getTenantDb)();
    return await db.employee.findFirst({
        where: { tenantId, userId },
    });
}
// ==========================================
// 1. HR CALENDAR ENDPOINTS
// ==========================================
// GET /api/v1/hr/calendar/events
exports.hrCollaborationRouter.get("/calendar/events", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.events.view")) {
            return res.status(403).json({
                error: "Forbidden: Access to calendar events is explicitly denied.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        // Prevent overbroad hrm.todo.view escalation without actual calendar permissions
        const canViewHrCalendar = actor.isAdminOrHrAdmin || actor.hasAnyPermission(HR_CALENDAR_VIEW_PERMISSIONS);
        if (!canViewHrCalendar) {
            return res.status(403).json({
                error: "Access denied: Calendar view permission is required.",
                code: "CALENDAR_VIEW_FORBIDDEN",
            });
        }
        let windowStart;
        let windowEnd;
        try {
            const validated = (0, calendar_feed_helpers_js_1.validateCalendarDateWindow)(req.query.startDate, req.query.endDate);
            windowStart = validated.windowStart;
            windowEnd = validated.windowEnd;
        }
        catch (valErr) {
            if (valErr instanceof calendar_feed_helpers_js_1.CalendarFeedValidationError) {
                return res.status(valErr.statusCode).json({ error: valErr.message, code: valErr.code });
            }
            throw valErr;
        }
        const category = req.query.category;
        const effectiveIsHR = actor.isAdminOrHrAdmin ||
            actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.calendar.manage"]);
        const employee = !effectiveIsHR ? await resolveEmployee(req) : null;
        const events = await calendar_service_js_1.CalendarService.getEvents(tenantId, {
            userId: actor.userId,
            employeeId: employee?.id,
            roles: actor.roles,
            permissions: actor.effectiveGranted,
            deniedPermissions: actor.effectiveDenied,
            workspaceRole: actor.workspaceRole,
            startDate: windowStart,
            endDate: windowEnd,
            category,
            isHR: effectiveIsHR,
        });
        return res.json(events);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch calendar events" });
    }
});
// POST /api/v1/hr/calendar/events (Ad-hoc validated company/team event)
exports.hrCollaborationRouter.post("/calendar/events", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.events.create")) {
            return res.status(403).json({
                error: "Forbidden: Creating calendar events is explicitly denied.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const canCreate = actor.isAdminOrHrAdmin ||
            actor.hasAnyPermission(["hrm.events.create", "hrm.events.manage", "hrm.events.manage_all", "hrm.calendar.create", "hrm.calendar.manage"]);
        if (!canCreate) {
            return res.status(403).json({
                error: "Access denied: Event creation permission is required.",
                code: "CALENDAR_CREATE_FORBIDDEN",
            });
        }
        const { title, description, startDate, endDate, allDay, category, location, visibility, timezone, recipientIds } = req.body || {};
        const cleanTitle = typeof title === "string" ? title.trim() : "";
        if (!cleanTitle || !startDate || !endDate) {
            return res.status(400).json({ error: "Title, startDate, and endDate are required", code: "INVALID_INPUT" });
        }
        const parsedStart = new Date(startDate);
        const parsedEnd = new Date(endDate);
        if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
            return res.status(400).json({ error: "Invalid startDate or endDate format", code: "INVALID_DATE" });
        }
        if (!allDay && parsedEnd.getTime() < parsedStart.getTime()) {
            return res.status(400).json({ error: "endDate must be on or after startDate", code: "INVALID_DATE_RANGE" });
        }
        if (timezone !== undefined && !(0, calendar_timezone_js_1.isValidIanaTimezone)(timezone)) {
            return res.status(400).json({ error: "Invalid IANA timezone identifier", code: "INVALID_TIMEZONE" });
        }
        let canonicalRecipientIds = [];
        if (Array.isArray(recipientIds) && recipientIds.length > 0) {
            const db = (0, tenant_context_js_1.getTenantDb)();
            try {
                const resolvedShares = await (0, calendar_feed_helpers_js_1.resolveCanonicalShareRecipients)(db, tenantId, recipientIds);
                canonicalRecipientIds = resolvedShares.map((s) => s.recipientId);
            }
            catch (valErr) {
                if (valErr instanceof calendar_feed_helpers_js_1.CalendarFeedValidationError) {
                    return res.status(valErr.statusCode).json({ error: valErr.message, code: valErr.code });
                }
                throw valErr;
            }
        }
        const event = await calendar_service_js_1.CalendarService.createEvent(tenantId, actor.userId, {
            title: cleanTitle.slice(0, 250),
            description: typeof description === "string" ? description : undefined,
            startDate: parsedStart,
            endDate: parsedEnd,
            allDay: Boolean(allDay),
            category: typeof category === "string" && category.trim() ? category.trim() : "company",
            location: typeof location === "string" ? location.trim() : undefined,
            visibility: typeof visibility === "string" ? visibility : "team",
            timezone: typeof timezone === "string" ? timezone.trim() : undefined,
            recipientIds: canonicalRecipientIds,
        });
        await calendar_audit_service_js_1.CalendarAuditService.record({
            tenantId,
            actorId: actor.userId,
            actorEmail: req.user?.email,
            action: "EVENT_CREATE",
            entityId: event.id,
            afterJson: { id: event.id, title: event.title, visibility: event.visibility },
        }).catch(() => { });
        return res.status(201).json(event);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create calendar event" });
    }
});
// DELETE /api/v1/hr/calendar/events/:id
exports.hrCollaborationRouter.delete("/calendar/events/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        if (actor.isExplicitlyDenied("hrm.events.delete")) {
            return res.status(403).json({
                error: "Forbidden: Deleting calendar events is explicitly denied.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        const parsedRef = parseVirtualRefForCollab(req.params.id);
        if (!parsedRef.valid) {
            return res.status(400).json({ error: "Invalid event or occurrence identifier", code: "INVALID_EVENT_ID" });
        }
        const scopeParam = (typeof req.query?.recurrenceScope === "string" ? req.query.recurrenceScope : undefined) ||
            (typeof req.body?.recurrenceScope === "string" ? req.body.recurrenceScope : undefined);
        const occDateParam = (typeof req.query?.occurrenceDate === "string" ? req.query.occurrenceDate : undefined) ||
            (typeof req.body?.occurrenceDate === "string" ? req.body.occurrenceDate : undefined) ||
            parsedRef.occurrenceDate;
        const deleted = await calendar_service_js_1.CalendarService.deleteEvent(tenantId, parsedRef.masterId, actor.userId, actor, {
            recurrenceScope: scopeParam,
            occurrenceDate: occDateParam,
            rawId: req.params.id,
        });
        await calendar_audit_service_js_1.CalendarAuditService.record({
            tenantId,
            actorId: actor.userId,
            actorEmail: req.user?.email,
            action: "EVENT_DELETE",
            entityId: parsedRef.masterId,
            beforeJson: { id: deleted.id, title: deleted.title, visibility: deleted.visibility },
        }).catch(() => { });
        return res.json({ success: true });
    }
    catch (err) {
        const status = err?.statusCode || 500;
        return res.status(status).json({ error: err.message || "Failed to delete calendar event", code: err?.code });
    }
});
// ==========================================
// 2. HR TODO / ACTION ITEMS ENDPOINTS
// ==========================================
// GET /api/v1/hr/todo/items
exports.hrCollaborationRouter.get("/todo/items", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveEmployee(req);
        const statusFilter = req.query.status || "all";
        const items = await todo_service_js_1.TodoService.getTodoItems(tenantId, {
            userId: req.user?.userId,
            employeeId: employee?.id,
            isHR: true,
            statusFilter,
        });
        return res.json(items);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch todo items" });
    }
});
// POST /api/v1/hr/todo/items (Create ad-hoc todo)
exports.hrCollaborationRouter.post("/todo/items", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { title, description, priority, dueDate, tag } = req.body;
        if (!title)
            return res.status(400).json({ error: "Title is required" });
        const todo = await todo_service_js_1.TodoService.createPersonalTodo(tenantId, userId, {
            title,
            description,
            priority,
            dueDate: dueDate ? new Date(dueDate) : undefined,
            tag,
        });
        return res.status(201).json(todo);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create todo item" });
    }
});
// PATCH /api/v1/hr/todo/items/status
exports.hrCollaborationRouter.patch("/todo/items/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        const employee = await resolveEmployee(req);
        const { sourceDomain, sourceId, status, completed } = req.body;
        if (!sourceDomain || !sourceId) {
            return res.status(400).json({ error: "sourceDomain and sourceId required" });
        }
        const result = await todo_service_js_1.TodoService.updateTaskStatus(tenantId, {
            sourceDomain,
            sourceId,
            status,
            completed,
            userId: actor.userId,
            employeeId: employee?.id,
            actor,
        });
        return res.json({ success: true, result });
    }
    catch (err) {
        if (err instanceof todo_service_js_1.TodoAuthorizationError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        return res.status(500).json({ error: err.message || "Failed to update todo status" });
    }
});
// DELETE /api/v1/hr/todo/items/:id
exports.hrCollaborationRouter.delete("/todo/items/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.calendarActor || (await (0, calendar_auth_js_1.resolveCalendarActor)(req));
        await todo_service_js_1.TodoService.deletePersonalTodo(tenantId, req.params.id, actor.userId, actor);
        return res.json({ success: true });
    }
    catch (err) {
        if (err instanceof todo_service_js_1.TodoAuthorizationError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        return res.status(500).json({ error: err.message || "Failed to delete todo item" });
    }
});
// ==========================================
// 3. HR NOTIFICATIONS ENDPOINTS
// ==========================================
// GET /api/v1/hr/notifications
exports.hrCollaborationRouter.get("/notifications", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const unreadOnly = req.query.unread === "true";
        const limit = Math.min(Number(req.query.limit) || 30, 100);
        const offset = Number(req.query.offset) || 0;
        const moduleParam = req.query.module ? String(req.query.module) : undefined;
        const result = await notification_service_js_1.NotificationService.getUserNotifications(tenantId, userId, {
            unreadOnly,
            limit,
            offset,
            module: moduleParam,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch notifications" });
    }
});
