"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mePerformanceRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_1 = require("../context/tenant-context");
const performance_service_1 = require("../services/performance.service");
const hr_copilot_1on1_routes_1 = require("./hr-copilot-1on1.routes");
const pagination_1 = require("../lib/pagination");
exports.mePerformanceRouter = (0, express_1.Router)();
async function resolveEmployee(req) {
    const tenantId = req.user?.tenantId;
    const user = req.user;
    const userId = user.userId || user.id;
    if (!tenantId || !userId)
        return null;
    const db = (0, tenant_context_1.getTenantDb)();
    return await db.employee.findFirst({
        where: {
            tenantId,
            userId,
            status: { notIn: ["terminated", "inactive"] },
        },
    });
}
// =========================================================================
// 1. MY PERFORMANCE REVIEWS (ME-PF-01)
// =========================================================================
exports.mePerformanceRouter.get("/reviews", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const reviews = await db.okrReview.findMany({
            where: {
                cycle: { tenantId },
                employeeId: employee.id,
            },
            include: {
                cycle: true,
                reviewer: { select: { id: true, firstName: true, lastName: true, position: true } },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        // Mask manager ratings if not yet released/approved
        const sanitized = reviews.map((r) => {
            const isReleased = r.status === "approved" || r.status === "acknowledged";
            return {
                id: r.id,
                cycleId: r.cycleId,
                cycleName: r.cycle.name,
                reviewType: r.reviewType,
                status: r.status,
                reviewerName: `${r.reviewer.firstName} ${r.reviewer.lastName}`,
                ratingScore: isReleased ? r.ratingScore : null,
                feedbackText: isReleased ? r.feedbackText : null,
                createdAt: r.createdAt,
            };
        });
        return res.json(sanitized);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load reviews." });
    }
});
// Submit Self Assessment (M-P0-24: clean 400 validation, zero Prisma 500 stack trace)
exports.mePerformanceRouter.post("/reviews/self", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const body = req.body || {};
        const cycleId = typeof body.cycleId === "string" ? body.cycleId.trim() : "";
        if (!cycleId) {
            return res.status(400).json({ error: "cycleId is required to submit a self-assessment.", code: "VALIDATION_ERROR" });
        }
        if (body.ratingScore !== undefined && body.ratingScore !== null && !Number.isFinite(Number(body.ratingScore))) {
            return res.status(400).json({ error: "ratingScore must be a valid number.", code: "VALIDATION_ERROR" });
        }
        const review = await performance_service_1.PerformanceService.submitReview(tenantId, employee.id, {
            ...body,
            cycleId,
            employeeId: employee.id,
            reviewerId: employee.id,
            reviewType: "self",
        });
        return res.status(201).json(review);
    }
    catch (err) {
        const status = err?.statusCode || 500;
        const message = status < 500 ? err.message : "Failed to submit self-assessment.";
        return res.status(status).json({ error: message, ...(err?.code ? { code: err.code } : {}) });
    }
});
// Acknowledge Final Review
exports.mePerformanceRouter.put("/reviews/:id/acknowledge", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const db = (0, tenant_context_1.getTenantDb)();
        const review = await db.okrReview.findFirst({
            where: { id: req.params.id, employeeId: employee.id },
        });
        if (!review)
            throw new Error("Review not found.");
        const updated = await db.okrReview.update({
            where: { id: review.id },
            data: { status: "acknowledged" },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to acknowledge review." });
    }
});
// =========================================================================
// 2. MY GOALS (ME-PF-02)
// =========================================================================
exports.mePerformanceRouter.get("/goals", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const goals = await db.okrObjective.findMany({
            where: { tenantId, ownerId: employee.id },
            include: {
                cycle: true,
                keyResults: {
                    include: {
                        checkins: { orderBy: { createdAt: "desc" }, take: 5 },
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(goals);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load goals." });
    }
});
// Goal Check-in (M-P0-24: clean 400 validation, zero Prisma 500 stack trace)
exports.mePerformanceRouter.post("/goals/checkin", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const body = req.body || {};
        const keyResultId = typeof body.keyResultId === "string" ? body.keyResultId.trim() : "";
        if (!keyResultId) {
            return res.status(400).json({ error: "keyResultId is required for a goal check-in.", code: "VALIDATION_ERROR" });
        }
        if (body.progressValue === undefined || body.progressValue === null || !Number.isFinite(Number(body.progressValue))) {
            return res.status(400).json({ error: "A numeric progressValue is required for a goal check-in.", code: "VALIDATION_ERROR" });
        }
        const result = await performance_service_1.PerformanceService.checkinKeyResult(tenantId, employee.id, {
            ...body,
            keyResultId,
            progressValue: Number(body.progressValue),
        });
        return res.json(result);
    }
    catch (err) {
        const status = err?.statusCode || 500;
        const message = status < 500 ? err.message : "Failed to record check-in.";
        return res.status(status).json({ error: message, ...(err?.code ? { code: err.code } : {}) });
    }
});
// =========================================================================
// 3. REVIEW CYCLES (ME-PF-03)
// =========================================================================
exports.mePerformanceRouter.get("/cycles", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const cycles = await performance_service_1.PerformanceService.listCycles(tenantId);
        return res.json(cycles);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load review cycles." });
    }
});
// =========================================================================
// 4. PERFORMANCE INDICATORS (ME-PF-04)
// =========================================================================
exports.mePerformanceRouter.get("/indicators", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const indicators = await performance_service_1.PerformanceService.listIndicators(tenantId);
        return res.json(indicators);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load indicators." });
    }
});
exports.mePerformanceRouter.use("/one-on-ones", hr_copilot_1on1_routes_1.me1on1Router);
