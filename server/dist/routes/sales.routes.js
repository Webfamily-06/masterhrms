"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OfflineSaleReplayError = exports.salesRouter = void 0;
const express_1 = require("express");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const prisma_1 = require("../prisma");
const alert_notification_service_1 = require("../services/alert-notification.service");
const ecommerce_sync_service_1 = require("../services/ecommerce-sync.service");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const socket_1 = require("../socket");
const ledger_posting_service_1 = require("../services/ledger-posting.service");
const tenant_1 = require("../lib/tenant");
const partner_portal_auth_service_1 = require("../services/partner-portal-auth.service");
const pagination_1 = require("../lib/pagination");
const inventory_movement_service_1 = require("../services/inventory-movement.service");
const inventory_movement_types_1 = require("../services/inventory-movement.types");
const inventory_movement_errors_1 = require("../services/inventory-movement.errors");
const entitlements_1 = require("../middleware/entitlements");
const store_scope_middleware_1 = require("../middleware/store-scope.middleware");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const promotion_pricing_service_1 = require("../services/promotion-pricing.service");
const batches_routes_1 = require("./batches.routes");
const settings_service_1 = require("../services/settings/settings.service");
exports.salesRouter = (0, express_1.Router)();
/**
 * Step 3.3.5 — Offline sale replay guard.
 * Thrown inside the sale-creation transaction when a stable offline identifier has
 * already been synchronized for the tenant. Application-level signal only — true
 * duplicate prevention is enforced by the tenant-scoped unique index on
 * sales.invoice_no (migration wave3_step3_3_5_offline_replay_key).
 */
