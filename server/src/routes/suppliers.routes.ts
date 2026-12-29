import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, requirePermission, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { resolveTenantId } from "../lib/tenant";
import { requireRetailPermission } from "../lib/retail-schema-guard";

import { parsePaginationParams, formatPaginatedResponse } from "../lib/pagination";
import { requireCoreModule } from "../middleware/entitlements";
import {
  approveAndProvisionPartnerLogin,
  revokePartnerPortalLogin,
} from "../services/partner-portal-auth.service";

function canManagePartnerPortal(req: AuthRequest): boolean {
  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  return roles.some((r) =>
    ["superadmin", "admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner", "hradmin", "hrmanager", "manager"].includes(r)
  );
}

export const suppliersRouter = Router();

// Enforce Request-Scoped Tenant Context and Product POS Entitlement on all supplier endpoints
suppliersRouter.use(requireAuth, resolveTenantContext, requireCoreModule("commerce"));

/**
 * GET /api/suppliers
 * List all suppliers for the active tenant with search and analytics (Stocky Rule 0: Universal Query Contract)
 */
suppliersRouter.get("/", requireRetailPermission("procurement.vendors.view", "vendor"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "createdAt", 50);
    const where: any = { tenantId };

    const searchQuery = pagination.search || (typeof req.query.search === "string" ? req.query.search.trim() : "");
    if (searchQuery) {
      where.OR = [
        { name: { contains: searchQuery } },
        { email: { contains: searchQuery } },
        { phone: { contains: searchQuery } },
        { gstin: { contains: searchQuery } },
        { city: { contains: searchQuery } },
      ];
    }

    const sortField = ["name", "email", "phone", "city", "createdAt", "updatedAt"].includes(pagination.sortField)
      ? pagination.sortField
      : "createdAt";

    const [total, suppliers] = await Promise.all([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where,
        include: {
          _count: { select: { purchases: true } },
          purchases: {
            select: { total: true, paidAmount: true, paymentStatus: true, status: true },
          },
        },
        orderBy: { [sortField]: pagination.sortType },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    const formatted = suppliers.map((s) => {
      const activePurchases = s.purchases.filter((p) => p.status !== "cancelled");
      const totalPurchasesAmount = activePurchases.reduce((sum, p) => sum + Number(p.total || 0), 0);
      const totalPaid = activePurchases.reduce((sum, p) => sum + Number(p.paidAmount || 0), 0);
      const outstandingBalance = Math.max(0, totalPurchasesAmount - totalPaid);
      return {
        id: s.id,
        name: s.name,
        email: s.email || "",
        phone: s.phone || "",
        gstin: s.gstin || "",
        address: s.address || "",
        city: s.city || "",
        country: s.country || "India",
        purchasesCount: s._count.purchases,
        totalPurchasesAmount,
        totalPaid,
        outstandingBalance,
        portalUserId: s.portalUserId || null,
        portalApprovalStatus: s.portalApprovalStatus || "pending",
        portalLoginEnabled: Boolean(s.portalLoginEnabled),
        portalApprovedAt: s.portalApprovedAt ? s.portalApprovedAt.toISOString() : null,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      };
    });

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(formatted, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json({ data: formatted });
  } catch (err: any) {
    console.error("GET /api/suppliers error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch suppliers" });
  }
});

/**
 * GET /api/suppliers/ap-summary
 * Tenant-wide Accounts Payable summary: total payable, total paid, outstanding balance,
 * and count of suppliers with open payables. Used by the AP KPI card on the Purchases page.
 */
suppliersRouter.get("/ap-summary", requireRetailPermission("procurement.vendors.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /ap-summary (purchase) totals
    const purchases = await prisma.purchase.findMany({
      where: { tenantId, status: { not: "cancelled" } },
      select: { total: true, paidAmount: true, paymentStatus: true, supplierId: true },
    });

    const totalPayable = purchases.reduce((s, p) => s + Number(p.total || 0), 0);
    const totalPaid = purchases.reduce((s, p) => s + Number(p.paidAmount || 0), 0);
    const outstanding = Math.max(0, totalPayable - totalPaid);
    const unpaidCount = purchases.filter((p) => p.paymentStatus !== "paid").length;
    const suppliersWithOpenAP = new Set(
      purchases.filter((p) => p.paymentStatus !== "paid" && p.supplierId).map((p) => p.supplierId)
    ).size;

    return res.json({
      data: {
        totalPayable,
        totalPaid,
        outstanding,
        unpaidCount,
        suppliersWithOpenAP,
      },
    });
  } catch (err: any) {
    console.error("GET /api/suppliers/ap-summary error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch AP summary" });
  }
});

/**
 * GET /api/suppliers/:id
 * Get single supplier with purchase orders history
 */
