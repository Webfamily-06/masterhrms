"use strict";
/**
 * Retail Stores & User Store Access Routes (`/api/stores`)
 *
 * Bridges Retail Locations (`Store`) <-> Inventory `Warehouse` <-> HR `Branch` <-> `CashRegister` terminals.
 * Admin holds full CRUD + Global Store Setup (`single` vs `multiple` store mode & default store).
 * Store Managers can view/add/edit assigned stores (cannot save global setup).
 * Cashiers have strictly read-only lookup of their assigned store(s).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.storesRouter = void 0;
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
exports.storesRouter = (0, express_1.Router)();
exports.storesRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("commerce"), store_scope_middleware_1.resolveStoreScope);
// GET /api/stores/mine - Returns the stores the authenticated user is allowed to switch between (Header Store Switcher)
exports.storesRouter.get("/mine", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const scope = req.storeScope;
        const where = { tenantId, isActive: true };
        if (scope && !scope.isGlobalStoreAccess && scope.allowedStoreIds) {
            where.id = { in: scope.allowedStoreIds };
        }
        const stores = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.store.findMany({
            where,
            include: {
                warehouse: { select: { id: true, name: true, city: true, location: true } },
                branch: { select: { id: true, name: true, code: true } },
                registerLinks: {
                    where: { isActive: true },
                    include: { register: { select: { id: true, name: true, status: true } } },
                },
            },
            orderBy: [{ isDefault: "desc" }, { name: "asc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        return res.json({
            isGlobalStoreAccess: scope?.isGlobalStoreAccess ?? (0, retail_schema_guard_1.isAdminRequest)(req),
            activeStoreId: scope?.activeStoreId || null,
            stores,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch assigned stores" });
    }
});
// GET /api/stores - List retail stores + global store mode config
exports.storesRouter.get("/", (0, auth_1.requirePermission)("inventory.warehouses.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const scope = req.storeScope;
        const where = { tenantId };
        if (scope && !scope.isGlobalStoreAccess && scope.allowedStoreIds) {
            where.id = { in: scope.allowedStoreIds };
        }
        const [stores, setup] = await Promise.all([
            (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.store.findMany({
                where,
                include: {
                    warehouse: { select: { id: true, name: true, city: true, location: true } },
                    branch: { select: { id: true, name: true, code: true } },
                    _count: { select: { userAccesses: true, registerLinks: true } },
                },
                orderBy: [{ isDefault: "desc" }, { name: "asc" }],
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }), []),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "retail_modules")
                .then((g) => g?.["retail_modules.store_mode"] || "multi")
                .catch(() => "multi"),
        ]);
        return res.json({
            stores,
            storeMode: setup || "multi",
            defaultStoreId: stores.find((s) => s.isDefault)?.id || stores[0]?.id || null,
            canSaveGlobalSetup: (0, retail_schema_guard_1.isAdminRequest)(req),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch stores" });
    }
});
// POST /api/stores - Create a retail store (auto-creates warehouse if omitted)
exports.storesRouter.post("/", (0, auth_1.requirePermission)("inventory.warehouses.create"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, code, warehouseId, branchId, email, phone, address, city, isDefault, isActive } = req.body;
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: "Store name is required" });
        }
        const cleanCode = String(code || name)
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, "-")
            .slice(0, 24);
        let resolvedWarehouseId = warehouseId || null;
        if (!resolvedWarehouseId) {
            const wh = await prisma_1.prisma.warehouse.create({
                data: {
                    tenantId,
                    name: `${String(name).trim()} Warehouse`,
                    location: address || null,
                    city: city || null,
                    phone: phone || null,
                    email: email || null,
                },
            });
            resolvedWarehouseId = wh.id;
        }
        if (isDefault) {
            await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.store.updateMany({ where: { tenantId }, data: { isDefault: false } }), null);
        }
        const store = await prisma_1.prisma.store.create({
            data: {
                tenantId,
                name: String(name).trim(),
                code: cleanCode || `ST-${Date.now().toString().slice(-4)}`,
                warehouseId: resolvedWarehouseId,
                branchId: branchId || null,
                email: email || null,
                phone: phone || null,
                address: address || null,
                city: city || null,
                isDefault: Boolean(isDefault),
                isActive: isActive !== false,
            },
            include: { warehouse: true, branch: true },
        });
        return res.status(201).json(store);
    }
    catch (err) {
        if (err.code === "P2002") {
            return res.status(409).json({ error: "A store with this code already exists." });
        }
        return res.status(500).json({ error: err.message || "Failed to create store" });
    }
});
// PUT /api/stores/setup - Admin-only global Store Mode (Single vs Multi-store) & Default Store
exports.storesRouter.put("/setup", (0, auth_1.requirePermission)("inventory.warehouses.manage"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        if (!(0, retail_schema_guard_1.isAdminRequest)(req)) {
            return res.status(403).json({ error: "Only Workspace Administrators can update global store setup." });
        }
        const { storeMode, defaultStoreId } = req.body;
        const normalizedMode = storeMode === "single" ? "single" : "multi";
        const actorId = req.user?.userId || "system";
        await settings_service_1.SettingsService.set("retail_modules.store_mode", normalizedMode, "TENANT", tenantId, actorId).catch(() => { });
        if (defaultStoreId) {
            await (0, retail_schema_guard_1.safeRetailQuery)(async () => {
                await prisma_1.prisma.store.updateMany({ where: { tenantId }, data: { isDefault: false } });
                await prisma_1.prisma.store.updateMany({ where: { tenantId, id: defaultStoreId }, data: { isDefault: true } });
            }, null);
        }
        return res.json({ success: true, storeMode: normalizedMode, defaultStoreId: defaultStoreId || null });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save store setup" });
    }
});
// PUT /api/stores/:id - Update store details
exports.storesRouter.put("/:id", (0, auth_1.requirePermission)("inventory.warehouses.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        if (req.storeScope && !req.storeScope.isGlobalStoreAccess && req.storeScope.allowedStoreIds && !req.storeScope.allowedStoreIds.includes(id)) {
            return res.status(403).json({ error: "Forbidden: Store outside your assigned access." });
        }
        const { name, code, warehouseId, branchId, email, phone, address, city, isDefault, isActive } = req.body;
        if (isDefault) {
            await prisma_1.prisma.store.updateMany({ where: { tenantId }, data: { isDefault: false } });
        }
        const updated = await prisma_1.prisma.store.updateMany({
            where: { id, tenantId },
            data: {
                ...(name !== undefined ? { name: String(name).trim() } : {}),
                ...(code !== undefined ? { code: String(code).trim().toUpperCase() } : {}),
                ...(warehouseId !== undefined ? { warehouseId: warehouseId || null } : {}),
                ...(branchId !== undefined ? { branchId: branchId || null } : {}),
                ...(email !== undefined ? { email: email || null } : {}),
                ...(phone !== undefined ? { phone: phone || null } : {}),
                ...(address !== undefined ? { address: address || null } : {}),
                ...(city !== undefined ? { city: city || null } : {}),
                ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
                ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
            },
        });
        if (updated.count === 0)
            return res.status(404).json({ error: "Store not found" });
        const store = await prisma_1.prisma.store.findFirst({ where: { id, tenantId }, include: { warehouse: true, branch: true } });
        return res.json(store);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update store" });
    }
});
// DELETE /api/stores/:id - Delete or deactivate store
exports.storesRouter.delete("/:id", (0, auth_1.requirePermission)("inventory.warehouses.delete"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const deleted = await prisma_1.prisma.store.deleteMany({ where: { id, tenantId } });
        if (deleted.count === 0)
            return res.status(404).json({ error: "Store not found" });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete store" });
    }
});
// GET /api/stores/users/:userId/access - List stores assigned to a user (Admin-only)
exports.storesRouter.get("/users/:userId/access", (0, auth_1.requirePermission)("tenant.users.view"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { userId } = req.params;
        const rows = await (0, retail_schema_guard_1.safeRetailQuery)(() => prisma_1.prisma.userStoreAccess.findMany({
            where: { tenantId, userId },
            include: { store: { select: { id: true, name: true, code: true, warehouseId: true } } },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        }), []);
        return res.json({ userId, storeIds: rows.map((r) => r.storeId), assignments: rows });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch user store access" });
    }
});
// PUT /api/stores/users/:userId/access - Assign storeIds to a Store Manager or Cashier (Admin-only)
exports.storesRouter.put("/users/:userId/access", (0, auth_1.requirePermission)("tenant.users.edit"), async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        if (!(0, retail_schema_guard_1.isAdminRequest)(req)) {
            return res.status(403).json({ error: "Only Workspace Administrators can manage user store assignments." });
        }
        const { userId } = req.params;
        const storeIds = Array.isArray(req.body.storeIds) ? req.body.storeIds.map(String).filter(Boolean) : [];
        const defaultStoreId = req.body.defaultStoreId ? String(req.body.defaultStoreId) : storeIds[0] || null;
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.userStoreAccess.deleteMany({ where: { tenantId, userId } });
            if (storeIds.length > 0) {
                // @bounded-exception: mutation-batch-or-cascade — Internal PUT /users/:userId/access (store) requires complete scoped set for transactional/business integrity
                const validStores = await tx.store.findMany({
                    where: { tenantId, id: { in: storeIds } },
                    select: { id: true },
                });
                const validIds = validStores.map((s) => s.id);
                if (validIds.length > 0) {
                    await tx.userStoreAccess.createMany({
                        data: validIds.map((sid) => ({
                            tenantId,
                            userId,
                            storeId: sid,
                            isDefault: sid === defaultStoreId,
                        })),
                    });
                }
            }
        });
        return res.json({ success: true, userId, storeIds, defaultStoreId });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update user store access" });
    }
});
