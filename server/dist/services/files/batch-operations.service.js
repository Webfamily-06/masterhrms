"use strict";
/**
 * MASTERHRMS — Phase F6 Batch Operations Service
 *
 * Atomic multi-file actions (Move, Trash, Restore, Star, Tag, Scan)
 * with itemized partial-failure reporting and legal-hold protection.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BatchOperationsService = void 0;
const prisma_1 = require("../../prisma");
const file_acl_service_1 = require("./file-acl.service");
const malware_scanner_service_1 = require("../security/malware-scanner.service");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const ACTION_ACL_MAP = {
    move: "move",
    trash: "trash",
    restore: "restore",
    star: "view",
    tag: "rename",
    scan: "upload",
};
class BatchOperationsService {
    static async verifyItemAccess(fileId, tenantId, userId, action, actor) {
        return file_acl_service_1.FileAclService.verifyPermission({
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
    static async executeBatchAction(tenantId, userId, params) {
        const { action, fileIds, targetFolderId, star, tags, engine, actor } = params;
        const successful = [];
        const failed = [];
        if (!userId || (!tenantId && !actor?.isSuper)) {
            const err = new Error("Authenticated tenant context is required for batch file actions.");
            err.status = 403;
            throw err;
        }
        if (!Object.prototype.hasOwnProperty.call(ACTION_ACL_MAP, action)) {
            const err = new Error("Unsupported batch file action.");
            err.status = 400;
            throw err;
        }
        if (!Array.isArray(fileIds) || fileIds.length === 0) {
            return { action, total: 0, successful, failed };
        }
        const aclAction = ACTION_ACL_MAP[action];
        // 1. Batch MOVE
        if (action === "move") {
            let targetParent = null;
            if (targetFolderId) {
                const destCheck = await this.verifyItemAccess(targetFolderId, tenantId, userId, "upload", actor);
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
                }
                catch (err) {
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
                    const activeHold = await prisma.storageLegalHold.findFirst({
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
                }
                catch (err) {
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
                }
                catch (err) {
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
                        await prisma.fileStar.upsert({
                            where: { fileId_userId: { fileId: id, userId } },
                            create: { fileId: id, userId, tenantId: scopedTenantId },
                            update: {},
                        });
                    }
                    else {
                        await prisma.fileStar.deleteMany({
                            where: { fileId: id, userId, ...(scopedTenantId ? { tenantId: scopedTenantId } : {}) },
                        });
                    }
                    successful.push(id);
                }
                catch (err) {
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
                }
                catch (err) {
                    failed.push({ id, reason: err?.message || "Tagging failed" });
                }
            }
        }
        // 6. Batch SCAN (Antivirus)
        else if (action === "scan") {
            for (const id of fileIds) {
                try {
                    const { file } = await this.verifyItemAccess(id, tenantId, userId, aclAction, actor);
                    await malware_scanner_service_1.MalwareScannerService.scanFile(id, file.tenantId || tenantId, engine);
                    successful.push(id);
                }
                catch (err) {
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
exports.BatchOperationsService = BatchOperationsService;
