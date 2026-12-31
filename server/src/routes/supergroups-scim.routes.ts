import express, { Router, Request, Response, NextFunction } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import {
  isWorkspaceAdminActor,
  isHrAdminActor,
  isManagerOrAboveActor,
} from "../middleware/domain-rbac.middleware";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import {
  SupergroupsService,
  SCIM_SCHEMA_ERROR,
  SCIM_SCHEMA_SPC,
  SCIM_SCHEMA_USER,
  SCIM_SCHEMA_ENTERPRISE_USER,
  SCIM_SCHEMA_GROUP,
  OUTBOUND_SAAS_PROVIDERS,
  VALID_IMPLICIT_ROLES,
  type ImplicitOrgRole,
  type OutboundSaasProvider,
} from "../services/supergroups.service";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";

const getDb = () => (rawPrisma || proxiedPrisma) as any;

function getActor(req: AuthRequest) {
  return {
    userId: req.user?.userId || (req.user as any)?.id || null,
    email: req.user?.email || null,
    ipAddress:
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      null,
    userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
  };
}

function isSupergroupAdmin(req: AuthRequest): boolean {
  return (
    isWorkspaceAdminActor(req, [
      "tenant.roles.manage",
      "tenant.settings.manage",
      "workspace.roles.manage",
      "settings.manage",
    ]) ||
    isHrAdminActor(req, ["hrm.settings.manage", "hrm.employees.manage"])
  );
}

function requireSupergroupAdminGuard(req: AuthRequest, res: Response, next: NextFunction) {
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

async function resolveCallerEmployee(tenantId: string, req: AuthRequest) {
  const db = getDb();
  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return null;
  return db.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true, userId: true, managerId: true, email: true, firstName: true, lastName: true },
  });
}

async function isManagerWithTeamOrRole(tenantId: string, req: AuthRequest, callerEmpId?: string | null) {
  if (isSupergroupAdmin(req) || isManagerOrAboveActor(req)) return true;
  if (!callerEmpId) return false;
  const db = getDb();
  const reportCount = await db.employee
    .count({ where: { tenantId, managerId: callerEmpId } })
    .catch(() => 0);
  return reportCount > 0;
}

function handleRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof SsrfGuardError) {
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

export const supergroupsRouter = Router();
supergroupsRouter.use(requireAuth, resolveTenantContext);

// GET /api/v1/supergroups/options — live dropdown masters for rule builder & OOO delegations
supergroupsRouter.get("/options", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await SupergroupsService.getBuilderOptions(req.user!.tenantId!);
    return res.json({ success: true, data });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load supergroup rule builder options.");
  }
});

// GET /api/v1/supergroups — list supergroups with live matched employee counts & member lists
supergroupsRouter.get("/", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await SupergroupsService.listSupergroups(req.user!.tenantId!);
    return res.json({ success: true, data: result.supergroups, summary: result.summary });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load supergroups.");
  }
});

// POST /api/v1/supergroups/preview — live rule preview against active Employee records
supergroupsRouter.post("/preview", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const predicates = req.body?.predicates ?? req.body ?? {};
    const result = await SupergroupsService.previewSupergroup(
      req.user!.tenantId!,
      predicates,
      req.body?.asOfDate
    );
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to preview matching employees.");
  }
});

// POST /api/v1/supergroups — create supergroup
supergroupsRouter.post("/", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const created = await SupergroupsService.createSupergroup(
      req.user!.tenantId!,
      req.body || {},
      getActor(req)
    );
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to create supergroup.");
  }
});

// ─── Implicit Org Roles & OOO Delegations ──────────────────────────────────

// GET /api/v1/supergroups/delegations — Admins see tenant-wide; Managers see own rules; plain employees -> 403
supergroupsRouter.get("/delegations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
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
      : callerEmp!.id;

    const delegations = await SupergroupsService.listOooDelegations(tenantId, {
      managerId: managerFilter,
      asOfDate: typeof req.query.asOfDate === "string" ? req.query.asOfDate : undefined,
    });
    return res.json({ success: true, data: delegations });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load OOO delegation rules.");
  }
});

// POST /api/v1/supergroups/delegations — Admins create for any manager; Managers create for themselves only
supergroupsRouter.post("/delegations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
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

    const created = await SupergroupsService.createOooDelegation(
      tenantId,
      {
        managerId: targetManagerId,
        delegateId: body.delegateId,
        startDate: body.startDate,
        endDate: body.endDate,
        modules: body.modules,
        autoTriggerOnLeave: body.autoTriggerOnLeave,
        reason: body.reason,
      },
      getActor(req)
    );
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to create OOO delegation rule.");
  }
});

