/**
 * MASTERHRMS — Phase F6 WebDAV Gateway & Token Routes
 *
 * Implements RFC 4918 read-only gateway on /webdav/*:
 * - OPTIONS, PROPFIND, GET, HEAD
 * - Rejects all write methods with 405 Method Not Allowed
 * - HTTP Basic Auth / Bearer Token resolution with rawPrisma + AsyncLocalStorage tenant binding
 * - Strictly enforces FileAclService permissions & returns 404 on missing path segments
 */

import crypto from "crypto";
import path from "path";
import { Router, Request, Response, NextFunction } from "express";
import { WebdavService } from "../services/webdav/webdav.service";
import { DocumentPreviewService } from "../services/files/document-preview.service";
import { FileAclService } from "../services/files/file-acl.service";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { tenantStorage, TenantContext } from "../context/tenant-context";
import { TenantConnectionManager } from "../services/tenant-connection-manager.service";

const db = rawPrisma || proxiedPrisma;
export const webdavRouter = Router();

const WEBDAV_MAX_PROPFIND_ITEMS = 500;
const WEBDAV_DEFAULT_PROPFIND_ITEMS = 200;
const WEBDAV_ACTIVE_MARKUP_EXTENSIONS = new Set([".html", ".htm", ".svg", ".xml", ".xhtml", ".mhtml"]);
const WEBDAV_ACTIVE_MARKUP_MIME_RE = /(?:text\/html|image\/svg\+xml|application\/xhtml\+xml|application\/xml|text\/xml)/i;

interface WebdavPrincipalContext {
  tenantId: string;
  userId: string;
  isSuper: boolean;
  userRoles: string[];
  userPermissions: string[];
  tokenRecord: any;
  tenantContext: TenantContext;
}

/**
 * Verifies a WebDAV token strictly via rawPrisma so authentication never crashes
 * with TENANT_CONTEXT_REQUIRED before AsyncLocalStorage tenant binding is established.
 */
async function verifyWebdavTokenRaw(tokenString: string) {
  if (!tokenString) return null;
  const cleanToken = tokenString.trim();
  if (!cleanToken) return null;

  const hash = crypto.createHash("sha256").update(cleanToken).digest("hex");
  const webdavTokenModel = (db as any)?.webdavToken;
  if (!webdavTokenModel || typeof webdavTokenModel.findFirst !== "function") {
    return WebdavService.verifyToken(cleanToken);
  }

  const record = await webdavTokenModel.findFirst({
    where: {
      tokenHash: hash,
      isRevoked: false,
    },
  });

  if (!record) return null;
  if (record.expiresAt && new Date(record.expiresAt) < new Date()) {
    return null;
  }

  await webdavTokenModel
    .update({
      where: { id: record.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return record;
}

async function resolveWebdavTenantContext(
  tenantId: string,
  userId: string,
  roles: string[]
): Promise<TenantContext> {
  try {
    const connectionManager = TenantConnectionManager.getInstance();
    const { client, strategy, status } = await connectionManager.getClientForTenant(tenantId);
    return {
      tenantId,
      userId,
      roles,
      status,
      tenancyStrategy: strategy,
      db: client,
    };
  } catch {
    return {
      tenantId,
      userId,
      roles,
      status: "ACTIVE",
      tenancyStrategy: "SHARED_SCHEMA",
      db: db as any,
    };
  }
}

async function resolveWebdavPrincipal(tenantId: string, userId: string): Promise<{
  isSuper: boolean;
  userRoles: string[];
  userPermissions: string[];
}> {
  const [userRolesRows, assignment] = await Promise.all([
    // @bounded-exception: internal-service-helper — Internal FN resolveWebdavPrincipal (userRole) requires complete scoped set for transactional/business integrity
    db.userRole.findMany({
      where: {
        userId,
        OR: [{ tenantId }, { role: "super_admin" }],
      },
      select: { role: true },
    }),
    db.userRoleAssignment.findUnique({
      where: { userId_tenantId: { userId, tenantId } },
      include: {
        role: {
          include: {
            permissions: { include: { permission: { select: { code: true } } } },
          },
        },
      },
    }),
  ]);

  const roles = userRolesRows.map((r) => String(r.role));
  const isSuper = roles.includes("super_admin");
  const wsRoleName = String(assignment?.role?.name || "").toLowerCase().trim();
  if (assignment?.role?.isActive && ["workspace admin", "tenant admin", "administrator", "owner"].includes(wsRoleName)) {
    if (!roles.includes("tenant_admin")) roles.push("tenant_admin");
    if (!roles.includes("admin")) roles.push("admin");
  }

  const userPermissions =
    assignment?.role?.isActive && Array.isArray(assignment.role.permissions)
      ? assignment.role.permissions.map((rp: any) => String(rp.permission?.code || "")).filter(Boolean)
      : [];

  return { isSuper, userRoles: roles, userPermissions };
}

/**
 * Authentication middleware for WebDAV endpoints.
 * Verifies token via rawPrisma and executes downstream handlers inside tenantStorage.run(...).
 */
async function requireWebdavAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.setHeader("WWW-Authenticate", 'Basic realm="MASTERHRMS WebDAV"');
      return res.status(401).send("Authentication required for WebDAV gateway.");
    }

    let tokenString = "";
    if (authHeader.startsWith("Bearer ")) {
      tokenString = authHeader.slice(7).trim();
    } else if (authHeader.startsWith("Basic ")) {
      const credentials = Buffer.from(authHeader.slice(6), "base64").toString("utf-8");
      // Format is username:password. The WebDAV token can be passed as password or username.
      const parts = credentials.split(":");
      tokenString = parts[1] || parts[0];
    }

    const tokenRecord = await verifyWebdavTokenRaw(tokenString);
    if (!tokenRecord || !tokenRecord.tenantId || !tokenRecord.userId) {
      res.setHeader("WWW-Authenticate", 'Basic realm="MASTERHRMS WebDAV"');
      return res.status(401).send("Invalid or expired WebDAV token.");
    }

    const principal = await resolveWebdavPrincipal(tokenRecord.tenantId, tokenRecord.userId);
    const tenantContext = await resolveWebdavTenantContext(
      tokenRecord.tenantId,
      tokenRecord.userId,
      principal.userRoles
    );

    (req as any).tenantContext = tenantContext;
    (req as any).webdav = {
      tenantId: tokenRecord.tenantId,
      userId: tokenRecord.userId,
      isSuper: principal.isSuper,
      userRoles: principal.userRoles,
      userPermissions: principal.userPermissions,
      tokenRecord,
      tenantContext,
    } as WebdavPrincipalContext;

    return tenantStorage.run(tenantContext, () => {
      next();
    });
  } catch (err: any) {
    console.error("[WebDAV Auth Error]:", err);
    return res.status(500).send("WebDAV authentication error.");
  }
}

