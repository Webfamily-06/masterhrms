"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTemporaryPartnerPassword = generateTemporaryPartnerPassword;
exports.ensurePartnerWorkspaceRole = ensurePartnerWorkspaceRole;
exports.approveAndProvisionPartnerLogin = approveAndProvisionPartnerLogin;
exports.revokePartnerPortalLogin = revokePartnerPortalLogin;
exports.checkPartnerLoginApproval = checkPartnerLoginApproval;
exports.resolvePartnerScope = resolvePartnerScope;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const PARTNER_ROLE_META = {
    customer: {
        name: "Customer",
        description: "Tenant-approved customer portal login account (strictly scoped to own company & customer records).",
        permissionCodes: [
            "finance.invoices.view",
            "sales.invoices.view",
            "sales.proposals.view",
            "sales.quotes.view",
            "crm.view",
            "projects.view",
            "support.tickets.view",
            "support.tickets.create",
            "hrm.contracts.view",
            "hrm.meetings.view",
        ],
    },
    vendor: {
        name: "Vendor",
        description: "Tenant-approved vendor / supplier portal login account (strictly scoped to own company & vendor records).",
        permissionCodes: [
            "purchase.view",
            "purchases.view",
            "commerce.purchases.view",
            "finance.expenses.view",
            "support.tickets.view",
            "support.tickets.create",
        ],
    },
};
function generateTemporaryPartnerPassword() {
    const random = crypto_1.default.randomBytes(6).toString("base64url").replace(/[^a-zA-Z0-9]/g, "A");
    return `Mh@${random.slice(0, 8)}9!`;
}
async function ensurePartnerWorkspaceRole(tenantId, kind) {
    const meta = PARTNER_ROLE_META[kind];
    let role = await prisma.workspaceRole.findUnique({
        where: { tenantId_name: { tenantId, name: meta.name } },
    });
    if (!role) {
        role = await prisma.workspaceRole.create({
            data: {
                tenantId,
                name: meta.name,
                description: meta.description,
                isSystem: true,
                isActive: true,
            },
        });
    }
    else if (!role.isActive) {
        role = await prisma.workspaceRole.update({
            where: { id: role.id },
            data: { isActive: true },
        });
    }
    // Bind available portal read permissions (idempotent) so approved partners can access their scoped endpoints
    try {
        const matchingPerms = await prisma.permission.findMany({
            where: { code: { in: meta.permissionCodes } },
            select: { id: true },
        });
        for (const perm of matchingPerms) {
            await prisma.rolePermission
                .upsert({
                where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
                create: { roleId: role.id, permissionId: perm.id },
                update: {},
            })
                .catch(() => { });
        }
    }
    catch {
        // Non-fatal if permission catalog differs in test environments
    }
    return role;
}
/**
 * Approves a tenant-created Customer or Vendor (Supplier) and provisions or activates
 * their workspace login credentials with the tenant-scoped "Customer" or "Vendor" role.
 */