suppliersRouter.get("/:id", requireRetailPermission("procurement.vendors.view", "vendor"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const supplier = await prisma.supplier.findFirst({
      where: { id, tenantId },
      include: {
        purchases: {
          include: {
            warehouse: { select: { name: true } },
            _count: { select: { details: true } },
            payments: { orderBy: { paidAt: "asc" } },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
    });

    if (!supplier) {
      return res.status(404).json({ error: "Supplier not found" });
    }

    // Compute AP metrics for this supplier
    const activePurchases = supplier.purchases.filter((p) => p.status !== "cancelled");
    const totalPayable = activePurchases.reduce((s, p) => s + Number(p.total || 0), 0);
    const totalPaid = activePurchases.reduce((s, p) => s + Number(p.paidAmount || 0), 0);
    const outstandingBalance = Math.max(0, totalPayable - totalPaid);

    return res.json({
      data: {
        ...supplier,
        apMetrics: { totalPayable, totalPaid, outstandingBalance },
      },
    });
  } catch (err: any) {
    console.error("GET /api/suppliers/:id error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch supplier details" });
  }
});

/**
 * POST /api/suppliers
 * Create a new supplier record
 */
suppliersRouter.post("/", requirePermission("procurement.vendors.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, email, phone, gstin, address, city, country } = req.body;

    if (!name || String(name).trim() === "") {
      return res.status(400).json({ error: "Supplier name is required" });
    }

    const supplier = await prisma.supplier.create({
      data: {
        tenantId,
        name: String(name).trim(),
        email: email ? String(email).trim().toLowerCase() : null,
        phone: phone ? String(phone).trim() : null,
        gstin: gstin ? String(gstin).trim().toUpperCase() : null,
        address: address ? String(address).trim() : null,
        city: city ? String(city).trim() : null,
        country: country ? String(country).trim() : "India",
      },
    });

    let portalAccess: any = null;
    if (req.body?.approvePortalLogin && canManagePartnerPortal(req) && supplier.email) {
      portalAccess = await approveAndProvisionPartnerLogin({
        tenantId,
        kind: "vendor",
        recordId: supplier.id,
        password: req.body?.portalPassword,
        approvedByUserId: req.user!.userId,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Supplier created successfully",
      data: {
        ...supplier,
        portalApprovalStatus: portalAccess?.portalApprovalStatus || supplier.portalApprovalStatus,
        portalLoginEnabled: portalAccess?.portalLoginEnabled ?? supplier.portalLoginEnabled,
        portalUserId: portalAccess?.userId || supplier.portalUserId,
      },
      ...(portalAccess ? { portalAccess } : {}),
    });
  } catch (err: any) {
    console.error("POST /api/suppliers error:", err);
    return res.status(500).json({ error: err.message || "Failed to create supplier" });
  }
});

/**
 * PUT /api/suppliers/:id
 * Update an existing supplier
 */
suppliersRouter.put("/:id", requirePermission("procurement.vendors.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, email, phone, gstin, address, city, country } = req.body;

    const existing = await prisma.supplier.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Supplier not found or unauthorized" });
    }

    const updated = await prisma.supplier.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: String(name).trim() }),
        ...(email !== undefined && { email: email ? String(email).trim() : null }),
        ...(phone !== undefined && { phone: phone ? String(phone).trim() : null }),
        ...(gstin !== undefined && { gstin: gstin ? String(gstin).trim().toUpperCase() : null }),
        ...(address !== undefined && { address: address ? String(address).trim() : null }),
        ...(city !== undefined && { city: city ? String(city).trim() : null }),
        ...(country !== undefined && { country: country ? String(country).trim() : "India" }),
      },
    });

    return res.json({
      success: true,
      message: "Supplier updated successfully",
      data: updated,
    });
  } catch (err: any) {
    console.error("PUT /api/suppliers/:id error:", err);
    return res.status(500).json({ error: err.message || "Failed to update supplier" });
  }
});

/**
 * DELETE /api/suppliers/:id
 * Delete supplier if no purchases linked
 */
suppliersRouter.delete("/:id", requirePermission("procurement.vendors.delete"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.supplier.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { purchases: true } } },
    });

    if (!existing) {
      return res.status(404).json({ error: "Supplier not found or unauthorized" });
    }

    if (existing._count.purchases > 0) {
      return res.status(400).json({
        error: `Cannot delete supplier: ${existing._count.purchases} purchase orders are linked to this supplier.`,
      });
    }

    await prisma.supplier.delete({ where: { id } });

    return res.json({
      success: true,
      message: "Supplier removed successfully",
    });
  } catch (err: any) {
    console.error("DELETE /api/suppliers/:id error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete supplier" });
  }
});

/**
 * POST /api/suppliers/:id/portal-access
 * Tenant Admin approves & enables (or suspends/revokes) workspace login for a Vendor/Supplier.
 * Body: { action: "approve" | "reset_password" | "suspend" | "revoke", password?: string }
 */
suppliersRouter.post("/:id/portal-access", requirePermission("procurement.vendors.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    if (!canManagePartnerPortal(req)) {
      return res.status(403).json({ error: "Only workspace administrators can manage vendor portal login access." });
    }

    const { id } = req.params;
    const action = String(req.body?.action || "approve").toLowerCase();

    if (action === "approve" || action === "enable" || action === "reset_password") {
      const result = await approveAndProvisionPartnerLogin({
        tenantId,
        kind: "vendor",
        recordId: id,
        password: req.body?.password,
        approvedByUserId: req.user!.userId,
      });
      return res.json({
        success: true,
        message: result.accountCreated
          ? "Vendor approved and workspace login account created."
          : "Vendor portal login approved and activated.",
        data: result,
      });
    }

    if (action === "suspend" || action === "revoke" || action === "disable") {
      const result = await revokePartnerPortalLogin({
        tenantId,
        kind: "vendor",
        recordId: id,
        status: action === "revoke" ? "pending" : "suspended",
      });
      return res.json({
        success: true,
        message: "Vendor portal login access disabled.",
        data: result,
      });
    }

    return res.status(400).json({ error: "Invalid action. Use 'approve', 'reset_password', 'suspend', or 'revoke'." });
  } catch (err: any) {
    console.error("POST /api/suppliers/:id/portal-access error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to update vendor portal access" });
  }
});
