"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HR_ADMIN_ROLE_TOKENS = void 0;
exports.isHrOrAdminUser = isHrOrAdminUser;
exports.requireHrOrAdmin = requireHrOrAdmin;
const permission_matcher_js_1 = require("../lib/permission-matcher.js");
exports.HR_ADMIN_ROLE_TOKENS = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "owner",
    "hr_admin",
    "hr_manager",
    "hr",
];
const HR_ADMIN_WORKSPACE_ROLE_NAMES = [
    "workspace admin",
    "tenant admin",
    "hr admin",
    "hr manager",
    "administrator",
    "super admin",
    "owner",
];
/**
 * Checks whether the authenticated user carries HR Administrator, Tenant Admin, or Super Admin authority,
 * or explicitly matches router-scoped allowedRoles / allowedPermissions.
 */
function isHrOrAdminUser(req, allowedPermissions = [], allowedRoles = []) {
    const user = req.user;
    if (!user)
        return false;
    const roles = (user.roles || []).map((r) => String(r).toLowerCase().trim());
    const singleRole = String(user.role || "").toLowerCase().trim();
    if (singleRole)
        roles.push(singleRole);
    const wsRole = String(user.workspaceRole || "").toLowerCase().trim();
    const perms = (user.permissions || []).map((p) => String(p).toLowerCase().trim());
    if (roles.some((r) => exports.HR_ADMIN_ROLE_TOKENS.includes(r))) {
        return true;
    }
    if (wsRole && HR_ADMIN_WORKSPACE_ROLE_NAMES.includes(wsRole)) {
        return true;
    }
    if (allowedRoles.length > 0) {
        const normalizedAllowed = allowedRoles.map((r) => String(r).toLowerCase().trim()).filter(Boolean);
        const wsRoleUnderscored = wsRole.replace(/\s+/g, "_");
        if (roles.some((r) => normalizedAllowed.includes(r)) ||
            (wsRole && (normalizedAllowed.includes(wsRole) || normalizedAllowed.includes(wsRoleUnderscored)))) {
            return true;
        }
    }
    if (allowedPermissions.length > 0) {
        const normalized = allowedPermissions.map((p) => p.toLowerCase());
        if (perms.some((p) => normalized.some((token) => p.includes(token))) ||
            (0, permission_matcher_js_1.hasAnyMappedPermission)(allowedPermissions, perms)) {
            return true;
        }
    }
    // Custom non-Employee WorkspaceRole mapped with explicit HRM/Tenant dashboard or module permissions
    if (wsRole &&
        wsRole !== "employee" &&
        wsRole !== "client" &&
        ((0, permission_matcher_js_1.matchesPermissionCode)("hrm.dashboard.view", perms) ||
            (0, permission_matcher_js_1.matchesPermissionCode)("tenant.dashboard.view", perms) ||
            perms.some((p) => p.startsWith("hrm.")))) {
        return true;
    }
    return false;
}
/**
 * Express middleware enforcing HR/Admin RBAC on HR module routers (DEFECT-041 / Wave 2.4 narrowed global tokens).
 */
function requireHrOrAdmin(options = {}) {
    const { allowedPermissions = [], allowedRoles = [], deniedMessage = "Access denied: HR Administrator privileges are required for this action.", allowReads = false, allowSelfService = [], } = options;
    return (req, res, next) => {
        const method = req.method.toUpperCase();
        if (method === "OPTIONS" || method === "HEAD") {
            return next();
        }
        if (allowReads && method === "GET") {
            return next();
        }
        if (isHrOrAdminUser(req, allowedPermissions, allowedRoles)) {
            return next();
        }
        const reqPath = req.path || "";
        if (allowSelfService.some((rule) => rule.method.toUpperCase() === method && rule.pattern.test(reqPath))) {
            return next();
        }
        return res.status(403).json({
            error: deniedMessage,
            code: "HR_ROLE_REQUIRED",
        });
    };
}
