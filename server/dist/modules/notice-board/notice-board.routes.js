"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noticeBoardRouter = void 0;
const express_1 = require("express");
const notice_board_service_1 = require("./notice-board.service");
const auth_1 = require("../../middleware/auth");
const tenant_context_middleware_1 = require("../../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../../middleware/domain-rbac.middleware");
const prisma_1 = require("../../prisma");
const db = prisma_1.rawPrisma || prisma_1.prisma;
exports.noticeBoardRouter = (0, express_1.Router)();
const requireNoticeManager = (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowedRoles: ["manager"],
    allowedPermissions: ["hrm.notices.manage", "tenant.notices.manage"],
    deniedMessage: "Forbidden: HR Administrator, Manager, or Workspace Admin privileges are required to manage notices.",
});
exports.noticeBoardRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// 1. Get Notice Board statistics
exports.noticeBoardRouter.get("/stats", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const stats = await notice_board_service_1.NoticeBoardService.getNoticeStats(tenantId);
        res.json(stats);
    }
    catch (err) {
        res.status(500).json({ error: err.message || "Failed to fetch notice board stats" });
    }
});
// 2. List notices with filters (mounts / and /notices)
const handleListNotices = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required" });
        const { category, priority, departmentId, search } = req.query;
        const notices = await notice_board_service_1.NoticeBoardService.listNotices(tenantId, {
            category: category ? String(category) : undefined,
            priority: priority ? String(priority) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            search: search ? String(search) : undefined,
        });
        res.json({ success: true, notices });
    }
    catch (err) {
        res.status(500).json({ error: err.message || "Failed to fetch notices" });
    }
};
exports.noticeBoardRouter.get("/", handleListNotices);
exports.noticeBoardRouter.get("/notices", handleListNotices);
// 3. Create a notice (mounts / and /notices)
const handleCreateNotice = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const notice = await notice_board_service_1.NoticeBoardService.createNotice(tenantId, userId, req.body);
        res.status(201).json({ success: true, notice });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to create notice" });
    }
};
exports.noticeBoardRouter.post("/", requireNoticeManager, handleCreateNotice);
exports.noticeBoardRouter.post("/notices", requireNoticeManager, handleCreateNotice);
// 4. Get a single notice (mounts /:id and /notices/:id)
const handleGetNotice = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required" });
        const notice = await notice_board_service_1.NoticeBoardService.getNotice(tenantId, id);
        res.json({ notice });
    }
    catch (err) {
        res.status(404).json({ error: err.message || "Notice not found" });
    }
};
exports.noticeBoardRouter.get("/notices/:id", handleGetNotice);
exports.noticeBoardRouter.get("/:id", handleGetNotice);
// 4b. Update a notice (mounts PUT /:id and PUT /notices/:id)
const handleUpdateNotice = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const notice = await notice_board_service_1.NoticeBoardService.updateNotice(tenantId, id, userId, req.body || {});
        res.json({ success: true, notice });
    }
    catch (err) {
        res.status(err?.message === "Notice not found" ? 404 : 400).json({ error: err.message || "Failed to update notice" });
    }
};
exports.noticeBoardRouter.put("/notices/:id", requireNoticeManager, handleUpdateNotice);
exports.noticeBoardRouter.put("/:id", requireNoticeManager, handleUpdateNotice);
// 5. Acknowledge a notice (mounts /:id/acknowledge and /notices/:id/acknowledge)
const handleAcknowledgeNotice = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const { id } = req.params;
        const { comments } = req.body || {};
        if (!tenantId || !req.user?.userId)
            return res.status(400).json({ error: "Tenant and user context required" });
        const emp = await db.employee.findFirst({
            where: {
                tenantId,
                OR: [
                    { userId: req.user.userId },
                    ...(req.user.email ? [{ email: req.user.email.toLowerCase() }] : []),
                ],
            },
            select: { id: true },
        });
        const employeeId = emp?.id;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee profile is required to acknowledge this notice" });
        }
        const ack = await notice_board_service_1.NoticeBoardService.acknowledgeNotice(tenantId, id, employeeId, comments);
        res.status(201).json({ success: true, acknowledgement: ack });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to acknowledge notice" });
    }
};
exports.noticeBoardRouter.post("/notices/:id/acknowledge", handleAcknowledgeNotice);
exports.noticeBoardRouter.post("/:id/acknowledge", handleAcknowledgeNotice);
// 6. Delete a notice (mounts DELETE /:id and DELETE /notices/:id)
const handleDeleteNotice = async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        await notice_board_service_1.NoticeBoardService.deleteNotice(tenantId, id, userId);
        res.json({ success: true, message: "Notice deleted successfully" });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to delete notice" });
    }
};
exports.noticeBoardRouter.delete("/notices/:id", requireNoticeManager, handleDeleteNotice);
exports.noticeBoardRouter.delete("/:id", requireNoticeManager, handleDeleteNotice);
