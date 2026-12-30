"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.meTrainingRouter = void 0;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_js_1 = require("../context/tenant-context.js");
const training_service_js_1 = require("../services/training.service.js");
const alumni_lms_routes_js_1 = require("./alumni-lms.routes.js");
const pagination_1 = require("../lib/pagination");
exports.meTrainingRouter = (0, express_1.Router)();
exports.meTrainingRouter.use("/lms", alumni_lms_routes_js_1.meLmsRouter);
async function resolveEmployee(req) {
    const tenantId = req.user?.tenantId;
    const user = req.user;
    const userId = user.userId || user.id;
    if (!tenantId || !userId)
        return null;
    const db = (0, tenant_context_js_1.getTenantDb)();
    return await db.employee.findFirst({
        where: {
            tenantId,
            userId,
            status: { notIn: ["terminated", "inactive"] },
        },
        select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
        },
    });
}
// My Trainings (Enrollments)
exports.meTrainingRouter.get("/trainings", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const enrollments = await training_service_js_1.TrainingService.getEmployeeTrainings(tenantId, employee.id);
        return res.json(enrollments);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// My Sessions / Available Sessions
exports.meTrainingRouter.get("/sessions", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const sessions = await training_service_js_1.TrainingService.getEmployeeSessions(tenantId, employee.id);
        return res.json(sessions);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// Browse Programs (M-P0-26: always include normalized `name` alongside `title`)
exports.meTrainingRouter.get("/programs", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const programs = await training_service_js_1.TrainingService.listPrograms(tenantId, req.query.category, req.query.search);
        const normalized = (programs || []).map((p) => ({
            ...p,
            name: p.name || p.title || "Untitled Program",
            title: p.title || p.name || "Untitled Program",
        }));
        return res.json(normalized);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// Self-Register for a Session
exports.meTrainingRouter.post("/sessions/:id/register", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(403).json({ error: "Employee profile not found" });
        const registration = await training_service_js_1.TrainingService.registerSession(tenantId, req.params.id, employee.id);
        return res.status(201).json(registration);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// Self-update training progress (M-P0-06: enforce enrollment ownership & disallow arbitrary self-scoring/auto-certification)
exports.meTrainingRouter.patch("/trainings/:id/progress", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(403).json({ error: "Employee profile not found" });
        const updated = await training_service_js_1.TrainingService.updateProgress(tenantId, req.params.id, req.body?.progress, undefined, {
            expectedEmployeeId: employee.id,
            allowSelfScore: false,
        });
        return res.json(updated);
    }
    catch (err) {
        const status = err?.statusCode || (err?.code === "FORBIDDEN" ? 403 : err?.code === "NOT_FOUND" ? 404 : 400);
        return res.status(status).json({ error: err.message || "Failed to update training progress." });
    }
});
// My Certifications (strictly scoped to caller employee, safe employee projection)
exports.meTrainingRouter.get("/certifications", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_js_1.getTenantDb)();
        const certs = await db.courseEnrollment.findMany({
            where: {
                tenantId,
                employeeId: employee.id,
                certificateId: { not: null },
            },
            include: {
                course: true,
                employee: {
                    select: {
                        id: true,
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        position: true,
                        department: { select: { id: true, name: true } },
                        designation: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { certifiedAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(certs);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
