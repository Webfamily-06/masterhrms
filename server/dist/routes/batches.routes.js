"use strict";
/**
 * Product Batches, Expiry Triage & FEFO Stock Engine (`/api/batches`)
 *
 * Enforces RBAC (`inventory.batches.*`), Store/Warehouse scoping, and redacts
 * `purchaseCost` automatically when the caller lacks `inventory.costs.view` (e.g. Cashier).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.batchesRouter = void 0;
exports.deductFromFefoBatches = deductFromFefoBatches;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const store_scope_middleware_1 = require("../middleware/store-scope.middleware");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const settings_service_1 = require("../services/settings/settings.service");
const pagination_1 = require("../lib/pagination");
exports.batchesRouter = (0, express_1.Router)();
exports.batchesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
/**
 * FEFO (First-Expired, First-Out) batch deduction helper invoked during POS sale checkout
 * whenever a product has active `ProductBatch` rows in the target warehouse.
 */
async function deductFromFefoBatches(params) {
    const { tx, tenantId, productId, warehouseId } = params;
    let remaining = Number(params.quantity || 0);
    if (remaining <= 0)
        return [];
    const batches = await (0, retail_schema_guard_1.safeRetailQuery)(() => 
    // @bounded-exception: internal-service-helper — Internal FN deductFromFefoBatches (productBatch) requires complete scoped set for transactional/business integrity
    tx.productBatch.findMany({
        where: {
            tenantId,
            productId,
            warehouseId,
            status: "live",
            quantity: { gt: 0 },
        },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
    }), []);
    const allocations = [];
    for (const batch of batches) {
        if (remaining <= 0)
            break;
        const avail = Number(batch.quantity);
        if (avail <= 0)
            continue;
        const take = Math.min(avail, remaining);
        // CHK-06.04: Atomic conditional decrement prevents negative FEFO batch quantities under concurrency
        const updated = await tx.productBatch.updateMany({
            where: {
                id: batch.id,
                tenantId,
                status: "live",
                quantity: { gte: take },
            },
            data: {
                quantity: { decrement: take },
            },
        });
        if (updated.count === 0) {
            continue;
        }
        allocations.push({ batchId: batch.id, batchNumber: batch.batchNumber, deducted: take });
        remaining = Math.round((remaining - take) * 1000) / 1000;
    }
    return allocations;
}
async function getExpiringSoonDays(tenantId) {
    try {
        const grp = await settings_service_1.SettingsService.getGroup("TENANT", tenantId, "inventory_rules");
        const num = Number(grp?.["inventory_rules.expiring_soon_window_days"]);
        return Number.isFinite(num) && num > 0 ? num : 30;
    }
    catch {
        return 30;
    }
}
function classifyBatchStatus(batch, now, soonCutoff) {
    if (batch.status === "archived")
        return "archived";
    if (!batch.expiresAt)
        return "no_expiry";
    const exp = new Date(batch.expiresAt);
    if (exp < now)
        return "expired";
    if (exp <= soonCutoff)
        return "expiring_soon";
    return "live";
}
// GET /api/batches/counts - Summary KPIs for Batches & Expiry tab
exports.batchesRouter.get("/counts", (0, auth_1.requirePermission)("inventory.batches.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const where = { tenantId };
        const scopeCheck = (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(where, req, req.query.warehouseId ? String(req.query.warehouseId) : null);
        if (scopeCheck.forbidden)
            return res.status(403).json({ error: "Forbidden warehouse scope" });
        const [batches, soonDays] = await Promise.all([
            (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.productBatch.findMany({ where, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }), []),
            getExpiringSoonDays(tenantId),
        ]);
        const now = new Date();
        const soonCutoff = new Date(now.getTime() + soonDays * 86400000);
        const counts = {
            total: batches.length,
            live: 0,
            expiringSoon: 0,
            expired: 0,
            expiredUnits: 0,
            expiringSoonUnits: 0,
            noExpiry: 0,
            archived: 0,
            expiringSoonWindowDays: soonDays,
        };
        for (const b of batches) {
            const state = classifyBatchStatus(b, now, soonCutoff);
            const qty = Number(b.quantity || 0);
            if (state === "live")
                counts.live++;
            else if (state === "expiring_soon") {
                counts.expiringSoon++;
                counts.expiringSoonUnits += qty;
            }
            else if (state === "expired") {
                counts.expired++;
                counts.expiredUnits += qty;
            }
            else if (state === "no_expiry")
                counts.noExpiry++;
            else if (state === "archived")
                counts.archived++;
        }
        return res.json(counts);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load batch counts" });
    }
});
// GET /api/batches - List product batches with expiry filtering & Cashier cost redaction
exports.batchesRouter.get("/", (0, auth_1.requirePermission)("inventory.batches.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { status, productId, warehouseId, search } = req.query;
        const where = { tenantId };
        if (productId && productId !== "all")
            where.productId = String(productId);
        const scopeCheck = (0, store_scope_middleware_1.applyWarehouseScopeToWhere)(where, req, warehouseId ? String(warehouseId) : null);
        if (scopeCheck.forbidden)
            return res.status(403).json({ error: "Forbidden warehouse scope" });
        const [rows, soonDays] = await Promise.all([
            (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.productBatch.findMany({
                where,
                include: {
                    product: { select: { id: true, name: true, sku: true, salePrice: true } },
                    warehouse: { select: { id: true, name: true, city: true } },
                    store: { select: { id: true, name: true, code: true } },
                },
                orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }), []),
            getExpiringSoonDays(tenantId),
        ]);
        const now = new Date();
        const soonCutoff = new Date(now.getTime() + soonDays * 86400000);
        const canSeeCosts = (0, retail_schema_guard_1.canViewInventoryCosts)(req);
        const q = search ? String(search).toLowerCase().trim() : "";
        const formatted = rows
            .map((b) => {
            const computedStatus = classifyBatchStatus(b, now, soonCutoff);
            const dto = {
                id: b.id,
                productId: b.productId,
                productName: b.product?.name || "Product",
                sku: b.product?.sku || "",
                warehouseId: b.warehouseId,
                warehouseName: b.warehouse?.name || "Main Warehouse",
                storeId: b.storeId,
                storeName: b.store?.name || b.warehouse?.name || "Default Store",
                batchNumber: b.batchNumber,
                manufacturedAt: b.manufacturedAt ? new Date(b.manufacturedAt).toISOString() : null,
                expiresAt: b.expiresAt ? new Date(b.expiresAt).toISOString() : null,
                quantity: Number(b.quantity || 0),
                purchaseCost: Number(b.purchaseCost || 0),
                sellingPrice: Number(b.sellingPrice || b.product?.salePrice || 0),
                mrp: b.mrp !== null && b.mrp !== undefined ? Number(b.mrp) : null,
                status: b.status,
                computedStatus,
                createdAt: b.createdAt,
            };
            return (0, retail_schema_guard_1.redactBatchCostFields)(dto, canSeeCosts);
        })
            .filter((b) => {
            if (status && status !== "all" && b.computedStatus !== String(status))
                return false;
            if (q) {
                return (b.productName.toLowerCase().includes(q) ||
                    b.sku.toLowerCase().includes(q) ||
                    b.batchNumber.toLowerCase().includes(q));
            }
            return true;
        });
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch batches" });
    }
});
// POST /api/batches - Create a product batch
exports.batchesRouter.post("/", (0, auth_1.requirePermission)("inventory.batches.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { productId, warehouseId, storeId, batchNumber, manufacturedAt, expiresAt, quantity, purchaseCost, sellingPrice, mrp } = req.body;
        if (!productId || !batchNumber) {
            return res.status(400).json({ error: "productId and batchNumber are required" });
        }
        let resolvedWarehouseId = warehouseId || req.storeScope?.activeWarehouseId;
        if (!resolvedWarehouseId) {
            const def = await prisma_1.prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
            resolvedWarehouseId = def?.id || (await prisma_1.prisma.warehouse.findFirst({ where: { tenantId } }))?.id;
        }
        if (!resolvedWarehouseId) {
            return res.status(400).json({ error: "Warehouse is required" });
        }
        const batch = await prisma_1.prisma.productBatch.create({
            data: {
                tenantId,
                productId,
                warehouseId: resolvedWarehouseId,
                storeId: storeId || req.storeScope?.activeStoreId || null,
                batchNumber: String(batchNumber).trim(),
                manufacturedAt: manufacturedAt ? new Date(manufacturedAt) : null,
                expiresAt: expiresAt ? new Date(expiresAt) : null,
                quantity: Number(quantity || 0),
                purchaseCost: Number(purchaseCost || 0),
                sellingPrice: Number(sellingPrice || 0),
                mrp: mrp !== undefined && mrp !== null && mrp !== "" ? Number(mrp) : null,
                status: "live",
            },
            include: { product: true, warehouse: true },
        });
        return res.status(201).json(batch);
    }
    catch (err) {
        if (err.code === "P2002") {
            return res.status(409).json({ error: "This batch number already exists for the product in this warehouse." });
        }
        return res.status(500).json({ error: err.message || "Failed to create batch" });
    }
});
// PUT /api/batches/:id - Edit batch dates, prices, qty or archive status
exports.batchesRouter.put("/:id", (0, auth_1.requirePermission)("inventory.batches.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const { batchNumber, manufacturedAt, expiresAt, quantity, purchaseCost, sellingPrice, mrp, status } = req.body;
        const updated = await prisma_1.prisma.productBatch.updateMany({
            where: { id, tenantId },
            data: {
                ...(batchNumber !== undefined ? { batchNumber: String(batchNumber).trim() } : {}),
                ...(manufacturedAt !== undefined ? { manufacturedAt: manufacturedAt ? new Date(manufacturedAt) : null } : {}),
                ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
                ...(quantity !== undefined ? { quantity: Number(quantity) } : {}),
                ...(purchaseCost !== undefined ? { purchaseCost: Number(purchaseCost) } : {}),
                ...(sellingPrice !== undefined ? { sellingPrice: Number(sellingPrice) } : {}),
                ...(mrp !== undefined ? { mrp: mrp === null || mrp === "" ? null : Number(mrp) } : {}),
                ...(status !== undefined ? { status: String(status) } : {}),
            },
        });
        if (updated.count === 0)
            return res.status(404).json({ error: "Batch not found" });
        const fresh = await prisma_1.prisma.productBatch.findFirst({ where: { id, tenantId } });
        return res.json(fresh);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update batch" });
    }
});
// DELETE /api/batches/:id - Delete batch
exports.batchesRouter.delete("/:id", (0, auth_1.requirePermission)("inventory.batches.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const deleted = await prisma_1.prisma.productBatch.deleteMany({ where: { id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Batch not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete batch" });
    }
});
