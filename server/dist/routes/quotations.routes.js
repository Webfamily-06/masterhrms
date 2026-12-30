"use strict";
/**
 * Retail Sales Quotations Routes (`/api/quotations`)
 *
 * Dedicated retail line-item quotation workflow decoupled from B2B `CrmProposal`:
 *   Draft -> Sent -> Converted (creates Sale + Invoice) | Cancelled
 * Cashier holds create/edit/send/convert/cancel without `delete`.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.quotationsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const store_scope_middleware_1 = require("../middleware/store-scope.middleware");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const inventory_movement_service_1 = require("../services/inventory-movement.service");
const inventory_movement_types_1 = require("../services/inventory-movement.types");
const pagination_1 = require("../lib/pagination");
exports.quotationsRouter = (0, express_1.Router)();
exports.quotationsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
// GET /api/quotations - List quotations with KPI summary
exports.quotationsRouter.get("/", (0, auth_1.requirePermission)("crm.quotations.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const where = { tenantId };
        if (req.query.status && req.query.status !== "all")
            where.status = String(req.query.status);
        const scopeCheck = (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(where, req, req.query.warehouseId ? String(req.query.warehouseId) : null);
        if (scopeCheck.forbidden)
            return res.status(403).json({ error: "Forbidden warehouse scope" });
        const quotes = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.salesQuotation.findMany({
            where,
            include: {
                customer: { select: { id: true, name: true, email: true, phone: true } },
                store: { select: { id: true, name: true, code: true } },
                details: true,
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        const formatted = quotes.map((q) => ({
            id: q.id,
            quotationNo: q.quotationNo,
            storeId: q.storeId,
            storeName: q.store?.name || "Main Store",
            warehouseId: q.warehouseId,
            customerId: q.customerId,
            customerName: q.customerName || q.customer?.name || "Walk-in Customer",
            customerEmail: q.customerEmail || q.customer?.email || "",
            status: q.status,
            subtotal: Number(q.subtotal || 0),
            discountAmt: Number(q.discountAmt || 0),
            taxAmt: Number(q.taxAmt || 0),
            shippingAmt: Number(q.shippingAmt || 0),
            total: Number(q.total || 0),
            validUntil: q.validUntil ? new Date(q.validUntil).toISOString() : null,
            convertedSaleId: q.convertedSaleId || null,
            notes: q.notes || "",
            itemsCount: q.details?.length || 0,
            items: (q.details || []).map((d) => ({
                id: d.id,
                productId: d.productId,
                productName: d.productName,
                sku: d.sku || "",
                quantity: Number(d.quantity),
                unitPrice: Number(d.unitPrice),
                taxRate: Number(d.taxRate),
                taxAmount: Number(d.taxAmount),
                discount: Number(d.discount),
                subtotal: Number(d.subtotal),
            })),
            createdAt: q.createdAt,
        }));
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load quotations" });
    }
});
// POST /api/quotations - Create retail quotation with SKU lines
exports.quotationsRouter.post("/", (0, auth_1.requirePermission)("crm.quotations.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const b = req.body;
        const rawItems = Array.isArray(b.items) ? b.items : [];
        if (rawItems.length === 0) {
            return res.status(400).json({ error: "At least one quotation line item is required." });
        }
        let subtotal = 0;
        let taxAmt = 0;
        const preparedLines = rawItems.map((it) => {
            const qty = Math.max(0.001, Number(it.quantity || it.qty || 1));
            const unitPrice = Number(it.unitPrice ?? it.price ?? 0);
            const taxRate = Number(it.taxRate || 0);
            const discount = Number(it.discount || 0);
            const lineBase = Math.max(0, qty * unitPrice - discount);
            const lineTax = Math.round(lineBase * (taxRate / 100) * 100) / 100;
            const lineSub = Math.round((lineBase + lineTax) * 100) / 100;
            subtotal += lineBase;
            taxAmt += lineTax;
            return {
                productId: it.productId || null,
                productName: it.productName || it.name || "Item",
                sku: it.sku || null,
                quantity: qty,
                unitPrice,
                taxRate,
                taxAmount: lineTax,
                discount,
                subtotal: lineSub,
            };
        });
        const discountAmt = Number(b.discountAmt || 0);
        const shippingAmt = Number(b.shippingAmt || 0);
        const total = Math.max(0, Math.round((subtotal - discountAmt + taxAmt + shippingAmt) * 100) / 100);
        const count = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.salesQuotation.count({ where: { tenantId } }), 0);
        const quotationNo = b.quotationNo || `QT-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}-${Math.floor(100 + Math.random() * 900)}`;
        const created = await prisma_1.prisma.salesQuotation.create({
            data: {
                tenantId,
                quotationNo,
                storeId: b.storeId || req.storeScope?.activeStoreId || null,
                warehouseId: b.warehouseId || req.storeScope?.activeWarehouseId || null,
                customerId: b.customerId || null,
                customerName: b.customerName || "Walk-in Customer",
                customerEmail: b.customerEmail || null,
                status: b.status === "sent" ? "sent" : "draft",
                subtotal: Math.round(subtotal * 100) / 100,
                discountAmt,
                taxAmt: Math.round(taxAmt * 100) / 100,
                shippingAmt,
                total,
                validUntil: b.validUntil ? new Date(b.validUntil) : null,
                notes: b.notes || null,
                createdById: req.user?.userId || null,
                details: { create: preparedLines },
            },
            include: { details: true },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create quotation" });
    }
});
// PUT /api/quotations/:id - Edit draft/sent quotation
exports.quotationsRouter.put("/:id", (0, auth_1.requirePermission)("crm.quotations.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.salesQuotation.findFirst({ where: { id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Quotation not found" });
        if (existing.status === "converted")
            return res.status(400).json({ error: "Converted quotations cannot be edited." });
        const b = req.body;
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            let totalsUpdate = {};
            if (Array.isArray(b.items) && b.items.length > 0) {
                let subtotal = 0;
                let taxAmt = 0;
                const lines = b.items.map((it) => {
                    const qty = Math.max(0.001, Number(it.quantity || it.qty || 1));
                    const unitPrice = Number(it.unitPrice ?? it.price ?? 0);
                    const taxRate = Number(it.taxRate || 0);
                    const discount = Number(it.discount || 0);
                    const lineBase = Math.max(0, qty * unitPrice - discount);
                    const lineTax = Math.round(lineBase * (taxRate / 100) * 100) / 100;
                    subtotal += lineBase;
                    taxAmt += lineTax;
                    return {
                        productId: it.productId || null,
                        productName: it.productName || it.name || "Item",
                        sku: it.sku || null,
                        quantity: qty,
                        unitPrice,
                        taxRate,
                        taxAmount: lineTax,
                        discount,
                        subtotal: Math.round((lineBase + lineTax) * 100) / 100,
                    };
                });
                await tx.salesQuotationDetail.deleteMany({ where: { quotationId: id } });
                await tx.salesQuotationDetail.createMany({ data: lines.map((l) => ({ ...l, quotationId: id })) });
                const discountAmt = Number(b.discountAmt ?? existing.discountAmt);
                const shippingAmt = Number(b.shippingAmt ?? existing.shippingAmt);
                totalsUpdate = {
                    subtotal: Math.round(subtotal * 100) / 100,
                    discountAmt,
                    taxAmt: Math.round(taxAmt * 100) / 100,
                    shippingAmt,
                    total: Math.max(0, Math.round((subtotal - discountAmt + taxAmt + shippingAmt) * 100) / 100),
                };
            }
            return tx.salesQuotation.update({
                where: { id },
                data: {
                    ...(b.customerName !== undefined ? { customerName: b.customerName } : {}),
                    ...(b.customerEmail !== undefined ? { customerEmail: b.customerEmail } : {}),
                    ...(b.customerId !== undefined ? { customerId: b.customerId || null } : {}),
                    ...(b.validUntil !== undefined ? { validUntil: b.validUntil ? new Date(b.validUntil) : null } : {}),
                    ...(b.notes !== undefined ? { notes: b.notes } : {}),
                    ...(b.status !== undefined ? { status: b.status } : {}),
                    ...totalsUpdate,
                },
                include: { details: true },
            });
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update quotation" });
    }
});
// POST /api/quotations/:id/send - Mark quotation as sent
exports.quotationsRouter.post("/:id/send", (0, auth_1.requirePermission)("crm.quotations.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const updated = await prisma_1.prisma.salesQuotation.updateMany({
            where: { id: req.params.id, tenantId, status: { in: ["draft", "sent"] } },
            data: { status: "sent" },
        });
        if (updated.count === 0)
            return res.status(400).json({ error: "Quotation cannot be sent in its current status." });
        return res.json({ success: true, status: "sent" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to send quotation" });
    }
});
// POST /api/quotations/:id/cancel - Cancel quotation
exports.quotationsRouter.post("/:id/cancel", (0, auth_1.requirePermission)("crm.quotations.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const updated = await prisma_1.prisma.salesQuotation.updateMany({
            where: { id: req.params.id, tenantId, status: { in: ["draft", "sent"] } },
            data: { status: "cancelled" },
        });
        if (updated.count === 0)
            return res.status(400).json({ error: "Quotation cannot be cancelled." });
        return res.json({ success: true, status: "cancelled" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to cancel quotation" });
    }
});
// POST /api/quotations/:id/convert - Convert quotation directly into a Sale / Invoice
exports.quotationsRouter.post("/:id/convert", (0, auth_1.requirePermission)("pos.sales.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const quote = await prisma_1.prisma.salesQuotation.findFirst({
            where: { id: req.params.id, tenantId },
            include: { details: true },
        });
        if (!quote)
            return res.status(404).json({ error: "Quotation not found" });
        if (quote.status === "converted")
            return res.status(409).json({ error: "Quotation is already converted.", saleId: quote.convertedSaleId });
        if (quote.status === "cancelled")
            return res.status(400).json({ error: "Cancelled quotation cannot be converted." });
        let warehouseId = quote.warehouseId || req.storeScope?.activeWarehouseId;
        if (!warehouseId) {
            const defWh = await prisma_1.prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
            warehouseId = defWh?.id || (await prisma_1.prisma.warehouse.findFirst({ where: { tenantId } }))?.id || null;
        }
        const sale = await prisma_1.prisma.$transaction(async (tx) => {
            const count = await tx.sale.count({ where: { tenantId } });
            const invoiceNo = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;
            const createdSale = await tx.sale.create({
                data: {
                    tenantId,
                    invoiceNo,
                    type: "invoice",
                    customerId: quote.customerId || null,
                    customerName: quote.customerName,
                    warehouseId,
                    cashierId: req.user?.userId || null,
                    cashierName: req.user?.email || "Staff",
                    subtotal: quote.subtotal,
                    discountAmt: quote.discountAmt,
                    totalTax: quote.taxAmt,
                    total: quote.total,
                    paidAmount: 0,
                    paymentStatus: "unpaid",
                    paymentMethod: "Pending",
                    notes: `Converted from Quotation ${quote.quotationNo}${quote.notes ? ` — ${quote.notes}` : ""}`,
                    date: new Date(),
                },
            });
            for (const d of quote.details) {
                if (d.productId) {
                    await tx.saleDetail.create({
                        data: {
                            saleId: createdSale.id,
                            productId: d.productId,
                            productName: d.productName,
                            sku: d.sku,
                            price: d.unitPrice,
                            quantity: Math.max(1, Math.round(Number(d.quantity))),
                            taxRate: d.taxRate,
                            taxAmount: d.taxAmount,
                            discount: d.discount,
                            subtotal: d.subtotal,
                        },
                    });
                    if (warehouseId) {
                        const prod = await tx.product.findUnique({ where: { id: d.productId }, select: { type: true } });
                        if (prod && String(prod.type || "").toLowerCase() !== "service") {
                            await inventory_movement_service_1.InventoryMovementService.decreaseStock({
                                tenantId,
                                productId: d.productId,
                                warehouseId,
                                quantity: Number(d.quantity),
                                movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.POS_SALE,
                                referenceType: "QUOTATION_CONVERT",
                                referenceId: createdSale.id,
                                createdById: req.user?.userId || null,
                                notes: `Converted from ${quote.quotationNo}`,
                                tx,
                            });
                        }
                    }
                }
            }
            await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.saleRetailMeta.create({
                data: {
                    tenantId,
                    saleId: createdSale.id,
                    storeId: quote.storeId || null,
                    channel: "quote",
                    shippingAmt: quote.shippingAmt,
                    lifecycleStatus: "completed",
                },
            }), null);
            await tx.salesQuotation.update({
                where: { id: quote.id },
                data: { status: "converted", convertedSaleId: createdSale.id },
            });
            return createdSale;
        });
        return res.status(201).json({ success: true, sale });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to convert quotation" });
    }
});
// DELETE /api/quotations/:id - Delete quotation (Manager/Admin only; hidden from Cashier)
exports.quotationsRouter.delete("/:id", (0, auth_1.requirePermission)("crm.quotations.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const deleted = await prisma_1.prisma.salesQuotation.deleteMany({ where: { id: req.params.id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Quotation not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete quotation" });
    }
});
