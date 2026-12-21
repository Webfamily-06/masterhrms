import { Router, Response } from "express";
import { NoticeBoardService } from "./notice-board.service";
import { requireAuth, AuthRequest } from "../../middleware/auth";
import { resolveTenantContext } from "../../middleware/tenant-context.middleware";
import { requireHrAdminGuard } from "../../middleware/domain-rbac.middleware";
import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";

const db = rawPrisma || proxiedPrisma;
export const noticeBoardRouter = Router();

const requireNoticeManager = requireHrAdminGuard({
  allowedRoles: ["manager"],
  allowedPermissions: ["hrm.notices.manage", "tenant.notices.manage"],
  deniedMessage: "Forbidden: HR Administrator, Manager, or Workspace Admin privileges are required to manage notices.",
});

noticeBoardRouter.use(requireAuth as any, resolveTenantContext as any);

// 1. Get Notice Board statistics
noticeBoardRouter.get("/stats", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const stats = await NoticeBoardService.getNoticeStats(tenantId);
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to fetch notice board stats" });
  }
});

// 2. List notices with filters (mounts / and /notices)
const handleListNotices = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required" });

    const { category, priority, departmentId, search } = req.query;
    const notices = await NoticeBoardService.listNotices(tenantId, {
      category: category ? String(category) : undefined,
      priority: priority ? String(priority) : undefined,
      departmentId: departmentId ? String(departmentId) : undefined,
      search: search ? String(search) : undefined,
    });

    res.json({ success: true, notices });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to fetch notices" });
  }
};

noticeBoardRouter.get("/", handleListNotices);
noticeBoardRouter.get("/notices", handleListNotices);

// 3. Create a notice (mounts / and /notices)
const handleCreateNotice = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const notice = await NoticeBoardService.createNotice(tenantId, userId, req.body);
    res.status(201).json({ success: true, notice });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to create notice" });
  }
};

noticeBoardRouter.post("/", requireNoticeManager as any, handleCreateNotice);
noticeBoardRouter.post("/notices", requireNoticeManager as any, handleCreateNotice);

// 4. Get a single notice (mounts /:id and /notices/:id)
const handleGetNotice = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { id } = req.params;

    if (!tenantId) return res.status(400).json({ error: "Tenant context required" });

    const notice = await NoticeBoardService.getNotice(tenantId, id);
    res.json({ notice });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Notice not found" });
  }
};
noticeBoardRouter.get("/notices/:id", handleGetNotice);
noticeBoardRouter.get("/:id", handleGetNotice);

// 4b. Update a notice (mounts PUT /:id and PUT /notices/:id)
const handleUpdateNotice = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const notice = await NoticeBoardService.updateNotice(tenantId, id, userId, req.body || {});
    res.json({ success: true, notice });
  } catch (err: any) {
    res.status(err?.message === "Notice not found" ? 404 : 400).json({ error: err.message || "Failed to update notice" });
  }
};
noticeBoardRouter.put("/notices/:id", requireNoticeManager as any, handleUpdateNotice);
noticeBoardRouter.put("/:id", requireNoticeManager as any, handleUpdateNotice);

// 5. Acknowledge a notice (mounts /:id/acknowledge and /notices/:id/acknowledge)
const handleAcknowledgeNotice = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { id } = req.params;
    const { comments } = req.body || {};

    if (!tenantId || !req.user?.userId) return res.status(400).json({ error: "Tenant and user context required" });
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

    const ack = await NoticeBoardService.acknowledgeNotice(tenantId, id, employeeId, comments);
    res.status(201).json({ success: true, acknowledgement: ack });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to acknowledge notice" });
  }
};
noticeBoardRouter.post("/notices/:id/acknowledge", handleAcknowledgeNotice);
noticeBoardRouter.post("/:id/acknowledge", handleAcknowledgeNotice);

// 6. Delete a notice (mounts DELETE /:id and DELETE /notices/:id)
const handleDeleteNotice = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    await NoticeBoardService.deleteNotice(tenantId, id, userId);
    res.json({ success: true, message: "Notice deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to delete notice" });
  }
};
noticeBoardRouter.delete("/notices/:id", requireNoticeManager as any, handleDeleteNotice);
noticeBoardRouter.delete("/:id", requireNoticeManager as any, handleDeleteNotice);
