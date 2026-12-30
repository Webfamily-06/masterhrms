"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.meLifecycleRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const tenant_context_1 = require("../context/tenant-context");
const lifecycle_service_1 = require("../services/lifecycle.service");
const probation_service_js_1 = require("../services/probation.service.js");
const alumni_lms_routes_1 = require("./alumni-lms.routes");
const pagination_1 = require("../lib/pagination");
exports.meLifecycleRouter = (0, express_1.Router)();
exports.meLifecycleRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
exports.meLifecycleRouter.use("/alumni", alumni_lms_routes_1.meAlumniRouter);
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
// 1. MY AWARDS (ME-LC-01)
// =========================================================================
exports.meLifecycleRouter.get("/awards", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const awards = await db.award.findMany({
            where: { tenantId, employeeId: employee.id },
            include: {
                awardType: true,
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        department: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { awardDate: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(awards);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load awards." });
    }
});
// =========================================================================
// 2. MY PROMOTIONS & CAREER PROGRESSION (ME-LC-02)
// =========================================================================
exports.meLifecycleRouter.get("/promotions", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const promotions = await db.promotionRecord.findMany({
            where: { tenantId, employeeId: employee.id },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        position: true,
                    },
                },
            },
            orderBy: { promotionDate: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const employeeFullName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim();
        const formatted = promotions.map((p) => ({
            ...p,
            employeeName: p.employee
                ? `${p.employee.firstName || ""} ${p.employee.lastName || ""}`.trim() || employeeFullName
                : employeeFullName,
        }));
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load promotions." });
    }
});
// =========================================================================
// 3. MY TRANSFERS (ME-LC-03)
// =========================================================================
exports.meLifecycleRouter.get("/transfers", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const [transfers, branches, departments, designations] = await Promise.all([
            db.employeeTransfer.findMany({
                where: { tenantId, employeeId: employee.id },
                orderBy: { effectiveDate: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.department.findMany({ where: { tenantId }, select: { id: true, name: true }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.designation.findMany({ where: { tenantId }, select: { id: true, name: true }, take: (0, pagination_1.resolveSafeTake)(req) }),
        ]);
        const branchMap = new Map(branches.map((b) => [b.id, b.name]));
        const deptMap = new Map(departments.map((d) => [d.id, d.name]));
        const desigMap = new Map(designations.map((d) => [d.id, d.name]));
        const enriched = transfers.map((t) => ({
            ...t,
            fromBranchName: (t.fromBranchId && branchMap.get(t.fromBranchId)) || "—",
            toBranchName: (t.toBranchId && branchMap.get(t.toBranchId)) || "—",
            fromDeptName: (t.fromDeptId && deptMap.get(t.fromDeptId)) || "—",
            toDeptName: (t.toDeptId && deptMap.get(t.toDeptId)) || "—",
            fromDesignationName: t.fromDesignation || (t.fromDesignationId && desigMap.get(t.fromDesignationId)) || "—",
            toDesignationName: t.toDesignation || (t.toDesignationId && desigMap.get(t.toDesignationId)) || "—",
        }));
        return res.json(enriched);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load transfers." });
    }
});
exports.meLifecycleRouter.post("/transfers/request", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const db = (0, tenant_context_1.getTenantDb)();
        const body = req.body || {};
        const { toBranchId, toDeptId, toDepartmentId, toDesignationId, toDesignation, effectiveDate, transferDate, reason, notes, documentUrl, documentName, } = body;
        const resolvedToDeptId = toDeptId || toDepartmentId || null;
        const resolvedEffectiveDate = effectiveDate ? new Date(effectiveDate) : new Date();
        if (Number.isNaN(resolvedEffectiveDate.getTime())) {
            return res.status(400).json({ error: "Invalid effectiveDate format.", code: "VALIDATION_ERROR" });
        }
        let resolvedTransferDate = null;
        if (transferDate) {
            resolvedTransferDate = new Date(transferDate);
            if (Number.isNaN(resolvedTransferDate.getTime())) {
                return res.status(400).json({ error: "Invalid transferDate format.", code: "VALIDATION_ERROR" });
            }
        }
        let resolvedToDesignationName = toDesignation ? String(toDesignation).trim() : null;
        if (!resolvedToDesignationName && toDesignationId) {
            const desig = await db.designation.findFirst({
                where: { id: String(toDesignationId), tenantId },
                select: { name: true },
            });
            if (desig)
                resolvedToDesignationName = desig.name;
        }
        const request = await db.employeeTransfer.create({
            data: {
                tenantId,
                employeeId: employee.id,
                fromBranchId: employee.branchId,
                toBranchId: toBranchId || null,
                fromDeptId: employee.departmentId,
                toDeptId: resolvedToDeptId,
                fromDesignationId: employee.designationId || null,
                toDesignationId: toDesignationId || null,
                fromDesignation: employee.position || null,
                toDesignation: resolvedToDesignationName,
                transferDate: resolvedTransferDate,
                effectiveDate: resolvedEffectiveDate,
                reason: reason ? String(reason).trim() : "Employee requested transfer",
                notes: notes !== undefined && notes !== null ? String(notes).trim() || null : null,
                documentUrl: documentUrl ? String(documentUrl).trim() : null,
                documentName: documentName ? String(documentName).trim() : null,
                status: "PENDING",
            },
        });
        // Create corresponding ApprovalRequest record when a transfer workflow is configured
        try {
            const workflow = await db.workflowDefinition.findFirst({
                where: {
                    tenantId,
                    isActive: true,
                    entityType: { in: ["EMPLOYEE_TRANSFER", "TRANSFER", "transfer"] },
                },
                select: { id: true },
            });
            if (workflow) {
                await db.approvalRequest.create({
                    data: {
                        tenantId,
                        workflowId: workflow.id,
                        entityType: "EMPLOYEE_TRANSFER",
                        entityId: request.id,
                        requesterId: req.user?.userId || employee.id,
                        currentStep: 1,
                        status: "PENDING",
                        payloadJson: {
                            employeeId: employee.id,
                            toBranchId: request.toBranchId,
                            toDeptId: request.toDeptId,
                            toDesignationId: request.toDesignationId,
                            effectiveDate: request.effectiveDate,
                            reason: request.reason,
                        },
                    },
                });
            }
        }
        catch {
            // Non-blocking workflow link
        }
        return res.status(201).json(request);
    }
    catch (err) {
        return res.status(500).json({ error: "Failed to request transfer." });
    }
});
// =========================================================================
// 4. MY DISCIPLINARY WARNINGS (ME-LC-04)
// =========================================================================
exports.meLifecycleRouter.get("/warnings", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const warnings = await db.disciplinaryWarning.findMany({
            where: { tenantId, employeeId: employee.id },
            include: {
                warningType: true,
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        position: true,
                        department: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { warningDate: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const fallbackName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.email || "Employee";
        const enriched = warnings.map((w) => {
            const emp = w.employee || {
                id: employee.id,
                firstName: employee.firstName,
                lastName: employee.lastName,
                employeeCode: employee.employeeCode,
                position: employee.position,
            };
            const employeeName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || fallbackName;
            return {
                ...w,
                employee: emp,
                employeeName,
            };
        });
        return res.json(enriched);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load warnings." });
    }
});
exports.meLifecycleRouter.put("/warnings/:id/acknowledge", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const updated = await lifecycle_service_1.LifecycleService.acknowledgeWarning(tenantId, employee.id, req.params.id);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to acknowledge warning." });
    }
});
exports.meLifecycleRouter.put("/warnings/:id/response", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const { response } = req.body;
        if (!response)
            return res.status(400).json({ error: "Response text is required." });
        const updated = await lifecycle_service_1.LifecycleService.submitWarningResponse(tenantId, employee.id, req.params.id, response);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit response." });
    }
});
// =========================================================================
// 5. MY RESIGNATION (ME-LC-05)
// =========================================================================
exports.meLifecycleRouter.get("/resignation", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json(null);
        const db = (0, tenant_context_1.getTenantDb)();
        const exit = await db.employeeExit.findFirst({
            where: { tenantId, employeeId: employee.id, exitType: "resignation" },
            include: { checklists: true },
            orderBy: { createdAt: "desc" },
        });
        return res.json(exit);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load resignation status." });
    }
});
exports.meLifecycleRouter.post("/resignation", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const body = req.body || {};
        const exit = await lifecycle_service_1.LifecycleService.submitResignation(tenantId, employee.id, {
            resignationDate: body.resignationDate,
            requestedLastWorkingDay: body.requestedLastWorkingDay ?? body.lastWorkingDay,
            lastWorkingDay: body.lastWorkingDay,
            reason: body.reason,
            description: body.description,
            noticePeriodDays: body.noticePeriodDays,
            noticePeriodLabel: body.noticePeriodLabel,
            documentUrl: body.documentUrl,
            documentName: body.documentName,
        });
        return res.status(201).json(exit);
    }
    catch (err) {
        if (err?.statusCode === 400 || err?.code === "VALIDATION_ERROR") {
            return res.status(400).json({ error: err.message || "Invalid resignation submission.", code: "VALIDATION_ERROR" });
        }
        return res.status(500).json({ error: "Failed to submit resignation." });
    }
});
exports.meLifecycleRouter.post("/resignation/:id/withdraw", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        const updated = await lifecycle_service_1.LifecycleService.withdrawResignation(tenantId, employee.id, req.params.id, req.body?.reason || "Employee withdrew resignation.");
        return res.json(updated);
    }
    catch (err) {
        const status = err?.statusCode || 400;
        return res.status(status).json({ error: err.message || "Failed to withdraw resignation." });
    }
});
// =========================================================================
// 6. MY EXIT & CLEARANCE (ME-LC-06)
// =========================================================================
exports.meLifecycleRouter.get("/exit", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json(null);
        const db = (0, tenant_context_1.getTenantDb)();
        // M-P0-29: Exclude withdrawn/rejected/cancelled resignations from active exit state
        const exit = await db.employeeExit.findFirst({
            where: {
                tenantId,
                employeeId: employee.id,
                status: { notIn: ["withdrawn", "rejected", "cancelled"] },
            },
            include: { checklists: true },
            orderBy: { createdAt: "desc" },
        });
        if (!exit)
            return res.json(null);
        const clearanceTasks = (exit.checklists || []).map((c) => ({
            ...c,
            title: c.title || `${c.department || "General"} Clearance`,
            department: c.department || "General",
            isCompleted: Boolean(c.isCompleted),
            status: c.isCompleted ? "cleared" : "pending",
            signOffBy: c.completedBy || null,
            signOffAt: c.completedAt || null,
        }));
        const completedCount = clearanceTasks.filter((c) => c.isCompleted).length;
        const totalCount = clearanceTasks.length;
        const isCleared = totalCount > 0 && completedCount === totalCount;
        return res.json({
            ...exit,
            resignation: {
                id: exit.id,
                intendedLastWorkingDay: exit.lastWorkingDay,
                resignationDate: exit.resignationDate,
                reason: exit.reason,
                status: exit.status,
            },
            clearanceTasks,
            completedCount,
            totalCount,
            isCleared,
            exitInterviewScheduled: Boolean(exit.exitInterviewDone || exit.exitInterviewDate),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load exit details." });
    }
});
// =========================================================================
// 7. MY BUSINESS TRIPS (ME-LC-07)
// =========================================================================
exports.meLifecycleRouter.get("/trips", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const trips = await db.employeeTrip.findMany({
            where: { tenantId, employeeId: employee.id },
            include: { expenses: true },
            orderBy: { fromDate: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(trips);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load trips." });
    }
});
exports.meLifecycleRouter.post("/trips", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found." });
        // REM-008 (DEFECT-012): Validate required trip fields & dates cleanly instead of throwing 500 Prisma trace
        const body = req.body || {};
        const purpose = String(body.purpose || "").trim();
        const destination = String(body.destination || "").trim();
        const rawFrom = body.fromDate || body.startDate;
        const rawTo = body.toDate || body.endDate;
        if (!purpose || !destination || !rawFrom || !rawTo) {
            return res.status(400).json({ error: "Purpose, destination, fromDate, and toDate are required." });
        }
        const parsedFrom = new Date(rawFrom);
        const parsedTo = new Date(rawTo);
        if (Number.isNaN(parsedFrom.getTime()) || Number.isNaN(parsedTo.getTime())) {
            return res.status(400).json({ error: "Invalid fromDate or toDate format." });
        }
        if (parsedTo < parsedFrom) {
            return res.status(400).json({ error: "toDate cannot be earlier than fromDate." });
        }
        const trip = await lifecycle_service_1.LifecycleService.createTrip(tenantId, employee.id, {
            ...body,
            purpose,
            destination,
            fromDate: parsedFrom,
            toDate: parsedTo,
        });
        return res.status(201).json(trip);
    }
    catch (err) {
        const rawMsg = String(err?.message || "");
        const safeMsg = /prisma|invocation|\/Users\/|\/src\//i.test(rawMsg)
            ? "Failed to create trip request."
            : rawMsg || "Failed to create trip request.";
        return res.status(400).json({ error: safeMsg });
    }
});
exports.meLifecycleRouter.post("/trips/:id/expenses", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee) {
            return res.status(403).json({ error: "Employee profile required to attach trip expenses." });
        }
        // FIX-007: Enforce strict trip ownership before adding expense item
        const db = (0, tenant_context_1.getTenantDb)();
        const trip = await db.employeeTrip.findFirst({
            where: { id: req.params.id, tenantId },
            select: { id: true, employeeId: true },
        });
        if (!trip) {
            return res.status(404).json({ error: "Trip request not found." });
        }
        if (trip.employeeId !== employee.id) {
            return res.status(403).json({
                error: "Forbidden: You can only add expenses to your own trips.",
                code: "TRIP_EXPENSE_IDOR_FORBIDDEN",
            });
        }
        const expense = await lifecycle_service_1.LifecycleService.addTripExpense(tenantId, trip.id, {
            ...req.body,
            ownerEmployeeId: employee.id,
            requireApproval: true,
        });
        return res.status(201).json(expense);
    }
    catch (err) {
        const status = err?.statusCode === 403 ? 403 : err?.statusCode === 404 ? 404 : 500;
        return res.status(status).json({ error: err.message || "Failed to add trip expense." });
    }
});
// =========================================================================
// 8. MY COMPLAINTS & GRIEVANCES (ME-LC-08)
// STRICT SECURITY (P6-BR-014): Complaints filed against me are NEVER visible!
// =========================================================================
exports.meLifecycleRouter.get("/complaints", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        // Only return complaints FILED BY the logged-in employee
        const complaints = await db.employeeComplaint.findMany({
            where: { tenantId, complainantId: employee.id },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                ticketCode: true,
                isAnonymous: true,
                accusedEmployeeId: true,
                category: true,
                severity: true,
                incidentDate: true,
                subject: true,
                description: true,
                evidenceUrl: true,
                documentName: true,
                status: true,
                resolutionNotes: true,
                actionTaken: true,
                resolvedAt: true,
                createdAt: true,
            },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const accusedIds = Array.from(new Set(complaints.map((c) => c.accusedEmployeeId).filter((id) => Boolean(id))));
        const accusedList = accusedIds.length
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for employee in GET /complaints is bounded by parent ID set
            ? await db.employee.findMany({
                where: { tenantId, id: { in: accusedIds } },
                select: { id: true, firstName: true, lastName: true, employeeCode: true },
            })
            : [];
        const accusedMap = new Map(accusedList.map((e) => [e.id, e]));
        const selfName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.email || "Employee";
        const enriched = complaints.map((c) => {
            const against = c.accusedEmployeeId ? accusedMap.get(c.accusedEmployeeId) || null : null;
            return {
                ...c,
                isAnonymous: Boolean(c.isAnonymous),
                complainantName: c.isAnonymous ? "Anonymous" : selfName,
                complainantEmployee: c.isAnonymous
                    ? null
                    : {
                        id: employee.id,
                        firstName: employee.firstName,
                        lastName: employee.lastName,
                        employeeCode: employee.employeeCode,
                    },
                againstEmployee: against,
                againstEmployeeName: against
                    ? `${against.firstName || ""} ${against.lastName || ""}`.trim()
                    : null,
            };
        });
        return res.json(enriched);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load complaints." });
    }
});
exports.meLifecycleRouter.post("/complaints", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        const complaint = await lifecycle_service_1.LifecycleService.fileComplaint(tenantId, {
            ...req.body,
            complainantId: employee?.id,
        });
        return res.status(201).json(complaint);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to file complaint." });
    }
});
// =========================================================================
// 8. MY PROBATION & TEAM PROBATION REVIEWS (ME-LC-08)
// =========================================================================
// GET /api/v1/me/lifecycle/probation (My own probation status)
exports.meLifecycleRouter.get("/probation", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const db = (0, tenant_context_1.getTenantDb)();
        const probation = await db.probationRecord.findFirst({
            where: { tenantId, employeeId: employee.id },
            orderBy: { createdAt: "desc" },
        });
        if (!probation)
            return res.json(null);
        const cls = probation_service_js_1.ProbationService.classifyProbation(probation, new Date());
        return res.json({
            ...probation,
            classification: cls.classification,
            daysRemaining: cls.daysRemaining,
            isOverdue: cls.isOverdue,
            isDueSoon: cls.isDueSoon,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load probation." });
    }
});
// GET /api/v1/me/lifecycle/team/probation (Subordinates' probation reviews assigned to me)
exports.meLifecycleRouter.get("/team/probation", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const employee = await resolveEmployee(req);
        if (!employee)
            return res.json([]);
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const teamProbations = await db.probationRecord.findMany({
            where: {
                tenantId,
                employee: { managerId: employee.id },
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        position: true,
                        department: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { endDate: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const evaluated = teamProbations.map((p) => {
            const cls = probation_service_js_1.ProbationService.classifyProbation(p, now);
            return {
                ...p,
                classification: cls.classification,
                daysRemaining: cls.daysRemaining,
                isOverdue: cls.isOverdue,
                isDueSoon: cls.isDueSoon,
                stage: cls.stage,
            };
        });
        return res.json(evaluated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load team probation records." });
    }
});
// POST /api/v1/me/lifecycle/team/probation/:id/review (Manager submits review)
exports.meLifecycleRouter.post("/team/probation/:id/review", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const updated = await probation_service_js_1.ProbationService.submitManagerReview({
            tenantId,
            actorUserId: actorId,
            probationId: req.params.id,
            review: req.body,
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to submit probation review." });
    }
});
