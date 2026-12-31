import path from "path";
import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../lib/jwt";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { ChatService } from "../services/chat.service";
import {
  isTokenRevokedInSecurityCache,
  revokeTokenInSecurityCache,
} from "../lib/security-cache";
import { resolveAggregatedMultiRoleAssignment } from "../services/rbac/role-templates.service";
import {
  resolveEffectivePermissions,
  isEffectivePermissionGranted,
} from "../lib/permission-matcher";
import { AuditService } from "../services/audit.service";

function emitUploadSecurityAudit(req: Request, params: {
  tenantId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: "PATH_TRAVERSAL_BLOCKED" | "UNAUTHORIZED_ASSET_ACCESS";
  entityType: string;
  entityId: string;
  metadata?: Record<string, any>;
}): void {
  if (typeof (AuditService as any)?.logSecurityEvent !== "function") return;
  const fwd =
    typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : "";
  void (AuditService as any)
    .logSecurityEvent({
      ...params,
      category: "security_failure",
      outcome: "DENIED",
      severity: "high",
      ipAddress: fwd || req.ip || req.socket?.remoteAddress || null,
      userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : null,
    })
    .catch(() => {});
}

const PUBLIC_UPLOAD_PREFIXES = [
  "system/branding/",
  "branding/",
  "platform/branding/",
  "platform/broadcasts/",
  "workspace/branding/",
  "avatars/",
  "addons/",
  "media/icons/",
  "media/screens/",
  "award-types/",
];

// Folders / categories that contain confidential PII or employee documents
const SENSITIVE_DOCUMENT_FOLDERS = [
  "documents",
  "employee",
  "employees",
  "contracts",
  "medical",
  "disciplinary",
  "salary_slip",
  "payslips",
  "passport",
  "national_id",
  "statutory",
  "private",
  "identity",
  "leave-attachments",
];

/**
 * Checks whether a requested relative upload path falls into the strictly allowed public asset categories
 * (system & tenant branding logos, favicons, marketplace icons, screenshots).
 * PENTEST-004: Rejects any path containing sensitive document segments and anchors nested branding paths
 * strictly to `<tenantId>/branding/...` or `<tenantId>/Certificates/Branding/...` so private files cannot
 * bypass authentication by embedding `/branding/` or `/award-types/` inside a confidential path.
 */
export function isPublicUploadPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const lower = normalized.toLowerCase();

  // Never allow any path touching confidential/private/chat/employee folders to bypass authentication
  if (
    SENSITIVE_DOCUMENT_FOLDERS.some(
      (f) => lower === f || lower.startsWith(`${f}/`) || lower.includes(`/${f}/`)
    ) ||
    lower.includes("chat/") ||
    lower.includes("communication/")
  ) {
    return false;
  }

  if (PUBLIC_UPLOAD_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return true;
  }

  // Allow strictly anchored 1-segment tenant public branding/award paths:
  // `<tenantId>/branding/<file>`, `<tenantId>/award-types/<file>`, `<tenantId>/Certificates/Branding/<file>`
  return (
    /^[a-zA-Z0-9_-]+\/(?:branding|award-types)\/[^/]+$/.test(normalized) ||
    /^[a-zA-Z0-9_-]+\/Certificates\/Branding\/[^/]+$/.test(normalized)
  );
}

/**
 * Security triage middleware guarding `/uploads` static file mounts.
 * Rejects unauthenticated access to non-public / sensitive directories (e.g., documents, private, contracts, payroll).
 * Enforces cross-tenant authorization checks via database metadata.
 * TASK-P1-03: Enforces employee-level authorization (BOLA protection) on confidential documents.
 */
