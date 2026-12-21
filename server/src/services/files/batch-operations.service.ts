/**
 * MASTERHRMS — Phase F6 Batch Operations Service
 * 
 * Atomic multi-file actions (Move, Trash, Restore, Star, Tag, Scan)
 * with itemized partial-failure reporting and legal-hold protection.
 */

import { rawPrisma, prisma as proxiedPrisma } from "../../prisma";
import { FileAclService, type FileAction } from "./file-acl.service";
import { MalwareScannerService } from "../security/malware-scanner.service";

const prisma = rawPrisma || proxiedPrisma;

export interface BatchActionActor {
  isSuper?: boolean;
  userRoles?: string[];
  userPermissions?: string[];
}

export interface BatchActionResult {
  action: string;
  total: number;
  successful: string[];
  failed: Array<{ id: string; reason: string }>;
}

const ACTION_ACL_MAP: Record<"move" | "trash" | "restore" | "star" | "tag" | "scan", FileAction> = {
  move: "move",
  trash: "trash",
  restore: "restore",
  star: "view",
  tag: "rename",
  scan: "upload",
};

export class BatchOperationsService {
  private static async verifyItemAccess(
    fileId: string,
    tenantId: string | null,
    userId: string,
    action: FileAction,
    actor?: BatchActionActor
  ) {
    return FileAclService.verifyPermission({
      fileId,
      tenantId,
      userId,
      action,
      isSuper: Boolean(actor?.isSuper),
      userRoles: actor?.userRoles || [],
      userPermissions: actor?.userPermissions || [],
    });
  }

  /**
   * Execute batch action across multiple file IDs with strict tenant isolation & ACL enforcement.
   */
  static async executeBatchAction(
    tenantId: string | null,
    userId: string,
    params: {
      action: "move" | "trash" | "restore" | "star" | "tag" | "scan";
      fileIds: string[];
      targetFolderId?: string | null;
      star?: boolean;
      tags?: string[];
      engine?: string;
      actor?: BatchActionActor;
    }
  ): Promise<BatchActionResult> {
    const { action, fileIds, targetFolderId, star, tags, engine, actor } = params;
    const successful: string[] = [];
    const failed: Array<{ id: string; reason: string }> = [];

    if (!userId || (!tenantId && !actor?.isSuper)) {
      const err: any = new Error("Authenticated tenant context is required for batch file actions.");
      err.status = 403;
      throw err;
    }

    if (!Object.prototype.hasOwnProperty.call(ACTION_ACL_MAP, action)) {
      const err: any = new Error("Unsupported batch file action.");
      err.status = 400;
      throw err;
    }

    if (!Array.isArray(fileIds) || fileIds.length === 0) {
      return { action, total: 0, successful, failed };
    }

    const aclAction = ACTION_ACL_MAP[action];

    // 1. Batch MOVE
    if (action === "move") {
      let targetParent: any = null;
      if (targetFolderId) {
        const destCheck = await this.verifyItemAccess(
          targetFolderId,
          tenantId,
          userId,
          "upload",
          actor
        );
        if (!destCheck.file?.isFolder) {
          throw new Error("Target destination folder does not exist.");
        }
        targetParent = destCheck.file;
      }

      for (const id of fileIds) {
        try {
          if (id === targetFolderId) {
            failed.push({ id, reason: "Cannot move a folder into itself." });
            continue;
          }

          const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);

          if (targetParent && file.tenantId && targetParent.tenantId && file.tenantId !== targetParent.tenantId) {
            failed.push({ id, reason: "Cross-tenant move is forbidden." });
            continue;
          }

          // Cycle check: if moving a folder into its own subfolder
          if (file.isFolder && targetParent?.materializedPath?.includes(`/${file.id}/`)) {
            failed.push({ id, reason: "Cannot move a folder into its own subfolder." });
            continue;
          }

          const newDepth = targetParent ? targetParent.depth + 1 : 0;
          const newPath = targetParent ? `${targetParent.materializedPath}${file.id}/` : `/${file.id}/`;

          const updated = await prisma.mediaFile.updateMany({
            where: { id, ...(tenantId ? { tenantId } : {}) },
            data: {
              parentId: targetFolderId || null,
              materializedPath: newPath,
              depth: newDepth,
            },
          });
          if (updated.count === 0) {
            failed.push({ id, reason: "File not found." });
            continue;
          }
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Move failed" });
        }
      }
    }

    // 2. Batch TRASH
    else if (action === "trash") {
      for (const id of fileIds) {
        try {
          const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
          const scopedTenantId = file.tenantId || tenantId;

          // Check for active legal holds (tenant-scoped)
          const activeHold = await (prisma as any).storageLegalHold.findFirst({
            where: { fileId: id, ...(scopedTenantId ? { tenantId: scopedTenantId } : {}), releasedAt: null },
          });

          if (activeHold) {
            failed.push({
              id,
              reason: `Protected by active legal hold (${activeHold.reason}). Trashing blocked.`,
            });
            continue;
          }

          const updated = await prisma.mediaFile.updateMany({
            where: { id, ...(tenantId ? { tenantId } : {}) },
            data: {
              status: "TRASHED",
              trashedAt: new Date(),
              trashedBy: userId,
            },
          });
          if (updated.count === 0) {
            failed.push({ id, reason: "File not found." });
            continue;
          }
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Trash failed" });
        }
      }
    }

    // 3. Batch RESTORE
    else if (action === "restore") {
      for (const id of fileIds) {
        try {
          await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
          const updated = await prisma.mediaFile.updateMany({
            where: { id, ...(tenantId ? { tenantId } : {}) },
            data: {
              status: "ACTIVE",
              trashedAt: null,
              trashedBy: null,
            },
          });
          if (updated.count === 0) {
            failed.push({ id, reason: "File not found." });
            continue;
          }
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Restore failed" });
        }
      }
    }

    // 4. Batch STAR
    else if (action === "star") {
      const isStarring = star !== undefined ? star : true;
      for (const id of fileIds) {
        try {
          const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
          const scopedTenantId = file.tenantId || tenantId;
          if (isStarring) {
            await (prisma as any).fileStar.upsert({
              where: { fileId_userId: { fileId: id, userId } },
              create: { fileId: id, userId, tenantId: scopedTenantId },
              update: {},
            });
          } else {
            await (prisma as any).fileStar.deleteMany({
              where: { fileId: id, userId, ...(scopedTenantId ? { tenantId: scopedTenantId } : {}) },
            });
          }
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Star toggle failed" });
        }
      }
    }

    // 5. Batch TAG
    else if (action === "tag") {
      const incomingTags = Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : [];
      for (const id of fileIds) {
        try {
          const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
          const mergedTags = Array.from(new Set([...(file.tags || []), ...incomingTags]));
          const updated = await prisma.mediaFile.updateMany({
            where: { id, ...(tenantId ? { tenantId } : {}) },
            data: { tags: mergedTags },
          });
          if (updated.count === 0) {
            failed.push({ id, reason: "File not found" });
            continue;
          }
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Tagging failed" });
        }
      }
    }

    // 6. Batch SCAN (Antivirus)
    else if (action === "scan") {
      for (const id of fileIds) {
        try {
          const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
          await MalwareScannerService.scanFile(id, file.tenantId || tenantId, engine);
          successful.push(id);
        } catch (err: any) {
          failed.push({ id, reason: err?.message || "Scan failed" });
        }
      }
    }

    return {
      action,
      total: fileIds.length,
      successful,
      failed,
    };
  }
}
