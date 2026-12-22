"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.scimRouter = exports.supergroupsRouter = void 0;
const express_1 = __importStar(require("express"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const prisma_1 = require("../prisma");
const supergroups_service_1 = require("../services/supergroups.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const getDb = () => (prisma_1.rawPrisma || prisma_1.prisma);
function getActor(req) {
    return {
        userId: req.user?.userId || req.user?.id || null,
        email: req.user?.email || null,
        ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
            req.socket?.remoteAddress ||
            req.ip ||
            null,
        userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
    };
}
function isSupergroupAdmin(req) {
    return ((0, domain_rbac_middleware_1.isWorkspaceAdminActor)(req, ["workspace.roles.manage", "settings.manage"]) ||
        (0, domain_rbac_middleware_1.isHrAdminActor)(req, ["hrm.settings.manage", "hrm.employees.manage"]));
}
function requireSupergroupAdminGuard(req, res, next) {
    if (!req.user?.tenantId) {
        return res.status(403).json({ error: "Forbidden: Workspace context required." });
    }
    if (!isSupergroupAdmin(req)) {
        return res.status(403).json({
            error: "Forbidden: Workspace Admin or HR Administrator privileges required.",
            code: "SUPERGROUP_ADMIN_REQUIRED",
        });
    }
    return next();
}
async function resolveCallerEmployee(tenantId, req) {
    const db = getDb();
    const userId = req.user?.userId || req.user?.id;
    if (!userId)
        return null;
    return db.employee.findFirst({
        where: { tenantId, userId },
        select: { id: true, userId: true, managerId: true, email: true, firstName: true, lastName: true },
    });
}
async function isManagerWithTeamOrRole(tenantId, req, callerEmpId) {
    if (isSupergroupAdmin(req) || (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req))
        return true;
    if (!callerEmpId)
        return false;
    const db = getDb();
    const reportCount = await db.employee
        .count({ where: { tenantId, managerId: callerEmpId } })
        .catch(() => 0);
    return reportCount > 0;
}
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
        return res.status(400).json({
            error: err.message,
            code: "SSRF_URL_BLOCKED",
            ssrfReason: err.code,
        });
    }
    const status = Number(err?.status || err?.statusCode) || 500;
    return res.status(status).json({
        error: status >= 500 ? fallbackMessage : err?.message || fallbackMessage,
        ...(err?.code ? { code: err.code } : {}),
    });
}
// ============================================================================
// 1. SUPERGROUPS, IMPLICIT ORG ROLES & OOO DELEGATION ROUTER (/api/v1/supergroups)
// ============================================================================
exports.supergroupsRouter = (0, express_1.Router)();
exports.supergroupsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
// GET /api/v1/supergroups/options — live dropdown masters for rule builder & OOO delegations
exports.supergroupsRouter.get("/options", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const data = await supergroups_service_1.SupergroupsService.getBuilderOptions(req.user.tenantId);
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load supergroup rule builder options.");
    }
});
// GET /api/v1/supergroups — list supergroups with live matched employee counts & member lists
exports.supergroupsRouter.get("/", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const result = await supergroups_service_1.SupergroupsService.listSupergroups(req.user.tenantId);
        return res.json({ success: true, data: result.supergroups, summary: result.summary });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load supergroups.");
    }
});
// POST /api/v1/supergroups/preview — live rule preview against active Employee records
exports.supergroupsRouter.post("/preview", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const predicates = req.body?.predicates ?? req.body ?? {};
        const result = await supergroups_service_1.SupergroupsService.previewSupergroup(req.user.tenantId, predicates, req.body?.asOfDate);
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to preview matching employees.");
    }
});
// POST /api/v1/supergroups — create supergroup
exports.supergroupsRouter.post("/", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const created = await supergroups_service_1.SupergroupsService.createSupergroup(req.user.tenantId, req.body || {}, getActor(req));
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create supergroup.");
    }
});
// ─── Implicit Org Roles & OOO Delegations ──────────────────────────────────
// GET /api/v1/supergroups/delegations — Admins see tenant-wide; Managers see own rules; plain employees -> 403
exports.supergroupsRouter.get("/delegations", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const admin = isSupergroupAdmin(req);
        const callerEmp = admin ? null : await resolveCallerEmployee(tenantId, req);
        if (!admin) {
            const canManageOwn = await isManagerWithTeamOrRole(tenantId, req, callerEmp?.id);
            if (!canManageOwn || !callerEmp) {
                return res.status(403).json({
                    error: "Forbidden: Manager or Administrator privileges required to access OOO delegations.",
                    code: "DELEGATION_MANAGER_REQUIRED",
                });
            }
        }
        const managerFilter = admin
            ? (typeof req.query.managerId === "string" && req.query.managerId.trim() ? req.query.managerId.trim() : undefined)
            : callerEmp.id;
        const delegations = await supergroups_service_1.SupergroupsService.listOooDelegations(tenantId, {
            managerId: managerFilter,
            asOfDate: typeof req.query.asOfDate === "string" ? req.query.asOfDate : undefined,
        });
        return res.json({ success: true, data: delegations });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load OOO delegation rules.");
    }
});
// POST /api/v1/supergroups/delegations — Admins create for any manager; Managers create for themselves only
exports.supergroupsRouter.post("/delegations", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const admin = isSupergroupAdmin(req);
        const body = req.body || {};
        let targetManagerId = String(body.managerId || "").trim();
        if (!admin) {
            const callerEmp = await resolveCallerEmployee(tenantId, req);
            const canManageOwn = await isManagerWithTeamOrRole(tenantId, req, callerEmp?.id);
            if (!canManageOwn || !callerEmp) {
                return res.status(403).json({
                    error: "Forbidden: Manager or Administrator privileges required to configure OOO delegation.",
                    code: "DELEGATION_MANAGER_REQUIRED",
                });
            }
            if (targetManagerId && targetManagerId !== callerEmp.id) {
                return res.status(403).json({
                    error: "Forbidden: Managers can only configure OOO delegations for themselves.",
                    code: "DELEGATION_SELF_ONLY",
                });
            }
            targetManagerId = callerEmp.id;
        }
        const created = await supergroups_service_1.SupergroupsService.createOooDelegation(tenantId, {
            managerId: targetManagerId,
            delegateId: body.delegateId,
            startDate: body.startDate,
            endDate: body.endDate,
            modules: body.modules,
            autoTriggerOnLeave: body.autoTriggerOnLeave,
            reason: body.reason,
        }, getActor(req));
        return res.status(201).json({ success: true, data: created });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create OOO delegation rule.");
    }
});
// DELETE /api/v1/supergroups/delegations/:id — Admins delete any; Managers delete own rules only
exports.supergroupsRouter.delete("/delegations/:id", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const admin = isSupergroupAdmin(req);
        let restrictToManagerId = null;
        if (!admin) {
            const callerEmp = await resolveCallerEmployee(tenantId, req);
            const canManageOwn = await isManagerWithTeamOrRole(tenantId, req, callerEmp?.id);
            if (!canManageOwn || !callerEmp) {
                return res.status(403).json({
                    error: "Forbidden: Manager or Administrator privileges required.",
                    code: "DELEGATION_MANAGER_REQUIRED",
                });
            }
            restrictToManagerId = callerEmp.id;
        }
        const result = await supergroups_service_1.SupergroupsService.deleteOooDelegation(tenantId, String(req.params.id), {
            ...getActor(req),
            restrictToManagerId,
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to delete OOO delegation rule.");
    }
});
// POST & GET /api/v1/supergroups/resolve-approver — dynamic implicit role + OOO/Leave handoff
async function handleResolveApprover(req, res) {
    try {
        const tenantId = req.user.tenantId;
        const src = req.method === "GET" ? req.query : req.body || {};
        const admin = isSupergroupAdmin(req);
        let employeeId = String(src.employeeId || "").trim();
        const implicitRole = String(src.implicitRole || "manager").trim();
        if (!supergroups_service_1.VALID_IMPLICIT_ROLES.includes(implicitRole)) {
            return res.status(400).json({
                error: `Invalid implicitRole. Allowed: ${supergroups_service_1.VALID_IMPLICIT_ROLES.join(", ")}`,
            });
        }
        if (!admin) {
            const callerEmp = await resolveCallerEmployee(tenantId, req);
            if (!callerEmp) {
                return res.status(403).json({ error: "Forbidden: Employee record not linked." });
            }
            if (!employeeId) {
                employeeId = callerEmp.id;
            }
            else if (employeeId !== callerEmp.id) {
                // Allow managers to resolve approver for their direct reports, block cross-employee probing
                const db = getDb();
                const isDirectReport = await db.employee
                    .findFirst({ where: { id: employeeId, tenantId, managerId: callerEmp.id }, select: { id: true } })
                    .catch(() => null);
                if (!isDirectReport) {
                    return res.status(403).json({
                        error: "Forbidden: You can only resolve approvers for yourself or direct reports.",
                        code: "APPROVER_RESOLUTION_FORBIDDEN",
                    });
                }
            }
        }
        if (!employeeId) {
            return res.status(400).json({ error: "employeeId is required." });
        }
        const result = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover(tenantId, employeeId, implicitRole, {
            asOfDate: src.asOfDate ? String(src.asOfDate) : undefined,
            module: src.module ? String(src.module) : undefined,
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to resolve effective approver.");
    }
}
exports.supergroupsRouter.post("/resolve-approver", handleResolveApprover);
exports.supergroupsRouter.get("/resolve-approver", handleResolveApprover);
// ─── SCIM 2.0 & Outbound Provisioning Webhook Config Management ────────────
// GET /api/v1/supergroups/scim/config
exports.supergroupsRouter.get("/scim/config", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const data = await supergroups_service_1.SupergroupsService.getScimConfig(req.user.tenantId);
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load SCIM 2.0 configuration.");
    }
});
// PUT /api/v1/supergroups/scim/config
exports.supergroupsRouter.put("/scim/config", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const data = await supergroups_service_1.SupergroupsService.updateScimConfig(req.user.tenantId, req.body || {}, getActor(req));
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update SCIM 2.0 configuration.");
    }
});
// POST /api/v1/supergroups/scim/token/rotate — generates crypto-random SCIM Bearer token ONCE
exports.supergroupsRouter.post("/scim/token/rotate", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const data = await supergroups_service_1.SupergroupsService.rotateScimBearerToken(req.user.tenantId, getActor(req));
        return res.status(201).json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to generate SCIM 2.0 bearer token.");
    }
});
// DELETE /api/v1/supergroups/scim/token — revokes active SCIM Bearer token
exports.supergroupsRouter.delete("/scim/token", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const data = await supergroups_service_1.SupergroupsService.revokeScimBearerToken(req.user.tenantId, getActor(req));
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to revoke SCIM 2.0 bearer token.");
    }
});
// POST /api/v1/supergroups/scim/webhooks/:provider/test — dry-run or live signed webhook trigger
exports.supergroupsRouter.post("/scim/webhooks/:provider/test", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const provider = String(req.params.provider || "").trim();
        if (!supergroups_service_1.OUTBOUND_SAAS_PROVIDERS.includes(provider)) {
            return res.status(400).json({
                error: `Unsupported provider "${provider}". Allowed: ${supergroups_service_1.OUTBOUND_SAAS_PROVIDERS.join(", ")}`,
            });
        }
        const dryRun = req.body?.dryRun !== false;
        const event = String(req.body?.event || "scim.user.provisioned");
        const samplePayload = req.body?.payload || {
            employeeId: "emp-sample-001",
            employeeCode: "DEMO-001",
            email: "new.hire@company.example",
            fullName: "Sample Provisioned Employee",
            department: "Engineering",
            active: true,
            testTrigger: true,
        };
        const result = await supergroups_service_1.SupergroupsService.triggerProvisioningWebhook(req.user.tenantId, provider, event, samplePayload, {
            dryRun,
            overrideUrl: typeof req.body?.url === "string" && req.body.url.trim() ? req.body.url.trim() : undefined,
        });
        return res.json({
            success: true,
            data: {
                delivery: result.delivery,
                signedHeaders: result.signedHeaders,
                payloadPreview: JSON.parse(result.rawBody),
            },
        });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to execute provisioning webhook test.");
    }
});
// GET /api/v1/supergroups/scim/deliveries — recent outbound webhook delivery log
exports.supergroupsRouter.get("/scim/deliveries", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const limit = Number(req.query.limit) || 50;
        const data = await supergroups_service_1.SupergroupsService.listWebhookDeliveries(req.user.tenantId, limit);
        return res.json({ success: true, data });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load provisioning webhook delivery logs.");
    }
});
// ─── Parameterized Supergroup CRUD (MUST come after static routes) ─────────
exports.supergroupsRouter.get("/:id", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const sg = await supergroups_service_1.SupergroupsService.getSupergroupById(req.user.tenantId, String(req.params.id));
        if (!sg)
            return res.status(404).json({ error: "Supergroup not found." });
        return res.json({ success: true, data: sg });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to fetch supergroup.");
    }
});
exports.supergroupsRouter.put("/:id", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const updated = await supergroups_service_1.SupergroupsService.updateSupergroup(req.user.tenantId, String(req.params.id), req.body || {}, getActor(req));
        return res.json({ success: true, data: updated });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update supergroup.");
    }
});
exports.supergroupsRouter.delete("/:id", requireSupergroupAdminGuard, async (req, res) => {
    try {
        const result = await supergroups_service_1.SupergroupsService.deleteSupergroup(req.user.tenantId, String(req.params.id), getActor(req));
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to delete supergroup.");
    }
});
function sendScimJson(res, statusCode, body) {
    return res.status(statusCode).setHeader("Content-Type", "application/scim+json; charset=utf-8").json(body);
}
function sendScimError(res, statusCode, detail, scimType) {
    return sendScimJson(res, statusCode, {
        schemas: [supergroups_service_1.SCIM_SCHEMA_ERROR],
        status: String(statusCode),
        ...(scimType ? { scimType } : {}),
        detail,
    });
}
function buildScimBaseUrl(req) {
    const proto = req.headers["x-forwarded-proto"]?.split(",")[0]?.trim() || req.protocol || "https";
    const host = req.headers["x-app-host"] || req.get("host") || "localhost:4000";
    return `${proto}://${host}${req.baseUrl || "/api/scim/v2"}`;
}
async function requireScimBearerAuth(req, res, next) {
    try {
        const authHeader = String(req.headers.authorization || "");
        if (!authHeader.toLowerCase().startsWith("bearer ")) {
            return sendScimError(res, 401, "Missing SCIM 2.0 Bearer authorization header.", "invalidToken");
        }
        const rawToken = authHeader.slice(7).trim();
        if (!rawToken) {
            return sendScimError(res, 401, "Empty SCIM 2.0 Bearer token.", "invalidToken");
        }
        const expectedTenantId = req.resolvedTenant?.id || null;
        const auth = await supergroups_service_1.SupergroupsService.authenticateScimBearerToken(rawToken, expectedTenantId);
        if (!auth) {
            return sendScimError(res, 401, "Invalid, revoked, or disabled SCIM 2.0 Bearer token.", "invalidToken");
        }
        req.scimTenantId = auth.tenantId;
        return next();
    }
    catch (err) {
        return sendScimError(res, 500, "SCIM authentication service error.");
    }
}
exports.scimRouter = (0, express_1.Router)();
// Parse RFC 7644 `application/scim+json` payloads cleanly
exports.scimRouter.use(express_1.default.json({
    limit: "2mb",
    type: ["application/scim+json", "application/json", "application/*+json"],
}));
exports.scimRouter.use(requireScimBearerAuth);
// GET /api/scim/v2/ServiceProviderConfig
exports.scimRouter.get("/ServiceProviderConfig", (req, res) => {
    const baseUrl = buildScimBaseUrl(req);
    return sendScimJson(res, 200, {
        schemas: [supergroups_service_1.SCIM_SCHEMA_SPC],
        documentationUri: "https://datatracker.ietf.org/doc/html/rfc7644",
        patch: { supported: true },
        bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
        filter: { supported: true, maxResults: 200 },
        changePassword: { supported: false },
        sort: { supported: false },
        etag: { supported: false },
        authenticationSchemes: [
            {
                type: "oauthbearertoken",
                name: "OAuth Bearer Token",
                description: "Authentication scheme using per-tenant hashed SCIM 2.0 Bearer Token",
                specUri: "https://datatracker.ietf.org/doc/html/rfc6750",
                primary: true,
            },
        ],
        meta: {
            resourceType: "ServiceProviderConfig",
            location: `${baseUrl}/ServiceProviderConfig`,
        },
    });
});
// GET /api/scim/v2/ResourceTypes
exports.scimRouter.get("/ResourceTypes", (req, res) => {
    const baseUrl = buildScimBaseUrl(req);
    return sendScimJson(res, 200, {
        schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
        totalResults: 2,
        startIndex: 1,
        itemsPerPage: 2,
        Resources: [
            {
                schemas: ["urn:ietf:params:scim:schemas:core:2.0:ResourceType"],
                id: "User",
                name: "User",
                endpoint: "/Users",
                schema: supergroups_service_1.SCIM_SCHEMA_USER,
                schemaExtensions: [{ schema: supergroups_service_1.SCIM_SCHEMA_ENTERPRISE_USER, required: false }],
                meta: { resourceType: "ResourceType", location: `${baseUrl}/ResourceTypes/User` },
            },
            {
                schemas: ["urn:ietf:params:scim:schemas:core:2.0:ResourceType"],
                id: "Group",
                name: "Group",
                endpoint: "/Groups",
                schema: supergroups_service_1.SCIM_SCHEMA_GROUP,
                meta: { resourceType: "ResourceType", location: `${baseUrl}/ResourceTypes/Group` },
            },
        ],
    });
});
// GET /api/scim/v2/Users
exports.scimRouter.get("/Users", async (req, res) => {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const data = await supergroups_service_1.SupergroupsService.listScimUsers(req.scimTenantId, baseUrl, {
            filter: typeof req.query.filter === "string" ? req.query.filter : undefined,
            startIndex: req.query.startIndex ? Number(req.query.startIndex) : undefined,
            count: req.query.count ? Number(req.query.count) : undefined,
        });
        return sendScimJson(res, 200, data);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to list SCIM users.", err?.scimType);
    }
});
// GET /api/scim/v2/Users/:id
exports.scimRouter.get("/Users/:id", async (req, res) => {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const user = await supergroups_service_1.SupergroupsService.getScimUserById(req.scimTenantId, String(req.params.id), baseUrl);
        if (!user)
            return sendScimError(res, 404, "User not found.");
        return sendScimJson(res, 200, user);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to fetch SCIM user.");
    }
});
// POST /api/scim/v2/Users
exports.scimRouter.post("/Users", async (req, res) => {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const created = await supergroups_service_1.SupergroupsService.createScimUser(req.scimTenantId, req.body || {}, baseUrl, {
            ipAddress: req.ip || null,
            userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
        });
        res.setHeader("Location", `${baseUrl}/Users/${created.id}`);
        return sendScimJson(res, 201, created);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to create SCIM user.", err?.scimType);
    }
});
// PATCH /api/scim/v2/Users/:id & PUT /api/scim/v2/Users/:id
async function handleScimUserPatch(req, res) {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const updated = await supergroups_service_1.SupergroupsService.patchScimUser(req.scimTenantId, String(req.params.id), req.body || {}, baseUrl, {
            ipAddress: req.ip || null,
            userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
        });
        return sendScimJson(res, 200, updated);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to update SCIM user.", err?.scimType);
    }
}
exports.scimRouter.patch("/Users/:id", handleScimUserPatch);
exports.scimRouter.put("/Users/:id", handleScimUserPatch);
// DELETE /api/scim/v2/Users/:id
exports.scimRouter.delete("/Users/:id", async (req, res) => {
    try {
        const deleted = await supergroups_service_1.SupergroupsService.deleteScimUser(req.scimTenantId, String(req.params.id), {
            ipAddress: req.ip || null,
            userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
        });
        if (!deleted)
            return sendScimError(res, 404, "User not found.");
        return res.status(204).send();
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to deprovision SCIM user.");
    }
});
// GET /api/scim/v2/Groups — exposes active Supergroups with live matched members
exports.scimRouter.get("/Groups", async (req, res) => {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const data = await supergroups_service_1.SupergroupsService.listScimGroups(req.scimTenantId, baseUrl, {
            filter: typeof req.query.filter === "string" ? req.query.filter : undefined,
            startIndex: req.query.startIndex ? Number(req.query.startIndex) : undefined,
            count: req.query.count ? Number(req.query.count) : undefined,
        });
        return sendScimJson(res, 200, data);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to list SCIM groups.");
    }
});
// GET /api/scim/v2/Groups/:id
exports.scimRouter.get("/Groups/:id", async (req, res) => {
    try {
        const baseUrl = buildScimBaseUrl(req);
        const group = await supergroups_service_1.SupergroupsService.getScimGroupById(req.scimTenantId, String(req.params.id), baseUrl);
        if (!group)
            return sendScimError(res, 404, "Group not found.");
        return sendScimJson(res, 200, group);
    }
    catch (err) {
        return sendScimError(res, err?.status || 500, err?.message || "Failed to fetch SCIM group.");
    }
});
