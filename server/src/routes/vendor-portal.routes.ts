import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";

export const vendorPortalRouter = Router();

vendorPortalRouter.use(requireAuth, resolveTenantContext as any);

async function resolveAuthenticatedVendor(req: AuthRequest, res: Response) {
  const tenantId = req.user?.tenantId;
  const email = req.user?.email;
  const userId = req.user?.userId;

  if (!tenantId || !email) {
    res.status(401).json({
      error: "Authentication required with valid workspace context.",
      code: "INVALID_SESSION",
    });
    return null;
  }

  const supplier = await prisma.supplier.findFirst({
    where: {
      tenantId,
      OR: [
        ...(userId ? [{ portalUserId: userId }] : []),
        { email: email.trim().toLowerCase() },
        { email: email.trim() },
      ],
    },
  });

  if (!supplier) {
    res.status(403).json({
      error: "Access denied: No vendor account is linked to your verified credentials in this workspace.",
      code: "VENDOR_NOT_LINKED",
    });
    return null;
  }

  if (supplier.portalApprovalStatus !== "approved" || !supplier.portalLoginEnabled) {
    res.status(403).json({
      error: "Access denied: Your vendor portal access is pending approval or has been disabled.",
      code: "VENDOR_APPROVAL_REQUIRED",
    });
    return null;
  }

  return supplier;
}

vendorPortalRouter.get("/my-profile", async (req: AuthRequest, res: Response) => {
  try {
    const supplier = await resolveAuthenticatedVendor(req, res);
    if (!supplier) return;
    return res.json({
      id: supplier.id,
      name: supplier.name,
      email: supplier.email,
      phone: supplier.phone,
      gstin: supplier.gstin,
      address: supplier.address,
      city: supplier.city,
      country: supplier.country,
      portalApprovalStatus: supplier.portalApprovalStatus,
      portalApprovedAt: supplier.portalApprovedAt,
      createdAt: supplier.createdAt,
    });
  } catch (err: any) {
    console.error("[vendor-portal/my-profile] Error:", err);
    return res.status(500).json({ error: "Failed to load vendor profile." });
  }
});

vendorPortalRouter.get("/my-summary", async (req: AuthRequest, res: Response) => {
  try {
    const supplier = await resolveAuthenticatedVendor(req, res);
    if (!supplier) return;
    const tenantId = req.user!.tenantId!;

    const [purchases, returns, debitNotes] = await Promise.all([
      prisma.purchase.findMany({
        where: { tenantId, supplierId: supplier.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.purchaseReturn.findMany({
        where: { tenantId, supplierId: supplier.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.debitNote.findMany({
        where: { tenantId, supplierId: supplier.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const activePurchases = purchases.filter((p) => p.status !== "cancelled");
    const totalBilled = activePurchases.reduce((s, p) => s + Number(p.total || 0), 0);
    const totalPaid = activePurchases.reduce((s, p) => s + Number(p.paidAmount || 0), 0);
    const outstandingBalance = Math.max(0, totalBilled - totalPaid);

    return res.json({
      vendor: {
        id: supplier.id,
        name: supplier.name,
        email: supplier.email,
        phone: supplier.phone,
        gstin: supplier.gstin,
        city: supplier.city,
        country: supplier.country,
      },
      stats: {
        totalOrders: activePurchases.length,
        totalBilled,
        totalPaid,
        outstandingBalance,
        returnsCount: returns.length,
        debitNotesCount: debitNotes.length,
      },
      recentPurchases: purchases.slice(0, 15).map((p) => ({
        id: p.id,
        reference: (p as any).reference || (p as any).invoiceNo || p.id.slice(0, 8).toUpperCase(),
        status: p.status,
        paymentStatus: p.paymentStatus,
        total: Number(p.total || 0),
        paidAmount: Number(p.paidAmount || 0),
        createdAt: p.createdAt,
      })),
    });
  } catch (err: any) {
    console.error("[vendor-portal/my-summary] Error:", err);
    return res.status(500).json({ error: "Failed to load vendor summary." });
  }
});
