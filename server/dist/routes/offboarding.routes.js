"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.offboardingRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const pagination_1 = require("../lib/pagination");
const relieving_letter_service_1 = require("../services/relieving-letter.service");
exports.offboardingRouter = (0, express_1.Router)();
// Enforce Auth, Tenant Context, and HR/Manager/Admin RBAC on all Offboarding routes
exports.offboardingRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.lifecycle", "hrm.offboarding", "offboarding.manage"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required for offboarding management.",
}));
const DEFAULT_CHECKLIST_TEMPLATE = [
    { department: "IT", title: "Recover company laptop, monitors, and security keys" },
    { department: "IT", title: "Revoke Google Workspace, GitHub, VPN, and SSO credentials" },
    { department: "Finance", title: "Audit pending expense reimbursements and travel advances" },
    { department: "Finance", title: "Calculate final earned salary, leave encashment, and statutory gratuity" },
    { department: "HR", title: "Conduct formal confidential exit interview & record handover notes" },
    { department: "Admin", title: "Collect physical office badge, parking pass, and cabinet keys" },
];
// GET /api/offboarding/exits (List all employee exit records)
exports.offboardingRouter.get("/exits", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { status, departmentId, search, exitType } = req.query;
        const where = { tenantId };
        if (status && status !== "all") {
            where.status = String(status);
        }
        if (exitType && exitType !== "all") {
            where.exitType = String(exitType);
        }
        if (departmentId && departmentId !== "all") {
            where.employee = { departmentId: String(departmentId) };
        }
        if (search) {
            where.OR = [
                { exitCode: { contains: String(search) } },
                { relievingLetterCode: { contains: String(search) } },
                { reason: { contains: String(search) } },
                { employee: { firstName: { contains: String(search) } } },
                { employee: { lastName: { contains: String(search) } } },
            ];
        }
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 20);
        const [total, exits] = await Promise.all([
            prisma_1.prisma.employeeExit.count({ where }),
            prisma_1.prisma.employeeExit.findMany({
                where,
                include: {
                    employee: {
                        include: { department: true },
                    },
                    checklists: {
                        orderBy: { createdAt: "asc" },
                    },
                },
                orderBy: { createdAt: "desc" },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(exits, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(exits);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list offboarding records." });
    }
});
// POST /api/offboarding/exits (Initiate Employee Exit)
exports.offboardingRouter.post("/exits", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { employeeId, resignationDate, lastWorkingDay, reason, exitType, noticePeriodDays, fnfSettlementAmount, } = req.body;
        if (!employeeId || !reason) {
            return res.status(400).json({ error: "Employee and exit reason are required." });
        }
        const emp = await prisma_1.prisma.employee.findUnique({ where: { id: employeeId } });
        if (!emp || (tenantId && emp.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Employee not found." });
        }
        // Auto-generate exit code (e.g. EXIT-8491)
        const randomCode = Math.floor(1000 + Math.random() * 9000);
        const exitCode = `EXIT-${randomCode}`;
        const resDate = resignationDate ? new Date(resignationDate) : new Date();
        const lwdDate = lastWorkingDay ? new Date(lastWorkingDay) : new Date(Date.now() + 60 * 24 * 3600 * 1000);
        const exit = await prisma_1.prisma.employeeExit.create({
            data: {
                tenantId,
                employeeId,
                exitCode,
                resignationDate: resDate,
                lastWorkingDay: lwdDate,
                reason,
                exitType: exitType || "resignation",
                noticePeriodDays: noticePeriodDays ? Number(noticePeriodDays) : 60,
                fnfSettlementAmount: fnfSettlementAmount ? Number(fnfSettlementAmount) : 0,
                status: "serving_notice",
                checklists: {
                    create: DEFAULT_CHECKLIST_TEMPLATE.map((item) => ({
                        department: item.department,
                        title: item.title,
                        isCompleted: false,
                    })),
                },
            },
            include: {
                employee: { include: { department: true } },
                checklists: true,
            },
        });
        return res.status(201).json(exit);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to initiate offboarding." });
    }
});
// GET /api/offboarding/exits/:id (Exit details + checklist)
exports.offboardingRouter.get("/exits/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const exit = await prisma_1.prisma.employeeExit.findUnique({
            where: { id },
            include: {
                employee: { include: { department: true } },
                checklists: { orderBy: { createdAt: "asc" } },
            },
        });
        if (!exit || (tenantId && exit.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        return res.json(exit);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch exit details." });
    }
});
// PUT /api/offboarding/exits/:id (Update Exit Record)
exports.offboardingRouter.put("/exits/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const { resignationDate, lastWorkingDay, reason, exitType, noticePeriodDays } = req.body;
        const existing = await prisma_1.prisma.employeeExit.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        const updated = await prisma_1.prisma.employeeExit.update({
            where: { id },
            data: {
                ...(resignationDate ? { resignationDate: new Date(resignationDate) } : {}),
                ...(lastWorkingDay ? { lastWorkingDay: new Date(lastWorkingDay) } : {}),
                ...(reason !== undefined ? { reason } : {}),
                ...(exitType ? { exitType } : {}),
                ...(noticePeriodDays !== undefined ? { noticePeriodDays: Number(noticePeriodDays) } : {}),
            },
            include: {
                employee: { include: { department: true } },
                checklists: true,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update exit record." });
    }
});
// PUT /api/offboarding/exits/:id/clearance (Update Department Clearance)
exports.offboardingRouter.put("/exits/:id/clearance", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { department, isCleared, notes } = req.body; // department: "IT" | "Finance" | "HR" | "Admin"
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.employeeExit.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        const dataToUpdate = {};
        const now = isCleared ? new Date() : null;
        if (department === "IT") {
            if (isCleared) {
                // @bounded-exception: mutation-batch-or-cascade — Internal PUT /exits/:id/clearance (asset) requires complete scoped set for transactional/business integrity
                const unreturnedAssets = await prisma_1.prisma.asset.findMany({
                    where: {
                        tenantId: existing.tenantId,
                        assignedEmployeeId: existing.employeeId,
                        status: "assigned",
                    },
                });
                if (unreturnedAssets.length > 0) {
                    return res.status(400).json({
                        error: `IT Clearance blocked: Employee currently holds ${unreturnedAssets.length} unreturned company asset(s) [${unreturnedAssets.map((a) => `${a.name} (${a.assetTag})`).join(", ")}]. Mark assets returned before approving IT clearance.`,
                    });
                }
            }
            dataToUpdate.itClearance = Boolean(isCleared);
            dataToUpdate.itNotes = notes || existing.itNotes;
            dataToUpdate.itClearedAt = now;
        }
        else if (department === "Finance") {
            dataToUpdate.financeClearance = Boolean(isCleared);
            dataToUpdate.financeNotes = notes || existing.financeNotes;
            dataToUpdate.financeClearedAt = now;
        }
        else if (department === "HR") {
            dataToUpdate.hrClearance = Boolean(isCleared);
            dataToUpdate.hrNotes = notes || existing.hrNotes;
            dataToUpdate.hrClearedAt = now;
        }
        else if (department === "Admin") {
            dataToUpdate.adminClearance = Boolean(isCleared);
            dataToUpdate.adminNotes = notes || existing.adminNotes;
            dataToUpdate.adminClearedAt = now;
        }
        // Check if all clearances are complete
        const finalIT = department === "IT" ? isCleared : existing.itClearance;
        const finalFinance = department === "Finance" ? isCleared : existing.financeClearance;
        const finalHR = department === "HR" ? isCleared : existing.hrClearance;
        const finalAdmin = department === "Admin" ? isCleared : existing.adminClearance;
        if (finalIT && finalFinance && finalHR && finalAdmin && existing.status === "serving_notice") {
            dataToUpdate.status = "clearance_pending";
        }
        const updated = await prisma_1.prisma.employeeExit.update({
            where: { id },
            data: dataToUpdate,
            include: {
                employee: { include: { department: true } },
                checklists: true,
            },
        });
        return res.json({
            success: true,
            message: `${department} clearance ${isCleared ? "approved" : "revoked"}!`,
            exit: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update clearance." });
    }
});
// PUT /api/offboarding/exits/:id/checklist/:itemId (Toggle Checklist Item)
exports.offboardingRouter.put("/exits/:id/checklist/:itemId", auth_1.requireAuth, async (req, res) => {
    try {
        const { id, itemId } = req.params;
        const { isCompleted } = req.body;
        const tenantId = req.user?.tenantId;
        const userName = req.user?.email || "Manager";
        const existingItem = await prisma_1.prisma.exitChecklistItem.findUnique({
            where: { id: itemId },
            include: { exit: { select: { id: true, tenantId: true } } },
        });
        if (!existingItem || existingItem.exitId !== id || (tenantId && existingItem.exit?.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Checklist item not found." });
        }
        const updated = await prisma_1.prisma.exitChecklistItem.update({
            where: { id: itemId },
            data: {
                isCompleted: Boolean(isCompleted),
                completedBy: isCompleted ? userName : null,
                completedAt: isCompleted ? new Date() : null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update checklist item." });
    }
});
// POST /api/offboarding/exits/:id/settle-fnf & /api/offboarding/exits/:id/settle (1-Click Full & Final Settlement & Relieving - FN-057)
const handleFnfSettlement = async (req, res) => {
    try {
        const { id } = req.params;
        const { fnfSettlementAmount, exitInterviewNotes, adminOverride, overrideReason } = req.body || {};
        const tenantId = req.user?.tenantId;
        const exit = await prisma_1.prisma.employeeExit.findUnique({
            where: { id },
            include: { employee: true },
        });
        if (!exit || (tenantId && exit.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        // FIX-015: Enforce all 4 clearances + zero unreturned assets unless explicit Admin override with reason
        const pendingClearances = [];
        if (!exit.itClearance)
            pendingClearances.push("itClearance");
        if (!exit.financeClearance)
            pendingClearances.push("financeClearance");
        if (!exit.hrClearance)
            pendingClearances.push("hrClearance");
        if (!exit.adminClearance)
            pendingClearances.push("adminClearance");
        const unreturnedAssetsCount = await prisma_1.prisma.assetAssignment.count({
            where: {
                employeeId: exit.employeeId,
                returnedAt: null,
                status: { in: ["active", "assigned", "issued"] },
                asset: { tenantId: exit.tenantId },
            },
        });
        const callerRoles = Array.isArray(req.user?.roles)
            ? req.user.roles.map((r) => String(r).toLowerCase())
            : [];
        const canAdminOverride = callerRoles.some((r) => ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin"].includes(r));
        const hasValidOverride = Boolean(adminOverride) &&
            canAdminOverride &&
            typeof overrideReason === "string" &&
            overrideReason.trim().length >= 10;
        if ((pendingClearances.length > 0 || unreturnedAssetsCount > 0) && !hasValidOverride) {
            return res.status(409).json({
                error: "Cannot settle Full & Final until all department clearances are complete and assigned assets are returned (or an admin override with reason ≥10 chars is provided).",
                code: "OFFB_CLEARANCES_INCOMPLETE",
                pendingClearances,
                unreturnedAssetsCount,
            });
        }
        // Auto-generate Relieving Letter Code (e.g. REL-7482)
        const randomRelCode = Math.floor(1000 + Math.random() * 9000);
        const relievingLetterCode = exit.relievingLetterCode || `REL-${randomRelCode}`;
        const settledAmount = fnfSettlementAmount !== undefined ? Number(fnfSettlementAmount) : Number(exit.fnfSettlementAmount || 0);
        const overrideNote = hasValidOverride
            ? `\n[ADMIN OVERRIDE by ${req.user?.email || req.user?.userId} at ${new Date().toISOString()}]: ${String(overrideReason).trim()}`
            : "";
        // Execute atomic transaction: Update exit status, create FnfSettlement row, and mark employee terminated
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const updatedExit = await tx.employeeExit.update({
                where: { id },
                data: {
                    status: "completed",
                    fnfSettlementAmount: settledAmount,
                    fnfSettlementStatus: "paid",
                    fnfSettledAt: new Date(),
                    relievingLetterCode,
                    exitInterviewNotes: ((exitInterviewNotes || exit.exitInterviewNotes || "") + overrideNote).trim() || null,
                    itClearance: hasValidOverride ? true : exit.itClearance,
                    financeClearance: hasValidOverride ? true : exit.financeClearance,
                    hrClearance: hasValidOverride ? true : exit.hrClearance,
                    adminClearance: hasValidOverride ? true : exit.adminClearance,
                },
                include: {
                    employee: { include: { department: true } },
                    checklists: true,
                },
            });
            const existingSettlement = await tx.fnfSettlement.findFirst({
                where: { tenantId: exit.tenantId, exitId: exit.id },
                select: { id: true },
            });
            if (!existingSettlement) {
                const empName = [exit.employee?.firstName, exit.employee?.lastName].filter(Boolean).join(" ").trim() || "Employee";
                await tx.fnfSettlement.create({
                    data: {
                        tenantId: exit.tenantId,
                        exitId: exit.id,
                        employeeId: exit.employeeId,
                        employeeName: empName,
                        lastWorkingDay: exit.lastWorkingDay || new Date(),
                        resignationReason: exit.reason || null,
                        netPayable: settledAmount,
                        status: "paid",
                        remarks: overrideNote ? overrideNote.trim() : "Settled via offboarding workflow.",
                    },
                });
            }
            // Update Employee Status to Inactive / Terminated
            await tx.employee.update({
                where: { id: exit.employeeId },
                data: {
                    status: "terminated",
                },
            });
            return updatedExit;
        });
        // Formal Relieving Letter PDF Generation, Encryption & Storage (FN-057 / GAP-01)
        let relievingDocument = null;
        try {
            relievingDocument = await relieving_letter_service_1.RelievingLetterService.generateAndStoreRelievingLetter(exit.tenantId, result.id, req.user?.id);
        }
        catch (docErr) {
            console.warn(`[settle-fnf] Warning: Relieving letter PDF auto-generation deferred: ${docErr?.message}`);
        }
        return res.json({
            success: true,
            message: `Full & Final settlement of ₹${result.fnfSettlementAmount} completed for ${result.employee.firstName}! Relieving Letter code ${result.relievingLetterCode} generated.`,
            exit: result,
            relievingDocument,
        });
    }
    catch (err) {
        console.error("[settle-fnf] error:", err);
        return res.status(500).json({ error: err.message || "Failed to settle FnF." });
    }
};
exports.offboardingRouter.post("/exits/:id/settle-fnf", auth_1.requireAuth, handleFnfSettlement);
exports.offboardingRouter.post("/exits/:id/settle", auth_1.requireAuth, handleFnfSettlement);
// GET /api/offboarding/exits/:id/relieving-letter (Retrieve or regenerate formal relieving letter metadata)
exports.offboardingRouter.get("/exits/:id/relieving-letter", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const exit = await prisma_1.prisma.employeeExit.findUnique({
            where: { id },
            include: { employee: true },
        });
        if (!exit || exit.tenantId !== tenantId) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        // Look up existing StoredDocument or CompanyDocument
        const existingCompanyDoc = await prisma_1.prisma.companyDocument.findFirst({
            where: {
                tenantId,
                employeeId: exit.employeeId,
                category: "Exit & Relieving",
            },
            orderBy: { createdAt: "desc" },
        });
        if (existingCompanyDoc) {
            return res.json({
                success: true,
                relievingLetterCode: exit.relievingLetterCode || existingCompanyDoc.documentCode,
                companyDocumentId: existingCompanyDoc.id,
                downloadUrl: existingCompanyDoc.fileUrl,
                fileName: existingCompanyDoc.fileName,
                status: existingCompanyDoc.status,
                issuedAt: existingCompanyDoc.createdAt,
            });
        }
        // If exit is completed or settled, generate and store on-demand
        if (exit.status === "completed" || exit.fnfSettlementStatus === "paid") {
            const generated = await relieving_letter_service_1.RelievingLetterService.generateAndStoreRelievingLetter(tenantId, exit.id, req.user?.id);
            return res.json({
                success: true,
                ...generated,
            });
        }
        return res.status(400).json({
            error: "Relieving letter cannot be issued until Full & Final settlement is completed.",
            status: exit.status,
        });
    }
    catch (err) {
        console.error("[get-relieving-letter] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch relieving letter." });
    }
});
// DELETE /api/offboarding/exits/:id (Delete exit case)
exports.offboardingRouter.delete("/exits/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.employeeExit.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Exit record not found." });
        }
        if (existing.status === "completed") {
            return res.status(400).json({ error: "Cannot delete an already completed and relieved exit record." });
        }
        await prisma_1.prisma.employeeExit.delete({ where: { id } });
        return res.json({ success: true, message: "Exit record deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete exit record." });
    }
});
// GET /api/offboarding/summary (Aggregate exit metrics)
exports.offboardingRouter.get("/summary", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (employeeExit) totals
        const allExits = await prisma_1.prisma.employeeExit.findMany({ where: { tenantId } });
        const servingNoticeCount = allExits.filter((e) => e.status === "serving_notice").length;
        const clearancePendingCount = allExits.filter((e) => e.status === "clearance_pending").length;
        const completedCount = allExits.filter((e) => e.status === "completed").length;
        let totalFnfAmount = 0;
        for (const e of allExits) {
            totalFnfAmount += Number(e.fnfSettlementAmount) || 0;
        }
        return res.json({
            totalExits: allExits.length,
            servingNoticeCount,
            clearancePendingCount,
            completedCount,
            totalFnfAmount,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate offboarding summary." });
    }
});
