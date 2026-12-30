"use strict";
/**
 * Idempotent Tenant Retail Role Provisioning & Synchronization
 *
 * Ensures every tenant workspace has the 3 canonical retail/workspace roles:
 *   1. Workspace Admin (full ERP + retail permissions)
 *   2. Store Manager (full store ops CRUD, read-only HRM, finance without delete/CoA create)
 *   3. Cashier (POS & Sales create/edit without delete/cancel, read-only inventory without costs, masked gift cards)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CASHIER_DEFAULT_PERMISSION_CODES = void 0;
exports.getStoreManagerPermissionCodes = getStoreManagerPermissionCodes;
exports.ensureTenantRetailRoles = ensureTenantRetailRoles;
const prisma_1 = require("../prisma");
const hrm_permissions_catalog_1 = require("./hrm-permissions-catalog");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
function getStoreManagerPermissionCodes(allDbPerms) {
    return Array.from(new Set([
        ...allDbPerms.filter((p) => p.module === "pos").map((p) => p.code),
        ...allDbPerms
            .filter((p) => p.module === "inventory" && p.code !== "inventory.warehouses.manage")
            .map((p) => p.code),
        ...allDbPerms.filter((p) => p.module === "promotions").map((p) => p.code),
        ...allDbPerms.filter((p) => p.module === "procurement").map((p) => p.code),
        ...allDbPerms.filter((p) => p.module === "crm").map((p) => p.code),
        ...allDbPerms.filter((p) => p.module === "analytics").map((p) => p.code),
        // Finance: view/create/edit/export/approve — NO delete, NO finance.accounts.create/manage
        ...allDbPerms
            .filter((p) => p.module === "finance" &&
            !p.code.endsWith(".delete") &&
            p.code !== "finance.accounts.create" &&
            p.code !== "finance.accounts.manage")
            .map((p) => p.code),
        // HRM: strictly read-only visibility across store staff, attendance, leave, shifts, payroll
        ...allDbPerms
            .filter((p) => p.module.toLowerCase() === "hrm" && p.code.endsWith(".view"))
            .map((p) => p.code),
        "hrm.employees.view",
    ]));
}
exports.CASHIER_DEFAULT_PERMISSION_CODES = [
    "pos.dashboard.view",
    "pos.terminal.view",
    "pos.terminal.create",
    "pos.sales.view",
    "pos.sales.create",
    "pos.sales.edit",
    "pos.receipts.view",
    "pos.receipts.create",
    "pos.shifts.view",
    "pos.shifts.create",
    "pos.terminals.view",
    // Sales docs & customer lookups (no delete)
    "crm.customers.view",
    "crm.quotations.view",
    "crm.quotations.create",
    "crm.quotations.edit",
    "finance.invoices.view",
    // Promotions (create/edit only, no delete, no gift_cards.create or reveal_code)
    "promotions.plans.view",
    "promotions.plans.create",
    "promotions.plans.edit",
    "promotions.discounts.view",
    "promotions.discounts.create",
    "promotions.discounts.edit",
    "promotions.coupons.view",
    "promotions.coupons.create",
    "promotions.coupons.edit",
    "promotions.gift_cards.view",
    "promotions.gift_cards.edit",
    // Inventory strictly read-only (NO inventory.costs.view!)
    "inventory.dashboard.view",
    "inventory.products.view",
    "inventory.stock.view",
    "inventory.batches.view",
    "inventory.stock_takes.view",
    "inventory.categories.view",
    "inventory.warehouses.view",
    // Supplier directory lookup only (no purchases CRUD)
    "procurement.vendors.view",
    // Allowed retail report access (server restricts to sales-returns & receivables-aging)
    "analytics.reports.view",
];
const ensuredRetailTenants = new Set();
async function ensureTenantRetailRoles(tenantId, options) {
    if (!tenantId)
        return { createdRoles: [], syncedRoles: [] };
    const forceSync = Boolean(options?.forceSync);
    if (!forceSync && ensuredRetailTenants.has(tenantId)) {
        return { createdRoles: [], syncedRoles: [] };
    }
    await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
    const allDbPerms = await prisma.permission.findMany({
        select: { id: true, code: true, module: true },
    });
    const permIdByCode = new Map();
    for (const p of allDbPerms) {
        permIdByCode.set(p.code, p.id);
    }
    const createdRoles = [];
    const syncedRoles = [];
    async function ensureRole(name, description, permCodes, opts = {}) {
        let role = await prisma.workspaceRole.findUnique({
            where: { tenantId_name: { tenantId, name } },
        });
        let isNew = false;
        if (!role) {
            role = await prisma.workspaceRole.create({
                data: {
                    tenantId,
                    name,
                    description,
                    isActive: true,
                    isSystem: Boolean(opts.isSystem),
                },
            });
            isNew = true;
            createdRoles.push(name);
        }
        const validPermIds = permCodes
            .map((code) => permIdByCode.get(code))
            .filter((id) => Boolean(id));
        if (validPermIds.length === 0)
            return;
        if (isNew || forceSync) {
            if (!isNew && opts.replacePermissionsOnForce && !opts.additiveOnly) {
                await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
            }
            await prisma.rolePermission.createMany({
                data: validPermIds.map((permissionId) => ({
                    roleId: role.id,
                    permissionId,
                })),
                skipDuplicates: true,
            });
            syncedRoles.push(name);
        }
        else if (opts.additiveOnly) {
            await prisma.rolePermission.createMany({
                data: validPermIds.map((permissionId) => ({
                    roleId: role.id,
                    permissionId,
                })),
                skipDuplicates: true,
            });
        }
    }
    // 1. Ensure Workspace Admin carries all newly introduced retail/ERP permissions additively
    await ensureRole("Workspace Admin", "Full administrative access to all workspace ERP modules, settings, users, and roles", allDbPerms.map((p) => p.code), { isSystem: true, additiveOnly: true });
    // 2. Ensure Store Manager exists with DreamsPOS retail store manager matrix
    await ensureRole("Store Manager", "Store-scoped operational commander: full Inventory, POS, Sales, Promotions, Purchases & Reports CRUD; Finance without delete; Read-only HRM; no User/Settings admin", getStoreManagerPermissionCodes(allDbPerms), { isSystem: false, replacePermissionsOnForce: true });
    // 3. Ensure Cashier exists with DreamsPOS front-counter till matrix (no delete/cancel, no costs, masked gift cards)
    await ensureRole("Cashier", "Single-store front-counter POS Cashier: till checkout, shifts, returns, quotations & customer payments (no delete/cancel); read-only inventory without cost visibility", exports.CASHIER_DEFAULT_PERMISSION_CODES, { isSystem: false, replacePermissionsOnForce: true });
    ensuredRetailTenants.add(tenantId);
    return { createdRoles, syncedRoles };
}
