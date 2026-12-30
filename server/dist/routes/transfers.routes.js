"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transfersRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const inventory_movement_service_1 = require("../services/inventory-movement.service");
const inventory_movement_types_1 = require("../services/inventory-movement.types");
const inventory_movement_errors_1 = require("../services/inventory-movement.errors");
const tenant_1 = require("../lib/tenant");
const pagination_1 = require("../lib/pagination");
const entitlements_1 = require("../middleware/entitlements");
const store_scope_middleware_1 = require("../middleware/store-scope.middleware");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
exports.transfersRouter = (0, express_1.Router)();
// Enforce Request-Scoped Tenant Context, Store Scoping and Product POS Entitlement on all stock transfer endpoints
exports.transfersRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
/**
 * GET /api/transfers/in-transit
 * Active dispatched transfer lines with live In-Transit math (`inTransitQty = dispatchedQty - receivedQty`)
 */
exports.transfersRouter.get("/in-transit", (0, auth_1.requirePermission)("inventory.stock.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for stockTransfer in GET /in-transit is bounded by parent ID set
        const transfers = await prisma_1.prisma.stockTransfer.findMany({
            where: {
                tenantId,
                status: { in: ["in_transit", "dispatched", "partial_received"] },
            },
            include: {
                fromWarehouse: { select: { id: true, name: true } },
                toWarehouse: { select: { id: true, name: true } },
                details: { include: { product: { select: { id: true, name: true, sku: true } } } },
            },
            orderBy: { updatedAt: "desc" },
        });
        const detailIds = transfers.flatMap((t) => t.details.map((d) => d.id));
        const progressRows = detailIds.length
            ? await (0, retail_schema_guard_1.safeRetailQuery)(
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for stockTransferLineProgress in GET /in-transit is bounded by parent ID set
            () => prisma_1.prisma.stockTransferLineProgress.findMany({ where: { tenantId, transferDetailId: { in: detailIds } } }), [])
            : [];
        const progMap = new Map(progressRows.map((p) => [p.transferDetailId, p]));
        const lines = [];
        for (const t of transfers) {
            for (const d of t.details) {
                const prog = progMap.get(d.id);
                const requestedQty = Number(d.quantity || 0);
                const dispatchedQty = prog ? Number(prog.dispatchedQty) : requestedQty;
                const receivedQty = prog ? Number(prog.receivedQty) : 0;
                const inTransitQty = Math.max(0, Math.round((dispatchedQty - receivedQty) * 1000) / 1000);
                if (inTransitQty <= 0)
                    continue;
                lines.push({
                    transferId: t.id,
                    transferNo: t.transferNo,
                    transferDetailId: d.id,
                    productId: d.productId,
                    productName: d.product?.name || "Product",
                    sku: d.product?.sku || "",
                    fromWarehouseId: t.fromWarehouseId,
                    fromWarehouseName: t.fromWarehouse?.name || "Source",
                    toWarehouseId: t.toWarehouseId,
                    toWarehouseName: t.toWarehouse?.name || "Destination",
                    requestedQty,
                    dispatchedQty,
                    receivedQty,
                    inTransitQty,
                    status: t.status,
                    dispatchedAt: prog?.dispatchedAt || t.updatedAt,
                });
            }
        }
        return res.json({ count: lines.length, data: lines });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch in-transit stock" });
    }
});
/**
 * GET /api/transfers
 * List all stock transfers for the tenant (Stocky Rule 0: Universal Query Contract)
 */
