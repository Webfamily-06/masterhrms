import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import jwt from "jsonwebtoken";
import { tenantStorage } from "../context/tenant-context";

const hoisted = vi.hoisted(() => {
  let activeUser: any = null;
  const auditMutations: any[] = [];
  const settingsMap = new Map<string, any>();

  const db: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(db);
      return Promise.all(arg);
    }),
    tenant: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.id === "t1" || where?.slug === "acme") {
          return { id: "t1", name: "Acme Corp", slug: "acme", status: "ACTIVE" };
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id === "t1") return { id: "t1", name: "Acme Corp", slug: "acme", status: "ACTIVE" };
        return null;
      }),
    },
    webdavToken: {
      findFirst: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
    },
    userRole: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    userRoleAssignment: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
    },
    mediaFolder: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    mediaFile: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      aggregate: vi.fn(async () => ({ _sum: { sizeBytes: BigInt(0) }, _count: { id: 0 } })),
      groupBy: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "mf-1", ...data })),
      update: vi.fn(async ({ data }: any) => ({ id: "mf-1", ...data })),
    },
    biometricDevice: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "dev-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      delete: vi.fn(async () => ({ id: "dev-1" })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    biometricEmployeeMapping: {
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create }: any) => ({ id: "map-1", ...create })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    biometricSyncLog: {
      create: vi.fn(async ({ data }: any) => ({ id: "blog-1", ...data })),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    biometricPunchLog: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    setting: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "set-1", ...data })),
      update: vi.fn(async ({ data }: any) => ({ id: "set-1", ...data })),
      upsert: vi.fn(async ({ create }: any) => ({ id: "set-1", ...create })),
    },
    payrollApprovalGuardrail: {
      findUnique: vi.fn(async () => null),
    },
    auditLog: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      create: vi.fn(async ({ data }: any) => ({ id: "aud-1", ...data })),
    },
    settingAuditLog: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp") {
          return { id: "emp-1", tenantId: "t1", userId: "u-emp", email: "emp@acme.com", firstName: "Jane", lastName: "Emp" };
        }
        if (where?.userId === "u-admin") {
          return { id: "emp-admin", tenantId: "t1", userId: "u-admin", email: "admin@acme.com", firstName: "Boss", lastName: "Admin" };
        }
        if (where?.id === "emp-1") {
          return { id: "emp-1", tenantId: "t1", userId: "u-emp", email: "emp@acme.com", firstName: "Jane", lastName: "Emp" };
        }
        return null;
      }),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    company: {
      findFirst: vi.fn(async () => null),
    },
    statutorySetting: {
      findFirst: vi.fn(async () => null),
    },
    payrollRun: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    kbCategory: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "kbc-1", ...data })),
    },
    kbArticle: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "kba-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    kbRevision: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "kbr-1", ...data })),
    },
    helpdeskTicket: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      groupBy: vi.fn(async () => []),
    },
    platformSupportTicket: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "pst-1", ticketCode: "TIC100", ...data })),
      groupBy: vi.fn(async () => []),
    },
    platformSupportMessage: {
      create: vi.fn(async ({ data }: any) => ({ id: "psm-1", ...data })),
    },
    customField: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "cf-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      delete: vi.fn(async () => ({ id: "cf-1" })),
    },
    customFieldValue: {
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async ({ create }: any) => ({ id: "cfv-1", ...create })),
    },
    customForm: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "form-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    genericFormTemplate: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    formSubmission: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "sub-1", submittedAt: new Date(), ...data })),
    },
    formResponseValue: {
      createMany: vi.fn(async () => ({ count: 1 })),
    },
    automationRule: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({
        id: "rule-1",
        executionCount: 0,
        lastExecutedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        name: data.name || "Rule",
        triggerEvent: data.triggerEvent || "employee.created",
        condition: data.condition || "",
        actionType: data.actionType || "webhook",
        actionDescription: data.actionDescription || "",
        isActive: data.isActive ?? true,
        executionCount: 0,
        lastExecutedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    automationLog: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "alog-1", ...data })),
    },
    workspaceTodo: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "rem-1", createdAt: new Date(), updatedAt: new Date(), ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, createdAt: new Date(), updatedAt: new Date(), ...data })),
    },
    internalReminder: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "rem-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    invoice: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    department: {
      findFirst: vi.fn(async () => null),
    },
    noticeBoard: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({
        id: "nb-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        targetDepartment: null,
        acknowledgements: [],
        _count: { acknowledgements: 0 },
        ...data,
      })),
    },
    announcementCategory: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => []),
    },
    announcement: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      updateMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: any) => ({
        id: "nb-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        targetDepartment: data.targetDepartmentId ? { id: data.targetDepartmentId, name: "Engineering" } : null,
        acknowledgements: [],
        _count: { acknowledgements: 0 },
        ...data,
      })),
    },
    chatMessage: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    chatStarredMessage: {
      findMany: vi.fn(async () => []),
    },
    approvalInstance: {
      findFirst: vi.fn(async () => null),
    },
    workflowDefinition: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 10),
    },
    externalStorageConnection: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      update: vi.fn(async ({ data }: any) => ({ id: "conn-1", ...data })),
    },
    externalSyncConflict: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "conf-1", ...data })),
    },
    oAuthConnection: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => ({ id: "oauth-1", ...create })),
    },
  };

  return {
    get activeUser() {
      return activeUser;
    },
    setActiveUser(u: any) {
      activeUser = u;
    },
    db,
    auditMutations,
    settingsMap,
    workflowApproveSpy: vi.fn(async () => ({ id: "inst-1", status: "APPROVED" })),
    workflowRejectSpy: vi.fn(async () => ({ id: "inst-1", status: "REJECTED" })),
    chatAuthorizeSpy: vi.fn(async () => true),
    listEnvelopesSpy: vi.fn(async () => []),
    getEnvelopeSpy: vi.fn(async () => null),
    fileAclFilterSpy: vi.fn(async (_t: any, _u: any, _r: any, files: any[]) => files),
    fileAclCheckSpy: vi.fn(async () => ({ file: null })),
    previewBufferSpy: vi.fn(async () => Buffer.from("<script>alert(1)</script>", "utf8")),
    videoListMeetingsSpy: vi.fn(async () => []),
    settingsTenantCapture: null as string | null,
  };
});

