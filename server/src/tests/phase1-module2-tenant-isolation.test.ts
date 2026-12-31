import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import express from "express";
import request from "supertest";

// ─── Shared Controllable In-Memory State (Zero Live DB Access) ──────────────

const authState: {
  user: any;
} = {
  user: {
    userId: "user-a-1",
    id: "user-a-1",
    email: "emp-a@tenanta.test",
    tenantId: "tenant-a",
    roles: ["employee"],
    workspaceRole: "Employee",
    permissions: [],
    sessionId: "sess-a-active",
  },
};

const memMediaFiles = new Map<string, any>();
const memFileLinks = new Map<string, any>();
const memAnnotations = new Map<string, any>();
const memAnnotationReplies = new Map<string, any>();
const memEmployees = new Map<string, any>();
const memFieldTasks = new Map<string, any>();
const memJourneyPlans = new Map<string, any>();
const memCollections = new Map<string, any>();
const memSalesTargets = new Map<string, any>();
const memDeviceSessions = new Map<string, any>();
const memUsers = new Map<string, any>();
const memSubscriptions = new Map<string, any>();
const memAddons: any[] = [
  {
    id: "addon-1",
    slug: "field-ops",
    name: "Field Ops",
    category: "Operations",
    priceMonthly: 499,
    status: "active",
    featured: true,
    createdAt: new Date(),
  },
];

const capturedRawQueries: Array<{ sql: string; values: any[] }> = [];

function resetAllStores() {
  memMediaFiles.clear();
  memFileLinks.clear();
  memAnnotations.clear();
  memAnnotationReplies.clear();
  memEmployees.clear();
  memFieldTasks.clear();
  memJourneyPlans.clear();
  memCollections.clear();
  memSalesTargets.clear();
  memDeviceSessions.clear();
  memUsers.clear();
  memSubscriptions.clear();
  capturedRawQueries.length = 0;

  // Seed default employees
  memEmployees.set("emp-a1", {
    id: "emp-a1",
    tenantId: "tenant-a",
    userId: "user-a-1",
    email: "emp-a@tenanta.test",
    firstName: "Alice",
    lastName: "Alpha",
    status: "active",
    departmentId: "dept-a1",
  });
  memEmployees.set("emp-a2", {
    id: "emp-a2",
    tenantId: "tenant-a",
    userId: "user-a-2",
    email: "bob-a@tenanta.test",
    firstName: "Bob",
    lastName: "Alpha",
    status: "active",
    departmentId: "dept-a1",
  });
  memEmployees.set("emp-b1", {
    id: "emp-b1",
    tenantId: "tenant-b",
    userId: "user-b-1",
    email: "carol-b@tenantb.test",
    firstName: "Carol",
    lastName: "Beta",
    status: "active",
    departmentId: "dept-b1",
  });

  // Seed default media files
  memMediaFiles.set("file-platform-private", {
    id: "file-platform-private",
    tenantId: null,
    isPublic: false,
    fileName: "platform-secret.pdf",
    filePath: "private/platform-secret.pdf",
    folder: "private",
    ownerId: "super-1",
    uploadedBy: "super-1",
    acls: [],
    deletedAt: null,
    status: "ACTIVE",
  });
  memMediaFiles.set("file-platform-public", {
    id: "file-platform-public",
    tenantId: null,
    isPublic: true,
    fileName: "platform-brochure.pdf",
    filePath: "platform/branding/brochure.pdf",
    folder: "platform/branding",
    ownerId: "super-1",
    uploadedBy: "super-1",
    acls: [],
    deletedAt: null,
    status: "ACTIVE",
  });
  memMediaFiles.set("file-tenant-a", {
    id: "file-tenant-a",
    tenantId: "tenant-a",
    isPublic: false,
    fileName: "a-doc.pdf",
    filePath: "tenant-a/documents/a-doc.pdf",
    folder: "documents",
    ownerId: "user-a-1",
    uploadedBy: "user-a-1",
    acls: [],
    deletedAt: null,
    status: "ACTIVE",
  });
  memMediaFiles.set("file-tenant-a-viewer-only", {
    id: "file-tenant-a-viewer-only",
    tenantId: "tenant-a",
    isPublic: false,
    fileName: "a-readonly.pdf",
    filePath: "tenant-a/documents/a-readonly.pdf",
    folder: "documents",
    ownerId: "user-a-2",
    uploadedBy: "user-a-2",
    acls: [{ principalType: "USER", principalId: "user-a-1", permission: "VIEWER", inherit: false }],
    deletedAt: null,
    status: "ACTIVE",
  });
  memMediaFiles.set("file-tenant-b", {
    id: "file-tenant-b",
    tenantId: "tenant-b",
    isPublic: false,
    fileName: "b-secret.pdf",
    filePath: "tenant-b/documents/b-secret.pdf",
    folder: "documents",
    ownerId: "user-b-1",
    uploadedBy: "user-b-1",
    acls: [],
    deletedAt: null,
    status: "ACTIVE",
  });

  // Seed default links
  memFileLinks.set("link-a1", {
    id: "link-a1",
    fileId: "file-tenant-a",
    entityType: "expense_claim",
    entityId: "shared-entity-id",
    fieldKey: "receipt",
    linkedBy: "user-a-1",
    linkedAt: new Date(),
  });
  memFileLinks.set("link-b1", {
    id: "link-b1",
    fileId: "file-tenant-b",
    entityType: "expense_claim",
    entityId: "shared-entity-id",
    fieldKey: "receipt",
    linkedBy: "user-b-1",
    linkedAt: new Date(),
  });

  // Seed default annotations & replies
  memAnnotations.set("ann-a1", {
    id: "ann-a1",
    tenantId: "tenant-a",
    fileId: "file-tenant-a",
    fileVersion: 1,
    pageNumber: 1,
    content: "Tenant A note",
    status: "ACTIVE",
    createdBy: "user-a-1",
    createdAt: new Date(),
    replies: [],
  });
  memAnnotations.set("ann-b1", {
    id: "ann-b1",
    tenantId: "tenant-b",
    fileId: "file-tenant-b",
    fileVersion: 1,
    pageNumber: 1,
    content: "Tenant B secret note",
    status: "ACTIVE",
    createdBy: "user-b-1",
    createdAt: new Date(),
    replies: [],
  });
  memAnnotationReplies.set("reply-b1", {
    id: "reply-b1",
    tenantId: "tenant-b",
    annotationId: "ann-b1",
    userId: "user-b-1",
    content: "Tenant B reply",
    createdAt: new Date(),
  });

  // Seed field operations records
  memFieldTasks.set("task-a1", {
    id: "task-a1",
    tenantId: "tenant-a",
    title: "Visit Client Alpha",
    assignedEmployeeId: "emp-a1",
    status: "new",
    createdAt: new Date(),
  });
  memFieldTasks.set("task-a2", {
    id: "task-a2",
    tenantId: "tenant-a",
    title: "Visit Client Beta (Bob's Task)",
    assignedEmployeeId: "emp-a2",
    status: "new",
    createdAt: new Date(),
  });

  memJourneyPlans.set("jp-a1", {
    id: "jp-a1",
    tenantId: "tenant-a",
    title: "Alice Route",
    employeeId: "emp-a1",
    planDate: new Date(),
  });
  memJourneyPlans.set("jp-a2", {
    id: "jp-a2",
    tenantId: "tenant-a",
    title: "Bob Route",
    employeeId: "emp-a2",
    planDate: new Date(),
  });

  memCollections.set("col-a1", {
    id: "col-a1",
    tenantId: "tenant-a",
    employeeId: "emp-a1",
    clientName: "Alpha Corp",
    amount: 1000,
    collectedAt: new Date(),
  });
  memCollections.set("col-a2", {
    id: "col-a2",
    tenantId: "tenant-a",
    employeeId: "emp-a2",
    clientName: "Bob Client",
    amount: 2500,
    collectedAt: new Date(),
  });

  memSalesTargets.set("tgt-a1", {
    id: "tgt-a1",
    tenantId: "tenant-a",
    employeeId: "emp-a1",
    periodLabel: "2026-Q2",
    targetValue: 100000,
    achievedValue: 50000,
    createdAt: new Date(),
  });
  memSalesTargets.set("tgt-a2", {
    id: "tgt-a2",
    tenantId: "tenant-a",
    employeeId: "emp-a2",
    periodLabel: "2026-Q2",
    targetValue: 200000,
    achievedValue: 100000,
    createdAt: new Date(),
  });
  memSalesTargets.set("tgt-team", {
    id: "tgt-team",
    tenantId: "tenant-a",
    employeeId: null,
    periodLabel: "2026-Q2",
    targetValue: 500000,
    achievedValue: 250000,
    createdAt: new Date(),
  });

  // Seed users & device sessions
  memUsers.set("user-a-1", {
    id: "user-a-1",
    email: "emp-a@tenanta.test",
    profile: { tenantId: "tenant-a", fullName: "Alice Alpha" },
    roles: [{ role: "employee", tenantId: "tenant-a" }],
  });
  memUsers.set("user-super", {
    id: "user-super",
    email: "super@masterhrms.test",
    profile: { tenantId: null, fullName: "Platform Super Admin" },
    roles: [{ role: "super_admin", tenantId: null }],
  });

  memDeviceSessions.set("sess-a-active", {
    id: "sess-a-active",
    userId: "user-a-1",
    tenantId: "tenant-a",
    revoked: false,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 3600_000),
  });
  memDeviceSessions.set("sess-a-revoked", {
    id: "sess-a-revoked",
    userId: "user-a-1",
    tenantId: "tenant-a",
    revoked: true,
    revokedAt: new Date(),
    expiresAt: new Date(Date.now() + 3600_000),
  });

  // Seed suspended subscription for tenant-suspended
  memSubscriptions.set("tenant-suspended", {
    id: "sub-susp",
    tenantId: "tenant-suspended",
    status: "suspended",
    expiresAt: new Date(Date.now() + 86400_000),
    plan: { name: "Growth" },
  });

  authState.user = {
    userId: "user-a-1",
    id: "user-a-1",
    email: "emp-a@tenanta.test",
    tenantId: "tenant-a",
    roles: ["employee"],
    workspaceRole: "Employee",
    permissions: [],
    sessionId: "sess-a-active",
  };
}

