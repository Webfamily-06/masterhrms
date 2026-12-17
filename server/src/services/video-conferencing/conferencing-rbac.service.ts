import { Request } from "express";
import { AuthRequest } from "../../middleware/auth";
import { isEffectivePermissionGranted } from "../../lib/permission-matcher";
import { CanonicalVideoMeetingRecord, VideoConferenceError } from "./types";
import { ConferencingAuditService } from "./conferencing-audit.service";

export type ConferencingActionPermission =
  | "meetings.view"
  | "meetings.create"
  | "meetings.edit"
  | "meetings.reschedule"
  | "meetings.cancel"
  | "meetings.delete"
  | "meetings.manage_all"
  | "meetings.invite_external"
  | "meetings.manage_attendees"
  | "meetings.manage_rooms"
  | "meetings.manage_provider";

export interface ConferencingActorContext {
  userId: string;
  tenantId: string;
  email: string | null;
  roles: string[];
  grantedPermissions: string[];
  deniedPermissions: string[];
  isSuperAdmin: boolean;
  isTenantAdmin: boolean;
  isHrAdmin: boolean;
  employeeId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class ConferencingRbacService {
  static extractActor(req: AuthRequest, employeeId?: string | null): ConferencingActorContext {
    const user = req.user;
    if (!user) {
      throw new VideoConferenceError("UNAUTHORIZED", "Authentication required.", 401);
    }
    const tenantId = req.tenantId || user.tenantId;
    if (!tenantId) {
      throw new VideoConferenceError("TENANT_CONTEXT_REQUIRED", "Workspace tenant context is required.", 400);
    }
    const userId = user.userId || (user as any).id;
    const roles = [
      ...(Array.isArray(user.roles) ? user.roles : []),
      ...(user.workspaceRole ? [user.workspaceRole] : []),
    ]
      .map((r) => String(r || "").toLowerCase().trim())
      .filter(Boolean);

    const grantedPermissions = Array.isArray(user.permissions) ? user.permissions.map(String) : [];
    const deniedPermissions = Array.isArray(user.deniedPermissions) ? user.deniedPermissions.map(String) : [];

    const isSuperAdmin = roles.includes("super_admin") || roles.includes("super admin");
    const isTenantAdmin =
      roles.includes("tenant_admin") ||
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
      ipAddress: (req as Request).ip || null,
      userAgent: (req as Request).headers?.["user-agent"] ? String((req as Request).headers["user-agent"]) : null,
    };
  }

  /**
   * Evaluates effective permission with explicit DENY precedence over Role, Admin, or ALLOW overrides:
   *   Effective = (Role ∪ ALLOW) \ DENY
   */
  static hasPermission(
    actor: ConferencingActorContext,
    requiredPermission: ConferencingActionPermission,
    additionalModulePermissions: readonly string[] = [],
  ): boolean {
    // Explicit DENY always wins, even over admin/role!
    if (
      actor.deniedPermissions.length > 0 &&
      !isEffectivePermissionGranted(requiredPermission, [requiredPermission], actor.deniedPermissions)
    ) {
      return false;
    }

    if (actor.isSuperAdmin || actor.isTenantAdmin) {
      return true;
    }

    if (
      isEffectivePermissionGranted(
        requiredPermission,
        actor.grantedPermissions,
        actor.deniedPermissions,
      )
    ) {
      return true;
    }

    for (const modPerm of additionalModulePermissions) {
      if (isEffectivePermissionGranted(modPerm, actor.grantedPermissions, actor.deniedPermissions)) {
        return true;
      }
    }

    return false;
  }

  static async assertPermission(
    actor: ConferencingActorContext,
    requiredPermission: ConferencingActionPermission,
    options?: {
      additionalModulePermissions?: readonly string[];
      meeting?: CanonicalVideoMeetingRecord | null;
      allowOwnerOrHost?: boolean;
      resourceId?: string;
    },
  ): Promise<void> {
    // Always enforce tenant boundary first
    if (options?.meeting && options.meeting.tenantId !== actor.tenantId) {
      await ConferencingAuditService.log({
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
      throw new VideoConferenceError("FORBIDDEN", "Meeting belongs to a different workspace.", 403);
    }

    // Explicit DENY must block even owners/hosts when denied explicitly!
    const explicitlyDenied =
      actor.deniedPermissions.length > 0 &&
      !isEffectivePermissionGranted(requiredPermission, [requiredPermission], actor.deniedPermissions);

    if (!explicitlyDenied) {
      if (this.hasPermission(actor, requiredPermission, options?.additionalModulePermissions)) {
        return;
      }

      // If allowOwnerOrHost is true and user owns or hosts the meeting AND isn't denied, verify ownership
      if (
        options?.allowOwnerOrHost &&
        options.meeting &&
        (options.meeting.createdByUserId === actor.userId ||
          options.meeting.hostUserId === actor.userId ||
          (actor.employeeId && options.meeting.internalEmployeeIds.includes(actor.employeeId) && requiredPermission === "meetings.view"))
      ) {
        return;
      }
    }

    await ConferencingAuditService.log({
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

    throw new VideoConferenceError(
      "RBAC_PERMISSION_DENIED",
      `You do not have permission (${requiredPermission}) to perform this video conferencing action.`,
      403,
      { details: { requiredPermission, explicitlyDenied } },
    );
  }

  static sanitizeMeetingForViewer<T extends CanonicalVideoMeetingRecord>(
    meeting: T,
    actor: ConferencingActorContext,
  ): T {
    const isHostOrManager =
      actor.isSuperAdmin ||
      actor.isTenantAdmin ||
      meeting.createdByUserId === actor.userId ||
      meeting.hostUserId === actor.userId ||
      this.hasPermission(actor, "meetings.manage_all");

    if (isHostOrManager) return meeting;
    // Strip hostUrl from non-host / non-manager viewers
    return {
      ...meeting,
      hostUrl: null,
    };
  }
}
