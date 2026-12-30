"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRANCH_PHYSICAL_COLUMNS_SELECT = exports.organizationRouter = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const tenant_context_1 = require("../context/tenant-context");
const master_data_blueprint_1 = require("../blueprints/master-data.blueprint");
const announcements_routes_1 = require("./announcements.routes");
const document_types_routes_1 = require("./document-types.routes");
const data_scope_1 = require("../lib/data-scope");
const allowed_actions_1 = require("../lib/allowed-actions");
const organization_tree_service_1 = require("../services/organization-tree.service");
const reporting_manager_change_service_1 = require("../services/reporting-manager-change.service");
const prisma_1 = require("../prisma");
const media_service_1 = require("../services/media/media.service");
const integrity_hasher_1 = require("../services/storage/integrity-hasher");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const branch_geofence_validation_1 = require("../lib/branch-geofence-validation");
const org_hierarchy_validation_1 = require("../lib/org-hierarchy-validation");
const pagination_1 = require("../lib/pagination");
exports.organizationRouter = (0, express_1.Router)();
exports.organizationRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// M-P0-04: Enforce HR/Admin write RBAC on ALL mutating organization master-data routes
// (runs BEFORE normalizers/validators while preserving GET reads for employees)
const requireOrgWriteGuard = (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowedPermissions: [
        "hrm.organization.manage",
        "hrm.branches.manage",
        "hrm.departments.manage",
        "hrm.designations.manage",
        "hrm.holidays.manage",
        "hrm.award-types.manage",
    ],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to modify organization master data.",
});
const requireOrgMutationGuard = (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowReads: true,
    allowedPermissions: [
        "hrm.organization.manage",
        "hrm.branches.manage",
        "hrm.departments.manage",
        "hrm.designations.manage",
        "hrm.holidays.manage",
        "hrm.award-types.manage",
    ],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to modify organization master data.",
});
exports.BRANCH_PHYSICAL_COLUMNS_SELECT = {
    id: true,
    tenantId: true,
    name: true,
    code: true,
    address: true,
    phone: true,
    email: true,
    latitude: true,
    longitude: true,
    geofenceRadius: true,
    status: true,
    createdAt: true,
    updatedAt: true,
};
// =========================================================================
// 1. BRANCHES MASTER (/branches)
// =========================================================================
exports.organizationRouter.use("/branches", requireOrgMutationGuard, branch_geofence_validation_1.validateBranchGeofenceMiddleware, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "branch",
    entityName: "Branch",
    permissionPrefix: "hrm.branches",
    searchFields: ["name", "code", "email", "phone"],
    uniqueFields: ["code", "name"],
    select: exports.BRANCH_PHYSICAL_COLUMNS_SELECT,
    dependencyCheck: async (db, id, tenantId) => {
        const [empCount, deptCount] = await Promise.all([
            db.employee.count({ where: { branchId: id, tenantId } }),
            db.department.count({ where: { branchId: id, tenantId } }),
        ]);
        if (empCount > 0 || deptCount > 0) {
            return {
                canDelete: false,
                message: `Cannot delete Branch because ${empCount} employee(s) and ${deptCount} department(s) are assigned to it. Please deactivate/archive it instead.`,
            };
        }
        return { canDelete: true };
    },
}));
// =========================================================================
// 2. DEPARTMENTS MASTER (/departments)
// =========================================================================
exports.organizationRouter.use("/departments", requireOrgMutationGuard, org_hierarchy_validation_1.validateDepartmentHierarchyMiddleware, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "department",
    entityName: "Department",
    permissionPrefix: "hrm.departments",
    searchFields: ["name", "description"],
    uniqueFields: ["name"],
    include: {
        branch: { select: { id: true, name: true, code: true } },
    },
    dependencyCheck: async (db, id, tenantId) => {
        const [empCount, desigCount] = await Promise.all([
            db.employee.count({ where: { departmentId: id, tenantId } }),
            db.designation.count({ where: { departmentId: id, tenantId } }),
        ]);
        if (empCount > 0 || desigCount > 0) {
            return {
                canDelete: false,
                message: `Cannot delete Department because ${empCount} employee(s) and ${desigCount} designation(s) are assigned to it. Please deactivate/archive it instead.`,
            };
        }
        return { canDelete: true };
    },
}));
// =========================================================================
// 3. DESIGNATIONS MASTER (/designations)
// =========================================================================
exports.organizationRouter.use("/designations", requireOrgMutationGuard, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "designation",
    entityName: "Designation",
    permissionPrefix: "hrm.designations",
    searchFields: ["name", "description"],
    uniqueFields: ["name"],
    include: {
        department: {
            select: {
                id: true,
                name: true,
                branchId: true,
                branch: { select: { id: true, name: true } },
            },
        },
    },
    dependencyCheck: async (db, id, tenantId) => {
        const empCount = await db.employee.count({ where: { designationId: id, tenantId } });
        if (empCount > 0) {
            return {
                canDelete: false,
                message: `Cannot delete Designation because ${empCount} employee(s) are assigned to it. Please deactivate/archive it instead.`,
            };
        }
        return { canDelete: true };
    },
}));
// =========================================================================
// 4. AWARD TYPES MASTER (/award-types)
// =========================================================================
const awardTypeUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max for badges/icons
});
// Dedicated Award Type Image / Badge Upload Route
exports.organizationRouter.post("/award-types/upload", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, requireOrgWriteGuard, awardTypeUpload.single("file"), async (req, res) => {
    try {
        const file = req.file;
        if (!file) {
            return res.status(400).json({ error: "No image file provided in 'file' field" });
        }
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(403).json({ error: "Tenant context required for upload" });
        }
        // Authoritative magic bytes validation (PNG, JPEG, WebP, SVG)
        const validation = media_service_1.MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
        if (!validation.isValid) {
            return res.status(400).json({ error: validation.error || "Invalid file" });
        }
        const allowedImageMimes = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
        if (!allowedImageMimes.includes(validation.mimeType)) {
            return res.status(400).json({
                error: `Unsupported image format (${validation.mimeType}). Only PNG, JPG, WEBP, and SVG formats are permitted.`,
            });
        }
        const awardTypeId = req.body.awardTypeId
            ? String(req.body.awardTypeId).replace(/[^a-zA-Z0-9_-]/g, "")
            : "general";
        const uniqueFileName = `${Date.now()}-${crypto_1.default.randomBytes(4).toString("hex")}${validation.extension}`;
        const folder = `tenants/${tenantId}/award-types/${awardTypeId}`;
        const relativeFilePath = `uploads/${folder}/${uniqueFileName}`;
        const publicUrl = `/uploads/${folder}/${uniqueFileName}`;
        const uploadsRoot = (0, media_service_1.getUploadsRoot)();
        const targetDir = path_1.default.join(uploadsRoot, folder);
        if (!fs_1.default.existsSync(targetDir)) {
            fs_1.default.mkdirSync(targetDir, { recursive: true });
        }
        const fullDiskPath = path_1.default.join(targetDir, uniqueFileName);
        await fs_1.default.promises.writeFile(fullDiskPath, file.buffer);
        // Audit and track in mediaFiles
        const checksumSha = (0, integrity_hasher_1.computeSha256)(file.buffer);
        await prisma_1.prisma.mediaFile
            .create({
            data: {
                tenantId,
                storageDisk: "LOCAL",
                filePath: relativeFilePath,
                url: publicUrl,
                fileName: file.originalname,
                mimeType: validation.mimeType,
                fileSize: file.buffer.length,
                checksumSha,
                folder,
                tags: ["award-types", "badge"],
                uploadedBy: req.user?.userId || "system",
            },
        })
            .catch((err) => {
            console.warn("⚠️ Could not persist mediaFile record:", err.message);
        });
        return res.status(201).json({
            url: publicUrl,
            imageStoragePath: relativeFilePath,
            fileName: file.originalname,
            fileSize: file.size,
            mimeType: validation.mimeType,
        });
    }
    catch (err) {
        console.error("[Award Type Image Upload Error]:", err);
        return res.status(500).json({ error: err.message || "Failed to upload award type image" });
    }
});
const awardTypeNormalizer = async (req, _res, next) => {
    if (req.method === "POST" || req.method === "PUT") {
        if (req.body && req.body.title) {
            if (!req.body.name) {
                req.body.name = req.body.title;
            }
            delete req.body.title;
        }
    }
    next();
};
exports.organizationRouter.use("/award-types", requireOrgMutationGuard, awardTypeNormalizer, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "awardType",
    entityName: "AwardType",
    permissionPrefix: "hrm.award-types",
    searchFields: ["name", "description"],
    uniqueFields: ["name"],
    include: {
        _count: { select: { awards: true } },
        workflow: { select: { id: true, name: true, entityType: true, isActive: true } },
    },
    customCounts: async (db, tenantId) => {
        const [totalAwardsIssued, activeTypes] = await Promise.all([
            db.award.count({ where: { tenantId } }),
            db.awardType.count({ where: { tenantId, status: "active" } }),
        ]);
        return {
            totalAwardsIssued,
            activeTypes,
        };
    },
    dependencyCheck: async (db, id, tenantId) => {
        const count = await db.award.count({ where: { awardTypeId: id, tenantId } });
        if (count > 0) {
            return {
                canDelete: false,
                message: `Cannot delete Award Type because ${count} employee award(s) are linked to it. Please deactivate it instead to preserve recognition history.`,
            };
        }
        return { canDelete: true };
    },
}));
// =========================================================================
// 5. HOLIDAYS MASTER (/holidays)
// Middleware to normalize date and auto-populate year
// =========================================================================
const holidayDateNormalizer = async (req, res, next) => {
    if (req.method === "POST" || req.method === "PUT") {
        // Map title to name if needed and delete title to avoid Prisma unknown argument error
        if (req.body && req.body.title) {
            if (!req.body.name) {
                req.body.name = req.body.title;
            }
            delete req.body.title;
        }
        if (req.body && req.body.date) {
            const d = new Date(req.body.date);
            if (isNaN(d.getTime())) {
                return res.status(400).json({ error: "Invalid holiday date provided" });
            }
            req.body.date = d;
            if (!req.body.year) {
                req.body.year = d.getFullYear();
            }
        }
        // On POST creation, validate required fields and duplicate date
        if (req.method === "POST") {
            if (!req.body.name || !String(req.body.name).trim()) {
                return res.status(400).json({ error: "Holiday title is required" });
            }
            if (!req.body.date) {
                return res.status(400).json({ error: "Holiday date is required" });
            }
            // Check duplicate date in same tenant
            try {
                const tenantId = req.user?.tenantId;
                if (tenantId && req.body.date) {
                    const db = (0, tenant_context_1.getTenantDb)(req);
                    const startOfDay = new Date(req.body.date);
                    startOfDay.setHours(0, 0, 0, 0);
                    const endOfDay = new Date(req.body.date);
                    endOfDay.setHours(23, 59, 59, 999);
                    const existing = await db.holiday.findFirst({
                        where: {
                            tenantId,
                            date: { gte: startOfDay, lte: endOfDay },
                            status: "active",
                        },
                        select: { id: true, name: true },
                    });
                    if (existing) {
                        return res.status(400).json({
                            error: `An active holiday ('${existing.name}') is already scheduled for this date.`,
                        });
                    }
                }
            }
            catch (err) {
                console.warn("[holidayDateNormalizer] duplicate check warning:", err.message);
            }
        }
    }
    next();
};
// M-P1-14: Authoritative server-side GET /holidays with real search, branchId, type, year, pagination & resolved branch names
exports.organizationRouter.get("/holidays", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)(req);
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
        const search = String(req.query.search || "").trim();
        const typeFilter = String(req.query.type || "").trim();
        const branchIdFilter = String(req.query.branchId || "").trim();
        const yearFilter = String(req.query.year || "").trim();
        const statusFilter = String(req.query.status || "all").trim();
        const sortByRaw = String(req.query.sortBy || "date");
        const allowedSortFields = new Set(["date", "name", "type", "year", "status", "createdAt"]);
        const sortBy = allowedSortFields.has(sortByRaw) ? sortByRaw : "date";
        const sortOrder = String(req.query.sortOrder || "asc").toLowerCase() === "desc" ? "desc" : "asc";
        const andFilters = [{ tenantId }];
        if (statusFilter && statusFilter.toLowerCase() !== "all") {
            andFilters.push({ status: statusFilter });
        }
        if (yearFilter && yearFilter.toLowerCase() !== "all") {
            const y = Number(yearFilter);
            if (!Number.isNaN(y) && y > 1900) {
                andFilters.push({ year: y });
            }
        }
        if (typeFilter && typeFilter.toLowerCase() !== "all") {
            andFilters.push({
                type: { contains: typeFilter, mode: "insensitive" },
            });
        }
        if (branchIdFilter && branchIdFilter.toLowerCase() !== "all") {
            andFilters.push({
                OR: [
                    { branchIds: { has: branchIdFilter } },
                    { branchIds: { isEmpty: true } },
                ],
            });
        }
        if (search) {
            andFilters.push({
                OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { description: { contains: search, mode: "insensitive" } },
                    { type: { contains: search, mode: "insensitive" } },
                ],
            });
        }
        const where = { AND: andFilters };
        const [items, total, activeCount, inactiveCount, publicCount, optionalCount, branches] = await Promise.all([
            db.holiday.findMany({
                where,
                orderBy: { [sortBy]: sortOrder },
                skip: (page - 1) * limit,
                take: limit,
            }),
            db.holiday.count({ where }),
            db.holiday.count({ where: { tenantId, status: "active" } }),
            db.holiday.count({ where: { tenantId, status: "inactive" } }),
            db.holiday.count({
                where: {
                    tenantId,
                    status: "active",
                    OR: [
                        { type: { contains: "public", mode: "insensitive" } },
                        { type: { contains: "national", mode: "insensitive" } },
                        { type: { contains: "company", mode: "insensitive" } },
                    ],
                },
            }),
            db.holiday.count({
                where: {
                    tenantId,
                    status: "active",
                    OR: [
                        { type: { contains: "optional", mode: "insensitive" } },
                        { type: { contains: "restricted", mode: "insensitive" } },
                        { type: { contains: "religious", mode: "insensitive" } },
                    ],
                },
            }),
            db.branch.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
        ]);
        const branchMap = new Map(branches.map((b) => [b.id, { id: b.id, name: b.name }]));
        const enrichedItems = items.map((h) => {
            const ids = Array.isArray(h.branchIds) ? h.branchIds : [];
            const resolvedBranches = ids
                .map((id) => branchMap.get(id))
                .filter((b) => Boolean(b));
            const branchNames = resolvedBranches.map((b) => b.name);
            return {
                ...h,
                branch: resolvedBranches[0] || null,
                branches: resolvedBranches,
                branchNames,
                branchName: branchNames.length > 0 ? branchNames.join(", ") : "All Branches",
            };
        });
        const userContext = await (0, data_scope_1.resolveUserSecurityContext)(req.user?.userId, tenantId, req.user?.roles || [], db);
        const withActions = (0, allowed_actions_1.attachAllowedActions)("Generic", enrichedItems, userContext, req.user?.permissions || []);
        return res.json({
            data: withActions,
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            counts: {
                total: activeCount + inactiveCount,
                active: activeCount,
                inactive: inactiveCount,
                public: publicCount,
                optional: optionalCount,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch holidays." });
    }
});
exports.organizationRouter.use("/holidays", requireOrgMutationGuard, holidayDateNormalizer, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "holiday",
    entityName: "Holiday",
    permissionPrefix: "hrm.holidays",
    searchFields: ["name", "description", "type"],
    filterFields: ["year", "type", "branchId"],
    uniqueFields: [],
    customCounts: async (db, tenantId) => {
        const [publicCount, optionalCount] = await Promise.all([
            db.holiday.count({
                where: {
                    tenantId,
                    status: "active",
                    OR: [
                        { type: { contains: "public", mode: "insensitive" } },
                        { type: { contains: "national", mode: "insensitive" } },
                        { type: { contains: "company", mode: "insensitive" } },
                    ],
                },
            }),
            db.holiday.count({
                where: {
                    tenantId,
                    status: "active",
                    OR: [
                        { type: { contains: "optional", mode: "insensitive" } },
                        { type: { contains: "restricted", mode: "insensitive" } },
                        { type: { contains: "religious", mode: "insensitive" } },
                    ],
                },
            }),
        ]);
        return { public: publicCount, optional: optionalCount };
    },
}));
// 5.1 HOLIDAY TYPES MASTER (/holiday-types)
exports.organizationRouter.use("/holiday-types", requireOrgMutationGuard, (0, master_data_blueprint_1.createMasterDataRouter)({
    modelName: "holidayType",
    entityName: "HolidayType",
    permissionPrefix: "hrm.holidays",
    searchFields: ["name", "description"],
    uniqueFields: ["name"],
    dependencyCheck: async (db, id, tenantId) => {
        const type = await db.holidayType.findUnique({ where: { id } });
        if (type) {
            const count = await db.holiday.count({
                where: {
                    tenantId,
                    type: { equals: type.name, mode: "insensitive" },
                },
            });
            if (count > 0) {
                return {
                    canDelete: false,
                    message: `Cannot delete Holiday Type '${type.name}' because it is assigned to ${count} existing holiday(s). Please reassign or de-activate it instead.`,
                };
            }
        }
        return { canDelete: true };
    },
}));
// =========================================================================
// 6. ANNOUNCEMENTS (/announcements)
// =========================================================================
exports.organizationRouter.use("/announcements", announcements_routes_1.announcementsRouter);
exports.organizationRouter.use("/document-types", document_types_routes_1.documentTypesRouter);
// =========================================================================
// 7. HR ORGANIZATION TREE & HIERARCHY SUITE
// Authoritative endpoints for interactive Employee & Department org charts
// =========================================================================
// 7.1 Employee Hierarchy Tree (/tree/employees)
exports.organizationRouter.get("/tree/employees", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const result = await organization_tree_service_1.OrganizationTreeService.getEmployeeHierarchy(tenantId, req.query);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 7.2 Department Hierarchy (/tree/departments)
exports.organizationRouter.get("/tree/departments", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const result = await organization_tree_service_1.OrganizationTreeService.getDepartmentHierarchy(tenantId);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 7.3 Hierarchy Summary KPI Metrics (/tree/summary)
exports.organizationRouter.get("/tree/summary", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const summary = await organization_tree_service_1.OrganizationTreeService.getHierarchySummary(tenantId);
        return res.json(summary);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 7.4 Detailed Employee Node Profile for Slide-Over Drawer (/tree/employee/:id)
exports.organizationRouter.get("/tree/employee/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const detail = await organization_tree_service_1.OrganizationTreeService.getEmployeeTreeDetail(tenantId, req.params.id);
        if (!detail) {
            return res.status(404).json({ error: "Employee not found in organization hierarchy" });
        }
        return res.json(detail);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 7.5 Backward-Compatible Full Structure (/structure)
exports.organizationRouter.get("/structure", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const [empResult, deptResult, summary] = await Promise.all([
            organization_tree_service_1.OrganizationTreeService.getEmployeeHierarchy(tenantId, req.query),
            organization_tree_service_1.OrganizationTreeService.getDepartmentHierarchy(tenantId),
            organization_tree_service_1.OrganizationTreeService.getHierarchySummary(tenantId),
        ]);
        const db = (0, tenant_context_1.getTenantDb)();
        const [branches, departments, designations] = await Promise.all([
            db.branch.findMany({ where: { tenantId }, orderBy: { name: "asc" }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.department.findMany({ where: { tenantId }, orderBy: { name: "asc" }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.designation.findMany({ where: { tenantId }, orderBy: { name: "asc" }, take: (0, pagination_1.resolveSafeTake)(req) }),
        ]);
        return res.json({
            branches,
            departments,
            designations,
            orgChart: empResult.orgChart,
            unassigned: empResult.unassigned,
            departmentTree: deptResult.departments,
            stats: {
                totalBranches: summary.totalBranches,
                totalDepartments: summary.totalDepartments,
                totalDesignations: summary.totalDesignations,
                totalEmployees: summary.totalEmployees,
                activeEmployees: summary.activeEmployees,
                totalManagers: summary.totalManagers,
                topExecutivesCount: summary.topExecutivesCount,
                maxHierarchyDepth: summary.maxHierarchyDepth,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 8. REPORTING MANAGER CHANGE REQUESTS & WORKFLOW (PHASE 3.4)
// =========================================================================
// 8.1 Submit Reporting Manager Change Request
// POST /manager-change-request & POST /manager-changes
const handleCreateManagerChange = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const actorUserId = req.user?.userId || "system";
        const { employeeId, newManagerId, effectiveDate, reason, attachmentId, submitNow } = req.body;
        if (!employeeId) {
            return res.status(400).json({ error: "Target employeeId is required." });
        }
        if (!effectiveDate) {
            return res.status(400).json({ error: "effectiveDate is required." });
        }
        if (!reason || String(reason).trim().length === 0) {
            return res.status(400).json({ error: "A justification reason is mandatory." });
        }
        const result = await reporting_manager_change_service_1.ReportingManagerChangeService.createRequest({
            tenantId,
            actorUserId,
            employeeId,
            newManagerId: newManagerId || null,
            effectiveDate,
            reason,
            attachmentId: attachmentId || null,
            submitNow: submitNow !== false,
        });
        return res.status(201).json({ success: true, ...result });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.organizationRouter.post("/manager-change-request", auth_1.requireAuth, requireOrgWriteGuard, handleCreateManagerChange);
exports.organizationRouter.post("/manager-changes", auth_1.requireAuth, requireOrgWriteGuard, handleCreateManagerChange);
// 8.2 Manager Change Overview KPI Metrics
// GET /manager-changes/overview
exports.organizationRouter.get("/manager-changes/overview", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const overview = await reporting_manager_change_service_1.ReportingManagerChangeService.getOverview(tenantId);
        return res.json({ success: true, ...overview });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 8.3 List Manager Change Requests
// GET /manager-changes
exports.organizationRouter.get("/manager-changes", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const result = await reporting_manager_change_service_1.ReportingManagerChangeService.getRequests(tenantId, req.query);
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 8.4 Get Single Request Detail
// GET /manager-changes/:id
exports.organizationRouter.get("/manager-changes/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const transfer = await db.employeeTransfer.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        position: true,
                        department: { select: { id: true, name: true } },
                        branch: { select: { id: true, name: true } },
                    },
                },
            },
        });
        if (!transfer) {
            return res.status(404).json({ error: "Manager change request not found." });
        }
        let oldManager = null;
        let newManager = null;
        if (transfer.oldManagerId) {
            oldManager = await db.employee.findFirst({
                where: { id: transfer.oldManagerId, tenantId },
                select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
            });
        }
        if (transfer.newManagerId) {
            newManager = await db.employee.findFirst({
                where: { id: transfer.newManagerId, tenantId },
                select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true },
            });
        }
        return res.json({
            success: true,
            request: {
                ...transfer,
                oldManager,
                newManager,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// 8.5 Review / Action Manager Change Request (APPROVE, REJECT, REQUEST_CORRECTION)
// POST /manager-changes/:id/action
exports.organizationRouter.post("/manager-changes/:id/action", auth_1.requireAuth, (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowedPermissions: ["hrm.organization.manage", "hrm.employees.manage"],
    deniedMessage: "Forbidden: HR Administrator privileges are required to action reporting manager changes.",
}), async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const actorUserId = req.user?.userId || "system";
        const { action, comments } = req.body;
        if (!action || !["APPROVE", "REJECT", "REQUEST_CORRECTION"].includes(action)) {
            return res.status(400).json({
                error: "Invalid action. Must be one of 'APPROVE', 'REJECT', 'REQUEST_CORRECTION'.",
            });
        }
        const result = await reporting_manager_change_service_1.ReportingManagerChangeService.reviewRequest({
            tenantId,
            actorUserId,
            requestId: req.params.id,
            action,
            comments,
        });
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// 8.6 Get Employee Historical Manager Changes for Slide-Over Drawer
// GET /tree/employee/:id/manager-history
exports.organizationRouter.get("/tree/employee/:id/manager-history", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const history = await reporting_manager_change_service_1.ReportingManagerChangeService.getEmployeeManagerHistory(tenantId, req.params.id);
        return res.json({ success: true, history });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 9. CAREER PAGE SEO CONFIGURATION (GET / PUT /career-seo)
// Persists tenant career portal meta tags & social image in PostgreSQL
// =========================================================================
exports.organizationRouter.get("/career-seo", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const [tenant, setting] = await Promise.all([
            prisma_1.prisma.tenant.findUnique({
                where: { id: tenantId },
                select: { id: true, name: true, slug: true },
            }),
            prisma_1.prisma.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "career_page_seo",
                },
            }),
        ]);
        const value = setting?.valueJson || {};
        return res.json({
            success: true,
            data: {
                metaTitle: value.metaTitle || "",
                metaKeywords: value.metaKeywords || "",
                metaDescription: value.metaDescription || "",
                metaSocialImage: value.metaSocialImage || "",
                tenantName: tenant?.name || "",
                tenantSlug: tenant?.slug || "",
                updatedAt: setting?.updatedAt || null,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Career Page SEO" });
    }
});
exports.organizationRouter.put("/career-seo", auth_1.requireAuth, (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowedPermissions: ["tenant.settings.manage", "hrm.recruitment.manage"],
    deniedMessage: "Forbidden: Workspace or HR Administrator privileges are required to update Career Page SEO.",
}), async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const metaTitle = String(req.body?.metaTitle || "").trim();
        const metaKeywords = String(req.body?.metaKeywords || "").trim();
        const metaDescription = String(req.body?.metaDescription || "").trim();
        const metaSocialImage = typeof req.body?.metaSocialImage === "string" ? req.body.metaSocialImage.trim() : "";
        if (!metaTitle) {
            return res.status(400).json({ error: "Meta Title is required." });
        }
        if (!metaKeywords) {
            return res.status(400).json({ error: "Meta Keywords are required." });
        }
        if (!metaDescription) {
            return res.status(400).json({ error: "Meta Description is required." });
        }
        const payload = {
            metaTitle,
            metaKeywords,
            metaDescription,
            metaSocialImage,
        };
        const existing = await prisma_1.prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                key: "career_page_seo",
            },
        });
        const saved = existing
            ? await prisma_1.prisma.setting.update({
                where: { id: existing.id },
                data: {
                    valueJson: payload,
                    updatedBy: actorId,
                    version: { increment: 1 },
                },
            })
            : await prisma_1.prisma.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "career_seo",
                    key: "career_page_seo",
                    valueJson: payload,
                    valueType: "json",
                    isSecret: false,
                    updatedBy: actorId,
                },
            });
        return res.json({
            success: true,
            message: "Career Page SEO settings saved and applied live.",
            data: {
                ...payload,
                updatedAt: saved.updatedAt,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save Career Page SEO" });
    }
});
