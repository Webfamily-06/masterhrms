"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MASTER_DATA_ALLOWED_FIELDS = void 0;
exports.resolveModelAllowedFields = resolveModelAllowedFields;
exports.buildModelSafePayload = buildModelSafePayload;
exports.createMasterDataRouter = createMasterDataRouter;
const express_1 = require("express");
const client_1 = require("@prisma/client");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const tenant_context_1 = require("../context/tenant-context");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const allowed_actions_1 = require("../lib/allowed-actions");
const data_scope_1 = require("../lib/data-scope");
/**
 * Authoritative field allowlists for master-data entities.
 * Only these scalar fields may be accepted from client requests for create/update.
 * Excludes immutable/system fields: id, tenantId, createdAt, updatedAt.
 */
exports.MASTER_DATA_ALLOWED_FIELDS = {
    branch: [
        "name",
        "code",
        "address",
        "phone",
        "email",
        "latitude",
        "longitude",
        "geofenceRadius",
        "status",
    ],
    department: [
        "name",
        "description",
        "branchId",
        "parentId",
        "headEmployeeId",
        "status",
    ],
    designation: [
        "name",
        "description",
        "departmentId",
        "jobGradeId",
        "noticePeriodDays",
        "status",
    ],
    awardType: [
        "name",
        "icon",
        "description",
        "imageUrl",
        "imageStoragePath",
        "status",
        "requiresApproval",
        "allowPeerNomination",
        "allowSelfNomination",
        "workflowId",
    ],
    holiday: [
        "name",
        "date",
        "type",
        "year",
        "description",
        "branchIds",
        "stateCodes",
        "status",
    ],
    holidayType: [
        "name",
        "description",
        "color",
        "status",
    ],
};
/**
 * Resolves the allowed updatable/creatable fields for a given model.
 * Prioritizes config.allowedFields, then MASTER_DATA_ALLOWED_FIELDS dictionary,
 * and falls back to Prisma DMMF scalar fields (excluding system fields).
 */
function resolveModelAllowedFields(modelName, configAllowed) {
    if (configAllowed && configAllowed.length > 0) {
        return configAllowed;
    }
    const key = modelName.charAt(0).toLowerCase() + modelName.slice(1);
    if (exports.MASTER_DATA_ALLOWED_FIELDS[key]) {
        return exports.MASTER_DATA_ALLOWED_FIELDS[key];
    }
    const m = client_1.Prisma.dmmf?.datamodel?.models?.find((x) => x.name.toLowerCase() === modelName.toLowerCase());
    if (m) {
        return m.fields
            .filter((f) => f.kind === "scalar" &&
            !f.isId &&
            f.name !== "tenantId" &&
            f.name !== "createdAt" &&
            f.name !== "updatedAt")
            .map((f) => f.name);
    }
    return [];
}
/**
 * Filters raw input data to only include explicitly allowed fields.
 */
function buildModelSafePayload(rawBody, allowedFields) {
    const safePayload = {};
    if (!rawBody || typeof rawBody !== "object") {
        return safePayload;
    }
    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(rawBody, field) && rawBody[field] !== undefined) {
            safePayload[field] = rawBody[field];
        }
    }
    return safePayload;
}
/**
 * Creates an authoritative, tenant-isolated CRUD router for master-data entities.
 * Enforces:
 * - Server-authoritative tenant isolation
 * - Automatic Audit Logging
 * - Transactional Outbox Event emission
 * - Server-computed allowedActions[]
 */
