import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { MediaService } from "../services/media/media.service";
import { ChatService } from "../services/chat.service";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB (FIX-080: aligned with validator cap)
});

export const mediaRouter = Router();

// P1-TENANT-002: Enforce request-scoped TenantContext (preserving Super Admin platform media access)
mediaRouter.use(requireAuth, (req: any, res, next) => {
  const isPlatformSuper = Boolean(
    req.user?.roles?.includes("super_admin") && !req.user?.isImpersonating
  );
  if (isPlatformSuper && !req.user?.tenantId && !req.query?.tenantId) {
    return next();
  }
  return resolveTenantContext(req, res, next);
});

const RESTRICTED_PUBLIC_UPLOAD_PREFIXES = [
  "system/branding",
  "branding",
  "platform/branding",
  "platform/broadcasts",
  "addons",
  "award-types",
  "media/icons",
  "media/screens",
];

/**
 * POST /api/v1/media/upload
 * Multipart upload to the Media Library (supports folder, tags)
 * Returns mediaId, url, dimensions, checksum
 */
mediaRouter.post(
  "/upload",
  requireAuth,
  upload.single("file"),
  async (req: any, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: "No file uploaded in 'file' field" });
      }

      const rawFolder = typeof req.body.folder === "string" ? req.body.folder : "tenant/documents";
      if (rawFolder.includes("..") || rawFolder.includes("\0")) {
        return res.status(400).json({
          error: "Invalid upload folder path.",
          code: "INVALID_UPLOAD_FOLDER",
        });
      }
      const normalizedFolder = rawFolder
        .replace(/\\/g, "/")
        .trim()
        .replace(/^\/+/, "")
        .replace(/\/{2,}/g, "/");
      const folder = normalizedFolder || "tenant/documents";
      const lowerFolder = folder.toLowerCase();
      const tags = req.body.tags ? (typeof req.body.tags === "string" ? req.body.tags.split(",") : req.body.tags) : ["document"];
      const isSuper = Boolean(req.user?.roles?.includes("super_admin"));

      // P1-API-003 (GAP-VAL-015, GAP-DB-API-011): Restrict all public unauthenticated prefix uploads to super_admin only
      const hitsRestrictedPublicPrefix = RESTRICTED_PUBLIC_UPLOAD_PREFIXES.some(
        (prefix) => lowerFolder === prefix || lowerFolder.startsWith(`${prefix}/`)
      );
      if (hitsRestrictedPublicPrefix && !isSuper) {
        return res.status(403).json({
          error: "Forbidden: Public platform directory uploads are restricted to Super Administrators.",
          code: "PUBLIC_FOLDER_UPLOAD_RESTRICTED",
        });
      }

      let tenantId: string | null = null;

      if (isSuper) {
        tenantId = req.body.tenantId ? String(req.body.tenantId) : null;
      } else {
        tenantId = req.user?.tenantId || null;
        if (!tenantId) {
          return res.status(403).json({ error: "Tenant context required for media upload" });
        }
      }

      const mediaFile = await MediaService.uploadMedia(file.buffer, file.originalname, {
        folder,
        tags,
        tenantId,
        uploadedBy: req.user?.userId || req.user?.id,
        allowSvg: false,
      });

      return res.status(201).json(mediaFile);
    } catch (err: any) {
      console.error("[Media Upload Error]:", err);
      return res.status(400).json({ error: err.message || "Failed to upload file" });
    }
  }
);

/**
 * GET /api/v1/media
 * Retrieve media library assets with their usage relations.
 * Platform users get platform media by default (tenantId = null), or filtered tenant media if specified.
 * Tenant users strictly receive their own tenant media (query tenantId is ignored).
 */
mediaRouter.get("/", requireAuth, async (req: any, res) => {
  try {
    const isSuper = req.user?.roles?.includes("super_admin");
    let tenantId: string | null = null;

    if (isSuper) {
      tenantId = req.query.tenantId ? String(req.query.tenantId) : null;
    } else {
      tenantId = req.user?.tenantId || null;
      if (!tenantId) {
        return res.status(403).json({ error: "Tenant context required to list media" });
      }
    }

    const folder = req.query.folder ? String(req.query.folder) : undefined;
    const currentUserId = req.user?.userId || req.user?.id || "";

    const mediaList = await MediaService.listMedia({
      tenantId,
      folder,
    });

    // Never expose private chat attachments in generic workspace media listings unless uploaded by caller
    const filtered = mediaList.filter((file: any) => {
      const isChatFile =
        file.systemModule === "chat" ||
        String(file.folder || "").toLowerCase().includes("communication");
      if (!isChatFile) return true;
      return file.uploadedBy === currentUserId;
    });

    return res.json(filtered);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list media" });
  }
});