async function canReadNode(ctx: WebdavPrincipalContext, fileId: string): Promise<boolean> {
  try {
    await FileAclService.verifyPermission({
      fileId,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      isSuper: ctx.isSuper,
      userRoles: ctx.userRoles,
      userPermissions: ctx.userPermissions,
      action: "download",
    });
    return true;
  } catch {
    return false;
  }
}

// 1. Strict Read-Only Invariant: Block any mutation method
webdavRouter.all("*", (req: Request, res: Response, next: NextFunction) => {
  const writeMethods = ["PUT", "DELETE", "MKCOL", "MOVE", "COPY", "PROPPATCH", "LOCK", "UNLOCK", "POST", "PATCH"];
  if (writeMethods.includes(req.method.toUpperCase())) {
    res.setHeader("Allow", "OPTIONS, PROPFIND, GET, HEAD");
    return res.status(405).json({
      error: "Method Not Allowed",
      message: "MASTERHRMS WebDAV gateway is strictly read-only. Uploads, moves, and deletions must occur via the web application.",
    });
  }
  next();
});

// 2. OPTIONS handler
webdavRouter.options("*", (_req: Request, res: Response) => {
  res.setHeader("DAV", "1");
  res.setHeader("Allow", "OPTIONS, PROPFIND, GET, HEAD");
  res.setHeader("MS-Author-Via", "DAV");
  return res.status(200).end();
});