exports.transfersRouter.get("/", (0, auth_1.requirePermission)("inventory.stock.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 25);
        const status = req.query.status;
        const where = { tenantId };
        if (status && status !== "all") {
            where.status = status;
        }
        if (pagination.search) {
            where.OR = [
                { transferNo: { contains: pagination.search } },
                { notes: { contains: pagination.search } },
                { fromWarehouse: { name: { contains: pagination.search } } },
                { toWarehouse: { name: { contains: pagination.search } } },
            ];
        }
        const sortField = ["transferNo", "createdAt", "updatedAt", "status"].includes(pagination.sortField)
            ? pagination.sortField
            : "createdAt";
        const [total, transfers] = await Promise.all([
            prisma_1.prisma.stockTransfer.count({ where }),
            prisma_1.prisma.stockTransfer.findMany({
                where,
                include: {
                    fromWarehouse: true,
                    toWarehouse: true,
                    details: {
                        include: {
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                    sku: true,
                                    salePrice: true,
                                    purchasePrice: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { [sortField]: pagination.sortType },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        const detailIds = transfers.flatMap((t) => t.details.map((d) => d.id));
        const progressRows = detailIds.length
            ? await (0, retail_schema_guard_1.safeRetailQuery)(
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for stockTransferLineProgress in GET / is bounded by parent ID set
            () => prisma_1.prisma.stockTransferLineProgress.findMany({ where: { tenantId, transferDetailId: { in: detailIds } } }), [])
            : [];
        const progMap = new Map(progressRows.map((p) => [p.transferDetailId, p]));
        const canSeeCosts = (0, retail_schema_guard_1.canViewInventoryCosts)(req);
        const enriched = transfers.map((t) => {
            let requestedTotal = 0;
            let dispatchedTotal = 0;
            let receivedTotal = 0;
            const details = t.details.map((d) => {
                const prog = progMap.get(d.id);
                const reqQty = Number(d.quantity || 0);
                const dispQty = prog ? Number(prog.dispatchedQty) : ["in_transit", "dispatched", "completed", "received"].includes(t.status) ? reqQty : 0;
                const recvQty = prog ? Number(prog.receivedQty) : ["completed", "received"].includes(t.status) ? dispQty : 0;
                requestedTotal += reqQty;
                dispatchedTotal += dispQty;
                receivedTotal += recvQty;
                return {
                    ...d,
                    requestedQty: reqQty,
                    dispatchedQty: dispQty,
                    receivedQty: recvQty,
                    inTransitQty: Math.max(0, Math.round((dispQty - recvQty) * 1000) / 1000),
                    product: d.product ? (0, retail_schema_guard_1.redactProductCostFields)(d.product, canSeeCosts) : d.product,
                };
            });
            return {
                ...t,
                details,
                requestedTotal,
                dispatchedTotal,
                receivedTotal,
                inTransitTotal: Math.max(0, Math.round((dispatchedTotal - receivedTotal) * 1000) / 1000),
            };
        });
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(enriched, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json({ data: enriched });
    }
    catch (err) {
        console.error("Failed to list transfers:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch transfers" });
    }
});
/**
 * POST /api/transfers
 * Create a new stock transfer request
 */
exports.transfersRouter.post("/", (0, auth_1.requirePermission)("inventory.stock.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { fromWarehouseId, toWarehouseId, notes, items } = req.body;
        if (!fromWarehouseId || !toWarehouseId) {
            return res.status(400).json({ error: "Source and destination warehouses are required" });
        }
        if (fromWarehouseId === toWarehouseId) {
            return res.status(400).json({ error: "Source and destination warehouses cannot be the same" });
        }
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: "At least one product item is required" });
        }
        const transfer = await inventory_movement_service_1.InventoryMovementService.createTransfer({
            tenantId,
            fromWarehouseId,
            toWarehouseId,
            notes,
            items,
        });
        return res.status(201).json({ data: transfer, message: "Transfer request created successfully" });
    }
    catch (err) {
        console.error("Failed to create transfer:", err);
        if (err instanceof inventory_movement_errors_1.InsufficientStockError || err.code === "INSUFFICIENT_STOCK" || err.message?.includes("Insufficient stock")) {
            return res.status(409).json({ error: err.message, code: "INSUFFICIENT_STOCK" });
        }
        return res.status(400).json({ error: err.message || "Transfer creation failed" });
    }
});
/**
 * PATCH /api/transfers/:id/status
 * Multi-Tier approval state transition (pending -> approved -> in_transit -> completed | rejected)
 */
exports.transfersRouter.patch("/:id/status", (0, auth_1.requirePermission)("inventory.stock.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const transferId = req.params.id;
        const { status } = req.body;
        if (!["approved", "in_transit", "completed", "rejected"].includes(status)) {
            return res.status(400).json({
                error: 'Invalid status. Must be one of: "approved", "in_transit", "completed", "rejected"',
            });
        }
        const updated = await inventory_movement_service_1.InventoryMovementService.updateTransferStatus({
            transferId,
            newStatus: status,
            tenantId,
        });
        return res.json({ data: updated, message: `Transfer marked as ${status}` });
    }
    catch (err) {
        console.error("Failed to update transfer status:", err);
        if (err instanceof inventory_movement_errors_1.InsufficientStockError || err.code === "INSUFFICIENT_STOCK" || err.message?.includes("Insufficient stock")) {
            return res.status(409).json({ error: err.message, code: "INSUFFICIENT_STOCK" });
        }
        return res.status(400).json({ error: err.message || "Status transition failed" });
    }
});
/**
 * POST /api/transfers/:id/receive-partial
 * Partial or full receipt of dispatched transfer lines updating StockTransferLineProgress
 */
exports.transfersRouter.post("/:id/receive-partial", (0, auth_1.requirePermission)("inventory.stock.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const transfer = await prisma_1.prisma.stockTransfer.findFirst({
            where: { id: req.params.id, tenantId },
            include: { details: true },
        });
        if (!transfer)
            return res.status(404).json({ error: "Transfer not found" });
        if (!["in_transit", "dispatched", "partial_received"].includes(transfer.status)) {
            return res.status(400).json({ error: `Transfer in '${transfer.status}' state cannot receive partial quantities.` });
        }
        const lines = Array.isArray(req.body.lines) ? req.body.lines : [];
        if (lines.length === 0)
            return res.status(400).json({ error: "lines array is required" });
        const detailMap = new Map(transfer.details.map((d) => [d.id, d]));
        const actorId = req.user?.userId || null;
        await prisma_1.prisma.$transaction(async (tx) => {
            let allFullyReceived = true;
            for (const d of transfer.details) {
                const existingProg = await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.stockTransferLineProgress.findUnique({ where: { transferDetailId: d.id } }), null);
                const dispatched = existingProg ? Number(existingProg.dispatchedQty) : Number(d.quantity);
                const alreadyRecv = existingProg ? Number(existingProg.receivedQty) : 0;
                const reqLine = lines.find((l) => l.transferDetailId === d.id);
                const addQty = reqLine ? Math.max(0, Math.min(dispatched - alreadyRecv, Number(reqLine.receiveQty || 0))) : 0;
                const nextRecv = Math.round((alreadyRecv + addQty) * 1000) / 1000;
                if (addQty > 0) {
                    await inventory_movement_service_1.InventoryMovementService.increaseStock({
                        tenantId,
                        productId: d.productId,
                        warehouseId: transfer.toWarehouseId,
                        quantity: addQty,
                        movementType: inventory_movement_types_1.STOCK_MOVEMENT_TYPES.TRANSFER_IN,
                        referenceType: "TRANSFER_PARTIAL_RECEIVE",
                        referenceId: transfer.id,
                        createdById: actorId || undefined,
                        notes: `Partial receipt for transfer ${transfer.transferNo}`,
                        tx,
                    });
                }
                await (0, retail_schema_guard_1.safeRetailQuery)(() => tx.stockTransferLineProgress.upsert({
                    where: { transferDetailId: d.id },
                    update: { receivedQty: nextRecv, receivedAt: new Date(), receivedById: actorId },
                    create: {
                        tenantId,
                        transferId: transfer.id,
                        transferDetailId: d.id,
                        dispatchedQty: dispatched,
                        receivedQty: nextRecv,
                        receivedAt: new Date(),
                        receivedById: actorId,
                    },
                }), null);
                if (nextRecv < dispatched - 0.0001)
                    allFullyReceived = false;
            }
            await tx.stockTransfer.update({
                where: { id: transfer.id },
                data: { status: allFullyReceived ? "completed" : "partial_received" },
            });
        });
        return res.json({ success: true, message: "Transfer receipt recorded." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to record partial receipt" });
    }
});
/**
 * GET /api/transfers/warehouses/summary
 * Live stock valuations and levels across all warehouses
 */
