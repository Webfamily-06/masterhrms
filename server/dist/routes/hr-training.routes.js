"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrTrainingRouter = void 0;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const hr_rbac_middleware_js_1 = require("../middleware/hr-rbac.middleware.js");
const training_service_js_1 = require("../services/training.service.js");
const tenant_context_js_1 = require("../context/tenant-context.js");
const mail_delivery_service_js_1 = require("../services/email/mail-delivery.service.js");
const mail_hybrid_types_js_1 = require("../services/email/mail-hybrid.types.js");
const alumni_lms_routes_js_1 = require("./alumni-lms.routes.js");
const pdfkit_1 = __importDefault(require("pdfkit"));
const pagination_js_1 = require("../lib/pagination.js");
exports.hrTrainingRouter = (0, express_1.Router)();
const TRAINING_MANAGER_ROLES = ["manager", "trainer"];
// DEFECT-041 / M-P0-02: Enforce HR/Admin/Manager RBAC on training administration endpoints while allowing employee self-registration, task completion, feedback, and own progress updates
exports.hrTrainingRouter.use(auth_js_1.requireAuth, tenant_context_middleware_js_1.resolveTenantContext, (0, hr_rbac_middleware_js_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.training.manage", "training.manage"],
    allowedRoles: TRAINING_MANAGER_ROLES,
    allowSelfService: [
        { method: "POST", pattern: /^\/sessions\/[^/]+\/register\/?$/i },
        { method: "PATCH", pattern: /^\/employee-trainings\/[^/]+\/progress\/?$/i },
        { method: "PATCH", pattern: /^\/tasks\/[^/]+\/complete\/?$/i },
        { method: "POST", pattern: /^\/tasks\/[^/]+\/feedbacks\/?$/i },
    ],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to manage training programs and sessions.",
}));
exports.hrTrainingRouter.use("/lms", alumni_lms_routes_js_1.hrLmsRouter);
// Overview
exports.hrTrainingRouter.get("/overview", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const overview = await training_service_js_1.TrainingService.getOverview(tenantId);
        return res.json(overview);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load training overview" });
    }
});
// Meta Dropdowns (Branches, Departments, Types, Trainers, Courses, Employees)
exports.hrTrainingRouter.get("/meta", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const [branches, departments, types, trainers, courses, employees] = await Promise.all([
            db.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" },
                take: 500,
            }),
            db.department.findMany({ where: { tenantId }, select: { id: true, name: true, branchId: true }, orderBy: { name: "asc" },
                take: 500,
            }),
            db.trainingTypeMaster.findMany({ where: { tenantId }, orderBy: { name: "asc" },
                take: 500,
            }),
            db.trainer.findMany({ where: { tenantId }, orderBy: { name: "asc" },
                take: 500,
            }),
            db.trainingCourse.findMany({ where: { tenantId }, select: { id: true, title: true, category: true }, orderBy: { title: "asc" },
                take: 500,
            }),
            db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true, employeeCode: true, departmentId: true, branchId: true }, orderBy: { firstName: "asc" },
                take: 500,
            }),
        ]);
        return res.json({ branches, departments, types, trainers, courses, employees });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ─── TRAINING TYPES ───────────────────────────────────────────