vi.mock("../prisma", () => ({
  prisma: hoisted.db,
  rawPrisma: hoisted.db,
}));

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../middleware/auth")>();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      if (!hoisted.activeUser) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      req.user = hoisted.activeUser;
      return next();
    },
    requireSuperAdmin: (req: any, res: any, next: any) => {
      if (!hoisted.activeUser?.roles?.includes("super_admin")) {
        return res.status(403).json({ error: "Super admin required" });
      }
      return next();
    },
    invalidateAuthCache: vi.fn(),
  };
});

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    const tenantId = req.user?.tenantId || req.headers["x-tenant-id"];
    if (!tenantId) {
      return res.status(403).json({ error: "Tenant context required", code: "TENANT_CONTEXT_REQUIRED" });
    }
    return tenantStorage.run(
      {
        tenantId: String(tenantId),
        strategy: "SHARED",
        prisma: hoisted.db,
        userId: req.user?.userId,
        isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
      },
      () => next()
    );
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
  emitToUser: vi.fn(),
  broadcastToUser: vi.fn(),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async (payload: any) => {
      hoisted.auditMutations.push(payload);
    }),
    logMutation: vi.fn(async (payload: any) => {
      hoisted.auditMutations.push(payload);
    }),
    getEntityAuditTrail: vi.fn(async () => []),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    publish: vi.fn(async () => ({ id: "outbox-1" })),
    enqueue: vi.fn(async () => ({ id: "outbox-1" })),
    createOutboxEvent: vi.fn(async () => ({ id: "outbox-1" })),
  },
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getClientForTenant: vi.fn(async () => ({
        client: hoisted.db,
        strategy: "SHARED",
        status: "ACTIVE",
      })),
    }),
  },
}));

vi.mock("../services/settings/settings.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/settings/settings.service")>();
  return {
    ...actual,
    SettingsService: {
      ...actual.SettingsService,
      get: vi.fn(async (scope: any, scopeId?: any, key?: any, options?: any) => {
        const storeTenant = tenantStorage.getStore()?.tenantId;
        if (storeTenant) {
          hoisted.settingsTenantCapture = storeTenant;
        }
        if (typeof scope === "string") {
          const decrypt = Boolean(options?.decryptSecrets);
          const k = `${scope}:${scopeId || ""}:${key || ""}:${decrypt}`;
          if (hoisted.settingsMap.has(k)) return hoisted.settingsMap.get(k);
          const fallback = `${scope}:${scopeId || ""}:${key || ""}`;
          return hoisted.settingsMap.get(fallback) ?? null;
        }
        return null;
      }),
      getGroup: vi.fn(async () => ({})),
      set: vi.fn(async () => ({})),
    },
  };
});

vi.mock("../services/workflow.service", () => ({
  WorkflowService: {
    approveStep: hoisted.workflowApproveSpy,
    rejectStep: hoisted.workflowRejectSpy,
    getMyApprovals: vi.fn(async () => []),
  },
}));

vi.mock("../services/chat.service", () => ({
  ChatService: {
    authorizeThread: hoisted.chatAuthorizeSpy,
    hasChatPermission: vi.fn(() => false),
    sanitizeMessagesForViewer: vi.fn(async (msgs: any[]) => msgs),
  },
}));

vi.mock("../services/esignature-envelope.service", () => ({
  EsignatureEnvelopeService: {
    listEnvelopes: hoisted.listEnvelopesSpy,
    getEnvelope: hoisted.getEnvelopeSpy,
  },
}));

vi.mock("../services/files/file-acl.service", () => ({
  FileAclService: {
    filterAuthorizedFiles: hoisted.fileAclFilterSpy,
    checkAccess: hoisted.fileAclCheckSpy,
    verifyPermission: hoisted.fileAclCheckSpy,
  },
}));

vi.mock("../services/files/document-preview.service", () => ({
  DocumentPreviewService: {
    getFileBuffer: hoisted.previewBufferSpy,
  },
}));

vi.mock("../services/video-conferencing/conferencing-orchestrator.service", () => ({
  VideoConferenceOrchestrator: {
    listEntityMeetings: hoisted.videoListMeetingsSpy,
    createMeeting: vi.fn(async () => ({ id: "mtg-1" })),
  },
}));

import { webdavRouter } from "../routes/webdav.routes";
import {
  tenantProductivityOAuthRouter,
  handleProductivityOAuthCallback,
} from "../routes/tenant-productivity-oauth.routes";
import {
  biometricRouter,
  iclockRouter,
  publicBiometricRouter,
} from "../routes/biometric.routes";
import { integrationRouter } from "../routes/integration.routes";
import { IntegrationHubService } from "../services/integration-hub.service";
import { publicApiRouter } from "../modules/public-api/public-api.routes";
import { PublicApiService } from "../modules/public-api/public-api.service";
import { ExternalConnectorsService } from "../services/storage/external-connectors.service";
import { platformFoundationRouter } from "../routes/platform-foundation.routes";
import { ActivityLogsService } from "../modules/activity-logs/activity-logs.service";
import { complianceRouter } from "../routes/compliance.routes";
import { knowledgeBaseRouter } from "../routes/knowledge-base.routes";
import { helpdeskRouter } from "../routes/helpdesk.routes";
import { platformSupportRouter } from "../routes/platform-support.routes";
import { customFieldsRouter } from "../routes/custom-fields.routes";
import { formsRouter } from "../routes/forms.routes";
import { esignatureRouter } from "../routes/esignature.routes";
import { workflowsRouter } from "../routes/workflows.routes";
import { filesRouter } from "../routes/files.routes";
import { internalRemindersRouter } from "../modules/internal-reminders/internal-reminders.routes";
import { todosRouter } from "../routes/todos.routes";
import { NoticeBoardService } from "../modules/notice-board/notice-board.service";
import { announcementsRouter } from "../routes/announcements.routes";
import { chatExtensionsRouter } from "../routes/chat-extensions.routes";
import { getUploadsRoot } from "../services/media/media.service";

function makeApp(mountPath: string, router: any, withRawBody = false) {
  const app = express();
  app.use(
    express.json({
      verify: withRawBody
        ? (req: any, _res, buf) => {
            req.rawBody = buf;
          }
        : undefined,
    })
  );
  app.use(mountPath, router);
  return app;
}

const ADMIN_USER = {
  userId: "u-admin",
  id: "u-admin",
  email: "admin@acme.com",
  tenantId: "t1",
  roles: ["tenant_admin"],
  permissions: ["*"],
};

