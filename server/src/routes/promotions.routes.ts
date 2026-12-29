/**
 * Retail Promotions Suite Routes (`/api/promotions`)
 *
 * Tenant-scoped retail promotions completely decoupled from SaaS billing `Coupon`:
 *   - Discount Plans (`/discount-plans`)
 *   - Automatic & Plan Discounts (`/discounts`)
 *   - Retail Coupons (`/coupons`)
 *   - Stored-Value Gift Cards (`/gift-cards`) — masks codes (`••••XXXX`) for Cashiers!
 *   - Live Cart Evaluation (`/evaluate`)
 */

import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, requirePermission } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { resolveTenantId } from "../lib/tenant";
import { resolveStoreScope, StoreScopedRequest } from "../middleware/store-scope.middleware";
import { canRevealGiftCardCode, maskGiftCardCode, safeRetailQuery } from "../lib/retail-schema-guard";
import { PromotionPricingService } from "../services/promotion-pricing.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const promotionsRouter = Router();

promotionsRouter.use(requireAuth, resolveTenantContext, requireCoreModule("commerce"), resolveStoreScope);

// ═══════════════════════════════════════════════════════════════════════════
// LIVE CART EVALUATION (Used by POS v2 & Quotations)
// ═══════════════════════════════════════════════════════════════════════════
promotionsRouter.post("/evaluate", requirePermission("pos.terminal.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const result = await PromotionPricingService.evaluateCart({
      tenantId,
      warehouseId: req.body.warehouseId || req.storeScope?.activeWarehouseId || null,
      customerId: req.body.customerId || null,
      items: Array.isArray(req.body.items) ? req.body.items : [],
      couponCode: req.body.couponCode || null,
      giftCardCode: req.body.giftCardCode || null,
      giftCardId: req.body.giftCardId || null,
      manualDiscountPct: Number(req.body.manualDiscountPct || 0),
      manualDiscountAmt: Number(req.body.manualDiscountAmt || 0),
      orderTaxPct: req.body.orderTaxPct !== undefined ? Number(req.body.orderTaxPct) : undefined,
      shippingAmt: Number(req.body.shippingAmt || 0),
      roundOffEnabled: Boolean(req.body.roundOffEnabled),
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to evaluate promotions" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 1. DISCOUNT PLANS (`/api/promotions/discount-plans`)
// ═══════════════════════════════════════════════════════════════════════════
promotionsRouter.get("/discount-plans", requirePermission("promotions.plans.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const plans = await safeRetailQuery(
      () =>
        (prisma as any).discountPlan.findMany({
          where: { tenantId },
          include: {
            members: { include: { customer: { select: { id: true, name: true, email: true } } } },
            promotions: { select: { id: true, name: true, discountType: true, discountValue: true, isActive: true } },
          },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );
    return res.json(plans);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load discount plans" });
  }
});

promotionsRouter.post("/discount-plans", requirePermission("promotions.plans.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, description, isActive, customerIds } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Plan name is required" });

    const plan = await (prisma as any).discountPlan.create({
      data: {
        tenantId,
        name: String(name).trim(),
        description: description || null,
        isActive: isActive !== false,
        ...(Array.isArray(customerIds) && customerIds.length > 0
          ? {
              members: {
                create: customerIds.map((cid: string) => ({ tenantId, customerId: String(cid) })),
              },
            }
          : {}),
      },
      include: { members: true, promotions: true },
    });
    return res.status(201).json(plan);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Discount plan name already exists." });
    return res.status(500).json({ error: err.message || "Failed to create discount plan" });
  }
});

promotionsRouter.put("/discount-plans/:id", requirePermission("promotions.plans.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const { name, description, isActive, customerIds } = req.body;

    const exists = await (prisma as any).discountPlan.findFirst({ where: { id, tenantId } });
    if (!exists) return res.status(404).json({ error: "Discount plan not found" });

    await prisma.$transaction(async (tx: any) => {
      await tx.discountPlan.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        },
      });
      if (Array.isArray(customerIds)) {
        await tx.customerDiscountPlan.deleteMany({ where: { tenantId, discountPlanId: id } });
        if (customerIds.length > 0) {
          await tx.customerDiscountPlan.createMany({
            data: customerIds.map((cid: string) => ({ tenantId, discountPlanId: id, customerId: String(cid) })),
            skipDuplicates: true,
          });
        }
      }
    });

    const fresh = await (prisma as any).discountPlan.findFirst({
      where: { id, tenantId },
      include: { members: true, promotions: true },
    });
    return res.json(fresh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update discount plan" });
  }
});

