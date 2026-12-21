"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWorkspaceAdminActor = isWorkspaceAdminActor;
exports.isHrAdminActor = isHrAdminActor;
exports.isPayrollOrFinanceActor = isPayrollOrFinanceActor;
exports.isFinanceOrOpsActor = isFinanceOrOpsActor;
exports.isRecruiterOrHrActor = isRecruiterOrHrActor;
exports.isManagerOrAboveActor = isManagerOrAboveActor;
exports.requirePayrollFinanceGuard = requirePayrollFinanceGuard;
exports.requireFinanceOrOpsGuard = requireFinanceOrOpsGuard;
exports.requireHrAdminGuard = requireHrAdminGuard;
exports.requireRecruiterOrHrGuard = requireRecruiterOrHrGuard;
exports.requireManagerOrAboveGuard = requireManagerOrAboveGuard;
exports.requireWorkspaceAdminRoleGuard = requireWorkspaceAdminRoleGuard;
exports.resolveActorEmployee = resolveActorEmployee;
const permission_matcher_1 = require("../lib/permission-matcher");
const prisma_1 = require("../prisma");
const db = prisma_1.rawPrisma || prisma_1.prisma;
const WORKSPACE_ADMIN_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "owner",
    "company_admin",
]);
const HR_ADMIN_ROLES = new Set([
    ...WORKSPACE_ADMIN_ROLES,
    "hr_admin",
    "hr_manager",
    "hr",
]);
const PAYROLL_FINANCE_ROLES = new Set([
    ...HR_ADMIN_ROLES,
    "payroll_admin",
    "payroll_manager",
    "payroll_officer",
    "finance_admin",
    "finance_manager",
    "finance",
    "accountant",
    "cfo",
]);
const OPS_FINANCE_ROLES = new Set([
    ...PAYROLL_FINANCE_ROLES,
    "procurement",
    "purchase_manager",
    "inventory_manager",
    "warehouse_manager",
    "operations_manager",
    "asset_manager",
    "it_admin",
    "store_manager",
]);
const RECRUITER_HR_ROLES = new Set([
    ...HR_ADMIN_ROLES,
    "recruiter",
    "talent_acquisition",
    "recruitment_manager",
    "hiring_manager",
    "manager",
]);
const MANAGER_APPROVER_ROLES = new Set([
    ...PAYROLL_FINANCE_ROLES,
    "manager",
    "team_lead",
    "department_head",
    "department_manager",
]);
const WORKSPACE_ADMIN_WS_NAMES = new Set([
    "workspace admin",
    "tenant admin",
    "organization admin",
    "administrator",
    "super admin",
    "owner",
]);
const HR_ADMIN_WS_NAMES = new Set([
    ...WORKSPACE_ADMIN_WS_NAMES,
    "hr admin",
    "hr manager",
    "hr administrator",
    "human resources",
    "people ops",
]);
const PAYROLL_FINANCE_WS_NAMES = new Set([
    ...HR_ADMIN_WS_NAMES,
    "payroll admin",
    "payroll manager",
    "payroll officer",
    "finance admin",
    "finance manager",
    "finance & payroll",
    "finance payroll",
    "accountant",
    "accounts manager",
]);
const MANAGER_WS_NAMES = new Set([
    ...PAYROLL_FINANCE_WS_NAMES,
    "manager",
    "team lead",
    "department head",
    "department manager",
    "recruiter",
    "recruitment manager",
]);
function extractNormalizedRoleContext(req) {
    const user = req.user;
    const roles = new Set((user?.roles || []).map((r) => String(r).toLowerCase().trim()).filter(Boolean));
    const wsRole = String(user?.workspaceRole || "").toLowerCase().trim();
    const perms = (user?.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    return { user, roles, wsRole, perms };
}
function hasAnyPerm(perms, allowedPermissions) {
    if (!allowedPermissions.length)
        return false;
    const normalized = allowedPermissions.map((p) => p.toLowerCase());
    return (perms.some((p) => normalized.some((token) => p === token || p.startsWith(token))) ||
        (0, permission_matcher_1.hasAnyMappedPermission)(allowedPermissions, perms));
}
function isWorkspaceAdminActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => WORKSPACE_ADMIN_ROLES.has(r)))
        return true;
    if (wsRole && WORKSPACE_ADMIN_WS_NAMES.has(wsRole))
        return true;
    return hasAnyPerm(perms, allowedPermissions);
}
function isHrAdminActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => HR_ADMIN_ROLES.has(r)))
        return true;
    if (wsRole && HR_ADMIN_WS_NAMES.has(wsRole))
        return true;
    return hasAnyPerm(perms, allowedPermissions);
}
function isPayrollOrFinanceActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => PAYROLL_FINANCE_ROLES.has(r)))
        return true;
    if (wsRole && PAYROLL_FINANCE_WS_NAMES.has(wsRole))
        return true;
    return hasAnyPerm(perms, allowedPermissions);
}
function isFinanceOrOpsActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => OPS_FINANCE_ROLES.has(r)))
        return true;
    if (wsRole && PAYROLL_FINANCE_WS_NAMES.has(wsRole))
        return true;
    if (wsRole && (wsRole.includes("finance") || wsRole.includes("account") || wsRole.includes("purchase") || wsRole.includes("procurement") || wsRole.includes("asset") || wsRole.includes("inventory"))) {
        return true;
    }
    return hasAnyPerm(perms, allowedPermissions);
}
function isRecruiterOrHrActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => RECRUITER_HR_ROLES.has(r)))
        return true;
    if (wsRole && (HR_ADMIN_WS_NAMES.has(wsRole) || wsRole.includes("recruit") || wsRole.includes("talent"))) {
        return true;
    }
    return hasAnyPerm(perms, allowedPermissions);
}
function isManagerOrAboveActor(req, allowedPermissions = []) {
    const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
    if (!user)
        return false;
    if (Array.from(roles).some((r) => MANAGER_APPROVER_ROLES.has(r)))
        return true;
    if (wsRole && MANAGER_WS_NAMES.has(wsRole))
        return true;
    return hasAnyPerm(perms, allowedPermissions);
}
function makeDomainGuard(checker, defaultMessage, defaultCode, options = {}) {
    const { allowedRoles = [], allowedPermissions = [], allowReads = false, allowSelfService = [], deniedMessage = defaultMessage, code = defaultCode, } = options;
    return (req, res, next) => {
        const method = req.method.toUpperCase();
        if (method === "OPTIONS") {
            return next();
        }
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (allowReads && (method === "GET" || method === "HEAD")) {
            return next();
        }
        if (checker(req, allowedPermissions)) {
            return next();
        }
        if (allowedRoles.length > 0) {
            const { roles, wsRole } = extractNormalizedRoleContext(req);
            const allowedSet = new Set(allowedRoles.map((r) => String(r).toLowerCase().trim()).filter(Boolean));
            if (Array.from(roles).some((r) => allowedSet.has(r)) || (wsRole && allowedSet.has(wsRole))) {
                return next();
            }
        }
        const reqPath = req.path || "";
        if (allowSelfService.some((rule) => rule.method.toUpperCase() === method && rule.pattern.test(reqPath))) {
            return next();
        }
        return res.status(403).json({ error: deniedMessage, code });
    };
}
function requirePayrollFinanceGuard(options = {}) {
    return makeDomainGuard(isPayrollOrFinanceActor, "Forbidden: Payroll, Finance, or Administrator privileges are required.", "PAYROLL_FINANCE_ROLE_REQUIRED", options);
}
function requireFinanceOrOpsGuard(options = {}) {
    return makeDomainGuard(isFinanceOrOpsActor, "Forbidden: Finance, Operations, or Administrator privileges are required.", "FINANCE_OPS_ROLE_REQUIRED", options);
}
function requireHrAdminGuard(options = {}) {
    return makeDomainGuard(isHrAdminActor, "Forbidden: HR Administrator or Workspace Admin privileges are required.", "HR_ADMIN_ROLE_REQUIRED", options);
}
function requireRecruiterOrHrGuard(options = {}) {
    return makeDomainGuard(isRecruiterOrHrActor, "Forbidden: HR, Recruiter, or Manager privileges are required.", "RECRUITMENT_ROLE_REQUIRED", options);
}
function requireManagerOrAboveGuard(options = {}) {
    return makeDomainGuard(isManagerOrAboveActor, "Forbidden: Manager, HR, or Administrator privileges are required.", "MANAGER_ROLE_REQUIRED", options);
}
function requireWorkspaceAdminRoleGuard(options = {}) {
    return makeDomainGuard(isWorkspaceAdminActor, "Forbidden: Workspace Administrator privileges are required.", "WORKSPACE_ADMIN_REQUIRED", options);
}
async function resolveActorEmployee(tenantId, userId) {
    if (!tenantId || !userId)
        return null;
    try {
        return await db.employee.findFirst({
            where: { tenantId, userId },
            select: { id: true, userId: true },
        });
    }
    catch {
        return null;
    }
}