// ─── Module Mocks ────────────────────────────────────────────────────────────

vi.mock("../prisma", () => {
  const prismaMock: any = {
    mediaFile: {
      findUnique: vi.fn(async ({ where }: any) => {
        const rec = memMediaFiles.get(where?.id);
        return rec ? { ...rec } : null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const f of memMediaFiles.values()) {
          if (where?.id && f.id !== where.id) continue;
          if (where?.tenantId !== undefined && f.tenantId !== where.tenantId) continue;
          if (where?.deletedAt === null && f.deletedAt !== null) continue;
          if (where?.OR) {
            const ok = where.OR.some((clause: any) => {
              if (clause.filePath && f.filePath === clause.filePath) return true;
              if (clause.url && `/uploads/${f.filePath}` === clause.url) return true;
              if (clause.storageKey && f.storageKey === clause.storageKey) return true;
              return false;
            });
            if (!ok) continue;
          }
          return { ...f };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memMediaFiles.values()).filter((f) => {
          if (where?.tenantId !== undefined && f.tenantId !== where.tenantId) return false;
          return true;
        });
      }),
    },
    fileTeamMember: {
      findMany: vi.fn(async () => []),
    },
    fileLink: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memFileLinks.values())
          .filter((l) => {
            if (where?.entityType && l.entityType !== where.entityType) return false;
            if (where?.entityId && l.entityId !== where.entityId) return false;
            if (where?.fileId && l.fileId !== where.fileId) return false;
            if (where?.file?.tenantId !== undefined) {
              const file = memMediaFiles.get(l.fileId);
              if (!file || file.tenantId !== where.file.tenantId) return false;
            }
            return true;
          })
          .map((l) => ({ ...l, file: memMediaFiles.get(l.fileId) || null }));
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const l = memFileLinks.get(where?.id);
        if (!l) return null;
        return { ...l, file: memMediaFiles.get(l.fileId) || null };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const l = memFileLinks.get(where?.id);
        memFileLinks.delete(where?.id);
        return l;
      }),
    },
    mediaUsage: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    documentAnnotation: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memAnnotations.values()).filter((a) => {
          if (where?.fileId && a.fileId !== where.fileId) return false;
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.status?.not && a.status === where.status.not) return false;
          return true;
        });
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const a of memAnnotations.values()) {
          if (where?.id && a.id !== where.id) continue;
          if (where?.tenantId && a.tenantId !== where.tenantId) continue;
          return { ...a };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `ann-${Date.now()}`, replies: [], ...data };
        memAnnotations.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = memAnnotations.get(where.id);
        if (!existing) return null;
        Object.assign(existing, data);
        return { ...existing };
      }),
    },
    documentAnnotationReply: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const r of memAnnotationReplies.values()) {
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          const parent = memAnnotations.get(r.annotationId);
          return {
            ...r,
            annotation: parent ? { fileId: parent.fileId, tenantId: parent.tenantId } : null,
          };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `reply-${Date.now()}`, ...data };
        memAnnotationReplies.set(rec.id, rec);
        return rec;
      }),
      delete: vi.fn(async ({ where }: any) => {
        memAnnotationReplies.delete(where.id);
        return { id: where.id };
      }),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const e of memEmployees.values()) {
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          if (where?.id && e.id !== where.id) continue;
          if (where?.userId && e.userId !== where.userId) continue;
          if (where?.OR) {
            const matched = where.OR.some((clause: any) => {
              if (clause.userId && e.userId === clause.userId) return true;
              if (clause.email && e.email?.toLowerCase() === clause.email.toLowerCase()) return true;
              return false;
            });
            if (!matched) continue;
          }
          return { ...e };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memEmployees.values()).filter((e) => {
          if (where?.tenantId && e.tenantId !== where.tenantId) return false;
          if (where?.id && e.id !== where.id) return false;
          if (where?.status && e.status !== where.status) return false;
          return true;
        });
      }),
    },
    fieldTask: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memFieldTasks.values()).filter((t) => {
          if (where?.tenantId && t.tenantId !== where.tenantId) return false;
          if (where?.assignedEmployeeId !== undefined && t.assignedEmployeeId !== where.assignedEmployeeId) return false;
          return true;
        });
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const t of memFieldTasks.values()) {
          if (where?.id && t.id !== where.id) continue;
          if (where?.tenantId && t.tenantId !== where.tenantId) continue;
          return { ...t };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `task-${Date.now()}`, ...data };
        memFieldTasks.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const rec = memFieldTasks.get(where.id);
        if (!rec) return null;
        Object.assign(rec, data);
        return { ...rec };
      }),
    },
    journeyPlan: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memJourneyPlans.values()).filter((p) => {
          if (where?.tenantId && p.tenantId !== where.tenantId) return false;
          if (where?.employeeId !== undefined && p.employeeId !== where.employeeId) return false;
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `jp-${Date.now()}`, ...data };
        memJourneyPlans.set(rec.id, rec);
        return rec;
      }),
    },
    fieldPaymentCollection: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memCollections.values()).filter((c) => {
          if (where?.tenantId && c.tenantId !== where.tenantId) return false;
          if (where?.employeeId !== undefined && c.employeeId !== where.employeeId) return false;
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `col-${Date.now()}`, ...data };
        memCollections.set(rec.id, rec);
        return rec;
      }),
    },
    salesTarget: {
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(memSalesTargets.values()).filter((t) => {
          if (where?.tenantId && t.tenantId !== where.tenantId) return false;
          if (where?.OR) {
            const ok = where.OR.some((clause: any) => t.employeeId === clause.employeeId);
            if (!ok) return false;
          }
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `tgt-${Date.now()}`, ...data };
        memSalesTargets.set(rec.id, rec);
        return rec;
      }),
    },
    fieldTelemetryLog: {
      create: vi.fn(async ({ data }: any) => ({ id: `tel-${Date.now()}`, ...data })),
    },
    employeeDeviceBinding: {
      upsert: vi.fn(async ({ create }: any) => ({ id: `dev-${Date.now()}`, ...create })),
    },
    sosAlert: {
      create: vi.fn(async ({ data }: any) => ({ id: `sos-${Date.now()}`, ...data })),
    },
    deviceSession: {
      findUnique: vi.fn(async ({ where }: any) => {
        const s = memDeviceSessions.get(where?.id);
        return s ? { ...s } : null;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        const u = memUsers.get(where?.id);
        return u ? { ...u } : null;
      }),
    },
    userRoleAssignment: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
    },
    leaveRequest: {
      findFirst: vi.fn(async () => null),
    },
    leaveEncashmentRequest: {
      findFirst: vi.fn(async () => null),
    },
    tenantSubscription: {
      findFirst: vi.fn(async ({ where }: any) => {
        return memSubscriptions.get(where?.tenantId) || null;
      }),
    },
    addon: {
      findMany: vi.fn(async () => memAddons),
      groupBy: vi.fn(async () => [{ category: "Operations", _count: { id: 1 } }]),
    },
    setting: {
      findFirst: vi.fn(async () => null),
    },
    $executeRawUnsafe: vi.fn(async () => 0),
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = Array.isArray(strings) ? strings.join("?") : String(strings);
      capturedRawQueries.push({ sql, values });
      return [{ content: Buffer.from("blob-bytes"), mime_type: "application/pdf" }];
    }),
  };

  return {
    prisma: prismaMock,
    rawPrisma: prismaMock,
    default: prismaMock,
  };
});

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      if (!authState.user) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      req.user = { ...authState.user };
      req.tenantId = authState.user.tenantId || undefined;
      return next();
    },
  };
});