async function approveAndProvisionPartnerLogin(opts) {
    const { tenantId, kind, recordId, approvedByUserId } = opts;
    const record = kind === "customer"
        ? await prisma.customer.findFirst({ where: { id: recordId, tenantId } })
        : await prisma.supplier.findFirst({ where: { id: recordId, tenantId } });
    if (!record) {
        const err = new Error(`${kind === "customer" ? "Customer" : "Vendor"} not found in this workspace.`);
        err.status = 404;
        throw err;
    }
    const normalizedEmail = String(record.email || "").trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
        const err = new Error(`A valid email address is required on the ${kind === "customer" ? "customer" : "vendor"} record before enabling portal login.`);
        err.status = 400;
        throw err;
    }
    const rawPassword = typeof opts.password === "string" && opts.password.trim().length > 0
        ? opts.password.trim()
        : undefined;
    if (rawPassword && rawPassword.length < 8) {
        const err = new Error("Portal password must be at least 8 characters long.");
        err.status = 400;
        throw err;
    }
    let existingUser = record.portalUserId
        ? await prisma.user.findUnique({
            where: { id: record.portalUserId },
            include: { profile: true, roles: true, workspaceRoleAssignments: { include: { role: true } } },
        })
        : null;
    if (!existingUser) {
        existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: { profile: true, roles: true, workspaceRoleAssignments: { include: { role: true } } },
        });
    }
    // Safety guard: never hijack a super_admin or a user belonging to a different tenant
    if (existingUser) {
        const isSuper = existingUser.roles.some((r) => r.role === "super_admin");
        if (isSuper) {
            const err = new Error("This email belongs to a platform Super Administrator and cannot be linked as a partner login.");
            err.status = 409;
            throw err;
        }
        const existingTenantId = existingUser.profile?.tenantId;
        if (existingTenantId && existingTenantId !== tenantId) {
            const err = new Error("This email is already registered under a different workspace.");
            err.status = 409;
            throw err;
        }
        const isAdminOrStaffInTenant = existingUser.roles.some((r) => r.tenantId === tenantId && (r.role === "hr_admin" || r.role === "manager"));
        const isWorkspaceAdmin = existingUser.workspaceRoleAssignments.some((a) => a.tenantId === tenantId &&
            ["workspace admin", "tenant admin", "organization admin", "administrator", "admin", "owner"].includes(String(a.role?.name || "").toLowerCase().trim()));
        if (isAdminOrStaffInTenant || isWorkspaceAdmin) {
            const err = new Error("This email belongs to an internal workspace administrator/manager. Use a dedicated partner email.");
            err.status = 409;
            throw err;
        }
    }
    const workspaceRole = await ensurePartnerWorkspaceRole(tenantId, kind);
    let userId;
    let accountCreated = false;
    let temporaryPassword;
    if (!existingUser) {
        const chosenPassword = rawPassword || generateTemporaryPartnerPassword();
        if (!rawPassword)
            temporaryPassword = chosenPassword;
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(chosenPassword);
        const createdUser = await prisma.user.create({
            data: {
                email: normalizedEmail,
                passwordHash,
            },
        });
        userId = createdUser.id;
        accountCreated = true;
    }
    else {
        userId = existingUser.id;
        if (rawPassword) {
            const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(rawPassword);
            await prisma.user.update({
                where: { id: userId },
                data: { passwordHash },
            });
        }
    }
    await prisma.profile.upsert({
        where: { userId },
        create: {
            userId,
            tenantId,
            email: normalizedEmail,
            fullName: record.name,
            phone: record.phone || null,
        },
        update: {
            tenantId,
            email: normalizedEmail,
            fullName: record.name,
            phone: record.phone || undefined,
        },
    });
    await prisma.userRoleAssignment.upsert({
        where: { userId_tenantId: { userId, tenantId } },
        create: {
            userId,
            tenantId,
            roleId: workspaceRole.id,
        },
        update: {
            roleId: workspaceRole.id,
        },
    });
    const now = new Date();
    if (kind === "customer") {
        await prisma.customer.update({
            where: { id: recordId },
            data: {
                portalUserId: userId,
                portalApprovalStatus: "approved",
                portalLoginEnabled: true,
                portalApprovedAt: now,
                portalApprovedBy: approvedByUserId,
            },
        });
    }
    else {
        await prisma.supplier.update({
            where: { id: recordId },
            data: {
                portalUserId: userId,
                portalApprovalStatus: "approved",
                portalLoginEnabled: true,
                portalApprovedAt: now,
                portalApprovedBy: approvedByUserId,
            },
        });
    }
    return {
        partnerId: recordId,
        kind,
        userId,
        email: normalizedEmail,
        portalApprovalStatus: "approved",
        portalLoginEnabled: true,
        portalApprovedAt: now.toISOString(),
        temporaryPassword,
        accountCreated,
    };
}
/**
 * Suspends or disables portal login for a Customer or Vendor and revokes active sessions.
 */
async function revokePartnerPortalLogin(opts) {
    const { tenantId, kind, recordId, status = "suspended" } = opts;
    const record = kind === "customer"
        ? await prisma.customer.findFirst({ where: { id: recordId, tenantId } })
        : await prisma.supplier.findFirst({ where: { id: recordId, tenantId } });
    if (!record) {
        const err = new Error(`${kind === "customer" ? "Customer" : "Vendor"} not found in this workspace.`);
        err.status = 404;
        throw err;
    }
    if (kind === "customer") {
        await prisma.customer.update({
            where: { id: recordId },
            data: { portalApprovalStatus: status, portalLoginEnabled: false },
        });
    }
    else {
        await prisma.supplier.update({
            where: { id: recordId },
            data: { portalApprovalStatus: status, portalLoginEnabled: false },
        });
    }
    if (record.portalUserId) {
        await prisma.deviceSession
            .updateMany({
            where: { userId: record.portalUserId, revokedAt: null },
            data: { revokedAt: new Date() },
        })
            .catch(() => { });
    }
    return {
        partnerId: recordId,
        kind,
        portalApprovalStatus: status,
        portalLoginEnabled: false,
    };
}
/**
 * Enforces that any user logging in with a Customer or Vendor role has a matching
 * Tenant-created & Tenant-approved Customer or Supplier record with login enabled.
 */