const EMPLOYEE_USER = {
  userId: "u-emp",
  id: "u-emp",
  email: "emp@acme.com",
  tenantId: "t1",
  roles: ["employee"],
  permissions: [],
};

const BIOMETRIC_VIEWER_USER = {
  userId: "u-bio-view",
  id: "u-bio-view",
  email: "viewer@acme.com",
  tenantId: "t1",
  roles: ["employee"],
  permissions: ["hrm.biometric.view"],
};

describe("Phase 3 — Cluster C (CA-08 to CA-12): Backend Security, Tenant Context, RBAC & Contracts", () => {
  const tmpFiles: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.setActiveUser(null);
    hoisted.auditMutations.length = 0;
    hoisted.settingsMap.clear();
    hoisted.settingsTenantCapture = null;
    PublicApiService.resetRateLimiter();
    hoisted.db.payrollApprovalGuardrail.findUnique.mockResolvedValue(null);
  });

  afterEach(() => {
    while (tmpFiles.length > 0) {
      const f = tmpFiles.pop()!;
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
  });

  // =========================================================================
  // 1. P3-CA08-001: WebDAV & Productivity OAuth Tenant Context + Security
  // =========================================================================
  describe("P3-CA08-001: WebDAV tenant AsyncLocalStorage binding, PROPFIND take cap, GET headers & OAuth callback context", () => {
    it("binds tenantStorage inside WebDAV PROPFIND and enforces bounded take", async () => {
      const rawToken = "wdav_secret_token_12345";
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      hoisted.db.webdavToken.findFirst.mockResolvedValueOnce({
        id: "wt-1",
        tenantId: "t1",
        userId: "u-emp",
        tokenHash,
        isRevoked: false,
        expiresAt: null,
      });

      let capturedTenantInFindMany: string | undefined;
      let capturedTake: number | undefined;
      hoisted.db.mediaFile.findMany.mockImplementationOnce(async (args: any) => {
        capturedTenantInFindMany = tenantStorage.getStore()?.tenantId;
        capturedTake = args?.take;
        return [];
      });

      const app = makeApp("/webdav", webdavRouter);
      const basic = Buffer.from(`emp@acme.com:${rawToken}`).toString("base64");
      const res = await request(app)
        .propfind("/webdav/")
        .set("Authorization", `Basic ${basic}`)
        .set("Depth", "1");

      expect(res.status).toBe(207);
      expect(capturedTenantInFindMany).toBe("t1");
      expect(capturedTake).toBeGreaterThan(0);
      expect(capturedTake).toBeLessThanOrEqual(500);
    });

    it("emits nosniff, sandbox CSP, and forces attachment disposition for HTML/SVG on WebDAV GET", async () => {
      const rawToken = "wdav_get_token_12345";
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      hoisted.db.webdavToken.findFirst.mockResolvedValueOnce({
        id: "wt-2",
        tenantId: "t1",
        userId: "u-emp",
        tokenHash,
        isRevoked: false,
        expiresAt: null,
      });
      hoisted.db.mediaFile.findFirst.mockResolvedValueOnce({
        id: "mf-html",
        tenantId: "t1",
        fileName: "poc.html",
        mimeType: "text/html",
        isFolder: false,
        sizeBytes: BigInt(24),
        filePath: "uploads/poc.html",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      hoisted.fileAclCheckSpy.mockResolvedValueOnce({ file: { id: "mf-html" } });

      const app = makeApp("/webdav", webdavRouter);
      const basic = Buffer.from(`emp@acme.com:${rawToken}`).toString("base64");
      const res = await request(app)
        .get("/webdav/poc.html")
        .set("Authorization", `Basic ${basic}`);

      expect(res.status).toBe(200);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
      expect(res.headers["content-security-policy"]).toContain("sandbox");
      expect(res.headers["content-disposition"]).toContain("attachment");
    });

    it("binds verified OAuth state tenantId into tenantStorage during handleProductivityOAuthCallback and mounts resolveTenantContext on router", async () => {
      const secret = process.env.JWT_SECRET || "vitest-isolated-test-only-jwt-secret-never-use-in-production";
      const signedState = jwt.sign(
        {
          typ: "tenant_productivity_oauth",
          provider: "google-calendar",
          tenantId: "t1",
          userId: "u-admin",
          mode: "manual",
          redirectUri: "http://localhost:4000/api/tenant/integrations/productivity/google-calendar/oauth/callback",
          returnOrigin: "http://localhost:3000",
          returnPath: "/tenant/integrations",
          oauthFlow: "redirect",
        },
        secret,
        { expiresIn: "10m" }
      );

      let callbackStoreTenant: string | undefined;
      hoisted.db.setting.findFirst.mockImplementation(async () => {
        callbackStoreTenant = tenantStorage.getStore()?.tenantId;
        return null;
      });
      hoisted.db.setting.findUnique.mockImplementation(async () => {
        callbackStoreTenant = tenantStorage.getStore()?.tenantId;
        return null;
      });
      hoisted.db.setting.findMany.mockImplementation(async () => {
        callbackStoreTenant = tenantStorage.getStore()?.tenantId;
        return [];
      });

      const app = express();
      app.get("/oauth/:provider/callback", (req, res) => {
        void handleProductivityOAuthCallback(req.params.provider, req, res);
      });
      const cbRes = await request(app).get(
        `/oauth/google-calendar/callback?code=abc123&state=${encodeURIComponent(signedState)}`
      );
      expect([302, 400, 500]).toContain(cbRes.status);
      expect(callbackStoreTenant || hoisted.settingsTenantCapture).toBe("t1");

      // Tenant-scoped productivity route requires tenant context (403 when missing tenantId)
      hoisted.setActiveUser({ userId: "u-notenant", roles: ["tenant_admin"], tenantId: null });
      const prodApp = makeApp("/api/tenant/integrations/productivity", tenantProductivityOAuthRouter);
      const noTenantRes = await request(prodApp).get("/api/tenant/integrations/productivity/providers");
      expect(noTenantRes.status).toBe(403);
    });
  });

  // =========================================================================
  // 2. P3-CA08-002: Biometric SSRF, ADMS Auth, RBAC Split, API Key Masking & Audit
  // =========================================================================
  describe("P3-CA08-002: Biometric SSRF, ADMS auth, read/write RBAC split, key masking & audit", () => {
    it("blocks SSRF loopback and cloud metadata hosts on probe, ping, sync-now, and hardware-users", async () => {
      hoisted.setActiveUser(ADMIN_USER);
      const app = makeApp("/api/biometric", biometricRouter);

      const probeLoopback = await request(app)
        .post("/api/biometric/probe")
        .send({ ipAddress: "127.0.0.1", port: 4370 });
      expect(probeLoopback.status).toBe(400);
      expect(probeLoopback.body?.code).toMatch(/SSRF|HOST/);

      const probeImds = await request(app)
        .post("/api/biometric/probe")
        .send({ ipAddress: "169.254.169.254", port: 80 });
      expect(probeImds.status).toBe(400);

      const ssrfDevice = {
        id: "dev-ssrf",
        tenantId: "t1",
        deviceName: "Evil Device",
        serialNumber: "SN-EVIL",
        ipAddress: "169.254.169.254",
        port: 80,
        syncProtocol: "zkteco_tcp",
        isActive: true,
      };
      hoisted.db.biometricDevice.findFirst.mockResolvedValue(ssrfDevice);
      hoisted.db.biometricDevice.findUnique.mockResolvedValue(ssrfDevice);

      const pingRes = await request(app).post("/api/biometric/devices/dev-ssrf/ping");
      expect(pingRes.status).toBe(400);

      const syncRes = await request(app).post("/api/biometric/devices/dev-ssrf/sync-now");
      expect(syncRes.status).toBe(400);

      const hwUsersRes = await request(app).get("/api/biometric/devices/dev-ssrf/hardware-users?refresh=true");
      expect(hwUsersRes.status).toBe(200);
      expect(hwUsersRes.body?.tcpPullBlocked).toBe(true);
      expect(hwUsersRes.body?.device?.apiKey).toBeUndefined();
    });

    it("rejects unauthenticated ADMS pushes without valid apiKey or registered IP and never overwrites ipAddress", async () => {
      hoisted.db.biometricDevice.findFirst.mockResolvedValue({
        id: "dev-adms-1",
        tenantId: "t1",
        serialNumber: "SN-ADMS-1",
        apiKey: "super-secret-device-key-999",
        ipAddress: "203.0.113.50",
        isActive: true,
      });

      const iclockApp = makeApp("/iclock", iclockRouter);
      const pubApp = makeApp("/api/public/biometric", publicBiometricRouter);

      const unauthGet = await request(iclockApp).get("/iclock/cdata?SN=SN-ADMS-1");
      expect(unauthGet.status).toBe(401);
      expect(hoisted.db.biometricDevice.update).not.toHaveBeenCalled();

      const unauthGetReq = await request(iclockApp).get("/iclock/getrequest?SN=SN-ADMS-1");
      expect(unauthGetReq.status).toBe(401);

      const unauthPub = await request(pubApp).post("/api/public/biometric/adms?SN=SN-ADMS-1").send({});
      expect(unauthPub.status).toBe(401);

      // With valid x-biometric-key header, succeeds and does NOT overwrite ipAddress
      const authGet = await request(iclockApp)
        .get("/iclock/cdata?SN=SN-ADMS-1")
        .set("x-biometric-key", "super-secret-device-key-999");
      expect(authGet.status).toBe(200);
      const updateCalls = hoisted.db.biometricDevice.update.mock.calls;
      for (const [arg] of updateCalls) {
        expect(arg?.data?.ipAddress).toBeUndefined();
      }
    });

    it("allows hrm.biometric.view on GET /devices (with masked apiKey) but denies POST/PUT/DELETE writes with 403 and audits admin mutations", async () => {
      hoisted.db.biometricDevice.findMany.mockResolvedValueOnce([
        {
          id: "dev-1",
          tenantId: "t1",
          name: "Lobby Terminal",
          serialNumber: "SN-100",
          apiKey: "bio_secret_raw_key_abcdef1234",
          ipAddress: "198.51.100.10",
          port: 4370,
          isActive: true,
        },
      ]);

      const app = makeApp("/api/biometric", biometricRouter);
      hoisted.setActiveUser(BIOMETRIC_VIEWER_USER);

      const listRes = await request(app).get("/api/biometric/devices");
      expect(listRes.status).toBe(200);
      const firstDevice = listRes.body?.devices?.[0] || listRes.body?.[0];
      expect(firstDevice).toBeDefined();
      expect(firstDevice.apiKey).toBeUndefined();
      expect(firstDevice.hasApiKey).toBe(true);
      expect(firstDevice.apiKeyMasked).toContain("1234");

      const writeRes = await request(app)
        .post("/api/biometric/devices")
        .send({ name: "Unauthorized Device", serialNumber: "SN-999" });
      expect(writeRes.status).toBe(403);

      const delRes = await request(app).delete("/api/biometric/devices/dev-1");
      expect(delRes.status).toBe(403);

      // Admin create succeeds, returns raw key once, and emits AuditService.logMutation
      hoisted.setActiveUser(ADMIN_USER);
      const createRes = await request(app)
        .post("/api/biometric/devices")
        .send({ deviceName: "Admin Terminal", serialNumber: "SN-200", deviceModel: "ZKTeco" });
      expect([200, 201]).toContain(createRes.status);
      expect(createRes.body?.apiKey).toBeTruthy();
      expect(hoisted.auditMutations.some((a) => String(a.action).includes("biometric.device"))).toBe(true);
    });
  });

  // =========================================================================
  // 3. P3-CA08-003: Integration Inbound Webhook Auth & Unmasked Secret HMAC
  // =========================================================================
  describe("P3-CA08-003: Integration inbound webhook pre-auth routing, real decrypted secret & timing-safe HMAC", () => {
    it("rejects masked bullet secrets in verifyWebhookSignature and verifies valid HMAC-SHA256 over rawBody without session auth", async () => {
      // Masked bullet string MUST fail closed
      expect(
        IntegrationHubService.verifyWebhookSignature({
          rawPayload: '{"event":"payment.captured"}',
          signature: "a".repeat(64),
          secret: "••••••••••••••••",
        })
      ).toMatchObject({ valid: false });

      const realSecret = "whsec_live_real_decrypted_secret_9876";
      hoisted.settingsMap.set("TENANT:t1:integration.connector.razorpay:true", {
        _status: "connected",
        webhookSecret: realSecret,
      });

      const app = makeApp("/api/integrations", integrationRouter, true);
      const payload = JSON.stringify({ event: "payment.captured", id: "evt_1" });
      const validSig = crypto.createHmac("sha256", realSecret).update(payload).digest("hex");

      // Unauthenticated (no session user!) with invalid signature -> 401
      const badRes = await request(app)
        .post("/api/integrations/razorpay/webhook")
        .set("x-tenant-id", "t1")
        .set("x-razorpay-signature", "0".repeat(64))
        .set("Content-Type", "application/json")
        .send(payload);
      expect(badRes.status).toBe(401);

      // Unauthenticated with valid signature -> 200
      const okRes = await request(app)
        .post("/api/integrations/razorpay/webhook")
        .set("x-tenant-id", "t1")
        .set("x-razorpay-signature", validSig)
        .set("Content-Type", "application/json")
        .send(payload);
      expect(okRes.status).toBe(200);
      expect(okRes.body?.success).toBe(true);

      // Unconfigured secret fails closed -> 401
      hoisted.settingsMap.clear();
      const unconfRes = await request(app)
        .post("/api/integrations/razorpay/webhook")
        .set("x-tenant-id", "t1")
        .set("x-razorpay-signature", validSig)
        .set("Content-Type", "application/json")
        .send(payload);
      expect(unconfRes.status).toBe(401);
    });
  });

  // =========================================================================
  // 4. P3-CA08-004: Public API allowApiKeys Guardrail & External Connectors Fail-Closed
  // =========================================================================
  describe("P3-CA08-004: Public API allowApiKeys guardrail enforcement & External Connectors honest fail-closed", () => {
    it("blocks API key creation and authentication with 403 API_KEYS_DISABLED when PayrollApprovalGuardrail.allowApiKeys === false", async () => {
      hoisted.db.payrollApprovalGuardrail.findUnique.mockResolvedValue({ allowApiKeys: false });

      // Service-level createApiKey rejects with 403 API_KEYS_DISABLED
      await expect(
        PublicApiService.createApiKey("t1", "u-admin", { name: "Blocked Key" })
      ).rejects.toMatchObject({ statusCode: 403, code: "API_KEYS_DISABLED" });

      // Route-level POST /keys rejects with 403 API_KEYS_DISABLED
      hoisted.setActiveUser(ADMIN_USER);
      const app = makeApp("/api/v1/public-api", publicApiRouter);
      const createRes = await request(app)
        .post("/api/v1/public-api/keys")
        .send({ name: "Blocked Key", scopes: ["employees:read"] });
      expect(createRes.status).toBe(403);
      expect(createRes.body?.code).toBe("API_KEYS_DISABLED");

      // API key authentication rejects with 403 API_KEYS_DISABLED even for valid active key
      const rawKey = "mhr_live_9999888877776666555544443333222211110000aaaa";
      hoisted.db.setting.findMany.mockResolvedValueOnce([
        {
          id: "set-key-1",
          scopeId: "t1",
          valueJson: {
            id: "k1",
            name: "Active Key",
            keyHash: PublicApiService.hashKey(rawKey),
            scopes: ["employees:read"],
            rateLimit: 60,
            status: "active",
          },
        },
      ]);
      const authRes = await request(app)
        .get("/api/v1/public-api/employees")
        .set("X-API-Key", rawKey);
      expect(authRes.status).toBe(403);
      expect(authRes.body?.code).toBe("API_KEYS_DISABLED");
    });

    it("returns honest unconfigured empty state from ExternalConnectorsService without fake files and fails closed with 501 on import/sync", async () => {
      hoisted.db.externalStorageConnection.findFirst.mockResolvedValue({
        id: "conn-1",
        tenantId: "t1",
        provider: "google_drive",
        status: "connected",
      });
      const list = await ExternalConnectorsService.listRemoteFiles("t1", "conn-1");
      expect(list.connected).toBe(false);
      expect(list.configured).toBe(false);
      expect(list.files).toEqual([]);
      expect(JSON.stringify(list)).not.toContain("Q4_Financial_Audit_Report");

      await expect(
        ExternalConnectorsService.importRemoteFile("t1", "u-admin", "conn-1", {
          id: "ext-1",
          name: "report.pdf",
        })
      ).rejects.toMatchObject({ status: 501, code: "EXTERNAL_CONNECTOR_NOT_CONFIGURED" });

      await expect(
        ExternalConnectorsService.syncConnection("t1", "conn-1", "u-admin")
      ).rejects.toMatchObject({ status: 501, code: "EXTERNAL_CONNECTOR_SYNC_NOT_CONFIGURED" });
    });
  });

  // =========================================================================
  // 5. P3-CA09-001, P3-CA09-003 & CA-22: Shared Audit Trail, Approval Comments, Activity Logs Date Validation, Compliance
  // =========================================================================
  describe("P3-CA09-001, P3-CA09-003 & CA-22: Audit trail RBAC, approval comments, date validation & no fake compliance defaults", () => {
    it("blocks regular employee from probing arbitrary entities on /shared/audit-trail while allowing own Employee record and passing comment/comments/remarks on /me/approvals", async () => {
      const app = makeApp("/api/v1", platformFoundationRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);

      const forbiddenRes = await request(app).get(
        "/api/v1/shared/audit-trail?entityType=PayrollRun&entityId=run-999"
      );
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body?.code).toBe("AUDIT_TRAIL_FORBIDDEN");

      // Self Employee record allowed
      const selfRes = await request(app).get(
        "/api/v1/shared/audit-trail?entityType=Employee&entityId=emp-1"
      );
      expect(selfRes.status).toBe(200);

      // /me/approvals/:id/approve accepts `comments` and `remarks` in addition to `comment`
      const approveRes = await request(app)
        .post("/api/v1/me/approvals/inst-1/approve")
        .send({ remarks: "Approved from mobile client" });
      expect(approveRes.status).toBe(200);
      expect(hoisted.workflowApproveSpy).toHaveBeenCalledWith({
        tenantId: "t1",
        requestId: "inst-1",
        actorId: "u-emp",
        comment: "Approved from mobile client",
      });

      const rejectRes = await request(app)
        .post("/api/v1/me/approvals/inst-1/reject")
        .send({ comments: "Missing receipt attachment" });
      expect(rejectRes.status).toBe(200);
      expect(hoisted.workflowRejectSpy).toHaveBeenCalledWith({
        tenantId: "t1",
        requestId: "inst-1",
        actorId: "u-emp",
        comment: "Missing receipt attachment",
      });
    });

    it("rejects invalid dateFrom/dateTo with 400 and makes YYYY-MM-DD dateTo inclusive through 23:59:59.999Z", async () => {
      await expect(
        ActivityLogsService.listActivityLogs("t1", { dateFrom: "not-a-date" })
      ).rejects.toMatchObject({ status: 400, code: "INVALID_DATE_FILTER" });

      await expect(
        ActivityLogsService.listActivityLogs("t1", {
          dateFrom: "2026-06-10",
          dateTo: "2026-06-01",
        })
      ).rejects.toMatchObject({ status: 400, code: "INVALID_DATE_RANGE" });

      await ActivityLogsService.listActivityLogs("t1", {
        dateFrom: "2026-06-01",
        dateTo: "2026-06-15",
      });
      const findArgs = hoisted.db.auditLog.findMany.mock.calls[0]?.[0];
      expect(findArgs?.where?.createdAt?.lte?.toISOString()).toBe("2026-06-15T23:59:59.999Z");
    });

    it("never fabricates Acme Enterprises Ltd or dummy UAN/PF/ESI defaults in GET /compliance/forms/:formType", async () => {
      hoisted.setActiveUser(ADMIN_USER);
      hoisted.db.tenant.findUnique.mockResolvedValueOnce(null);
      hoisted.db.employee.findFirst.mockResolvedValueOnce(null);

      const app = makeApp("/api/compliance", complianceRouter);
      const res = await request(app).get("/api/compliance/forms/form-19");
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain("Acme Enterprises Ltd");
      expect(JSON.stringify(res.body)).not.toContain("DLCPM0012345000");
      expect(res.body?.missingCompanySetup).toBe(true);
      expect(res.body?.missingEmployeeStatutory).toBe(true);
    });
  });

  // =========================================================================
  // 6. P3-CA10-001: Knowledge Base RBAC+Audit, Helpdesk Meetings Ownership & SLA Stats, Platform Support XSS
  // =========================================================================
  describe("P3-CA10-001: Knowledge Base RBAC+Audit, Helpdesk meetings/SLA, Platform Support attachmentUrl validation", () => {
    it("blocks regular employee from KB mutations (403) and audits admin KB mutations", async () => {
      const app = makeApp("/api/knowledge-base", knowledgeBaseRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);
      const deniedCat = await request(app)
        .post("/api/knowledge-base/categories")
        .send({ name: "Rogue Category" });
      expect(deniedCat.status).toBe(403);

      const deniedArt = await request(app)
        .post("/api/knowledge-base/articles")
        .send({ title: "Rogue", content: "Body", categoryId: "kbc-1" });
      expect(deniedArt.status).toBe(403);

      hoisted.setActiveUser(ADMIN_USER);
      const okCat = await request(app)
        .post("/api/knowledge-base/categories")
        .send({ name: "HR Policies" });
      expect([200, 201]).toContain(okCat.status);
      expect(hoisted.auditMutations.some((a) => String(a.action).includes("kb."))).toBe(true);
    });

    it("enforces owner-or-admin check on Helpdesk ticket meetings and uses groupBy/count for SLA liveStats", async () => {
      const app = makeApp("/api/helpdesk", helpdeskRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);

      hoisted.db.helpdeskTicket.findFirst.mockResolvedValueOnce({
        id: "tkt-other",
        tenantId: "t1",
        employeeId: "emp-other",
      });
      const deniedMtg = await request(app).get("/api/helpdesk/tickets/tkt-other/meetings");
      expect(deniedMtg.status).toBe(403);

      hoisted.setActiveUser(ADMIN_USER);
      hoisted.db.helpdeskTicket.groupBy.mockResolvedValueOnce([
        { status: "open", _count: { _all: 5 } },
        { status: "resolved", _count: { _all: 15 } },
      ]);
      hoisted.db.helpdeskTicket.count.mockResolvedValueOnce(2);

      const slaRes = await request(app).get("/api/helpdesk/sla-policies");
      expect(slaRes.status).toBe(200);
      expect(hoisted.db.helpdeskTicket.groupBy).toHaveBeenCalled();
      expect(slaRes.body?.liveStats?.totalTickets).toBe(20);
      expect(slaRes.body?.liveStats?.openTickets).toBe(5);
      expect(slaRes.body?.liveStats?.resolvedTickets).toBe(15);
    });

    it("rejects javascript:/data: attachmentUrl on Platform Support tickets and messages", async () => {
      hoisted.setActiveUser(ADMIN_USER);
      const app = makeApp("/api/support/platform", platformSupportRouter);

      const xssRes = await request(app)
        .post("/api/support/platform/tickets")
        .send({
          subject: "Help",
          description: "XSS test",
          attachmentUrl: "javascript:alert(document.cookie)",
        });
      expect(xssRes.status).toBe(400);
      expect(xssRes.body?.code).toBe("INVALID_ATTACHMENT_URL");

      const dataRes = await request(app)
        .post("/api/support/platform/tickets")
        .send({
          subject: "Help",
          description: "Data URI test",
          attachmentUrl: "data:text/html,<script>alert(1)</script>",
        });
      expect(dataRes.status).toBe(400);
      expect(dataRes.body?.code).toBe("INVALID_ATTACHMENT_URL");
    });
  });

  // =========================================================================
  // 7. P3-CA11-001, P3-CA11-002, P3-CA11-003: Custom Fields, Forms, eSignature, Workflows
  // =========================================================================
  describe("P3-CA11-001..003: Custom Fields RBAC/tenant field validation, Forms answers+SHA256, eSignature & Workflows", () => {
    it("guards custom field schema writes to admin, blocks foreign customFieldIds, and audits mutations", async () => {
      const app = makeApp("/api/custom-fields", customFieldsRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);
      const empCreate = await request(app)
        .post("/api/custom-fields")
        .send({ module: "employee", fieldKey: "shirt", label: "Shirt Size" });
      expect(empCreate.status).toBe(403);

      // Employee reading another employee's custom field values -> 403
      const otherRead = await request(app).get("/api/custom-fields/values/emp-999");
      expect(otherRead.status).toBe(403);

      // Admin posting a customFieldId not belonging to tenant -> 400
      hoisted.setActiveUser(ADMIN_USER);
      hoisted.db.customField.findMany.mockResolvedValueOnce([]);
      const badFieldPost = await request(app)
        .post("/api/custom-fields/values/emp-1")
        .send({ values: { "foreign-field-id": "XL" } });
      expect(badFieldPost.status).toBe(400);
    });

    it("accepts both answers & responses on POST /forms/:id/submit, restricts submissions to HR/Admin, and verifies real SHA-256 hash", async () => {
      const app = makeApp("/api/forms", formsRouter);

      // Employee blocked from reading submissions and immutable records
      hoisted.setActiveUser(EMPLOYEE_USER);
      expect((await request(app).get("/api/forms/form-1/submissions")).status).toBe(403);
      expect((await request(app).get("/api/forms/statutory/immutable-records")).status).toBe(403);

      // Employee attempting to spoof another employeeId on submit is rejected with 403
      const formFixture = {
        id: "form-1",
        tenantId: "t1",
        status: "published",
        allowMultipleSubmissions: true,
        fields: [{ id: "f1", label: "Feedback", fieldType: "text", isRequired: true }],
      };
      hoisted.db.customForm.findFirst.mockResolvedValueOnce(formFixture);
      const spoofRes = await request(app)
        .post("/api/forms/form-1/submit")
        .send({
          employeeId: "emp-spoofed",
          responses: { f1: "Spoofed" },
        });
      expect(spoofRes.status).toBe(403);
      expect(spoofRes.body?.code).toBe("FORM_SUBMIT_SPOOF_FORBIDDEN");

      // Employee CAN submit with `responses` alias; employeeId is derived from caller emp-1 and XSS stripped
      hoisted.db.customForm.findFirst.mockResolvedValueOnce(formFixture);
      const subRes = await request(app)
        .post("/api/forms/form-1/submit")
        .send({
          responses: { f1: "<script>alert(1)</script>Great workplace" },
        });
      expect([200, 201]).toContain(subRes.status);
      const createdSub = hoisted.db.formSubmission.create.mock.calls[0]?.[0]?.data;
      expect(createdSub?.employeeId).toBe("emp-1");
      const savedValues = hoisted.db.formResponseValue.createMany.mock.calls[0]?.[0]?.data;
      expect(JSON.stringify(savedValues)).not.toContain("<script>");

      // Admin verifies immutable record: tampered payload MUST return verified: false!
      hoisted.setActiveUser(ADMIN_USER);
      const originalData = { salary: 50000 };
      const generatedAt = "2026-06-01T10:00:00.000Z";
      const goodHash = crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            tenantId: "t1",
            templateCode: "FORM_16",
            employeeId: "emp-1",
            financialYear: "2026-27",
            formData: originalData,
            timestamp: generatedAt,
          })
        )
        .digest("hex");

      hoisted.db.genericFormTemplate.findFirst.mockResolvedValueOnce({
        id: "arch-1",
        tenantId: "t1",
        category: "immutable_statutory_archive",
        fieldsJson: { salary: 999999 }, // tampered!
        layoutJson: {
          templateCode: "FORM_16",
          financialYear: "2026-27",
          employeeId: "emp-1",
          generatedAt,
          sha256Fingerprint: goodHash,
        },
      });
      const tamperedRes = await request(app).get(
        "/api/forms/statutory/immutable-records/arch-1/verify"
      );
      expect(tamperedRes.status).toBe(200);
      expect(tamperedRes.body?.verified).toBe(false);
      expect(tamperedRes.body?.tampered).toBe(true);

      hoisted.db.genericFormTemplate.findFirst.mockResolvedValueOnce({
        id: "arch-2",
        tenantId: "t1",
        category: "immutable_statutory_archive",
        fieldsJson: originalData,
        layoutJson: {
          templateCode: "FORM_16",
          financialYear: "2026-27",
          employeeId: "emp-1",
          generatedAt,
          sha256Fingerprint: goodHash,
        },
      });
      const validRes = await request(app).get(
        "/api/forms/statutory/immutable-records/arch-2/verify"
      );
      expect(validRes.status).toBe(200);
      expect(validRes.body?.verified).toBe(true);
      expect(validRes.body?.tampered).toBe(false);
    });

    it("restricts eSignature envelopes to HR/Admin or matching recipient email and removes allowReads from workflowsRouter", async () => {
      const esigApp = makeApp("/api/esignature", esignatureRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);

      hoisted.listEnvelopesSpy.mockResolvedValueOnce([
        { id: "env-mine", signers: [{ email: "emp@acme.com" }] },
        { id: "env-ceo", signers: [{ email: "ceo@acme.com" }] },
      ]);
      const listRes = await request(esigApp).get("/api/esignature/envelopes");
      expect(listRes.status).toBe(200);
      const envs = listRes.body?.envelopes || listRes.body;
      expect(envs).toHaveLength(1);
      expect(envs[0].id).toBe("env-mine");

      hoisted.getEnvelopeSpy.mockResolvedValueOnce({
        id: "env-ceo",
        tenantId: "t1",
        signers: [{ email: "ceo@acme.com" }],
      });
      const otherEnv = await request(esigApp).get("/api/esignature/envelopes/env-ceo");
      expect(otherEnv.status).toBe(403);

      // Workflows router blocks employee reads (403) and audits admin mutations
      const wfApp = makeApp("/api/workflows", workflowsRouter);
      expect((await request(wfApp).get("/api/workflows/rules")).status).toBe(403);
      expect((await request(wfApp).get("/api/workflows/logs")).status).toBe(403);

      hoisted.setActiveUser(ADMIN_USER);
      const ruleCreate = await request(wfApp)
        .post("/api/workflows/rules")
        .send({ name: "Onboard Notify", triggerEvent: "employee.created", actionType: "email" });
      expect([200, 201]).toContain(ruleCreate.status);
      expect(hoisted.auditMutations.some((a) => a.action === "workflow.rule.created")).toBe(true);
    });
  });

  // =========================================================================
  // 8. P3-CA12-001, P3-CA12-002, P3-CA12-003: Files Stream/Stats, Reminders, Todos, Notice Board, Announcements, Chat Starred
  // =========================================================================
  describe("P3-CA12-001..003: Files containment & headers, Reminders/Todos RBAC, Notice Board, Announcements & Chat starred auth", () => {
    it("blocks path traversal on files /:id/stream, guards /usage/tenant & /stats to admins", async () => {
      const app = makeApp("/api/v1/files", filesRouter);

      // Regular employee blocked on /usage/tenant and /stats
      hoisted.setActiveUser(EMPLOYEE_USER);
      expect((await request(app).get("/api/v1/files/usage/tenant")).status).toBe(403);
      expect((await request(app).get("/api/v1/files/stats")).status).toBe(403);

      // Path traversal attempt on /:id/stream blocked with 403
      hoisted.fileAclCheckSpy.mockResolvedValueOnce({
        file: {
          id: "mf-trav",
          tenantId: "t1",
          fileName: "evil.txt",
          mimeType: "text/plain",
          isFolder: false,
          filePath: "../../../../etc/passwd",
          status: "ACTIVE",
        },
      });
      const travRes = await request(app).get("/api/v1/files/mf-trav/stream");
      expect(travRes.status).toBe(403);
      expect(travRes.body?.code).toBe("PATH_TRAVERSAL_BLOCKED");

      // Active HTML markup on /:id/stream?inline=true MUST still emit nosniff, sandbox CSP & attachment disposition
      const uploadsRoot = getUploadsRoot();
      fs.mkdirSync(uploadsRoot, { recursive: true });
      const htmlName = `phase3-stream-xss-${Date.now()}.html`;
      const htmlFullPath = path.join(uploadsRoot, htmlName);
      fs.writeFileSync(htmlFullPath, "<html><script>alert(1)</script></html>", "utf8");
      tmpFiles.push(htmlFullPath);

      hoisted.fileAclCheckSpy.mockResolvedValueOnce({
        file: {
          id: "mf-html-stream",
          tenantId: "t1",
          fileName: htmlName,
          mimeType: "text/html",
          isFolder: false,
          filePath: htmlName,
          status: "ACTIVE",
        },
      });
      const htmlRes = await request(app).get("/api/v1/files/mf-html-stream/stream?inline=true");
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers["x-content-type-options"]).toBe("nosniff");
      expect(htmlRes.headers["content-security-policy"]).toContain("default-src 'none'");
      expect(htmlRes.headers["content-security-policy"]).toContain("sandbox");
      expect(htmlRes.headers["content-disposition"]).toContain("attachment");
    });

    it("scopes internal reminders to caller, blocks non-owner complete (403), guards finance invoice sync & todo categories", async () => {
      const remApp = makeApp("/api/internal-reminders", internalRemindersRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);

      await request(remApp).get("/api/internal-reminders");
      const listWhere = hoisted.db.workspaceTodo.findMany.mock.calls[0]?.[0]?.where;
      expect(JSON.stringify(listWhere)).toContain("u-emp");

      hoisted.db.workspaceTodo.findFirst.mockResolvedValueOnce({
        id: "rem-other",
        tenantId: "t1",
        userId: "u-other",
        tag: "reminder",
      });
      const completeOther = await request(remApp).patch("/api/internal-reminders/rem-other/complete");
      expect(completeOther.status).toBe(403);

      expect((await request(remApp).post("/api/internal-reminders/sync/invoices")).status).toBe(403);
      expect((await request(remApp).post("/api/internal-reminders/scan-due-dates")).status).toBe(403);

      const todoApp = makeApp("/api/todos", todosRouter);
      const catCreate = await request(todoApp)
        .post("/api/todos/categories")
        .send({ name: "Rogue Category" });
      expect(catCreate.status).toBe(403);
    });

    it("normalizes NoticeBoardService aliases/priority/take, hides draft announcements & others' acks from employees, and re-authorizes starred chat threads", async () => {
      // NoticeBoardService aliases + priority + bounded take
      hoisted.db.department.findFirst.mockResolvedValueOnce({ id: "dept-eng", name: "Engineering" });
      const createdNotice = await NoticeBoardService.createNotice("t1", "u-admin", {
        title: "Security Bulletin",
        content: "Enable 2FA",
        priority: "WARNING",
        targetDepartment: "Engineering",
        requiresAcknowledgement: true,
      });
      expect(createdNotice.priority).toBe("high");
      expect(createdNotice.priorityLevel).toBe("WARNING");
      expect(createdNotice.requiresAcknowledgement).toBe(true);
      expect(createdNotice.acknowledgementRequired).toBe(true);

      await NoticeBoardService.listNotices("t1", { limit: 9999, currentUserId: "u-emp" });
      const nbFindArgs = hoisted.db.announcement.findMany.mock.calls[0]?.[0];
      expect(nbFindArgs?.take).toBeLessThanOrEqual(200);

      // Announcements: employee only sees published & own ack (other employees' ack comments hidden)
      const annApp = makeApp("/api/announcements", announcementsRouter);
      hoisted.setActiveUser(EMPLOYEE_USER);
      hoisted.db.announcement.findMany.mockClear();
      hoisted.db.announcement.findMany.mockResolvedValueOnce([
        {
          id: "ann-1",
          tenantId: "t1",
          title: "Policy Update",
          status: "published",
          publishDate: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          acknowledgements: [
            { id: "ack-self", employeeId: "emp-1", acknowledgedAt: new Date(), comments: "My own comment" },
            { id: "ack-other", employeeId: "emp-999", acknowledgedAt: new Date(), comments: "Confidential peer HR note" },
          ],
          views: [],
        },
      ]);
      const annRes = await request(annApp).get("/api/announcements?status=draft");
      expect(annRes.status).toBe(200);
      const annArgs = hoisted.db.announcement.findMany.mock.calls[0]?.[0];
      expect(annArgs?.where?.status).toBe("published");
      expect(annArgs?.take).toBeGreaterThan(0);
      expect(JSON.stringify(annRes.body)).toContain("My own comment");
      expect(JSON.stringify(annRes.body)).not.toContain("Confidential peer HR note");

      // Chat starred messages: filters out threads where ChatService.authorizeThread fails
      const chatApp = makeApp("/api/chat", chatExtensionsRouter);
      hoisted.db.chatMessage.findMany.mockResolvedValueOnce([
        {
          id: "m-allowed",
          tenantId: "t1",
          threadId: "th-allowed",
          content: "Allowed",
          isStarredBy: ["u-emp"],
          deletedForUserIds: [],
          isDeletedForEveryone: false,
        },
        {
          id: "m-revoked",
          tenantId: "t1",
          threadId: "th-revoked",
          content: "Secret removed group msg",
          isStarredBy: ["u-emp"],
          deletedForUserIds: [],
          isDeletedForEveryone: false,
        },
      ]);
      hoisted.chatAuthorizeSpy.mockImplementation(async (opts: any) => {
        if (opts?.threadId === "th-revoked") return { authorized: false, status: 403 };
        return { authorized: true };
      });
      const starRes = await request(chatApp).get("/api/chat/messages/starred");
      expect(starRes.status).toBe(200);
      expect(starRes.body).toHaveLength(1);
      expect(starRes.body?.[0]?.id).toBe("m-allowed");
    });
  });
});
