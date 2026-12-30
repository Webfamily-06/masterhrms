"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrMeetingsRouter = void 0;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const hr_rbac_middleware_js_1 = require("../middleware/hr-rbac.middleware.js");
const meeting_service_js_1 = require("../services/meeting.service.js");
const audit_service_js_1 = require("../services/audit.service.js");
const notification_service_js_1 = require("../services/notification.service.js");
const calendar_auth_js_1 = require("../lib/calendar-auth.js");
const calendar_feed_helpers_js_1 = require("../lib/calendar-feed-helpers.js");
const calendar_timezone_js_1 = require("../lib/calendar-timezone.js");
const prisma_js_1 = require("../prisma.js");
const socket_js_1 = require("../socket.js");
const zoom_webhook_routes_js_1 = require("./zoom-webhook.routes.js");
const conferencing_orchestrator_service_js_1 = require("../services/video-conferencing/conferencing-orchestrator.service.js");
const conferencing_rbac_service_js_1 = require("../services/video-conferencing/conferencing-rbac.service.js");
const types_js_1 = require("../services/video-conferencing/types.js");
const pagination_1 = require("../lib/pagination");
exports.hrMeetingsRouter = (0, express_1.Router)();
// REM-005 (DEFECT-017): Enforce tenant context across all HR Meetings routes so tenant-isolated Meeting queries execute cleanly
exports.hrMeetingsRouter.use(auth_js_1.requireAuth, tenant_context_middleware_js_1.resolveTenantContext);
// P22-SEC-002 + Granular RBAC & Explicit DENY enforcement across HR Meetings routes
exports.hrMeetingsRouter.use(async (req, res, next) => {
    try {
        const actor = await (0, calendar_auth_js_1.resolveCalendarActor)(req);
        const vcActor = conferencing_rbac_service_js_1.ConferencingRbacService.extractActor(req, actor.employeeId ?? null);
        req.calendarActor = actor;
        req.vcActor = vcActor;
        if (req.method === "OPTIONS") {
            return next();
        }
        if (req.method === "GET" || req.method === "HEAD") {
            if (actor.isExplicitlyDenied("hrm.meetings.view") && actor.isExplicitlyDenied("meetings.view")) {
                return res.status(403).json({
                    error: "Access denied by explicit permission override.",
                    code: "RBAC_EXPLICIT_DENY",
                });
            }
            const canReadHrMeetings = actor.isAdminOrHrAdmin ||
                actor.roles.includes("manager") ||
                (0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.meetings.manage"], ["manager"]);
            if (!canReadHrMeetings) {
                return res.status(403).json({
                    error: "Access denied: HR Administrator or Manager privileges are required to view HR meetings. Use /api/v1/me/meetings for your scheduled meetings.",
                    code: "HR_ROLE_REQUIRED",
                });
            }
            return next();
        }
        const pathLower = (req.path || "").toLowerCase();
        const requiredVcPerm = pathLower.startsWith("/rooms")
            ? "meetings.manage_rooms"
            : pathLower.includes("/attendees")
                ? "meetings.manage_attendees"
                : pathLower.endsWith("/cancel")
                    ? "meetings.cancel"
                    : req.method === "DELETE"
                        ? "meetings.delete"
                        : req.method === "PUT" || req.method === "PATCH"
                            ? "meetings.edit"
                            : "meetings.create";
        if (actor.isExplicitlyDenied("hrm.meetings.manage") || actor.isExplicitlyDenied(requiredVcPerm)) {
            return res.status(403).json({
                error: "Access denied by explicit permission override.",
                code: "RBAC_EXPLICIT_DENY",
            });
        }
        if (!conferencing_rbac_service_js_1.ConferencingRbacService.hasPermission(vcActor, requiredVcPerm, [
            "hrm.meetings.manage",
            "hrm.events.manage",
            "hrm.meetings.create",
            "hrm.meetings.edit",
        ])) {
            const legacyManagerFallback = !actor.isExplicitlyDenied(requiredVcPerm) &&
                (actor.isAdminOrHrAdmin || actor.roles.includes("manager"));
            if (!legacyManagerFallback) {
                return res.status(403).json({
                    error: `Access denied: Permission (${requiredVcPerm}) or HR/Manager privileges are required to manage meetings.`,
                    code: "RBAC_PERMISSION_DENIED",
                });
            }
        }
        return next();
    }
    catch (err) {
        return res.status(401).json({ error: err?.message || "Unauthorized" });
    }
});
// =========================================================================
// 1. OVERVIEW
// =========================================================================
exports.hrMeetingsRouter.get("/overview", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const overview = await meeting_service_js_1.MeetingService.getOverview(tenantId);
        return res.json(overview);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load meetings overview" });
    }
});
// =========================================================================
// 2. MEETING ROOMS
// =========================================================================
function parseEquipmentList(raw) {
    if (Array.isArray(raw)) {
        return raw.map((x) => String(x).trim()).filter(Boolean);
    }
    if (typeof raw === "string" && raw.trim()) {
        return raw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
    }
    return [];
}
function formatRoom(r) {
    const equipment = parseEquipmentList(r.amenities);
    return {
        id: r.id,
        name: r.name,
        description: r.description || "",
        roomType: String(r.roomType || "physical").toLowerCase(),
        type: String(r.roomType || "physical").toLowerCase(),
        location: r.location || "",
        bookingUrl: r.bookingUrl || "",
        capacity: Number(r.capacity || 0),
        amenities: equipment.join(", "),
        equipment,
        meetingsCount: Number(r._count?.meetings ?? 0),
        isActive: r.isActive !== false,
        status: r.isActive === false ? "inactive" : "active",
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
    };
}
exports.hrMeetingsRouter.get("/rooms", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const rooms = await prisma_js_1.prisma.meetingRoom.findMany({
            where: { tenantId },
            include: { _count: { select: { meetings: true } } },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(rooms.map(formatRoom));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.post("/rooms", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const { name, description, roomType, type, location, bookingUrl, capacity, equipment, amenities, status, isActive, } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: "Room Name is required." });
        }
        const resolvedType = String(roomType || type || "physical").toLowerCase() === "virtual"
            ? "virtual"
            : "physical";
        const equipList = parseEquipmentList(equipment ?? amenities);
        const activeFlag = isActive !== undefined
            ? Boolean(isActive)
            : status !== undefined
                ? String(status).toLowerCase() !== "inactive"
                : true;
        const created = await prisma_js_1.prisma.meetingRoom.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                roomType: resolvedType,
                location: location ? String(location).trim() : null,
                bookingUrl: bookingUrl ? String(bookingUrl).trim() : null,
                capacity: Math.max(1, Number(capacity) || 10),
                amenities: equipList.join(", ") || null,
                isActive: activeFlag,
            },
            include: { _count: { select: { meetings: true } } },
        });
        return res.status(201).json(formatRoom(created));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/rooms/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingRoom.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting room not found." });
        const { name, description, roomType, type, location, bookingUrl, capacity, equipment, amenities, status, isActive, } = req.body || {};
        const resolvedType = roomType !== undefined || type !== undefined
            ? String(roomType || type).toLowerCase() === "virtual"
                ? "virtual"
                : "physical"
            : undefined;
        const equipRaw = equipment !== undefined ? equipment : amenities;
        const activeFlag = isActive !== undefined
            ? Boolean(isActive)
            : status !== undefined
                ? String(status).toLowerCase() !== "inactive"
                : undefined;
        const updated = await prisma_js_1.prisma.meetingRoom.update({
            where: { id: existing.id },
            data: {
                ...(name ? { name: String(name).trim() } : {}),
                ...(description !== undefined
                    ? { description: description ? String(description).trim() : null }
                    : {}),
                ...(resolvedType ? { roomType: resolvedType } : {}),
                ...(location !== undefined ? { location: location ? String(location).trim() : null } : {}),
                ...(bookingUrl !== undefined
                    ? { bookingUrl: bookingUrl ? String(bookingUrl).trim() : null }
                    : {}),
                ...(capacity !== undefined ? { capacity: Math.max(1, Number(capacity) || 1) } : {}),
                ...(equipRaw !== undefined
                    ? { amenities: parseEquipmentList(equipRaw).join(", ") || null }
                    : {}),
                ...(activeFlag !== undefined ? { isActive: activeFlag } : {}),
            },
            include: { _count: { select: { meetings: true } } },
        });
        return res.json(formatRoom(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.patch("/rooms/:id/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingRoom.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting room not found." });
        const nextActive = req.body?.isActive !== undefined
            ? Boolean(req.body.isActive)
            : req.body?.status !== undefined
                ? String(req.body.status).toLowerCase() !== "inactive"
                : !existing.isActive;
        const updated = await prisma_js_1.prisma.meetingRoom.update({
            where: { id: existing.id },
            data: { isActive: nextActive },
            include: { _count: { select: { meetings: true } } },
        });
        return res.json(formatRoom(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/rooms/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingRoom.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting room not found." });
        await prisma_js_1.prisma.meetingRoom.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 3. MEETING TYPES
// =========================================================================
function formatMeetingType(t) {
    return {
        id: t.id,
        name: t.name,
        description: t.description || "",
        color: t.color || "#6366f1",
        defaultDuration: Number(t.defaultDuration || 30),
        meetingsCount: Number(t._count?.meetings ?? 0),
        isActive: t.isActive !== false,
        status: t.isActive === false ? "inactive" : "active",
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
    };
}
exports.hrMeetingsRouter.get("/types", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const types = await prisma_js_1.prisma.meetingTypeMaster.findMany({
            where: { tenantId },
            include: { _count: { select: { meetings: true } } },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(types.map(formatMeetingType));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.post("/types", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const { name, description, color, defaultDuration, status, isActive } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: "Meeting Type name is required." });
        }
        const activeFlag = isActive !== undefined
            ? Boolean(isActive)
            : status !== undefined
                ? String(status).toLowerCase() !== "inactive"
                : true;
        const created = await prisma_js_1.prisma.meetingTypeMaster.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                color: color ? String(color).trim() : "#6366f1",
                defaultDuration: Math.max(5, Number(defaultDuration) || 30),
                isActive: activeFlag,
            },
            include: { _count: { select: { meetings: true } } },
        });
        return res.status(201).json(formatMeetingType(created));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/types/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting type not found." });
        const { name, description, color, defaultDuration, status, isActive } = req.body || {};
        const activeFlag = isActive !== undefined
            ? Boolean(isActive)
            : status !== undefined
                ? String(status).toLowerCase() !== "inactive"
                : undefined;
        const updated = await prisma_js_1.prisma.meetingTypeMaster.update({
            where: { id: existing.id },
            data: {
                ...(name ? { name: String(name).trim() } : {}),
                ...(description !== undefined
                    ? { description: description ? String(description).trim() : null }
                    : {}),
                ...(color ? { color: String(color).trim() } : {}),
                ...(defaultDuration !== undefined
                    ? { defaultDuration: Math.max(5, Number(defaultDuration) || 15) }
                    : {}),
                ...(activeFlag !== undefined ? { isActive: activeFlag } : {}),
            },
            include: { _count: { select: { meetings: true } } },
        });
        return res.json(formatMeetingType(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.patch("/types/:id/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting type not found." });
        const nextActive = req.body?.isActive !== undefined
            ? Boolean(req.body.isActive)
            : req.body?.status !== undefined
                ? String(req.body.status).toLowerCase() !== "inactive"
                : !existing.isActive;
        const updated = await prisma_js_1.prisma.meetingTypeMaster.update({
            where: { id: existing.id },
            data: { isActive: nextActive },
            include: { _count: { select: { meetings: true } } },
        });
        return res.json(formatMeetingType(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/types/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting type not found." });
        await prisma_js_1.prisma.meetingTypeMaster.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 4. ACTION ITEMS (MUST BE BEFORE /:id)
// =========================================================================
function resolveEmployeeAvatar(emp) {
    if (!emp)
        return null;
    return emp.user?.profile?.avatarUrl || null;
}
const ACTION_ITEM_INCLUDE = {
    meeting: { select: { id: true, title: true, startTime: true } },
    assignee: {
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            user: { select: { profile: { select: { avatarUrl: true } } } },
        },
    },
};
function formatActionItem(a) {
    const todayStr = new Date().toISOString().split("T")[0];
    const dueStr = a.dueDate ? new Date(a.dueDate).toISOString().split("T")[0] : "";
    const progress = Math.max(0, Math.min(100, Number(a.progress ?? (a.status === "completed" ? 100 : 0))));
    const rawStatus = String(a.status || "not_started").toLowerCase();
    let computedStatus = "not_started";
    let daysRemaining = 0;
    let daysOverdue = 0;
    if (rawStatus === "completed" || progress >= 100) {
        computedStatus = "completed";
    }
    else {
        if (dueStr) {
            const diffMs = new Date(dueStr).getTime() - new Date(todayStr).getTime();
            const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
            if (diffDays < 0) {
                computedStatus = "overdue";
                daysOverdue = Math.abs(diffDays);
            }
            else {
                daysRemaining = diffDays;
                computedStatus = progress > 0 || rawStatus === "in_progress" ? "in_progress" : "not_started";
            }
        }
        else {
            computedStatus = progress > 0 || rawStatus === "in_progress" ? "in_progress" : "not_started";
        }
    }
    return {
        id: a.id,
        meetingId: a.meetingId,
        meeting: a.meeting
            ? {
                id: a.meeting.id,
                title: a.meeting.title,
                startTime: a.meeting.startTime,
            }
            : null,
        title: a.title,
        description: a.description || "",
        assigneeId: a.assigneeId,
        assignee: a.assignee
            ? {
                id: a.assignee.id,
                firstName: a.assignee.firstName,
                lastName: a.assignee.lastName,
                email: a.assignee.email,
                avatarUrl: resolveEmployeeAvatar(a.assignee),
            }
            : null,
        dueDate: dueStr,
        daysRemaining,
        daysOverdue,
        priority: String(a.priority || "medium").toLowerCase(),
        status: computedStatus,
        progress,
        progressNotes: a.progressNotes || "",
        notes: a.progressNotes || "",
        completedAt: a.completedAt,
        createdAt: a.createdAt,
    };
}
exports.hrMeetingsRouter.get("/action-items", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        let scopedAssigneeId;
        if (!(0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.meetings.manage"], ["manager"])) {
            const callerEmp = await prisma_js_1.prisma.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true },
            });
            if (!callerEmp)
                return res.json([]);
            scopedAssigneeId = callerEmp.id;
        }
        const items = await prisma_js_1.prisma.meetingActionItem.findMany({
            where: {
                tenantId,
                ...(scopedAssigneeId ? { assigneeId: scopedAssigneeId } : {}),
                ...(req.query.meetingId && req.query.meetingId !== "all"
                    ? { meetingId: String(req.query.meetingId) }
                    : {}),
            },
            include: ACTION_ITEM_INCLUDE,
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(items.map(formatActionItem));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.post("/action-items", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const { meetingId, title, description, assigneeId, dueDate, priority } = req.body || {};
        if (!title || !String(title).trim()) {
            return res.status(400).json({ error: "Action Item Title is required." });
        }
        if (!assigneeId) {
            return res.status(400).json({ error: "Assignee is required." });
        }
        const created = await prisma_js_1.prisma.meetingActionItem.create({
            data: {
                tenantId,
                meetingId: meetingId || null,
                title: String(title).trim(),
                description: description ? String(description).trim() : null,
                assigneeId,
                creatorId: req.user?.userId || null,
                dueDate: dueDate ? new Date(dueDate) : null,
                priority: String(priority || "medium").toLowerCase(),
                status: "not_started",
                progress: 0,
            },
            include: ACTION_ITEM_INCLUDE,
        });
        return res.status(201).json(formatActionItem(created));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/action-items/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingActionItem.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Action item not found." });
        const { meetingId, title, description, assigneeId, dueDate, priority } = req.body || {};
        const updated = await prisma_js_1.prisma.meetingActionItem.update({
            where: { id: existing.id },
            data: {
                ...(meetingId !== undefined ? { meetingId: meetingId || null } : {}),
                ...(title ? { title: String(title).trim() } : {}),
                ...(description !== undefined
                    ? { description: description ? String(description).trim() : null }
                    : {}),
                ...(assigneeId ? { assigneeId } : {}),
                ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
                ...(priority ? { priority: String(priority).toLowerCase() } : {}),
            },
            include: ACTION_ITEM_INCLUDE,
        });
        return res.json(formatActionItem(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.patch("/action-items/:id/progress", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingActionItem.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Action item not found." });
        const pct = Math.max(0, Math.min(100, Number(req.body?.progress ?? 0)));
        const notesVal = req.body?.progressNotes ?? req.body?.notes;
        const nextStatus = pct >= 100 ? "completed" : pct > 0 ? "in_progress" : "not_started";
        const updated = await prisma_js_1.prisma.meetingActionItem.update({
            where: { id: existing.id },
            data: {
                progress: pct,
                status: nextStatus,
                completedAt: pct >= 100 ? new Date() : null,
                ...(notesVal !== undefined
                    ? { progressNotes: String(notesVal).trim() || null }
                    : {}),
            },
            include: ACTION_ITEM_INCLUDE,
        });
        return res.json(formatActionItem(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.patch("/action-items/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const updated = await meeting_service_js_1.MeetingService.updateActionItemStatus(tenantId, req.params.id, req.body.status, { isAdmin: true });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/action-items/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingActionItem.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Action item not found." });
        await prisma_js_1.prisma.meetingActionItem.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 5. MEETINGS MANAGEMENT (/:id MUST STAY AT THE VERY BOTTOM)
// =========================================================================
const MEETING_INCLUDE = {
    room: { select: { id: true, name: true, roomType: true, location: true, bookingUrl: true } },
    type: { select: { id: true, name: true, color: true, defaultDuration: true } },
    organizer: {
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            user: { select: { profile: { select: { avatarUrl: true } } } },
        },
    },
    attendees: {
        include: {
            employee: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    user: { select: { profile: { select: { avatarUrl: true } } } },
                },
            },
        },
        orderBy: { respondedAt: "desc" },
    },
    minutes: {
        orderBy: { recordedAt: "desc" },
    },
};
function combineDateAndTime(dateStr, timeStr, timeZone = "UTC") {
    const cleanTime = String(timeStr || "09:00").trim();
    if (cleanTime.includes("T") || /[zZ]|[+-]\d{2}:?\d{2}$/.test(cleanTime)) {
        return new Date(cleanTime);
    }
    const dm = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const tm = cleanTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (dm && tm) {
        return (0, calendar_timezone_js_1.zonedWallClockToUtcDate)(Number(dm[1]), Number(dm[2]), Number(dm[3]), Math.max(0, Math.min(23, Number(tm[1]))), Math.max(0, Math.min(59, Number(tm[2]))), Number(tm[3] || 0), 0, timeZone);
    }
    const hhmm = cleanTime.length === 5 ? `${cleanTime}:00` : cleanTime;
    return new Date(`${dateStr}T${hhmm}`);
}
function formatTimeHHMM(d, timeZone = "UTC") {
    const parts = (0, calendar_timezone_js_1.getZonedWallClockParts)(d, timeZone);
    return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}
function formatTime12h(d, timeZone = "UTC") {
    const parts = (0, calendar_timezone_js_1.getZonedWallClockParts)(d, timeZone);
    const period = parts.hour >= 12 ? "PM" : "AM";
    const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
    return `${h12}:${String(parts.minute).padStart(2, "0")} ${period}`;
}
function formatMeetingRecord(m, tenantTimezone = "UTC") {
    const start = new Date(m.startTime);
    const end = new Date(m.endTime);
    const meetingDate = (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(start, tenantTimezone);
    const durationMinutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60)));
    return {
        id: m.id,
        title: m.title,
        description: m.description || "",
        typeId: m.typeId,
        type: m.type || null,
        roomId: m.roomId,
        room: m.room || null,
        organizerId: m.organizerId,
        organizer: m.organizer
            ? {
                id: m.organizer.id,
                firstName: m.organizer.firstName,
                lastName: m.organizer.lastName,
                name: `${m.organizer.firstName} ${m.organizer.lastName}`.trim(),
                email: m.organizer.email,
                avatarUrl: resolveEmployeeAvatar(m.organizer),
            }
            : null,
        meetingDate,
        timezone: tenantTimezone,
        startTime: m.startTime,
        endTime: m.endTime,
        startTimeStr: formatTimeHHMM(start, tenantTimezone),
        endTimeStr: formatTimeHHMM(end, tenantTimezone),
        startTime12h: formatTime12h(start, tenantTimezone),
        endTime12h: formatTime12h(end, tenantTimezone),
        durationMinutes,
        recurrence: m.recurrence || "none",
        recurrenceEndDate: m.recurrenceEndDate
            ? new Date(m.recurrenceEndDate).toISOString().split("T")[0]
            : "",
        location: m.location || m.room?.name || "",
        meetingUrl: m.meetingUrl || m.room?.bookingUrl || "",
        agenda: m.agenda || "",
        status: String(m.status || "scheduled").toLowerCase(),
        attendees: (m.attendees || []).map((a) => ({
            id: a.id,
            meetingId: a.meetingId,
            employeeId: a.employeeId,
            rsvpStatus: String(a.rsvpStatus || "pending").toLowerCase(),
            attendanceStatus: String(a.attendanceStatus || "not_attended").toLowerCase(),
            declineReason: a.declineReason || "",
            respondedAt: a.respondedAt
                ? new Date(a.respondedAt).toISOString().split("T")[0]
                : "",
            employee: a.employee
                ? {
                    id: a.employee.id,
                    firstName: a.employee.firstName,
                    lastName: a.employee.lastName,
                    name: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
                    email: a.employee.email,
                    avatarUrl: resolveEmployeeAvatar(a.employee),
                }
                : null,
        })),
        minutes: (m.minutes || []).map((min) => ({
            id: min.id,
            meetingId: min.meetingId,
            topic: min.topic,
            type: String(min.type || "discussion").toLowerCase(),
            content: min.content,
            recordedById: min.recordedById,
            recordedByName: min.recordedByName || "HR Manager",
            recordedByEmail: min.recordedByEmail || "",
            recordedByAvatar: min.recordedByAvatar || null,
            recordedAt: min.recordedAt
                ? new Date(min.recordedAt).toISOString().split("T")[0]
                : "",
            recordedTime: min.recordedAt ? formatTime12h(new Date(min.recordedAt), tenantTimezone) : "",
        })),
        attendeesCount: (m.attendees || []).length,
        minutesCount: (m.minutes || []).length,
        createdAt: m.createdAt,
    };
}
exports.hrMeetingsRouter.get("/", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        let callerEmpId;
        if (!(0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.meetings.manage"], ["manager"])) {
            const callerEmp = await prisma_js_1.prisma.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true },
            });
            if (!callerEmp)
                return res.json([]);
            callerEmpId = callerEmp.id;
        }
        const [tenantTimezone, meetings] = await Promise.all([
            (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId),
            prisma_js_1.prisma.meeting.findMany({
                where: {
                    tenantId,
                    ...(callerEmpId
                        ? {
                            OR: [
                                { organizerId: callerEmpId },
                                { attendees: { some: { employeeId: callerEmpId } } },
                            ],
                        }
                        : {}),
                    ...(req.query.roomId && req.query.roomId !== "all"
                        ? { roomId: String(req.query.roomId) }
                        : {}),
                    ...(req.query.typeId && req.query.typeId !== "all"
                        ? { typeId: String(req.query.typeId) }
                        : {}),
                    ...(req.query.status && req.query.status !== "all"
                        ? { status: String(req.query.status) }
                        : {}),
                },
                include: MEETING_INCLUDE,
                orderBy: [{ startTime: "asc" }],
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
        ]);
        return res.json(meetings.map((m) => formatMeetingRecord(m, tenantTimezone)));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.post("/", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const { title, description, typeId, roomId, meetingDate, startTime, endTime, organizerId, recurrence, recurrenceEndDate, agenda, status, } = req.body || {};
        if (!title || !String(title).trim()) {
            return res.status(400).json({ error: "Meeting Title is required." });
        }
        if (!organizerId) {
            return res.status(400).json({ error: "Organizer is required." });
        }
        const tenantTimezone = await (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId);
        const baseDate = meetingDate || (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(new Date(), tenantTimezone);
        const startDt = combineDateAndTime(baseDate, String(startTime || "09:00"), tenantTimezone);
        const endDt = combineDateAndTime(baseDate, String(endTime || "10:00"), tenantTimezone);
        const effectiveEndDt = endDt > startDt ? endDt : new Date(startDt.getTime() + 60 * 60 * 1000);
        const durationMinutes = Math.max(5, Math.round((effectiveEndDt.getTime() - startDt.getTime()) / 60_000));
        const requestedMode = String(req.body?.mode || (req.body?.providerId ? "online" : "in_person"))
            .toLowerCase()
            .trim();
        const providerId = req.body?.providerId ? String(req.body.providerId).trim() : null;
        const externalAttendees = Array.isArray(req.body?.externalAttendees) ? req.body.externalAttendees : [];
        let resolvedMeetingUrl = req.body?.meetingUrl ? String(req.body.meetingUrl).trim() : null;
        let vcRecord = null;
        if (providerId || requestedMode === "online" || requestedMode === "hybrid" || externalAttendees.length > 0) {
            const vcActor = req.vcActor || conferencing_rbac_service_js_1.ConferencingRbacService.extractActor(req);
            try {
                vcRecord = await conferencing_orchestrator_service_js_1.VideoConferenceOrchestrator.scheduleMeeting(vcActor, {
                    title: String(title).trim(),
                    description: description ? String(description).trim() : undefined,
                    mode: providerId ? requestedMode : "in_person",
                    providerId,
                    startIso: startDt.toISOString(),
                    durationMinutes,
                    timezone: tenantTimezone,
                    sourceModule: "hr_meetings",
                    hostEmail: req.body?.hostEmail ? String(req.body.hostEmail) : undefined,
                    internalEmployeeIds: Array.isArray(req.body?.attendeeIds) ? req.body.attendeeIds : [organizerId],
                    externalAttendees,
                    options: req.body?.meetingOptions || undefined,
                    sendInvites: req.body?.sendInvites !== false,
                    syncCalendar: req.body?.syncCalendar !== false,
                    idempotencyKey: req.body?.idempotencyKey || undefined,
                    additionalModulePermissions: ["hrm.meetings.manage", "hrm.events.manage"],
                });
                if (vcRecord?.joinUrl) {
                    resolvedMeetingUrl = vcRecord.joinUrl;
                }
            }
            catch (vcErr) {
                if (vcErr instanceof types_js_1.VideoConferenceError) {
                    return res.status(vcErr.statusCode).json({
                        error: vcErr.message,
                        code: vcErr.code,
                        providerId: vcErr.providerId,
                    });
                }
                throw vcErr;
            }
        }
        const attendeeSource = Array.isArray(req.body?.attendeeIds)
            ? req.body.attendeeIds
            : Array.isArray(req.body?.participantIds)
                ? req.body.participantIds
                : Array.isArray(req.body?.attendees)
                    ? req.body.attendees.map((a) => (typeof a === "string" ? a : a?.employeeId || a?.id))
                    : [];
        const rawAttendeeIds = Array.from(new Set(attendeeSource.map((id) => String(id || "").trim()).filter(Boolean)));
        let validAttendeeIds = [];
        if (rawAttendeeIds.length > 0) {
            // @bounded-exception: mutation-batch-or-cascade — Internal POST / (employee) requires complete scoped set for transactional/business integrity
            const validEmps = await prisma_js_1.prisma.employee.findMany({
                where: { tenantId, id: { in: rawAttendeeIds } },
                select: { id: true },
            });
            validAttendeeIds = validEmps.map((e) => e.id);
        }
        // CHK-06.06: Serialize concurrent room bookings via pg_advisory_xact_lock + overlap check
        const created = await prisma_js_1.prisma.$transaction(async (tx) => {
            if (roomId) {
                const roomLockKey = `calendar_room_${tenantId}_${String(roomId)}`;
                await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${roomLockKey}))`;
                const [meetingConflict, calConflict] = await Promise.all([
                    tx.meeting.findFirst({
                        where: {
                            tenantId,
                            roomId: String(roomId),
                            status: { notIn: ["cancelled", "canceled"] },
                            startTime: { lt: effectiveEndDt },
                            endTime: { gt: startDt },
                        },
                        select: { id: true, title: true },
                    }),
                    tx.calendarEvent.findFirst({
                        where: {
                            tenantId,
                            roomId: String(roomId),
                            startDate: { lt: effectiveEndDt },
                            endDate: { gt: startDt },
                        },
                        select: { id: true, title: true },
                    }),
                ]);
                if (meetingConflict || calConflict) {
                    const conflictErr = new Error(`Selected meeting room is already booked during this time window (${(meetingConflict || calConflict)?.title || "existing booking"}).`);
                    conflictErr.status = 409;
                    conflictErr.code = "ROOM_CONFLICT";
                    throw conflictErr;
                }
            }
            return tx.meeting.create({
                data: {
                    tenantId,
                    title: String(title).trim(),
                    description: description ? String(description).trim() : null,
                    typeId: typeId || null,
                    roomId: roomId || null,
                    organizerId,
                    startTime: startDt,
                    endTime: effectiveEndDt,
                    meetingUrl: resolvedMeetingUrl,
                    recurrence: String(recurrence || "none").toLowerCase(),
                    recurrenceEndDate: recurrenceEndDate ? new Date(recurrenceEndDate) : null,
                    agenda: agenda ? String(agenda).trim() : null,
                    status: String(status || "scheduled").toLowerCase(),
                    ...(validAttendeeIds.length > 0
                        ? {
                            attendees: {
                                create: validAttendeeIds.map((empId) => ({
                                    employeeId: empId,
                                    rsvpStatus: "pending",
                                    attendanceStatus: "not_attended",
                                })),
                            },
                        }
                        : {}),
                },
                include: MEETING_INCLUDE,
            });
        });
        (0, socket_js_1.getIO)()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
            meetingId: created.id,
            title: created.title,
            startTime: created.startTime,
            timezone: tenantTimezone,
            meetingUrl: resolvedMeetingUrl,
        });
        // REM-011 (DEFECT-009): Record AuditLog entry on HR meeting creation
        await audit_service_js_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || null,
            action: "MEETING_CREATED",
            entityType: "Meeting",
            entityId: created.id,
            details: {
                title: created.title,
                startTime: created.startTime,
                organizerId,
                timezone: tenantTimezone,
                providerId: vcRecord?.providerId || null,
                videoMeetingId: vcRecord?.id || null,
            },
        }).catch(() => { });
        return res.status(201).json({
            ...formatMeetingRecord(created, tenantTimezone),
            videoConference: vcRecord || null,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const [existing, tenantTimezone] = await Promise.all([
            prisma_js_1.prisma.meeting.findFirst({
                where: { id: req.params.id, tenantId },
            }),
            (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId),
        ]);
        if (!existing)
            return res.status(404).json({ error: "Meeting not found." });
        const { title, description, typeId, roomId, meetingDate, startTime, endTime, organizerId, recurrence, recurrenceEndDate, agenda, status, } = req.body || {};
        const baseDate = meetingDate || (0, calendar_timezone_js_1.formatDateKeyInTimeZone)(new Date(existing.startTime), tenantTimezone);
        const startDt = startTime ? combineDateAndTime(baseDate, String(startTime), tenantTimezone) : undefined;
        const endDt = endTime ? combineDateAndTime(baseDate, String(endTime), tenantTimezone) : undefined;
        const updated = await prisma_js_1.prisma.meeting.update({
            where: { id: existing.id },
            data: {
                ...(title ? { title: String(title).trim() } : {}),
                ...(description !== undefined
                    ? { description: description ? String(description).trim() : null }
                    : {}),
                ...(typeId !== undefined ? { typeId: typeId || null } : {}),
                ...(roomId !== undefined ? { roomId: roomId || null } : {}),
                ...(organizerId ? { organizerId } : {}),
                ...(startDt ? { startTime: startDt } : {}),
                ...(endDt ? { endTime: endDt } : {}),
                ...(recurrence !== undefined ? { recurrence: String(recurrence).toLowerCase() } : {}),
                ...(recurrenceEndDate !== undefined
                    ? { recurrenceEndDate: recurrenceEndDate ? new Date(recurrenceEndDate) : null }
                    : {}),
                ...(agenda !== undefined ? { agenda: agenda ? String(agenda).trim() : null } : {}),
                ...(status ? { status: String(status).toLowerCase() } : {}),
            },
            include: MEETING_INCLUDE,
        });
        return res.json(formatMeetingRecord(updated, tenantTimezone));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.patch("/:id/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const [existing, tenantTimezone] = await Promise.all([
            prisma_js_1.prisma.meeting.findFirst({
                where: { id: req.params.id, tenantId },
            }),
            (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId),
        ]);
        if (!existing)
            return res.status(404).json({ error: "Meeting not found." });
        const nextStatus = String(req.body?.status || "scheduled").toLowerCase();
        const updated = await prisma_js_1.prisma.meeting.update({
            where: { id: existing.id },
            data: { status: nextStatus },
            include: MEETING_INCLUDE,
        });
        return res.json(formatMeetingRecord(updated, tenantTimezone));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.post("/:id/cancel", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const vcActor = req.vcActor || conferencing_rbac_service_js_1.ConferencingRbacService.extractActor(req);
        const cancelled = await meeting_service_js_1.MeetingService.updateMeetingStatus(tenantId, req.params.id, "cancelled");
        await conferencing_orchestrator_service_js_1.VideoConferenceOrchestrator.cancelMeeting(vcActor, req.params.id, {
            reason: req.body?.reason,
            notifyAttendees: req.body?.notifyAttendees !== false,
            additionalModulePermissions: ["hrm.meetings.manage"],
        }).catch(() => null);
        return res.json(cancelled);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting not found." });
        await prisma_js_1.prisma.meeting.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// Attendees CRUD
exports.hrMeetingsRouter.post("/:id/attendees", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const meeting = await prisma_js_1.prisma.meeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found." });
        const { employeeId, rsvpStatus, attendanceStatus, declineReason } = req.body || {};
        if (!employeeId)
            return res.status(400).json({ error: "Employee is required." });
        const created = await prisma_js_1.prisma.meetingAttendee.upsert({
            where: { meetingId_employeeId: { meetingId: meeting.id, employeeId } },
            create: {
                meetingId: meeting.id,
                employeeId,
                rsvpStatus: String(rsvpStatus || "pending").toLowerCase(),
                attendanceStatus: String(attendanceStatus || "not_attended").toLowerCase(),
                declineReason: declineReason ? String(declineReason).trim() : null,
                respondedAt: new Date(),
            },
            update: {
                rsvpStatus: String(rsvpStatus || "pending").toLowerCase(),
                attendanceStatus: String(attendanceStatus || "not_attended").toLowerCase(),
                declineReason: declineReason ? String(declineReason).trim() : null,
                respondedAt: new Date(),
            },
        });
        (0, socket_js_1.getIO)()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
            meetingId: meeting.id,
            title: meeting.title,
            startTime: meeting.startTime,
            meetingUrl: meeting.meetingUrl || `/hr/chat/calls?meeting=${meeting.id}`,
        });
        // REM-011 (DEFECT-009): Dispatch persistent Notification to invited attendee
        try {
            const emp = await prisma_js_1.prisma.employee.findFirst({
                where: { id: employeeId, tenantId },
                select: { userId: true },
            });
            if (emp?.userId) {
                await notification_service_js_1.NotificationService.createNotification({
                    tenantId,
                    userId: emp.userId,
                    title: "Meeting Invitation",
                    message: `You have been invited to meeting: ${meeting.title}`,
                    type: "meeting",
                    actionUrl: "/me/meetings",
                });
            }
        }
        catch (notifErr) {
            console.warn("[hrMeetingsRouter] Attendee notification warning:", notifErr?.message);
        }
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/:id/attendees/:attendeeId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const meeting = await prisma_js_1.prisma.meeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found." });
        const { rsvpStatus, attendanceStatus, declineReason } = req.body || {};
        const updated = await prisma_js_1.prisma.meetingAttendee.update({
            where: { id: req.params.attendeeId },
            data: {
                ...(rsvpStatus ? { rsvpStatus: String(rsvpStatus).toLowerCase() } : {}),
                ...(attendanceStatus
                    ? { attendanceStatus: String(attendanceStatus).toLowerCase() }
                    : {}),
                ...(declineReason !== undefined
                    ? { declineReason: declineReason ? String(declineReason).trim() : null }
                    : {}),
                respondedAt: new Date(),
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/:id/attendees/:attendeeId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const meeting = await prisma_js_1.prisma.meeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found." });
        await prisma_js_1.prisma.meetingAttendee.delete({ where: { id: req.params.attendeeId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// Minutes CRUD
exports.hrMeetingsRouter.post("/:id/minutes", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const meeting = await prisma_js_1.prisma.meeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found." });
        const { topic, type, content, recordedById, recordedDate, recordedTime } = req.body || {};
        if (!topic || !content) {
            return res.status(400).json({ error: "Topic and Content are required." });
        }
        let recordedByName = req.user?.email?.split("@")[0] || "HR Manager";
        let recordedByEmail = req.user?.email || "";
        let recordedByAvatar = null;
        if (recordedById) {
            const emp = await prisma_js_1.prisma.employee.findFirst({
                where: { id: recordedById, tenantId },
                select: {
                    firstName: true,
                    lastName: true,
                    email: true,
                    user: { select: { profile: { select: { avatarUrl: true } } } },
                },
            });
            if (emp) {
                recordedByName = `${emp.firstName} ${emp.lastName}`.trim();
                recordedByEmail = emp.email || "";
                recordedByAvatar = resolveEmployeeAvatar(emp);
            }
        }
        const recordedAt = recordedDate
            ? combineDateAndTime(recordedDate, String(recordedTime || "10:00"))
            : new Date();
        const created = await prisma_js_1.prisma.meetingMinute.create({
            data: {
                tenantId,
                meetingId: meeting.id,
                topic: String(topic).trim(),
                type: String(type || "discussion").toLowerCase(),
                content: String(content).trim(),
                recordedById: recordedById || null,
                recordedByName,
                recordedByEmail,
                recordedByAvatar,
                recordedAt,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.put("/:id/minutes/:minuteId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingMinute.findFirst({
            where: { id: req.params.minuteId, meetingId: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting minute not found." });
        const { topic, type, content, recordedById, recordedDate, recordedTime } = req.body || {};
        let recorderUpdate = {};
        if (recordedById) {
            const emp = await prisma_js_1.prisma.employee.findFirst({
                where: { id: recordedById, tenantId },
                select: {
                    firstName: true,
                    lastName: true,
                    email: true,
                    user: { select: { profile: { select: { avatarUrl: true } } } },
                },
            });
            if (emp) {
                recorderUpdate = {
                    recordedById,
                    recordedByName: `${emp.firstName} ${emp.lastName}`.trim(),
                    recordedByEmail: emp.email || "",
                    recordedByAvatar: emp.user?.profile?.avatarUrl || null,
                };
            }
        }
        const updated = await prisma_js_1.prisma.meetingMinute.update({
            where: { id: existing.id },
            data: {
                ...(topic ? { topic: String(topic).trim() } : {}),
                ...(type ? { type: String(type).toLowerCase() } : {}),
                ...(content ? { content: String(content).trim() } : {}),
                ...(recordedDate
                    ? { recordedAt: combineDateAndTime(recordedDate, String(recordedTime || "10:00")) }
                    : {}),
                ...recorderUpdate,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrMeetingsRouter.delete("/:id/minutes/:minuteId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.meetingMinute.findFirst({
            where: { id: req.params.minuteId, meetingId: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Meeting minute not found." });
        await prisma_js_1.prisma.meetingMinute.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// Registered before `/:id` so `/api/hr-meetings/webhooks/*` does not collide with `:id` lookups
exports.hrMeetingsRouter.use("/webhooks", zoom_webhook_routes_js_1.zoomWebhookAdminRouter);
exports.hrMeetingsRouter.get("/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const [tenantTimezone, meeting] = await Promise.all([
            (0, calendar_feed_helpers_js_1.resolveTenantTimezone)(prisma_js_1.prisma, tenantId),
            prisma_js_1.prisma.meeting.findFirst({
                where: { id: req.params.id, tenantId },
                include: MEETING_INCLUDE,
            }),
        ]);
        if (!meeting)
            return res.status(404).json({ error: "Meeting not found" });
        if (!(0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.meetings.manage"], ["manager"])) {
            const callerEmp = await prisma_js_1.prisma.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true },
            });
            const isParticipant = Boolean(callerEmp) &&
                (meeting.organizerId === callerEmp.id ||
                    (meeting.attendees || []).some((a) => a.employeeId === callerEmp.id));
            if (!isParticipant) {
                return res.status(403).json({ error: "Access denied: you are not a participant of this meeting." });
            }
        }
        return res.json(formatMeetingRecord(meeting, tenantTimezone));
    }
    catch (err) {
        return res.status(404).json({ error: err.message });
    }
});
