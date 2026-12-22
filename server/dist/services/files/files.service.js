"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FilesService = void 0;
const certificate_folder_service_1 = require("./certificate-folder.service");
const file_acl_service_1 = require("./file-acl.service");
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const media_service_1 = require("../media/media.service");
const socket_1 = require("../../socket");
const file_invariants_service_1 = require("./file-invariants.service");
const quota_service_1 = require("./quota.service");
const quota_governance_service_1 = require("./quota-governance.service");
const storage_provider_factory_1 = require("../storage/storage-provider.factory");
const outbox_service_1 = require("../outbox.service");
const audit_service_1 = require("../audit.service");
const crypto_config_1 = require("../../lib/crypto-config");
const SIGNED_URL_SECRET = (0, crypto_config_1.getFileSigningSecret)();
class FilesService {
    /**
     * List files and folders with full tenant isolation, view filtering,
     * search, pagination, and Windows Explorer sorting (folders first).
     */
    static async listFiles(options) {
        const page = Math.max(1, options.page || 1);
        const limit = Math.min(100, Math.max(1, options.limit || 50));
        const skip = (page - 1) * limit;
        const where = {};
        // 1. Tenant Scoping
        if (!options.isSuper) {
            if (!options.tenantId) {
                throw new Error("Tenant context is required to browse files.");
            }
            where.tenantId = options.tenantId;
        }
        else if (options.tenantId) {
            where.tenantId = options.tenantId;
        }
        else {
            // Super Admin viewing platform media repository (Strict Isolation: tenantId = NULL)
            where.tenantId = null;
        }
        const view = options.view || "my";
        const andClauses = [];
        // 2. View-specific scoping & Privacy by Default
        if (view === "trash" || options.trashed) {
            andClauses.push({ OR: [{ status: "TRASHED" }, { deletedAt: { not: null } }] });
        }
        else {
            where.status = { not: "TRASHED" };
            where.deletedAt = null;
            if (view === "my") {
                // M-P0-09: Strictly scope "My Files" to files & folders owned by the caller,
                // uploaded by the caller (excluding system-owned HR folders), or explicitly shared
                // with the caller via active FileShare / non-expired FileAcl.
                // NEVER include blanket `{ isFolder: true, parentId }` which leaks other users'/HR/admin folders!
                const [teamMembers, employee] = await Promise.all([
                    prisma.fileTeamMember
                        .findMany({
                        where: { userId: options.userId },
                        select: { teamId: true },
                    })
                        .catch(() => []),
                    prisma.employee
                        .findFirst({
                        where: { userId: options.userId, tenantId: options.tenantId || undefined },
                        select: { departmentId: true },
                    })
                        .catch(() => null),
                ]);
                const teamIds = teamMembers.map((m) => m.teamId);
                const deptId = employee?.departmentId;
                andClauses.push({
                    OR: [
                        { ownerId: options.userId },
                        {
                            AND: [
                                { uploadedBy: options.userId },
                                { ownerType: { not: "SYSTEM" } },
                                { OR: [{ ownerId: null }, { ownerId: options.userId }] },
                            ],
                        },
                        {
                            isFolder: true,
                            shares: {
                                some: {
                                    sharedWith: options.userId,
                                    revokedAt: null,
                                },
                            },
                        },
                        {
                            isFolder: true,
                            acls: {
                                some: {
                                    AND: [
                                        {
                                            OR: [
                                                { principalType: "USER", principalId: options.userId },
                                                ...(teamIds.length > 0 ? [{ principalType: "TEAM", principalId: { in: teamIds } }] : []),
                                                ...(deptId ? [{ principalType: "DEPARTMENT", principalId: deptId }] : []),
                                                ...(options.userRoles?.length ? [{ principalType: "ROLE", principalId: { in: options.userRoles } }] : []),
                                            ],
                                        },
                                        {
                                            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                                        },
                                    ],
                                },
                            },
                        },
                    ],
                });
            }
            else if (view === "shared-with-me" || options.category === "Shared") {
                const [teamMembers, employee] = await Promise.all([
                    prisma.fileTeamMember.findMany({
                        where: { userId: options.userId },
                        select: { teamId: true },
                    }),
                    prisma.employee.findFirst({
                        where: { userId: options.userId, tenantId: options.tenantId || undefined },
                        select: { departmentId: true },
                    }),
                ]);
                const teamIds = teamMembers.map((m) => m.teamId);
                const deptId = employee?.departmentId;
                andClauses.push({
                    OR: [
                        {
                            shares: {
                                some: {
                                    sharedWith: options.userId,
                                    revokedAt: null,
                                },
                            },
                        },
                        {
                            acls: {
                                some: {
                                    AND: [
                                        {
                                            OR: [
                                                { principalType: "USER", principalId: options.userId },
                                                ...(teamIds.length > 0 ? [{ principalType: "TEAM", principalId: { in: teamIds } }] : []),
                                                ...(deptId ? [{ principalType: "DEPARTMENT", principalId: deptId }] : []),
                                                ...(options.userRoles?.length ? [{ principalType: "ROLE", principalId: { in: options.userRoles } }] : []),
                                            ],
                                        },
                                        {
                                            OR: [
                                                { expiresAt: null },
                                                { expiresAt: { gt: new Date() } },
                                            ],
                                        },
                                    ],
                                },
                            },
                        },
                    ],
                });
            }
            else if (options.category === "Team" || options.category === "Teams") {
                const teamMembers = await prisma.fileTeamMember.findMany({
                    where: { userId: options.userId },
                    select: { teamId: true },
                });
                const teamIds = teamMembers.map((m) => m.teamId);
                andClauses.push({
                    OR: [
                        { category: "Team" },
                        { ownerType: "TEAM" },
                        ...(teamIds.length > 0 ? [{ ownerId: { in: teamIds } }] : []),
                    ],
                });
            }
            else if (view === "org") {
                // REM-003 (DEFECT-020): Allow Tenant Admin, Workspace Admin, HR Admin & explicit files.admin.view_all permission
                const isTenantAdmin = options.userRoles?.includes("tenant_admin") ||
                    options.userRoles?.includes("workspace_admin") ||
                    options.userRoles?.includes("admin") ||
                    options.userRoles?.includes("hr_admin") ||
                    options.userRoles?.includes("hr_manager") ||
                    options.userRoles?.includes("hr") ||
                    options.isSuper;
                const hasAdminPermission = isTenantAdmin || options.userPermissions?.includes("files.admin.view_all");
                if (!hasAdminPermission) {
                    const err = new Error("Access denied: Organization-wide file view requires Tenant Administrator or files.admin.view_all privileges.");
                    err.status = 403;
                    throw err;
                }
                // Privacy by Default: Exclude private direct-message attachments from general organization browsing
                // unless the caller is an authorized participant (owner, uploader, or granted via FileAcl)
                where.NOT = [
                    {
                        AND: [
                            { folder: { contains: "Direct Conversations", mode: "insensitive" } },
                            { ownerId: { not: options.userId } },
                            { uploadedBy: { not: options.userId } },
                            { acls: { none: { principalId: options.userId } } },
                        ]
                    }
                ];
                // Audited access (REM-003 / DEFECT-020: avoid invalid FK fileId="root" in FileActivity; record tenant audit cleanly)
                if (options.tenantId) {
                    if (options.parentId && options.parentId !== "root") {
                        await prisma.fileActivity.create({
                            data: {
                                fileId: options.parentId,
                                tenantId: options.tenantId,
                                actorId: options.userId,
                                action: "ORG_VIEW_ACCESSED",
                                metaJson: {
                                    timestamp: new Date().toISOString(),
                                    parentId: options.parentId,
                                },
                            },
                        }).catch((auditErr) => console.warn("[FilesService] fileActivity org-view audit skipped:", auditErr?.message));
                    }
                    await audit_service_1.AuditService.log({
                        tenantId: options.tenantId,
                        userId: options.userId,
                        action: "FILE_ORG_VIEW_ACCESSED",
                        entityType: "FileManager",
                        entityId: options.parentId || "root",
                        details: { parentId: options.parentId || "root" },
                    }).catch(() => { });
                }
            }
        }
        // 3. Parent Folder browsing & Folder/Chat filtering
        // Ensure Certificates system folder exists for tenant only when org view root is queried
        if (view === "org" &&
            options.tenantId &&
            (options.parentId === null || options.parentId === undefined) &&
            !options.trashed) {
            try {
                await certificate_folder_service_1.CertificateFolderService.ensureCertificatesFolders(options.tenantId, "system");
            }
            catch (e) {
                console.warn("[FilesService] Could not ensure certificates folder:", e?.message);
            }
        }
        // Authorization guard for browsing Certificates folders
        if (options.parentId && options.parentId !== "root") {
            try {
                const parentNode = await prisma.mediaFile.findUnique({ where: { id: options.parentId } });
                if (parentNode && certificate_folder_service_1.CertificateFolderService.isCertificatesSystemFolder(parentNode)) {
                    const isHR = options.isSuper || (options.userRoles || []).some((r) => ["admin", "tenant_admin", "hr_admin", "hr_manager", "hr_director"].includes(r.toLowerCase()));
                    if (!isHR && parentNode.systemPage !== "generated") {
                        const err = new Error("Access denied: HR Manager or Administrator authorization required to view Certificate assets.");
                        err.status = 403;
                        throw err;
                    }
                }
            }
            catch (checkErr) {
                if (checkErr.status === 403)
                    throw checkErr;
            }
        }
        if (options.category === "Chat") {
            where.folder = { contains: "Organization Chat", mode: "insensitive" };
            where.isFolder = false;
        }
        else if (options.folder) {
            where.folder = { contains: options.folder, mode: "insensitive" };
        }
        else if (options.parentId !== undefined && !options.trashed && view !== "trash" && view !== "shared-with-me" && options.category !== "Shared" && !options.search) {
            where.parentId = options.parentId;
        }
        // 4. Starred filter
        if (options.starred) {
            where.stars = {
                some: {
                    userId: options.userId,
                },
            };
        }
        // 5. Category filter
        if (options.category && options.category !== "All" && options.category !== "Shared" && options.category !== "Teams" && options.category !== "Team" && options.category !== "Chat") {
            where.category = options.category;
        }
        // 6. Search query (strictly combined with view ACL visibility via AND)
        if (options.search && options.search.trim()) {
            const q = options.search.trim();
            andClauses.push({
                OR: [
                    { fileName: { contains: q, mode: "insensitive" } },
                    { folder: { contains: q, mode: "insensitive" } },
                    { tags: { has: q.toLowerCase() } },
                ],
            });
        }
        if (andClauses.length > 0) {
            where.AND = andClauses;
        }
        // 7. Sorting
        const orderBy = {};
        const orderDirection = options.sortOrder === "asc" ? "asc" : "desc";
        switch (options.sortBy) {
            case "name":
                orderBy.nameKey = orderDirection;
                break;
            case "size":
                orderBy.fileSize = orderDirection;
                break;
            case "createdAt":
                orderBy.createdAt = orderDirection;
                break;
            case "type":
                orderBy.type = orderDirection;
                break;
            case "updatedAt":
            default:
                orderBy.updatedAt = orderDirection;
                break;
        }
        const [total, rawItems] = await Promise.all([
            prisma.mediaFile.count({ where }),
            prisma.mediaFile.findMany({
                where,
                include: {
                    versions: {
                        orderBy: { versionNo: "desc" },
                        take: 1,
                    },
                    fileLinks: true,
                    usages: {
                        select: {
                            id: true,
                            entityType: true,
                            entityId: true,
                            fieldKey: true,
                        },
                    },
                    stars: {
                        where: { userId: options.userId },
                        select: { id: true },
                    },
                    _count: {
                        select: {
                            children: true,
                            usages: true,
                            fileLinks: true,
                            versions: true,
                        },
                    },
                },
                orderBy: [{ isFolder: "desc" }, orderBy],
                skip,
                take: limit,
            }),
        ]);
        const items = rawItems.map((item) => {
            const isFolder = item.isFolder || item.type === "FOLDER";
            return {
                id: item.id,
                tenantId: item.tenantId,
                name: item.fileName,
                fileName: item.fileName,
                extension: item.extension,
                type: item.type || (isFolder ? "FOLDER" : "FILE"),
                ownerType: item.ownerType,
                ownerId: item.ownerId,
                mimeType: item.mimeType,
                fileSize: item.fileSize,
                formattedSize: isFolder ? `${item._count.children} items` : FilesService.formatBytes(item.fileSize),
                url: item.url,
                filePath: item.filePath,
                folder: item.folder,
                isFolder,
                parentId: item.parentId,
                materializedPath: item.materializedPath,
                depth: item.depth,
                category: item.category,
                systemModule: item.systemModule,
                nameKey: item.nameKey,
                isProtected: Boolean(item.systemModule === 'certificates' || item.nameKey === 'certificates' || (item.isFolder && (item.fileName === 'Certificates' || item.folder?.startsWith('Certificates')))),
                isStarred: item.stars.length > 0,
                tags: item.tags,
                status: item.status,
                version: item.version,
                currentVersionId: item.currentVersionId,
                uploadedBy: item.uploadedBy,
                usageCount: item._count.usages + item._count.fileLinks,
                usages: item.usages,
                links: item.fileLinks,
                userPermission: item.ownerId === options.userId || !item.tenantId ? "OWNER" : (options.isSuper ? "OWNER" : "VIEWER"),
                trashedAt: item.trashedAt || item.deletedAt,
                deletedAt: item.deletedAt,
                createdAt: item.createdAt,
                updatedAt: item.updatedAt,
            };
        });
        return {
            items,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }
    /**
     * Retrieves breadcrumb ancestry from root to the given node (strictly ACL & tenant guarded).
     */
    static async getBreadcrumbPath(nodeId, tenantId, actor) {
        if (!actor?.userId) {
            const err = new Error("Authenticated user context required.");
            err.status = 401;
            throw err;
        }
        const { file: node } = await file_acl_service_1.FileAclService.verifyPermission({
            fileId: nodeId,
            tenantId,
            userId: actor.userId,
            action: "view",
            isSuper: Boolean(actor.isSuper),
            userRoles: actor.userRoles || [],
            userPermissions: actor.userPermissions || [],
        });
        if (!actor.isSuper && node.tenantId !== tenantId) {
            const err = new Error("Item not found.");
            err.status = 404;
            throw err;
        }
        const pathParts = (node.materializedPath || `/${node.id}`).split("/").filter(Boolean);
        const ancestors = await prisma.mediaFile.findMany({
            where: {
                id: { in: pathParts },
                ...(actor.isSuper ? {} : { tenantId }),
            },
            select: { id: true, fileName: true, type: true, isFolder: true, parentId: true },
        });
        const ancestorMap = new Map(ancestors.map((a) => [a.id, a]));
        const crumbs = pathParts
            .map((id) => ancestorMap.get(id))
            .filter(Boolean)
            .map((item) => ({
            id: item.id,
            name: item.fileName,
            type: item.type || (item.isFolder ? "FOLDER" : "FILE"),
            parentId: item.parentId,
        }));
        return crumbs;
    }
    /**
     * Get storage usage statistics and category breakdown
     */
    static async getStats(tenantId, isSuper = false) {
        const where = { deletedAt: null, status: "ACTIVE" };
        if (!isSuper) {
            where.tenantId = tenantId;
        }
        else if (tenantId) {
            where.tenantId = tenantId;
        }
        const [totalFiles, totalFolders, allFiles] = await Promise.all([
            prisma.mediaFile.count({ where: { ...where, isFolder: false } }),
            prisma.mediaFile.count({ where: { ...where, isFolder: true } }),
            prisma.mediaFile.findMany({
                where: { ...where, isFolder: false },
                select: { fileSize: true, category: true },
            }),
        ]);
        let totalSizeBytes = 0;
        const categorySizes = {
            Documents: 0,
            Images: 0,
            Videos: 0,
            Audio: 0,
            Archives: 0,
            Other: 0,
        };
        for (const f of allFiles) {
            const size = Number(f.fileSize || 0);
            totalSizeBytes += size;
            const cat = f.category && categorySizes[f.category] !== undefined ? f.category : "Documents";
            categorySizes[cat] = (categorySizes[cat] || 0) + size;
        }
        const quotaBytes = Number(await quota_service_1.QuotaService.getTenantQuotaBytes(tenantId));
        const percentUsed = quotaBytes > 0
            ? Math.min(100, parseFloat(((totalSizeBytes / quotaBytes) * 100).toFixed(1)))
            : 0;
        const lifecycleState = quota_governance_service_1.QuotaGovernanceService.resolveThresholdLevel(percentUsed);
        return {
            totalFiles,
            totalFolders,
            totalSizeBytes,
            formattedTotalSize: FilesService.formatBytes(totalSizeBytes),
            quotaBytes,
            formattedQuota: FilesService.formatBytes(quotaBytes),
            percentUsed,
            lifecycleState,
            thresholdState: lifecycleState,
            categoryBreakdown: categorySizes,
        };
    }
    /**
     * Create a new folder with Windows Explorer naming rules and sibling uniqueness.
     */
    static async createFolder(options) {
        // 1. Validate Windows folder name
        const validation = file_invariants_service_1.FileInvariantsService.validateFileName(options.name);
        if (!validation.isValid) {
            const err = new Error(validation.error);
            err.code = validation.code;
            err.status = 400;
            throw err;
        }
        const rawName = options.name.trim();
        const nameKey = file_invariants_service_1.FileInvariantsService.computeNameKey(rawName);
        if (!options.isSuper && !options.tenantId) {
            throw new Error("Tenant context is required to create a folder.");
        }
        // 2. Validate Parent Folder
        let parentFolder = "general";
        let materializedPath = "";
        let depth = 0;
        if (options.parentId) {
            const parent = await prisma.mediaFile.findUnique({
                where: { id: options.parentId },
            });
            if (!parent || parent.deletedAt || parent.status === "TRASHED") {
                throw new Error("Parent folder does not exist or has been trashed.");
            }
            if (!options.isSuper && parent.tenantId !== options.tenantId) {
                throw new Error("Access denied: Parent folder belongs to another workspace.");
            }
            if (!parent.isFolder && parent.type !== "FOLDER") {
                throw new Error("Target parent is a file, not a folder.");
            }
            parentFolder = `${parent.folder}/${parent.fileName}`;
            materializedPath = parent.materializedPath || `/${parent.id}`;
            depth = (parent.depth || 0) + 1;
        }
        const folderId = crypto_1.default.randomUUID();
        const finalMaterializedPath = materializedPath ? `${materializedPath}/${folderId}` : `/${folderId}`;
        // 3. Atomically check sibling uniqueness & create folder
        const folderRecord = await prisma.$transaction(async (tx) => {
            await file_invariants_service_1.FileInvariantsService.assertSiblingUniqueness(tx, options.tenantId, options.parentId || null, nameKey);
            const created = await tx.mediaFile.create({
                data: {
                    id: folderId,
                    tenantId: options.tenantId,
                    nameKey,
                    fileName: rawName,
                    mimeType: "inode/directory",
                    fileSize: 0,
                    filePath: `${parentFolder}/${rawName}`,
                    url: "",
                    checksumSha: "",
                    folder: parentFolder,
                    tags: ["folder"],
                    uploadedBy: options.userId,
                    ownerType: options.tenantId ? "USER" : "SYSTEM",
                    ownerId: options.userId,
                    type: "FOLDER",
                    status: "ACTIVE",
                    isFolder: true,
                    parentId: options.parentId || null,
                    materializedPath: finalMaterializedPath,
                    depth,
                    category: "Folders",
                },
            });
            if (options.tenantId) {
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId: options.tenantId,
                    eventType: "file.created",
                    entityType: "MediaFile",
                    entityId: created.id,
                    actorId: options.userId,
                    payload: {
                        id: created.id,
                        name: created.fileName,
                        type: "FOLDER",
                        parentId: created.parentId,
                    },
                }, tx);
            }
            return created;
        });
        if (options.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(options.tenantId, "file:created", {
                    type: "folder",
                    id: folderRecord.id,
                    name: folderRecord.fileName,
                    parentId: folderRecord.parentId,
                });
            }
            catch { }
        }
        return folderRecord;
    }
    /**
     * Rename a file or folder with Windows Explorer naming rules and system folder protection.
     */
    static async renameItem(options) {
        // 1. Validate Windows filename
        const validation = file_invariants_service_1.FileInvariantsService.validateFileName(options.newName);
        if (!validation.isValid) {
            const err = new Error(validation.error);
            err.code = validation.code;
            err.status = 400;
            throw err;
        }
        const rawName = options.newName.trim();
        const { file: item } = await file_acl_service_1.FileAclService.verifyPermission({
            fileId: options.id,
            tenantId: options.tenantId,
            userId: options.userId,
            action: "rename",
            isSuper: Boolean(options.isSuper),
            userRoles: options.userRoles || [],
            userPermissions: options.userPermissions || [],
        });
        if (!item || item.deletedAt || item.status === "TRASHED") {
            const err = new Error("File or folder not found.");
            err.status = 404;
            throw err;
        }
        if (!options.isSuper && item.tenantId !== options.tenantId) {
            const err = new Error("Forbidden: Access denied to asset in another workspace.");
            err.status = 403;
            throw err;
        }
        if (certificate_folder_service_1.CertificateFolderService.isCertificatesSystemFolder(item)) {
            const err = new Error("Protected system folder 'Certificates' and its managed subfolders cannot be renamed.");
            err.status = 403;
            err.code = "PROTECTED_SYSTEM_FOLDER";
            throw err;
        }
        if (item.systemModule || item.systemPage || item.ownerType === "SYSTEM") {
            const err = new Error("System folders and files cannot be moved.");
            err.status = 403;
            throw err;
        }
        if (item.systemModule || item.systemPage) {
            const err = new Error("System folders and files cannot be renamed.");
            err.status = 403;
            throw err;
        }
        // Preserve extension if file and user omitted it
        let finalName = rawName;
        if (!item.isFolder && item.type !== "FOLDER") {
            const origExt = path_1.default.extname(item.fileName);
            if (origExt && !finalName.toLowerCase().endsWith(origExt.toLowerCase())) {
                finalName = `${finalName}${origExt}`;
            }
        }
        const finalNameKey = file_invariants_service_1.FileInvariantsService.computeNameKey(finalName);
        const newExt = path_1.default.extname(finalName).replace(".", "").toLowerCase();
        const updated = await prisma.$transaction(async (tx) => {
            // Sibling uniqueness check
            await file_invariants_service_1.FileInvariantsService.assertSiblingUniqueness(tx, item.tenantId, item.parentId, finalNameKey, item.id);
            const res = await tx.mediaFile.update({
                where: { id: item.id },
                data: {
                    fileName: finalName,
                    nameKey: finalNameKey,
                    extension: newExt,
                    updatedAt: new Date(),
                },
            });
            if (item.tenantId) {
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId: item.tenantId,
                    eventType: "file.updated",
                    entityType: "MediaFile",
                    entityId: item.id,
                    actorId: options.userId,
                    payload: {
                        id: item.id,
                        fileName: finalName,
                        action: "rename",
                    },
                }, tx);
            }
            return res;
        });
        if (item.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(item.tenantId, "file:updated", {
                    id: updated.id,
                    name: updated.fileName,
                    updatedAt: updated.updatedAt,
                });
            }
            catch { }
        }
        return updated;
    }
    /**
     * Move file or folder to a new parent folder with cycle prevention and depth checking.
     */
    static async moveItem(options) {
        const { file: item } = await file_acl_service_1.FileAclService.verifyPermission({
            fileId: options.id,
            tenantId: options.tenantId,
            userId: options.userId,
            action: "move",
            isSuper: Boolean(options.isSuper),
            userRoles: options.userRoles || [],
            userPermissions: options.userPermissions || [],
        });
        if (!item || item.deletedAt || item.status === "TRASHED") {
            const err = new Error("Item not found.");
            err.status = 404;
            throw err;
        }
        if (!options.isSuper && item.tenantId !== options.tenantId) {
            const err = new Error("Forbidden: Access denied to asset in another workspace.");
            err.status = 403;
            throw err;
        }
        if (options.targetParentId) {
            const { file: targetParent } = await file_acl_service_1.FileAclService.verifyPermission({
                fileId: options.targetParentId,
                tenantId: options.tenantId,
                userId: options.userId,
                action: "upload",
                isSuper: Boolean(options.isSuper),
                userRoles: options.userRoles || [],
                userPermissions: options.userPermissions || [],
            });
            if (!targetParent?.isFolder || (!options.isSuper && targetParent.tenantId !== item.tenantId)) {
                const err = new Error("Destination folder not found or inaccessible.");
                err.status = 403;
                throw err;
            }
        }
        if (certificate_folder_service_1.CertificateFolderService.isCertificatesSystemFolder(item)) {
            const err = new Error("Protected system folder 'Certificates' and its managed subfolders cannot be moved.");
            err.status = 403;
            err.code = "PROTECTED_SYSTEM_FOLDER";
            throw err;
        }
        if (item.systemModule || item.systemPage || item.ownerType === "SYSTEM") {
            const err = new Error("System folders and files cannot be moved.");
            err.status = 403;
            throw err;
        }
        const updated = await prisma.$transaction(async (tx) => {
            // 1. Hierarchy move invariants & cycle prevention
            const { newMaterializedPath, newDepth } = await file_invariants_service_1.FileInvariantsService.assertValidMove(tx, item.id, options.targetParentId);
            // 2. Sibling uniqueness check in destination
            await file_invariants_service_1.FileInvariantsService.assertSiblingUniqueness(tx, item.tenantId, options.targetParentId, item.nameKey || file_invariants_service_1.FileInvariantsService.computeNameKey(item.fileName), item.id);
            const oldPath = item.materializedPath || `/${item.id}`;
            const depthDiff = newDepth - (item.depth || 0);
            // 3. Update node
            const movedNode = await tx.mediaFile.update({
                where: { id: item.id },
                data: {
                    parentId: options.targetParentId || null,
                    materializedPath: newMaterializedPath,
                    depth: newDepth,
                    updatedAt: new Date(),
                },
            });
            // 4. If folder, update all descendant materializedPaths recursively
            if (item.isFolder || item.type === "FOLDER") {
                await file_invariants_service_1.FileInvariantsService.updateDescendantPaths(tx, item.id, oldPath, newMaterializedPath, depthDiff);
            }
            // 5. Outbox Event
            if (item.tenantId) {
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId: item.tenantId,
                    eventType: "file.moved",
                    entityType: "MediaFile",
                    entityId: item.id,
                    actorId: options.userId,
                    payload: {
                        id: item.id,
                        targetParentId: options.targetParentId,
                        materializedPath: newMaterializedPath,
                    },
                }, tx);
            }
            return movedNode;
        });
        if (item.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(item.tenantId, "file:moved", {
                    id: updated.id,
                    parentId: updated.parentId,
                });
            }
            catch { }
        }
        return updated;
    }
    /**
     * Toggle star status for a specific user.
     */
    static async toggleStar(options) {
        const file = await prisma.mediaFile.findUnique({
            where: { id: options.fileId },
        });
        if (!file || file.deletedAt || file.status === "TRASHED") {
            const err = new Error("File not found.");
            err.status = 404;
            throw err;
        }
        if (!options.isSuper && file.tenantId !== options.tenantId) {
            const err = new Error("Forbidden: Access denied.");
            err.status = 403;
            throw err;
        }
        const existingStar = await prisma.fileStar.findUnique({
            where: {
                fileId_userId: {
                    fileId: options.fileId,
                    userId: options.userId,
                },
            },
        });
        if (existingStar) {
            await prisma.fileStar.delete({
                where: { id: existingStar.id },
            });
            return { isStarred: false };
        }
        else {
            await prisma.fileStar.create({
                data: {
                    fileId: options.fileId,
                    userId: options.userId,
                    tenantId: options.tenantId,
                },
            });
            // Update FileRecent
            if (options.tenantId) {
                await prisma.fileRecent.upsert({
                    where: {
                        userId_fileId: {
                            userId: options.userId,
                            fileId: options.fileId,
                        },
                    },
                    create: {
                        fileId: options.fileId,
                        userId: options.userId,
                        tenantId: options.tenantId,
                        accessedAt: new Date(),
                    },
                    update: {
                        accessedAt: new Date(),
                    },
                });
            }
            return { isStarred: true };
        }
    }
    /**
     * Soft delete items to Trash with cascading child updates and quota accounting.
     */
    static async trashItems(options) {
        const results = [];
        for (const id of options.ids) {
            const file = await prisma.mediaFile.findUnique({
                where: { id },
                include: { usages: true, fileLinks: true },
            });
            if (!file || file.deletedAt || file.status === "TRASHED")
                continue;
            if (!options.isSuper && file.tenantId !== options.tenantId) {
                const err = new Error("Forbidden: Access denied to asset in another workspace.");
                err.status = 403;
                throw err;
            }
            if (certificate_folder_service_1.CertificateFolderService.isCertificatesSystemFolder(file)) {
                const err = new Error("Protected system folder 'Certificates' and its managed subfolders cannot be moved to trash.");
                err.status = 403;
                err.code = "PROTECTED_SYSTEM_FOLDER";
                throw err;
            }
            // Check certificate asset reference protection
            const certUsage = await certificate_folder_service_1.CertificateFolderService.checkCertificateAssetUsage(file.tenantId, file.id, file.filePath);
            if (certUsage.inUse && !options.force) {
                const err = new Error(certUsage.reason);
                err.status = 409;
                err.code = "CERTIFICATE_ASSET_IN_USE";
                err.references = certUsage.references;
                throw err;
            }
            if (file.systemModule || file.systemPage) {
                const err = new Error("System folders and files cannot be moved to trash.");
                err.status = 403;
                throw err;
            }
            // Check if file is in active use
            const totalLinks = file.usages.length + file.fileLinks.length;
            if (totalLinks > 0 && !options.force) {
                const err = new Error(`Cannot delete "${file.fileName}": file is currently in use by ${totalLinks} item(s).`);
                err.status = 409;
                err.code = "MEDIA_IN_USE";
                err.usages = file.usages;
                err.fileLinks = file.fileLinks;
                throw err;
            }
            await prisma.$transaction(async (tx) => {
                // Soft delete target
                await tx.mediaFile.update({
                    where: { id },
                    data: {
                        status: "TRASHED",
                        deletedAt: new Date(),
                        trashedAt: new Date(),
                        trashedBy: options.userId,
                        originalFolder: file.folder,
                        originalParentId: file.parentId,
                    },
                });
                // Quota adjustment
                if (!file.isFolder && file.type !== "FOLDER") {
                    await quota_service_1.QuotaService.trashFileBytes(tx, file.tenantId, file.ownerId || options.userId, file.fileSize || 0);
                }
                // If folder, cascade to descendants
                if (file.isFolder || file.type === "FOLDER") {
                    const folderPath = file.materializedPath || `/${file.id}`;
                    const descendants = await tx.mediaFile.findMany({
                        where: {
                            materializedPath: { startsWith: `${folderPath}/` },
                            status: "ACTIVE",
                        },
                    });
                    for (const desc of descendants) {
                        await tx.mediaFile.update({
                            where: { id: desc.id },
                            data: {
                                status: "TRASHED",
                                deletedAt: new Date(),
                                trashedAt: new Date(),
                                trashedBy: options.userId,
                                trashedByCascade: true,
                            },
                        });
                        if (!desc.isFolder && desc.type !== "FOLDER") {
                            await quota_service_1.QuotaService.trashFileBytes(tx, desc.tenantId, desc.ownerId || options.userId, desc.fileSize || 0);
                        }
                    }
                }
                // Outbox event
                if (file.tenantId) {
                    await outbox_service_1.OutboxService.createOutboxEvent({
                        tenantId: file.tenantId,
                        eventType: "file.trashed",
                        entityType: "MediaFile",
                        entityId: file.id,
                        actorId: options.userId,
                        payload: { id: file.id, fileName: file.fileName },
                    }, tx);
                }
            });
            results.push(id);
        }
        if (options.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(options.tenantId, "file:trashed", { ids: results });
            }
            catch { }
        }
        return { trashedCount: results.length, ids: results };
    }
    /**
     * Restore items from Trash with cascaded descendant restoration.
     */
    static async restoreItems(options) {
        const results = [];
        for (const id of options.ids) {
            const file = await prisma.mediaFile.findUnique({ where: { id } });
            if (!file || (file.status !== "TRASHED" && !file.deletedAt))
                continue;
            if (!options.isSuper && file.tenantId !== options.tenantId) {
                const err = new Error("Forbidden: Access denied.");
                err.status = 403;
                throw err;
            }
            await prisma.$transaction(async (tx) => {
                await tx.mediaFile.update({
                    where: { id },
                    data: {
                        status: "ACTIVE",
                        deletedAt: null,
                        trashedAt: null,
                        trashedBy: null,
                        trashedByCascade: false,
                        parentId: file.originalParentId || file.parentId,
                        folder: file.originalFolder || file.folder,
                    },
                });
                // Quota adjustment
                if (!file.isFolder && file.type !== "FOLDER") {
                    await quota_service_1.QuotaService.restoreFileBytes(tx, file.tenantId, file.ownerId || options.userId, file.fileSize || 0);
                }
                // If folder, restore cascaded descendants
                if (file.isFolder || file.type === "FOLDER") {
                    const folderPath = file.materializedPath || `/${file.id}`;
                    const descendants = await tx.mediaFile.findMany({
                        where: {
                            materializedPath: { startsWith: `${folderPath}/` },
                            trashedByCascade: true,
                        },
                    });
                    for (const desc of descendants) {
                        await tx.mediaFile.update({
                            where: { id: desc.id },
                            data: {
                                status: "ACTIVE",
                                deletedAt: null,
                                trashedAt: null,
                                trashedBy: null,
                                trashedByCascade: false,
                            },
                        });
                        if (!desc.isFolder && desc.type !== "FOLDER") {
                            await quota_service_1.QuotaService.restoreFileBytes(tx, desc.tenantId, desc.ownerId || options.userId, desc.fileSize || 0);
                        }
                    }
                }
                // Outbox event
                if (file.tenantId) {
                    await outbox_service_1.OutboxService.createOutboxEvent({
                        tenantId: file.tenantId,
                        eventType: "file.restored",
                        entityType: "MediaFile",
                        entityId: file.id,
                        actorId: options.userId,
                        payload: { id: file.id, fileName: file.fileName },
                    }, tx);
                }
            });
            results.push(id);
        }
        if (options.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(options.tenantId, "file:restored", { ids: results });
            }
            catch { }
        }
        return { restoredCount: results.length, ids: results };
    }
    /**
     * Permanently purge a file or folder and its physical versions from object storage.
     */
    static async deleteItemPermanently(options) {
        const file = await prisma.mediaFile.findUnique({
            where: { id: options.id },
            include: { versions: true, fileLinks: true, usages: true },
        });
        if (!file) {
            const err = new Error("File or folder not found.");
            err.status = 404;
            throw err;
        }
        if (!options.isSuper && file.tenantId !== options.tenantId) {
            const err = new Error("File not found.");
            err.status = 404;
            throw err;
        }
        // Protection Guard: Block deletion of protected system folder
        if (certificate_folder_service_1.CertificateFolderService.isCertificatesSystemFolder(file)) {
            const err = new Error("Protected system folder 'Certificates' and its managed subfolders cannot be deleted.");
            err.status = 403;
            err.code = "PROTECTED_SYSTEM_FOLDER";
            throw err;
        }
        // Protection Guard: Block deletion if referenced by certificate branding, signatories, templates, or issued awards
        const certUsage = await certificate_folder_service_1.CertificateFolderService.checkCertificateAssetUsage(file.tenantId, file.id, file.filePath);
        if (certUsage.inUse) {
            const err = new Error(certUsage.reason);
            err.status = 409;
            err.code = "CERTIFICATE_ASSET_IN_USE";
            err.references = certUsage.references;
            throw err;
        }
        // Protection Guard: Block deletion if file is under active legal hold
        const activeHold = await prisma.storageLegalHold.findFirst({
            where: { fileId: file.id, releasedAt: null },
        });
        if (activeHold) {
            const err = new Error(`Cannot delete "${file.fileName}": file is protected by active Legal Hold "${activeHold.reason}".`);
            err.status = 403;
            err.code = "LEGAL_HOLD_ACTIVE";
            throw err;
        }
        const isFolder = file.isFolder || file.type === "FOLDER";
        let descendantFiles = [];
        if (isFolder) {
            const folderPath = file.materializedPath || `/${file.id}`;
            descendantFiles = await prisma.mediaFile.findMany({
                where: {
                    materializedPath: { startsWith: `${folderPath}/` },
                },
                include: { versions: true },
            });
            if (descendantFiles.length > 0) {
                const descendantIds = descendantFiles.map((d) => d.id);
                const activeDescendantHold = await prisma.storageLegalHold.findFirst({
                    where: { fileId: { in: descendantIds }, releasedAt: null },
                });
                if (activeDescendantHold) {
                    const heldFile = descendantFiles.find((d) => d.id === activeDescendantHold.fileId);
                    const err = new Error(`Cannot delete folder "${file.fileName}": contains item "${heldFile?.fileName || activeDescendantHold.fileId}" protected by active Legal Hold "${activeDescendantHold.reason}".`);
                    err.status = 403;
                    err.code = "LEGAL_HOLD_ACTIVE";
                    throw err;
                }
            }
        }
        const storageProvider = await storage_provider_factory_1.StorageProviderFactory.getProviderForTenant(file.tenantId || null);
        const isFromTrash = file.status === "TRASHED" || !!file.deletedAt;
        await prisma.$transaction(async (tx) => {
            // If folder has descendants, purge children bottom-up (depth descending)
            if (descendantFiles.length > 0) {
                const sortedDescendants = [...descendantFiles].sort((a, b) => (b.depth || 0) - (a.depth || 0));
                for (const desc of sortedDescendants) {
                    for (const version of desc.versions) {
                        if (version.storageKey) {
                            try {
                                await storageProvider.deleteObject(version.storageKey);
                            }
                            catch (e) {
                                console.warn(`[DeletePermanent] Failed to purge descendant key: ${version.storageKey}`, e);
                            }
                        }
                    }
                    if (!desc.isFolder && desc.type !== "FOLDER") {
                        const descFromTrash = desc.status === "TRASHED" || !!desc.deletedAt;
                        await quota_service_1.QuotaService.purgeFileBytes(tx, desc.tenantId, desc.ownerId || options.userId, desc.fileSize || 0, descFromTrash);
                    }
                    await tx.storageLegalHold.deleteMany({
                        where: { fileId: desc.id, releasedAt: { not: null } },
                    });
                    await tx.fileLink.deleteMany({ where: { fileId: desc.id } });
                    await tx.mediaUsage.deleteMany({ where: { mediaId: desc.id } });
                    await tx.fileStar.deleteMany({ where: { fileId: desc.id } });
                    await tx.fileAcl.deleteMany({ where: { fileId: desc.id } });
                    await tx.fileShare.deleteMany({ where: { fileId: desc.id } });
                    await tx.fileRecent.deleteMany({ where: { fileId: desc.id } });
                    await tx.fileActivity.deleteMany({ where: { fileId: desc.id } });
                    await tx.fileVersion.deleteMany({ where: { fileId: desc.id } });
                    await tx.mediaFile.delete({ where: { id: desc.id } });
                }
            }
            // 1. Delete versions from object storage
            for (const version of file.versions) {
                if (version.storageKey) {
                    try {
                        await storageProvider.deleteObject(version.storageKey);
                    }
                    catch (e) {
                        console.warn(`[DeletePermanent] Failed to purge storage key: ${version.storageKey}`, e);
                    }
                }
            }
            // 2. Adjust quota bytes
            if (!file.isFolder && file.type !== "FOLDER") {
                await quota_service_1.QuotaService.purgeFileBytes(tx, file.tenantId, file.ownerId || options.userId, file.fileSize || 0, isFromTrash);
            }
            // 3. Delete released holds and DB records
            await tx.storageLegalHold.deleteMany({
                where: { fileId: file.id, releasedAt: { not: null } },
            });
            await tx.fileLink.deleteMany({ where: { fileId: file.id } });
            await tx.mediaUsage.deleteMany({ where: { mediaId: file.id } });
            await tx.fileStar.deleteMany({ where: { fileId: file.id } });
            await tx.fileAcl.deleteMany({ where: { fileId: file.id } });
            await tx.fileShare.deleteMany({ where: { fileId: file.id } });
            await tx.fileRecent.deleteMany({ where: { fileId: file.id } });
            await tx.fileActivity.deleteMany({ where: { fileId: file.id } });
            await tx.fileVersion.deleteMany({ where: { fileId: file.id } });
            await tx.mediaFile.delete({ where: { id: file.id } });
            // 4. Outbox event
            if (file.tenantId) {
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId: file.tenantId,
                    eventType: "file.deleted",
                    entityType: "MediaFile",
                    entityId: file.id,
                    actorId: options.userId,
                    payload: { id: file.id, fileName: file.fileName },
                }, tx);
            }
        });
        if (file.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)(file.tenantId, "file:deleted", { id: file.id });
            }
            catch { }
        }
        return { success: true, id: file.id, message: "Item permanently deleted." };
    }
    /**
     * Determine category from MIME type or file extension
     */
    static deriveCategory(mimeType, filename) {
        const mime = (mimeType || "").toLowerCase();
        const ext = path_1.default.extname(filename || "").toLowerCase();
        if (mime.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".svg"].includes(ext)) {
            return "Images";
        }
        if (mime.startsWith("video/") || [".mp4", ".webm", ".mkv", ".mov", ".avi"].includes(ext)) {
            return "Videos";
        }
        if (mime.startsWith("audio/") || [".mp3", ".wav", ".ogg", ".m4a", ".aac", ".weba"].includes(ext)) {
            return "Audio";
        }
        if (mime.includes("zip") ||
            mime.includes("tar") ||
            mime.includes("compressed") ||
            [".zip", ".tar", ".gz", ".7z", ".rar"].includes(ext)) {
            return "Archives";
        }
        if (mime.includes("pdf") ||
            mime.includes("document") ||
            mime.includes("sheet") ||
            mime.includes("presentation") ||
            mime.includes("text/") ||
            mime.includes("csv") ||
            [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv"].includes(ext)) {
            return "Documents";
        }
        return "Documents";
    }
    /**
     * Fallback multipart upload for small files or legacy callers.
     */
    static async uploadFile(options) {
        if (!options.isSuper && !options.tenantId) {
            throw new Error("Tenant context is required to upload files.");
        }
        // Windows filename check
        const validation = file_invariants_service_1.FileInvariantsService.validateFileName(options.originalFilename);
        if (!validation.isValid) {
            const err = new Error(validation.error);
            err.code = validation.code;
            err.status = 400;
            throw err;
        }
        let folderPath = options.folder || "uploads";
        let materializedPath = "";
        let depth = 0;
        if (options.parentId) {
            const parent = await prisma.mediaFile.findUnique({
                where: { id: options.parentId },
            });
            if (!parent || parent.deletedAt || parent.status === "TRASHED") {
                throw new Error("Target parent folder does not exist.");
            }
            if (!options.isSuper && parent.tenantId !== options.tenantId) {
                throw new Error("Access denied: Parent folder belongs to another workspace.");
            }
            if (!parent.isFolder && parent.type !== "FOLDER") {
                throw new Error("Target parent is not a folder.");
            }
            folderPath = `${parent.folder}/${parent.fileName}`;
            materializedPath = parent.materializedPath || `/${parent.id}`;
            depth = (parent.depth || 0) + 1;
        }
        const nameKey = file_invariants_service_1.FileInvariantsService.computeNameKey(options.originalFilename);
        const ext = path_1.default.extname(options.originalFilename).replace(".", "").toLowerCase();
        // Check quota reservation
        await prisma.$transaction(async (tx) => {
            await file_invariants_service_1.FileInvariantsService.assertSiblingUniqueness(tx, options.tenantId, options.parentId || null, nameKey);
            await quota_service_1.QuotaService.reserveUploadBytes(tx, options.tenantId, options.userId, options.buffer.length);
        });
        try {
            // Store file physically
            const mediaRecord = await media_service_1.MediaService.uploadMedia(options.buffer, options.originalFilename, {
                folder: folderPath,
                tags: options.tags || ["file-manager"],
                tenantId: options.tenantId,
                uploadedBy: options.userId,
            });
            const category = options.category || FilesService.deriveCategory(mediaRecord.mimeType, options.originalFilename);
            const finalMaterializedPath = materializedPath
                ? `${materializedPath}/${mediaRecord.id}`
                : `/${mediaRecord.id}`;
            // In transaction: commit quota and update record
            const finalFile = await prisma.$transaction(async (tx) => {
                // Create initial FileVersion
                const version = await tx.fileVersion.create({
                    data: {
                        fileId: mediaRecord.id,
                        versionNo: 1,
                        storageKey: mediaRecord.filePath,
                        sizeBytes: BigInt(mediaRecord.fileSize),
                        checksum: mediaRecord.checksumSha || null,
                        createdBy: options.userId,
                        isCurrent: true,
                    },
                });
                // Update MediaFile with F1 fields
                const updated = await tx.mediaFile.update({
                    where: { id: mediaRecord.id },
                    data: {
                        nameKey,
                        extension: ext,
                        type: "FILE",
                        ownerType: options.tenantId ? "USER" : "SYSTEM",
                        ownerId: options.userId,
                        status: "ACTIVE",
                        parentId: options.parentId || null,
                        materializedPath: finalMaterializedPath,
                        depth,
                        category,
                        currentVersionId: version.id,
                        version: 1,
                    },
                });
                // Commit quota bytes
                await quota_service_1.QuotaService.commitUploadBytes(tx, options.tenantId, options.userId, mediaRecord.fileSize);
                if (options.tenantId) {
                    await outbox_service_1.OutboxService.createOutboxEvent({
                        tenantId: options.tenantId,
                        eventType: "file.created",
                        entityType: "MediaFile",
                        entityId: updated.id,
                        actorId: options.userId,
                        payload: {
                            id: updated.id,
                            fileName: updated.fileName,
                            sizeBytes: updated.fileSize,
                        },
                    }, tx);
                }
                return updated;
            });
            if (options.tenantId) {
                try {
                    (0, socket_1.broadcastToTenant)(options.tenantId, "file:created", {
                        type: "file",
                        id: finalFile.id,
                        name: finalFile.fileName,
                        parentId: finalFile.parentId,
                        category: finalFile.category,
                        url: finalFile.url,
                    });
                }
                catch { }
            }
            return {
                ...finalFile,
                formattedSize: FilesService.formatBytes(finalFile.fileSize),
                isStarred: false,
            };
        }
        catch (err) {
            // Release reservation on failure
            await prisma.$transaction(async (tx) => {
                await quota_service_1.QuotaService.releaseReservedBytes(tx, options.tenantId, options.userId, options.buffer.length);
            });
            throw err;
        }
    }
    /**
     * Get single file / folder metadata with Privacy By Default:
     * Unauthorized lookups return 404 (not 403) to prevent existence leakage.
     */
    static async getItem(id, tenantId, userId, isSuper = false, userRoles = [], userPermissions = []) {
        const item = await prisma.mediaFile.findUnique({
            where: { id },
            include: {
                versions: {
                    orderBy: { versionNo: "desc" },
                },
                fileLinks: true,
                usages: true,
                stars: {
                    where: { userId },
                    select: { id: true },
                },
                acls: true,
                shares: {
                    where: { revokedAt: null },
                },
                _count: {
                    select: { children: true, usages: true, fileLinks: true, versions: true },
                },
            },
        });
        if (!item) {
            const err = new Error("Item not found.");
            err.status = 404;
            throw err;
        }
        // Tenant check
        if (!isSuper && item.tenantId && item.tenantId !== tenantId) {
            const err = new Error("Item not found.");
            err.status = 404;
            throw err;
        }
        // Server-enforced ACL & Permission check with upward inheritance
        const { permission } = await file_acl_service_1.FileAclService.resolvePermission({
            fileId: id,
            tenantId,
            userId,
            isSuper,
            userRoles,
            userPermissions,
        });
        const isOwner = permission === "OWNER";
        const hasOrgPermission = isSuper || userRoles.includes("tenant_admin") || userRoles.includes("admin");
        // Audit log if Tenant Admin views non-owned file
        if (!isOwner && hasOrgPermission && tenantId) {
            await prisma.fileActivity.create({
                data: {
                    fileId: item.id,
                    tenantId,
                    actorId: userId,
                    action: "ADMIN_VIEW_ACCESSED",
                    metaJson: { fileName: item.fileName, ownerId: item.ownerId },
                },
            });
        }
        const isFolder = item.isFolder || item.type === "FOLDER";
        return {
            id: item.id,
            userPermission: permission,
            tenantId: item.tenantId,
            name: item.fileName,
            fileName: item.fileName,
            extension: item.extension,
            type: item.type || (isFolder ? "FOLDER" : "FILE"),
            ownerType: item.ownerType,
            ownerId: item.ownerId,
            mimeType: item.mimeType,
            fileSize: item.fileSize,
            formattedSize: isFolder ? `${item._count.children} items` : FilesService.formatBytes(item.fileSize),
            url: item.url,
            filePath: item.filePath,
            storageDisk: item.storageDisk,
            folder: item.folder,
            isFolder,
            parentId: item.parentId,
            materializedPath: item.materializedPath,
            depth: item.depth,
            category: item.category,
            isStarred: item.stars.length > 0,
            tags: item.tags,
            status: item.status,
            version: item.version,
            currentVersionId: item.currentVersionId,
            versions: item.versions,
            uploadedBy: item.uploadedBy,
            usageCount: item._count.usages + item._count.fileLinks,
            usages: item.usages,
            links: item.fileLinks,
            shares: item.shares,
            acls: item.acls,
            trashedAt: item.trashedAt || item.deletedAt,
            deletedAt: item.deletedAt,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
        };
    }
    /**
     * Generates an authorized time-limited download URL via the StorageProvider.
     */
    static async getDownloadUrl(options) {
        const item = await this.getItem(options.fileId, options.tenantId, options.userId, options.isSuper, options.userRoles, options.userPermissions);
        if (item.type === "FOLDER" || item.isFolder) {
            const err = new Error("Cannot download a folder directly.");
            err.status = 400;
            throw err;
        }
        const latestVersion = item.versions?.[0];
        const storageKey = latestVersion?.storageKey || item.filePath;
        const isLegacyLocal = String(item.storageDisk || "").toUpperCase() === "LOCAL";
        const storageProvider = isLegacyLocal
            ? storage_provider_factory_1.StorageProviderFactory.getLocalProvider()
            : await storage_provider_factory_1.StorageProviderFactory.getProviderForTenant(item.tenantId || null);
        const expiresIn = options.expiresInSeconds || 300;
        const signedUrl = await storageProvider.getSignedDownloadUrl(storageKey, item.fileName, expiresIn);
        if (options.tenantId) {
            await prisma.fileActivity.create({
                data: {
                    fileId: item.id,
                    tenantId: options.tenantId,
                    actorId: options.userId,
                    action: "FILE_DOWNLOAD",
                    metaJson: { fileName: item.fileName, storageKey },
                },
            });
        }
        return { signedUrl, expiresInSeconds: expiresIn, fileName: item.fileName };
    }
    /**
     * Generates an authorized time-limited preview URL via the StorageProvider.
     */
    static async getPreviewUrl(options) {
        const item = await this.getItem(options.fileId, options.tenantId, options.userId, options.isSuper, options.userRoles, options.userPermissions);
        if (item.type === "FOLDER" || item.isFolder) {
            const err = new Error("Cannot preview a folder.");
            err.status = 400;
            throw err;
        }
        const latestVersion = item.versions?.[0];
        const storageKey = latestVersion?.storageKey || item.filePath;
        const isLegacyLocal = String(item.storageDisk || "").toUpperCase() === "LOCAL";
        const storageProvider = isLegacyLocal
            ? storage_provider_factory_1.StorageProviderFactory.getLocalProvider()
            : await storage_provider_factory_1.StorageProviderFactory.getProviderForTenant(item.tenantId || null);
        const expiresIn = options.expiresInSeconds || 300;
        const signedUrl = await storageProvider.getSignedPreviewUrl(storageKey, item.mimeType, expiresIn);
        if (options.tenantId) {
            await prisma.fileActivity.create({
                data: {
                    fileId: item.id,
                    tenantId: options.tenantId,
                    actorId: options.userId,
                    action: "FILE_PREVIEW",
                    metaJson: { fileName: item.fileName, mimeType: item.mimeType },
                },
            });
        }
        return { signedUrl, expiresInSeconds: expiresIn, mimeType: item.mimeType };
    }
    /**
     * Create an ACL share for a file (requires MANAGER/OWNER share permission)
     */
    static async shareItem(options) {
        const { file } = await file_acl_service_1.FileAclService.verifyPermission({
            fileId: options.fileId,
            tenantId: options.tenantId,
            userId: options.sharedBy,
            action: "share",
            isSuper: Boolean(options.isSuper),
            userRoles: options.userRoles || [],
            userPermissions: options.userPermissions || [],
        });
        if (!file || file.deletedAt || file.status === "TRASHED") {
            const err = new Error("File not found.");
            err.status = 404;
            throw err;
        }
        if (!options.isSuper && file.tenantId !== options.tenantId) {
            const err = new Error("File not found.");
            err.status = 404;
            throw err;
        }
        const share = await prisma.fileShare.create({
            data: {
                fileId: options.fileId,
                tenantId: file.tenantId ?? options.tenantId,
                sharedWith: options.sharedWith || null,
                sharedRole: options.sharedRole || null,
                accessLevel: options.accessLevel || "view",
                sharedBy: options.sharedBy,
                expiresAt: options.expiresAt || null,
            },
        });
        if (file.tenantId || options.tenantId) {
            try {
                (0, socket_1.broadcastToTenant)((file.tenantId || options.tenantId), "file:shared", {
                    fileId: file.id,
                    shareId: share.id,
                    sharedWith: share.sharedWith,
                });
            }
            catch { }
        }
        return share;
    }
    /**
     * List active shares for a file
     */
    static async listShares(fileId, tenantId, isSuper = false, userId, userRoles, userPermissions) {
        if (!userId) {
            const err = new Error("Authenticated user context required.");
            err.status = 401;
            throw err;
        }
        const { file } = await file_acl_service_1.FileAclService.verifyPermission({
            fileId,
            tenantId,
            userId,
            action: "view",
            isSuper,
            userRoles: userRoles || [],
            userPermissions: userPermissions || [],
        });
        if (!file)
            throw new Error("File not found");
        return prisma.fileShare.findMany({
            where: {
                fileId,
                revokedAt: null,
            },
            orderBy: { createdAt: "desc" },
        });
    }
    /**
     * Revoke an active share (requires MANAGER/OWNER manage_access permission on parent file)
     */
    static async revokeShare(shareId, tenantId, isSuper = false, userId, userRoles, userPermissions) {
        if (!userId) {
            const err = new Error("Authenticated user context required.");
            err.status = 401;
            throw err;
        }
        const share = await prisma.fileShare.findUnique({ where: { id: shareId } });
        if (!share)
            throw new Error("Share not found");
        if (!isSuper && share.tenantId !== tenantId)
            throw new Error("Forbidden");
        await file_acl_service_1.FileAclService.verifyPermission({
            fileId: share.fileId,
            tenantId,
            userId,
            action: "manage_access",
            isSuper,
            userRoles: userRoles || [],
            userPermissions: userPermissions || [],
        });
        return prisma.fileShare.update({
            where: { id: shareId },
            data: { revokedAt: new Date() },
        });
    }
    /**
     * Format byte sizes cleanly
     */
    static formatBytes(bytes, decimals = 1) {
        if (!bytes || bytes === 0)
            return "0 B";
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ["B", "KB", "MB", "GB", "TB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }
}
exports.FilesService = FilesService;
