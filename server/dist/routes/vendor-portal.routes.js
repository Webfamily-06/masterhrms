"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.vendorPortalRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
exports.vendorPortalRouter = (0, express_1.Router)();
exports.vendorPortalRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
async function resolveAuthenticatedVendor(req, res) {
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
    const supplier = await prisma_1.prisma.supplier.findFirst({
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
exports.vendorPortalRouter.get("/my-profile", async (req, res) => {
    try {
        const supplier = await resolveAuthenticatedVendor(req, res);
        if (!supplier)
            return;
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
    }
    catch (err) {
        console.error("[vendor-portal/my-profile] Error:", err);
        return res.status(500).json({ error: "Failed to load vendor profile." });
    }
});
exports.vendorPortalRouter.get("/my-summary", async (req, res) => {
    try {
        const supplier = await resolveAuthenticatedVendor(req, res);
        if (!supplier)
            return;
        const tenantId = req.user.tenantId;
        const [purchases, returns, debitNotes] = await Promise.all([
            prisma_1.prisma.purchase.findMany({
                where: { tenantId, supplierId: supplier.id },
                orderBy: { createdAt: "desc" },
                take: 50,
            }),
            prisma_1.prisma.purchaseReturn.findMany({
                where: { tenantId, supplierId: supplier.id },
                orderBy: { createdAt: "desc" },
                take: 25,
            }),
            prisma_1.prisma.debitNote.findMany({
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
                reference: p.reference || p.invoiceNo || p.id.slice(0, 8).toUpperCase(),
                status: p.status,
                paymentStatus: p.paymentStatus,
                total: Number(p.total || 0),
                paidAmount: Number(p.paidAmount || 0),
                createdAt: p.createdAt,
            })),
        });
    }
    catch (err) {
        console.error("[vendor-portal/my-summary] Error:", err);
        return res.status(500).json({ error: "Failed to load vendor summary." });
    }
});
