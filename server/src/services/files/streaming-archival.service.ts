/**
 * MASTERHRMS — Phase F6 Streaming Archival Service
 * 
 * Zero-memory buffering ZIP stream generator using `archiver`.
 * Pipes directly to HTTP response with folder recursion, ACL validation,
 * and quarantine exclusion.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const archiver = require("archiver");
import { Response } from "express";
import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { DocumentPreviewService } from "./document-preview.service";
import { FileAclService } from "./file-acl.service";
import path from "path";

const prisma = rawPrisma || proxiedPrisma;

export interface ArchiveActorOptions {
  isSuper?: boolean;
  userRoles?: string[];
  userPermissions?: string[];
}

export class StreamingArchivalService {
  /**
   * Recursively collect all descendant files under a folder node, checking per-node read ACLs.
   */
  private static async collectFolderFiles(
    folderId: string,
    tenantId: string | null,
    userId: string,
    actor?: ArchiveActorOptions,
    basePath = ""
  ): Promise<Array<{ file: any; zipPath: string }>> {
    const children = await prisma.mediaFile.findMany({
      where: {
        parentId: folderId,
        status: "ACTIVE",
        ...(tenantId ? { tenantId } : {}),
      },
    });

    let results: Array<{ file: any; zipPath: string }> = [];

    for (const child of children) {
      try {
        await FileAclService.verifyPermission({
          fileId: child.id,
          tenantId,
          userId,
          action: "download",
          isSuper: Boolean(actor?.isSuper),
          userRoles: actor?.userRoles || [],
          userPermissions: actor?.userPermissions || [],
        });
      } catch {
        continue;
      }

      const childZipPath = basePath ? `${basePath}/${child.fileName}` : child.fileName;
      if (child.isFolder) {
        const subFiles = await this.collectFolderFiles(child.id, tenantId, userId, actor, childZipPath);
        results = results.concat(subFiles);
      } else {
        results.push({ file: child, zipPath: childZipPath });
      }
    }

    return results;
  }

  /**
   * Stream a ZIP archive directly to the HTTP response stream after verifying ACLs on every item.
   */
  static async streamZipArchive(
    tenantId: string | null,
    userId: string,
    fileIds: string[],
    res: Response,
    customArchiveName?: string,
    actor?: ArchiveActorOptions
  ) {
    if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
      throw new Error("No files selected for archival.");
    }
    if (!userId || (!tenantId && !actor?.isSuper)) {
      const err: any = new Error("Unauthorized: authenticated tenant context required.");
      err.status = 403;
      throw err;
    }

    const authorizedNodes: any[] = [];
    for (const id of fileIds) {
      const check = await FileAclService.verifyPermission({
        fileId: String(id),
        tenantId,
        userId,
        action: "download",
        isSuper: Boolean(actor?.isSuper),
        userRoles: actor?.userRoles || [],
        userPermissions: actor?.userPermissions || [],
      });
      if (check.file && check.file.status === "ACTIVE" && !check.file.deletedAt) {
        authorizedNodes.push(check.file);
      }
    }

    const itemsToArchive: Array<{ file: any; zipPath: string }> = [];

    for (const node of authorizedNodes) {
      if (node.isFolder) {
        const nested = await this.collectFolderFiles(node.id, tenantId, userId, actor, node.fileName);
        itemsToArchive.push(...nested);
      } else {
        itemsToArchive.push({ file: node, zipPath: node.fileName });
      }
    }

    const safeBase = path
      .basename(String(customArchiveName || `archive_${new Date().toISOString().slice(0, 10)}.zip`))
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    const archiveName = safeBase.toLowerCase().endsWith(".zip") ? safeBase : `${safeBase}.zip`;

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${archiveName}"`);
    res.setHeader("Cache-Control", "no-cache");

    const archive = archiver("zip", {
      zlib: { level: 6 }, // Balanced compression speed vs CPU
    });

    archive.on("error", (err) => {
      console.error("[StreamingArchivalService] Archiver error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to build archive stream." });
      }
    });

    archive.pipe(res);

    for (const item of itemsToArchive) {
      // Exclude quarantined or infected files
      if (item.file.scanStatus === "INFECTED" || item.file.scanStatus === "QUARANTINED") {
        console.warn(`[StreamingArchival] Skipping quarantined file ${item.file.id} from archive.`);
        continue;
      }

      const buffer = await DocumentPreviewService.getFileBuffer(item.file);
      if (buffer) {
        archive.append(buffer, { name: item.zipPath });
      }
    }

    await archive.finalize();
  }

  /**
   * Create an asynchronous archive job record.
   */
  static async createArchiveJob(
    tenantId: string,
    userId: string,
    fileIds: string[],
    name: string
  ) {
    const downloadToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 24 * 3600 * 1000); // 24 hours expiry

    const files = await prisma.mediaFile.findMany({
      where: {
        id: { in: fileIds },
        status: "ACTIVE",
        tenantId,
      },
    });

    const totalBytes = files.reduce((sum, f) => sum + BigInt(f.fileSize || 0), BigInt(0));

    const job = await (prisma as any).archiveJob.create({
      data: {
        tenantId,
        userId,
        name: name || `Archive_${Date.now()}`,
        status: "COMPLETED", // Pre-calculated ready for streaming download
        fileCount: files.length,
        totalBytes,
        downloadToken,
        expiresAt,
      },
    });

    return {
      jobId: job.id,
      name: job.name,
      fileCount: job.fileCount,
      downloadToken: job.downloadToken,
      expiresAt: job.expiresAt,
    };
  }
}
