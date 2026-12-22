"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HR_ADMIN_ROLE_TOKENS = void 0;
exports.hasAdminPermissionGrant = hasAdminPermissionGrant;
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
 * Actions that represent true administrative/write authority on a resource.
 * Read-only or self-service actions (`.view`, `.view_own`, `.create`, `.clock_in`, `.manage_own`)
 * are intentionally excluded so narrower employee permissions NEVER escalate into HR/Admin access.
 */
const ADMIN_PERMISSION_ACTIONS = new Set([
    "manage",
    "manage_all",
    "write",
    "admin",
    "*",
]);
const EXPLICIT_ACTION_SUFFIXES = new Set([
    "manage",
    "manage_all",
    "manage_own",
    "manage_status",
    "manage_response",
    "write",
    "edit",
    "delete",
    "create",
    "approve",
    "view",
    "view_all",
    "view_own",
    "read",
    "send",
    "run",
    "pay",
    "reimburse",
    "verify",
    "export",
    "download",
    "admin",
    "*",
]);
/**
 * Safe permission matcher for HR/Admin & Domain RBAC guards (M-P0-01).
 * Fixes inverted `p.startsWith(token)` escalation where `hrm.attendance.view`
 * previously satisfied `allowedPermissions: ["hrm.attendance"]`.
 *
 * Rules:
 * - Global wildcards (`*`, `admin`) or module wildcards (`hrm.*`, `hrm.manage`, `hrm.manage_all`) pass.
 * - Exact token match passes.
 * - 3-part explicit permissions (`mod.res.act`) require matching action (via `matchesPermissionCode`)
 *   and allow resource-alias admin actions (`.manage`, `.manage_all`, `.write`, `.*`) when an admin
 *   action is requested.
 * - Legacy 2-part resource tokens (`mod.res`, e.g. `hrm.attendance`, `hrm.shifts`) NEVER match
 *   `.view`/`.create`/`.clock_in`/`.manage_own`; they require explicit `.manage`/`.manage_all`/`.write`/`.admin`/`.*`.
 */
function hasAdminPermissionGrant(grantedPerms, allowedPermissions) {
    if (!allowedPermissions.length || !grantedPerms.length)
        return false;
    const perms = grantedPerms.map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    if (perms.length === 0)
        return false;
    if (perms.includes("*") || perms.includes("admin")) {
        return true;
    }
    for (const rawToken of allowedPermissions) {
        const token = String(rawToken || "").toLowerCase().trim();
        if (!token)
            continue;
        // 1. Exact permission code match
        if (perms.includes(token)) {
            return true;
        }
        const parts = token.split(".");
        const mod = parts[0] || "";
        // 2. Module wildcard or module-level admin grant (e.g. "hrm.*", "hrm.manage", "hrm.manage_all")
        if (mod &&
            (perms.includes(`${mod}.*`) ||
                perms.includes(`${mod}.manage`) ||
                perms.includes(`${mod}.manage_all`))) {
            return true;
        }
        // 3. Explicit 3-part permission token: `<module>.<resource>.<action>`
        if (parts.length >= 3) {
            const reqRes = parts[1];
            const reqAct = parts.slice(2).join(".");
            if (ADMIN_PERMISSION_ACTIONS.has(reqAct)) {
                // When an admin/manage/write action is required, NEVER allow read/self-service grants
                // (including `hrm.dashboard.view`, which legacy `matchesPermissionCode` aliases to dashboard.manage).
                const equiv = (0, permission_matcher_js_1.getEquivalentResources)(reqRes);
                for (const p of perms) {
                    const pp = p.split(".");
                    if (pp.length >= 3 &&
                        pp[0] === mod &&
                        (pp[1] === "*" || equiv.has(pp[1])) &&
                        ADMIN_PERMISSION_ACTIONS.has(pp[2])) {
                        return true;
                    }
                }
                continue;
            }
            if ((0, permission_matcher_js_1.matchesPermissionCode)(token, perms)) {
                return true;
            }
            continue;
        }
        // 4. 2-part token: `<resource>.<action>` (e.g. "shifts.manage") vs legacy `<module>.<resource>` (e.g. "hrm.attendance")
        if (parts.length === 2) {
            const [p0, p1] = parts;
            if (EXPLICIT_ACTION_SUFFIXES.has(p1)) {
                // Explicit action token like "shifts.manage", "settings.manage", "hrm.view"
                if ((0, permission_matcher_js_1.matchesPermissionCode)(token, perms)) {
                    return true;
                }
                if (ADMIN_PERMISSION_ACTIONS.has(p1)) {
                    const equiv = (0, permission_matcher_js_1.getEquivalentResources)(p0);
                    for (const p of perms) {
                        const pp = p.split(".");
                        if ((pp.length === 2 && equiv.has(pp[0]) && ADMIN_PERMISSION_ACTIONS.has(pp[1])) ||
                            (pp.length >= 3 && equiv.has(pp[1]) && ADMIN_PERMISSION_ACTIONS.has(pp[2]))) {
                            return true;
                        }
                    }
                }
            }
            else {
                // Legacy 2-part resource scope like "hrm.attendance" or "hrm.shifts":
                // Require explicit admin/write/wildcard action on exact or aliased resource — NEVER `.view` or `.create`!
                const equiv = (0, permission_matcher_js_1.getEquivalentResources)(p1);
                for (const p of perms) {
                    const pp = p.split(".");
                    if (pp.length >= 3 &&
                        pp[0] === p0 &&
                        equiv.has(pp[1]) &&
                        ADMIN_PERMISSION_ACTIONS.has(pp[2])) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}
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
        if (hasAdminPermissionGrant(perms, allowedPermissions)) {
            return true;
        }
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
        if (method === "OPTIONS") {
            return next();
        }
        if (allowReads && (method === "GET" || method === "HEAD")) {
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