// 3. PROPFIND handler
webdavRouter.all("*", async (req: Request, res: Response, next: NextFunction) => {
  if (req.method.toUpperCase() !== "PROPFIND") {
    return next();
  }

  await requireWebdavAuth(req, res, async () => {
    try {
      const ctx = (req as any).webdav as WebdavPrincipalContext;
      const { tenantId } = ctx;
      const rawPath = req.path.replace(/^\/+/, "");
      const pathSegments = rawPath.split("/").filter(Boolean);

      let currentNode: any = null;
      let parentId: string | null = null;

      // Resolve path hierarchically — return 404 immediately on ANY missing path segment
      for (const segment of pathSegments) {
        let decoded: string;
        try {
          decoded = decodeURIComponent(segment);
        } catch {
          return res.status(400).send("Malformed WebDAV path encoding.");
        }
        const found = await db.mediaFile.findFirst({
          where: {
            tenantId,
            status: "ACTIVE",
            parentId,
            fileName: decoded,
          },
        });
        if (!found) {
          return res.status(404).send("Resource not found in WebDAV directory.");
        }
        currentNode = found;
        parentId = found.id;
      }

      // Enforce FileAclService on target node if non-root
      if (currentNode) {
        const allowed = await canReadNode(ctx, currentNode.id);
        if (!allowed) {
          return res.status(403).send("Forbidden: Insufficient file access permissions.");
        }
      }

      // Fetch children with strict bounded take and filter through FileAclService for tokenRecord.userId
      const requestedLimit = Number(req.query.limit);
      const boundedTake = Number.isFinite(requestedLimit) && requestedLimit > 0
        ? Math.min(WEBDAV_MAX_PROPFIND_ITEMS, Math.floor(requestedLimit))
        : WEBDAV_DEFAULT_PROPFIND_ITEMS;

      const rawChildren = await db.mediaFile.findMany({
        where: {
          tenantId,
          status: "ACTIVE",
          parentId: currentNode ? currentNode.id : null,
        },
        orderBy: [{ isFolder: "desc" }, { fileName: "asc" }],
        take: boundedTake,
      });

      const authorizedChildren: any[] = [];
      for (const child of rawChildren) {
        if (await canReadNode(ctx, child.id)) {
          authorizedChildren.push(child);
        }
      }

      const xml = WebdavService.buildMultistatusXml(
        req.originalUrl.split("?")[0],
        currentNode,
        authorizedChildren
      );
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.status(207).send(xml);
    } catch (err: any) {
      console.error("[WebDAV PROPFIND Error]:", err);
      return res.status(500).send("Error generating WebDAV directory catalog.");
    }
  });
});

// 4. GET & HEAD handler
webdavRouter.get("*", requireWebdavAuth, async (req: Request, res: Response) => {
  try {
    const ctx = (req as any).webdav as WebdavPrincipalContext;
    const { tenantId } = ctx;
    const rawPath = req.path.replace(/^\/+/, "");
    const pathSegments = rawPath.split("/").filter(Boolean);

    if (pathSegments.length === 0) {
      return res.status(400).send("Cannot GET root WebDAV collection directly.");
    }

    let targetFile: any = null;
    let parentId: string | null = null;

    // Resolve path hierarchically — return 404 immediately on ANY missing path segment
    for (let i = 0; i < pathSegments.length; i++) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(pathSegments[i]);
      } catch {
        return res.status(400).send("Malformed WebDAV path encoding.");
      }
      const found = await db.mediaFile.findFirst({
        where: {
          tenantId,
          status: "ACTIVE",
          parentId,
          fileName: decoded,
        },
      });
      if (!found) {
        return res.status(404).send("File not found in WebDAV directory.");
      }
      targetFile = found;
      parentId = found.id;
    }

    if (!targetFile || targetFile.isFolder) {
      return res.status(404).send("File not found in WebDAV directory.");
    }

    // Enforce FileAclService download permission for tokenRecord.userId
    const hasAccess = await canReadNode(ctx, targetFile.id);
    if (!hasAccess) {
      return res.status(403).send("Forbidden: Insufficient file access permissions.");
    }

    // Safety: Quarantined files blocked
    if (targetFile.scanStatus === "INFECTED" || targetFile.scanStatus === "QUARANTINED") {
      return res.status(403).send("File is quarantined due to security violation.");
    }

    const buffer = await DocumentPreviewService.getFileBuffer(targetFile);
    if (!buffer) {
      return res.status(404).send("File binary stream unreadable.");
    }

    const mimeType = targetFile.mimeType || "application/octet-stream";
    const ext = path.extname(String(targetFile.fileName || "")).toLowerCase();
    const isActiveMarkup =
      WEBDAV_ACTIVE_MARKUP_EXTENSIONS.has(ext) || WEBDAV_ACTIVE_MARKUP_MIME_RE.test(mimeType);

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Last-Modified", WebdavService.toHttpDate(new Date(targetFile.updatedAt || targetFile.createdAt)));
    res.setHeader("ETag", `"${targetFile.checksumSha || targetFile.id}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    if (isActiveMarkup) {
      const encodedName = encodeURIComponent(String(targetFile.fileName || "file"));
      res.setHeader("Content-Disposition", `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`);
    }

    if (req.method === "HEAD") {
      return res.status(200).end();
    }

    return res.status(200).send(buffer);
  } catch (err: any) {
    console.error("[WebDAV GET Error]:", err);
    return res.status(500).send("Internal server error streaming file over WebDAV.");
  }
});
