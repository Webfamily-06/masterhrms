"use strict";
/**
 * MASTERHRMS — Phase F6 Streaming Archival Service
 *
 * Zero-memory buffering ZIP stream generator using `archiver`.
 * Pipes directly to HTTP response with folder recursion, ACL validation,
 * and quarantine exclusion.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StreamingArchivalService = void 0;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const archiver = require("archiver");
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const document_preview_service_1 = require("./document-preview.service");
const file_acl_service_1 = require("./file-acl.service");
const path_1 = __importDefault(require("path"));
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
class StreamingArchivalService {
    /**
     * Recursively collect all descendant files under a folder node, checking per-node read ACLs.
     */
    static async collectFolderFiles(folderId, tenantId, userId, actor, basePath = "") {
        const children = await prisma.mediaFile.findMany({
            where: {
                parentId: folderId,
                status: "ACTIVE",
                ...(tenantId ? { tenantId } : {}),
            },
        });
        let results = [];
        for (const child of children) {
            try {
                await file_acl_service_1.FileAclService.verifyPermission({
                    fileId: child.id,
                    tenantId,
                    userId,
                    action: "download",
                    isSuper: Boolean(actor?.isSuper),
                    userRoles: actor?.userRoles || [],
                    userPermissions: actor?.userPermissions || [],
                });
            }
            catch {
                continue;
            }
            const childZipPath = basePath ? `${basePath}/${child.fileName}` : child.fileName;
            if (child.isFolder) {
                const subFiles = await this.collectFolderFiles(child.id, tenantId, userId, actor, childZipPath);
                results = results.concat(subFiles);
            }
            else {
                results.push({ file: child, zipPath: childZipPath });
            }
        }
        return results;
    }
    /**
     * Stream a ZIP archive directly to the HTTP response stream after verifying ACLs on every item.
     */
    static async streamZipArchive(tenantId, userId, fileIds, res, customArchiveName, actor) {
        if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
            throw new Error("No files selected for archival.");
        }
        if (!userId || (!tenantId && !actor?.isSuper)) {
            const err = new Error("Unauthorized: authenticated tenant context required.");
            err.status = 403;
            throw err;
        }
        const authorizedNodes = [];
        for (const id of fileIds) {
            const check = await file_acl_service_1.FileAclService.verifyPermission({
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
        const itemsToArchive = [];
        for (const node of authorizedNodes) {
            if (node.isFolder) {
                const nested = await this.collectFolderFiles(node.id, tenantId, userId, actor, node.fileName);
                itemsToArchive.push(...nested);
            }
            else {
                itemsToArchive.push({ file: node, zipPath: node.fileName });
            }
        }
        const safeBase = path_1.default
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
            const buffer = await document_preview_service_1.DocumentPreviewService.getFileBuffer(item.file);
            if (buffer) {
                archive.append(buffer, { name: item.zipPath });
            }
        }
        await archive.finalize();
    }
    /**
     * Create an asynchronous archive job record.
     */
    static async createArchiveJob(tenantId, userId, fileIds, name) {
        const downloadToken = crypto_1.default.randomBytes(32).toString("hex");
        const expiresAt = new Date(Date.now() + 24 * 3600 * 1000); // 24 hours expiry
        const files = await prisma.mediaFile.findMany({
            where: {
                id: { in: fileIds },
                status: "ACTIVE",
                tenantId,
            },
        });
        const totalBytes = files.reduce((sum, f) => sum + BigInt(f.fileSize || 0), BigInt(0));
        const job = await prisma.archiveJob.create({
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
exports.StreamingArchivalService = StreamingArchivalService;
