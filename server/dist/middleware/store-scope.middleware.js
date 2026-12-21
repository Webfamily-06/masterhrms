"use strict";
/**
 * Multi-Store Access & Scoping Middleware (`UserStoreAccess` / `X-Store-Id`)
 *
 * Enforces store-level data isolation across POS, Sales, Inventory, Transfers,
 * Purchases, Promotions, and Retail Reports:
 *   - Workspace Admin / Super Admin Impersonation: unrestricted (`allowedStoreIds = null`),
 *     may optionally filter to a specific store via `X-Store-Id` or `?storeId=`.
 *   - Store Manager / Cashier with `UserStoreAccess` rows: restricted strictly to assigned
 *     `storeIds` and their linked `warehouseIds`. Attempting to request an unassigned store
 *     returns HTTP 403 (`STORE_ACCESS_DENIED`).
 *   - Tenants without any `Store` rows configured yet fall back gracefully to tenant-wide
 *     warehouse access so existing deployments are never broken.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStoreScope = resolveStoreScope;
exports.applyWarehouseScopeToWhere = applyWarehouseScopeToWhere;
const prisma_1 = require("../prisma");
const retail_schema_guard_1 = require("../lib/retail-schema-guard");
const db = prisma_1.rawPrisma || prisma_1.prisma;
async function resolveStoreScope(req, res, next) {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId || req.user?.id;
        if (!tenantId || !userId) {
            return next();
        }
        const requestedStoreIdRaw = req.headers["x-store-id"] ||
            (typeof req.query.storeId === "string" ? req.query.storeId : undefined) ||
            (req.body && typeof req.body.storeId === "string" ? req.body.storeId : undefined);
        const requestedStoreId = requestedStoreIdRaw && requestedStoreIdRaw !== "all" && requestedStoreIdRaw.trim() !== ""
            ? requestedStoreIdRaw.trim()
            : null;
        const admin = (0, retail_schema_guard_1.isAdminRequest)(req);
        // Load tenant stores safely (returns [] if migration not yet deployed)
        const allStores = await (0, retail_schema_guard_1.safeRetailQuery)(() => db.store.findMany({
            where: { tenantId, isActive: true },
            select: { id: true, warehouseId: true, isDefault: true },
        }), []);
        if (allStores.length === 0) {
            req.storeScope = {
                allowedStoreIds: null,
                allowedWarehouseIds: null,
                activeStoreId: null,
                activeWarehouseId: null,
                isGlobalStoreAccess: true,
            };
            return next();
        }
        const storeById = new Map(allStores.map((s) => [s.id, s]));
        if (admin) {
            if (requestedStoreId && !storeById.has(requestedStoreId)) {
                return res.status(404).json({ error: "Selected store not found in this workspace", code: "STORE_NOT_FOUND" });
            }
            const activeStore = requestedStoreId ? storeById.get(requestedStoreId) || null : null;
            req.storeScope = {
                allowedStoreIds: null,
                allowedWarehouseIds: null,
                activeStoreId: activeStore?.id || null,
                activeWarehouseId: activeStore?.warehouseId || null,
                isGlobalStoreAccess: true,
            };
            return next();
        }
        // Non-admin user: check UserStoreAccess assignments
        const assignments = await (0, retail_schema_guard_1.safeRetailQuery)(() => db.userStoreAccess.findMany({
            where: { tenantId, userId },
            select: { storeId: true, isDefault: true },
        }), []);
        // If user has explicit assignments, enforce strict store scoping
        if (assignments.length > 0) {
            const allowedIds = assignments
                .map((a) => a.storeId)
                .filter((id) => storeById.has(id));
            const allowedWhIds = Array.from(new Set(allowedIds
                .map((id) => storeById.get(id)?.warehouseId)
                .filter((wid) => Boolean(wid))));
            if (requestedStoreId && !allowedIds.includes(requestedStoreId)) {
                return res.status(403).json({
                    error: "Forbidden: You do not have access to the requested retail store.",
                    code: "STORE_ACCESS_DENIED",
                });
            }
            const defaultAssignment = assignments.find((a) => a.isDefault && storeById.has(a.storeId));
            const activeId = requestedStoreId ||
                (allowedIds.length === 1 ? allowedIds[0] : defaultAssignment?.storeId || null);
            const activeWh = activeId ? storeById.get(activeId)?.warehouseId || null : null;
            req.storeScope = {
                allowedStoreIds: allowedIds,
                allowedWarehouseIds: allowedWhIds,
                activeStoreId: activeId,
                activeWarehouseId: activeWh,
                isGlobalStoreAccess: false,
            };
            return next();
        }
        // Fallback when stores exist but this legacy user has not yet been assigned store rows:
        // Allow access to default/active store if requested validly so existing tenants keep functioning.
        const activeStore = requestedStoreId ? storeById.get(requestedStoreId) || null : null;
        req.storeScope = {
            allowedStoreIds: null,
            allowedWarehouseIds: null,
            activeStoreId: activeStore?.id || null,
            activeWarehouseId: activeStore?.warehouseId || null,
            isGlobalStoreAccess: true,
        };
        return next();
    }
    catch (err) {
        console.error("[resolveStoreScope] Error:", err);
        return next();
    }
}
/**
 * Helper for route handlers to merge store/warehouse scoping cleanly into a Prisma `where` clause.
 */
function applyWarehouseScopeToWhere(where, req, explicitWarehouseId) {
    const scope = req.storeScope;
    if (!scope) {
        if (explicitWarehouseId && explicitWarehouseId !== "all") {
            where.warehouseId = explicitWarehouseId;
        }
        return {};
    }
    if (explicitWarehouseId && explicitWarehouseId !== "all") {
        if (scope.allowedWarehouseIds && !scope.allowedWarehouseIds.includes(explicitWarehouseId)) {
            return { forbidden: true };
        }
        where.warehouseId = explicitWarehouseId;
        return {};
    }
    if (scope.activeWarehouseId) {
        where.warehouseId = scope.activeWarehouseId;
    }
    else if (scope.allowedWarehouseIds && scope.allowedWarehouseIds.length > 0) {
        where.warehouseId = { in: scope.allowedWarehouseIds };
    }
    return {};
}
