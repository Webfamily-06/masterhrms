import { Router, Response } from "express";
import multer from "multer";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { getTenantDb } from "../context/tenant-context";
import { createMasterDataRouter } from "../blueprints/master-data.blueprint";
import { announcementsRouter } from "./announcements.routes";
import { documentTypesRouter } from "./document-types.routes";
import { resolveUserSecurityContext, buildDataScopePrismaFilter } from "../lib/data-scope";
import { attachAllowedActions } from "../lib/allowed-actions";
import { applyFieldSecurityMask } from "../lib/field-security";
import { OrganizationTreeService } from "../services/organization-tree.service";
import { ReportingManagerChangeService } from "../services/reporting-manager-change.service";
import { prisma } from "../prisma";
import { MediaService, getUploadsRoot } from "../services/media/media.service";
import { computeSha256 } from "../services/storage/integrity-hasher";
import { requireHrAdminGuard } from "../middleware/domain-rbac.middleware";
import { validateBranchGeofenceMiddleware } from "../lib/branch-geofence-validation";
import { validateDepartmentHierarchyMiddleware } from "../lib/org-hierarchy-validation";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const organizationRouter = Router();

organizationRouter.use(requireAuth, resolveTenantContext);

// M-P0-04: Enforce HR/Admin write RBAC on ALL mutating organization master-data routes
// (runs BEFORE normalizers/validators while preserving GET reads for employees)
const requireOrgWriteGuard = requireHrAdminGuard({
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

const requireOrgMutationGuard = requireHrAdminGuard({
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

export const BRANCH_PHYSICAL_COLUMNS_SELECT = {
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
organizationRouter.use(
  "/branches",
  requireOrgMutationGuard,
  validateBranchGeofenceMiddleware,
  createMasterDataRouter({
    modelName: "branch",
    entityName: "Branch",
    permissionPrefix: "hrm.branches",
    searchFields: ["name", "code", "email", "phone"],
    uniqueFields: ["code", "name"],
    select: BRANCH_PHYSICAL_COLUMNS_SELECT,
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
  })
);

// =========================================================================
// 2. DEPARTMENTS MASTER (/departments)
// =========================================================================
organizationRouter.use(
  "/departments",
  requireOrgMutationGuard,
  validateDepartmentHierarchyMiddleware,
  createMasterDataRouter({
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
  })
);

// =========================================================================
// 3. DESIGNATIONS MASTER (/designations)
// =========================================================================
organizationRouter.use(
  "/designations",
  requireOrgMutationGuard,
  createMasterDataRouter({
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
  })
);

// =========================================================================
// 4. AWARD TYPES MASTER (/award-types)
// =========================================================================
const awardTypeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max for badges/icons
});

// Dedicated Award Type Image / Badge Upload Route
organizationRouter.post(
  "/award-types/upload",
  requireAuth,
  resolveTenantContext,
  requireOrgWriteGuard,
  awardTypeUpload.single("file"),
  async (req: AuthRequest, res: Response) => {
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
      const validation = MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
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

      const uniqueFileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${validation.extension}`;
      const folder = `tenants/${tenantId}/award-types/${awardTypeId}`;
      const relativeFilePath = `uploads/${folder}/${uniqueFileName}`;
      const publicUrl = `/uploads/${folder}/${uniqueFileName}`;

      const uploadsRoot = getUploadsRoot();
      const targetDir = path.join(uploadsRoot, folder);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const fullDiskPath = path.join(targetDir, uniqueFileName);
      await fs.promises.writeFile(fullDiskPath, file.buffer);

      // Audit and track in mediaFiles
      const checksumSha = computeSha256(file.buffer);
      await prisma.mediaFile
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
    } catch (err: any) {
      console.error("[Award Type Image Upload Error]:", err);
      return res.status(500).json({ error: err.message || "Failed to upload award type image" });
    }
  }
);

const awardTypeNormalizer = async (req: any, _res: any, next: any) => {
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

organizationRouter.use(
  "/award-types",
  requireOrgMutationGuard,
  awardTypeNormalizer,
  createMasterDataRouter({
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
  })
);

// =========================================================================
// 5. HOLIDAYS MASTER (/holidays)
// Middleware to normalize date and auto-populate year
// =========================================================================
const ALLOWED_BUILTIN_HOLIDAY_TYPES = new Set([
  "public",
  "public holiday",
  "national",
  "company",
  "company-specific",
  "optional",
  "optional holiday",
  "restricted",
  "restricted holiday",
  "religious",
  "regional",
  "state",
  "festival",
  "floating",
  "statutory",
]);

function parseHolidayUtcDate(raw: unknown): Date | null {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return new Date(Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate(), 0, 0, 0, 0));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
        return null;
      }
      return dt;
    }
    const dt = new Date(trimmed);
    if (Number.isNaN(dt.getTime())) return null;
    return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 0, 0, 0, 0));
  }
  return null;
}

function doBranchScopesOverlap(a: string[], b: string[]): boolean {
  const listA = Array.isArray(a) ? a.filter(Boolean) : [];
  const listB = Array.isArray(b) ? b.filter(Boolean) : [];
  if (listA.length === 0 || listB.length === 0) return true;
  return listA.some((id) => listB.includes(id));
}

const holidayDateNormalizer = async (req: any, res: any, next: any) => {
  if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
    // Map title to name if needed and delete title to avoid Prisma unknown argument error
    if (req.body && req.body.title) {
      if (!req.body.name) {
        req.body.name = req.body.title;
      }
      delete req.body.title;
    }

    const tenantId = req.user?.tenantId;
    const db = getTenantDb(req);
    const pathSegments = String(req.path || "").split("/").filter(Boolean);
    const targetId =
      req.method === "PUT" || req.method === "PATCH"
        ? req.params?.id || pathSegments[0] || null
        : null;

    if (req.body && req.body.date !== undefined) {
      const utcDate = parseHolidayUtcDate(req.body.date);
      if (!utcDate) {
        return res.status(400).json({ error: "Invalid holiday date provided" });
      }
      // P4-HR05-002: Normalize date to UTC midnight and ALWAYS recompute UTC year
      req.body.date = utcDate;
      req.body.year = utcDate.getUTCFullYear();
    }

    if (req.method === "POST") {
      if (!req.body?.name || !String(req.body.name).trim()) {
        return res.status(400).json({ error: "Holiday title is required" });
      }
      if (!req.body?.date) {
        return res.status(400).json({ error: "Holiday date is required" });
      }
    }

    // P4-HR05-002: Validate holiday type against allowed built-in or tenant custom HolidayType
    if (req.body && req.body.type !== undefined) {
      const rawType = String(req.body.type ?? "").trim();
      if (!rawType) {
        return res.status(400).json({
          error: "Holiday type cannot be empty.",
          code: "INVALID_HOLIDAY_TYPE",
        });
      }
      if (!ALLOWED_BUILTIN_HOLIDAY_TYPES.has(rawType.toLowerCase())) {
        let customTypeMatch: any = null;
        if (tenantId && db?.holidayType?.findFirst) {
          customTypeMatch = await db.holidayType
            .findFirst({
              where: {
                tenantId,
                status: "active",
                name: { equals: rawType, mode: "insensitive" },
              },
              select: { id: true },
            })
            .catch(() => null);
        }
        if (!customTypeMatch) {
          return res.status(400).json({
            error: `Invalid holiday type '${rawType}'. Use a standard holiday category or a configured tenant holiday type.`,
            code: "INVALID_HOLIDAY_TYPE",
          });
        }
      }
      req.body.type = rawType;
    }

    // P4-HR05-002: Validate branchIds belong to the authenticated tenantId
    if (req.body && req.body.branchIds !== undefined) {
      if (!Array.isArray(req.body.branchIds)) {
        return res.status(400).json({
          error: "branchIds must be an array of branch IDs.",
          code: "INVALID_BRANCH_IDS",
        });
      }
      const cleanedBranchIds: string[] = Array.from(
        new Set<string>(req.body.branchIds.map((b: any) => String(b || "").trim()).filter(Boolean))
      );
      if (cleanedBranchIds.length > 0 && tenantId) {
        const validBranches = await db.branch.findMany({
          where: { tenantId, id: { in: cleanedBranchIds } },
          select: { id: true },
          take: 500,
        });
        if (validBranches.length !== cleanedBranchIds.length) {
          return res.status(400).json({
            error: "One or more branchIds do not belong to this organization.",
            code: "INVALID_BRANCH_IDS",
          });
        }
      }
      req.body.branchIds = cleanedBranchIds;
    }

    // P4-HR05-002: Enforce branch-scoped UTC duplicate-date check on BOTH POST and PUT/PATCH
    if (tenantId) {
      let existingTarget: { id: string; date: Date; branchIds: string[]; status: string } | null = null;
      if (targetId) {
        existingTarget = await db.holiday.findFirst({
          where: { id: targetId, tenantId },
          select: { id: true, date: true, branchIds: true, status: true },
        });
        if (!existingTarget) {
          return res.status(404).json({ error: "Holiday not found" });
        }
      }

      const effectiveDate: Date | null =
        req.body?.date instanceof Date
          ? req.body.date
          : existingTarget?.date
            ? parseHolidayUtcDate(existingTarget.date)
            : null;
      const effectiveBranchIds: string[] =
        req.body?.branchIds !== undefined
          ? req.body.branchIds
          : Array.isArray(existingTarget?.branchIds)
            ? existingTarget.branchIds
            : [];
      const effectiveStatus = String(
        req.body?.status !== undefined ? req.body.status : existingTarget?.status || "active"
      ).toLowerCase();

      if (effectiveDate && effectiveStatus === "active") {
        const startOfDay = new Date(
          Date.UTC(
            effectiveDate.getUTCFullYear(),
            effectiveDate.getUTCMonth(),
            effectiveDate.getUTCDate(),
            0,
            0,
            0,
            0
          )
        );
        const endOfDay = new Date(
          Date.UTC(
            effectiveDate.getUTCFullYear(),
            effectiveDate.getUTCMonth(),
            effectiveDate.getUTCDate(),
            23,
            59,
            59,
            999
          )
        );

        const sameDateHolidays = await db.holiday.findMany({
          where: {
            tenantId,
            date: { gte: startOfDay, lte: endOfDay },
            status: "active",
            ...(targetId ? { NOT: { id: targetId } } : {}),
          },
          select: { id: true, name: true, branchIds: true },
          take: 500,
        });

        const conflicting = (Array.isArray(sameDateHolidays) ? sameDateHolidays : []).find((h: any) =>
          doBranchScopesOverlap(effectiveBranchIds, Array.isArray(h.branchIds) ? h.branchIds : [])
        );
        if (conflicting) {
          return res.status(409).json({
            error: `An active holiday ('${conflicting.name}') is already scheduled for this date and branch scope.`,
            code: "DUPLICATE_HOLIDAY_DATE",
          });
        }
      }
    }
  }
  next();
};

// M-P1-14: Authoritative server-side GET /holidays with real search, branchId, type, year, pagination & resolved branch names
organizationRouter.get("/holidays", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const db = getTenantDb(req);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const search = String(req.query.search || "").trim();
    const typeFilter = String(req.query.type || "").trim();
    const branchIdFilter = String(req.query.branchId || "").trim();
    const yearFilter = String(req.query.year || "").trim();
    const statusFilter = String(req.query.status || "all").trim();
    const fromDateFilter = String(req.query.fromDate || "").trim();
    const toDateFilter = String(req.query.toDate || "").trim();
    const sortByRaw = String(req.query.sortBy || "date");
    const allowedSortFields = new Set(["date", "name", "type", "year", "status", "createdAt"]);
    const sortBy = allowedSortFields.has(sortByRaw) ? sortByRaw : "date";
    const sortOrder = String(req.query.sortOrder || "asc").toLowerCase() === "desc" ? "desc" : "asc";

    const andFilters: any[] = [{ tenantId }];

    if (statusFilter && statusFilter.toLowerCase() !== "all") {
      andFilters.push({ status: statusFilter });
    }

    if (yearFilter && yearFilter.toLowerCase() !== "all") {
      const y = Number(yearFilter);
      if (!Number.isNaN(y) && y > 1900) {
        andFilters.push({ year: y });
      }
    }

    if (fromDateFilter) {
      const fromUtc = parseHolidayUtcDate(fromDateFilter);
      if (fromUtc) {
        andFilters.push({ date: { gte: fromUtc } });
      }
    }

    if (toDateFilter) {
      const toUtc = parseHolidayUtcDate(toDateFilter);
      if (toUtc) {
        const toEndUtc = new Date(
          Date.UTC(toUtc.getUTCFullYear(), toUtc.getUTCMonth(), toUtc.getUTCDate(), 23, 59, 59, 999)
        );
        andFilters.push({ date: { lte: toEndUtc } });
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

    const [items, total, activeCount, inactiveCount, publicCount, optionalCount, branches] =
      await Promise.all([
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
          take: 500,
        }),
      ]);

    const branchMap = new Map<string, { id: string; name: string }>(
      branches.map((b: any) => [b.id, { id: b.id, name: b.name }])
    );

    const enrichedItems = items.map((h: any) => {
      const ids: string[] = Array.isArray(h.branchIds) ? h.branchIds : [];
      const resolvedBranches = ids
        .map((id) => branchMap.get(id))
        .filter((b): b is { id: string; name: string } => Boolean(b));
      const branchNames = resolvedBranches.map((b) => b.name);
      return {
        ...h,
        branch: resolvedBranches[0] || null,
        branches: resolvedBranches,
        branchNames,
        branchName: branchNames.length > 0 ? branchNames.join(", ") : "All Branches",
      };
    });

    const userContext = await resolveUserSecurityContext(
      req.user?.userId!,
      tenantId,
      req.user?.roles || [],
      db
    );
    const withActions = attachAllowedActions(
      "Generic",
      enrichedItems,
      userContext,
      req.user?.permissions || []
    );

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
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch holidays." });
  }
});

organizationRouter.use(
  "/holidays",
  requireOrgMutationGuard,
  holidayDateNormalizer,
  createMasterDataRouter({
    modelName: "holiday",
    entityName: "Holiday",
    permissionPrefix: "hrm.holidays",
    searchFields: ["name", "description", "type"],
    filterFields: ["year", "type", "branchId"],
    uniqueFields: [],
    customCounts: async (db: any, tenantId: string) => {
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
  })
);

// 5.1 HOLIDAY TYPES MASTER (/holiday-types)
organizationRouter.use(
  "/holiday-types",
  requireOrgMutationGuard,
  createMasterDataRouter({
    modelName: "holidayType",
    entityName: "HolidayType",
    permissionPrefix: "hrm.holidays",
    searchFields: ["name", "description"],
    uniqueFields: ["name"],
    dependencyCheck: async (db: any, id: string, tenantId: string) => {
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
  })
);

// =========================================================================
// 6. ANNOUNCEMENTS (/announcements)
// =========================================================================
organizationRouter.use("/announcements", announcementsRouter);
organizationRouter.use("/document-types", documentTypesRouter);

// =========================================================================
// 7. HR ORGANIZATION TREE & HIERARCHY SUITE
// Authoritative endpoints for interactive Employee & Department org charts
// =========================================================================

// 7.1 Employee Hierarchy Tree (/tree/employees)
organizationRouter.get(
  "/tree/employees",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const result = await OrganizationTreeService.getEmployeeHierarchy(tenantId, req.query as any);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 7.2 Department Hierarchy (/tree/departments)
organizationRouter.get(
  "/tree/departments",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const result = await OrganizationTreeService.getDepartmentHierarchy(tenantId);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 7.3 Hierarchy Summary KPI Metrics (/tree/summary)
organizationRouter.get(
  "/tree/summary",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const summary = await OrganizationTreeService.getHierarchySummary(tenantId);
      return res.json(summary);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 7.4 Detailed Employee Node Profile for Slide-Over Drawer (/tree/employee/:id)
organizationRouter.get(
  "/tree/employee/:id",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const detail = await OrganizationTreeService.getEmployeeTreeDetail(tenantId, req.params.id);
      if (!detail) {
        return res.status(404).json({ error: "Employee not found in organization hierarchy" });
      }
      return res.json(detail);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 7.5 Backward-Compatible Full Structure (/structure)
organizationRouter.get(
  "/structure",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const [empResult, deptResult, summary] = await Promise.all([
        OrganizationTreeService.getEmployeeHierarchy(tenantId, req.query as any),
        OrganizationTreeService.getDepartmentHierarchy(tenantId),
        OrganizationTreeService.getHierarchySummary(tenantId),
      ]);

      const db = getTenantDb();
      const [branches, departments, designations] = await Promise.all([
        db.branch.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req) }),
        db.department.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req) }),
        db.designation.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req) }),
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
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// =========================================================================
// 8. REPORTING MANAGER CHANGE REQUESTS & WORKFLOW (PHASE 3.4)
// =========================================================================

// 8.1 Submit Reporting Manager Change Request
// POST /manager-change-request & POST /manager-changes
const handleCreateManagerChange = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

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

    const result = await ReportingManagerChangeService.createRequest({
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
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
};

organizationRouter.post("/manager-change-request", requireAuth, requireOrgWriteGuard, handleCreateManagerChange);
organizationRouter.post("/manager-changes", requireAuth, requireOrgWriteGuard, handleCreateManagerChange);

function isOrgManagerChangeHrAdmin(req: AuthRequest): boolean {
  const user = req.user;
  if (!user) return false;
  const roles = (user.roles || []).map((r: string) => String(r || "").toLowerCase().trim());
  const wsRole = String((user as any).workspaceRole || "").toLowerCase().trim();
  const perms = user.permissions || [];
  const denied = new Set(
    ((user as any).deniedPermissions || []).map((p: string) => String(p || "").toLowerCase().trim())
  );
  if (denied.has("hrm.organization.manage") && denied.has("hrm.employees.manage")) {
    return false;
  }
  const adminRoles = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "company_admin",
    "owner",
    "admin",
    "hr_admin",
    "hr_manager",
    "workspace admin",
    "tenant admin",
    "company admin",
    "hr admin",
    "hr manager",
  ]);
  if (roles.some((r: string) => adminRoles.has(r)) || adminRoles.has(wsRole)) {
    return true;
  }
  return perms.some((p: string) =>
    ["*", "hrm.organization.manage", "hrm.employees.manage", "hrm.employees.manage_all"].includes(p)
  );
}

async function resolveOrgCallerEmployee(req: AuthRequest, tenantId: string) {
  const userId = req.user?.userId;
  const email = req.user?.email;
  if (!userId && !email) return null;
  const db = getTenantDb(req);
  return db.employee.findFirst({
    where: {
      tenantId,
      OR: [
        ...(userId ? [{ userId }] : []),
        ...(email ? [{ email }] : []),
      ],
    },
    select: { id: true, managerId: true },
  });
}

// 8.2 Manager Change Overview KPI Metrics
// GET /manager-changes/overview
organizationRouter.get(
  "/manager-changes/overview",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
      if (!isOrgManagerChangeHrAdmin(req)) {
        return res.status(403).json({
          error: "Forbidden: HR or Workspace Administrator privileges are required to view manager change overview.",
        });
      }

      const overview = await ReportingManagerChangeService.getOverview(tenantId);
      return res.json({ success: true, ...overview });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 8.3 List Manager Change Requests
// GET /manager-changes
organizationRouter.get(
  "/manager-changes",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      if (isOrgManagerChangeHrAdmin(req)) {
        const result = await ReportingManagerChangeService.getRequests(tenantId, req.query as any);
        return res.json({ success: true, ...result });
      }

      const callerEmp = await resolveOrgCallerEmployee(req, tenantId);
      if (!callerEmp) {
        return res.status(403).json({
          error: "Forbidden: HR or Workspace Administrator privileges are required to list manager change requests.",
        });
      }

      const result = await ReportingManagerChangeService.getRequests(tenantId, req.query as any);
      const rawItems = Array.isArray((result as any)?.requests)
        ? (result as any).requests
        : Array.isArray((result as any)?.data)
          ? (result as any).data
          : [];
      const scopedItems = rawItems.filter(
        (item: any) =>
          item.employeeId === callerEmp.id ||
          item.oldManagerId === callerEmp.id ||
          item.newManagerId === callerEmp.id ||
          item.requestedBy === req.user?.userId
      );

      return res.json({
        success: true,
        ...result,
        ...(Array.isArray((result as any)?.requests) ? { requests: scopedItems } : {}),
        ...(Array.isArray((result as any)?.data) ? { data: scopedItems } : {}),
        total: scopedItems.length,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 8.4 Get Single Request Detail
// GET /manager-changes/:id
organizationRouter.get(
  "/manager-changes/:id",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const db = getTenantDb();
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

      if (!isOrgManagerChangeHrAdmin(req)) {
        const callerEmp = await resolveOrgCallerEmployee(req, tenantId);
        const isInvolved =
          Boolean(callerEmp) &&
          (transfer.employeeId === callerEmp!.id ||
            transfer.oldManagerId === callerEmp!.id ||
            transfer.newManagerId === callerEmp!.id ||
            (transfer as any).requestedBy === req.user?.userId);
        if (!isInvolved) {
          return res.status(403).json({
            error: "Forbidden: You are not authorized to view this manager change request.",
          });
        }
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
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// 8.5 Review / Action Manager Change Request (APPROVE, REJECT, REQUEST_CORRECTION)
// POST /manager-changes/:id/action
organizationRouter.post(
  "/manager-changes/:id/action",
  requireAuth,
  requireHrAdminGuard({
    allowedPermissions: ["hrm.organization.manage", "hrm.employees.manage"],
    deniedMessage: "Forbidden: HR Administrator privileges are required to action reporting manager changes.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const actorUserId = req.user?.userId || "system";
      const { action, comments } = req.body;

      if (!action || !["APPROVE", "REJECT", "REQUEST_CORRECTION"].includes(action)) {
        return res.status(400).json({
          error: "Invalid action. Must be one of 'APPROVE', 'REJECT', 'REQUEST_CORRECTION'.",
        });
      }

      const result = await ReportingManagerChangeService.reviewRequest({
        tenantId,
        actorUserId,
        requestId: req.params.id,
        action,
        comments,
      });

      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

// 8.6 Get Employee Historical Manager Changes for Slide-Over Drawer
// GET /tree/employee/:id/manager-history
organizationRouter.get(
  "/tree/employee/:id/manager-history",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      if (!isOrgManagerChangeHrAdmin(req)) {
        const callerEmp = await resolveOrgCallerEmployee(req, tenantId);
        const db = getTenantDb(req);
        const targetEmp = await db.employee.findFirst({
          where: { id: req.params.id, tenantId },
          select: { id: true, managerId: true },
        });
        if (!targetEmp) {
          return res.status(404).json({ error: "Employee not found." });
        }
        const isSelfOrDirectManager =
          Boolean(callerEmp) &&
          (callerEmp!.id === targetEmp.id || targetEmp.managerId === callerEmp!.id);
        if (!isSelfOrDirectManager) {
          return res.status(403).json({
            error: "Forbidden: You are not authorized to view this employee's manager change history.",
          });
        }
      }

      const history = await ReportingManagerChangeService.getEmployeeManagerHistory(
        tenantId,
        req.params.id
      );
      return res.json({ success: true, history });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// =========================================================================
// 9. CAREER PAGE SEO CONFIGURATION (GET / PUT /career-seo)
// Persists tenant career portal meta tags & social image in PostgreSQL
// =========================================================================
organizationRouter.get(
  "/career-seo",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

      const [tenant, setting] = await Promise.all([
        prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true },
        }),
        prisma.setting.findFirst({
          where: {
            scope: "TENANT",
            scopeId: tenantId,
            key: "career_page_seo",
          },
        }),
      ]);

      const value = (setting?.valueJson as any) || {};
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
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to load Career Page SEO" });
    }
  }
);

organizationRouter.put(
  "/career-seo",
  requireAuth,
  requireHrAdminGuard({
    allowedPermissions: ["tenant.settings.manage", "hrm.recruitment.manage"],
    deniedMessage: "Forbidden: Workspace or HR Administrator privileges are required to update Career Page SEO.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      const actorId = req.user?.userId || "system";
      if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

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

      const existing = await prisma.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          key: "career_page_seo",
        },
      });

      const saved = existing
        ? await prisma.setting.update({
            where: { id: existing.id },
            data: {
              valueJson: payload,
              updatedBy: actorId,
              version: { increment: 1 },
            },
          })
        : await prisma.setting.create({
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
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to save Career Page SEO" });
    }
  }
);
