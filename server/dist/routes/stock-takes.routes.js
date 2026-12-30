"use strict";
/**
 * Stock Reconciliation / Physical Shelf Count Routes (`/api/stock-takes`)
 *
 * Workflow: `counting` -> `in_review` -> `posted` (atomically creates `StockAdjustment`
 * + `StockMovement` entries via `InventoryMovementService` for all non-zero variances).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.stockTakesRouter = void 0;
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
exports.stockTakesRouter = (0, express_1.Router)();
exports.stockTakesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
// GET /api/stock-takes/status-counts
exports.stockTakesRouter.get("/status-counts", (0, auth_1.requirePermission)("inventory.stock_takes.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const where = { tenantId };
        (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(where, req, req.query.warehouseId ? String(req.query.warehouseId) : null);
        const rows = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.stockTake.findMany({ where, select: { status: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }), []);
        const counts = { total: rows.length, counting: 0, inReview: 0, posted: 0, cancelled: 0 };
        for (const r of rows) {
            if (r.status === "counting")
                counts.counting++;
            else if (r.status === "in_review")
                counts.inReview++;
            else if (r.status === "posted")
                counts.posted++;
            else if (r.status === "cancelled")
                counts.cancelled++;
        }
        return res.json(counts);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load stock take counts" });
    }
});
// GET /api/stock-takes - List physical shelf counts
exports.stockTakesRouter.get("/", (0, auth_1.requirePermission)("inventory.stock_takes.view"), async (req, res) => {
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
        const list = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.stockTake.findMany({
            where,
            include: {
                warehouse: { select: { id: true, name: true } },
                store: { select: { id: true, name: true, code: true } },
                lines: {
                    include: {
                        product: { select: { id: true, name: true, sku: true } },
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        const formatted = list.map((st) => {
            const totalLines = st.lines?.length || 0;
            const varianceLines = (st.lines || []).filter((l) => Number(l.varianceQty) !== 0).length;
            const netVariance = (st.lines || []).reduce((acc, l) => acc + Number(l.varianceQty || 0), 0);
            return {
                ...st,
                warehouseName: st.warehouse?.name || "Warehouse",
                storeName: st.store?.name || st.warehouse?.name || "Store",
                totalLines,
                varianceLines,
                netVariance,
            };
        });
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list stock takes" });
    }
});
// POST /api/stock-takes - Start a new stock take seeded with live system quantities
exports.stockTakesRouter.post("/", (0, auth_1.requirePermission)("inventory.stock_takes.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { warehouseId, storeId, notes, productIds } = req.body;
        let resolvedWh = warehouseId || req.storeScope?.activeWarehouseId;
        if (!resolvedWh) {
            const wh = await prisma_1.prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
            resolvedWh = wh?.id || (await prisma_1.prisma.warehouse.findFirst({ where: { tenantId } }))?.id;
        }
        if (!resolvedWh)
            return res.status(400).json({ error: "Warehouse is required to start a stock take." });
        const products = await prisma_1.prisma.product.findMany({
            where: {
                tenantId,
                isActive: true,
                ...(Array.isArray(productIds) && productIds.length > 0 ? { id: { in: productIds } } : {}),
            },
            include: {
                warehouseStocks: { where: { warehouseId: resolvedWh } },
            },
            take: 500,
        });
        const count = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.stockTake.count({ where: { tenantId } }), 0);
        const referenceNo = `STAK-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}-${Math.floor(100 + Math.random() * 900)}`;
        const created = await prisma_1.prisma.stockTake.create({
            data: {
                tenantId,
                referenceNo,
                warehouseId: resolvedWh,
                storeId: storeId || req.storeScope?.activeStoreId || null,
                status: "counting",
                notes: notes || "",
                createdById: req.user?.userId || null,
                lines: {
                    create: products
                        .filter((p) => String(p.type || "").toLowerCase() !== "service")
                        .map((p) => {
                        const sysQty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity), 0);
                        return {
                            productId: p.id,
                            systemQty: sysQty,
                            countedQty: sysQty,
                            varianceQty: 0,
                        };
                    }),
                },
            },
            include: {
                warehouse: true,
                lines: { include: { product: { select: { id: true, name: true, sku: true } } } },
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to start stock take" });
    }
});
// PUT /api/stock-takes/:id/counts - Save physical counted quantities & recompute variances
exports.stockTakesRouter.put("/:id/counts", (0, auth_1.requirePermission)("inventory.stock_takes.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { lines, notes } = req.body;
        const st = await prisma_1.prisma.stockTake.findFirst({ where: { id, tenantId }, include: { lines: true } });
        if (!st)
            return res.status(404).json({ error: "Stock take not found" });
        if (st.status === "posted" || st.status === "cancelled") {
            return res.status(400).json({ error: `Cannot edit a ${st.status} stock take.` });
        }
        const lineMap = new Map(st.lines.map((l) => [l.id, l]));
        await prisma_1.prisma.$transaction(async (tx) => {
            if (notes !== undefined) {
                await tx.stockTake.update({ where: { id }, data: { notes } });
            }
            if (Array.isArray(lines)) {
                for (const item of lines) {
                    const existing = lineMap.get(item.id);
                    if (!existing)
                        continue;
                    const counted = Number(item.countedQty ?? existing.countedQty);
                    const variance = Math.round((counted - Number(existing.systemQty)) * 1000) / 1000;
                    await tx.stockTakeLine.update({
                        where: { id: existing.id },
                        data: { countedQty: counted, varianceQty: variance, notes: item.notes ?? existing.notes },
                    });
                }
            }
        });
        const refreshed = await prisma_1.prisma.stockTake.findFirst({
            where: { id, tenantId },
            include: { warehouse: true, lines: { include: { product: { select: { id: true, name: true, sku: true } } } } },
        });
        return res.json(refreshed);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save stock counts" });
    }
});
// POST /api/stock-takes/:id/submit-review - Transition Counting -> In Review
exports.stockTakesRouter.post("/:id/submit-review", (0, auth_1.requirePermission)("inventory.stock_takes.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const updated = await prisma_1.prisma.stockTake.updateMany({
            where: { id, tenantId, status: "counting" },
            data: { status: "in_review" },
        });
        if (updated.count === 0)
            return res.status(400).json({ error: "Only stock takes in 'counting' status can be submitted for review." });
        return res.json({ success: true, status: "in_review" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit for review" });
    }
});
// POST /api/stock-takes/:id/post - Approve & post variances cleanly as StockAdjustment + StockMovements
exports.stockTakesRouter.post("/:id/post", (0, auth_1.requirePermission)("inventory.stock_takes.approve"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const actorId = req.user?.userId || req.user?.id;
        const st = await prisma_1.prisma.stockTake.findFirst({
            where: { id, tenantId },
            include: { lines: true },
        });
        if (!st)
            return res.status(404).json({ error: "Stock take not found" });
        if (st.status === "posted")
            return res.status(409).json({ error: "Stock take is already posted." });
        if (st.status === "cancelled")
            return res.status(400).json({ error: "Cannot post a cancelled stock take." });
        const varianceLines = (st.lines || []).filter((l) => Number(l.varianceQty) !== 0);
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            let createdAdjustmentId = null;
            if (varianceLines.length > 0) {
                const netSum = varianceLines.reduce((acc, l) => acc + Number(l.varianceQty), 0);
                const adj = await tx.stockAdjustment.create({
                    data: {
                        tenantId,
                        warehouseId: st.warehouseId,
                        type: netSum >= 0 ? "addition" : "subtraction",
                        reason: `Stock Reconciliation ${st.referenceNo}`,
                        date: new Date(),
                        details: {
                            create: varianceLines.map((l) => ({
                                productId: l.productId,
                                quantity: Math.abs(Number(l.varianceQty)),
                            })),
                        },
                    },
                });
                createdAdjustmentId = adj.id;
                for (const l of varianceLines) {
                    const v = Number(l.varianceQty);
                    if (v > 0) {
                        await inventory_movement_service_1.InventoryMovementService.increaseStock({
                            tenantId,
                            productId: l.productId,
                            warehouseId: st.warehouseId,
                            quantity: v,
                            movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.ADJUSTMENT_IN,
                            referenceType: "STOCK_TAKE",
                            referenceId: st.id,
                            createdById: actorId,
                            notes: `Stock take surplus (${st.referenceNo})`,
                            tx,
                        });
                    }
                    else if (v < 0) {
                        await inventory_movement_service_1.InventoryMovementService.decreaseStock({
                            tenantId,
                            productId: l.productId,
                            warehouseId: st.warehouseId,
                            quantity: Math.abs(v),
                            movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.ADJUSTMENT_OUT,
                            referenceType: "STOCK_TAKE",
                            referenceId: st.id,
                            createdById: actorId,
                            notes: `Stock take shrinkage (${st.referenceNo})`,
                            tx,
                        });
                    }
                }
            }
            const posted = await tx.stockTake.update({
                where: { id: st.id },
                data: {
                    status: "posted",
                    postedById: actorId || null,
                    postedAt: new Date(),
                    adjustmentId: createdAdjustmentId,
                },
            });
            return { posted, adjustmentId: createdAdjustmentId, varianceCount: varianceLines.length };
        });
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to post stock take" });
    }
});
