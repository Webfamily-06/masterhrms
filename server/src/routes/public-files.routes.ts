import { Router, Request, Response } from "express";
import { FileAclService } from "../services/files/file-acl.service";
import { StorageProviderFactory } from "../services/storage/storage-provider.factory";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import {
  authCredentialRateLimiter,
  publicApiRateLimiter,
} from "../middleware/security-hardening.middleware";

const prisma = rawPrisma || proxiedPrisma;

export const publicFilesRouter = Router();

// P1-API-005: Rate-limit all public file link / asset endpoints
publicFilesRouter.use(publicApiRateLimiter);

function extractShareHeaderPassword(req: Request): string | undefined {
  const raw = req.headers["x-share-password"];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === "string" && val.trim() ? val.trim() : undefined;
}

/**
 * GET /api/v1/public/files/link/:token
 * Public endpoint to fetch file info for an unguessable token.
 * Safe from leaking private file existence; returns 404 on invalid or expired tokens.
 * P1-API-005: Never accepts `?password=` in URL query strings (use POST /verify or X-Share-Password header).
 */
publicFilesRouter.get("/link/:token", async (req: Request, res: Response) => {
  try {
    if (req.query.password !== undefined) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      return res.status(400).json({
        error:
          "Passing share link passwords in URL query strings is forbidden. Use POST /verify or the X-Share-Password header.",
        code: "QUERY_PASSWORD_FORBIDDEN",
      });
    }

    const { token } = req.params;
    const password = extractShareHeaderPassword(req);

    const result = await FileAclService.verifyPublicLink({
      token,
      password,
    });

    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.json({
      file: result.file || null,
      allowDownload: result.allowDownload,
      requiresPassword: result.requiresPassword,
      isPasswordValid: result.isPasswordValid,
    });
  } catch (err: any) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.status(err.status || 404).json({ error: err.message || "Link not found or expired." });
  }
});

/**
 * POST /api/v1/public/files/link/:token/verify
 * Public endpoint to verify a password-protected link.
 */
publicFilesRouter.post("/link/:token/verify", ...authCredentialRateLimiter, async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const bodyPassword = typeof req.body?.password === "string" ? req.body.password : undefined;
    const password = bodyPassword || extractShareHeaderPassword(req);

    if (!password || !password.trim()) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      return res.status(400).json({ error: "Password is required." });
    }

    const result = await FileAclService.verifyPublicLink({
      token,
      password,
    });

    if (result.requiresPassword && !result.isPasswordValid) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      return res.status(401).json({ error: "Invalid password." });
    }

    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.json({
      success: true,
      file: result.file,
      allowDownload: result.allowDownload,
    });
  } catch (err: any) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.status(err.status || 401).json({ error: err.message || "Invalid password." });
  }
});

async function handlePublicLinkDownload(req: Request, res: Response) {
  try {
    if (req.query.password !== undefined) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      return res.status(400).json({
        error:
          "Passing share link passwords in URL query strings is forbidden. Submit password via POST body or X-Share-Password header.",
        code: "QUERY_PASSWORD_FORBIDDEN",
      });
    }

    const { token } = req.params;
    const bodyPassword = typeof req.body?.password === "string" ? req.body.password : undefined;
    const password = bodyPassword || extractShareHeaderPassword(req);

    const result = await FileAclService.verifyPublicLink({
      token,
      password,
    });

    if (result.requiresPassword && !result.isPasswordValid) {
      return res.status(401).json({ error: "Password required to download this file." });
    }

    if (!result.file) {
      return res.status(404).json({ error: "File not found or access denied." });
    }

    if (!result.allowDownload) {
      return res.status(403).json({ error: "Download is not permitted for this link." });
    }

    // Fetch storage key
    const file = await prisma.mediaFile.findUnique({
      where: { id: result.file.id },
      include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found." });
    }

    const latestVersion = file.versions?.[0];
    const storageKey = latestVersion?.storageKey || file.filePath;
    const isLegacyLocal = String(file.storageDisk || "").toUpperCase() === "LOCAL";
    const storageProvider = isLegacyLocal
      ? StorageProviderFactory.getLocalProvider()
      : await StorageProviderFactory.getProviderForTenant(file.tenantId || null);

    // Short-lived 60-second signed URL for public link download
    const signedUrl = await storageProvider.getSignedDownloadUrl(
      storageKey,
      file.fileName,
      60
    );

    // Audit public link download
    if (file.tenantId) {
      await prisma.fileActivity.create({
        data: {
          fileId: file.id,
          tenantId: file.tenantId,
          actorId: "anonymous_public",
          action: "PUBLIC_LINK_DOWNLOAD",
          metaJson: { fileName: file.fileName, ip: req.ip },
        },
      });
    }

    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.json({
      downloadUrl: signedUrl,
      fileName: file.fileName,
      expiresInSeconds: 60,
    });
  } catch (err: any) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    return res.status(err.status || 404).json({ error: err.message || "Download failed." });
  }
}

/**
 * POST /api/v1/public/files/link/:token/download
 * GET /api/v1/public/files/link/:token/download
 * Generates an authorized, short-lived signed download URL for public visitors.
 */
publicFilesRouter.post("/link/:token/download", ...authCredentialRateLimiter, handlePublicLinkDownload);
publicFilesRouter.get("/link/:token/download", ...authCredentialRateLimiter, handlePublicLinkDownload);

/**
 * GET /api/v1/public/files/assets/:id
 * Direct CDN-safe endpoint to serve publicly flagged assets (logos, branding, job assets).
 * Strictly forbids access to private files (contracts, resumes, payroll, KYC).
 */
publicFilesRouter.get("/assets/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const file = await prisma.mediaFile.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } },
    });

    if (!file || file.deletedAt || file.status === "TRASHED") {
      return res.status(404).json({ error: "Asset not found." });
    }

    const scanStatus = String(file.scanStatus || "CLEAN").toUpperCase();
    if (scanStatus === "QUARANTINED" || scanStatus === "INFECTED" || scanStatus === "BLOCKED") {
      return res.status(403).json({
        error: "Forbidden: This asset is unavailable.",
      });
    }

    // Strict public check: require explicit isPublic flag (never infer publicity from tags or folder strings)
    if (file.isPublic !== true) {
      return res.status(403).json({
        error: "Forbidden: This asset is private and requires an authenticated session.",
      });
    }

    const latestVersion = file.versions?.[0];
    const storageKey = latestVersion?.storageKey || file.filePath;
    const isLegacyLocal = String(file.storageDisk || "").toUpperCase() === "LOCAL";
    const storageProvider = isLegacyLocal
      ? StorageProviderFactory.getLocalProvider()
      : await StorageProviderFactory.getProviderForTenant(file.tenantId || null);

    const signedUrl = await storageProvider.getSignedPreviewUrl(storageKey, file.mimeType, 3600);

    // Cache header for public CDN
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    return res.json({
      id: file.id,
      fileName: file.fileName,
      mimeType: file.mimeType,
      isPublic: true,
      url: signedUrl,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to serve asset." });
  }
});