// DELETE /api/v1/supergroups/delegations/:id — Admins delete any; Managers delete own rules only
supergroupsRouter.delete("/delegations/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const admin = isSupergroupAdmin(req);
    let restrictToManagerId: string | null = null;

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

    const result = await SupergroupsService.deleteOooDelegation(tenantId, String(req.params.id), {
      ...getActor(req),
      restrictToManagerId,
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to delete OOO delegation rule.");
  }
});

// POST & GET /api/v1/supergroups/resolve-approver — dynamic implicit role + OOO/Leave handoff
async function handleResolveApprover(req: AuthRequest, res: Response) {
  try {
    const tenantId = req.user!.tenantId!;
    const src = req.method === "GET" ? req.query : req.body || {};
    const admin = isSupergroupAdmin(req);

    let employeeId = String(src.employeeId || "").trim();
    const implicitRole = String(src.implicitRole || "manager").trim() as ImplicitOrgRole;

    if (!VALID_IMPLICIT_ROLES.includes(implicitRole)) {
      return res.status(400).json({
        error: `Invalid implicitRole. Allowed: ${VALID_IMPLICIT_ROLES.join(", ")}`,
      });
    }

    if (!admin) {
      const callerEmp = await resolveCallerEmployee(tenantId, req);
      if (!callerEmp) {
        return res.status(403).json({ error: "Forbidden: Employee record not linked." });
      }
      if (!employeeId) {
        employeeId = callerEmp.id;
      } else if (employeeId !== callerEmp.id) {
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

    const result = await SupergroupsService.resolveEffectiveApprover(tenantId, employeeId, implicitRole, {
      asOfDate: src.asOfDate ? String(src.asOfDate) : undefined,
      module: src.module ? String(src.module) : undefined,
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to resolve effective approver.");
  }
}

supergroupsRouter.post("/resolve-approver", handleResolveApprover);
supergroupsRouter.get("/resolve-approver", handleResolveApprover);

// ─── SCIM 2.0 & Outbound Provisioning Webhook Config Management ────────────

// GET /api/v1/supergroups/scim/config
supergroupsRouter.get("/scim/config", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await SupergroupsService.getScimConfig(req.user!.tenantId!);
    return res.json({ success: true, data });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to load SCIM 2.0 configuration.");
  }
});

// PUT /api/v1/supergroups/scim/config
supergroupsRouter.put("/scim/config", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await SupergroupsService.updateScimConfig(
      req.user!.tenantId!,
      req.body || {},
      getActor(req)
    );
    return res.json({ success: true, data });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update SCIM 2.0 configuration.");
  }
});

// POST /api/v1/supergroups/scim/token/rotate — generates crypto-random SCIM Bearer token ONCE
supergroupsRouter.post(
  "/scim/token/rotate",
  requireSupergroupAdminGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await SupergroupsService.rotateScimBearerToken(req.user!.tenantId!, getActor(req));
      return res.status(201).json({ success: true, data });
    } catch (err: any) {
      return handleRouteError(res, err, "Failed to generate SCIM 2.0 bearer token.");
    }
  }
);

// DELETE /api/v1/supergroups/scim/token — revokes active SCIM Bearer token
supergroupsRouter.delete(
  "/scim/token",
  requireSupergroupAdminGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await SupergroupsService.revokeScimBearerToken(req.user!.tenantId!, getActor(req));
      return res.json({ success: true, data });
    } catch (err: any) {
      return handleRouteError(res, err, "Failed to revoke SCIM 2.0 bearer token.");
    }
  }
);

// POST /api/v1/supergroups/scim/webhooks/:provider/test — dry-run or live signed webhook trigger
supergroupsRouter.post(
  "/scim/webhooks/:provider/test",
  requireSupergroupAdminGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const provider = String(req.params.provider || "").trim() as OutboundSaasProvider;
      if (!OUTBOUND_SAAS_PROVIDERS.includes(provider)) {
        return res.status(400).json({
          error: `Unsupported provider "${provider}". Allowed: ${OUTBOUND_SAAS_PROVIDERS.join(", ")}`,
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

      const result = await SupergroupsService.triggerProvisioningWebhook(
        req.user!.tenantId!,
        provider,
        event,
        samplePayload,
        {
          dryRun,
          overrideUrl: typeof req.body?.url === "string" && req.body.url.trim() ? req.body.url.trim() : undefined,
        }
      );

      return res.json({
        success: true,
        data: {
          delivery: result.delivery,
          signedHeaders: result.signedHeaders,
          payloadPreview: JSON.parse(result.rawBody),
        },
      });
    } catch (err: any) {
      return handleRouteError(res, err, "Failed to execute provisioning webhook test.");
    }
  }
);

// GET /api/v1/supergroups/scim/deliveries — recent outbound webhook delivery log
supergroupsRouter.get(
  "/scim/deliveries",
  requireSupergroupAdminGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const limit = Number(req.query.limit) || 50;
      const data = await SupergroupsService.listWebhookDeliveries(req.user!.tenantId!, limit);
      return res.json({ success: true, data });
    } catch (err: any) {
      return handleRouteError(res, err, "Failed to load provisioning webhook delivery logs.");
    }
  }
);

