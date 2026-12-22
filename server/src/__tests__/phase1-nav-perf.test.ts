import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";

const { state, mockDb, mockSettingsService, mockAuditLogMutation, mockOutboxCreate } = vi.hoisted(() => {
  const s: {
    user: any;
    settingsGroups: Map<string, Record<string, any>>;
    emailAccounts: any[];
    profiles: any[];
    todos: any[];
    skills: any[];
    assessments: any[];
    criticalRoles: any[];
    departments: any[];
    employees: any[];
    benefitPlans: any[];
    benefitEnrollments: any[];
    benefitClaims: any[];
    esopGrants: any[];
    surveys: any[];
    surveyResponses: any[];
    polls: any[];
    socialPosts: any[];
    kudosFeed: any[];
    kudosReceivedSum: number;
    kudosGivenSum: number;
    redemptions: any[];
    rewards: any[];
  } = {
    user: null,
    settingsGroups: new Map(),
    emailAccounts: [],
    profiles: [],
    todos: [],
    skills: [],
    assessments: [],
    criticalRoles: [],
    departments: [],
    employees: [],
    benefitPlans: [],
    benefitEnrollments: [],
    benefitClaims: [],
    esopGrants: [],
    surveys: [],
    surveyResponses: [],
    polls: [],
    socialPosts: [],
    kudosFeed: [],
    kudosReceivedSum: 150,
    kudosGivenSum: 50,
    redemptions: [],
    rewards: [],
  };

  const mockAuditLogMutation = vi.fn(async () => ({}));
  const mockOutboxCreate = vi.fn(async () => ({}));

  const mockSettingsService = {
    getGroup: vi.fn(async (scope: string, scopeId: string | null, group: string) => {
      const key = `${scope}:${scopeId || "global"}:${group}`;
      return { values: { ...(s.settingsGroups.get(key) || {}) }, sources: {} };
    }),
    setGroup: vi.fn(async (scope: string, scopeId: string | null, group: string, patch: Record<string, any>) => {
      const key = `${scope}:${scopeId || "global"}:${group}`;
      const prev = s.settingsGroups.get(key) || {};
      s.settingsGroups.set(key, { ...prev, ...patch });
      return { values: s.settingsGroups.get(key) };
    }),
  };

  const dbOps: any = {
    userEmailAccount: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.emailAccounts.filter((a) => !where?.tenantId || a.tenantId === where.tenantId);
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.emailAccounts.find(
            (a) =>
              (!where?.id || a.id === where.id) &&
              (!where?.tenantId || a.tenantId === where.tenantId)
          ) || null
        );
      }),
    },
    profile: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.profiles.filter((p) => !where?.tenantId || p.tenantId === where.tenantId);
      }),
    },
    workspaceTodo: {
      findMany: vi.fn(async ({ where, take }: any) => {
        let rows = s.todos.filter((t) => t.tenantId === where?.tenantId);
        if (where?.tag?.startsWith) {
          rows = rows.filter((t) => String(t.tag || "").startsWith(where.tag.startsWith));
        } else if (typeof where?.tag === "string") {
          rows = rows.filter((t) => t.tag === where.tag);
        }
        if (where?.userId) {
          rows = rows.filter((t) => t.userId === where.userId);
        }
        if (typeof take === "number") {
          rows = rows.slice(0, take);
        }
        return rows;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.todos.find((t) => {
            if (where?.id && t.id !== where.id) return false;
            if (where?.tenantId && t.tenantId !== where.tenantId) return false;
            if (where?.tag?.startsWith && !String(t.tag || "").startsWith(where.tag.startsWith)) return false;
            if (typeof where?.tag === "string" && t.tag !== where.tag) return false;
            return true;
          }) || null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const created = {
          id: `rem-${s.todos.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        s.todos.push(created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = s.todos.findIndex((t) => t.id === where.id);
        if (idx === -1) throw new Error("Not found");
        s.todos[idx] = { ...s.todos[idx], ...data, updatedAt: new Date() };
        return s.todos[idx];
      }),
      delete: vi.fn(async ({ where }: any) => {
        const idx = s.todos.findIndex((t) => t.id === where.id);
        if (idx === -1) throw new Error("Not found");
        const [removed] = s.todos.splice(idx, 1);
        return removed;
      }),
    },
    sale: {
      findMany: vi.fn(async () => []),
    },
    competencySkill: {
      findMany: vi.fn(async ({ where }: any) => s.skills.filter((x) => x.tenantId === where?.tenantId)),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `sk-${s.skills.length + 1}`, createdAt: new Date(), ...data };
        s.skills.push(row);
        return row;
      }),
    },
    employeeSkillAssessment: {
      findMany: vi.fn(async ({ where }: any) => s.assessments.filter((x) => x.tenantId === where?.tenantId)),
    },
    successionCriticalRole: {
      findMany: vi.fn(async ({ where }: any) => s.criticalRoles.filter((x) => x.tenantId === where?.tenantId)),
    },
    department: {
      findMany: vi.fn(async ({ where }: any) => s.departments.filter((x) => x.tenantId === where?.tenantId)),
    },
    employee: {
      findMany: vi.fn(async ({ where }: any) => s.employees.filter((x) => x.tenantId === where?.tenantId)),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.employees.find((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (Array.isArray(where?.OR)) {
              return where.OR.some(
                (cond: any) =>
                  (cond.userId && e.userId === cond.userId) ||
                  (cond.email && e.email === cond.email)
              );
            }
            return true;
          }) || null
        );
      }),
    },
    benefitPlan: {
      findMany: vi.fn(async ({ where }: any) => s.benefitPlans.filter((x) => x.tenantId === where?.tenantId)),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `plan-${s.benefitPlans.length + 1}`, status: "active", createdAt: new Date(), _count: { enrollments: 0 }, ...data };
        s.benefitPlans.push(row);
        return row;
      }),
    },
    employeeBenefitEnrollment: {
      findMany: vi.fn(async ({ where }: any) => s.benefitEnrollments.filter((x) => x.tenantId === where?.tenantId)),
    },
    benefitClaim: {
      findMany: vi.fn(async ({ where }: any) => s.benefitClaims.filter((x) => x.tenantId === where?.tenantId)),
    },
    esopGrant: {
      findMany: vi.fn(async ({ where }: any) => s.esopGrants.filter((x) => x.tenantId === where?.tenantId)),
    },
    engagementSurvey: {
      findMany: vi.fn(async ({ where }: any) => s.surveys.filter((x) => x.tenantId === where?.tenantId)),
    },
    engagementSurveyResponse: {
      findMany: vi.fn(async ({ where }: any) => s.surveyResponses.filter((x) => x.tenantId === where?.tenantId)),
    },
    engagementPoll: {
      findMany: vi.fn(async ({ where }: any) => s.polls.filter((x) => x.tenantId === where?.tenantId)),
    },
    socialWallPost: {
      findMany: vi.fn(async ({ where }: any) => s.socialPosts.filter((x) => x.tenantId === where?.tenantId)),
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: `post-${s.socialPosts.length + 1}`,
          likesCount: 0,
          isPinned: false,
          createdAt: new Date(),
          author: { id: "emp-1", firstName: "Sarah", lastName: "Connor", position: "Engineer" },
          ...data,
        };
        s.socialPosts.unshift(row);
        return row;
      }),
    },
    peerKudosTransaction: {
      findMany: vi.fn(async ({ where }: any) => s.kudosFeed.filter((x) => x.tenantId === where?.tenantId)),
      aggregate: vi.fn(async ({ where }: any) => {
        if (where?.toEmployeeId) {
          return { _sum: { points: s.kudosReceivedSum } };
        }
        return { _sum: { points: s.kudosGivenSum } };
      }),
    },
    rewardRedemption: {
      findMany: vi.fn(async ({ where }: any) => s.redemptions.filter((x) => x.tenantId === where?.tenantId)),
    },
    rewardCatalogItem: {
      findMany: vi.fn(async ({ where }: any) => s.rewards.filter((x) => x.tenantId === where?.tenantId)),
    },
  };

  return {
    state: s,
    mockDb: dbOps,
    mockSettingsService,
    mockAuditLogMutation,
    mockOutboxCreate,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.user) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.user;
    req.tenantId = state.user.tenantId;
    return next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    return next();
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  checkTenantEntitlement: vi.fn(async () => ({ entitled: true, type: "addon", key: "email-box", status: "active" })),
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: mockSettingsService,
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: mockAuditLogMutation,
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: mockOutboxCreate,
  },
}));

import {
  mailRouter,
  invalidateMailTenantSettingsCache,
  getMailTenantSettingsCacheStats,
} from "../routes/mail.routes";
import { internalRemindersRouter } from "../modules/internal-reminders/internal-reminders.routes";
import { invalidateInternalRemindersCache } from "../modules/internal-reminders/internal-reminders.service";
import {
  hrSuccessionSkillsRouter,
  invalidateSuccessionOverviewCache,
} from "../routes/wave3-talent-ewa-ai.routes";
import {
  hrBenefitsRouter,
  invalidateBenefitsOverviewCache,
} from "../routes/benefits-admin.routes";
import {
  meEngagementRouter,
  invalidateMeEngagementHubCache,
} from "../routes/engagement-suite.routes";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/mail", mailRouter);
  app.use("/api/internal-reminders", internalRemindersRouter);
  app.use("/api/hr/succession-skills", hrSuccessionSkillsRouter);
  app.use("/api/hr/benefits", hrBenefitsRouter);
  app.use("/api/me/engagement", meEngagementRouter);
  return app;
}

async function request(app: express.Express, method: string, urlPath: string, body?: any) {
  const server = app.listen(0);
  const addr = server.address() as any;
  try {
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    return await new Promise<{ status: number; json: any }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: urlPath,
          method,
          headers: payload
            ? {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(payload),
              }
            : {},
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const raw = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = raw ? JSON.parse(raw) : null;
            } catch {
              json = raw;
            }
            resolve({ status: res.statusCode || 0, json });
          });
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
}

describe("Phase 1 Nav & Perf: Mail Tenant-Settings Cache, Reminders Delete & Overview Speedups", () => {
  const app = makeApp();

  beforeEach(() => {
    vi.clearAllMocks();
    invalidateMailTenantSettingsCache();
    invalidateInternalRemindersCache();
    invalidateSuccessionOverviewCache();
    invalidateBenefitsOverviewCache();
    invalidateMeEngagementHubCache();

    state.settingsGroups.clear();
    state.settingsGroups.set("TENANT:tenant-a:mail", {
      "mail.tenant_settings": { fromDisplayName: "Tenant A HR", dailyQuota: 500 },
      "mail.module_routing": { payroll: { kind: "platform" } },
      "mail.shared_mailboxes": [],
    });
    state.settingsGroups.set("TENANT:tenant-b:mail", {
      "mail.tenant_settings": { fromDisplayName: "Tenant B Ops", dailyQuota: 200 },
      "mail.module_routing": {},
      "mail.shared_mailboxes": [],
    });

    state.emailAccounts = [
      {
        id: "acc-a1",
        tenantId: "tenant-a",
        userId: "u-admin-a",
        email: "hr@tenant-a.com",
        displayName: "Tenant A Mailbox",
        provider: "google",
        status: "CONNECTED",
        isDefault: true,
      },
      {
        id: "acc-b1",
        tenantId: "tenant-b",
        userId: "u-admin-b",
        email: "ops@tenant-b.com",
        displayName: "Tenant B Mailbox",
        provider: "smtp",
        status: "CONNECTED",
        isDefault: true,
      },
    ];

    state.profiles = [
      { tenantId: "tenant-a", userId: "u-admin-a", fullName: "Alice Admin", email: "alice@tenant-a.com" },
      { tenantId: "tenant-b", userId: "u-admin-b", fullName: "Bob Admin", email: "bob@tenant-b.com" },
    ];

    state.todos = [
      {
        id: "rem-own-1",
        tenantId: "tenant-a",
        userId: "u-emp-1",
        title: "Submit Q4 Appraisal",
        description: "[ENTITY_LINK:type=HR;id=appr-1;reminderType=MANUAL]\nFinish before Friday",
        priority: "high",
        tag: "reminder:hr",
        dueDate: new Date("2026-12-28T00:00:00.000Z"),
        completed: false,
        createdAt: new Date("2026-12-20T00:00:00.000Z"),
        updatedAt: new Date("2026-12-20T00:00:00.000Z"),
      },
      {
        id: "rem-other-2",
        tenantId: "tenant-a",
        userId: "u-emp-2",
        title: "Renew Insurance",
        description: "[ENTITY_LINK:type=HR;id=ins-1;reminderType=MANUAL]\nCheck policy",
        priority: "medium",
        tag: "reminder:hr",
        dueDate: new Date("2026-12-30T00:00:00.000Z"),
        completed: false,
        createdAt: new Date("2026-12-20T00:00:00.000Z"),
        updatedAt: new Date("2026-12-20T00:00:00.000Z"),
      },
      {
        id: "plain-todo-3",
        tenantId: "tenant-a",
        userId: "u-emp-1",
        title: "Regular Personal Task",
        description: "Not a reminder",
        priority: "low",
        tag: "personal",
        dueDate: null,
        completed: false,
        createdAt: new Date("2026-12-20T00:00:00.000Z"),
        updatedAt: new Date("2026-12-20T00:00:00.000Z"),
      },
    ];

    state.skills = [
      { id: "sk-1", tenantId: "tenant-a", name: "TypeScript", category: "technical", description: null, targetLevel: 4, createdAt: new Date() },
    ];
    state.assessments = [
      {
        id: "as-1",
        tenantId: "tenant-a",
        employeeId: "emp-1",
        skillId: "sk-1",
        currentLevel: 2,
        targetLevel: 4,
        assessedBy: "HR",
        notes: null,
        assessedAt: new Date(),
        employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor", position: "Lead" },
        skill: { id: "sk-1", name: "TypeScript", category: "technical" },
      },
    ];
    state.criticalRoles = [
      {
        id: "role-1",
        tenantId: "tenant-a",
        roleTitle: "VP Engineering",
        departmentId: "dept-1",
        incumbentEmployeeId: "emp-1",
        criticality: "mission_critical",
        riskOfLoss: "high",
        createdAt: new Date(),
        department: { id: "dept-1", name: "Engineering" },
        incumbent: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
        nominations: [],
      },
    ];
    state.departments = [{ id: "dept-1", tenantId: "tenant-a", name: "Engineering" }];
    state.employees = [
      {
        id: "emp-1",
        tenantId: "tenant-a",
        userId: "u-emp-1",
        email: "sarah@tenant-a.com",
        employeeCode: "TSV001",
        firstName: "Sarah",
        lastName: "Connor",
        position: "Lead",
        dateOfBirth: new Date("1992-12-25T00:00:00.000Z"),
        joinedAt: new Date("2024-01-10T00:00:00.000Z"),
      },
      {
        id: "emp-2",
        tenantId: "tenant-a",
        userId: "u-emp-2",
        email: "kavya@tenant-a.com",
        employeeCode: "TSV002",
        firstName: "Kavya",
        lastName: "Nair",
        position: "Designer",
        dateOfBirth: null,
        joinedAt: new Date("2025-02-01T00:00:00.000Z"),
      },
    ];

    state.benefitPlans = [
      {
        id: "bp-1",
        tenantId: "tenant-a",
        name: "Family GMC 5L",
        planType: "gmc_health",
        insurerName: "Star Health",
        policyNumber: "POL-123",
        baseSumInsured: 500000,
        employerContributionAnnual: 12000,
        employeeTopUpRatePct: 1.25,
        maxDependents: 5,
        enrollmentOpenUntil: null,
        status: "active",
        createdAt: new Date(),
        _count: { enrollments: 1 },
      },
    ];
    state.benefitEnrollments = [
      {
        id: "be-1",
        tenantId: "tenant-a",
        benefitPlanId: "bp-1",
        employeeId: "emp-1",
        monthlyPayrollDeduction: 450,
        status: "active",
        enrolledAt: new Date(),
        benefitPlan: { id: "bp-1", name: "Family GMC 5L", planType: "gmc_health", insurerName: "Star Health" },
        employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
      },
    ];
    state.benefitClaims = [
      {
        id: "bc-1",
        tenantId: "tenant-a",
        enrollmentId: "be-1",
        employeeId: "emp-1",
        claimNumber: "CLM-1",
        hospitalName: "Apollo",
        admissionDate: new Date(),
        claimAmount: 15000,
        approvedAmount: null,
        claimType: "cashless",
        status: "submitted",
        remarks: null,
        createdAt: new Date(),
        employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
        enrollment: { id: "be-1", benefitPlan: { name: "Family GMC 5L" } },
      },
    ];
    state.esopGrants = [
      {
        id: "esop-1",
        tenantId: "tenant-a",
        employeeId: "emp-1",
        grantCode: "ESOP-2025-A1",
        grantDate: new Date("2024-01-01T00:00:00.000Z"),
        totalOptions: 1000,
        exercisePriceInr: 10,
        fairMarketValueInr: 250,
        vestingMonths: 48,
        cliffMonths: 12,
        vestingFrequency: "monthly",
        exercisedOptions: 0,
        status: "active",
        employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
      },
    ];

    state.surveys = [
      {
        id: "sv-1",
        tenantId: "tenant-a",
        title: "Q4 Pulse",
        description: "Quick pulse",
        surveyType: "enps",
        isAnonymous: true,
        status: "active",
        questionsJson: [],
        startsAt: null,
        endsAt: null,
        createdAt: new Date(),
      },
    ];
    state.surveyResponses = [];
    state.polls = [
      {
        id: "poll-1",
        tenantId: "tenant-a",
        question: "Offsite venue?",
        optionsJson: [{ id: "o1", label: "Goa" }, { id: "o2", label: "Coorg" }],
        isAnonymous: true,
        status: "active",
        expiresAt: null,
        createdAt: new Date(),
        votes: [],
      },
    ];
    state.socialPosts = [
      {
        id: "post-1",
        tenantId: "tenant-a",
        authorEmployeeId: "emp-1",
        postType: "update",
        content: "Welcome aboard!",
        tagsJson: [],
        likedByJson: [],
        likesCount: 0,
        isPinned: false,
        createdAt: new Date(),
        author: { id: "emp-1", firstName: "Sarah", lastName: "Connor", position: "Lead" },
      },
    ];
    state.kudosFeed = [];
    state.redemptions = [];
    state.rewards = [
      { id: "rw-1", tenantId: "tenant-a", title: "Amazon Voucher", description: null, category: "voucher", pointsCost: 100, stockCount: 5, isActive: true },
    ];
  });

  // ── 1. Mail Tenant-Settings 30s Per-Tenant Cache ────────────────────────
  describe("GET/PUT/POST /api/mail/tenant-settings cache, invalidation & tenant isolation", () => {
    it("caches GET responses per tenant, hits with 0 extra DB reads, and isolates tenants strictly", async () => {
      state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };

      const first = await request(app, "GET", "/api/mail/tenant-settings");
      expect(first.status).toBe(200);
      expect(first.json.success).toBe(true);
      expect(first.json.settings.fromDisplayName).toBe("Tenant A HR");
      expect(first.json.connectedAccounts).toHaveLength(1);
      expect(first.json.connectedAccounts[0].email).toBe("hr@tenant-a.com");

      // Bundle reads TENANT mail settings group ONCE (not 3x) + PLATFORM email group ONCE
      const tenantMailReadsAfterFirst = mockSettingsService.getGroup.mock.calls.filter(
        ([scope, sid, grp]: any[]) => scope === "TENANT" && sid === "tenant-a" && grp === "mail"
      ).length;
      expect(tenantMailReadsAfterFirst).toBe(1);
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(1);
      expect(mockDb.userEmailAccount.findMany.mock.calls[0][0]).toHaveProperty("select");
      expect(mockDb.userEmailAccount.findMany.mock.calls[0][0]).toHaveProperty("take", 200);

      // Second GET for Tenant A hits 30s cache — zero extra DB reads
      const second = await request(app, "GET", "/api/mail/tenant-settings");
      expect(second.status).toBe(200);
      expect(second.json.settings.fromDisplayName).toBe("Tenant A HR");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(1);
      expect(getMailTenantSettingsCacheStats().size).toBe(1);

      // Tenant B must NEVER receive Tenant A's cached settings
      state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
      const tenantBRes = await request(app, "GET", "/api/mail/tenant-settings");
      expect(tenantBRes.status).toBe(200);
      expect(tenantBRes.json.settings.fromDisplayName).toBe("Tenant B Ops");
      expect(tenantBRes.json.connectedAccounts[0].email).toBe("ops@tenant-b.com");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);
      expect(getMailTenantSettingsCacheStats().size).toBe(2);
    });

    it("invalidates only the mutated tenant's cache on PUT and POST /tenant-settings", async () => {
      // Prime both Tenant A and Tenant B caches
      state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
      await request(app, "GET", "/api/mail/tenant-settings");

      state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
      await request(app, "GET", "/api/mail/tenant-settings");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);

      // PUT update on Tenant A invalidates Tenant A only
      state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
      const putRes = await request(app, "PUT", "/api/mail/tenant-settings", {
        settings: { fromDisplayName: "Tenant A Updated via PUT", dailyQuota: 750 },
      });
      expect(putRes.status).toBe(200);
      expect(putRes.json.settings.fromDisplayName).toBe("Tenant A Updated via PUT");

      // Tenant B remains cached (still 2 calls)
      state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
      const bAfterPut = await request(app, "GET", "/api/mail/tenant-settings");
      expect(bAfterPut.status).toBe(200);
      expect(bAfterPut.json.settings.fromDisplayName).toBe("Tenant B Ops");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);

      // Tenant A refetches fresh settings (3rd call)
      state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
      const aAfterPut = await request(app, "GET", "/api/mail/tenant-settings");
      expect(aAfterPut.status).toBe(200);
      expect(aAfterPut.json.settings.fromDisplayName).toBe("Tenant A Updated via PUT");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(3);

      // POST update on Tenant A also invalidates Tenant A cache
      const postRes = await request(app, "POST", "/api/mail/tenant-settings", {
        settings: { fromDisplayName: "Tenant A Updated via POST", dailyQuota: 900 },
      });
      expect(postRes.status).toBe(200);
      const aAfterPost = await request(app, "GET", "/api/mail/tenant-settings");
      expect(aAfterPost.status).toBe(200);
      expect(aAfterPost.json.settings.fromDisplayName).toBe("Tenant A Updated via POST");
      expect(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(4);
    });
  });

  // ── 2. Internal Reminders List Optimization & Safe DELETE (M-P1-25, M-P1-28) ──
  describe("GET/DELETE /api/internal-reminders optimization & safe delete RBAC", () => {
    it("uses lean select + bounded take on GET and caches repeated reads until mutated", async () => {
      state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };

      const r1 = await request(app, "GET", "/api/internal-reminders?limit=50");
      expect(r1.status).toBe(200);
      expect(r1.json.success).toBe(true);
      expect(r1.json.reminders).toHaveLength(2);
      expect(mockDb.workspaceTodo.findMany).toHaveBeenCalledTimes(1);
      expect(mockDb.workspaceTodo.findMany.mock.calls[0][0]).toMatchObject({
        take: 50,
        select: expect.objectContaining({ id: true, title: true, dueDate: true }),
      });

      // Second GET hits short-TTL cache
      const r2 = await request(app, "GET", "/api/internal-reminders?limit=50");
      expect(r2.status).toBe(200);
      expect(mockDb.workspaceTodo.findMany).toHaveBeenCalledTimes(1);
    });

    it("enforces owner/admin RBAC and reminder tag scope on DELETE /api/internal-reminders/:id", async () => {
      // Employee cannot delete another employee's reminder -> 403
      state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };
      const forbidden = await request(app, "DELETE", "/api/internal-reminders/rem-other-2");
      expect(forbidden.status).toBe(403);
      expect(forbidden.json.code).toBe("REMINDER_DELETE_FORBIDDEN");
      expect(mockDb.workspaceTodo.delete).not.toHaveBeenCalled();

      // Cannot delete a non-reminder WorkspaceTodo through /api/internal-reminders -> 404
      const nonReminder = await request(app, "DELETE", "/api/internal-reminders/plain-todo-3");
      expect(nonReminder.status).toBe(404);
      expect(mockDb.workspaceTodo.delete).not.toHaveBeenCalled();

      // Owner can delete own reminder -> 200 + audited + cache invalidated
      const ownDel = await request(app, "DELETE", "/api/internal-reminders/rem-own-1");
      expect(ownDel.status).toBe(200);
      expect(ownDel.json.success).toBe(true);
      expect(ownDel.json.deletedId).toBe("rem-own-1");
      expect(mockAuditLogMutation).toHaveBeenCalledWith(
        expect.objectContaining({ action: "reminder.deleted", entityId: "rem-own-1" })
      );

      // HR Admin can delete another employee's reminder in the same tenant -> 200
      state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };
      const adminDel = await request(app, "DELETE", "/api/internal-reminders/rem-other-2");
      expect(adminDel.status).toBe(200);
      expect(adminDel.json.deletedId).toBe("rem-other-2");
    });
  });

  // ── 3. Optimized Overview / Hub Endpoints Preserve Exact Response Shape ──
  describe("Optimized HR Overview & ESS Engagement Hub response shape preservation", () => {
    it("GET /api/hr/succession-skills/overview preserves full shape, uses lean selects, caches & invalidates on POST", async () => {
      state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };

      const res1 = await request(app, "GET", "/api/hr/succession-skills/overview");
      expect(res1.status).toBe(200);
      expect(res1.json).toEqual(
        expect.objectContaining({
          benchMetrics: expect.any(Object),
          skills: expect.any(Array),
          assessments: expect.any(Array),
          criticalRoles: expect.any(Array),
          departments: expect.any(Array),
          employees: expect.any(Array),
          stats: expect.objectContaining({
            totalSkills: 1,
            totalAssessments: 1,
          }),
        })
      );
      expect(res1.json.assessments[0]).toHaveProperty("gapInfo");
      expect(mockDb.competencySkill.findMany.mock.calls[0][0]).toHaveProperty("select");
      expect(mockDb.competencySkill.findMany.mock.calls[0][0]).toHaveProperty("take", 200);

      // Cache hit
      await request(app, "GET", "/api/hr/succession-skills/overview");
      expect(mockDb.competencySkill.findMany).toHaveBeenCalledTimes(1);

      // Mutation invalidates cache
      const createSkill = await request(app, "POST", "/api/hr/succession-skills/skills", {
        name: "System Design",
        category: "technical",
        targetLevel: 5,
      });
      expect(createSkill.status).toBe(201);

      const res2 = await request(app, "GET", "/api/hr/succession-skills/overview");
      expect(res2.status).toBe(200);
      expect(res2.json.stats.totalSkills).toBe(2);
      expect(mockDb.competencySkill.findMany).toHaveBeenCalledTimes(2);
    });

    it("GET /api/hr/benefits/overview preserves full shape, uses lean selects, caches & invalidates on POST", async () => {
      state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };

      const res1 = await request(app, "GET", "/api/hr/benefits/overview");
      expect(res1.status).toBe(200);
      expect(res1.json).toEqual(
        expect.objectContaining({
          stats: expect.objectContaining({
            activePlans: 1,
            enrolledEmployees: 1,
            monthlyPayrollDeductionsInr: 450,
            openClaims: 1,
            totalEsopOptions: 1000,
          }),
          plans: expect.any(Array),
          enrollments: expect.any(Array),
          claims: expect.any(Array),
          esopGrants: expect.any(Array),
          employees: expect.any(Array),
        })
      );
      expect(res1.json.esopGrants[0]).toHaveProperty("vesting");
      expect(mockDb.benefitPlan.findMany.mock.calls[0][0]).toHaveProperty("select");
      expect(mockDb.benefitPlan.findMany.mock.calls[0][0]).toHaveProperty("take", 100);

      // Cache hit
      await request(app, "GET", "/api/hr/benefits/overview");
      expect(mockDb.benefitPlan.findMany).toHaveBeenCalledTimes(1);

      // Mutation invalidates cache
      const createPlan = await request(app, "POST", "/api/hr/benefits/plans", {
        name: "Group Term Life",
        planType: "gtl_term_life",
        baseSumInsured: 1000000,
      });
      expect(createPlan.status).toBe(201);

      const res2 = await request(app, "GET", "/api/hr/benefits/overview");
      expect(res2.status).toBe(200);
      expect(res2.json.stats.activePlans).toBe(2);
      expect(mockDb.benefitPlan.findMany).toHaveBeenCalledTimes(2);
    });

    it("GET /api/me/engagement/hub preserves full shape, aggregates kudos sums, caches & invalidates on POST", async () => {
      state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };

      const res1 = await request(app, "GET", "/api/me/engagement/hub");
      expect(res1.status).toBe(200);
      expect(res1.json).toEqual(
        expect.objectContaining({
          employee: expect.objectContaining({ id: "emp-1" }),
          wallet: expect.objectContaining({
            availableBalance: 150,
            totalEarned: 150,
            remainingMonthlyAllowance: 150,
          }),
          pendingSurveys: expect.any(Array),
          activePolls: expect.any(Array),
          socialPosts: expect.any(Array),
          kudosFeed: expect.any(Array),
          celebrations: expect.any(Array),
          rewards: expect.any(Array),
          myRedemptions: expect.any(Array),
          colleagues: expect.any(Array),
        })
      );
      // Uses aggregate instead of unbounded findMany for received/given points
      expect(mockDb.peerKudosTransaction.aggregate).toHaveBeenCalledTimes(2);
      expect(mockDb.engagementSurvey.findMany.mock.calls[0][0]).toHaveProperty("take", 50);

      // Cache hit
      await request(app, "GET", "/api/me/engagement/hub");
      expect(mockDb.socialWallPost.findMany).toHaveBeenCalledTimes(1);

      // Posting to social wall invalidates cache
      const postRes = await request(app, "POST", "/api/me/engagement/wall", {
        content: "Great sprint everyone!",
        postType: "update",
      });
      expect(postRes.status).toBe(201);

      const res2 = await request(app, "GET", "/api/me/engagement/hub");
      expect(res2.status).toBe(200);
      expect(res2.json.socialPosts).toHaveLength(2);
      expect(mockDb.socialWallPost.findMany).toHaveBeenCalledTimes(2);
    });
  });

  // ── 4. Frontend Nav, Payroll Redirects, Polling & Lazy Shell Guards ──
  describe("CMS Phase 1 Sidebar, Redirects, Global Polling & Addon Lock structural checks", () => {
    const repoRoot = path.resolve(__dirname, "..", "..", "..");

    it("collapses Payroll Management in hr-sidebar.ts to 4 clean hubs and adds HR Helpdesk + Workflow Studio", () => {
      const src = fs.readFileSync(path.join(repoRoot, "CMS", "src", "nav", "hr-sidebar.ts"), "utf8");
      const payrollMatch = src.match(/label:\s*"Payroll Management"[\s\S]*?children:\s*\[([\s\S]*?)\]/);
      expect(payrollMatch).not.toBeNull();
      const payrollPaths = Array.from(payrollMatch![1].matchAll(/path:\s*"([^"]+)"/g)).map((m) => m[1]);
      expect(payrollPaths).toEqual([
        "/hr/payroll",
        "/hr/payroll/people",
        "/hr/payroll/compliance",
        "/hr/payroll/settings",
      ]);
      expect(src).toContain('label: "HR Helpdesk", path: "/hr/helpdesk"');
      expect(src).toContain('label: "Workflow Studio", path: "/workflows"');
    });

    it("configures zero-break legacy payroll ?tab= redirects in next.config.ts without breaking /hr/payroll/runs/[id]", () => {
      const cfg = fs.readFileSync(path.join(repoRoot, "CMS", "next.config.ts"), "utf8");
      const requiredPairs: Array<[string, string]> = [
        ["/hr/payroll/setup", "/hr/payroll/settings?tab=statutory"],
        ["/hr/payroll/command-hub", "/hr/payroll"],
        ["/hr/payroll/runs", "/hr/payroll?tab=history"],
        ["/hr/payroll/approvals", "/hr/payroll?tab=approvals"],
        ["/hr/payroll/disbursements", "/hr/payroll?tab=disbursements"],
        ["/hr/payroll/employee-salaries", "/hr/payroll/people?tab=salaries"],
        ["/hr/payroll/reimbursements-loans", "/hr/payroll/people?tab=claims-loans-ewa"],
        ["/hr/payroll/ewa", "/hr/payroll/people?tab=claims-loans-ewa"],
        ["/hr/payroll/contractors", "/hr/payroll/people?tab=contractors"],
        ["/hr/payroll/final-pay", "/hr/payroll/people?tab=increments-fnf"],
        ["/hr/payroll/filings", "/hr/payroll/compliance?tab=filings"],
        ["/hr/payroll/statutory-registers", "/hr/payroll/compliance?tab=registers"],
        ["/hr/payroll/tax", "/hr/payroll/compliance?tab=tax-yearend"],
        ["/hr/payroll/labour-codes", "/hr/payroll/compliance?tab=labour-codes"],
        ["/hr/payroll/structures", "/hr/payroll/settings?tab=structures"],
        ["/hr/payroll/components", "/hr/payroll/settings?tab=structures"],
        ["/hr/payroll/banking", "/hr/payroll/settings?tab=banking"],
        ["/hr/payroll/guardrails", "/hr/payroll/settings?tab=guardrails"],
      ];
      for (const [source, destination] of requiredPairs) {
        expect(cfg).toContain(`source: '${source}', destination: '${destination}'`);
      }
      // Must NOT wildcard-redirect /hr/payroll/runs/:path*
      expect(cfg).not.toContain("/hr/payroll/runs/:");
    });

    it("sets global refetchIntervalInBackground: false, lazy-loads WorkspaceShell drawers & fixes ESS addon lock CTA", () => {
      const providers = fs.readFileSync(
        path.join(repoRoot, "CMS", "src", "components", "providers", "AppProviders.tsx"),
        "utf8"
      );
      expect(providers).toContain("refetchIntervalInBackground: false");

      const shell = fs.readFileSync(
        path.join(repoRoot, "CMS", "src", "components", "layout", "WorkspaceShell.tsx"),
        "utf8"
      );
      expect(shell).toContain('import dynamic from "next/dynamic"');
      expect(shell).toContain("AICopilotWidget = dynamic(");
      expect(shell).toContain("WorkspaceCommandDialog = dynamic(");
      expect(shell).toContain("RealtimeNotificationDrawer = dynamic(");
      expect(shell).toContain('data-testid="topbar-common-apps"');
      expect(shell).toContain("/me/calendar");
      expect(shell).toContain("/me/todo");

      const addonLock = fs.readFileSync(
        path.join(repoRoot, "CMS", "src", "components", "addon-not-installed.tsx"),
        "utf8"
      );
      expect(addonLock).toContain("Contact your HR or Workspace Administrator to enable this add-on");
      expect(addonLock).toContain('currentPath.startsWith("/me")');
    });
  });
});