export async function uploadsSecurityMiddleware(req: Request, res: Response, next: NextFunction) {
  const rawOriginal = req.originalUrl || req.url || req.path || "";
  const rawPath = req.path || "";

  // PENTEST-004: Multi-pass URL decoding to block encoded traversal (%2e%2e, %252e%252e, %5c, null bytes)
  let decoded = rawPath;
  for (let i = 0; i < 3; i++) {
    try {
      const nextDecoded = decodeURIComponent(decoded);
      if (nextDecoded === decoded) break;
      decoded = nextDecoded;
    } catch {
      return res.status(400).json({ error: "Invalid path: Malformed URL encoding.", code: "INVALID_PATH_ENCODING" });
    }
  }

  if (
    rawOriginal.toLowerCase().includes("%2e") ||
    rawOriginal.toLowerCase().includes("%5c") ||
    rawOriginal.includes("\0") ||
    decoded.includes("\0") ||
    decoded.includes("..") ||
    decoded.includes("\\")
  ) {
    emitUploadSecurityAudit(req, {
      tenantId: null,
      action: "PATH_TRAVERSAL_BLOCKED",
      entityType: "Upload",
      entityId: rawPath.slice(0, 64) || "traversal",
      metadata: { rawPath: rawPath.slice(0, 200), method: req.method },
    });
    return res.status(400).json({ error: "Invalid path: Path traversal detected.", code: "PATH_TRAVERSAL_BLOCKED" });
  }

  const normalizedPath = path.posix.normalize(decoded);
  if (normalizedPath.includes("..")) {
    emitUploadSecurityAudit(req, {
      tenantId: null,
      action: "PATH_TRAVERSAL_BLOCKED",
      entityType: "Upload",
      entityId: rawPath.slice(0, 64) || "traversal",
      metadata: { rawPath: rawPath.slice(0, 200), method: req.method },
    });
    return res.status(400).json({ error: "Invalid path: Path traversal detected.", code: "PATH_TRAVERSAL_BLOCKED" });
  }

  const subPath = normalizedPath.replace(/^\/+/, "");
  const lowerSubPath = subPath.toLowerCase();
  const isActiveMarkupAsset =
    lowerSubPath.endsWith(".svg") ||
    lowerSubPath.endsWith(".svgz") ||
    lowerSubPath.endsWith(".html") ||
    lowerSubPath.endsWith(".htm") ||
    lowerSubPath.endsWith(".xhtml") ||
    lowerSubPath.endsWith(".xml");

  if (isActiveMarkupAsset) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader("Content-Disposition", "attachment");
  }

  // Public assets pass through directly to express.static
  if (isPublicUploadPath(subPath)) {
    return next();
  }

  // Extract authentication token from Authorization header, query parameter, or cookie
  let token: string | undefined;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  } else if (req.query?.token && typeof req.query.token === "string") {
    token = req.query.token;
  } else if ((req as any).cookies?.hrms_auth_token) {
    token = (req as any).cookies.hrms_auth_token;
  } else if ((req as any).cookies?.auth_token) {
    token = (req as any).cookies.auth_token;
  } else if ((req as any).cookies?.token) {
    token = (req as any).cookies.token;
  } else if (req.headers.cookie) {
    const rawCookies = req.headers.cookie;
    const match = rawCookies.match(/(?:^|;\s*)(?:hrms_auth_token|auth_token|token)=([^;]+)/);
    if (match) {
      try {
        token = decodeURIComponent(match[1]);
      } catch {
        token = match[1];
      }
    }
  }

  if (!token) {
    return res.status(401).json({
      error: "Authentication required to access private document assets.",
      code: "UPLOAD_AUTH_REQUIRED",
    });
  }

  try {
    const decoded = verifyToken(token);
    if ((decoded as any).mfaPending) {
      return res.status(401).json({
        error: "Two-factor verification required before accessing workspace files.",
        code: "MFA_PENDING",
      });
    }
    const userId = decoded.userId || (decoded as any).id;
    const db = rawPrisma || proxiedPrisma;

    // P1-TENANT-007: Enforce strict session revocation, deletion, ownership & expiry validation
    const sessionId = (decoded as any).sessionId ? String((decoded as any).sessionId) : "";
    if (!sessionId) {
      return res.status(401).json({
        error: "Unauthorized: Active session required.",
        code: "SESSION_REQUIRED",
      });
    }

    if (await isTokenRevokedInSecurityCache(sessionId, (decoded as any).tenantId)) {
      return res.status(401).json({
        error: "Session has been revoked.",
        code: "SESSION_REVOKED",
      });
    }

    const devSession = await db.deviceSession
      .findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          userId: true,
          tenantId: true,
          revoked: true,
          revokedAt: true,
          expiresAt: true,
        },
      })
      .catch(() => null);

    if (
      !devSession ||
      devSession.revoked ||
      devSession.revokedAt ||
      devSession.userId !== userId ||
      (devSession.expiresAt && new Date(devSession.expiresAt).getTime() < Date.now())
    ) {
      if (devSession?.revoked || devSession?.revokedAt) {
        void revokeTokenInSecurityCache(sessionId, 3600, devSession.tenantId).catch(() => {});
      }
      return res.status(401).json({
        error: "Session has been revoked or expired.",
        code: "SESSION_REVOKED",
      });
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      include: { profile: true, roles: true },
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid or expired user session." });
    }

    const userTenantId = user.profile?.tenantId || (decoded as any).tenantId || null;
    const isSuper = user.roles.some((r) => r.role === "super_admin");
    const isHrOrAdmin =
      isSuper ||
      user.roles.some(
        (r) =>
          (!r.tenantId || r.tenantId === userTenantId) &&
          ["admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager", "Workspace Admin"].includes(r.role)
      );

    // Query database for media file ownership
    const mediaFile = await db.mediaFile.findFirst({
      where: {
        OR: [
          { filePath: subPath },
          { url: `/uploads/${subPath}` },
        ],
        deletedAt: null,
      },
    });

    if (mediaFile) {
      // 1. Cross-Tenant & Platform Isolation Guard
      if (!isSuper) {
        if (!mediaFile.tenantId && !mediaFile.isPublic) {
          emitUploadSecurityAudit(req, {
            tenantId: userTenantId,
            actorId: user.id,
            actorEmail: user.email,
            action: "UNAUTHORIZED_ASSET_ACCESS",
            entityType: "MediaFile",
            entityId: mediaFile.id || subPath.slice(0, 64),
            metadata: { code: "FORBIDDEN_PLATFORM_ASSET", path: subPath.slice(0, 200) },
          });
          return res.status(403).json({
            error: "Forbidden: Access denied to private platform asset.",
            code: "FORBIDDEN_PLATFORM_ASSET",
          });
        }
        if (mediaFile.tenantId && mediaFile.tenantId !== userTenantId) {
          emitUploadSecurityAudit(req, {
            tenantId: userTenantId || mediaFile.tenantId,
            actorId: user.id,
            actorEmail: user.email,
            action: "UNAUTHORIZED_ASSET_ACCESS",
            entityType: "MediaFile",
            entityId: mediaFile.id || subPath.slice(0, 64),
            metadata: {
              code: "FORBIDDEN_WORKSPACE_ASSET",
              targetTenantId: mediaFile.tenantId,
              path: subPath.slice(0, 200),
            },
          });
          return res.status(403).json({
            error: "Forbidden: Access denied to private asset belonging to another workspace.",
            code: "FORBIDDEN_WORKSPACE_ASSET",
          });
        }
      }

      // 2. Chat Attachment Strict Participant & FileAcl Authorization (even HR/Admins cannot read private 1:1 DM files)
      const folderLower = (mediaFile.folder || "").toLowerCase();
      const pathLower = subPath.toLowerCase();
      const isChatMedia =
        (mediaFile as any).systemModule === "chat" ||
        folderLower.includes("communication") ||
        folderLower.includes("organization chat") ||
        pathLower.includes("communication/") ||
        pathLower.includes("chat/");

      if (isChatMedia) {
        const roleNames = user.roles.map((r) => r.role);
        const chatAllowed = await ChatService.authorizeChatMediaAccess({
          mediaFile,
          tenantId: mediaFile.tenantId || userTenantId || "",
          userId: user.id,
          roles: roleNames,
        });
        if (!chatAllowed) {
          emitUploadSecurityAudit(req, {
            tenantId: mediaFile.tenantId || userTenantId,
            actorId: user.id,
            actorEmail: user.email,
            action: "UNAUTHORIZED_ASSET_ACCESS",
            entityType: "MediaFile",
            entityId: mediaFile.id || subPath.slice(0, 64),
            metadata: { code: "UNAUTHORIZED_CHAT_MEDIA_ACCESS", path: subPath.slice(0, 200) },
          });
          return res.status(403).json({
            error: "Forbidden: You are not authorized to access this chat attachment.",
            code: "UNAUTHORIZED_CHAT_MEDIA_ACCESS",
          });
        }
      }

      // 3. TASK-P1-03: Object-Level Authorization (BOLA Guard) for Confidential Documents
      const isConfidential = SENSITIVE_DOCUMENT_FOLDERS.some(
        (f) => folderLower.includes(f) || pathLower.includes(f)
      );

      if (isConfidential && !isSuper && !isHrOrAdmin) {
        // P1-TENANT-007: Strictly scope employee lookup to caller's verified tenant
        const employee = userTenantId
          ? await db.employee
              .findFirst({
                where: { userId: user.id, tenantId: userTenantId },
                select: { id: true },
              })
              .catch(() => null)
          : null;

        const isOwner =
          mediaFile.uploadedBy === user.id ||
          (employee && mediaFile.uploadedBy === employee.id) ||
          (employee && (pathLower.includes(employee.id.toLowerCase()) || folderLower.includes(employee.id.toLowerCase())));

        // P1-TENANT-007: Resolve permissions authoritatively from DB rather than trusting raw JWT claims
        let hasDocPermission = false;
        if (userTenantId) {
          try {
            const [aggregatedRoles, overrides] = await Promise.all([
              resolveAggregatedMultiRoleAssignment(db, userTenantId, user.id),
              db.userPermissionOverride
                ? db.userPermissionOverride
                    .findMany({
                      where: { userId: user.id, tenantId: userTenantId },
                      include: { permission: { select: { code: true } } },
                    })
                    .catch(() => [])
                : Promise.resolve([]),
            ]);
            const eff = resolveEffectivePermissions({
              rolePermissions: aggregatedRoles.permissionCodes,
              roleScopes: aggregatedRoles.permissionScopes,
              overrides: (overrides || []).map((ov: any) => ({
                code: ov.permission?.code || "",
                effect: ov.effect,
                scope: ov.scope,
                expiresAt: ov.expiresAt,
              })),
            });
            hasDocPermission =
              isEffectivePermissionGranted("hrm.documents.view_all", eff.grantedPermissions, eff.deniedPermissions) ||
              isEffectivePermissionGranted("hrm.employees.view", eff.grantedPermissions, eff.deniedPermissions);
          } catch {
            hasDocPermission = false;
          }
        }

        let isSubordinateLeaveAttachment = false;
        if (!isOwner && !hasDocPermission && employee && userTenantId) {
          const [linkedLeave, linkedEncashment] = await Promise.all([
            db.leaveRequest
              .findFirst({
                where: {
                  tenantId: userTenantId,
                  attachmentUrl: { contains: subPath },
                  OR: [
                    { employeeId: employee.id },
                    { employee: { managerId: employee.id } },
                  ],
                },
                select: { id: true },
              })
              .catch(() => null),
            db.leaveEncashmentRequest
              .findFirst({
                where: {
                  tenantId: userTenantId,
                  supportingDocUrl: { contains: subPath },
                  OR: [
                    { employeeId: employee.id },
                    { employee: { managerId: employee.id } },
                  ],
                },
                select: { id: true },
              })
              .catch(() => null),
          ]);
          isSubordinateLeaveAttachment = Boolean(linkedLeave || linkedEncashment);
        }

        if (!isOwner && !hasDocPermission && !isSubordinateLeaveAttachment) {
          emitUploadSecurityAudit(req, {
            tenantId: mediaFile.tenantId || userTenantId,
            actorId: user.id,
            actorEmail: user.email,
            action: "UNAUTHORIZED_ASSET_ACCESS",
            entityType: "MediaFile",
            entityId: mediaFile.id || subPath.slice(0, 64),
            metadata: { code: "UNAUTHORIZED_DOCUMENT_ACCESS", path: subPath.slice(0, 200) },
          });
          return res.status(403).json({
            error: "Forbidden: You are not authorized to view this confidential document.",
            code: "UNAUTHORIZED_DOCUMENT_ACCESS",
          });
        }
      }
    } else {
      const pathLower = subPath.toLowerCase();
      if (pathLower.includes("communication/") || pathLower.includes("chat/")) {
        return res.status(404).json({ error: "Requested chat attachment not found or access denied." });
      }
      // If file exists on disk without MediaFile metadata, require Super Admin or matching tenant prefix for HR/Admin
      if (!isSuper) {
        const prefixMatchesTenant =
          Boolean(userTenantId) &&
          (pathLower.startsWith(`${String(userTenantId).toLowerCase()}/`) ||
            pathLower.startsWith(`tenant/${String(userTenantId).toLowerCase()}/`) ||
            pathLower.startsWith(`private/bug-reports/${String(userTenantId).toLowerCase()}/`));
        if (!isHrOrAdmin || !prefixMatchesTenant) {
          return res.status(404).json({ error: "Requested asset not found or access denied." });
        }
      }
    }

    // P1-TENANT-006: Pass verified tenantId downstream to `/uploads` PostgreSQL blob fallback
    (req as any).verifiedUploadTenantId = mediaFile
      ? mediaFile.tenantId
      : isSuper
        ? undefined
        : userTenantId;

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox"
    );
    res.setHeader("Cache-Control", "private, max-age=300");

    return next();
  } catch (_err: any) {
    return res.status(401).json({ error: "Invalid or expired authorization token." });
  }
}