// ─── Parameterized Supergroup CRUD (MUST come after static routes) ─────────

supergroupsRouter.get("/:id", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const sg = await SupergroupsService.getSupergroupById(req.user!.tenantId!, String(req.params.id));
    if (!sg) return res.status(404).json({ error: "Supergroup not found." });
    return res.json({ success: true, data: sg });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to fetch supergroup.");
  }
});

supergroupsRouter.put("/:id", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const updated = await SupergroupsService.updateSupergroup(
      req.user!.tenantId!,
      String(req.params.id),
      req.body || {},
      getActor(req)
    );
    return res.json({ success: true, data: updated });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to update supergroup.");
  }
});

supergroupsRouter.delete("/:id", requireSupergroupAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await SupergroupsService.deleteSupergroup(
      req.user!.tenantId!,
      String(req.params.id),
      getActor(req)
    );
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return handleRouteError(res, err, "Failed to delete supergroup.");
  }
});

// ============================================================================
// 2. STANDARDS-COMPLIANT SCIM 2.0 ROUTER (/api/scim/v2 — RFC 7643 / RFC 7644)
// ============================================================================

interface ScimRequest extends Request {
  scimTenantId?: string;
}

function sendScimJson(res: Response, statusCode: number, body: Record<string, any>) {
  return res.status(statusCode).setHeader("Content-Type", "application/scim+json; charset=utf-8").json(body);
}

function sendScimError(res: Response, statusCode: number, detail: string, scimType?: string) {
  return sendScimJson(res, statusCode, {
    schemas: [SCIM_SCHEMA_ERROR],
    status: String(statusCode),
    ...(scimType ? { scimType } : {}),
    detail,
  });
}

function buildScimBaseUrl(req: Request): string {
  const proto =
    (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol || "https";
  const host = (req.headers["x-app-host"] as string) || req.get("host") || "localhost:4000";
  return `${proto}://${host}${req.baseUrl || "/api/scim/v2"}`;
}

async function requireScimBearerAuth(req: ScimRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return sendScimError(res, 401, "Missing SCIM 2.0 Bearer authorization header.", "invalidToken");
    }
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) {
      return sendScimError(res, 401, "Empty SCIM 2.0 Bearer token.", "invalidToken");
    }

    const expectedTenantId = (req as any).resolvedTenant?.id || null;
    const auth = await SupergroupsService.authenticateScimBearerToken(rawToken, expectedTenantId);
    if (!auth) {
      return sendScimError(res, 401, "Invalid, revoked, or disabled SCIM 2.0 Bearer token.", "invalidToken");
    }

    req.scimTenantId = auth.tenantId;
    return next();
  } catch (err: any) {
    return sendScimError(res, 500, "SCIM authentication service error.");
  }
}

export const scimRouter = Router();

// Parse RFC 7644 `application/scim+json` payloads cleanly
scimRouter.use(
  express.json({
    limit: "2mb",
    type: ["application/scim+json", "application/json", "application/*+json"],
  })
);
scimRouter.use(requireScimBearerAuth);

// GET /api/scim/v2/ServiceProviderConfig
scimRouter.get("/ServiceProviderConfig", (req: ScimRequest, res: Response) => {
  const baseUrl = buildScimBaseUrl(req);
  return sendScimJson(res, 200, {
    schemas: [SCIM_SCHEMA_SPC],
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
scimRouter.get("/ResourceTypes", (req: ScimRequest, res: Response) => {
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
        schema: SCIM_SCHEMA_USER,
        schemaExtensions: [{ schema: SCIM_SCHEMA_ENTERPRISE_USER, required: false }],
        meta: { resourceType: "ResourceType", location: `${baseUrl}/ResourceTypes/User` },
      },
      {
        schemas: ["urn:ietf:params:scim:schemas:core:2.0:ResourceType"],
        id: "Group",
        name: "Group",
        endpoint: "/Groups",
        schema: SCIM_SCHEMA_GROUP,
        meta: { resourceType: "ResourceType", location: `${baseUrl}/ResourceTypes/Group` },
      },
    ],
  });
});

