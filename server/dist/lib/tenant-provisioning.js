"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.provisionTenantWithTrial = provisionTenantWithTrial;
const prisma_1 = require("../prisma");
const crypto_1 = __importDefault(require("crypto"));
const outbox_service_1 = require("../services/outbox.service");
const r2_tenant_storage_service_1 = require("../services/storage/r2-tenant-storage.service");
const hrm_permissions_catalog_1 = require("./hrm-permissions-catalog");
const tenant_lifecycle_sync_service_1 = require("../services/tenant-lifecycle-sync.service");
// 17 Standard Core Accounts for initial chart of accounts setup
const STANDARD_ACCOUNTS = [
    { code: "1010", name: "Cash on Hand", type: "asset", category: "current_asset" },
    { code: "1020", name: "Primary Operating Bank Account", type: "asset", category: "current_asset" },
    { code: "1030", name: "Accounts Receivable (Sundry Debtors)", type: "asset", category: "current_asset" },
    { code: "1040", name: "Merchandise Inventory", type: "asset", category: "current_asset" },
    { code: "1050", name: "Office Equipment & IT Assets", type: "asset", category: "fixed_asset" },
    { code: "2010", name: "Accounts Payable (Sundry Creditors)", type: "liability", category: "current_liability" },
    { code: "2020", name: "Salaries & Wages Payable", type: "liability", category: "current_liability" },
    { code: "2030", name: "Output CGST Payable", type: "liability", category: "current_liability" },
    { code: "2040", name: "Output SGST Payable", type: "liability", category: "current_liability" },
    { code: "2050", name: "Output IGST Payable", type: "liability", category: "current_liability" },
    { code: "2060", name: "Provident Fund & ESI Payable", type: "liability", category: "current_liability" },
    { code: "3010", name: "Share Capital / Owner's Equity", type: "equity", category: "equity" },
    { code: "3020", name: "Retained Earnings", type: "equity", category: "equity" },
    { code: "4010", name: "Sales & Service Revenue", type: "revenue", category: "direct_income" },
    { code: "5010", name: "Employee Salaries & Allowances", type: "expense", category: "indirect_expense" },
    { code: "5020", name: "Office Rent & Utilities", type: "expense", category: "indirect_expense" },
    { code: "5030", name: "Software Subscriptions & IT Expense", type: "expense", category: "indirect_expense" },
];
async function provisionTenantWithTrial(input) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    // Idempotency: check if user is already linked to an active tenant
    const existingProfile = await db.profile.findUnique({
        where: { userId: input.userId },
        include: { tenant: { include: { subscription: true } } },
    });
    if (existingProfile?.tenantId && existingProfile.tenant) {
        return {
            tenant: existingProfile.tenant,
            subscription: existingProfile.tenant.subscription,
            trialEndsAt: existingProfile.tenant.subscription?.trialEndsAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            accountsSeeded: STANDARD_ACCOUNTS.length,
            isExisting: true,
        };
    }
    // Generate unique slug
    let baseSlug = (input.slug || input.name.toLowerCase().replace(/[^a-z0-9]/g, "-")).replace(/-+/g, "-").replace(/^-|-$/g, "");
    if (!baseSlug)
        baseSlug = "org-" + crypto_1.default.randomBytes(4).toString("hex");
    let slug = baseSlug;
    let counter = 1;
    while (await db.tenant.findUnique({ where: { slug } })) {
        slug = `${baseSlug}-${counter++}`;
    }
    await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
    // 1. Create Tenant Organization & Resolve Default Signup Plan
    const tenant = await db.tenant.create({
        data: {
            name: input.name,
            slug,
            timezone: input.timezone || "Asia/Kolkata",
            currency: input.currency || "INR",
            isOnboarded: false,
        },
    });
    const { plan: defaultPlan } = await (0, tenant_lifecycle_sync_service_1.resolveDefaultSignupPlan)(db);
    const now = new Date();
    const trialDays = defaultPlan?.trialDays && Number(defaultPlan.trialDays) > 0 ? Number(defaultPlan.trialDays) : 14;
    const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    // 2. Create TenantSubscription linked to Default Signup Plan
    const subscription = await db.tenantSubscription.create({
        data: {
            tenantId: tenant.id,
            planId: defaultPlan?.id || null,
            status: "trialing",
            billingCycle: "monthly",
            maxEmployees: defaultPlan?.maxEmployees ?? 25,
            maxUsers: defaultPlan?.maxUsers ?? 5,
            storageLimitGb: defaultPlan?.storageLimitGb ?? 10,
            trialStartedAt: now,
            trialEndsAt,
            expiresAt: trialEndsAt,
            currentPeriodStart: now,
            currentPeriodEnd: trialEndsAt,
        },
    });
    // 3. Seed 17 Standard Chart of Accounts
    for (const acc of STANDARD_ACCOUNTS) {
        await db.chartOfAccount.create({
            data: {
                tenantId: tenant.id,
                accountCode: acc.code,
                accountName: acc.name,
                accountType: acc.type,
                category: acc.category,
                status: "active",
            },
        });
    }
    // 4. Create Default Central Warehouse
    await db.warehouse.create({
        data: {
            tenantId: tenant.id,
            name: "Main Central Warehouse",
            location: "HQ Facility",
            city: "Corporate Hub",
            isDefault: true,
        },
    });
    // 5. Link user profile to tenant
    await db.profile.upsert({
        where: { userId: input.userId },
        create: {
            id: crypto_1.default.randomUUID(),
            userId: input.userId,
            tenantId: tenant.id,
            email: input.adminEmail,
            fullName: input.adminFullName || input.adminEmail.split("@")[0],
        },
        update: {
            tenantId: tenant.id,
            fullName: input.adminFullName || undefined,
        },
    });
    // 6. Assign hr_admin role (Tenant Administrator AppRole)
    await db.userRole.create({
        data: {
            userId: input.userId,
            tenantId: tenant.id,
            role: "hr_admin",
        },
    });
    // 7. Create strictly tenant-scoped WorkspaceRoles (Workspace Admin, HR Manager, Employee) & assign owner
    try {
        let wsAdminRole = await db.workspaceRole.findFirst({
            where: {
                tenantId: tenant.id,
                name: "Workspace Admin",
            },
        });
        if (!wsAdminRole) {
            wsAdminRole = await db.workspaceRole.create({
                data: {
                    id: crypto_1.default.randomUUID(),
                    tenantId: tenant.id,
                    name: "Workspace Admin",
                    description: "Full administrator privileges for tenant workspace",
                    isSystem: true,
                    isActive: true,
                },
            });
        }
        // Ensure standard HR Manager and Employee workspace roles exist for this tenant
        for (const defaultRole of [
            { name: "HR Manager", description: "Human Resources manager with full HRM access" },
            { name: "Employee", description: "Standard employee self-service access" },
        ]) {
            const existingRole = await db.workspaceRole.findFirst({
                where: { tenantId: tenant.id, name: defaultRole.name },
            });
            if (!existingRole) {
                await db.workspaceRole.create({
                    data: {
                        id: crypto_1.default.randomUUID(),
                        tenantId: tenant.id,
                        name: defaultRole.name,
                        description: defaultRole.description,
                        isSystem: true,
                        isActive: true,
                    },
                });
            }
        }
        if (wsAdminRole) {
            await db.userRoleAssignment.upsert({
                where: {
                    userId_tenantId: {
                        userId: input.userId,
                        tenantId: tenant.id,
                    },
                },
                create: {
                    userId: input.userId,
                    tenantId: tenant.id,
                    roleId: wsAdminRole.id,
                },
                update: {
                    roleId: wsAdminRole.id,
                },
            });
        }
    }
    catch (roleErr) {
        console.warn("[provisionTenantWithTrial] WorkspaceRole assignment warning:", roleErr.message);
    }
    // 7b. Provision TenantModule, plan-included TenantAddon, and default RolePermissions
    try {
        await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(tenant.id, {
            planId: defaultPlan?.id || null,
            syncRoles: true,
        });
    }
    catch (syncErr) {
        console.warn("[provisionTenantWithTrial] Entitlement sync warning:", syncErr.message);
    }
    // 8. Publish domain outbox events
    try {
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId: tenant.id,
            eventType: "tenant.provisioned",
            entityType: "Tenant",
            entityId: tenant.id,
            actorId: input.userId,
            payload: {
                tenantId: tenant.id,
                name: tenant.name,
                slug: tenant.slug,
                adminEmail: input.adminEmail,
                trialEndsAt: trialEndsAt.toISOString(),
            },
        });
    }
    catch (evtErr) {
        console.warn("[provisionTenantWithTrial] Outbox event create warning:", evtErr.message);
    }
    // 8b. Automatically assign & provision dedicated Cloudflare R2 bucket for this organization
    await r2_tenant_storage_service_1.R2TenantStorageService.autoProvisionOnTenantCreate(tenant.id, input.userId);
    return {
        tenant,
        subscription,
        trialEndsAt,
        accountsSeeded: STANDARD_ACCOUNTS.length,
        isExisting: false,
    };
}