vi.mock("../services/unified-catalog.service", () => ({
  UnifiedCatalogService: {
    getCatalog: vi.fn(async (opts: any) => ({
      requestedTenantIdSeen: opts.tenantId ?? null,
      plans: [],
      addons: [],
      products: [],
    })),
  },
}));

vi.mock("../services/cart-calculator.service", () => ({
  CartCalculatorService: {
    calculate: vi.fn(async (opts: any) => ({
      success: true,
      effectiveTenantId: opts.tenantId ?? null,
      subtotal: 1000,
      total: 1180,
    })),
  },
}));

vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
  broadcastToUser: vi.fn(),
  broadcastToAll: vi.fn(),
  broadcastToPlatform: vi.fn(),
}));

// ─── Subject Imports ─────────────────────────────────────────────────────────

import {
  getModelClassification,
  validateTenantModelClassifications,
} from "../config/tenant-models.config";
import { FileAclService } from "../services/files/file-acl.service";
import { createTenantIsolationExtension, TenantIsolationError } from "../extensions/tenant-isolation.extension";
import { runWithTenantContext, getTenantContext } from "../context/tenant-context";
import { resolveTenantContextOrPlatformSuper } from "../middleware/tenant-context.middleware";
import { filesRouter } from "../routes/files.routes";
import { fieldOperationsRouter } from "../routes/field-operations.routes";
import { commerceRouter } from "../routes/commerce.routes";
import { superRouter } from "../routes/super.routes";
import { MediaService } from "../services/media/media.service";
import { uploadsSecurityMiddleware } from "../middleware/uploads-security.middleware";
import { requireActiveSubscription, invalidateSubscriptionCache } from "../middleware/subscription";
import { generateToken } from "../lib/jwt";
import { revokeTokenInSecurityCache, clearRevokedTokensForTest } from "../lib/security-cache";
import { runDocumentExpiryCron } from "../cron/document-expiry.cron";
import { runHelpdeskSlaEscalationCron } from "../cron/wave2-core-automations.cron";
import { prisma } from "../prisma";
import { UnifiedCatalogService } from "../services/unified-catalog.service";
import { CartCalculatorService } from "../services/cart-calculator.service";

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe("MasterHRMS Phase 1 — Module 2: Multi-Tenant Isolation Security Suite", () => {
  beforeEach(() => {
    resetAllStores();
    clearRevokedTokensForTest();
    invalidateSubscriptionCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearRevokedTokensForTest();
  });

  // =========================================================================
  // 1. P1-TENANT-002: Zero Unclassified Prisma Models + resolveTenantContext
  // =========================================================================
  describe("P1-TENANT-002: 100% Prisma Schema Model Classification & resolveTenantContext", () => {
    it("classifies EVERY single model in server/prisma/schema.prisma with ZERO unclassified models and zero conflicts", () => {
      const schemaPath = path.resolve(__dirname, "../../prisma/schema.prisma");
      const schemaText = fs.readFileSync(schemaPath, "utf8");
      const modelNames = Array.from(schemaText.matchAll(/^model\s+(\w+)\s+\{/gm)).map((m) => m[1]);

      expect(modelNames.length).toBeGreaterThan(400);

      const unclassified = modelNames.filter((name) => getModelClassification(name) === "UNKNOWN");
      expect(unclassified).toEqual([]);

      const validation = validateTenantModelClassifications();
      expect(validation.valid).toBe(true);
      expect(validation.conflicts).toEqual([]);

      // Verify all 16 previously unclassified models are accurately bucketed
      const expectedDirectTenant = [
        "JobGrade",
        "HelpdeskEscalationRule",
        "ReportDefinition",
        "StatutoryBonusPolicy",
        "StatutoryBonusRun",
        "StatutoryBonusEntry",
        "CronExecutionLock",
        "ScheduledReport",
        "ScheduledReportRun",
        "EmployeeEducation",
        "EmployeeExperience",
        "ShiftRotationPattern",
        "ShiftRotationAssignment",
        "KraDefinition",
        "EmployeeKraAssignment",
      ];
      for (const model of expectedDirectTenant) {
        expect(getModelClassification(model)).toBe("DIRECT_TENANT");
      }
      expect(getModelClassification("RoleTemplate")).toBe("GLOBAL");
    });

    it("mounts resolveTenantContext on all 7 previously unmounted route modules", () => {
      const routeFiles = [
        "../routes/files.routes.ts",
        "../routes/settings.routes.ts",
        "../routes/tenant-storage.routes.ts",
        "../routes/alerts.routes.ts",
        "../routes/company-profile.routes.ts",
        "../routes/media.routes.ts",
        "../routes/figma-suite.routes.ts",
      ];
      for (const rel of routeFiles) {
        const src = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
        expect(src).toMatch(/resolveTenantContext/);
      }
      const alertsSrc = fs.readFileSync(path.resolve(__dirname, "../routes/alerts.routes.ts"), "utf8");
      expect(alertsSrc).toMatch(/alertsRouter\.post\(\s*["']\/sms\/send["']\s*,\s*requireAuth\s*,\s*resolveTenantContext/);
    });

    it("resolveTenantContextOrPlatformSuper enforces tenant isolation for tenant users while preserving Super Admin platform mode", async () => {
      const app = express();
      app.use((req: any, _res, next) => {
        req.user = authState.user;
        if (req.headers["x-test-host-tenant"]) {
          req.hostContext = { type: "tenant" };
          req.resolvedTenant = { id: String(req.headers["x-test-host-tenant"]) };
        }
        next();
      });
      app.use(resolveTenantContextOrPlatformSuper as any);
      app.get("/probe", (_req, res) => {
        res.json({ ctxTenantId: getTenantContext()?.tenantId ?? null });
      });

      // Tenant user without tenantId -> 403
      authState.user = { userId: "u-no-t", tenantId: null, roles: ["employee"] };
      const noTenant = await request(app).get("/probe");
      expect(noTenant.status).toBe(403);

      // Tenant A user hitting Tenant B host -> 403 HOST_TENANT_MISMATCH
      authState.user = { userId: "user-a-1", tenantId: "tenant-a", roles: ["employee"] };
      const mismatch = await request(app).get("/probe").set("x-test-host-tenant", "tenant-b");
      expect(mismatch.status).toBe(403);
      expect(mismatch.body.code).toBe("HOST_TENANT_MISMATCH");

      // Tenant A user hitting Tenant A host -> binds ALS TenantContext
      const okTenant = await request(app).get("/probe").set("x-test-host-tenant", "tenant-a");
      expect(okTenant.status).toBe(200);
      expect(okTenant.body.ctxTenantId).toBe("tenant-a");

      // Platform Super Admin without tenantId -> allowed in platform mode
      authState.user = { userId: "user-super", tenantId: null, roles: ["super_admin"], isImpersonating: false };
      const superPlatform = await request(app).get("/probe");
      expect(superPlatform.status).toBe(200);
      expect(superPlatform.body.ctxTenantId).toBeNull();
    });
  });

  // =========================================================================
  // 2. P1-TENANT-001: Platform Media OWNER Escalation Blocked
  // =========================================================================
  describe("P1-TENANT-001: FileAclService Platform Media Isolation", () => {
    it("rejects Tenant A regular user and Tenant Admin with 404 on private platform MediaFile (tenantId: null, isPublic: false)", async () => {
      await expect(
        FileAclService.resolvePermission({
          fileId: "file-platform-private",
          tenantId: "tenant-a",
          userId: "user-a-1",
          isSuper: false,
          userRoles: ["employee"],
        })
      ).rejects.toMatchObject({ status: 404, message: "Item not found." });

      await expect(
        FileAclService.resolvePermission({
          fileId: "file-platform-private",
          tenantId: "tenant-a",
          userId: "admin-a",
          isSuper: false,
          userRoles: ["tenant_admin", "admin"],
          userPermissions: ["files.admin.view_all"],
        })
      ).rejects.toMatchObject({ status: 404, message: "Item not found." });
    });

    it("grants ONLY VIEWER (never OWNER) to Tenant A users on public platform MediaFile (isPublic: true) and blocks mutations with 403", async () => {
      const empRes = await FileAclService.resolvePermission({
        fileId: "file-platform-public",
        tenantId: "tenant-a",
        userId: "user-a-1",
        isSuper: false,
        userRoles: ["employee"],
      });
      expect(empRes.permission).toBe("VIEWER");

      const adminRes = await FileAclService.resolvePermission({
        fileId: "file-platform-public",
        tenantId: "tenant-a",
        userId: "admin-a",
        isSuper: false,
        userRoles: ["tenant_admin"],
      });
      expect(adminRes.permission).toBe("VIEWER");

      await expect(
        FileAclService.verifyPermission({
          fileId: "file-platform-public",
          tenantId: "tenant-a",
          userId: "admin-a",
          action: "delete",
          isSuper: false,
          userRoles: ["tenant_admin"],
        })
      ).rejects.toMatchObject({ status: 403 });

      // Super Admin still retains full OWNER access on platform media
      const superRes = await FileAclService.resolvePermission({
        fileId: "file-platform-private",
        tenantId: null,
        userId: "user-super",
        isSuper: true,
        userRoles: ["super_admin"],
      });
      expect(superRes.permission).toBe("OWNER");
    });

    it("rejects Tenant A user accessing Tenant B MediaFile with 404", async () => {
      await expect(
        FileAclService.resolvePermission({
          fileId: "file-tenant-b",
          tenantId: "tenant-a",
          userId: "user-a-1",
          isSuper: false,
          userRoles: ["tenant_admin"],
        })
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  // =========================================================================
  // 3. P1-TENANT-004: files.routes.ts /links, /purge, /annotations Isolation
  // =========================================================================
  describe("P1-TENANT-004: /files/links, /files/purge, and /files/annotations Cross-Tenant Isolation", () => {
    function buildFilesApp() {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/files", filesRouter);
      return app;
    }

    it("scopes GET /links and DELETE /links/:id strictly to caller tenant and blocks Tenant B link access", async () => {
      const app = buildFilesApp();

      // GET /links for shared entityId returns ONLY Tenant A's link, never Tenant B's
      const listRes = await request(app)
        .get("/api/v1/files/links")
        .query({ entityType: "expense_claim", entityId: "shared-entity-id" });
      expect(listRes.status).toBe(200);
      expect(listRes.body.links).toHaveLength(1);
      expect(listRes.body.links[0].id).toBe("link-a1");

      // DELETE Tenant B's link -> 404
      const delRes = await request(app).delete("/api/v1/files/links/link-b1");
      expect(delRes.status).toBe(404);
      expect(memFileLinks.has("link-b1")).toBe(true);
    });

    it("blocks cross-tenant req.body.tenantId and foreign file IDs on POST /files/purge", async () => {
      const app = buildFilesApp();

      // Tenant A attempts to spoof req.body.tenantId = tenant-b
      const spoofRes = await request(app)
        .post("/api/v1/files/purge")
        .send({ tenantId: "tenant-b", emptyTrash: true });
      expect(spoofRes.status).toBe(403);
      expect(spoofRes.body.code).toBe("CROSS_TENANT_PURGE_FORBIDDEN");

      // Tenant A attempts to purge Tenant B's file ID
      const foreignPurge = await request(app)
        .post("/api/v1/files/purge")
        .send({ ids: ["file-tenant-b"] });
      expect(foreignPurge.status).toBe(404);
      expect(memMediaFiles.has("file-tenant-b")).toBe(true);
    });

    it("enforces FileAclService permissions on all 6 annotation & reply endpoints", async () => {
      const app = buildFilesApp();

      // Tenant A accessing Tenant B file annotations / replies -> 404 on all 6 endpoints
      expect((await request(app).get("/api/v1/files/nodes/file-tenant-b/annotations")).status).toBe(404);
      expect(
        (
          await request(app)
            .post("/api/v1/files/nodes/file-tenant-b/annotations")
            .send({ content: "Injected", coordinates: { x: 1, y: 1 } })
        ).status
      ).toBe(404);
      expect(
        (await request(app).patch("/api/v1/files/annotations/ann-b1").send({ content: "Tampered" })).status
      ).toBe(404);
      expect((await request(app).delete("/api/v1/files/annotations/ann-b1")).status).toBe(404);
      expect(
        (await request(app).post("/api/v1/files/annotations/ann-b1/replies").send({ content: "Spy reply" })).status
      ).toBe(404);
      expect((await request(app).delete("/api/v1/files/annotations/replies/reply-b1")).status).toBe(404);

      // Intra-tenant VIEWER can GET annotations on shared file, but CANNOT POST new annotation (403)
      const viewerGet = await request(app).get("/api/v1/files/nodes/file-tenant-a-viewer-only/annotations");
      expect(viewerGet.status).toBe(200);
      const viewerPost = await request(app)
        .post("/api/v1/files/nodes/file-tenant-a-viewer-only/annotations")
        .send({ content: "Unauthorized comment", coordinates: { x: 1, y: 1 } });
      expect(viewerPost.status).toBe(403);
    });
  });

  // =========================================================================
  // 4. P1-TENANT-003: Prisma Tenant Isolation Extension Interception Gaps
  // =========================================================================
  describe("P1-TENANT-003: tenant-isolation.extension.ts covers findUniqueOrThrow, findFirstOrThrow, createManyAndReturn, updateManyAndReturn", () => {
    function captureExtensionHandlers() {
      let handlers: Record<string, any> = {};
      const fakeBaseClient: any = {
        $extends: (ext: any) => {
          handlers = ext.query.$allModels;
          return ext;
        },
      };
      createTenantIsolationExtension(fakeBaseClient);
      return handlers;
    }

    it("enforces tenantId filtering and payload sanitization on all 4 newly added Prisma methods", async () => {
      const handlers = captureExtensionHandlers();
      expect(typeof handlers.findUniqueOrThrow).toBe("function");
      expect(typeof handlers.findFirstOrThrow).toBe("function");
      expect(typeof handlers.createManyAndReturn).toBe("function");
      expect(typeof handlers.updateManyAndReturn).toBe("function");

      const ctx: any = {
        tenantId: "tenant-a",
        userId: "user-a-1",
        roles: ["tenant_admin"],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db: prisma,
      };

      await runWithTenantContext(ctx, async () => {
        // 1. findUniqueOrThrow overwrites foreign tenantId in where
        const uniqRes = await handlers.findUniqueOrThrow({
          model: "Purchase",
          args: { where: { id: "po-1", tenantId: "tenant-b" } },
          query: async (a: any) => a,
        });
        expect(uniqRes.where.tenantId).toBe("tenant-a");

        // 2. findFirstOrThrow injects tenantId
        const firstRes = await handlers.findFirstOrThrow({
          model: "StockAdjustment",
          args: { where: { id: "adj-1" } },
          query: async (a: any) => a,
        });
        expect(firstRes.where.tenantId).toBe("tenant-a");

        // 3. createManyAndReturn strips/overwrites spoofed tenantId in every array item
        const createManyRes = await handlers.createManyAndReturn({
          model: "JobGrade",
          args: {
            data: [
              { code: "L1", name: "Junior", tenantId: "tenant-b" },
              { code: "L2", name: "Senior" },
            ],
          },
          query: async (a: any) => a,
        });
        expect(createManyRes.data[0].tenantId).toBe("tenant-a");
        expect(createManyRes.data[1].tenantId).toBe("tenant-a");

        // 4. updateManyAndReturn scopes where AND prevents tenantId hijacking in data
        const updateManyRes = await handlers.updateManyAndReturn({
          model: "ReportDefinition",
          args: {
            where: { id: "rep-1", tenantId: "tenant-b" },
            data: { name: "Renamed", tenantId: "tenant-b" },
          },
          query: async (a: any) => a,
        });
        expect(updateManyRes.where.tenantId).toBe("tenant-a");
        expect(updateManyRes.data.tenantId).toBe("tenant-a");
      });

      // Fail-closed outside active TenantContext
      for (const op of ["findUniqueOrThrow", "findFirstOrThrow", "createManyAndReturn", "updateManyAndReturn"]) {
        await expect(
          handlers[op]({
            model: "Purchase",
            args: { where: { id: "po-1" }, data: {} },
            query: async (a: any) => a,
          })
        ).rejects.toBeInstanceOf(TenantIsolationError);
      }
    });
  });

  // =========================================================================
  // 5. GAP-M006: Field Operations Horizontal IDOR & Cross-Tenant Injection
  // =========================================================================
  describe("GAP-M006: Field Operations Horizontal IDOR & Cross-Tenant employeeId Injection", () => {
    function buildFieldOpsApp() {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/field-ops", fieldOperationsRouter);
      return app;
    }

    it("scopes GET /tasks, /journey-plans, /collections, /sales-targets strictly to caller for non-managers and blocks PATCH /tasks/:id/status IDOR", async () => {
      const app = buildFieldOpsApp();

      // Employee A (non-manager)
      authState.user = {
        userId: "user-a-1",
        id: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        permissions: [],
      };

      // GET /tasks -> only emp-a1's tasks, NO employees directory leaked
      const tasksRes = await request(app).get("/api/v1/field-ops/tasks");
      expect(tasksRes.status).toBe(200);
      expect(tasksRes.body.tasks.map((t: any) => t.id)).toEqual(["task-a1"]);
      expect(tasksRes.body.employees).toBeUndefined();

      // PATCH Employee B's task -> 403
      const patchOther = await request(app)
        .patch("/api/v1/field-ops/tasks/task-a2/status")
        .send({ status: "completed" });
      expect(patchOther.status).toBe(403);
      expect(patchOther.body.code).toBe("FIELD_TASK_FORBIDDEN");
      expect(memFieldTasks.get("task-a2").status).toBe("new");

      // PATCH Employee A's own task -> 200
      const patchOwn = await request(app)
        .patch("/api/v1/field-ops/tasks/task-a1/status")
        .send({ status: "in_progress" });
      expect(patchOwn.status).toBe(200);
      expect(memFieldTasks.get("task-a1").status).toBe("in_progress");

      // GET /journey-plans -> only emp-a1
      const jpRes = await request(app).get("/api/v1/field-ops/journey-plans");
      expect(jpRes.status).toBe(200);
      expect(jpRes.body.journeyPlans.map((p: any) => p.id)).toEqual(["jp-a1"]);

      // GET /collections -> only emp-a1
      const colRes = await request(app).get("/api/v1/field-ops/collections");
      expect(colRes.status).toBe(200);
      expect(colRes.body.collections.map((c: any) => c.id)).toEqual(["col-a1"]);

      // GET /sales-targets -> emp-a1 + team (employeeId: null), NEVER emp-a2
      const tgtRes = await request(app).get("/api/v1/field-ops/sales-targets");
      expect(tgtRes.status).toBe(200);
      const tgtIds = tgtRes.body.salesTargets.map((t: any) => t.id).sort();
      expect(tgtIds).toEqual(["tgt-a1", "tgt-team"]);
    });

    it("rejects cross-tenant employeeId injection with 404 across all 7 write endpoints", async () => {
      const app = buildFieldOpsApp();

      // Manager in Tenant A attempting to assign/log against Tenant B employee `emp-b1`
      authState.user = {
        userId: "mgr-a",
        id: "mgr-a",
        email: "mgr@tenanta.test",
        tenantId: "tenant-a",
        roles: ["manager", "tenant_admin"],
        permissions: ["operations.manage"],
      };

      const taskRes = await request(app)
        .post("/api/v1/field-ops/tasks")
        .send({ title: "Cross-tenant task", assignedEmployeeId: "emp-b1" });
      expect(taskRes.status).toBe(404);
      expect(taskRes.body.code).toBe("TENANT_EMPLOYEE_NOT_FOUND");

      const jpRes = await request(app)
        .post("/api/v1/field-ops/journey-plans")
        .send({ title: "Cross-tenant route", employeeId: "emp-b1", planDate: "2026-06-01" });
      expect(jpRes.status).toBe(404);

      const tgtRes = await request(app)
        .post("/api/v1/field-ops/sales-targets")
        .send({ employeeId: "emp-b1", periodLabel: "2026-Q3", targetValue: 50000 });
      expect(tgtRes.status).toBe(404);

      const telRes = await request(app)
        .post("/api/v1/field-ops/telemetry")
        .send({ employeeId: "emp-b1", latitude: 19.07, longitude: 72.87 });
      expect(telRes.status).toBe(404);

      const devRes = await request(app)
        .post("/api/v1/field-ops/devices/register")
        .send({ employeeId: "emp-b1", deviceUid: "device-xyz-123" });
      expect(devRes.status).toBe(404);

      const sosRes = await request(app)
        .post("/api/v1/field-ops/sos")
        .send({ employeeId: "emp-b1", message: "Spoofed SOS" });
      expect(sosRes.status).toBe(404);

      const colRes = await request(app)
        .post("/api/v1/field-ops/collections")
        .send({ employeeId: "emp-b1", clientName: "Victim Co", amount: 5000 });
      expect(colRes.status).toBe(404);
    });
  });

  // =========================================================================
  // 6. P1-TENANT-005: Commerce Unauthenticated Cross-Tenant Enumeration Blocked
  // =========================================================================
  describe("P1-TENANT-005: commerce.routes.ts Ignores Foreign tenantId for Unauthenticated & Non-Super Callers", () => {
    function buildCommerceApp() {
      const app = express();
      app.use(express.json());
      app.use("/api/commerce", commerceRouter);
      return app;
    }

    it("ignores query tenantId on unauthenticated GET /api/commerce/catalog and body tenantId on POST /cart/calculate", async () => {
      const app = buildCommerceApp();

      const catRes = await request(app).get("/api/commerce/catalog").query({ tenantId: "tenant-b" });
      expect(catRes.status).toBe(200);
      expect(UnifiedCatalogService.getCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: undefined, isPublicOnly: true })
      );

      const cartRes = await request(app)
        .post("/api/commerce/cart/calculate")
        .send({ tenantId: "tenant-b", items: [{ productType: "plan", id: "p1", quantity: 1 }] });
      expect(cartRes.status).toBe(200);
      expect(CartCalculatorService.calculate).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: undefined })
      );
    });

    it("forces authenticated tenant users to their own tenantId on POST /cart/calculate while allowing Super Admin target inspection", async () => {
      const app = buildCommerceApp();

      const tenantAToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        sessionId: "sess-a-active",
      });

      const tenantCartRes = await request(app)
        .post("/api/commerce/cart/calculate")
        .set("Authorization", `Bearer ${tenantAToken}`)
        .send({ tenantId: "tenant-b", items: [{ productType: "plan", id: "p1", quantity: 1 }] });
      expect(tenantCartRes.status).toBe(200);
      expect(CartCalculatorService.calculate).toHaveBeenLastCalledWith(
        expect.objectContaining({ tenantId: "tenant-a" })
      );

      const superToken = generateToken({
        userId: "user-super",
        email: "super@masterhrms.test",
        tenantId: null,
        roles: ["super_admin"],
        sessionId: "sess-super",
      });

      const superCartRes = await request(app)
        .post("/api/commerce/cart/calculate")
        .set("Authorization", `Bearer ${superToken}`)
        .send({ tenantId: "tenant-b", items: [{ productType: "plan", id: "p1", quantity: 1 }] });
      expect(superCartRes.status).toBe(200);
      expect(CartCalculatorService.calculate).toHaveBeenLastCalledWith(
        expect.objectContaining({ tenantId: "tenant-b" })
      );
    });
  });

  // =========================================================================
  // 7. P1-TENANT-006: chat_media_blobs Queries Filter by tenant_id
  // =========================================================================
  describe("P1-TENANT-006: MediaService chat_media_blobs Queries Filter by tenant_id", () => {
    it("filters fetchCloudMediaBuffer and fetchMediaBlobByRelativePath strictly by tenant_id (and IS NULL for platform blobs)", async () => {
      await MediaService.fetchCloudMediaBuffer("tenant-a", "chat/file1.pdf", "media-1");
      expect(capturedRawQueries.at(-1)?.sql).toContain('"tenant_id" =');
      expect(capturedRawQueries.at(-1)?.values).toContain("tenant-a");

      await MediaService.fetchCloudMediaBuffer(null, "platform/logo.png", "media-2");
      expect(capturedRawQueries.at(-1)?.sql).toContain('"tenant_id" IS NULL');

      await MediaService.fetchMediaBlobByRelativePath("tenant-a/documents/a.pdf", "tenant-a");
      expect(capturedRawQueries.at(-1)?.sql).toContain('"tenant_id" =');
      expect(capturedRawQueries.at(-1)?.values).toContain("tenant-a");

      await MediaService.fetchMediaBlobByRelativePath("platform/file.pdf", null);
      expect(capturedRawQueries.at(-1)?.sql).toContain('"tenant_id" IS NULL');
    });
  });

  // =========================================================================
  // 8. P1-TENANT-007: uploadsSecurityMiddleware Session Revocation & Scope
  // =========================================================================
  describe("P1-TENANT-007: uploadsSecurityMiddleware Session, Tenant Scope & DB Permission Enforcement", () => {
    function buildUploadsApp() {
      const app = express();
      app.use("/uploads", uploadsSecurityMiddleware, (req: any, res) => {
        res.status(200).json({ ok: true, verifiedUploadTenantId: req.verifiedUploadTenantId });
      });
      return app;
    }

    it("rejects revoked DeviceSession (revoked: true), deleted DeviceSession, cache-revoked session, and missing sessionId with 401", async () => {
      const app = buildUploadsApp();

      // 1. revoked: true in DB
      const revokedToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        sessionId: "sess-a-revoked",
      });
      const resRevoked = await request(app)
        .get("/uploads/tenant-a/documents/a-doc.pdf")
        .set("Authorization", `Bearer ${revokedToken}`);
      expect(resRevoked.status).toBe(401);
      expect(resRevoked.body.code).toBe("SESSION_REVOKED");

      // 2. Deleted DeviceSession (not found in DB)
      const deletedToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        sessionId: "sess-does-not-exist",
      });
      const resDeleted = await request(app)
        .get("/uploads/tenant-a/documents/a-doc.pdf")
        .set("Authorization", `Bearer ${deletedToken}`);
      expect(resDeleted.status).toBe(401);

      // 3. Revoked in centralized security cache
      await revokeTokenInSecurityCache("sess-a-active", 3600, "tenant-a");
      const cachedRevokedToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        sessionId: "sess-a-active",
      });
      const resCacheRevoked = await request(app)
        .get("/uploads/tenant-a/documents/a-doc.pdf")
        .set("Authorization", `Bearer ${cachedRevokedToken}`);
      expect(resCacheRevoked.status).toBe(401);
      expect(resCacheRevoked.body.code).toBe("SESSION_REVOKED");

      // 4. Missing sessionId
      const noSessToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
      });
      const resNoSess = await request(app)
        .get("/uploads/tenant-a/documents/a-doc.pdf")
        .set("Authorization", `Bearer ${noSessToken}`);
      expect(resNoSess.status).toBe(401);
      expect(resNoSess.body.code).toBe("SESSION_REQUIRED");
    });

    it("rejects forged JWT decoded.permissions, scopes employee lookup by tenantId, and blocks cross-tenant/platform private uploads", async () => {
      const app = buildUploadsApp();

      // Token claims raw hrm.documents.view_all in JWT, but DB grants NO such permission
      const forgedPermToken = generateToken({
        userId: "user-a-1",
        email: "emp-a@tenanta.test",
        tenantId: "tenant-a",
        roles: ["employee"],
        permissions: ["hrm.documents.view_all", "hrm.employees.view"],
        sessionId: "sess-a-active",
      });

      // Another employee's confidential document in Tenant A -> MUST be 403 (raw JWT permissions ignored)
      const resOtherDoc = await request(app)
        .get("/uploads/tenant-a/documents/a-readonly.pdf")
        .set("Authorization", `Bearer ${forgedPermToken}`);
      expect(resOtherDoc.status).toBe(403);
      expect(resOtherDoc.body.code).toBe("UNAUTHORIZED_DOCUMENT_ACCESS");
      expect(prisma.employee.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-a-1", tenantId: "tenant-a" },
        })
      );

      // Cross-tenant upload (Tenant B) -> 403
      const resTenantB = await request(app)
        .get("/uploads/tenant-b/documents/b-secret.pdf")
        .set("Authorization", `Bearer ${forgedPermToken}`);
      expect(resTenantB.status).toBe(403);
      expect(resTenantB.body.code).toBe("FORBIDDEN_WORKSPACE_ASSET");

      // Private platform upload (tenantId: null, isPublic: false) -> 403
      const resPlatformPrivate = await request(app)
        .get("/uploads/private/platform-secret.pdf")
        .set("Authorization", `Bearer ${forgedPermToken}`);
      expect(resPlatformPrivate.status).toBe(403);
      expect(resPlatformPrivate.body.code).toBe("FORBIDDEN_PLATFORM_ASSET");

      // Owner's own document -> 200 and attaches verifiedUploadTenantId
      const resOwnDoc = await request(app)
        .get("/uploads/tenant-a/documents/a-doc.pdf")
        .set("Authorization", `Bearer ${forgedPermToken}`);
      expect(resOwnDoc.status).toBe(200);
      expect(resOwnDoc.body.verifiedUploadTenantId).toBe("tenant-a");
    });
  });

  // =========================================================================
  // 9. P1-TENANT-008: Dashboard x-tenant-id Removed & Impersonation Bypass Fixed
  // =========================================================================
  describe("P1-TENANT-008: dashboard.routes.ts & subscription.ts Impersonation Guard", () => {
    it("removes x-tenant-id header fallback from dashboard.routes.ts", () => {
      const dashSrc = fs.readFileSync(path.resolve(__dirname, "../routes/dashboard.routes.ts"), "utf8");
      expect(dashSrc).not.toContain('req.headers["x-tenant-id"]');
      expect(dashSrc).toContain("resolveTenantId(req, res)");
    });

    it("blocks non-Super-Admin isImpersonating bypass on suspended tenant while allowing verified Super Admin impersonation", async () => {
      const app = express();
      app.use((req: any, _res, next) => {
        if (req.headers["x-inject-user"]) {
          req.user = JSON.parse(String(req.headers["x-inject-user"]));
        }
        next();
      });
      app.use(requireActiveSubscription as any);
      app.get("/api/employees", (_req, res) => res.json({ ok: true }));

      // 1. Unverified / non-super impersonation flag on req.user -> MUST be blocked with 402
      const fakeImpRes = await request(app)
        .get("/api/employees")
        .set(
          "x-inject-user",
          JSON.stringify({
            userId: "u-fake",
            tenantId: "tenant-suspended",
            roles: ["tenant_admin"],
            isImpersonating: true,
          })
        );
      expect(fakeImpRes.status).toBe(402);
      expect(fakeImpRes.body.code).toBe("SUBSCRIPTION_SUSPENDED");

      // 2. Unverified impersonation JWT (missing impersonatorRole: "super_admin") -> MUST be 402
      const fakeImpJwt = generateToken({
        userId: "u-fake",
        email: "fake@test.com",
        tenantId: "tenant-suspended",
        roles: ["tenant_admin"],
        isImpersonating: true,
        impersonatorRole: "manager",
      });
      const fakeJwtRes = await request(app)
        .get("/api/employees")
        .set("Authorization", `Bearer ${fakeImpJwt}`);
      expect(fakeJwtRes.status).toBe(402);

      // 3. Verified Super Admin impersonation JWT (impersonatorRole: "super_admin") -> ALLOWED (200)
      const validSuperImpJwt = generateToken({
        userId: "user-super",
        email: "super@masterhrms.test",
        tenantId: "tenant-suspended",
        roles: ["tenant_admin", "admin"],
        isImpersonating: true,
        impersonatorRole: "super_admin",
      });
      const validRes = await request(app)
        .get("/api/employees")
        .set("Authorization", `Bearer ${validSuperImpJwt}`);
      expect(validRes.status).toBe(200);
      expect(validRes.body.ok).toBe(true);
    });
  });

  // =========================================================================
  // 10. P1-TENANT-009: Cron Workers Wrap Per-Tenant Work in runWithTenantContext
  // =========================================================================
  describe("P1-TENANT-009: Cron Workers Execute Per-Tenant Work Inside runWithTenantContext", () => {
    it("all cron workers under server/src/cron/ bind TenantContext via runWithTenantContext", () => {
      const cronDir = path.resolve(__dirname, "../cron");
      const files = fs.readdirSync(cronDir).filter((f) => f.endsWith(".ts"));
      expect(files.length).toBeGreaterThanOrEqual(10);
      for (const file of files) {
        const src = fs.readFileSync(path.join(cronDir, file), "utf8");
        expect(src, `Expected ${file} to call runWithTenantContext`).toContain("runWithTenantContext");
      }
    });

    it("establishes exact per-tenant AsyncLocalStorage TenantContext during cron execution", async () => {
      const observedTenantContexts: Array<string | undefined> = [];
      const mockDb: any = {
        tenant: {
          findMany: vi.fn(async () => [{ id: "tenant-cron-1" }, { id: "tenant-cron-2" }]),
        },
        companyDocument: {
          findMany: vi.fn(async () => {
            observedTenantContexts.push(getTenantContext()?.tenantId);
            return [];
          }),
        },
      };

      const res = await runDocumentExpiryCron({ dbOverride: mockDb });
      expect(res.success).toBe(true);
      expect(observedTenantContexts).toEqual(["tenant-cron-1", "tenant-cron-2"]);

      // Also verify Helpdesk SLA cron runs each ticket under its own tenant context
      const slaContexts: Array<string | undefined> = [];
      const slaMockDb: any = {
        helpdeskTicket: {
          findMany: vi.fn(async () => [
            {
              id: "tk-1",
              tenantId: "tenant-sla-1",
              ticketCode: "HD-1",
              subject: "Overdue",
              category: "IT",
              priority: "high",
              slaHours: 1,
              escalatedAt: null,
              createdAt: new Date(Date.now() - 5 * 3600_000),
              employee: { userId: "u1" },
            },
          ]),
          update: vi.fn(async () => {
            slaContexts.push(getTenantContext()?.tenantId);
            return {};
          }),
        },
        helpdeskEscalationRule: {
          findMany: vi.fn(async () => []),
        },
        notification: {
          findFirst: vi.fn(async () => null),
          create: vi.fn(async () => ({ id: "n1" })),
        },
        user: {
          findMany: vi.fn(async () => []),
        },
        auditLog: {
          create: vi.fn(async () => ({ id: "al1" })),
        },
      };
      await runHelpdeskSlaEscalationCron({ db: slaMockDb });
      expect(slaContexts).toEqual(["tenant-sla-1"]);
    });
  });

  // =========================================================================
  // 11. P1-TENANT-010: Super Admin Addons Routes Require Super Admin
  // =========================================================================
  describe("P1-TENANT-010: GET /api/super/addons and /categories Enforce requireSuperAdmin", () => {
    function buildSuperApp() {
      const app = express();
      app.use(express.json());
      app.use("/api/super", superRouter);
      return app;
    }

    it("rejects non-super-admin (tenant_admin / employee) with 403 and allows super_admin with 200", async () => {
      const app = buildSuperApp();

      // Tenant Admin -> 403
      authState.user = {
        userId: "admin-a",
        id: "admin-a",
        email: "admin@tenanta.test",
        tenantId: "tenant-a",
        roles: ["tenant_admin", "admin"],
      };
      expect((await request(app).get("/api/super/addons")).status).toBe(403);
      expect((await request(app).get("/api/super/addons/categories")).status).toBe(403);

      // Super Admin -> 200
      authState.user = {
        userId: "user-super",
        id: "user-super",
        email: "super@masterhrms.test",
        tenantId: null,
        roles: ["super_admin"],
      };
      expect((await request(app).get("/api/super/addons")).status).toBe(200);
      expect((await request(app).get("/api/super/addons/categories")).status).toBe(200);
    });
  });
});