async function checkPartnerLoginApproval(opts) {
    const { userId, email, tenantId, effectiveRoles } = opts;
    const norm = effectiveRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const isAdminOrStaff = norm.some((r) => ["superadmin", "admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner", "hradmin", "hrmanager", "hr", "manager", "employee"].includes(r));
    if (isAdminOrStaff)
        return { allowed: true };
    const isCustomer = norm.includes("customer") || norm.includes("client");
    const isVendor = norm.includes("vendor") || norm.includes("supplier");
    if (!isCustomer && !isVendor)
        return { allowed: true };
    if (!tenantId) {
        return {
            allowed: false,
            error: "Your partner account is not associated with an active workspace.",
            code: "PARTNER_TENANT_REQUIRED",
        };
    }
    if (isCustomer) {
        const customer = await prisma.customer.findFirst({
            where: {
                tenantId,
                OR: [{ portalUserId: userId }, { email: email.trim().toLowerCase() }],
            },
        });
        if (!customer) {
            return {
                allowed: false,
                error: "No approved customer record exists for your account in this workspace.",
                code: "CUSTOMER_NOT_FOUND",
            };
        }
        if (customer.portalApprovalStatus !== "approved" || !customer.portalLoginEnabled) {
            return {
                allowed: false,
                error: customer.portalApprovalStatus === "suspended"
                    ? "Your customer portal login has been suspended by the workspace administrator."
                    : "Your customer account is pending workspace approval. Please contact the organization administrator.",
                code: "CUSTOMER_APPROVAL_REQUIRED",
            };
        }
        return { allowed: true, partnerType: "customer", partnerId: customer.id };
    }
    // Vendor / Supplier
    const supplier = await prisma.supplier.findFirst({
        where: {
            tenantId,
            OR: [{ portalUserId: userId }, { email: email.trim().toLowerCase() }],
        },
    });
    if (!supplier) {
        return {
            allowed: false,
            error: "No approved vendor record exists for your account in this workspace.",
            code: "VENDOR_NOT_FOUND",
        };
    }
    if (supplier.portalApprovalStatus !== "approved" || !supplier.portalLoginEnabled) {
        return {
            allowed: false,
            error: supplier.portalApprovalStatus === "suspended"
                ? "Your vendor portal login has been suspended by the workspace administrator."
                : "Your vendor account is pending workspace approval. Please contact the organization administrator.",
            code: "VENDOR_APPROVAL_REQUIRED",
        };
    }
    return { allowed: true, partnerType: "vendor", partnerId: supplier.id };
}
/**
 * Resolves strict tenant + record-level isolation for authenticated Customer and Vendor users.
 * Internal staff/admins return `{ isPartner: false }`.
 * Customers receive `{ isPartner: true, kind: "customer", customerId }` (strictly from their tenant).
 * Vendors receive `{ isPartner: true, kind: "vendor", supplierId }` (strictly from their tenant).
 */
async function resolvePartnerScope(user) {
    if (!user || !user.tenantId)
        return { isPartner: false };
    const norm = (user.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const isStaff = norm.some((r) => [
        "superadmin",
        "admin",
        "tenantadmin",
        "workspaceadmin",
        "organizationadmin",
        "owner",
        "hradmin",
        "hrmanager",
        "hr",
        "manager",
        "employee",
        "staff",
    ].includes(r));
    if (isStaff)
        return { isPartner: false };
    const isCustomer = norm.includes("customer") || norm.includes("client");
    const isVendor = norm.includes("vendor") || norm.includes("supplier");
    if (!isCustomer && !isVendor)
        return { isPartner: false };
    const emailLower = String(user.email || "").trim().toLowerCase();
    if (isCustomer) {
        const customer = await prisma.customer.findFirst({
            where: {
                tenantId: user.tenantId,
                portalApprovalStatus: "approved",
                portalLoginEnabled: true,
                OR: [
                    ...(user.userId ? [{ portalUserId: user.userId }] : []),
                    ...(emailLower ? [{ email: emailLower }] : []),
                ],
            },
            select: { id: true },
        });
        if (!customer)
            return { isPartner: true, kind: "customer", blocked: true };
        return { isPartner: true, kind: "customer", customerId: customer.id };
    }
    const supplier = await prisma.supplier.findFirst({
        where: {
            tenantId: user.tenantId,
            portalApprovalStatus: "approved",
            portalLoginEnabled: true,
            OR: [
                ...(user.userId ? [{ portalUserId: user.userId }] : []),
                ...(emailLower ? [{ email: emailLower }] : []),
            ],
        },
        select: { id: true },
    });
    if (!supplier)
        return { isPartner: true, kind: "vendor", blocked: true };
    return { isPartner: true, kind: "vendor", supplierId: supplier.id };
}