exports.transfersRouter.get("/warehouses/summary", (0, auth_1.requirePermission)("inventory.stock.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const summary = await inventory_movement_service_1.InventoryMovementService.getWarehouseStockSummary(tenantId);
        return res.json({ data: summary });
    }
    catch (err) {
        console.error("Failed to get warehouse summary:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch summary" });
    }
});
/**
 * GET /api/transfers/adjustments
 * List stock adjustments for the tenant (Stocky Rule 0: Universal Query Contract)
 */
exports.transfersRouter.get("/adjustments", (0, auth_1.requirePermission)("inventory.stock.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 25);
        const warehouseId = req.query.warehouseId;
        const type = req.query.type;
        const where = { tenantId };
        if (warehouseId && warehouseId !== "all")
            where.warehouseId = warehouseId;
        if (type && type !== "all")
            where.type = type;
        if (pagination.search) {
            where.OR = [
                { reason: { contains: pagination.search } },
                { warehouse: { name: { contains: pagination.search } } },
                { details: { some: { product: { name: { contains: pagination.search } } } } },
            ];
        }
        const sortField = ["createdAt", "updatedAt", "type"].includes(pagination.sortField)
            ? pagination.sortField
            : "createdAt";
        const [total, adjustments] = await Promise.all([
            prisma_1.prisma.stockAdjustment.count({ where }),
            prisma_1.prisma.stockAdjustment.findMany({
                where,
                include: {
                    warehouse: true,
                    details: {
                        include: {
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                    sku: true,
                                    purchasePrice: true,
                                    salePrice: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { [sortField]: pagination.sortType },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(adjustments, total, pagination));
        }
        res.setHeader("X-Total-Count", String(total));
        return res.json({ data: adjustments });
    }
    catch (err) {
        console.error("Failed to list adjustments:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch adjustments" });
    }
});
/**
 * POST /api/transfers/adjustments
 * Record stock adjustment (waste, audit correction, damage) or physical stock reconciliation
 */
exports.transfersRouter.post("/adjustments", (0, auth_1.requirePermission)("inventory.stock.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { warehouseId, type, reason, details, counts, mode } = req.body;
        if (!warehouseId) {
            return res.status(400).json({ error: "Warehouse is required" });
        }
        // Physical audit reconciliation mode
        if (mode === "reconcile" || (counts && Array.isArray(counts))) {
            if (!counts || counts.length === 0) {
                return res.status(400).json({ error: "Physical counts list is required for reconciliation" });
            }
            const adjustment = await inventory_movement_service_1.InventoryMovementService.reconcilePhysicalStock({
                tenantId,
                warehouseId,
                reason,
                counts,
            });
            return res.status(200).json({
                data: adjustment,
                message: adjustment
                    ? "Physical stock reconciliation recorded successfully"
                    : "Stock counts already match system records. No adjustments needed.",
            });
        }
        if (!type || !details || details.length === 0) {
            return res.status(400).json({ error: "Adjustment type and details are required" });
        }
        const adjustment = await inventory_movement_service_1.InventoryMovementService.recordAdjustment({
            tenantId,
            warehouseId,
            type,
            reason,
            details,
        });
        return res.status(201).json({ data: adjustment, message: "Adjustment recorded successfully" });
    }
    catch (err) {
        console.error("Failed to record adjustment:", err);
        return res.status(400).json({ error: err.message || "Adjustment failed" });
    }
});