promotionsRouter.delete("/discount-plans/:id", requirePermission("promotions.plans.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).discountPlan.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Discount plan not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete discount plan" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. AUTOMATIC & PLAN DISCOUNTS (`/api/promotions/discounts`)
// ═══════════════════════════════════════════════════════════════════════════
promotionsRouter.get("/discounts", requirePermission("promotions.discounts.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const discounts = await safeRetailQuery(
      () =>
        (prisma as any).retailPromotion.findMany({
          where: { tenantId },
          include: { discountPlan: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );
    return res.json(discounts);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load discounts" });
  }
});

promotionsRouter.post("/discounts", requirePermission("promotions.discounts.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const b = req.body;
    if (!b.name || b.discountValue === undefined) {
      return res.status(400).json({ error: "name and discountValue are required" });
    }
    const created = await (prisma as any).retailPromotion.create({
      data: {
        tenantId,
        name: String(b.name).trim(),
        mode: b.mode === "plan" ? "plan" : "automatic",
        discountPlanId: b.discountPlanId || null,
        discountType: b.discountType === "fixed" ? "fixed" : "percentage",
        discountValue: Number(b.discountValue),
        appliesTo: ["all", "category", "product"].includes(b.appliesTo) ? b.appliesTo : "all",
        targetIds: Array.isArray(b.targetIds) ? b.targetIds : [],
        daysOfWeek: Array.isArray(b.daysOfWeek) ? b.daysOfWeek : [],
        minQuantity: Math.max(1, Number(b.minQuantity || 1)),
        startsAt: b.startsAt ? new Date(b.startsAt) : null,
        endsAt: b.endsAt ? new Date(b.endsAt) : null,
        isActive: b.isActive !== false,
      },
      include: { discountPlan: true },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create discount" });
  }
});

promotionsRouter.put("/discounts/:id", requirePermission("promotions.discounts.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const b = req.body;
    const updated = await (prisma as any).retailPromotion.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(b.name !== undefined ? { name: String(b.name).trim() } : {}),
        ...(b.mode !== undefined ? { mode: b.mode === "plan" ? "plan" : "automatic" } : {}),
        ...(b.discountPlanId !== undefined ? { discountPlanId: b.discountPlanId || null } : {}),
        ...(b.discountType !== undefined ? { discountType: b.discountType === "fixed" ? "fixed" : "percentage" } : {}),
        ...(b.discountValue !== undefined ? { discountValue: Number(b.discountValue) } : {}),
        ...(b.appliesTo !== undefined ? { appliesTo: b.appliesTo } : {}),
        ...(b.targetIds !== undefined ? { targetIds: b.targetIds } : {}),
        ...(b.daysOfWeek !== undefined ? { daysOfWeek: b.daysOfWeek } : {}),
        ...(b.minQuantity !== undefined ? { minQuantity: Math.max(1, Number(b.minQuantity)) } : {}),
        ...(b.startsAt !== undefined ? { startsAt: b.startsAt ? new Date(b.startsAt) : null } : {}),
        ...(b.endsAt !== undefined ? { endsAt: b.endsAt ? new Date(b.endsAt) : null } : {}),
        ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: "Discount not found" });
    const fresh = await (prisma as any).retailPromotion.findFirst({ where: { id: req.params.id, tenantId }, include: { discountPlan: true } });
    return res.json(fresh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update discount" });
  }
});

promotionsRouter.delete("/discounts/:id", requirePermission("promotions.discounts.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).retailPromotion.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Discount not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete discount" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 3. RETAIL COUPONS (`/api/promotions/coupons`) — NEVER touches SaaS Coupon!
// ═══════════════════════════════════════════════════════════════════════════
promotionsRouter.get("/coupons", requirePermission("promotions.coupons.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const coupons = await safeRetailQuery(
      () => (prisma as any).retailCoupon.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) }),
      [] as any[]
    );
    return res.json(coupons);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load retail coupons" });
  }
});

promotionsRouter.post("/coupons", requirePermission("promotions.coupons.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const b = req.body;
    if (!b.name || !b.code || b.discountValue === undefined) {
      return res.status(400).json({ error: "name, code, and discountValue are required" });
    }
    const created = await (prisma as any).retailCoupon.create({
      data: {
        tenantId,
        name: String(b.name).trim(),
        code: String(b.code).trim().toUpperCase(),
        discountType: b.discountType === "fixed" ? "fixed" : "percentage",
        discountValue: Number(b.discountValue),
        minOrderAmount: b.minOrderAmount ? Number(b.minOrderAmount) : null,
        maxDiscount: b.maxDiscount ? Number(b.maxDiscount) : null,
        usageLimit: b.usageLimit ? Number(b.usageLimit) : null,
        validFrom: b.validFrom ? new Date(b.validFrom) : null,
        validUntil: b.validUntil ? new Date(b.validUntil) : null,
        isActive: b.isActive !== false,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Coupon code already exists." });
    return res.status(500).json({ error: err.message || "Failed to create coupon" });
  }
});

promotionsRouter.put("/coupons/:id", requirePermission("promotions.coupons.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const b = req.body;
    const updated = await (prisma as any).retailCoupon.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(b.name !== undefined ? { name: String(b.name).trim() } : {}),
        ...(b.code !== undefined ? { code: String(b.code).trim().toUpperCase() } : {}),
        ...(b.discountType !== undefined ? { discountType: b.discountType === "fixed" ? "fixed" : "percentage" } : {}),
        ...(b.discountValue !== undefined ? { discountValue: Number(b.discountValue) } : {}),
        ...(b.minOrderAmount !== undefined ? { minOrderAmount: b.minOrderAmount ? Number(b.minOrderAmount) : null } : {}),
        ...(b.maxDiscount !== undefined ? { maxDiscount: b.maxDiscount ? Number(b.maxDiscount) : null } : {}),
        ...(b.usageLimit !== undefined ? { usageLimit: b.usageLimit ? Number(b.usageLimit) : null } : {}),
        ...(b.validFrom !== undefined ? { validFrom: b.validFrom ? new Date(b.validFrom) : null } : {}),
        ...(b.validUntil !== undefined ? { validUntil: b.validUntil ? new Date(b.validUntil) : null } : {}),
        ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: "Coupon not found" });
    const fresh = await (prisma as any).retailCoupon.findFirst({ where: { id: req.params.id, tenantId } });
    return res.json(fresh);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update coupon" });
  }
});