class OfflineSaleReplayError extends Error {
    offlineId;
    saleId;
    constructor(offlineId, saleId = null) {
        super(`Offline sale ${offlineId} has already been synchronized (UNIQUE_REPLAY_KEY).`);
        this.name = "OfflineSaleReplayError";
        this.offlineId = offlineId;
        this.saleId = saleId;
    }
}
exports.OfflineSaleReplayError = OfflineSaleReplayError;
// Enforce Request-Scoped Tenant Context, Store Scoping & Product POS Entitlement on all sales & POS endpoints
exports.salesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
// GET /api/sales - List sales & POS receipts (Stocky Rule 0: Universal Query Contract)
exports.salesRouter.get("/", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 30);
        const { type, paymentStatus, customerId, warehouseId, startDate, endDate } = req.query;
        const whereClause = { tenantId };
        if (type && type !== "all") {
            whereClause.type = String(type);
        }
        if (paymentStatus && paymentStatus !== "all") {
            whereClause.paymentStatus = String(paymentStatus);
        }
        if (customerId && customerId !== "all") {
            whereClause.customerId = String(customerId);
        }
        const partnerScope = await (0, partner_portal_auth_service_1.resolvePartnerScope)(req.user);
        if (partnerScope.isPartner) {
            if (partnerScope.blocked || partnerScope.kind !== "customer" || !partnerScope.customerId) {
                return res.json(pagination.isPaginated ? (0, pagination_1.formatPaginatedResponse)([], 0, pagination) : []);
            }
            whereClause.customerId = partnerScope.customerId;
        }
        const whScope = (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(whereClause, req, warehouseId && warehouseId !== "all" ? String(warehouseId) : null);
        if (whScope.forbidden) {
            return res.status(403).json({ error: "Forbidden: Warehouse outside your assigned store scope." });
        }
        if (startDate || endDate) {
            whereClause.date = {};
            if (startDate)
                whereClause.date.gte = new Date(String(startDate));
            if (endDate)
                whereClause.date.lte = new Date(String(endDate));
        }
        if (pagination.search) {
            whereClause.OR = [
                { invoiceNo: { contains: pagination.search } },
                { customerName: { contains: pagination.search } },
                { cashierName: { contains: pagination.search } },
            ];
        }
        const sortField = ["createdAt", "date", "total", "invoiceNo"].includes(pagination.sortField)
            ? pagination.sortField
            : "createdAt";
        const [total, sales] = await Promise.all([
            prisma_1.prisma.sale.count({ where: whereClause }),
            prisma_1.prisma.sale.findMany({
                where: whereClause,
                include: {
                    customer: true,
                    warehouse: true,
                    details: {
                        include: {
                            product: true,
                        },
                    },
                    payments: true,
                },
                orderBy: { [sortField]: pagination.sortType },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        const saleIds = sales.map((s) => s.id);
        const metaRows = saleIds.length
            ? await (0, retail_schema_guard_1.safeRetailQuery)(
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for saleRetailMeta in GET / is bounded by parent ID set
            () => prisma_1.prisma.saleRetailMeta.findMany({ where: { tenantId, saleId: { in: saleIds } } }), [])
            : [];
        const metaBySaleId = new Map(metaRows.map((m) => [m.saleId, m]));
        const formatted = sales.map((s) => {
            const meta = metaBySaleId.get(s.id);
            const dueAmt = Math.max(0, Math.round((Number(s.total) - Number(s.paidAmount)) * 100) / 100);
            return {
                id: s.id,
                receiptNo: s.invoiceNo,
                invoiceNo: s.invoiceNo,
                type: s.type,
                channel: meta?.channel || (s.type === "invoice" ? "invoice" : "pos"),
                lifecycleStatus: meta?.lifecycleStatus || "completed",
                storeId: meta?.storeId || null,
                registerId: meta?.registerId || null,
                shiftId: meta?.shiftId || null,
                deliveryAddress: meta?.deliveryAddress || "",
                shippingAmt: Number(meta?.shippingAmt || 0),
                roundOff: Number(meta?.roundOff || 0),
                couponCode: meta?.couponCode || null,
                giftCardAmt: Number(meta?.giftCardAmt || 0),
                customer: s.customerName || s.customer?.name || "Walk-in Customer",
                customerName: s.customerName || s.customer?.name || "Walk-in Customer",
                customerGstin: s.customerGstin || s.customer?.gstin || "",
                customerId: s.customerId,
                warehouseId: s.warehouseId,
                warehouseName: s.warehouse?.name || "Main Central Warehouse",
                cashier: s.cashierName || "System Cashier",
                date: s.date.toISOString(),
                completedAt: s.createdAt.toISOString(),
                subtotal: Number(s.subtotal),
                discountPct: s.discountPct ? Number(s.discountPct) : 0,
                discountAmt: Number(s.discountAmt),
                taxMode: s.taxMode || "sgst_cgst",
                cgst: Number(s.cgst),
                sgst: Number(s.sgst),
                igst: Number(s.igst),
                totalTax: Number(s.totalTax),
                total: Number(s.total),
                amount: Number(s.total),
                paidAmount: Number(s.paidAmount),
                dueAmount: dueAmt,
                paymentStatus: s.paymentStatus,
                paymentMode: s.paymentMethod,
                notes: s.notes || "",
                items: s.details.map((d) => ({
                    id: d.productId,
                    name: d.productName,
                    sku: d.sku || "",
                    hsn_sac: d.hsnSac || "",
                    unit: d.unit || "Pcs",
                    price: Number(d.price),
                    qty: d.quantity,
                    quantity: d.quantity,
                    taxRate: Number(d.taxRate),
                    gst_rate: Number(d.taxRate),
                    taxAmount: Number(d.taxAmount),
                    discount: Number(d.discount),
                    subtotal: Number(d.subtotal),
                })),
                payments: s.payments.map((p) => ({
                    id: p.id,
                    amount: Number(p.amount),
                    method: p.method,
                    referenceNo: p.referenceNo,
                    paidAt: p.paidAt.toISOString(),
                })),
            };
        });
        const channelFilter = req.query.channel ? String(req.query.channel) : null;
        const finalList = channelFilter && channelFilter !== "all"
            ? formatted.filter((s) => s.channel === channelFilter)
            : formatted;
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(finalList, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json(finalList);
    }
    catch (err) {
        console.error("Sales GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch sales" });
    }
});
// POST /api/sales/validate-cart - Live pre-checkout server verification (prices, stock, auto-promos, coupons, gift cards)
exports.salesRouter.post("/validate-cart", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.view"), async (req, res) => {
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
        return res.status(500).json({ error: err.message || "Cart validation failed" });
    }
});
// POST /api/sales - Checkout POS sale / Create Invoice (Unified Router — supports Split Payment, FEFO Batches, Coupons, Gift Cards & Shift Accounting)
exports.salesRouter.post("/", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        const items = body.items || [];
        if (items.length === 0) {
            return res.status(400).json({ error: "Cannot create sale with empty cart items." });
        }
        // Determine target warehouse honoring Store Scope
        let warehouseId = body.warehouseId || req.storeScope?.activeWarehouseId;
        if (warehouseId &&
            req.storeScope?.allowedWarehouseIds &&
            !req.storeScope.allowedWarehouseIds.includes(warehouseId)) {
            return res.status(403).json({ error: "Forbidden: Selected warehouse is outside your assigned store scope." });
        }
        if (!warehouseId) {
            const defaultWh = await prisma_1.prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
            warehouseId = defaultWh ? defaultWh.id : (await prisma_1.prisma.warehouse.findFirst({ where: { tenantId } }))?.id;
        }
        // Check optional Require Open Shift policy for POS channel
        const channel = String(body.channel || (body.type === "invoice" ? "invoice" : "pos"));
        if (channel === "pos") {
            const posGrp = await settings_service_1.SettingsService.getGroup("TENANT", tenantId, "pos").catch(() => ({}));
            const requireShift = Boolean(posGrp?.["pos.require_open_shift"]);
            if (requireShift === true) {
                const activeShift = await prisma_1.prisma.registerShift.findFirst({
                    where: { tenantId, status: "open", ...(body.registerId ? { registerId: String(body.registerId) } : {}) },
                });
                if (!activeShift) {
                    return res.status(400).json({
                        error: "An open register shift is required before completing POS sales.",
                        code: "OPEN_SHIFT_REQUIRED",
                    });
                }
            }
        }
        // Idempotency check: if a sale with this invoiceNo/receiptNo already exists, return it
        const idempotencyKey = body.receiptNo || body.invoiceNo;
        if (idempotencyKey) {
            const existingSale = await prisma_1.prisma.sale.findFirst({
                where: { tenantId, invoiceNo: idempotencyKey },
                include: { details: true, payments: true },
            });
            if (existingSale) {
                return res.json({
                    success: true,
                    message: "Sale already exists (idempotent)",
                    sale: existingSale,
                    receiptNo: existingSale.invoiceNo,
                    isDuplicate: true,
                });
            }
        }
        // Generate unique invoice number
        const count = await prisma_1.prisma.sale.count({ where: { tenantId } });
        const prefix = body.type === "invoice" ? "INV" : "REC";
        const year = new Date().getFullYear();
        const entropy = Math.floor(1000 + Math.random() * 9000);
        const invoiceNo = body.receiptNo || body.invoiceNo || `${prefix}-${year}-${String(count + 1).padStart(4, "0")}-${entropy}`;
        // Atomic transaction: Create Sale, Create SaleDetails, Create Payment, Decrement Warehouse Stock
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const sale = await tx.sale.create({
                data: {
                    tenantId,
                    invoiceNo,
                    type: body.type || "pos",
                    customerId: body.customerId || null,
                    customerName: body.customer || body.customerName || "Walk-in Customer",
                    customerGstin: body.customerGstin || "",
                    warehouseId: warehouseId || null,
                    cashierId: req.user?.userId || null,
                    cashierName: body.cashier || req.user?.email || "Cashier",
                    subtotal: Number(body.subtotal || 0),
                    discountPct: body.discountPct !== undefined ? Number(body.discountPct) : null,
                    discountAmt: Number(body.discountAmt || 0),
                    taxMode: body.taxMode || "sgst_cgst",
                    cgst: Number(body.cgst || 0),
                    sgst: Number(body.sgst || 0),
                    igst: Number(body.igst || 0),
                    totalTax: Number((body.cgst || 0) + (body.sgst || 0) + (body.igst || 0)),
                    total: Number(body.total || 0),
                    paidAmount: Number(body.paidAmount !== undefined ? body.paidAmount : body.total || 0),
                    paymentStatus: body.paymentStatus || "paid",
                    paymentMethod: body.paymentMode || body.paymentMethod || "Cash",
                    notes: body.notes || "",
                    date: body.date ? new Date(body.date) : new Date(),
                },
            });
            // CHK-06.08: Deterministically sort cart items by productId ascending before acquiring row locks
            // so concurrent carts [A, B] vs [B, A] never trigger PostgreSQL 40P01 deadlocks
            const sortedItems = [...items].sort((a, b) => String(a?.productId || a?.id || "").localeCompare(String(b?.productId || b?.id || "")));
            // Insert SaleDetails & decrement stock
            for (const item of sortedItems) {
                const productId = item.productId || item.id;
                const lineQty = Number(item.qty || item.quantity || 1);
                const linePrice = Number(item.unitPrice !== undefined ? item.unitPrice : item.price || 0);
                const taxRate = Number(item.gst_rate !== undefined ? item.gst_rate : item.taxRate || 0);
                const lineTax = Number(item.taxAmount || (linePrice * lineQty * (taxRate / 100)));
                const lineSubtotal = Number((linePrice * lineQty) + lineTax);
                await tx.saleDetail.create({
                    data: {
                        saleId: sale.id,
                        productId,
                        productName: item.name || "Product Item",
                        sku: item.sku || null,
                        hsnSac: item.hsn_sac || item.hsnSac || null,
                        unit: item.unit || "Pcs",
                        price: linePrice,
                        quantity: lineQty,
                        taxRate,
                        taxAmount: lineTax,
                        discount: Number(item.discount || 0),
                        subtotal: lineSubtotal,
                    },
                });
                // Atomic warehouse stock decrement with centralized engine & concurrency safety
                if (warehouseId && productId) {
                    const product = await tx.product.findUnique({
                        where: { id: productId },
                        select: { id: true, name: true, type: true },
                    });
                    const isService = product?.type?.toLowerCase() === "service";
                    if (!isService) {
                        await inventory_movement_service_1.InventoryMovementService.decreaseStock({
                            tenantId,
                            productId,
                            warehouseId,
                            quantity: lineQty,
                            movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.POS_SALE,
                            referenceType: "SALE",
                            referenceId: sale.id,
                            createdById: req.user?.userId || req.user?.id,
                            notes: `POS sale checkout (${invoiceNo})`,
                            tx,
                        });
                        // FEFO Batch stock deduction (no-op if product has no active batches)
                        await (0, batches_routes_1.deductFromFefoBatches)({ tx, tenantId, productId, warehouseId, quantity: lineQty });
                    }
                }
            }
            // Support single payment OR multi-leg Split Payment (`body.payments: [{ method, amount, referenceNo }]`)
            const incomingPayments = Array.isArray(body.payments) && body.payments.length > 0
                ? body.payments
                    .map((p) => ({
                    method: String(p.method || "Cash"),
                    amount: Math.round(Number(p.amount || 0) * 100) / 100,
                    referenceNo: p.referenceNo || invoiceNo,
                }))
                    .filter((p) => p.amount > 0)
                : [
                    {
                        method: String(body.paymentMode || body.paymentMethod || "Cash"),
                        amount: Math.round(Number(body.paidAmount !== undefined ? body.paidAmount : body.total || 0) * 100) / 100,
                        referenceNo: body.referenceNo || invoiceNo,
                    },
                ];
            let totalPaidAcrossLegs = 0;
            for (const leg of incomingPayments) {
                if (leg.amount <= 0)
                    continue;
                totalPaidAcrossLegs = Math.round((totalPaidAcrossLegs + leg.amount) * 100) / 100;
                await tx.salePayment.create({
                    data: {
                        saleId: sale.id,
                        amount: leg.amount,
                        method: leg.method,
                        referenceNo: leg.referenceNo || invoiceNo,
                        createdById: req.user?.userId || req.user?.id || null,
                    },
                });
            }
            // Redeem Gift Card balance atomically if applied (CHK-06.04)
            const giftCardAmt = Math.max(0, Number(body.giftCardAmt || 0));
            if (giftCardAmt > 0 && (body.giftCardId || body.giftCardCode)) {
                const gc = await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.giftCard.findFirst({
                    where: body.giftCardId
                        ? { tenantId, id: String(body.giftCardId), status: "active" }
                        : { tenantId, code: String(body.giftCardCode).trim().toUpperCase(), status: "active" },
                }), null);
                if (gc) {
                    const claimedGc = await tx.giftCard.updateMany({
                        where: {
                            id: gc.id,
                            tenantId,
                            status: "active",
                            currentBalance: { gte: giftCardAmt },
                        },
                        data: {
                            currentBalance: { decrement: giftCardAmt },
                        },
                    });
                    if (claimedGc.count === 0) {
                        const err = new Error("Gift card balance is insufficient or was concurrently redeemed.");
                        err.status = 409;
                        err.code = "GIFT_CARD_CONCURRENCY_CONFLICT";
                        throw err;
                    }
                    const updatedGc = await tx.giftCard.findUnique({ where: { id: gc.id } });
                    if (updatedGc && Number(updatedGc.currentBalance) <= 0.001) {
                        await tx.giftCard.update({
                            where: { id: gc.id },
                            data: { currentBalance: 0, status: "redeemed" },
                        });
                    }
                    await tx.giftCardTransaction.create({
                        data: {
                            tenantId,
                            giftCardId: gc.id,
                            type: "redeem",
                            amount: giftCardAmt,
                            saleId: sale.id,
                            notes: `Redeemed on ${invoiceNo}`,
                            createdById: req.user?.userId || null,
                        },
                    });
                }
            }
            // Track Retail Coupon redemption if applied
            if (body.couponCode && String(body.couponCode).trim()) {
                await (0, retail_schema_guard_1.safeRetailQuery)(async () => {
                    const cpn = await tx.retailCoupon.findFirst({
                        where: { tenantId, code: String(body.couponCode).trim().toUpperCase(), isActive: true },
                    });
                    if (cpn) {
                        await tx.retailCoupon.update({
                            where: { id: cpn.id },
                            data: { usedCount: { increment: 1 } },
                        });
                        await tx.retailCouponRedemption.create({
                            data: {
                                tenantId,
                                couponId: cpn.id,
                                saleId: sale.id,
                                customerId: body.customerId || null,
                                discountApplied: Number(body.couponDiscount || body.discountAmt || 0),
                            },
                        });
                    }
                }, null);
            }
            // Recompute paidAmount & paymentStatus cleanly when Split Pay or Gift Card is present
            const effectivePaid = Math.round((totalPaidAcrossLegs + giftCardAmt) * 100) / 100;
            const saleTotalNum = Number(body.total || 0);
            const resolvedPaymentStatus = effectivePaid >= saleTotalNum - 0.01 ? "paid" : effectivePaid > 0 ? "partial" : "unpaid";
            const resolvedPaymentMethod = incomingPayments.length > 1
                ? "Split"
                : incomingPayments[0]?.method || body.paymentMode || body.paymentMethod || "Cash";
            if (effectivePaid !== Number(sale.paidAmount) ||
                resolvedPaymentStatus !== sale.paymentStatus ||
                resolvedPaymentMethod !== sale.paymentMethod) {
                await tx.sale.update({
                    where: { id: sale.id },
                    data: {
                        paidAmount: effectivePaid,
                        paymentStatus: resolvedPaymentStatus,
                        paymentMethod: resolvedPaymentMethod,
                    },
                });
            }
            // Update exact open RegisterShift (preferring requested shiftId / registerId) per payment leg!
            const shiftWhere = { tenantId, status: "open" };
            if (body.shiftId)
                shiftWhere.id = String(body.shiftId);
            else if (body.registerId)
                shiftWhere.registerId = String(body.registerId);
            const openShift = await tx.registerShift.findFirst({
                where: shiftWhere,
                orderBy: { openedAt: "desc" },
            });
            if (openShift) {
                let cashInc = 0;
                let cardInc = 0;
                let upiInc = 0;
                for (const leg of incomingPayments) {
                    const mode = leg.method.toLowerCase();
                    if (mode.includes("cash"))
                        cashInc += leg.amount;
                    else if (mode.includes("card"))
                        cardInc += leg.amount;
                    else if (!mode.includes("gift"))
                        upiInc += leg.amount;
                }
                const updateData = {};
                if (cashInc > 0) {
                    updateData.cashSales = { increment: Math.round(cashInc * 100) / 100 };
                    updateData.expectedCash = { increment: Math.round(cashInc * 100) / 100 };
                }
                if (cardInc > 0)
                    updateData.cardSales = { increment: Math.round(cardInc * 100) / 100 };
                if (upiInc > 0)
                    updateData.upiSales = { increment: Math.round(upiInc * 100) / 100 };
                if (Object.keys(updateData).length > 0) {
                    await tx.registerShift.update({
                        where: { id: openShift.id },
                        data: updateData,
                    });
                }
            }
            // Persist additive SaleRetailMeta (zero-downtime safe)
            await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.saleRetailMeta.create({
                data: {
                    tenantId,
                    saleId: sale.id,
                    storeId: body.storeId || req.storeScope?.activeStoreId || null,
                    registerId: body.registerId || openShift?.registerId || null,
                    shiftId: openShift?.id || body.shiftId || null,
                    channel,
                    deliveryAddress: body.deliveryAddress || null,
                    shippingAmt: Number(body.shippingAmt || 0),
                    roundOff: Number(body.roundOff || 0),
                    couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
                    giftCardAmt,
                    promotionJson: body.appliedPromotions || null,
                    lifecycleStatus: "completed",
                },
            }), null);
            return sale;
        });
        // ⚡ Realtime Broadcasts: Notify customer display, POS history, and live inventory decrements
        try {
            (0, alert_notification_service_1.notifySaleCompleted)(tenantId, { receiptNo: result.invoiceNo, total: Number(result.total), customer: body.customerName, paymentMode: body.paymentMode });
        }
        catch { }
        try {
            const itemProductIds = Array.from(new Set(items.map((it) => it.id).filter(Boolean)));
            if (itemProductIds.length && warehouseId) {
                Promise.all([
                    // @bounded-exception: mutation-batch-or-cascade — Internal POST / (product) requires complete scoped set for transactional/business integrity
                    prisma_1.prisma.product.findMany({ where: { id: { in: itemProductIds } } }),
                    // @bounded-exception: mutation-batch-or-cascade — Internal POST / (productWarehouse) requires complete scoped set for transactional/business integrity
                    prisma_1.prisma.productWarehouse.findMany({ where: { productId: { in: itemProductIds }, warehouseId } }),
                ]).then(([products, productWarehouses]) => {
                    const pwMap = new Map(productWarehouses.map((pw) => [pw.productId, pw.quantity]));
                    for (const prd of products) {
                        const qty = pwMap.get(prd.id);
                        if (qty !== undefined)
                            (0, ecommerce_sync_service_1.pushStockToRemoteStores)(tenantId, prd.sku, Number(qty));
                    }
                }).catch(() => { });
            }
        }
        catch { }
        (0, socket_1.broadcastToTenant)(tenantId, "pos:sale_created", {
            sale: result,
            receiptNo: result.invoiceNo,
            items: items.map((i) => ({
                productId: i.id,
                quantity: Number(i.qty || i.quantity || 1),
            })),
        });
        (0, socket_1.broadcastToTenant)(tenantId, "inventory:stock_updated", {
            warehouseId,
            items: items.map((i) => ({
                productId: i.id,
                quantityDecremented: Number(i.qty || i.quantity || 1),
            })),
        });
        // ⚡ Auto-post to Double-Entry General Ledger
        (0, ledger_posting_service_1.autoPostSaleToLedger)({
            tenantId,
            saleId: result.id,
            invoiceNo: result.invoiceNo,
            total: Number(result.total),
            subtotal: Number(result.subtotal),
            totalTax: Number(result.totalTax || 0),
            paymentMode: body.paymentMode || body.paymentMethod || "Cash",
            isPaid: (body.paymentStatus || "paid") === "paid",
        }).catch((e) => console.error("Auto-post sale to ledger error:", e));
        return res.status(201).json({
            success: true,
            message: "Sale processed successfully",
            sale: result,
            receiptNo: result.invoiceNo,
        });
    }
    catch (err) {
        console.error("Sales POST checkout error:", err);
        if (err instanceof inventory_movement_errors_1.InsufficientStockError || err.code === "INSUFFICIENT_STOCK") {
            return res.status(409).json({
                error: err.message,
                code: "INSUFFICIENT_STOCK",
                productId: err.productId,
                warehouseId: err.warehouseId,
            });
        }
        if (err instanceof inventory_movement_errors_1.StockConcurrencyError || err.code === "STOCK_CONCURRENCY_CONFLICT") {
            return res.status(409).json({
                error: err.message,
                code: "STOCK_CONCURRENCY_CONFLICT",
            });
        }
        return res.status(500).json({ error: err.message || "Failed to process sale" });
    }
});
// GET /api/sales/held - Retrieve held orders for POS
exports.salesRouter.get("/held", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const held = await prisma_1.prisma.heldOrder.findMany({
            where: { tenantId },
            orderBy: { heldAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const formatted = held.map((h) => ({
            id: h.id,
            label: h.label || "Held Order",
            name: h.label || "Held Order",
            customer: h.customerName || "Walk-in Customer",
            customerName: h.customerName || "Walk-in Customer",
            savedAt: h.heldAt.toISOString(),
            heldAt: h.heldAt.toISOString(),
            cart: h.cartData,
            items: h.cartData,
        }));
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/sales/held - Save a held order
exports.salesRouter.post("/held", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const body = req.body;
        const held = await prisma_1.prisma.heldOrder.create({
            data: {
                tenantId,
                label: body.label || body.name || "Held Order",
                customerName: body.customer || body.customerName || "Walk-in Customer",
                cartData: body.cart || body.items || [],
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "pos:held_updated", { action: "created", id: held.id });
        return res.status(201).json(held);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/sales/held/:id - Remove held order upon recall/clear
exports.salesRouter.delete("/held/:id", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        await prisma_1.prisma.heldOrder.deleteMany({
            where: { id, tenantId },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "pos:held_updated", { action: "deleted", id });
        return res.json({ success: true, message: "Held order cleared" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ==========================================
// POS CASH REGISTER & SHIFT SESSIONS
// ==========================================
// GET /api/sales/register/current - Check if shift is open
exports.salesRouter.get("/register/current", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        // Ensure default terminal exists
        let register = await prisma_1.prisma.cashRegister.findFirst({ where: { tenantId } });
        if (!register) {
            register = await prisma_1.prisma.cashRegister.create({
                data: {
                    tenantId,
                    name: "Main POS Counter #1",
                    status: "closed",
                },
            });
        }
        const openShift = await prisma_1.prisma.registerShift.findFirst({
            where: { tenantId, status: "open" },
            include: { register: true },
            orderBy: { openedAt: "desc" },
        });
        if (!openShift) {
            return res.json({ isOpen: false, register });
        }
        return res.json({
            isOpen: true,
            shift: {
                id: openShift.id,
                registerId: openShift.registerId,
                registerName: openShift.register.name,
                cashierName: openShift.cashierName,
                openingFloat: Number(openShift.openingFloat),
                cashSales: Number(openShift.cashSales),
                cardSales: Number(openShift.cardSales),
                upiSales: Number(openShift.upiSales),
                cashIn: Number(openShift.cashIn),
                cashOut: Number(openShift.cashOut),
                expectedCash: Number(openShift.expectedCash),
                openedAt: openShift.openedAt.toISOString(),
                notes: openShift.notes || "",
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/sales/register/open - Open register shift with starting float
exports.salesRouter.post("/register/open", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { registerId, openingFloat, notes } = req.body;
        // Check if already open
        const active = await prisma_1.prisma.registerShift.findFirst({
            where: { tenantId, status: "open" },
        });
        if (active) {
            return res.status(400).json({ error: "A register shift is already open." });
        }
        let targetRegisterId = registerId;
        if (!targetRegisterId) {
            let reg = await prisma_1.prisma.cashRegister.findFirst({ where: { tenantId } });
            if (!reg) {
                reg = await prisma_1.prisma.cashRegister.create({
                    data: {
                        tenantId,
                        name: "Main POS Counter #1",
                        status: "closed",
                    },
                });
            }
            targetRegisterId = reg.id;
        }
        const floatAmt = Number(openingFloat || 0);
        const shift = await prisma_1.prisma.registerShift.create({
            data: {
                tenantId,
                registerId: targetRegisterId,
                cashierId: req.user?.userId || null,
                cashierName: req.user?.email ? req.user.email.split("@")[0] : "Cashier",
                openingFloat: floatAmt,
                expectedCash: floatAmt,
                status: "open",
                notes: notes || "Shift opened",
            },
        });
        await prisma_1.prisma.cashRegister.update({
            where: { id: targetRegisterId },
            data: { status: "open" },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "pos:register_opened", { shiftId: shift.id });
        return res.status(201).json({ success: true, shift });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/sales/register/drop - Cash In / Cash Out drawer drops
exports.salesRouter.post("/register/drop", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { type, amount, reason } = req.body; // type: "in" | "out"
        const dropAmt = Number(amount);
        if (isNaN(dropAmt) || dropAmt <= 0)
            return res.status(400).json({ error: "Invalid amount" });
        const openShift = await prisma_1.prisma.registerShift.findFirst({
            where: { tenantId, status: "open" },
        });
        if (!openShift)
            return res.status(400).json({ error: "No open register shift found." });
        const updateData = {};
        if (type === "in") {
            updateData.cashIn = { increment: dropAmt };
            updateData.expectedCash = { increment: dropAmt };
        }
        else {
            updateData.cashOut = { increment: dropAmt };
            updateData.expectedCash = { decrement: dropAmt };
        }
        const updated = await prisma_1.prisma.registerShift.update({
            where: { id: openShift.id },
            data: updateData,
        });
        return res.json({ success: true, shift: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/sales/register/close - Close shift with cash drawer count & variance
exports.salesRouter.post("/register/close", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { actualCash, notes } = req.body;
        const countedCash = Number(actualCash || 0);
        const openShift = await prisma_1.prisma.registerShift.findFirst({
            where: { tenantId, status: "open" },
            include: { register: true },
        });
        if (!openShift)
            return res.status(400).json({ error: "No open register shift found." });
        const expected = Number(openShift.expectedCash);
        const variance = countedCash - expected;
        const closed = await prisma_1.prisma.registerShift.update({
            where: { id: openShift.id },
            data: {
                actualCash: countedCash,
                variance,
                status: "closed",
                closedAt: new Date(),
                notes: notes || openShift.notes,
            },
        });
        await prisma_1.prisma.cashRegister.update({
            where: { id: openShift.registerId },
            data: { status: "closed" },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "pos:register_closed", {
            shiftId: closed.id,
            variance,
            actualCash: countedCash,
        });
        return res.json({
            success: true,
            message: `Shift closed. Variance: ${variance >= 0 ? "+" : ""}${variance}`,
            shift: closed,
            report: {
                openingFloat: Number(closed.openingFloat),
                cashSales: Number(closed.cashSales),
                cardSales: Number(closed.cardSales),
                upiSales: Number(closed.upiSales),
                cashIn: Number(closed.cashIn),
                cashOut: Number(closed.cashOut),
                expectedCash: expected,
                actualCash: countedCash,
                variance,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// -------------------------------------------------------------
// OFFLINE POS ZERO-DOWNTIME CART SYNC & STOCK RECONCILIATION
// -------------------------------------------------------------
// POST /api/sales/sync-offline
exports.salesRouter.post("/sync-offline", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rawList = Array.isArray(req.body) ? req.body : req.body.sales || req.body.orders || [];
        if (!Array.isArray(rawList) || rawList.length === 0) {
            return res.status(400).json({ error: "Expected an array of offline sales in 'sales'." });
        }
        const syncedSales = [];
        let duplicatesSkipped = 0;
        const errors = [];
        // Fallback warehouse
        let defaultWarehouse = await prisma_1.prisma.warehouse.findFirst({
            where: { tenantId },
        });
        if (!defaultWarehouse) {
            defaultWarehouse = await prisma_1.prisma.warehouse.create({
                data: { tenantId, name: "Main Store Warehouse", location: "Default Location" },
            });
        }
        for (let i = 0; i < rawList.length; i++) {
            const order = rawList[i];
            const offlineId = String(order.offlineId || order.id || `offline-${Date.now()}-${i}`);
            // 1. Idempotency Check: Avoid double-charging or duplicate stock deduction
            const existing = await prisma_1.prisma.sale.findFirst({
                where: {
                    tenantId,
                    notes: { contains: `[OfflineID:${offlineId}]` },
                },
            });
            if (existing) {
                duplicatesSkipped++;
                syncedSales.push({
                    offlineId,
                    saleId: existing.id,
                    invoiceNo: existing.invoiceNo,
                    status: "ALREADY_SYNCED",
                });
                continue;
            }
            const warehouseId = order.warehouseId || defaultWarehouse.id;
            const items = Array.isArray(order.items) ? order.items : [];
            const totalAmount = Number(order.total || order.grandTotal || 0);
            try {
                const createdSale = await prisma_1.prisma.$transaction(async (tx) => {
                    // Generate sequential invoice number
                    const saleCount = await tx.sale.count({ where: { tenantId } });
                    const invoiceNo = `POS-OFF-${Date.now().toString().slice(-4)}-${saleCount + 1}`;
                    // Idempotency hardening (Step 3.3.5): replayed offline queue items MUST be
                    // rejected inside the transaction that creates the sale. The stable client
                    // identifier (offlineId) is enforced through a tenant-scoped unique index on
                    // the sales.invoice_no column (UNIQUE_REPLAY_KEY), so a replay attempt raises
                    // Prisma P2002 and rolls back the entire transaction (sale + stock deduction)
                    // instead of silently creating a duplicate physical stock movement.
                    const replayKey = `[OfflineID:${offlineId}]`;
                    const replayConflict = await tx.sale.findFirst({
                        where: { tenantId, invoiceNo: replayKey },
                        select: { id: true, invoiceNo: true },
                    });
                    if (replayConflict) {
                        throw new OfflineSaleReplayError(offlineId, replayConflict.id);
                    }
                    const sale = await tx.sale.create({
                        data: {
                            tenantId,
                            invoiceNo,
                            warehouseId,
                            customerId: order.customerId || null,
                            customerName: order.customerName || "Walk-in Customer",
                            cashierName: order.cashierName || req.user?.email || "Offline Terminal",
                            type: "pos",
                            paymentStatus: "paid",
                            paymentMethod: order.paymentMethod || "cash",
                            subtotal: totalAmount,
                            totalTax: Number(order.tax || 0),
                            discountAmt: Number(order.discount || 0),
                            total: totalAmount,
                            paidAmount: totalAmount,
                            notes: `[OfflineID:${offlineId}] [UNIQUE_REPLAY_KEY] Sync at ${new Date().toISOString()}`,
                            date: order.offlineTimestamp ? new Date(order.offlineTimestamp) : new Date(),
                            details: {
                                create: items.map((it) => ({
                                    productId: it.productId || it.id,
                                    productName: it.productName || it.name || "Item",
                                    quantity: Number(it.quantity || 1),
                                    price: Number(it.unitPrice || it.price || 0),
                                    taxAmount: Number(it.tax || 0),
                                    discount: Number(it.discount || 0),
                                    subtotal: Number(it.subtotal || (Number(it.quantity || 1) * Number(it.unitPrice || it.price || 0))),
                                })),
                            },
                        },
                        include: { details: true },
                    });
                    // Atomically deduct inventory stock
                    for (const item of items) {
                        const pid = item.productId || item.id;
                        const qty = Number(item.quantity || 1);
                        if (pid && warehouseId) {
                            const product = await tx.product.findUnique({
                                where: { id: pid },
                                select: { id: true, name: true, type: true },
                            });
                            const isService = product?.type?.toLowerCase() === "service";
                            if (!isService) {
                                try {
                                    await inventory_movement_service_1.InventoryMovementService.decreaseStock({
                                        tenantId,
                                        productId: pid,
                                        warehouseId,
                                        quantity: qty,
                                        movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.POS_SALE,
                                        referenceType: "SALE_OFFLINE",
                                        referenceId: sale.id,
                                        createdById: req.user?.userId || req.user?.id,
                                        notes: `Offline sync sale (${order.invoiceNo || offlineId})`,
                                        tx,
                                    });
                                }
                                catch (stockErr) {
                                    console.warn(`[Offline Sync] Stock deduction warning for product ${pid}:`, stockErr.message);
                                }
                            }
                        }
                    }
                    return sale;
                });
                // 3. Post to General Ledger
                try {
                    await (0, ledger_posting_service_1.autoPostSaleToLedger)({
                        tenantId,
                        saleId: createdSale.id,
                        invoiceNo: createdSale.invoiceNo,
                        total: totalAmount,
                        subtotal: totalAmount,
                        totalTax: Number(order.tax || 0),
                        paymentMode: order.paymentMethod || "Cash",
                        isPaid: true,
                    });
                }
                catch (ledgerErr) {
                    console.warn("Offline sale ledger auto-post warning:", ledgerErr);
                }
                syncedSales.push({
                    offlineId,
                    saleId: createdSale.id,
                    invoiceNo: createdSale.invoiceNo,
                    total: Number(createdSale.total),
                    status: "SYNCED",
                });
            }
            catch (err) {
                // Idempotent replay (Step 3.3.5): a queue item that was already synchronized
                // (OfflineSaleReplayError or Prisma P2002 on the unique replay key) is reported
                // as ALREADY_SYNCED rather than a failure, so clients never retry it forever.
                const isReplay = err instanceof OfflineSaleReplayError ||
                    err.code === "P2002" ||
                    (err.message || "").includes("UNIQUE_REPLAY_KEY");
                if (isReplay) {
                    duplicatesSkipped++;
                    syncedSales.push({
                        offlineId,
                        saleId: err instanceof OfflineSaleReplayError ? err.saleId : null,
                        invoiceNo: `[OfflineID:${offlineId}]`,
                        status: "ALREADY_SYNCED",
                    });
                    continue;
                }
                errors.push({ offlineId, error: err.message || "Failed to process offline sale" });
            }
        }
        (0, socket_1.broadcastToTenant)(tenantId, "pos:offline_batch_synced", {
            syncedCount: syncedSales.filter((s) => s.status === "SYNCED").length,
            duplicatesSkipped,
        });
        return res.json({
            success: true,
            totalReceived: rawList.length,
            syncedCount: syncedSales.filter((s) => s.status === "SYNCED").length,
            duplicatesSkipped,
            failedCount: errors.length,
            sales: syncedSales,
            errors: errors.length > 0 ? errors : undefined,
            message: `Offline synchronization complete. ${syncedSales.length} orders processed.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error during offline sync" });
    }
});
// =============================================================================
// SHIFT HISTORY, TERMINALS CRUD, MANAGER OVERRIDE, GLOBAL SEARCH & AR LEDGERS
// =============================================================================
// GET /api/sales/register/history/overview - Shift History KPIs
exports.salesRouter.get("/register/history/overview", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /register/history/overview (registerShift) totals
        const shifts = await prisma_1.prisma.registerShift.findMany({
            where: { tenantId },
            select: { status: true, variance: true, cashSales: true, cardSales: true, upiSales: true },
        });
        const total = shifts.length;
        const open = shifts.filter((s) => s.status === "open").length;
        const closed = shifts.filter((s) => s.status === "closed").length;
        const withVariance = shifts.filter((s) => s.status === "closed" && Math.abs(Number(s.variance || 0)) > 0.009).length;
        const totalVarianceNet = shifts.reduce((acc, s) => acc + Number(s.variance || 0), 0);
        return res.json({ total, open, closed, withVariance, totalVarianceNet: Math.round(totalVarianceNet * 100) / 100 });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load shift overview" });
    }
});
// GET /api/sales/register/history - Full Shift History & Variance Audit
exports.salesRouter.get("/register/history", (0, retail_schema_guard_1.requireRetailPermission)("pos.shifts.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { status, registerId, search } = req.query;
        const where = { tenantId };
        if (status === "open" || status === "closed")
            where.status = status;
        if (registerId && registerId !== "all")
            where.registerId = String(registerId);
        const shifts = await prisma_1.prisma.registerShift.findMany({
            where,
            include: { register: { include: { warehouse: { select: { id: true, name: true } } } } },
            orderBy: { openedAt: "desc" },
            take: 200,
        });
        const shiftIds = shifts.map((s) => s.id);
        const metaRows = shiftIds.length
            ? await (0, retail_schema_guard_1.safeRetailQuery)(
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for shiftRetailMeta in GET /register/history is bounded by parent ID set
            () => prisma_1.prisma.shiftRetailMeta.findMany({ where: { tenantId, shiftId: { in: shiftIds } }, include: { store: true } }), [])
            : [];
        const metaMap = new Map(metaRows.map((m) => [m.shiftId, m]));
        const q = search ? String(search).toLowerCase().trim() : "";
        let formatted = shifts.map((s) => {
            const m = metaMap.get(s.id);
            const variance = s.variance !== null && s.variance !== undefined ? Number(s.variance) : null;
            return {
                id: s.id,
                registerId: s.registerId,
                registerName: s.register?.name || "POS Register",
                warehouseName: s.register?.warehouse?.name || "Main Warehouse",
                storeId: m?.storeId || null,
                storeName: m?.store?.name || s.register?.warehouse?.name || "Main Store",
                cashierId: s.cashierId,
                cashierName: s.cashierName,
                openingFloat: Number(s.openingFloat),
                cashSales: Number(s.cashSales),
                cardSales: Number(s.cardSales),
                upiSales: Number(s.upiSales),
                cashIn: Number(s.cashIn),
                cashOut: Number(s.cashOut),
                expectedCash: Number(s.expectedCash),
                actualCash: s.actualCash !== null && s.actualCash !== undefined ? Number(s.actualCash) : null,
                variance,
                hasVariance: variance !== null && Math.abs(variance) > 0.009,
                status: s.status,
                openedAt: s.openedAt.toISOString(),
                closedAt: s.closedAt ? s.closedAt.toISOString() : null,
                notes: s.notes || "",
            };
        });
        if (status === "closed_with_variance") {
            formatted = formatted.filter((s) => s.status === "closed" && s.hasVariance);
        }
        if (req.storeScope?.activeStoreId) {
            formatted = formatted.filter((s) => !s.storeId || s.storeId === req.storeScope.activeStoreId);
        }
        if (q) {
            formatted = formatted.filter((s) => s.cashierName.toLowerCase().includes(q) ||
                s.registerName.toLowerCase().includes(q) ||
                s.storeName.toLowerCase().includes(q));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load shift history" });
    }
});
// GET /api/sales/registers - List all Cash Register Terminals
exports.salesRouter.get("/registers", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminals.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const registers = await prisma_1.prisma.cashRegister.findMany({
            where: { tenantId },
            include: {
                warehouse: { select: { id: true, name: true } },
                shifts: { orderBy: { openedAt: "desc" }, take: 1 },
            },
            orderBy: { createdAt: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        const links = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.storeRegisterLink.findMany({ where: { tenantId }, include: { store: true }, take: (0, pagination_1.resolveSafeTake)(req) }), []);
        const linkByReg = new Map(links.map((l) => [l.registerId, l]));
        let formatted = registers.map((r, idx) => {
            const link = linkByReg.get(r.id);
            const lastShift = r.shifts?.[0] || null;
            return {
                id: r.id,
                name: r.name,
                code: link?.code || `POS-${String(idx + 1).padStart(2, "0")}`,
                storeId: link?.storeId || null,
                storeName: link?.store?.name || r.warehouse?.name || "Default Store",
                warehouseId: r.warehouseId,
                warehouseName: r.warehouse?.name || "Main Warehouse",
                status: r.status,
                isActive: link ? Boolean(link.isActive) : true,
                lastShiftAt: lastShift?.openedAt?.toISOString() || link?.lastShiftAt || null,
                createdAt: r.createdAt.toISOString(),
            };
        });
        if (req.storeScope?.activeStoreId) {
            formatted = formatted.filter((r) => !r.storeId || r.storeId === req.storeScope.activeStoreId);
        }
        else if (req.storeScope?.allowedStoreIds && req.storeScope.allowedStoreIds.length > 0) {
            formatted = formatted.filter((r) => !r.storeId || req.storeScope.allowedStoreIds.includes(r.storeId));
        }
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list terminals" });
    }
});
// POST /api/sales/registers - Create Cash Register Terminal
exports.salesRouter.post("/registers", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminals.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, code, storeId, warehouseId, isActive } = req.body;
        if (!name || !String(name).trim())
            return res.status(400).json({ error: "Terminal name is required" });
        let resolvedWh = warehouseId || null;
        if (!resolvedWh && storeId) {
            const st = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.store.findFirst({ where: { id: storeId, tenantId } }), null);
            resolvedWh = st?.warehouseId || null;
        }
        const reg = await prisma_1.prisma.cashRegister.create({
            data: {
                tenantId,
                name: String(name).trim(),
                warehouseId: resolvedWh,
                status: "closed",
            },
        });
        const termCode = String(code || `REG-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
        await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.storeRegisterLink.create({
            data: {
                tenantId,
                registerId: reg.id,
                storeId: storeId || null,
                code: termCode,
                isActive: isActive !== false,
            },
        }), null);
        return res.status(201).json({ ...reg, code: termCode, storeId: storeId || null, isActive: isActive !== false });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create terminal" });
    }
});
// PUT /api/sales/registers/:id - Update terminal
exports.salesRouter.put("/registers/:id", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminals.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { name, code, storeId, warehouseId, isActive } = req.body;
        const existing = await prisma_1.prisma.cashRegister.findFirst({ where: { id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Terminal not found" });
        const updated = await prisma_1.prisma.cashRegister.update({
            where: { id },
            data: {
                ...(name !== undefined ? { name: String(name).trim() } : {}),
                ...(warehouseId !== undefined ? { warehouseId: warehouseId || null } : {}),
            },
        });
        await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.storeRegisterLink.upsert({
            where: { registerId: id },
            update: {
                ...(code !== undefined ? { code: String(code).trim().toUpperCase() } : {}),
                ...(storeId !== undefined ? { storeId: storeId || null } : {}),
                ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
            },
            create: {
                tenantId,
                registerId: id,
                storeId: storeId || null,
                code: String(code || `REG-${id.slice(0, 4).toUpperCase()}`),
                isActive: isActive !== false,
            },
        }), null);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update terminal" });
    }
});
// DELETE /api/sales/registers/:id - Delete terminal
exports.salesRouter.delete("/registers/:id", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminals.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const openShift = await prisma_1.prisma.registerShift.findFirst({ where: { tenantId, registerId: req.params.id, status: "open" } });
        if (openShift)
            return res.status(400).json({ error: "Close active shift on this terminal before deleting it." });
        const deleted = await prisma_1.prisma.cashRegister.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Terminal not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete terminal" });
    }
});
// PUT /api/sales/approvals/pin - Set or update user's 4-6 digit Till Lock / Manager Override PIN
exports.salesRouter.put("/approvals/pin", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pin = String(req.body.pin || "").trim();
        if (!/^\d{4,6}$/.test(pin)) {
            return res.status(400).json({ error: "PIN must be 4 to 6 numeric digits." });
        }
        const pinHash = await (0, password_worker_pool_1.hashPasswordQueued)(pin);
        await prisma_1.prisma.userPosPin.upsert({
            where: { tenantId_userId: { tenantId, userId: req.user.userId } },
            update: { pinHash },
            create: { tenantId, userId: req.user.userId, pinHash },
        });
        return res.json({ success: true, message: "POS PIN updated successfully." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save POS PIN" });
    }
});
// POST /api/sales/approvals/verify-override - Verify Manager PIN or credentials and log PosApprovalOverride
exports.salesRouter.post("/approvals/verify-override", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { actionType, thresholdValue, actualValue, reason, managerEmail, password, pin, shiftId, saleId } = req.body;
        let approverUserId = null;
        let approverName = "";
        // Option 1: Verify via Manager Email + Password (or PIN)
        if (managerEmail && (password || pin)) {
            const mgr = await prisma_1.prisma.user.findUnique({
                where: { email: String(managerEmail).trim().toLowerCase() },
                include: {
                    profile: true,
                    workspaceRoleAssignments: {
                        where: { tenantId },
                        include: { role: { include: { permissions: { include: { permission: true } } } } },
                    },
                },
            });
            if (!mgr)
                return res.status(401).json({ error: "Manager account not found." });
            const assignment = mgr.workspaceRoleAssignments?.[0];
            const roleName = String(assignment?.role?.name || "").toLowerCase();
            const perms = (assignment?.role?.permissions || []).map((rp) => rp.permission?.code).filter(Boolean);
            const canOverride = roleName === "workspace admin" ||
                roleName === "store manager" ||
                perms.includes("pos.approvals.override");
            if (!canOverride) {
                return res.status(403).json({ error: "Selected user does not have Manager POS override authority." });
            }
            let verified = false;
            if (pin) {
                const pinRec = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.userPosPin.findUnique({ where: { tenantId_userId: { tenantId, userId: mgr.id } } }), null);
                if (pinRec?.pinHash) {
                    verified = await (0, password_worker_pool_1.verifyPasswordQueued)(String(pin), pinRec.pinHash);
                }
            }
            if (!verified && password && mgr.passwordHash) {
                verified = await (0, password_worker_pool_1.verifyPasswordQueued)(String(password), mgr.passwordHash);
            }
            if (!verified)
                return res.status(401).json({ error: "Invalid manager PIN or password." });
            approverUserId = mgr.id;
            approverName = mgr.profile?.fullName || mgr.email;
        }
        else if (pin) {
            // Option 2: Verify fast PIN against any manager/admin PIN registered in this tenant
            const pins = await (0, retail_schema_guard_1.safeRetailQuery)(
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /approvals/verify-override (userPosPin) requires complete scoped set for transactional/business integrity
            () => prisma_1.prisma.userPosPin.findMany({ where: { tenantId }, include: { user: { include: { profile: true } } } }), []);
            for (const rec of pins) {
                const match = await (0, password_worker_pool_1.verifyPasswordQueued)(String(pin), rec.pinHash);
                if (match) {
                    const assign = await prisma_1.prisma.userRoleAssignment.findUnique({
                        where: { userId_tenantId: { userId: rec.userId, tenantId } },
                        include: { role: { include: { permissions: { include: { permission: true } } } } },
                    });
                    const rn = String(assign?.role?.name || "").toLowerCase();
                    const pCodes = (assign?.role?.permissions || []).map((rp) => rp.permission?.code).filter(Boolean);
                    if (rn === "workspace admin" || rn === "store manager" || pCodes.includes("pos.approvals.override")) {
                        approverUserId = rec.userId;
                        approverName = rec.user?.profile?.fullName || rec.user?.email || "Manager";
                        break;
                    }
                }
            }
            if (!approverUserId)
                return res.status(401).json({ error: "Invalid manager override PIN." });
        }
        else if ((0, retail_schema_guard_1.isAdminRequest)(req) || (0, retail_schema_guard_1.hasUserPermission)(req, "pos.approvals.override")) {
            // Option 3: Caller is already an Admin or Store Manager self-approving
            approverUserId = req.user.userId;
            approverName = req.user?.profile?.fullName || req.user?.email || "Manager";
        }
        else {
            return res.status(400).json({ error: "Manager PIN or manager email & password required for override." });
        }
        const log = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.posApprovalOverride.create({
            data: {
                tenantId,
                storeId: req.storeScope?.activeStoreId || null,
                shiftId: shiftId || null,
                saleId: saleId || null,
                actionType: String(actionType || "manual_discount"),
                requestedById: req.user.userId,
                approvedById: approverUserId,
                thresholdValue: Number(thresholdValue || 0),
                actualValue: Number(actualValue || 0),
                reason: reason || null,
            },
        }), { id: `ovr-${Date.now()}` });
        return res.json({ success: true, overrideId: log.id, approvedBy: approverName });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Override verification failed" });
    }
});
// GET /api/sales/global-search - Cross-entity Ctrl+K search (Products, Sales, Customers)
exports.salesRouter.get("/global-search", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const q = String(req.query.q || "").trim();
        if (!q || q.length < 2) {
            return res.json({ products: [], sales: [], customers: [] });
        }
        const canProducts = (0, retail_schema_guard_1.hasUserPermission)(req, "inventory.products.view");
        const canSales = (0, retail_schema_guard_1.hasUserPermission)(req, "pos.sales.view");
        const canCustomers = (0, retail_schema_guard_1.hasUserPermission)(req, "crm.customers.view");
        const saleWhere = {
            tenantId,
            OR: [{ invoiceNo: { contains: q, mode: "insensitive" } }, { customerName: { contains: q, mode: "insensitive" } }],
        };
        (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(saleWhere, req);
        const [products, sales, customers] = await Promise.all([
            canProducts
                ? prisma_1.prisma.product.findMany({
                    where: {
                        tenantId,
                        isActive: true,
                        OR: [
                            { name: { contains: q, mode: "insensitive" } },
                            { sku: { contains: q, mode: "insensitive" } },
                            { barcode: { contains: q, mode: "insensitive" } },
                        ],
                    },
                    select: { id: true, name: true, sku: true, salePrice: true },
                    take: 6,
                })
                : [],
            canSales
                ? prisma_1.prisma.sale.findMany({
                    where: saleWhere,
                    select: { id: true, invoiceNo: true, customerName: true, total: true, paymentStatus: true, date: true },
                    orderBy: { createdAt: "desc" },
                    take: 6,
                })
                : [],
            canCustomers
                ? prisma_1.prisma.customer.findMany({
                    where: {
                        tenantId,
                        OR: [
                            { name: { contains: q, mode: "insensitive" } },
                            { email: { contains: q, mode: "insensitive" } },
                            { phone: { contains: q, mode: "insensitive" } },
                        ],
                    },
                    select: { id: true, name: true, email: true, phone: true },
                    take: 6,
                })
                : [],
        ]);
        return res.json({
            products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: Number(p.salePrice), url: `/products?search=${encodeURIComponent(p.sku)}` })),
            sales: sales.map((s) => ({ id: s.id, invoiceNo: s.invoiceNo, customerName: s.customerName, total: Number(s.total), paymentStatus: s.paymentStatus, url: `/pos-orders?search=${encodeURIComponent(s.invoiceNo)}` })),
            customers: customers.map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, url: `/customers?search=${encodeURIComponent(c.name)}` })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Global search failed" });
    }
});
// GET /api/sales/today-summary - Live Today's Register, Sales & RBAC-gated Income vs Expenditure for POS More drawer
exports.salesRouter.get("/today-summary", (0, retail_schema_guard_1.requireRetailPermission)("pos.terminal.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const where = { tenantId, date: { gte: startOfDay } };
        (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(where, req);
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /today-summary (sale) totals
        const sales = await prisma_1.prisma.sale.findMany({
            where,
            include: { payments: true },
            orderBy: { createdAt: "desc" },
        });
        let totalSales = 0;
        let collected = 0;
        let cashCollected = 0;
        let cardOnlineCollected = 0;
        let paidCount = 0;
        let unpaidCount = 0;
        for (const s of sales) {
            totalSales += Number(s.total || 0);
            collected += Number(s.paidAmount || 0);
            if (s.paymentStatus === "paid")
                paidCount++;
            else
                unpaidCount++;
            for (const p of s.payments) {
                if (p.method.toLowerCase().includes("cash"))
                    cashCollected += Number(p.amount || 0);
                else
                    cardOnlineCollected += Number(p.amount || 0);
            }
        }
        const canFinance = (0, retail_schema_guard_1.hasUserPermission)(req, "finance.accounts.view") || (0, retail_schema_guard_1.hasUserPermission)(req, "analytics.reports.view");
        let todayExpenses = null;
        if (canFinance) {
            const expAgg = await prisma_1.prisma.expenseClaim
                .aggregate({
                where: { tenantId, expenseDate: { gte: startOfDay } },
                _sum: { amount: true },
            })
                .catch(() => ({ _sum: { amount: 0 } }));
            todayExpenses = Number(expAgg._sum?.amount || 0);
        }
        return res.json({
            ordersCount: sales.length,
            paidCount,
            unpaidCount,
            totalSales: Math.round(totalSales * 100) / 100,
            collected: Math.round(collected * 100) / 100,
            outstandingDue: Math.max(0, Math.round((totalSales - collected) * 100) / 100),
            cashCollected: Math.round(cashCollected * 100) / 100,
            cardOnlineCollected: Math.round(cardOnlineCollected * 100) / 100,
            canViewIncomeExpenditure: canFinance,
            todayExpenses,
            netIncomeToday: canFinance && todayExpenses !== null ? Math.round((collected - todayExpenses) * 100) / 100 : null,
            orders: sales.slice(0, 50).map((s) => ({
                id: s.id,
                invoiceNo: s.invoiceNo,
                customerName: s.customerName || "Walk-in Customer",
                total: Number(s.total),
                paidAmount: Number(s.paidAmount),
                paymentStatus: s.paymentStatus,
                paymentMethod: s.paymentMethod,
                createdAt: s.createdAt.toISOString(),
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load today's summary" });
    }
});
// GET /api/sales/customer-payments - Unified Customer Payment Collection Ledger
exports.salesRouter.get("/customer-payments", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { customerId, method, startDate, endDate } = req.query;
        const saleWhere = { tenantId };
        if (customerId && customerId !== "all")
            saleWhere.customerId = String(customerId);
        (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(saleWhere, req);
        const paymentWhere = { sale: saleWhere };
        if (method && method !== "all")
            paymentWhere.method = { contains: String(method), mode: "insensitive" };
        if (startDate || endDate) {
            paymentWhere.paidAt = {};
            if (startDate)
                paymentWhere.paidAt.gte = new Date(String(startDate));
            if (endDate)
                paymentWhere.paidAt.lte = new Date(String(endDate));
        }
        const rows = await prisma_1.prisma.salePayment.findMany({
            where: paymentWhere,
            include: {
                sale: { select: { id: true, invoiceNo: true, customerId: true, customerName: true, total: true, paidAmount: true, paymentStatus: true } },
            },
            orderBy: { paidAt: "desc" },
            take: 300,
        });
        const totalCollected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
        return res.json({
            totalCollected: Math.round(totalCollected * 100) / 100,
            count: rows.length,
            payments: rows.map((r) => ({
                id: r.id,
                date: r.paidAt.toISOString(),
                saleId: r.saleId,
                invoiceNo: r.sale.invoiceNo,
                customerId: r.sale.customerId,
                customerName: r.sale.customerName || "Walk-in Customer",
                method: r.method,
                referenceNo: r.referenceNo || "",
                amount: Number(r.amount),
                saleTotal: Number(r.sale.total),
                saleStatus: r.sale.paymentStatus,
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load customer payments" });
    }
});
// GET /api/sales/customer-statements - Customer Balances & Statements Overview
exports.salesRouter.get("/customer-statements", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const saleWhere = { tenantId };
        (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(saleWhere, req);
        const sales = await prisma_1.prisma.sale.findMany({
            where: saleWhere,
            include: { customer: true, payments: true },
            orderBy: { date: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const map = new Map();
        for (const s of sales) {
            const key = s.customerId || `walkin:${s.customerName || "Walk-in Customer"}`;
            const existing = map.get(key) || {
                customerId: s.customerId,
                customerName: s.customer?.name || s.customerName || "Walk-in Customer",
                email: s.customer?.email || "",
                phone: s.customer?.phone || "",
                openInvoices: 0,
                totalInvoiced: 0,
                totalPaid: 0,
                outstanding: 0,
                lastSaleAt: s.date.toISOString(),
                ledger: [],
            };
            const due = Math.max(0, Number(s.total) - Number(s.paidAmount));
            existing.totalInvoiced += Number(s.total);
            existing.totalPaid += Number(s.paidAmount);
            existing.outstanding += due;
            if (due > 0.009)
                existing.openInvoices++;
            existing.ledger.push({
                type: "invoice",
                date: s.date.toISOString(),
                reference: s.invoiceNo,
                debit: Number(s.total),
                credit: 0,
                status: s.paymentStatus,
            });
            for (const p of s.payments) {
                existing.ledger.push({
                    type: "payment",
                    date: p.paidAt.toISOString(),
                    reference: p.referenceNo || s.invoiceNo,
                    method: p.method,
                    debit: 0,
                    credit: Number(p.amount),
                });
            }
            map.set(key, existing);
        }
        const balances = Array.from(map.values()).map((b) => ({
            ...b,
            totalInvoiced: Math.round(b.totalInvoiced * 100) / 100,
            totalPaid: Math.round(b.totalPaid * 100) / 100,
            outstanding: Math.round(b.outstanding * 100) / 100,
        }));
        const withBalance = balances.filter((b) => b.outstanding > 0.009);
        return res.json({
            summary: {
                customersWithBalance: withBalance.length,
                openInvoices: withBalance.reduce((s, b) => s + b.openInvoices, 0),
                totalOutstanding: Math.round(withBalance.reduce((s, b) => s + b.outstanding, 0) * 100) / 100,
            },
            balances,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load customer statements" });
    }
});
// PUT /api/sales/:id - Edit sale metadata (notes, deliveryAddress, customerName)
exports.salesRouter.put("/:id", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { customerName, notes, deliveryAddress, lifecycleStatus } = req.body;
        const sale = await prisma_1.prisma.sale.findFirst({ where: { id, tenantId } });
        if (!sale)
            return res.status(404).json({ error: "Sale not found" });
        const updated = await prisma_1.prisma.sale.update({
            where: { id },
            data: {
                ...(customerName !== undefined ? { customerName } : {}),
                ...(notes !== undefined ? { notes } : {}),
            },
        });
        if (deliveryAddress !== undefined || lifecycleStatus !== undefined) {
            await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.saleRetailMeta.upsert({
                where: { saleId: id },
                update: {
                    ...(deliveryAddress !== undefined ? { deliveryAddress } : {}),
                    ...(lifecycleStatus !== undefined ? { lifecycleStatus } : {}),
                },
                create: {
                    tenantId,
                    saleId: id,
                    deliveryAddress: deliveryAddress || null,
                    lifecycleStatus: lifecycleStatus || "completed",
                },
            }), null);
        }
        return res.json({ success: true, sale: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update sale" });
    }
});
// POST /api/sales/:id/cancel - Cancel sale & restock items (Admin / Store Manager only — blocked for Cashier!)
exports.salesRouter.post("/:id/cancel", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const reason = String(req.body.reason || "Sale cancelled").trim();
        const sale = await prisma_1.prisma.sale.findFirst({
            where: { id, tenantId },
            include: { details: true },
        });
        if (!sale)
            return res.status(404).json({ error: "Sale not found" });
        if (sale.paymentStatus === "cancelled") {
            return res.status(409).json({ error: "Sale is already cancelled." });
        }
        await prisma_1.prisma.$transaction(async (tx) => {
            if (sale.warehouseId) {
                for (const d of sale.details) {
                    const prod = await tx.product.findUnique({ where: { id: d.productId }, select: { type: true } });
                    if (prod && String(prod.type || "").toLowerCase() !== "service") {
                        await inventory_movement_service_1.InventoryMovementService.increaseStock({
                            tenantId,
                            productId: d.productId,
                            warehouseId: sale.warehouseId,
                            quantity: d.quantity,
                            movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.ADJUSTMENT_IN,
                            referenceType: "SALE_CANCEL",
                            referenceId: sale.id,
                            createdById: req.user?.userId || null,
                            notes: `Cancelled sale restock (${sale.invoiceNo}): ${reason}`,
                            tx,
                        });
                    }
                }
            }
            await tx.sale.update({
                where: { id: sale.id },
                data: {
                    paymentStatus: "cancelled",
                    notes: `${sale.notes ? sale.notes + " | " : ""}[CANCELLED] ${reason}`,
                },
            });
            await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.saleRetailMeta.upsert({
                where: { saleId: sale.id },
                update: {
                    lifecycleStatus: "cancelled",
                    cancelledAt: new Date(),
                    cancelledById: req.user?.userId || null,
                    cancelReason: reason,
                },
                create: {
                    tenantId,
                    saleId: sale.id,
                    lifecycleStatus: "cancelled",
                    cancelledAt: new Date(),
                    cancelledById: req.user?.userId || null,
                    cancelReason: reason,
                },
            }), null);
        });
        (0, socket_1.broadcastToTenant)(tenantId, "pos:sale_cancelled", { saleId: sale.id, invoiceNo: sale.invoiceNo });
        return res.json({ success: true, message: `Sale ${sale.invoiceNo} cancelled and stock restored.` });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to cancel sale" });
    }
});
// GET /api/sales/:id - Retrieve single sale / receipt with details & payment history
exports.salesRouter.get("/:id", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const sale = await prisma_1.prisma.sale.findFirst({
            where: { id, tenantId },
            include: {
                customer: true,
                warehouse: true,
                details: {
                    include: {
                        product: true,
                    },
                },
                payments: {
                    orderBy: { paidAt: "asc" },
                },
            },
        });
        if (!sale) {
            return res.status(404).json({ error: "Sale not found" });
        }
        const formatted = {
            id: sale.id,
            receiptNo: sale.invoiceNo,
            invoiceNo: sale.invoiceNo,
            type: sale.type,
            customer: sale.customerName || sale.customer?.name || "Walk-in Customer",
            customerName: sale.customerName || sale.customer?.name || "Walk-in Customer",
            customerGstin: sale.customerGstin || sale.customer?.gstin || "",
            customerId: sale.customerId,
            warehouseId: sale.warehouseId,
            warehouseName: sale.warehouse?.name || "Main Warehouse",
            cashier: sale.cashierName || "Cashier",
            date: sale.date.toISOString(),
            completedAt: sale.createdAt.toISOString(),
            subtotal: Number(sale.subtotal),
            discountPct: sale.discountPct ? Number(sale.discountPct) : 0,
            discountAmt: Number(sale.discountAmt),
            taxMode: sale.taxMode || "sgst_cgst",
            cgst: Number(sale.cgst),
            sgst: Number(sale.sgst),
            igst: Number(sale.igst),
            totalTax: Number(sale.totalTax),
            total: Number(sale.total),
            amount: Number(sale.total),
            paidAmount: Number(sale.paidAmount),
            remainingBalance: Math.max(0, Number(sale.total) - Number(sale.paidAmount)),
            paymentStatus: sale.paymentStatus,
            paymentMode: sale.paymentMethod,
            notes: sale.notes || "",
            items: sale.details.map((d) => ({
                id: d.productId,
                name: d.productName,
                sku: d.sku || "",
                hsn_sac: d.hsnSac || "",
                unit: d.unit || "Pcs",
                price: Number(d.price),
                qty: d.quantity,
                quantity: d.quantity,
                taxRate: Number(d.taxRate),
                taxAmount: Number(d.taxAmount),
                discount: Number(d.discount),
                subtotal: Number(d.subtotal),
            })),
            payments: sale.payments.map((p) => ({
                id: p.id,
                amount: Number(p.amount),
                method: p.method,
                referenceNo: p.referenceNo,
                notes: p.notes || "",
                paidAt: p.paidAt.toISOString(),
            })),
        };
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch sale" });
    }
});
// GET /api/sales/:id/payments - List all payment installments for a sale
exports.salesRouter.get("/:id/payments", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const sale = await prisma_1.prisma.sale.findFirst({
            where: { id, tenantId },
            select: { id: true, invoiceNo: true, total: true, paidAmount: true, paymentStatus: true },
        });
        if (!sale) {
            return res.status(404).json({ error: "Sale not found" });
        }
        const payments = await prisma_1.prisma.salePayment.findMany({
            where: { saleId: id },
            orderBy: { paidAt: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({
            saleId: sale.id,
            invoiceNo: sale.invoiceNo,
            total: Number(sale.total),
            paidAmount: Number(sale.paidAmount),
            remainingBalance: Math.max(0, Number(sale.total) - Number(sale.paidAmount)),
            paymentStatus: sale.paymentStatus,
            payments: payments.map((p) => ({
                id: p.id,
                amount: Number(p.amount),
                method: p.method,
                referenceNo: p.referenceNo,
                notes: p.notes || "",
                idempotencyKey: p.idempotencyKey || null,
                paidAt: p.paidAt.toISOString(),
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch sale payments" });
    }
});
// GET /api/sales/:id/returns - List returns for a specific sale
exports.salesRouter.get("/:id/returns", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.view", "customer"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const sale = await prisma_1.prisma.sale.findFirst({
            where: { id, tenantId },
            select: { id: true },
        });
        if (!sale) {
            return res.status(404).json({ error: "Sale not found" });
        }
        const returns = await prisma_1.prisma.salesReturn.findMany({
            where: { saleId: id, tenantId },
            include: {
                details: { include: { product: true } },
                creditNote: true,
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(returns);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch sale returns" });
    }
});
// POST /api/sales/:id/payments - Record customer payment / AR settlement with concurrency & overpayment guards
exports.salesRouter.post("/:id/payments", (0, retail_schema_guard_1.requireRetailPermission)("pos.sales.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const body = req.body;
        const paymentAmount = Number(body.amount);
        if (isNaN(paymentAmount) || paymentAmount <= 0) {
            return res.status(400).json({ error: "Payment amount must be greater than 0" });
        }
        const method = body.method || body.paymentMethod || body.paymentMode || "Bank Transfer";
        const referenceNo = body.referenceNo || body.referenceNumber || `PAY-${Date.now()}`;
        const notes = body.notes || "";
        const idempotencyKey = body.idempotencyKey || null;
        // Idempotency check
        if (idempotencyKey) {
            const existingPayment = await prisma_1.prisma.salePayment.findFirst({
                where: {
                    saleId: id,
                    idempotencyKey,
                },
            });
            if (existingPayment) {
                return res.status(409).json({
                    error: "A payment with this idempotency key has already been recorded",
                    code: "DUPLICATE_PAYMENT",
                    payment: existingPayment,
                });
            }
        }
        const { payment, updatedSale } = await prisma_1.prisma.$transaction(async (tx) => {
            // Re-read sale within transaction
            const sale = await tx.sale.findFirst({
                where: { id, tenantId },
            });
            if (!sale) {
                throw new Error("NOT_FOUND");
            }
            const total = Number(sale.total);
            const currentPaid = Number(sale.paidAmount);
            const remainingBalance = Math.round((total - currentPaid) * 100) / 100;
            if (paymentAmount > remainingBalance + 0.001) {
                throw new Error(`OVERPAYMENT: Payment amount (${paymentAmount}) exceeds remaining balance (${remainingBalance})`);
            }
            // Concurrency check: optimistic lock via updateMany
            const newPaidAmount = Math.round((currentPaid + paymentAmount) * 100) / 100;
            const newPaymentStatus = newPaidAmount >= total - 0.001 ? "paid" : "partial";
            const updateCount = await tx.sale.updateMany({
                where: {
                    id,
                    tenantId,
                    paidAmount: sale.paidAmount, // optimistic locking guard against race condition
                },
                data: {
                    paidAmount: newPaidAmount,
                    paymentStatus: newPaymentStatus,
                    paymentMethod: method,
                },
            });
            if (updateCount.count === 0) {
                throw new Error("PAYMENT_RACE: Concurrent payment detected. Please retry.");
            }
            const newPayment = await tx.salePayment.create({
                data: {
                    saleId: id,
                    amount: paymentAmount,
                    method,
                    referenceNo,
                    notes,
                    idempotencyKey,
                    paidAt: body.date ? new Date(body.date) : new Date(),
                    createdById: req.user?.userId || req.user?.id,
                },
            });
            // Update open cash register shift if active
            const openShift = await tx.registerShift.findFirst({
                where: { tenantId, status: "open" },
            });
            if (openShift) {
                const mode = method.toLowerCase();
                const updateData = {};
                if (mode.includes("cash")) {
                    updateData.cashSales = { increment: paymentAmount };
                    updateData.expectedCash = { increment: paymentAmount };
                }
                else if (mode.includes("card")) {
                    updateData.cardSales = { increment: paymentAmount };
                }
                else {
                    updateData.upiSales = { increment: paymentAmount };
                }
                await tx.registerShift.update({
                    where: { id: openShift.id },
                    data: updateData,
                });
            }
            const freshSale = await tx.sale.findUnique({
                where: { id },
                include: { customer: true, details: true, payments: true },
            });
            return { payment: newPayment, updatedSale: freshSale };
        });
        // ⚡ Auto-post to Double-Entry General Ledger (AR Clearance)
        try {
            await (0, ledger_posting_service_1.autoPostCustomerPaymentToLedger)({
                tenantId,
                paymentId: payment.id,
                saleId: id,
                invoiceNo: updatedSale?.invoiceNo || id,
                amount: paymentAmount,
                method,
                customerName: updatedSale?.customerName || updatedSale?.customer?.name,
            });
        }
        catch (glErr) {
            console.error("Auto-post customer payment to ledger error:", glErr);
        }
        (0, socket_1.broadcastToTenant)(tenantId, "sales:payment_recorded", {
            saleId: id,
            invoiceNo: updatedSale?.invoiceNo,
            paymentId: payment.id,
            amount: paymentAmount,
            paidAmount: Number(updatedSale?.paidAmount),
            paymentStatus: updatedSale?.paymentStatus,
        });
        return res.status(201).json({
            success: true,
            message: `Payment of ${paymentAmount} recorded successfully`,
            payment: {
                id: payment.id,
                amount: Number(payment.amount),
                method: payment.method,
                referenceNo: payment.referenceNo,
                notes: payment.notes || "",
                paidAt: payment.paidAt.toISOString(),
            },
            sale: {
                id: updatedSale?.id,
                invoiceNo: updatedSale?.invoiceNo,
                total: Number(updatedSale?.total),
                paidAmount: Number(updatedSale?.paidAmount),
                remainingBalance: Math.max(0, Number(updatedSale?.total) - Number(updatedSale?.paidAmount)),
                paymentStatus: updatedSale?.paymentStatus,
            },
        });
    }
    catch (err) {
        console.error("Customer payment error:", err);
        if (err.message === "NOT_FOUND") {
            return res.status(404).json({ error: "Sale not found" });
        }
        if (err.message?.startsWith("OVERPAYMENT")) {
            return res.status(400).json({ error: err.message, code: "OVERPAYMENT" });
        }
        if (err.message?.startsWith("PAYMENT_RACE")) {
            return res.status(409).json({ error: err.message, code: "PAYMENT_RACE" });
        }
        if (err instanceof ledger_posting_service_1.PeriodPostingError || err.code === "PERIOD_CLOSED_FOR_POSTING") {
            return res.status(400).json({ error: err.message, code: "PERIOD_CLOSED_FOR_POSTING" });
        }
        return res.status(500).json({ error: err.message || "Failed to record customer payment" });
    }
});