function createMasterDataRouter(config) {
    const router = (0, express_1.Router)();
    router.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
    const { modelName, entityName, searchFields = ["name", "code"], uniqueFields = ["name"], filterFields = [], select, include, customCounts, dependencyCheck, } = config;
    const allowedFields = resolveModelAllowedFields(modelName, config.allowedFields);
    // M-P0-04: Authoritative HR/Admin write guard for ALL mutating master-data operations
    const defaultWritePerms = config.writePermissions?.length
        ? config.writePermissions
        : config.permissionPrefix
            ? [`${config.permissionPrefix}.manage`, `${config.permissionPrefix}.manage_all`, "hrm.organization.manage"]
            : ["hrm.organization.manage"];
    const requireMasterWrite = config.writeMiddleware ||
        (0, domain_rbac_middleware_1.requireHrAdminGuard)({
            allowedPermissions: defaultWritePerms,
            deniedMessage: "Access denied. HR Administrator privileges required.",
        });
    // 1. LIST ENTITIES (GET /)
    router.get("/", auth_1.requireAuth, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const db = (0, tenant_context_1.getTenantDb)(req);
            const page = Math.max(Number(req.query.page) || 1, 1);
            const limit = Math.min(Number(req.query.limit) || 20, 100);
            const search = req.query.search || "";
            const sortBy = req.query.sortBy || "createdAt";
            const sortOrder = req.query.sortOrder === "asc" ? "asc" : "desc";
            const status = req.query.status || "all";
            const where = { tenantId };
            if (status && status !== "all") {
                where.status = status;
            }
            // Handle additional filter fields (e.g. year, type, branchId)
            if (filterFields && filterFields.length > 0) {
                for (const f of filterFields) {
                    const val = req.query[f];
                    if (val !== undefined && val !== "all" && val !== "") {
                        if (f === "year") {
                            const y = Number(val);
                            if (!isNaN(y))
                                where.year = y;
                        }
                        else if (f === "branchId") {
                            // Support branch filter across array or single field
                            where.OR = [
                                { branchIds: { has: String(val) } },
                                { branchIds: { isEmpty: true } },
                            ];
                        }
                        else {
                            where[f] = val;
                        }
                    }
                }
            }
            if (search && searchFields.length > 0) {
                where.OR = searchFields.map((field) => ({
                    [field]: { contains: search, mode: "insensitive" },
                }));
            }
            const delegate = db[modelName];
            if (!delegate) {
                return res.status(500).json({ error: `Model '${modelName}' not found in Prisma client` });
            }
            const findArgs = {
                where,
                orderBy: { [sortBy]: sortOrder },
                skip: (page - 1) * limit,
                take: limit,
            };
            if (select) {
                findArgs.select = select;
            }
            else if (include) {
                findArgs.include = include;
            }
            const countPromises = [
                delegate.findMany(findArgs),
                delegate.count({ where }),
                delegate.count({ where: { tenantId, status: "active" } }),
                delegate.count({ where: { tenantId, status: "inactive" } }),
            ];
            if (customCounts) {
                countPromises.push(customCounts(db, tenantId, req));
            }
            const results = await Promise.all(countPromises);
            const items = results[0];
            const total = results[1];
            const activeCount = results[2];
            const inactiveCount = results[3];
            const custom = customCounts ? results[4] : {};
            const userContext = await (0, data_scope_1.resolveUserSecurityContext)(req.user?.userId, tenantId, req.user?.roles || [], db);
            const withActions = (0, allowed_actions_1.attachAllowedActions)("Generic", items, userContext, req.user?.permissions || []);
            return res.json({
                data: withActions,
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit) || 1,
                counts: {
                    total: activeCount + inactiveCount,
                    active: activeCount,
                    inactive: inactiveCount,
                    ...custom,
                },
            });
        }
        catch (err) {
            return res.status(500).json({ error: err.message });
        }
    });
    // 2. GET SINGLE ENTITY (GET /:id)
    router.get("/:id", auth_1.requireAuth, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            const item = await delegate.findFirst({
                where: { id: req.params.id, tenantId },
                select: select || undefined,
                include: !select && include ? include : undefined,
            });
            if (!item) {
                return res.status(404).json({ error: `${entityName} not found` });
            }
            const userContext = await (0, data_scope_1.resolveUserSecurityContext)(req.user?.userId, tenantId, req.user?.roles || [], db);
            const withActions = (0, allowed_actions_1.attachAllowedActions)("Generic", item, userContext, req.user?.permissions || []);
            return res.json(withActions);
        }
        catch (err) {
            return res.status(500).json({ error: err.message });
        }
    });
    // 3. CREATE ENTITY (POST /)
    router.post("/", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => ["hr_admin", "hr_manager", "super_admin", "tenant_admin", "admin", "workspace_admin", "Workspace Admin", "HR Manager"].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            // Validate unique constraint within tenant
            for (const field of uniqueFields) {
                if (req.body[field]) {
                    const existing = await delegate.findFirst({
                        where: { tenantId, [field]: req.body[field] },
                        select: { id: true },
                    });
                    if (existing) {
                        return res.status(400).json({
                            error: `A ${entityName} with this ${field} ('${req.body[field]}') already exists`,
                        });
                    }
                }
            }
            // Execute within transaction: create + audit + outbox
            const result = await db.$transaction(async (tx) => {
                const safePayload = buildModelSafePayload(req.body, allowedFields);
                const createData = {
                    ...safePayload,
                    tenantId,
                };
                if (allowedFields.includes("createdBy") && req.user?.userId) {
                    createData.createdBy = req.user.userId;
                }
                if (allowedFields.includes("updatedBy") && req.user?.userId) {
                    createData.updatedBy = req.user.userId;
                }
                const item = await tx[modelName].create({
                    data: createData,
                    select: select || undefined,
                });
                await audit_service_1.AuditService.logMutation({
                    tenantId,
                    actorId: req.user?.userId,
                    action: `${entityName.toUpperCase()}_CREATE`,
                    entityType: entityName,
                    entityId: item.id,
                    newState: item,
                }, tx);
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId,
                    eventType: `master.${modelName}.created`,
                    entityType: entityName,
                    entityId: item.id,
                    actorId: req.user?.userId,
                    payload: { id: item.id, name: item.name || item.code },
                }, tx);
                return item;
            });
            return res.status(201).json(result);
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    });
    // 4. UPDATE ENTITY (PUT /:id)
    router.put("/:id", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => ["hr_admin", "hr_manager", "super_admin", "tenant_admin", "admin", "workspace_admin", "Workspace Admin", "HR Manager"].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            const existing = await delegate.findFirst({
                where: { id: req.params.id, tenantId },
                select: select || undefined,
            });
            if (!existing) {
                return res.status(404).json({ error: `${entityName} not found` });
            }
            // Validate unique constraint on update (excluding current record)
            for (const field of uniqueFields) {
                if (req.body[field] !== undefined) {
                    const duplicate = await delegate.findFirst({
                        where: {
                            tenantId,
                            [field]: req.body[field],
                            NOT: { id: req.params.id },
                        },
                        select: { id: true },
                    });
                    if (duplicate) {
                        return res.status(400).json({
                            error: `A ${entityName} with this ${field} ('${req.body[field]}') already exists`,
                        });
                    }
                }
            }
            // Build model-safe update payload using explicit allowlist
            const safePayload = buildModelSafePayload(req.body, allowedFields);
            if (Object.keys(safePayload).length === 0) {
                return res.status(400).json({
                    error: `No valid updatable fields provided for ${entityName}. Allowed fields: ${allowedFields.join(", ")}`,
                });
            }
            const result = await db.$transaction(async (tx) => {
                const updated = await tx[modelName].update({
                    where: { id: req.params.id },
                    data: safePayload,
                    select: select || undefined,
                });
                await audit_service_1.AuditService.logMutation({
                    tenantId,
                    actorId: req.user?.userId,
                    action: `${entityName.toUpperCase()}_UPDATE`,
                    entityType: entityName,
                    entityId: updated.id,
                    oldState: existing,
                    newState: updated,
                }, tx);
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId,
                    eventType: `master.${modelName}.updated`,
                    entityType: entityName,
                    entityId: updated.id,
                    actorId: req.user?.userId,
                    payload: { id: updated.id },
                }, tx);
                return updated;
            });
            return res.json(result);
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    });
    // 5. DELETE ENTITY (DELETE /:id)
    router.delete("/:id", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => ["hr_admin", "hr_manager", "super_admin", "tenant_admin", "admin", "workspace_admin", "Workspace Admin", "HR Manager"].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            const existing = await delegate.findFirst({
                where: { id: req.params.id, tenantId },
                select: { id: true },
            });
            if (!existing) {
                return res.status(404).json({ error: `${entityName} not found` });
            }
            if (dependencyCheck) {
                const check = await dependencyCheck(db, req.params.id, tenantId);
                if (!check.canDelete) {
                    return res.status(409).json({
                        error: check.message || `Cannot delete ${entityName} because it is referenced by existing records.`,
                        referenced: true,
                    });
                }
            }
            await db.$transaction(async (tx) => {
                await tx[modelName].delete({
                    where: { id: req.params.id },
                });
                await audit_service_1.AuditService.logMutation({
                    tenantId,
                    actorId: req.user?.userId,
                    action: `${entityName.toUpperCase()}_DELETE`,
                    entityType: entityName,
                    entityId: req.params.id,
                    oldState: existing,
                }, tx);
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId,
                    eventType: `master.${modelName}.deleted`,
                    entityType: entityName,
                    entityId: req.params.id,
                    actorId: req.user?.userId,
                    payload: { id: req.params.id },
                }, tx);
            });
            return res.json({ success: true, message: `${entityName} deleted` });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    });
    // 5b. STATUS TOGGLE (PATCH /:id/status) — Tenant-scoped + HR/Admin write RBAC
    router.patch("/:id/status", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => [
                "hr_admin",
                "hr_manager",
                "super_admin",
                "tenant_admin",
                "admin",
                "workspace_admin",
                "Workspace Admin",
                "HR Manager",
            ].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            if (!allowedFields.includes("status")) {
                return res.status(400).json({ error: `${entityName} does not support status updates.` });
            }
            const rawStatus = req.body?.status;
            const normalizedStatus = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
            if (!["active", "inactive", "archived"].includes(normalizedStatus)) {
                return res.status(400).json({
                    error: "Valid status is required ('active', 'inactive', or 'archived').",
                });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            if (!delegate) {
                return res.status(500).json({ error: `Model '${modelName}' not found in Prisma client` });
            }
            const existing = await delegate.findFirst({
                where: { id: req.params.id, tenantId },
            });
            if (!existing) {
                return res.status(404).json({ error: `${entityName} not found` });
            }
            const updated = await db.$transaction(async (tx) => {
                const record = await tx[modelName].update({
                    where: { id: existing.id },
                    data: { status: normalizedStatus },
                });
                await audit_service_1.AuditService.logMutation({
                    tenantId,
                    actorId: req.user?.userId,
                    action: `${entityName.toUpperCase()}_STATUS_UPDATE`,
                    entityType: entityName,
                    entityId: record.id,
                    oldState: { status: existing.status },
                    newState: { status: normalizedStatus },
                }, tx);
                await outbox_service_1.OutboxService.createOutboxEvent({
                    tenantId,
                    eventType: `master.${modelName}.status_updated`,
                    entityType: entityName,
                    entityId: record.id,
                    actorId: req.user?.userId,
                    payload: { id: record.id, status: normalizedStatus },
                }, tx);
                return record;
            });
            return res.json({ success: true, data: updated });
        }
        catch (err) {
            return res.status(400).json({ error: err.message || `Failed to update ${entityName} status` });
        }
    });
    // 6. BULK ARCHIVE / STATUS UPDATE (POST /bulk-archive)
    router.post("/bulk-archive", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => ["hr_admin", "hr_manager", "super_admin", "tenant_admin", "admin", "workspace_admin", "Workspace Admin", "HR Manager"].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            const { ids, status = "inactive" } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ error: "IDs array required" });
            }
            const validIds = ids.filter((id) => typeof id === "string" && id.trim().length > 0);
            if (validIds.length === 0) {
                return res.status(400).json({ error: "Valid string IDs array required" });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            const result = await delegate.updateMany({
                where: { id: { in: validIds }, tenantId },
                data: { status },
            });
            return res.json({ success: true, count: result.count });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    });
    // 7. BULK DELETE (POST /bulk-delete)
    router.post("/bulk-delete", auth_1.requireAuth, requireMasterWrite, async (req, res) => {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId)
                return res.status(403).json({ error: "Tenant context required" });
            const roles = req.user?.roles || [];
            const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
            const isAuthorizedHR = roles.some((r) => ["hr_admin", "hr_manager", "super_admin", "tenant_admin", "admin", "workspace_admin", "Workspace Admin", "HR Manager"].includes(r)) ||
                ["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole);
            if (!isAuthorizedHR) {
                return res.status(403).json({ error: "Access denied. HR Administrator privileges required." });
            }
            const { ids } = req.body;
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ error: "IDs array required" });
            }
            const validIds = ids.filter((id) => typeof id === "string" && id.trim().length > 0);
            if (validIds.length === 0) {
                return res.status(400).json({ error: "Valid string IDs array required" });
            }
            const db = (0, tenant_context_1.getTenantDb)(req);
            const delegate = db[modelName];
            let deletedCount = 0;
            let failedCount = 0;
            const failures = [];
            for (const id of validIds) {
                const existing = await delegate.findFirst({
                    where: { id, tenantId },
                    select: { id: true },
                });
                if (!existing) {
                    failedCount++;
                    failures.push({ id, reason: "Record not found" });
                    continue;
                }
                if (dependencyCheck) {
                    const check = await dependencyCheck(db, id, tenantId);
                    if (!check.canDelete) {
                        failedCount++;
                        failures.push({ id, reason: check.message || "Record is referenced by existing data" });
                        continue;
                    }
                }
                try {
                    await db.$transaction(async (tx) => {
                        await tx[modelName].delete({ where: { id } });
                        await audit_service_1.AuditService.logMutation({
                            tenantId,
                            actorId: req.user?.userId,
                            action: `${entityName.toUpperCase()}_BULK_DELETE`,
                            entityType: entityName,
                            entityId: id,
                            oldState: existing,
                        }, tx);
                    });
                    deletedCount++;
                }
                catch (delErr) {
                    failedCount++;
                    failures.push({ id, reason: delErr.message });
                }
            }
            return res.json({
                success: true,
                deletedCount,
                failedCount,
                failures,
            });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    });
    return router;
}