// GET /api/scim/v2/Users
scimRouter.get("/Users", async (req: ScimRequest, res: Response) => {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const data = await SupergroupsService.listScimUsers(req.scimTenantId!, baseUrl, {
      filter: typeof req.query.filter === "string" ? req.query.filter : undefined,
      startIndex: req.query.startIndex ? Number(req.query.startIndex) : undefined,
      count: req.query.count ? Number(req.query.count) : undefined,
    });
    return sendScimJson(res, 200, data);
  } catch (err: any) {
    return sendScimError(res, err?.status || 500, err?.message || "Failed to list SCIM users.", err?.scimType);
  }
});

// GET /api/scim/v2/Users/:id
scimRouter.get("/Users/:id", async (req: ScimRequest, res: Response) => {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const user = await SupergroupsService.getScimUserById(req.scimTenantId!, String(req.params.id), baseUrl);
    if (!user) return sendScimError(res, 404, "User not found.");
    return sendScimJson(res, 200, user);
  } catch (err: any) {
    return sendScimError(res, err?.status || 500, err?.message || "Failed to fetch SCIM user.");
  }
});

// POST /api/scim/v2/Users
scimRouter.post("/Users", async (req: ScimRequest, res: Response) => {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const created = await SupergroupsService.createScimUser(
      req.scimTenantId!,
      req.body || {},
      baseUrl,
      {
        ipAddress: req.ip || null,
        userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
      }
    );
    res.setHeader("Location", `${baseUrl}/Users/${created.id}`);
    return sendScimJson(res, 201, created);
  } catch (err: any) {
    return sendScimError(
      res,
      err?.status || 500,
      err?.message || "Failed to create SCIM user.",
      err?.scimType
    );
  }
});

// PATCH /api/scim/v2/Users/:id & PUT /api/scim/v2/Users/:id
async function handleScimUserPatch(req: ScimRequest, res: Response) {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const updated = await SupergroupsService.patchScimUser(
      req.scimTenantId!,
      String(req.params.id),
      req.body || {},
      baseUrl,
      {
        ipAddress: req.ip || null,
        userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
      }
    );
    return sendScimJson(res, 200, updated);
  } catch (err: any) {
    return sendScimError(
      res,
      err?.status || 500,
      err?.message || "Failed to update SCIM user.",
      err?.scimType
    );
  }
}

scimRouter.patch("/Users/:id", handleScimUserPatch);
scimRouter.put("/Users/:id", handleScimUserPatch);

// DELETE /api/scim/v2/Users/:id
scimRouter.delete("/Users/:id", async (req: ScimRequest, res: Response) => {
  try {
    const deleted = await SupergroupsService.deleteScimUser(req.scimTenantId!, String(req.params.id), {
      ipAddress: req.ip || null,
      userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 250) : null,
    });
    if (!deleted) return sendScimError(res, 404, "User not found.");
    return res.status(204).send();
  } catch (err: any) {
    return sendScimError(res, err?.status || 500, err?.message || "Failed to deprovision SCIM user.");
  }
});

// GET /api/scim/v2/Groups — exposes active Supergroups with live matched members
scimRouter.get("/Groups", async (req: ScimRequest, res: Response) => {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const data = await SupergroupsService.listScimGroups(req.scimTenantId!, baseUrl, {
      filter: typeof req.query.filter === "string" ? req.query.filter : undefined,
      startIndex: req.query.startIndex ? Number(req.query.startIndex) : undefined,
      count: req.query.count ? Number(req.query.count) : undefined,
    });
    return sendScimJson(res, 200, data);
  } catch (err: any) {
    return sendScimError(res, err?.status || 500, err?.message || "Failed to list SCIM groups.");
  }
});

// GET /api/scim/v2/Groups/:id
scimRouter.get("/Groups/:id", async (req: ScimRequest, res: Response) => {
  try {
    const baseUrl = buildScimBaseUrl(req);
    const group = await SupergroupsService.getScimGroupById(
      req.scimTenantId!,
      String(req.params.id),
      baseUrl
    );
    if (!group) return sendScimError(res, 404, "Group not found.");
    return sendScimJson(res, 200, group);
  } catch (err: any) {
    return sendScimError(res, err?.status || 500, err?.message || "Failed to fetch SCIM group.");
  }
});