function parseDepartmentIds(raw, fallbackId) {
    if (Array.isArray(raw)) {
        return raw.map((x) => String(x)).filter(Boolean);
    }
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed))
                return parsed.map((x) => String(x)).filter(Boolean);
        }
        catch { }
    }
    return fallbackId ? [fallbackId] : [];
}
exports.hrTrainingRouter.get("/types", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { branchId, departmentId, search } = req.query;
        const [types, allDepts, allBranches] = await Promise.all([
            db.trainingTypeMaster.findMany({
                where: { tenantId },
                include: {
                    branch: { select: { id: true, name: true } },
                    department: { select: { id: true, name: true, branchId: true } },
                    _count: { select: { courses: true, sessions: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 500,
            }),
            db.department.findMany({
                where: { tenantId },
                select: { id: true, name: true, branchId: true },
                take: 500,
            }),
            db.branch.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                take: 500,
            }),
        ]);
        const branchMap = new Map(allBranches.map((b) => [b.id, b.name]));
        const deptMap = new Map(allDepts.map((d) => [
            d.id,
            { id: d.id, name: d.name, branchId: d.branchId, branchName: d.branchId ? branchMap.get(d.branchId) || "" : "" },
        ]));
        let formatted = types.map((t) => {
            const deptIds = parseDepartmentIds(t.departmentIds, t.departmentId);
            const departments = deptIds
                .map((id) => deptMap.get(id))
                .filter(Boolean)
                .map((d) => ({
                id: d.id,
                name: d.name,
                branchId: d.branchId,
                branchName: d.branchName || t.branch?.name || "",
            }));
            return {
                id: t.id,
                name: t.name,
                description: t.description || "",
                isActive: t.isActive,
                branchId: t.branchId,
                branch: t.branch || null,
                departmentId: t.departmentId,
                departmentIds: deptIds,
                departments,
                programsCount: t._count?.courses ?? 0,
                sessionsCount: t._count?.sessions ?? 0,
                createdAt: t.createdAt,
                updatedAt: t.updatedAt,
            };
        });
        if (branchId && branchId !== "all") {
            formatted = formatted.filter((t) => t.branchId === String(branchId));
        }
        if (departmentId && departmentId !== "all") {
            const dId = String(departmentId);
            formatted = formatted.filter((t) => t.departmentIds.includes(dId));
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            formatted = formatted.filter((t) => t.name.toLowerCase().includes(q) ||
                t.description.toLowerCase().includes(q) ||
                (t.branch?.name || "").toLowerCase().includes(q) ||
                t.departments.some((d) => d.name.toLowerCase().includes(q)));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/types", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { name, description, branchId, departmentId, departmentIds } = req.body || {};
        if (!name?.trim()) {
            return res.status(400).json({ error: "Training type name is required." });
        }
        const resolvedDeptIds = parseDepartmentIds(departmentIds, departmentId);
        const created = await db.trainingTypeMaster.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                branchId: branchId || null,
                departmentId: resolvedDeptIds[0] || null,
                departmentIds: resolvedDeptIds,
                isActive: true,
            },
            include: {
                branch: { select: { id: true, name: true } },
                _count: { select: { courses: true } },
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/types/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training type not found." });
        const { name, description, branchId, departmentId, departmentIds } = req.body || {};
        const deptIdsUpdate = departmentIds !== undefined
            ? parseDepartmentIds(departmentIds)
            : departmentId !== undefined
                ? parseDepartmentIds(undefined, departmentId)
                : undefined;
        const updated = await db.trainingTypeMaster.update({
            where: { id: existing.id },
            data: {
                ...(name ? { name: String(name).trim() } : {}),
                ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
                ...(branchId !== undefined ? { branchId: branchId || null } : {}),
                ...(deptIdsUpdate !== undefined
                    ? { departmentIds: deptIdsUpdate, departmentId: deptIdsUpdate[0] || null }
                    : {}),
            },
            include: {
                branch: { select: { id: true, name: true } },
                _count: { select: { courses: true } },
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.patch("/types/:id/departments", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training type not found." });
        const deptIds = parseDepartmentIds(req.body?.departmentIds);
        const updated = await db.trainingTypeMaster.update({
            where: { id: existing.id },
            data: {
                departmentIds: deptIds,
                departmentId: deptIds[0] || null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/types/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingTypeMaster.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training type not found." });
        await db.trainingTypeMaster.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── TRAINERS ─────────────────────────────────────────────────
exports.hrTrainingRouter.get("/trainers", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const trainers = await training_service_js_1.TrainingService.listTrainers(tenantId, {
            branchId: req.query.branchId,
            departmentId: req.query.departmentId,
            trainerType: req.query.trainerType,
            search: req.query.search,
        });
        return res.json(trainers);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.get("/trainers/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const trainer = await training_service_js_1.TrainingService.getTrainer(tenantId, req.params.id);
        if (!trainer)
            return res.status(404).json({ error: "Trainer not found" });
        return res.json(trainer);
    }
    catch (err) {
        return res.status(404).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/trainers", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const trainer = await training_service_js_1.TrainingService.createTrainer(tenantId, actorId, req.body);
        return res.status(201).json(trainer);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/trainers/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const trainer = await training_service_js_1.TrainingService.updateTrainer(tenantId, actorId, req.params.id, req.body);
        return res.json(trainer);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/trainers/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        await training_service_js_1.TrainingService.deleteTrainer(tenantId, req.params.id);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── TRAINING SESSIONS / LIST ─────────────────────────────────
function normalizeSessionStatus(raw) {
    const s = String(raw || "scheduled").toLowerCase().trim();
    if (s === "in_progress" || s === "in progress" || s === "ongoing")
        return "in_progress";
    if (s === "completed")
        return "completed";
    if (s === "cancelled" || s === "canceled")
        return "cancelled";
    return "scheduled";
}
function parseJsonStringArray(raw) {
    if (Array.isArray(raw))
        return raw.map((x) => String(x)).filter(Boolean);
    if (typeof raw === "string") {
        try {
            const p = JSON.parse(raw);
            if (Array.isArray(p))
                return p.map((x) => String(x)).filter(Boolean);
        }
        catch { }
    }
    return [];
}
async function syncTrainingSessionToCalendar(tenantId, actorUserId, session, programTitle, trainerEmployeeIds, attendeeEmployeeIds) {
    try {
        const db = (0, tenant_context_js_1.getTenantDb)();
        const allEmpIds = Array.from(new Set([...trainerEmployeeIds, ...attendeeEmployeeIds].filter(Boolean)));
        const employees = allEmpIds.length
            ? await db.employee.findMany({
                where: { tenantId, id: { in: allEmpIds } },
                select: { id: true, userId: true },
                take: 500,
            })
            : [];
        const participantUserIds = Array.from(new Set(employees.map((e) => e.userId).filter((uid) => Boolean(uid))));
        const ownerUserId = actorUserId || participantUserIds[0];
        if (!ownerUserId)
            return;
        const eventTitle = session.title
            ? `${session.title} — ${programTitle}`
            : `Training: ${programTitle}`;
        const eventStatus = session.status === "cancelled" ? "cancelled" : "confirmed";
        const startDt = new Date(session.startDate);
        const endDt = new Date(session.endDate || session.startDate);
        let eventId = session.calendarEventId;
        if (eventId) {
            const existingEv = await db.calendarEvent.findUnique({ where: { id: eventId } });
            if (existingEv) {
                await db.calendarEvent.update({
                    where: { id: eventId },
                    data: {
                        title: eventTitle,
                        description: session.notes || session.description || `Training session for ${programTitle}`,
                        startDate: startDt,
                        endDate: endDt,
                        allDay: true,
                        category: "training",
                        location: session.location || null,
                        meetingLink: session.meetingLink || null,
                        status: eventStatus,
                        visibility: "team",
                    },
                });
            }
            else {
                eventId = null;
            }
        }
        if (!eventId) {
            const createdEv = await db.calendarEvent.create({
                data: {
                    tenantId,
                    userId: ownerUserId,
                    title: eventTitle,
                    description: session.notes || session.description || `Training session for ${programTitle}`,
                    startDate: startDt,
                    endDate: endDt,
                    allDay: true,
                    category: "training",
                    location: session.location || null,
                    meetingLink: session.meetingLink || null,
                    status: eventStatus,
                    visibility: "team",
                },
            });
            eventId = createdEv.id;
            await db.trainingSession.update({
                where: { id: session.id },
                data: { calendarEventId: eventId },
            });
        }
        // Sync CalendarEventShare for all trainers & attending employees so it shows on both Employee & Trainer calendars
        const recipientIds = participantUserIds.filter((uid) => uid !== ownerUserId);
        for (const recipientId of recipientIds) {
            await db.calendarEventShare.upsert({
                where: { eventId_recipientId: { eventId, recipientId } },
                update: { permission: "view" },
                create: {
                    eventId,
                    recipientId,
                    permission: "view",
                    rsvpStatus: "accepted",
                    sharedBy: ownerUserId,
                },
            });
        }
    }
    catch (err) {
        console.warn("[hr-training] Calendar sync warning:", err?.message || err);
    }
}
exports.hrTrainingRouter.get("/sessions", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { courseId, locationType, status, dateFrom, dateTo, search } = req.query;
        const [sessions, allEmployees] = await Promise.all([
            db.trainingSession.findMany({
                where: {
                    tenantId,
                    ...(courseId && courseId !== "all" ? { courseId: String(courseId) } : {}),
                },
                include: {
                    course: {
                        select: {
                            id: true,
                            title: true,
                            durationHours: true,
                            cost: true,
                            capacity: true,
                            trainingType: { select: { id: true, name: true } },
                        },
                    },
                    attendances: { select: { id: true, employeeId: true, status: true } },
                },
                orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
                take: 500,
            }),
            db.employee.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    user: { select: { profile: { select: { avatarUrl: true } } } },
                },
                take: 500,
            }),
        ]);
        const empMap = new Map(allEmployees.map((e) => [
            e.id,
            {
                id: e.id,
                firstName: e.firstName,
                lastName: e.lastName,
                email: e.email,
                avatarUrl: e.user?.profile?.avatarUrl || null,
            },
        ]));
        let formatted = sessions.map((s) => {
            const tIds = parseJsonStringArray(s.trainerIds);
            const trainers = tIds.map((id) => empMap.get(id)).filter(Boolean);
            const startStr = new Date(s.startDate).toISOString().split("T")[0];
            const endStr = new Date(s.endDate).toISOString().split("T")[0];
            return {
                id: s.id,
                courseId: s.courseId,
                course: s.course
                    ? {
                        id: s.course.id,
                        title: s.course.title,
                        name: s.course.title,
                        durationHours: Number(s.course.durationHours || 0),
                        cost: Number(s.course.cost || 0),
                        capacity: Number(s.course.capacity || 20),
                    }
                    : null,
                title: s.title,
                sessionName: s.title,
                startDate: startStr,
                endDate: endStr,
                location: s.location || "",
                locationType: (s.locationType || "physical").toLowerCase() === "virtual" ? "virtual" : "physical",
                meetingLink: s.meetingLink || "",
                notes: s.notes || s.description || "",
                status: normalizeSessionStatus(s.status),
                trainerIds: tIds,
                trainers,
                isRecurring: Boolean(s.isRecurring),
                createdByName: s.createdByName || "Company",
                attendanceCount: s.attendances.length,
                createdAt: s.createdAt,
            };
        });
        if (locationType && locationType !== "all") {
            formatted = formatted.filter((s) => s.locationType === String(locationType).toLowerCase());
        }
        if (status && status !== "all") {
            formatted = formatted.filter((s) => s.status === normalizeSessionStatus(String(status)));
        }
        if (dateFrom) {
            formatted = formatted.filter((s) => s.startDate >= String(dateFrom));
        }
        if (dateTo) {
            formatted = formatted.filter((s) => s.startDate <= String(dateTo));
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            formatted = formatted.filter((s) => s.title.toLowerCase().includes(q) ||
                (s.course?.title || "").toLowerCase().includes(q) ||
                s.location.toLowerCase().includes(q));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.get("/sessions/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const session = await db.trainingSession.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                course: {
                    select: {
                        id: true,
                        title: true,
                        durationHours: true,
                        cost: true,
                        capacity: true,
                    },
                },
                attendances: {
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
                    orderBy: { registeredAt: "asc" },
                },
            },
        });
        if (!session)
            return res.status(404).json({ error: "Session not found" });
        const tIds = parseJsonStringArray(session.trainerIds);
        const trainerEmps = tIds.length
            ? await db.employee.findMany({
                where: { tenantId, id: { in: tIds } },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    user: { select: { profile: { select: { avatarUrl: true } } } },
                },
                take: 500,
            })
            : [];
        const trainers = trainerEmps.map((e) => ({
            id: e.id,
            firstName: e.firstName,
            lastName: e.lastName,
            email: e.email,
            avatarUrl: e.user?.profile?.avatarUrl || null,
        }));
        return res.json({
            id: session.id,
            courseId: session.courseId,
            course: session.course
                ? {
                    id: session.course.id,
                    title: session.course.title,
                    name: session.course.title,
                    durationHours: Number(session.course.durationHours || 0),
                    cost: Number(session.course.cost || 0),
                    capacity: Number(session.course.capacity || 20),
                }
                : null,
            title: session.title,
            sessionName: session.title,
            startDate: new Date(session.startDate).toISOString().split("T")[0],
            endDate: new Date(session.endDate).toISOString().split("T")[0],
            location: session.location || "",
            locationType: (session.locationType || "physical").toLowerCase() === "virtual" ? "virtual" : "physical",
            meetingLink: session.meetingLink || "",
            notes: session.notes || session.description || "",
            status: normalizeSessionStatus(session.status),
            trainerIds: tIds,
            trainers,
            isRecurring: Boolean(session.isRecurring),
            createdByName: session.createdByName || "Company",
            attendances: session.attendances.map((a) => ({
                id: a.id,
                employeeId: a.employeeId,
                status: String(a.status || "absent").toLowerCase() === "present" || String(a.status || "").toLowerCase() === "attended"
                    ? "present"
                    : "absent",
                notes: a.feedback || "",
                employee: a.employee
                    ? {
                        id: a.employee.id,
                        firstName: a.employee.firstName,
                        lastName: a.employee.lastName,
                        email: a.employee.email,
                        avatarUrl: a.employee.user?.profile?.avatarUrl || null,
                    }
                    : null,
            })),
        });
    }
    catch (err) {
        return res.status(404).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/sessions", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "";
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { courseId, sessionName, title, startDate, endDate, locationType, location, meetingLink, status, notes, trainerIds, isRecurring, } = req.body || {};
        if (!courseId || !startDate || !endDate) {
            return res.status(400).json({ error: "Training Program, Start Date, and End Date are required." });
        }
        const course = await db.trainingCourse.findFirst({
            where: { id: courseId, tenantId },
            select: { id: true, title: true, capacity: true, trainingTypeId: true },
        });
        if (!course)
            return res.status(404).json({ error: "Training program not found." });
        const resolvedTrainerIds = parseJsonStringArray(trainerIds);
        let trainerNames = "Internal Trainer";
        if (resolvedTrainerIds.length > 0) {
            const tEmps = await db.employee.findMany({
                where: { tenantId, id: { in: resolvedTrainerIds } },
                select: { firstName: true, lastName: true },
                take: 500,
            });
            if (tEmps.length > 0) {
                trainerNames = tEmps.map((e) => `${e.firstName} ${e.lastName}`.trim()).join(", ").slice(0, 145);
            }
        }
        const created = await db.trainingSession.create({
            data: {
                tenantId,
                courseId: course.id,
                trainingTypeId: course.trainingTypeId || null,
                sessionCode: `SES-${Date.now().toString(36).toUpperCase()}`,
                title: String(sessionName || title || course.title).trim(),
                trainer: trainerNames,
                startDate: new Date(startDate),
                endDate: new Date(endDate),
                location: location ? String(location).trim() : null,
                locationType: String(locationType || "physical").toLowerCase(),
                meetingLink: meetingLink ? String(meetingLink).trim() : null,
                notes: notes ? String(notes).trim() : null,
                description: notes ? String(notes).trim() : null,
                trainerIds: resolvedTrainerIds,
                isRecurring: Boolean(isRecurring),
                capacity: course.capacity || 20,
                status: normalizeSessionStatus(status || "scheduled"),
                createdByName: req.user?.email ? req.user.email.split("@")[0] : "Company",
            },
        });
        // Also pull currently enrolled employees for this program so they get the session on their Calendar
        const enrolled = await db.courseEnrollment.findMany({
            where: { tenantId, courseId: course.id },
            select: { employeeId: true },
            take: 500,
        });
        await syncTrainingSessionToCalendar(tenantId, actorId, created, course.title, resolvedTrainerIds, enrolled.map((e) => e.employeeId));
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/sessions/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "";
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingSession.findFirst({
            where: { id: req.params.id, tenantId },
            include: { course: { select: { title: true } }, attendances: { select: { employeeId: true } } },
        });
        if (!existing)
            return res.status(404).json({ error: "Training session not found." });
        const { courseId, sessionName, title, startDate, endDate, locationType, location, meetingLink, status, notes, trainerIds, isRecurring, } = req.body || {};
        const resolvedTrainerIds = trainerIds !== undefined ? parseJsonStringArray(trainerIds) : parseJsonStringArray(existing.trainerIds);
        let trainerNames = existing.trainer;
        if (trainerIds !== undefined && resolvedTrainerIds.length > 0) {
            const tEmps = await db.employee.findMany({
                where: { tenantId, id: { in: resolvedTrainerIds } },
                select: { firstName: true, lastName: true },
                take: 500,
            });
            if (tEmps.length > 0) {
                trainerNames = tEmps.map((e) => `${e.firstName} ${e.lastName}`.trim()).join(", ").slice(0, 145);
            }
        }
        const updated = await db.trainingSession.update({
            where: { id: existing.id },
            data: {
                ...(courseId ? { courseId } : {}),
                ...(sessionName || title ? { title: String(sessionName || title).trim() } : {}),
                ...(startDate ? { startDate: new Date(startDate) } : {}),
                ...(endDate ? { endDate: new Date(endDate) } : {}),
                ...(locationType ? { locationType: String(locationType).toLowerCase() } : {}),
                ...(location !== undefined ? { location: location ? String(location).trim() : null } : {}),
                ...(meetingLink !== undefined ? { meetingLink: meetingLink ? String(meetingLink).trim() : null } : {}),
                ...(status ? { status: normalizeSessionStatus(status) } : {}),
                ...(notes !== undefined ? { notes: notes ? String(notes).trim() : null, description: notes ? String(notes).trim() : null } : {}),
                ...(trainerIds !== undefined ? { trainerIds: resolvedTrainerIds, trainer: trainerNames } : {}),
                ...(isRecurring !== undefined ? { isRecurring: Boolean(isRecurring) } : {}),
            },
            include: { course: { select: { title: true } } },
        });
        const enrolled = await db.courseEnrollment.findMany({
            where: { tenantId, courseId: updated.courseId },
            select: { employeeId: true },
            take: 500,
        });
        const attendeeIds = Array.from(new Set([...existing.attendances.map((a) => a.employeeId), ...enrolled.map((e) => e.employeeId)]));
        await syncTrainingSessionToCalendar(tenantId, actorId, updated, updated.course?.title || "Training Session", resolvedTrainerIds, attendeeIds);
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/sessions/:id/attendance", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "";
        const db = (0, tenant_context_js_1.getTenantDb)();
        const session = await db.trainingSession.findFirst({
            where: { id: req.params.id, tenantId },
            include: { course: { select: { title: true } } },
        });
        if (!session)
            return res.status(404).json({ error: "Training session not found." });
        const records = Array.isArray(req.body?.records)
            ? req.body.records
            : [];
        for (const rec of records) {
            if (!rec.employeeId)
                continue;
            const normalized = String(rec.status || "absent").toLowerCase() === "present" ? "present" : "absent";
            await db.sessionAttendance.upsert({
                where: {
                    tenantId_sessionId_employeeId: {
                        tenantId,
                        sessionId: session.id,
                        employeeId: rec.employeeId,
                    },
                },
                update: {
                    status: normalized,
                    feedback: rec.notes?.trim() || null,
                    attendedAt: normalized === "present" ? new Date() : null,
                },
                create: {
                    tenantId,
                    sessionId: session.id,
                    employeeId: rec.employeeId,
                    status: normalized,
                    feedback: rec.notes?.trim() || null,
                    attendedAt: normalized === "present" ? new Date() : null,
                },
            });
        }
        // Re-sync Calendar so newly added employees see this Training Session on their Calendar
        const allAttendances = await db.sessionAttendance.findMany({
            where: { tenantId, sessionId: session.id },
            select: { employeeId: true },
            take: 500,
        });
        await syncTrainingSessionToCalendar(tenantId, actorId, session, session.course?.title || "Training Session", parseJsonStringArray(session.trainerIds), allAttendances.map((a) => a.employeeId));
        return res.json({ success: true, count: records.length });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/sessions/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingSession.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training session not found." });
        if (existing.calendarEventId) {
            await db.calendarEvent.deleteMany({ where: { id: existing.calendarEventId, tenantId } });
        }
        await db.trainingSession.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── TASKS WITHIN A TRAINING ──────────────────────────────────
exports.hrTrainingRouter.get("/sessions/:id/tasks", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const tasks = await training_service_js_1.TrainingService.listTasks(tenantId, req.params.id, req.query.search);
        return res.json(tasks);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/sessions/:id/tasks", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const task = await training_service_js_1.TrainingService.createTask(tenantId, actorId, req.params.id, req.body);
        return res.status(201).json(task);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/tasks/:taskId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const updated = await training_service_js_1.TrainingService.updateTask(tenantId, req.params.taskId, req.body);
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.patch("/tasks/:taskId/complete", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const completed = await training_service_js_1.TrainingService.markTaskComplete(tenantId, req.params.taskId);
        return res.json(completed);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/tasks/:taskId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        await training_service_js_1.TrainingService.deleteTask(tenantId, req.params.taskId);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── TASK FEEDBACKS ───────────────────────────────────────────
exports.hrTrainingRouter.get("/tasks/:taskId/feedbacks", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const feedbacks = await training_service_js_1.TrainingService.listFeedbacks(tenantId, req.params.taskId, req.query.search);
        return res.json(feedbacks);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/tasks/:taskId/feedbacks", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const feedback = await training_service_js_1.TrainingService.createFeedback(tenantId, req.params.taskId, {
            ...req.body,
            userId: req.user?.userId,
            userName: req.user?.email || "HR Reviewer",
        });
        return res.status(201).json(feedback);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/feedbacks/:feedbackId", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        await training_service_js_1.TrainingService.deleteFeedback(tenantId, req.params.feedbackId);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── ATTENDANCE & REGISTRATION ────────────────────────────────
exports.hrTrainingRouter.post("/sessions/:id/register", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const reg = await training_service_js_1.TrainingService.registerSession(tenantId, req.params.id, req.body.employeeId);
        return res.status(201).json(reg);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/sessions/:id/attendance", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        let attendance = await db.sessionAttendance.findFirst({
            where: { tenantId, sessionId: req.params.id, employeeId: req.body.employeeId },
        });
        if (!attendance) {
            attendance = await db.sessionAttendance.create({
                data: {
                    tenantId,
                    sessionId: req.params.id,
                    employeeId: req.body.employeeId,
                    status: req.body.status || "attended",
                },
            });
        }
        const result = await training_service_js_1.TrainingService.markSessionAttendance(tenantId, attendance.id, req.body.status, req.body.feedback, req.body.rating);
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── PROGRAMS / COURSES ───────────────────────────────────────
function normalizeProgramStatus(raw) {
    const s = String(raw || "draft").toLowerCase().trim();
    if (s === "active" || s === "published")
        return "active";
    if (s === "completed")
        return "completed";
    if (s === "cancelled" || s === "canceled")
        return "cancelled";
    return "draft";
}
function formatProgramRecord(p) {
    const sessions = Array.isArray(p.sessions) ? p.sessions : [];
    const enrollments = Array.isArray(p.enrollments) ? p.enrollments : [];
    const totalSessions = sessions.length;
    const completedSessions = sessions.filter((s) => String(s.status || "").toLowerCase() === "completed").length;
    const totalEmployees = enrollments.length;
    const completedTrainings = enrollments.filter((e) => String(e.status || "").toLowerCase() === "completed" || Number(e.progress || 0) >= 100).length;
    return {
        id: p.id,
        tenantId: p.tenantId,
        trainingTypeId: p.trainingTypeId || null,
        trainingType: p.trainingType
            ? { id: p.trainingType.id, name: p.trainingType.name }
            : p.category
                ? { id: p.trainingTypeId || "", name: p.category }
                : null,
        name: p.title,
        title: p.title,
        slug: p.slug,
        category: p.trainingType?.name || p.category || "General",
        instructor: p.instructor,
        durationHours: Number(p.durationHours || 0),
        cost: p.cost !== null && p.cost !== undefined ? Number(p.cost) : 0,
        capacity: p.capacity !== null && p.capacity !== undefined ? Number(p.capacity) : 20,
        isMandatory: Boolean(p.isMandatory),
        allowSelfEnrollment: Boolean(p.allowSelfEnrollment),
        passingScore: p.passingScore,
        description: p.description || "",
        prerequisites: p.prerequisites || "",
        materialsUrl: p.materialsUrl || "",
        materialsName: p.materialsName || "",
        bannerUrl: p.bannerUrl || "",
        status: normalizeProgramStatus(p.status),
        totalSessions,
        completedSessions,
        totalEmployees,
        completedTrainings,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
    };
}
exports.hrTrainingRouter.get("/programs", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { trainingTypeId, status, search } = req.query;
        const programs = await db.trainingCourse.findMany({
            where: {
                tenantId,
                ...(trainingTypeId && trainingTypeId !== "all" ? { trainingTypeId: String(trainingTypeId) } : {}),
            },
            include: {
                trainingType: { select: { id: true, name: true } },
                sessions: { select: { id: true, status: true } },
                enrollments: { select: { id: true, status: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 500,
        });
        let formatted = programs.map(formatProgramRecord);
        if (status && status !== "all") {
            const target = normalizeProgramStatus(String(status));
            formatted = formatted.filter((p) => p.status === target);
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            formatted = formatted.filter((p) => p.name.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q) ||
                p.description.toLowerCase().includes(q));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.get("/programs/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const program = await db.trainingCourse.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                trainingType: { select: { id: true, name: true } },
                sessions: { orderBy: { startDate: "desc" } },
                enrollments: {
                    include: {
                        employee: { select: { id: true, firstName: true, lastName: true, email: true } },
                    },
                    orderBy: { createdAt: "desc" },
                },
            },
        });
        if (!program)
            return res.status(404).json({ error: "Program not found" });
        return res.json({
            ...formatProgramRecord(program),
            sessions: program.sessions,
            enrollments: program.enrollments,
        });
    }
    catch (err) {
        return res.status(404).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/programs", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { name, title, trainingTypeId, description, durationHours, cost, capacity, status, materialsUrl, materialsName, prerequisites, isMandatory, allowSelfEnrollment, } = req.body || {};
        const programTitle = String(name || title || "").trim();
        if (!programTitle) {
            return res.status(400).json({ error: "Program name is required." });
        }
        let categoryName = "General";
        if (trainingTypeId) {
            const tt = await db.trainingTypeMaster.findFirst({
                where: { id: trainingTypeId, tenantId },
                select: { name: true },
            });
            if (tt)
                categoryName = tt.name;
        }
        const baseSlug = programTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 140);
        const uniqueSlug = `${baseSlug || "program"}-${Date.now().toString(36)}`;
        const created = await db.trainingCourse.create({
            data: {
                tenantId,
                trainingTypeId: trainingTypeId || null,
                title: programTitle,
                slug: uniqueSlug,
                category: categoryName,
                durationHours: durationHours !== undefined && durationHours !== "" ? Number(durationHours) : 0,
                cost: cost !== undefined && cost !== "" ? Number(cost) : 0,
                capacity: capacity !== undefined && capacity !== "" ? Number(capacity) : 20,
                status: normalizeProgramStatus(status || "draft"),
                description: description ? String(description).trim() : null,
                prerequisites: prerequisites ? String(prerequisites).trim() : null,
                materialsUrl: materialsUrl ? String(materialsUrl).trim() : null,
                materialsName: materialsName ? String(materialsName).trim() : null,
                isMandatory: Boolean(isMandatory),
                allowSelfEnrollment: Boolean(allowSelfEnrollment),
            },
            include: {
                trainingType: { select: { id: true, name: true } },
                sessions: { select: { id: true, status: true } },
                enrollments: { select: { id: true, status: true } },
            },
        });
        return res.status(201).json(formatProgramRecord(created));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.put("/programs/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingCourse.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training program not found." });
        const { name, title, trainingTypeId, description, durationHours, cost, capacity, status, materialsUrl, materialsName, prerequisites, isMandatory, allowSelfEnrollment, } = req.body || {};
        let categoryName = existing.category;
        if (trainingTypeId) {
            const tt = await db.trainingTypeMaster.findFirst({
                where: { id: trainingTypeId, tenantId },
                select: { name: true },
            });
            if (tt)
                categoryName = tt.name;
        }
        const updated = await db.trainingCourse.update({
            where: { id: existing.id },
            data: {
                ...(name || title ? { title: String(name || title).trim() } : {}),
                ...(trainingTypeId !== undefined ? { trainingTypeId: trainingTypeId || null, category: categoryName } : {}),
                ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
                ...(prerequisites !== undefined ? { prerequisites: prerequisites ? String(prerequisites).trim() : null } : {}),
                ...(durationHours !== undefined && durationHours !== "" ? { durationHours: Number(durationHours) } : {}),
                ...(cost !== undefined && cost !== "" ? { cost: Number(cost) } : {}),
                ...(capacity !== undefined && capacity !== "" ? { capacity: Number(capacity) } : {}),
                ...(status ? { status: normalizeProgramStatus(status) } : {}),
                ...(materialsUrl !== undefined ? { materialsUrl: materialsUrl ? String(materialsUrl).trim() : null } : {}),
                ...(materialsName !== undefined ? { materialsName: materialsName ? String(materialsName).trim() : null } : {}),
                ...(isMandatory !== undefined ? { isMandatory: Boolean(isMandatory) } : {}),
                ...(allowSelfEnrollment !== undefined ? { allowSelfEnrollment: Boolean(allowSelfEnrollment) } : {}),
            },
            include: {
                trainingType: { select: { id: true, name: true } },
                sessions: { select: { id: true, status: true } },
                enrollments: { select: { id: true, status: true } },
            },
        });
        return res.json(formatProgramRecord(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.patch("/programs/:id/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingCourse.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training program not found." });
        const updated = await db.trainingCourse.update({
            where: { id: existing.id },
            data: { status: normalizeProgramStatus(req.body?.status) },
            include: {
                trainingType: { select: { id: true, name: true } },
                sessions: { select: { id: true, status: true } },
                enrollments: { select: { id: true, status: true } },
            },
        });
        return res.json(formatProgramRecord(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.delete("/programs/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.trainingCourse.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training program not found." });
        await db.trainingCourse.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// ─── EMPLOYEE TRAININGS (ENROLLMENTS) ─────────────────────────
function normalizeEnrollmentStatus(raw) {
    const s = String(raw || "assigned").toLowerCase().trim();
    if (s === "completed")
        return "completed";
    if (s === "in_progress" || s === "in progress")
        return "in_progress";
    if (s === "failed")
        return "failed";
    return "assigned";
}
function formatEnrollmentRecord(e) {
    const empAvatar = e.employee?.user?.profile?.avatarUrl || null;
    const status = normalizeEnrollmentStatus(e.status);
    const scoreVal = e.score !== null && e.score !== undefined ? Number(e.score) : null;
    const passedVal = e.isPassed !== null && e.isPassed !== undefined
        ? Boolean(e.isPassed)
        : status === "completed"
            ? true
            : status === "failed"
                ? false
                : null;
    return {
        id: e.id,
        tenantId: e.tenantId,
        courseId: e.courseId,
        employeeId: e.employeeId,
        status,
        progressPercent: e.progressPercent ?? 0,
        assignedDate: e.assignedDate
            ? new Date(e.assignedDate).toISOString().split("T")[0]
            : new Date(e.createdAt).toISOString().split("T")[0],
        completionDate: e.completionDate
            ? new Date(e.completionDate).toISOString().split("T")[0]
            : e.certifiedAt
                ? new Date(e.certifiedAt).toISOString().split("T")[0]
                : "",
        assignedByName: e.assignedByName || "HR Admin",
        score: scoreVal,
        isPassed: passedVal,
        result: passedVal === true ? "Passed" : passedVal === false ? "Failed" : null,
        feedback: e.feedback || "",
        notes: e.notes || "",
        certificationUrl: e.certificationUrl || "",
        certificationName: e.certificationName || "",
        assessments: Array.isArray(e.assessments) ? e.assessments : [],
        employee: e.employee
            ? {
                id: e.employee.id,
                firstName: e.employee.firstName,
                lastName: e.employee.lastName,
                email: e.employee.email,
                phone: e.employee.phone || "",
                employeeCode: e.employee.employeeCode || "",
                position: e.employee.position || "",
                departmentName: e.employee.department?.name || "",
                designationName: e.employee.designation?.name || e.employee.position || "",
                avatarUrl: empAvatar,
            }
            : null,
        course: e.course
            ? {
                id: e.course.id,
                title: e.course.title,
                name: e.course.title,
                category: e.course.trainingType?.name || e.course.category || "General",
                trainingTypeName: e.course.trainingType?.name || e.course.category || "General",
                durationHours: Number(e.course.durationHours || 0),
                cost: Number(e.course.cost || 0),
                capacity: Number(e.course.capacity || 20),
                status: e.course.status || "active",
                description: e.course.description || "",
                prerequisites: e.course.prerequisites || "",
                isMandatory: Boolean(e.course.isMandatory),
                allowSelfEnrollment: Boolean(e.course.allowSelfEnrollment),
                materialsUrl: e.course.materialsUrl || "",
                materialsName: e.course.materialsName || "",
                passingScore: e.course.passingScore ?? 70,
            }
            : null,
        createdAt: e.createdAt,
    };
}
const ENROLLMENT_INCLUDE = {
    employee: {
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            employeeCode: true,
            position: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            user: { select: { profile: { select: { avatarUrl: true } } } },
        },
    },
    course: {
        include: {
            trainingType: { select: { id: true, name: true } },
        },
    },
};
exports.hrTrainingRouter.get("/employee-trainings/dashboard", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const enrollments = await db.courseEnrollment.findMany({
            where: { tenantId },
            include: ENROLLMENT_INCLUDE,
            orderBy: { createdAt: "desc" },
            take: 500,
        });
        const formatted = enrollments.map(formatEnrollmentRecord);
        const totalTrainings = formatted.length;
        const completedList = formatted.filter((e) => e.status === "completed");
        const inProgressList = formatted.filter((e) => e.status === "in_progress");
        const assignedList = formatted.filter((e) => e.status === "assigned");
        const failedList = formatted.filter((e) => e.status === "failed");
        const completionRate = totalTrainings > 0 ? Math.round((completedList.length / totalTrainings) * 100) : 0;
        // Group by program
        const byProgram = new Map();
        for (const item of formatted) {
            const cid = item.courseId;
            const entry = byProgram.get(cid) || {
                courseId: cid,
                name: item.course?.title || "Program",
                total: 0,
                completed: 0,
            };
            entry.total += 1;
            if (item.status === "completed")
                entry.completed += 1;
            byProgram.set(cid, entry);
        }
        const programCompletionRates = Array.from(byProgram.values()).map((p) => ({
            ...p,
            rate: p.total > 0 ? Math.round((p.completed / p.total) * 100) : 0,
        }));
        const recentCompletions = completedList
            .sort((a, b) => (b.completionDate || "").localeCompare(a.completionDate || ""))
            .slice(0, 8);
        const upcomingTrainings = [...assignedList, ...inProgressList].slice(0, 9);
        return res.json({
            stats: {
                totalTrainings,
                completed: completedList.length,
                inProgress: inProgressList.length,
                assigned: assignedList.length,
                failed: failedList.length,
                completionRate,
            },
            programCompletionRates,
            recentCompletions,
            upcomingTrainings,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.get("/employee-trainings", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { employeeId, courseId, programId, status, dateFrom, dateTo } = req.query;
        const effectiveCourseId = courseId || programId;
        let scopedEmployeeId = employeeId && employeeId !== "all" ? String(employeeId) : undefined;
        if (!(0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.training", "training.manage"], TRAINING_MANAGER_ROLES)) {
            const callerEmp = await db.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true },
            });
            if (!callerEmp)
                return res.json([]);
            scopedEmployeeId = callerEmp.id;
        }
        const enrollments = await db.courseEnrollment.findMany({
            where: {
                tenantId,
                ...(scopedEmployeeId ? { employeeId: scopedEmployeeId } : {}),
                ...(effectiveCourseId && effectiveCourseId !== "all" ? { courseId: String(effectiveCourseId) } : {}),
            },
            include: ENROLLMENT_INCLUDE,
            orderBy: [{ assignedDate: "desc" }, { createdAt: "desc" }],
            take: 500,
        });
        let formatted = enrollments.map(formatEnrollmentRecord);
        if (status && status !== "all") {
            formatted = formatted.filter((e) => e.status === normalizeEnrollmentStatus(String(status)));
        }
        if (dateFrom) {
            formatted = formatted.filter((e) => e.assignedDate >= String(dateFrom));
        }
        if (dateTo) {
            formatted = formatted.filter((e) => e.assignedDate <= String(dateTo));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrTrainingRouter.get("/employee-trainings/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const enrollment = await db.courseEnrollment.findFirst({
            where: { id: req.params.id, tenantId },
            include: ENROLLMENT_INCLUDE,
        });
        if (!enrollment)
            return res.status(404).json({ error: "Training assignment not found." });
        return res.json(formatEnrollmentRecord(enrollment));
    }
    catch (err) {
        return res.status(404).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/employee-trainings", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { employeeId, courseId, programId, status, assignedDate, completionDate, certificationUrl, certificationName, score, isPassed, feedback, notes, } = req.body || {};
        // M-P2-14: Accept both courseId and programId aliases with accurate validation error message
        const effectiveCourseId = courseId || programId;
        if (!employeeId || !effectiveCourseId) {
            return res.status(400).json({
                error: "Employee (employeeId) and Training Program (courseId or programId) are required.",
            });
        }
        const existing = await db.courseEnrollment.findFirst({
            where: { tenantId, courseId: effectiveCourseId, employeeId },
        });
        if (existing) {
            return res.status(409).json({ error: "This employee is already assigned to the selected training program." });
        }
        const normalizedStatus = normalizeEnrollmentStatus(status || "assigned");
        const created = await db.courseEnrollment.create({
            data: {
                tenantId,
                courseId: effectiveCourseId,
                employeeId,
                status: normalizedStatus,
                progressPercent: normalizedStatus === "completed" ? 100 : normalizedStatus === "in_progress" ? 50 : 0,
                assignedDate: assignedDate ? new Date(assignedDate) : new Date(),
                completionDate: completionDate ? new Date(completionDate) : null,
                assignedByName: req.user?.email ? req.user.email.split("@")[0] : "HR Admin",
                score: score !== undefined && score !== "" && score !== null ? Number(score) : null,
                isPassed: isPassed !== undefined && isPassed !== null ? Boolean(isPassed) : null,
                feedback: feedback ? String(feedback).trim() : null,
                notes: notes ? String(notes).trim() : null,
                certificationUrl: certificationUrl ? String(certificationUrl).trim() : null,
                certificationName: certificationName ? String(certificationName).trim() : null,
            },
            include: ENROLLMENT_INCLUDE,
        });
        return res.status(201).json(formatEnrollmentRecord(created));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/employee-trainings/bulk", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { employeeIds, courseId, programId, assignedDate, notes } = req.body || {};
        const effectiveCourseId = courseId || programId;
        const ids = Array.from(new Set(parseJsonStringArray(employeeIds)));
        if (ids.length === 0 || !effectiveCourseId) {
            return res.status(400).json({
                error: "At least one employee (employeeIds) and a Training Program (courseId or programId) are required.",
            });
        }
        if (ids.length > 200) {
            return res.status(400).json({ error: "Bulk training assignment is limited to 200 employees per batch.", code: "BATCH_LIMIT_EXCEEDED" });
        }
        // PARTIAL-001: Verify training course belongs to this tenant before processing batch
        const course = await db.trainingCourse.findFirst({
            where: { id: String(effectiveCourseId), tenantId },
            select: { id: true },
        });
        if (!course) {
            return res.status(404).json({ error: "Training program not found in this workspace.", code: "COURSE_NOT_FOUND" });
        }
        const assignedDt = assignedDate ? new Date(assignedDate) : new Date();
        if (Number.isNaN(assignedDt.getTime())) {
            return res.status(400).json({ error: "Invalid assignedDate format.", code: "INVALID_DATE" });
        }
        // PARTIAL-001: Validate all employeeIds belong to this tenant (prevents cross-tenant link & raw FK crash)
        const validEmployees = await db.employee.findMany({
            where: { tenantId, id: { in: ids } },
            select: { id: true },
            take: 500,
        });
        const validEmpSet = new Set(validEmployees.map((e) => e.id));
        const existingEnrollments = await db.courseEnrollment.findMany({
            where: { tenantId, courseId: course.id, employeeId: { in: Array.from(validEmpSet) } },
            select: { employeeId: true },
            take: 500,
        });
        const existingSet = new Set(existingEnrollments.map((e) => e.employeeId));
        let createdCount = 0;
        let skippedCount = 0;
        const failedItems = [];
        const assignedBy = req.user?.email ? req.user.email.split("@")[0] : "HR Admin";
        for (const empId of ids) {
            if (!validEmpSet.has(empId)) {
                failedItems.push({ employeeId: empId, reason: "Employee not found in this workspace." });
                continue;
            }
            if (existingSet.has(empId)) {
                skippedCount += 1;
                continue;
            }
            try {
                await db.courseEnrollment.create({
                    data: {
                        tenantId,
                        courseId: course.id,
                        employeeId: empId,
                        status: "assigned",
                        progressPercent: 0,
                        assignedDate: assignedDt,
                        assignedByName: assignedBy,
                        notes: notes ? String(notes).trim() : null,
                    },
                });
                createdCount += 1;
            }
            catch {
                failedItems.push({ employeeId: empId, reason: "Failed to enroll employee due to record conflict." });
            }
        }
        if (createdCount === 0 && skippedCount === 0 && failedItems.length > 0) {
            return res.status(400).json({
                success: false,
                partial: false,
                error: "No valid tenant employees could be enrolled.",
                code: "ALL_ITEMS_FAILED",
                createdCount: 0,
                skippedCount: 0,
                failedCount: failedItems.length,
                failedItems,
            });
        }
        const isPartial = failedItems.length > 0;
        return res.status(isPartial ? 207 : 201).json({
            success: !isPartial,
            partial: isPartial,
            requestedCount: ids.length,
            createdCount,
            skippedCount,
            failedCount: failedItems.length,
            failedItems: failedItems.length > 0 ? failedItems : undefined,
        });
    }
    catch (err) {
        return res.status(400).json({ error: "Failed to process bulk training enrollment." });
    }
});
exports.hrTrainingRouter.put("/employee-trainings/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.courseEnrollment.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training assignment not found." });
        const { employeeId, courseId, programId, status, assignedDate, completionDate, certificationUrl, certificationName, score, isPassed, feedback, notes, } = req.body || {};
        const effectiveCourseId = courseId || programId;
        const nextStatus = status ? normalizeEnrollmentStatus(status) : existing.status;
        const updated = await db.courseEnrollment.update({
            where: { id: existing.id },
            data: {
                ...(employeeId ? { employeeId } : {}),
                ...(effectiveCourseId ? { courseId: effectiveCourseId } : {}),
                status: nextStatus,
                progressPercent: nextStatus === "completed" ? 100 : nextStatus === "in_progress" ? 50 : existing.progressPercent,
                ...(assignedDate ? { assignedDate: new Date(assignedDate) } : {}),
                ...(completionDate !== undefined ? { completionDate: completionDate ? new Date(completionDate) : null } : {}),
                ...(score !== undefined ? { score: score !== "" && score !== null ? Number(score) : null } : {}),
                ...(isPassed !== undefined ? { isPassed: isPassed === null ? null : Boolean(isPassed) } : {}),
                ...(feedback !== undefined ? { feedback: feedback ? String(feedback).trim() : null } : {}),
                ...(notes !== undefined ? { notes: notes ? String(notes).trim() : null } : {}),
                ...(certificationUrl !== undefined ? { certificationUrl: certificationUrl ? String(certificationUrl).trim() : null } : {}),
                ...(certificationName !== undefined ? { certificationName: certificationName ? String(certificationName).trim() : null } : {}),
            },
            include: ENROLLMENT_INCLUDE,
        });
        return res.json(formatEnrollmentRecord(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.post("/employee-trainings/:id/assessments", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.courseEnrollment.findFirst({
            where: { id: req.params.id, tenantId },
            include: { course: { select: { passingScore: true } } },
        });
        if (!existing)
            return res.status(404).json({ error: "Training assignment not found." });
        const { assessmentName, score, feedback, assessmentDate, updateTrainingStatus } = req.body || {};
        const numScore = Number(score);
        if (Number.isNaN(numScore)) {
            return res.status(400).json({ error: "Valid score (%) is required." });
        }
        const passingScore = existing.course?.passingScore ?? 70;
        const passed = numScore >= passingScore;
        const currentList = Array.isArray(existing.assessments) ? existing.assessments : [];
        const newEntry = {
            id: `asm-${Date.now().toString(36)}`,
            assessmentName: String(assessmentName || "Final Assessment").trim(),
            score: numScore,
            passed,
            result: passed ? "Passed" : "Failed",
            feedback: feedback ? String(feedback).trim() : "",
            assessmentDate: assessmentDate || new Date().toISOString().split("T")[0],
        };
        const nextList = [newEntry, ...currentList];
        const updated = await db.courseEnrollment.update({
            where: { id: existing.id },
            data: {
                assessments: nextList,
                ...(updateTrainingStatus
                    ? {
                        score: numScore,
                        isPassed: passed,
                        status: passed ? "completed" : "failed",
                        progressPercent: passed ? 100 : existing.progressPercent,
                        completionDate: assessmentDate ? new Date(assessmentDate) : new Date(),
                        feedback: feedback ? String(feedback).trim() : existing.feedback,
                    }
                    : {}),
            },
            include: ENROLLMENT_INCLUDE,
        });
        return res.status(201).json(formatEnrollmentRecord(updated));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrTrainingRouter.patch("/employee-trainings/:id/progress", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const isPrivileged = (0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.training.manage", "training.manage"], TRAINING_MANAGER_ROLES);
        let callerEmployeeId;
        if (!isPrivileged) {
            const db = (0, tenant_context_js_1.getTenantDb)();
            const callerEmp = await db.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true },
            });
            if (!callerEmp) {
                return res.status(403).json({ error: "Employee profile not found." });
            }
            callerEmployeeId = callerEmp.id;
        }
        const updated = await training_service_js_1.TrainingService.updateProgress(tenantId, req.params.id, req.body.progress, isPrivileged ? req.body.score : undefined, {
            expectedEmployeeId: callerEmployeeId,
            allowSelfScore: isPrivileged,
        });
        return res.json(updated);
    }
    catch (err) {
        const status = err?.statusCode || (err?.code === "FORBIDDEN" ? 403 : err?.code === "NOT_FOUND" ? 404 : 400);
        return res.status(status).json({ error: err.message || "Failed to update training progress." });
    }
});
exports.hrTrainingRouter.delete("/employee-trainings/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const existing = await db.courseEnrollment.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Training assignment not found." });
        await db.courseEnrollment.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// POST /api/hr/training/sessions/:id/notify - Send training schedule email via Hybrid Mail
exports.hrTrainingRouter.post("/sessions/:id/notify", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_js_1.getTenantDb)();
        const session = await db.trainingSession.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!session)
            return res.status(404).json({ error: "Training session not found." });
        const { email, to, subject, message, text, requestedSenderId, senderId } = req.body || {};
        const recipient = String(to || email || "").trim();
        if (!recipient || !recipient.includes("@")) {
            return res.status(400).json({ error: "Recipient email is required.", code: "RECIPIENT_REQUIRED" });
        }
        const bodyText = String(message || text || "").trim() ||
            `Training session update: "${session.title || "Training Session"}".`;
        const mailResult = await (0, mail_delivery_service_js_1.sendMail)({
            tenantId,
            userId: req.user?.userId || req.user?.id || null,
            actorEmail: req.user?.email || null,
            roles: req.user?.roles || [],
            isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
            sourceModule: "training",
            sourceResourceId: session.id,
            to: recipient,
            subject: String(subject || `Training Notification: ${session.title || "Session"}`).trim(),
            html: `<p>${bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>")}</p>`,
            text: bodyText,
            requestedSenderId: (requestedSenderId || senderId || null),
            classification: "business",
        });
        return res.json({ success: true, sender: mailResult.sender, deliveryId: mailResult.deliveryId, warning: mailResult.warning || null });
    }
    catch (err) {
        if (err instanceof mail_hybrid_types_js_1.MailDeliveryError) {
            return res.status(err.status).json({ success: false, error: err.message, code: err.code });
        }
        return res.status(502).json({ success: false, error: err?.message || "Failed to send training email." });
    }
});
// =========================================================================
// FIX-071: CANONICAL ACADEMY COURSES, ENROLLMENTS, SUMMARY, CERTIFICATIONS & ANALYTICS EXPORT
// (Migrated from legacy /api/training; legacy routes preserved)
// =========================================================================
exports.hrTrainingRouter.get("/courses", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { category, search } = req.query;
        const where = { tenantId };
        if (category && category !== "all")
            where.category = String(category);
        if (search) {
            where.OR = [
                { title: { contains: String(search), mode: "insensitive" } },
                { description: { contains: String(search), mode: "insensitive" } },
                { instructor: { contains: String(search), mode: "insensitive" } },
            ];
        }
        const pagination = (0, pagination_js_1.parsePaginationParams)(req, "createdAt", 50);
        const [total, courses] = await Promise.all([
            db.trainingCourse.count({ where }),
            db.trainingCourse.findMany({
                where,
                include: {
                    modules: { orderBy: { orderIndex: "asc" } },
                    _count: { select: { enrollments: true } },
                },
                orderBy: { createdAt: "desc" },
                skip: pagination.isPaginated ? pagination.skip : 0,
                take: pagination.isPaginated ? pagination.limit : 500,
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_js_1.formatPaginatedResponse)(courses, total, pagination));
        }
        return res.json(courses);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list courses." });
    }
});
exports.hrTrainingRouter.get("/enrollments", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { courseId, employeeId, status, search } = req.query;
        const where = { tenantId };
        if (courseId && courseId !== "all")
            where.courseId = String(courseId);
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        if (status && status !== "all")
            where.status = String(status);
        if (search) {
            where.OR = [
                { course: { title: { contains: String(search), mode: "insensitive" } } },
                { employee: { firstName: { contains: String(search), mode: "insensitive" } } },
                { employee: { lastName: { contains: String(search), mode: "insensitive" } } },
                { certificateId: { contains: String(search), mode: "insensitive" } },
            ];
        }
        const pagination = (0, pagination_js_1.parsePaginationParams)(req, "createdAt", 50);
        const [total, enrollments] = await Promise.all([
            db.courseEnrollment.count({ where }),
            db.courseEnrollment.findMany({
                where,
                include: {
                    course: true,
                    employee: { include: { department: true } },
                },
                orderBy: { createdAt: "desc" },
                skip: pagination.isPaginated ? pagination.skip : 0,
                take: pagination.isPaginated ? pagination.limit : 500,
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_js_1.formatPaginatedResponse)(enrollments, total, pagination));
        }
        return res.json(enrollments);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list enrollments." });
    }
});
exports.hrTrainingRouter.get("/summary", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const [totalCourses, allEnrollments] = await Promise.all([
            db.trainingCourse.count({ where: { tenantId } }),
            db.courseEnrollment.findMany({ where: { tenantId }, select: { status: true }, take: 5000 }),
        ]);
        const totalEnrolled = allEnrollments.length;
        const completedCount = allEnrollments.filter((e) => e.status === "completed").length;
        const inProgressCount = allEnrollments.filter((e) => e.status === "in_progress").length;
        const complianceRate = totalEnrolled > 0 ? Math.round((completedCount / totalEnrolled) * 100) : 100;
        return res.json({
            totalCourses,
            totalEnrolled,
            completedCount,
            inProgressCount,
            complianceRate,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate academy summary." });
    }
});
exports.hrTrainingRouter.get("/certifications", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const { search, courseId, employeeId } = req.query;
        const where = {
            tenantId,
            certificateId: { not: null },
        };
        if (courseId && courseId !== "all")
            where.courseId = String(courseId);
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        if (search) {
            where.OR = [
                { certificateId: { contains: String(search), mode: "insensitive" } },
                { course: { title: { contains: String(search), mode: "insensitive" } } },
                { employee: { firstName: { contains: String(search), mode: "insensitive" } } },
                { employee: { lastName: { contains: String(search), mode: "insensitive" } } },
            ];
        }
        const pagination = (0, pagination_js_1.parsePaginationParams)(req, "certifiedAt", 50);
        const [total, certifications] = await Promise.all([
            db.courseEnrollment.count({ where }),
            db.courseEnrollment.findMany({
                where,
                include: {
                    course: true,
                    employee: { include: { department: true } },
                },
                orderBy: { certifiedAt: "desc" },
                skip: pagination.isPaginated ? pagination.skip : 0,
                take: pagination.isPaginated ? pagination.limit : 500,
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_js_1.formatPaginatedResponse)(certifications, total, pagination));
        }
        return res.json(certifications);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list certifications." });
    }
});
exports.hrTrainingRouter.post("/certifications", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const roles = req.user?.roles || [];
        const isAuthorized = roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin"].includes(r));
        if (!isAuthorized) {
            return res.status(403).json({ error: "Forbidden: Insufficient privileges to issue certifications." });
        }
        const { employeeId, courseId, certifiedAt, expiryDate, certificateId, score } = req.body;
        if (!employeeId || !courseId) {
            return res.status(400).json({ error: "Both employeeId and courseId are required." });
        }
        const emp = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: { id: true, tenantId: true },
        });
        if (!emp) {
            return res.status(400).json({ error: "Invalid employee or cross-tenant assignment rejected." });
        }
        const crs = await db.trainingCourse.findFirst({
            where: { id: courseId, tenantId },
            select: { id: true, tenantId: true },
        });
        if (!crs) {
            return res.status(400).json({ error: "Invalid training course or cross-tenant course rejected." });
        }
        const finalCertId = certificateId?.trim() || `CERT-${Math.floor(100000 + Math.random() * 900000)}`;
        const certification = await db.courseEnrollment.upsert({
            where: {
                tenantId_courseId_employeeId: {
                    tenantId,
                    courseId,
                    employeeId,
                },
            },
            create: {
                tenantId,
                courseId,
                employeeId,
                status: "completed",
                progressPercent: 100,
                score: score !== undefined ? Number(score) : 100,
                certificateId: finalCertId,
                certifiedAt: certifiedAt ? new Date(certifiedAt) : new Date(),
                expiryDate: expiryDate ? new Date(expiryDate) : null,
            },
            update: {
                status: "completed",
                progressPercent: 100,
                score: score !== undefined ? Number(score) : 100,
                certificateId: finalCertId,
                certifiedAt: certifiedAt ? new Date(certifiedAt) : new Date(),
                expiryDate: expiryDate ? new Date(expiryDate) : null,
            },
            include: {
                course: true,
                employee: { include: { department: true } },
            },
        });
        return res.status(201).json({
            success: true,
            message: `Certification issued successfully (${finalCertId})`,
            certification,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to issue certification." });
    }
});
exports.hrTrainingRouter.delete("/certifications/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const roles = req.user?.roles || [];
        const isAuthorized = roles.some((r) => ["admin", "super_admin", "tenant_admin", "hr_admin"].includes(r));
        if (!isAuthorized) {
            return res.status(403).json({ error: "Forbidden: Insufficient privileges to revoke certifications." });
        }
        const existing = await db.courseEnrollment.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Certification record not found." });
        }
        await db.courseEnrollment.delete({ where: { id: existing.id } });
        return res.json({ success: true, message: "Certification record revoked successfully." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to revoke certification." });
    }
});
exports.hrTrainingRouter.get("/analytics/export", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const db = (0, tenant_context_js_1.getTenantDb)();
        const format = String(req.query.format || "csv").toLowerCase();
        const enrollments = await db.courseEnrollment.findMany({
            where: { tenantId },
            include: {
                course: { select: { title: true, category: true } },
                employee: { select: { employeeCode: true, firstName: true, lastName: true, position: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 2000,
        });
        const rows = enrollments.map((en) => ({
            employeeCode: en.employee?.employeeCode || "",
            employeeName: `${en.employee?.firstName || ""} ${en.employee?.lastName || ""}`.trim(),
            designation: en.employee?.position || "",
            courseTitle: en.course?.title || "",
            category: en.course?.category || "",
            status: en.status || "",
            progressPercent: Number(en.progressPercent ?? 0),
            score: en.score ?? "",
            certificateId: en.certificateId || "",
        }));
        if (format === "pdf") {
            const pdfBuf = await new Promise((resolve, reject) => {
                const doc = new pdfkit_1.default({ margin: 36, size: "A4", layout: "landscape" });
                const chunks = [];
                doc.on("data", (c) => chunks.push(c));
                doc.on("end", () => resolve(Buffer.concat(chunks)));
                doc.on("error", reject);
                doc.fontSize(15).font("Helvetica-Bold").text("MasterHRMS Learning Analytics Report");
                doc.fontSize(9).font("Helvetica").text(`Generated: ${new Date().toISOString()} | Total Records: ${rows.length}`);
                doc.moveDown(0.8);
                const headers = ["Emp Code", "Employee", "Course", "Category", "Status", "Progress%", "Certificate"];
                const colW = 105;
                let y = doc.y;
                doc.font("Helvetica-Bold").fontSize(8.5);
                headers.forEach((h, i) => doc.text(h, 36 + i * colW, y, { width: colW - 4, lineBreak: false }));
                y += 16;
                doc.font("Helvetica").fontSize(8);
                for (const r of rows) {
                    if (y > doc.page.height - 50) {
                        doc.addPage();
                        y = 36;
                    }
                    const vals = [r.employeeCode, r.employeeName, r.courseTitle, r.category, r.status, `${r.progressPercent}%`, r.certificateId];
                    vals.forEach((v, i) => doc.text(String(v ?? "").slice(0, 22), 36 + i * colW, y, { width: colW - 4, lineBreak: false }));
                    y += 14;
                }
                doc.end();
            });
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader("Content-Disposition", `attachment; filename="learning-analytics-${new Date().toISOString().slice(0, 10)}.pdf"`);
            return res.send(pdfBuf);
        }
        const esc = (v) => {
            let s = v === null || v === undefined ? "" : String(v);
            if (/^[=+\-@\t\r]/.test(s))
                s = `'${s}`;
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const header = ["Employee Code", "Employee", "Designation", "Course", "Category", "Status", "Progress %", "Score", "Certificate ID"].join(",");
        const body = rows.map((r) => [r.employeeCode, r.employeeName, r.designation, r.courseTitle, r.category, r.status, r.progressPercent, r.score, r.certificateId].map(esc).join(","));
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="learning-analytics-${new Date().toISOString().slice(0, 10)}.csv"`);
        return res.send([header, ...body].join("\r\n"));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to export training analytics." });
    }
});