promotionsRouter.delete("/coupons/:id", requirePermission("promotions.coupons.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).retailCoupon.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Coupon not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete coupon" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 4. GIFT CARDS (`/api/promotions/gift-cards`) — Cashier Code Masking (`••••XXXX`)
// ═══════════════════════════════════════════════════════════════════════════
promotionsRouter.get("/gift-cards", requirePermission("promotions.gift_cards.view"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const reveal = canRevealGiftCardCode(req);

    const cards = await safeRetailQuery(
      () =>
        (prisma as any).giftCard.findMany({
          where: { tenantId },
          include: {
            customer: { select: { id: true, name: true, email: true, phone: true } },
            transactions: { orderBy: { createdAt: "desc" }, take: 10 },
          },
          orderBy: { createdAt: "desc" },
          take: resolveSafeTake(req),
          skip: resolveSafeSkip(req, resolveSafeTake(req)),
        }),
      [] as any[]
    );

    const formatted = cards.map((c: any) => ({
      id: c.id,
      code: maskGiftCardCode(c.code, reveal),
      codeMasked: !reveal,
      customerId: c.customerId,
      customerName: c.customer?.name || "Anyone (Bearer)",
      initialBalance: Number(c.initialBalance || 0),
      currentBalance: Number(c.currentBalance || 0),
      expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString() : null,
      status: c.status,
      notes: c.notes || "",
      transactions: (c.transactions || []).map((t: any) => ({
        id: t.id,
        type: t.type,
        amount: Number(t.amount),
        saleId: t.saleId,
        notes: t.notes,
        createdAt: t.createdAt,
      })),
      createdAt: c.createdAt,
    }));

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load gift cards" });
  }
});

promotionsRouter.post("/gift-cards", requirePermission("promotions.gift_cards.create"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { code, customerId, initialBalance, expiresAt, notes } = req.body;
    const balance = Number(initialBalance || 0);
    if (balance <= 0) return res.status(400).json({ error: "Initial balance must be greater than 0" });

    const generatedCode = String(
      code || `GC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    )
      .trim()
      .toUpperCase();

    const created = await (prisma as any).giftCard.create({
      data: {
        tenantId,
        code: generatedCode,
        customerId: customerId || null,
        initialBalance: balance,
        currentBalance: balance,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        status: "active",
        notes: notes || null,
        transactions: {
          create: {
            tenantId,
            type: "issue",
            amount: balance,
            notes: "Initial gift card issue",
            createdById: req.user?.userId || null,
          },
        },
      },
      include: { customer: true, transactions: true },
    });

    return res.status(201).json(created);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Gift card code already exists." });
    return res.status(500).json({ error: err.message || "Failed to create gift card" });
  }
});

promotionsRouter.put("/gift-cards/:id", requirePermission("promotions.gift_cards.edit"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { status, expiresAt, notes, topUpAmount } = req.body;

    const existing = await (prisma as any).giftCard.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Gift card not found" });

    const topUp = Number(topUpAmount || 0);
    const updated = await prisma.$transaction(async (tx: any) => {
      const card = await tx.giftCard.update({
        where: { id: existing.id },
        data: {
          ...(status !== undefined ? { status: String(status) } : {}),
          ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
          ...(notes !== undefined ? { notes } : {}),
          ...(topUp > 0 ? { currentBalance: { increment: topUp }, status: "active" } : {}),
        },
      });
      if (topUp > 0) {
        await tx.giftCardTransaction.create({
          data: {
            tenantId,
            giftCardId: existing.id,
            type: "topup",
            amount: topUp,
            notes: notes || "Gift card top-up",
            createdById: req.user?.userId || null,
          },
        });
      }
      return card;
    });

    const reveal = canRevealGiftCardCode(req);
    return res.json({ ...updated, code: maskGiftCardCode(updated.code, reveal) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update gift card" });
  }
});

promotionsRouter.delete("/gift-cards/:id", requirePermission("promotions.gift_cards.delete"), async (req: StoreScopedRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const deleted = await (prisma as any).giftCard.deleteMany({ where: { id: req.params.id, tenantId } });
    if (deleted.count === 0) return res.status(404).json({ error: "Gift card not found" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete gift card" });
  }
});
