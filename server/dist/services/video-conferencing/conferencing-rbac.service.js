"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingRbacService = void 0;
const permission_matcher_1 = require("../../lib/permission-matcher");
const types_1 = require("./types");
const conferencing_audit_service_1 = require("./conferencing-audit.service");
class ConferencingRbacService {
    static extractActor(req, employeeId) {
        const user = req.user;
        if (!user) {
            throw new types_1.VideoConferenceError("UNAUTHORIZED", "Authentication required.", 401);
        }
        const tenantId = req.tenantId || user.tenantId;
        if (!tenantId) {
            throw new types_1.VideoConferenceError("TENANT_CONTEXT_REQUIRED", "Workspace tenant context is required.", 400);
        }
        const userId = user.userId || user.id;
        const roles = [
            ...(Array.isArray(user.roles) ? user.roles : []),
            ...(user.workspaceRole ? [user.workspaceRole] : []),
        ]
            .map((r) => String(r || "").toLowerCase().trim())
            .filter(Boolean);
        const grantedPermissions = Array.isArray(user.permissions) ? user.permissions.map(String) : [];
        const deniedPermissions = Array.isArray(user.deniedPermissions) ? user.deniedPermissions.map(String) : [];
        const isSuperAdmin = roles.includes("super_admin") || roles.includes("super admin");
        const isTenantAdmin = roles.includes("tenant_admin") ||
            roles.includes("tenant admin") ||
            roles.includes("admin") ||
            roles.includes("company") ||
            roles.includes("owner") ||
            roles.includes("workspace admin") ||
            roles.includes("workspace_admin");
        const isHrAdmin = roles.includes("hr_admin") || roles.includes("hr") || roles.includes("hr manager");
        return {
            userId,
            tenantId,
            email: user.email || null,
            roles,
            grantedPermissions,
            deniedPermissions,
            isSuperAdmin,
            isTenantAdmin,
            isHrAdmin,
            employeeId: employeeId ?? null,
            ipAddress: req.ip || null,
            userAgent: req.headers?.["user-agent"] ? String(req.headers["user-agent"]) : null,
        };
    }
    /**
     * Evaluates effective permission with explicit DENY precedence over Role, Admin, or ALLOW overrides:
     *   Effective = (Role ∪ ALLOW) \ DENY
     */
    static hasPermission(actor, requiredPermission, additionalModulePermissions = []) {
        // Explicit DENY always wins, even over admin/role!
        if (actor.deniedPermissions.length > 0 &&
            !(0, permission_matcher_1.isEffectivePermissionGranted)(requiredPermission, [requiredPermission], actor.deniedPermissions)) {
            return false;
        }
        if (actor.isSuperAdmin || actor.isTenantAdmin) {
            return true;
        }
        if ((0, permission_matcher_1.isEffectivePermissionGranted)(requiredPermission, actor.grantedPermissions, actor.deniedPermissions)) {
            return true;
        }
        for (const modPerm of additionalModulePermissions) {
            if ((0, permission_matcher_1.isEffectivePermissionGranted)(modPerm, actor.grantedPermissions, actor.deniedPermissions)) {
                return true;
            }
        }
        return false;
    }
    static async assertPermission(actor, requiredPermission, options) {
        // Always enforce tenant boundary first
        if (options?.meeting && options.meeting.tenantId !== actor.tenantId) {
            await conferencing_audit_service_1.ConferencingAuditService.log({
                tenantId: actor.tenantId,
                actorId: actor.userId,
                actorEmail: actor.email,
                action: "VIDEO_MEETING_ACCESS_DENIED",
                entityType: "video_conference_meeting",
                entityId: options.meeting.id,
                metadata: { reason: "CROSS_TENANT_ACCESS_BLOCKED", requiredPermission },
                ipAddress: actor.ipAddress,
                userAgent: actor.userAgent,
            });
            throw new types_1.VideoConferenceError("FORBIDDEN", "Meeting belongs to a different workspace.", 403);
        }
        // Explicit DENY must block even owners/hosts when denied explicitly!
        const explicitlyDenied = actor.deniedPermissions.length > 0 &&
            !(0, permission_matcher_1.isEffectivePermissionGranted)(requiredPermission, [requiredPermission], actor.deniedPermissions);
        if (!explicitlyDenied) {
            if (this.hasPermission(actor, requiredPermission, options?.additionalModulePermissions)) {
                return;
            }
            // If allowOwnerOrHost is true and user owns or hosts the meeting AND isn't denied, verify ownership
            if (options?.allowOwnerOrHost &&
                options.meeting &&
                (options.meeting.createdByUserId === actor.userId ||
                    options.meeting.hostUserId === actor.userId ||
                    (actor.employeeId && options.meeting.internalEmployeeIds.includes(actor.employeeId) && requiredPermission === "meetings.view"))) {
                return;
            }
        }
        await conferencing_audit_service_1.ConferencingAuditService.log({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "VIDEO_MEETING_ACCESS_DENIED",
            entityType: "video_conference_meeting",
            entityId: options?.meeting?.id || options?.resourceId || "system",
            metadata: { requiredPermission, explicitlyDenied },
            ipAddress: actor.ipAddress,
            userAgent: actor.userAgent,
        });
        throw new types_1.VideoConferenceError("RBAC_PERMISSION_DENIED", `You do not have permission (${requiredPermission}) to perform this video conferencing action.`, 403, { details: { requiredPermission, explicitlyDenied } });
    }
    static sanitizeMeetingForViewer(meeting, actor) {
        const isHostOrManager = actor.isSuperAdmin ||
            actor.isTenantAdmin ||
            meeting.createdByUserId === actor.userId ||
            meeting.hostUserId === actor.userId ||
            this.hasPermission(actor, "meetings.manage_all");
        if (isHostOrManager)
            return meeting;
        // Strip hostUrl from non-host / non-manager viewers
        return {
            ...meeting,
            hostUrl: null,
        };
    }
}
exports.ConferencingRbacService = ConferencingRbacService;