/**
 * GET /api/v1/media/:id
 * Retrieve a single media file record with usages.
 * Enforces strict tenant authorization (Tenant A cannot access Tenant B or Platform media)
 * and thread participant / FileAcl authorization for chat attachments.
 */
mediaRouter.get("/:id", requireAuth, async (req: any, res) => {
  try {
    const id = req.params.id;
    const isSuper = req.user?.roles?.includes("super_admin");
    const userTenantId = req.user?.tenantId || null;
    const currentUserId = req.user?.userId || req.user?.id || "";

    const file: any = await MediaService.getMedia(id);
    if (!file) {
      return res.status(404).json({ error: "Media file not found" });
    }

    if (!isSuper) {
      if (file.tenantId === null) {
        return res.status(403).json({ error: "Forbidden: Access denied to platform media" });
      }
      if (file.tenantId !== userTenantId) {
        return res.status(403).json({ error: "Forbidden: Access denied to media from another workspace" });
      }
    }

    const isChatFile =
      file.systemModule === "chat" ||
      String(file.folder || "").toLowerCase().includes("communication");
    if (isChatFile) {
      const chatAllowed = await ChatService.authorizeChatMediaAccess({
        mediaFile: file,
        tenantId: file.tenantId || userTenantId || "",
        userId: currentUserId,
        roles: req.user?.roles || [],
      });
      if (!chatAllowed) {
        return res.status(403).json({
          error: "Forbidden: You are not authorized to access this chat attachment.",
          code: "UNAUTHORIZED_CHAT_MEDIA_ACCESS",
        });
      }
    }

    return res.json(file);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to get media" });
  }
});

/**
 * DELETE /api/v1/media/:id
 * Delete media file. If used in settings/branding, blocks deletion with 409 Conflict
 * unless ?force=true is supplied.
 */
mediaRouter.delete("/:id", requireAuth, async (req: any, res) => {
  try {
    const id = req.params.id;
    const force = req.query.force === "true" || req.query.force === "1";
    const isSuper = req.user?.roles?.includes("super_admin");
    const requestedByTenantId = isSuper ? null : req.user?.tenantId;
    const currentUserId = req.user?.userId || req.user?.id || "";

    const existingFile: any = await MediaService.getMedia(id);
    // P1-RBAC-011: Verify tenant ownership BEFORE inspecting systemModule/role to eliminate cross-tenant existence oracles
    if (!isSuper && (!existingFile || existingFile.tenantId !== requestedByTenantId)) {
      return res.status(404).json({ error: "Media file not found" });
    }
    if (existingFile) {
      const folderLower = String(existingFile.folder || "").toLowerCase();
      const isChatFile =
        existingFile.systemModule === "chat" ||
        folderLower.includes("communication");
      const isAdmin =
        Boolean(isSuper) ||
        req.user?.roles?.some((r: any) => {
          const roleName = typeof r === "string" ? r : r?.role;
          const roleTenant = typeof r === "string" ? undefined : r?.tenantId;
          return (
            (!roleTenant || roleTenant === requestedByTenantId) &&
            ["super_admin", "tenant_admin", "workspace_admin", "hr_admin", "admin"].includes(String(roleName))
          );
        });
      if (!isAdmin && existingFile.uploadedBy !== currentUserId) {
        return res.status(403).json({
          error: isChatFile
            ? "Forbidden: Only the uploader or workspace administrator can delete this chat attachment."
            : "Forbidden: Only the uploader or an administrator can delete this media asset.",
          code: isChatFile ? "UNAUTHORIZED_CHAT_MEDIA_DELETE" : "UNAUTHORIZED_MEDIA_DELETE",
        });
      }
    }

    const result = await MediaService.deleteMedia(id, {
      force,
      isSuper,
      requestedByTenantId,
    });
    return res.json(result);
  } catch (err: any) {
    if (err.code === "MEDIA_IN_USE" || err.status === 409) {
      return res.status(409).json({
        error: "MEDIA_IN_USE",
        message: err.message,
        usages: err.usages,
      });
    }
    return res.status(err.status || 400).json({ error: err.message || "Failed to delete media" });
  }
});
