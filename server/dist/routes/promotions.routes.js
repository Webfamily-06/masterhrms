"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.promotionsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const store_scope_middleware_1 = require("../middleware/store-scope.middleware");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const promotion_pricing_service_1 = require("../services/promotion-pricing.service");
const pagination_1 = require("../lib/pagination");
exports.promotionsRouter = (0, express_1.Router)();
exports.promotionsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
// ═══════════════════════════════════════════════════════════════════════════
// LIVE CART EVALUATION (Used by POS v2 & Quotations)
// ═══════════════════════════════════════════════════════════════════════════
exports.promotionsRouter.post("/evaluate", (0, auth_1.requirePermission)("pos.terminal.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const result = await promotion_pricing_service_1.PromotionPricingService.evaluateCart({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to evaluate promotions" });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
// 1. DISCOUNT PLANS (`/api/promotions/discount-plans`)
// ═══════════════════════════════════════════════════════════════════════════
exports.promotionsRouter.get("/discount-plans", (0, auth_1.requirePermission)("promotions.plans.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const plans = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.discountPlan.findMany({
            where: { tenantId },
            include: {
                members: { include: { customer: { select: { id: true, name: true, email: true } } } },
                promotions: { select: { id: true, name: true, discountType: true, discountValue: true, isActive: true } },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        return res.json(plans);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load discount plans" });
    }
});
exports.promotionsRouter.post("/discount-plans", (0, auth_1.requirePermission)("promotions.plans.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, description, isActive, customerIds } = req.body;
        if (!name || !String(name).trim())
            return res.status(400).json({ error: "Plan name is required" });
        const plan = await prisma_1.prisma.discountPlan.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description || null,
                isActive: isActive !== false,
                ...(Array.isArray(customerIds) && customerIds.length > 0
                    ? {
                        members: {
                            create: customerIds.map((cid) => ({ tenantId, customerId: String(cid) })),
                        },
                    }
                    : {}),
            },
            include: { members: true, promotions: true },
        });
        return res.status(201).json(plan);
    }
    catch (err) {
        if (err.code === "P2002")
            return res.status(409).json({ error: "Discount plan name already exists." });
        return res.status(500).json({ error: err.message || "Failed to create discount plan" });
    }
});
exports.promotionsRouter.put("/discount-plans/:id", (0, auth_1.requirePermission)("promotions.plans.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { name, description, isActive, customerIds } = req.body;
        const exists = await prisma_1.prisma.discountPlan.findFirst({ where: { id, tenantId } });
        if (!exists)
            return res.status(404).json({ error: "Discount plan not found" });
        await prisma_1.prisma.$transaction(async (tx) => {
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
                        data: customerIds.map((cid) => ({ tenantId, discountPlanId: id, customerId: String(cid) })),
                        skipDuplicates: true,
                    });
                }
            }
        });
        const fresh = await prisma_1.prisma.discountPlan.findFirst({
            where: { id, tenantId },
            include: { members: true, promotions: true },
        });
        return res.json(fresh);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update discount plan" });
    }
});
exports.promotionsRouter.delete("/discount-plans/:id", (0, auth_1.requirePermission)("promotions.plans.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await prisma_1.prisma.discountPlan.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Discount plan not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete discount plan" });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
// 2. AUTOMATIC & PLAN DISCOUNTS (`/api/promotions/discounts`)
// ═══════════════════════════════════════════════════════════════════════════
exports.promotionsRouter.get("/discounts", (0, auth_1.requirePermission)("promotions.discounts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const discounts = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.retailPromotion.findMany({
            where: { tenantId },
            include: { discountPlan: { select: { id: true, name: true } } },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        return res.json(discounts);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load discounts" });
    }
});
exports.promotionsRouter.post("/discounts", (0, auth_1.requirePermission)("promotions.discounts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const b = req.body;
        if (!b.name || b.discountValue === undefined) {
            return res.status(400).json({ error: "name and discountValue are required" });
        }
        const created = await prisma_1.prisma.retailPromotion.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create discount" });
    }
});
exports.promotionsRouter.put("/discounts/:id", (0, auth_1.requirePermission)("promotions.discounts.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const b = req.body;
        const updated = await prisma_1.prisma.retailPromotion.updateMany({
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
        if (updated.count === 0)
            return res.status(404).json({ error: "Discount not found" });
        const fresh = await prisma_1.prisma.retailPromotion.findFirst({ where: { id: req.params.id, tenantId }, include: { discountPlan: true } });
        return res.json(fresh);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update discount" });
    }
});
exports.promotionsRouter.delete("/discounts/:id", (0, auth_1.requirePermission)("promotions.discounts.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await prisma_1.prisma.retailPromotion.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Discount not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete discount" });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
// 3. RETAIL COUPONS (`/api/promotions/coupons`) — NEVER touches SaaS Coupon!
// ═══════════════════════════════════════════════════════════════════════════
exports.promotionsRouter.get("/coupons", (0, auth_1.requirePermission)("promotions.coupons.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const coupons = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.retailCoupon.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }), []);
        return res.json(coupons);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load retail coupons" });
    }
});
exports.promotionsRouter.post("/coupons", (0, auth_1.requirePermission)("promotions.coupons.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const b = req.body;
        if (!b.name || !b.code || b.discountValue === undefined) {
            return res.status(400).json({ error: "name, code, and discountValue are required" });
        }
        const created = await prisma_1.prisma.retailCoupon.create({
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
    }
    catch (err) {
        if (err.code === "P2002")
            return res.status(409).json({ error: "Coupon code already exists." });
        return res.status(500).json({ error: err.message || "Failed to create coupon" });
    }
});
exports.promotionsRouter.put("/coupons/:id", (0, auth_1.requirePermission)("promotions.coupons.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const b = req.body;
        const updated = await prisma_1.prisma.retailCoupon.updateMany({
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
        if (updated.count === 0)
            return res.status(404).json({ error: "Coupon not found" });
        const fresh = await prisma_1.prisma.retailCoupon.findFirst({ where: { id: req.params.id, tenantId } });
        return res.json(fresh);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update coupon" });
    }
});
exports.promotionsRouter.delete("/coupons/:id", (0, auth_1.requirePermission)("promotions.coupons.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await prisma_1.prisma.retailCoupon.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Coupon not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete coupon" });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
// 4. GIFT CARDS (`/api/promotions/gift-cards`) — Cashier Code Masking (`••••XXXX`)
// ═══════════════════════════════════════════════════════════════════════════
exports.promotionsRouter.get("/gift-cards", (0, auth_1.requirePermission)("promotions.gift_cards.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const reveal = (0, retail_schema_guard_1.canRevealGiftCardCode)(req);
        const cards = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.giftCard.findMany({
            where: { tenantId },
            include: {
                customer: { select: { id: true, name: true, email: true, phone: true } },
                transactions: { orderBy: { createdAt: "desc" }, take: 10 },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        const formatted = cards.map((c) => ({
            id: c.id,
            code: (0, retail_schema_guard_1.maskGiftCardCode)(c.code, reveal),
            codeMasked: !reveal,
            customerId: c.customerId,
            customerName: c.customer?.name || "Anyone (Bearer)",
            initialBalance: Number(c.initialBalance || 0),
            currentBalance: Number(c.currentBalance || 0),
            expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString() : null,
            status: c.status,
            notes: c.notes || "",
            transactions: (c.transactions || []).map((t) => ({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load gift cards" });
    }
});
exports.promotionsRouter.post("/gift-cards", (0, auth_1.requirePermission)("promotions.gift_cards.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { code, customerId, initialBalance, expiresAt, notes } = req.body;
        const balance = Number(initialBalance || 0);
        if (balance <= 0)
            return res.status(400).json({ error: "Initial balance must be greater than 0" });
        const generatedCode = String(code || `GC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`)
            .trim()
            .toUpperCase();
        const created = await prisma_1.prisma.giftCard.create({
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
    }
    catch (err) {
        if (err.code === "P2002")
            return res.status(409).json({ error: "Gift card code already exists." });
        return res.status(500).json({ error: err.message || "Failed to create gift card" });
    }
});
exports.promotionsRouter.put("/gift-cards/:id", (0, auth_1.requirePermission)("promotions.gift_cards.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { status, expiresAt, notes, topUpAmount } = req.body;
        const existing = await prisma_1.prisma.giftCard.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Gift card not found" });
        const topUp = Number(topUpAmount || 0);
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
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
        const reveal = (0, retail_schema_guard_1.canRevealGiftCardCode)(req);
        return res.json({ ...updated, code: (0, retail_schema_guard_1.maskGiftCardCode)(updated.code, reveal) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update gift card" });
    }
});
exports.promotionsRouter.delete("/gift-cards/:id", (0, auth_1.requirePermission)("promotions.gift_cards.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await prisma_1.prisma.giftCard.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Gift card not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete gift card" });
    }
});
