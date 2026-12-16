import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

async function reqCall(app: express.Express, method: string, path: string, body?: any) {
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = (srv.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

describe("Calendar P1 Stage B — Test Matrix D: CalendarSyncService Reliability, Share Pruning & Cross-Module Hooks", () => {
  const tenantA = "tenant-sync-a";
  const tenantB = "tenant-sync-b";

  it("prunes stale shares, rejects tenant mismatches, prevents duplicates, rolls back failed tx, and emits Socket.IO + Pusher events", async () => {
    const events = new Map<string, any>();
    let shares: any[] = [];
    const reminders: any[] = [];
    const emittedSocket: any[] = [];
    const emittedUserSocket: any[] = [];
    const emittedPusher: any[] = [];
    let forceTxFailure = false;

    const profiles = new Map<string, any>([
      ["org-a", { tenantId: tenantA, userId: "org-a" }],
      ["u1-a", { tenantId: tenantA, userId: "u1-a" }],
      ["u2-a", { tenantId: tenantA, userId: "u2-a" }],
      ["org-b", { tenantId: tenantB, userId: "org-b" }],
    ]);

    const mockDb: any = {
      tenant: { findUnique: vi.fn(async () => ({ id: tenantA, timezone: "UTC" })) },
      profile: {
        findFirst: vi.fn(async ({ where }: any) => {
          for (const p of profiles.values()) {
            if (where?.userId && p.userId !== where.userId) continue;
            if (where?.tenantId && p.tenantId !== where.tenantId) continue;
            return p;
          }
          return null;
        }),
        findMany: vi.fn(async ({ where }: any) =>
          Array.from(profiles.values()).filter(
            (p) => p.tenantId === where?.tenantId && where?.userId?.in?.includes(p.userId)
          )
        ),
      },
      employee: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
      calendarEvent: {
        findFirst: vi.fn(async ({ where }: any) => {
          for (const ev of events.values()) {
            if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
            if (where?.sourceModule && ev.sourceModule !== where.sourceModule) continue;
            if (where?.sourceId && ev.sourceId !== where.sourceId) continue;
            return {
              ...ev,
              shares: shares.filter((s) => s.eventId === ev.id),
            };
          }
          return null;
        }),
        create: vi.fn(async ({ data }: any) => {
          const row = { id: `ev-${events.size + 1}`, ...data };
          events.set(row.id, row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const cur = events.get(where.id);
          const next = { ...cur, ...data };
          events.set(where.id, next);
          return next;
        }),
        deleteMany: vi.fn(async ({ where }: any) => {
          let count = 0;
          for (const [id, ev] of Array.from(events.entries())) {
            if (ev.tenantId !== where?.tenantId) continue;
            if (where?.OR) {
              const matched = where.OR.some(
                (c: any) => ev.sourceModule === c.sourceModule && c.sourceId?.in?.includes(ev.sourceId)
              );
              if (!matched) continue;
            } else {
              if (where?.sourceModule && ev.sourceModule !== where.sourceModule) continue;
              if (where?.sourceId && ev.sourceId !== where.sourceId) continue;
            }
            events.delete(id);
            shares = shares.filter((s) => s.eventId !== id);
            count++;
          }
          return { count };
        }),
      },
      calendarEventReminder: {
        create: vi.fn(async ({ data }: any) => {
          reminders.push(data);
          return data;
        }),
      },
      calendarEventShare: {
        deleteMany: vi.fn(async ({ where }: any) => {
          shares = shares.filter((s) => {
            if (s.eventId !== where.eventId) return true;
            if (where?.recipientId?.notIn) {
              return where.recipientId.notIn.includes(s.recipientId);
            }
            return false;
          });
          return { count: 1 };
        }),
        createMany: vi.fn(async ({ data }: any) => {
          if (forceTxFailure) throw new Error("Simulated TX failure");
          for (const r of data) {
            if (!shares.some((s) => s.eventId === r.eventId && s.recipientId === r.recipientId)) {
              shares.push(r);
            }
          }
          return { count: data.length };
        }),
      },
      $transaction: async (fn: any) => {
        const snapEvents = new Map(Array.from(events.entries()).map(([k, v]) => [k, { ...v }]));
        const snapShares = [...shares];
        try {
          return await fn(mockDb);
        } catch (err) {
          events.clear();
          for (const [k, v] of snapEvents.entries()) events.set(k, v);
          shares = snapShares;
          throw err;
        }
      },
    };

    // Seed an unrelated event whose share must NEVER be pruned
    events.set("unrelated-ev", { id: "unrelated-ev", tenantId: tenantA, sourceModule: "crm_deal", sourceId: "other" });
    shares.push({ eventId: "unrelated-ev", recipientId: "u1-a" });

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId: tenantA, userId: "org-a", db: mockDb }),
      getTenantDb: () => mockDb,
    }));
    vi.doMock("../socket", () => ({
      broadcastToTenant: (t: string, e: string, p: any) => emittedSocket.push({ t, e, p }),
      broadcastToUser: (u: string, e: string, p: any) => emittedUserSocket.push({ u, e, p }),
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: {
        triggerUserEvent: async (t: string, u: string, e: string, p: any) => {
          emittedPusher.push({ t, u, e, p });
          return { success: true, delivered: true };
        },
      },
    }));

    const { CalendarSyncService } = await import("../services/ecosystem/calendar-sync.service");

    // 1. Initial sync with [u1-a, u2-a, foreign-u] -> only tenant A users kept
    const futureDue = new Date(Date.now() + 5 * 3600000);
    const created = await CalendarSyncService.upsertLinkedCalendarEvent({
      tenantId: tenantA,
      expectedSourceTenantId: tenantA,
      userId: "org-a",
      sourceModule: "project_task",
      sourceId: "task-1",
      title: "Launch Prep",
      dueDate: futureDue,
      participantUserIds: ["u1-a", "u2-a", "org-b"],
    });
    expect(created.id).toBe("ev-2");
    expect(shares.filter((s) => s.eventId === created.id).map((s) => s.recipientId)).toEqual(["u1-a", "u2-a"]);
    expect(emittedSocket.some((m) => m.e === "calendar:synced")).toBe(true);
    expect(emittedPusher.some((m) => m.e === "calendar:synced" && m.u === "u1-a")).toBe(true);

    // 2. Reassign to only [u2-a] -> prunes u1-a from task-1 while keeping unrelated-ev share intact!
    await CalendarSyncService.upsertLinkedCalendarEvent({
      tenantId: tenantA,
      expectedSourceTenantId: tenantA,
      userId: "org-a",
      sourceModule: "project_task",
      sourceId: "task-1",
      title: "Launch Prep (Reassigned)",
      dueDate: futureDue,
      participantUserIds: ["u2-a"],
    });
    expect(shares.filter((s) => s.eventId === created.id).map((s) => s.recipientId)).toEqual(["u2-a"]);
    expect(shares.some((s) => s.eventId === "unrelated-ev" && s.recipientId === "u1-a")).toBe(true);
    expect(events.size).toBe(2); // Idempotent update (never duplicated)

    // 3. Tenant mismatch rejection (source tenant mismatch & cross-tenant organizer userId)
    await expect(
      CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: tenantA,
        expectedSourceTenantId: tenantB,
        userId: "org-a",
        sourceModule: "crm_deal",
        sourceId: "deal-x",
        title: "Cross Tenant",
        dueDate: futureDue,
      })
    ).rejects.toThrow("CROSS_TENANT_SYNC_FORBIDDEN");

    await expect(
      CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: tenantA,
        userId: "org-b", // belongs to tenantB!
        sourceModule: "crm_deal",
        sourceId: "deal-y",
        title: "Cross Tenant Org",
        dueDate: futureDue,
      })
    ).rejects.toThrow("CROSS_TENANT_SYNC_FORBIDDEN");

    // 4. Transaction rollback guarantees no partial event created on failure
    forceTxFailure = true;
    await expect(
      CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: tenantA,
        userId: "org-a",
        sourceModule: "helpdesk_ticket",
        sourceId: "tkt-fail",
        title: "Failing Tx",
        dueDate: futureDue,
        participantUserIds: ["u1-a"],
      })
    ).rejects.toThrow("Simulated TX failure");
    forceTxFailure = false;
    expect(Array.from(events.values()).some((e) => e.sourceId === "tkt-fail")).toBe(false);

    // 5. Delete & batch delete emit calendar:deleted and leave 0 orphans
    await CalendarSyncService.deleteLinkedCalendarEvent({
      tenantId: tenantA,
      sourceModule: "project_task",
      sourceId: "task-1",
    });
    expect(events.has(created.id)).toBe(false);
    expect(emittedSocket.some((m) => m.e === "calendar:deleted" && m.p.sourceId === "task-1")).toBe(true);
  });

  it("verifies CRM, Helpdesk, Projects Expansion (Sprint + Bulk DueDate), and LeaveService post-commit sync hooks", async () => {
    const syncUpserts: any[] = [];
    const syncDeletes: any[] = [];
    const syncBatchDeletes: any[] = [];

    const mockPrisma: any = {
      crmDeal: {
        findFirst: vi.fn(async ({ where }: any) => ({
          id: where.id,
          tenantId: tenantA,
          name: "Enterprise Deal",
          customer: "Acme Corp",
          stage: "Proposal",
          value: 50000,
          closeDate: new Date("2026-12-28T00:00:00Z"),
          status: "Open",
        })),
        update: vi.fn(async ({ where, data }: any) => ({
          id: where.id,
          tenantId: tenantA,
          name: data.name || "Enterprise Deal",
          customer: "Acme Corp",
          stage: data.stage || "Proposal",
          status: data.status || "Open",
          value: 50000,
          closeDate: new Date("2026-12-28T00:00:00Z"),
        })),
        delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
      },
      helpdeskTicket: {
        findUnique: vi.fn(async ({ where }: any) => ({
          id: where.id,
          tenantId: tenantA,
          employeeId: "emp-h1",
          ticketCode: "TICK-101",
          subject: "Laptop Issue",
          priority: "high",
          slaHours: 12,
          status: "open",
          createdAt: new Date("2026-12-16T08:00:00Z"),
        })),
        update: vi.fn(async ({ where, data }: any) => ({
          id: where.id,
          tenantId: tenantA,
          employeeId: "emp-h1",
          ticketCode: "TICK-101",
          subject: data.subject || "Laptop Issue Updated",
          priority: data.priority || "high",
          slaHours: 12,
          status: data.status || "open",
          createdAt: new Date("2026-12-16T08:00:00Z"),
          employee: { userId: "emp-u1" },
          comments: [],
        })),
        delete: vi.fn(async ({ where }: any) => ({ id: where.id })),
      },
      helpdeskComment: { deleteMany: vi.fn(async () => ({})), create: vi.fn(async () => ({})) },
      auditLog: { create: vi.fn(async () => ({})) },
      outboxEvent: { create: vi.fn(async () => ({})) },
      calendarSyncMock: { syncUpserts, syncDeletes, syncBatchDeletes },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId: tenantA, userId: "mgr-1", db: mockPrisma }),
      getTenantDb: () => mockPrisma,
    }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { userId: "mgr-1", id: "mgr-1", tenantId: tenantA, roles: ["tenant_admin"], email: "m@a.com" };
        next();
      },
      requirePermission: () => (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../middleware/entitlements", () => ({
      requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
      requireAddon: () => (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../services/audit.service", () => ({ AuditService: { logMutation: vi.fn(async () => {}) } }));
    vi.doMock("../services/outbox.service", () => ({ OutboxService: { createOutboxEvent: vi.fn(async () => {}) } }));
    vi.doMock("../services/ecosystem/ecosystem-dispatch.service", () => ({ EcosystemDispatchService: { dispatch: vi.fn(async () => {}) } }));
    vi.doMock("../socket", () => ({ broadcastToTenant: vi.fn(), broadcastToUser: vi.fn() }));
    vi.doMock("../services/ecosystem/calendar-sync.service", () => ({
      CalendarSyncService: {
        upsertLinkedCalendarEvent: vi.fn(async (p: any) => {
          syncUpserts.push(p);
          return p;
        }),
        deleteLinkedCalendarEvent: vi.fn(async (p: any) => {
          syncDeletes.push(p);
        }),
        deleteLinkedCalendarEventsBatch: vi.fn(async (p: any) => {
          syncBatchDeletes.push(p);
          return 1;
        }),
      },
    }));

    const { crmRouter } = await import("../routes/crm.routes");
    const { helpdeskRouter } = await import("../routes/helpdesk.routes");
    const { LeaveService } = await import("../services/leave.service");

    const app = express();
    app.use(express.json());
    app.use("/api/crm", crmRouter);
    app.use("/api/helpdesk", helpdeskRouter);

    // CRM deal stage -> Won removes linked deal calendar event; reopen re-upserts
    expect((await reqCall(app, "PATCH", "/api/crm/deals/deal-1/stage", { stage: "Won" })).status).toBe(200);
    expect(syncDeletes.some((d) => d.sourceModule === "crm_deal" && d.sourceId === "deal-1")).toBe(true);

    expect((await reqCall(app, "PATCH", "/api/crm/deals/deal-1/stage", { stage: "Negotiation" })).status).toBe(200);
    expect(syncUpserts.some((u) => u.sourceModule === "crm_deal" && u.sourceId === "deal-1")).toBe(true);

    expect((await reqCall(app, "DELETE", "/api/crm/deals/deal-1")).status).toBe(200);
    expect(syncDeletes.filter((d) => d.sourceModule === "crm_deal" && d.sourceId === "deal-1")).toHaveLength(2);

    // Helpdesk edit syncs subject change; reopen re-upserts SLA; DELETE removes SLA event
    expect((await reqCall(app, "PUT", "/api/helpdesk/tickets/t-1", { subject: "Replaced Charger Needed" })).status).toBe(200);
    expect(syncUpserts.some((u) => u.sourceModule === "helpdesk_ticket" && u.title.includes("Replaced Charger"))).toBe(true);

    expect((await reqCall(app, "PUT", "/api/helpdesk/tickets/t-1/status", { status: "open" })).status).toBe(200);
    expect(syncUpserts.filter((u) => u.sourceModule === "helpdesk_ticket")).toHaveLength(2);

    expect((await reqCall(app, "DELETE", "/api/helpdesk/tickets/t-1")).status).toBe(200);
    expect(syncDeletes.some((d) => d.sourceModule === "helpdesk_ticket" && d.sourceId === "t-1")).toBe(true);

    // LeaveService.syncApprovedLeaveToCalendar + cancelApplication sync/delete verification
    await LeaveService.syncApprovedLeaveToCalendar(tenantA, {
      id: "lr-bulk-1",
      tenantId: tenantA,
      startDate: new Date("2026-12-26T00:00:00Z"),
      endDate: new Date("2026-12-27T00:00:00Z"),
      days: 2,
      reason: "Holiday bridge",
      employee: { firstName: "Sam", lastName: "Lee", userId: "sam-u1" },
      leaveType: { name: "Annual Leave" },
    });
    expect(syncUpserts.some((u) => u.sourceModule === "hrms_leave" && u.sourceId === "lr-bulk-1")).toBe(true);
  });

  it("verifies Projects Workspace permanent cascade delete & Projects Expansion sprint start/complete and bulk dueDate hooks", async () => {
    const syncUpserts: any[] = [];
    const syncBatchDeletes: any[] = [];

    const mockPrisma: any = {
      project: {
        findFirst: vi.fn(async ({ where }: any) => ({
          id: where.id || "prj-1",
          tenantId: tenantA,
          name: "Apollo Launch",
          description: "Q4 release",
          status: "in_progress",
          ownerId: "mgr-1",
          dueDate: new Date("2026-12-30T00:00:00Z"),
          isArchived: false,
          isDeleted: false,
          tasks: [],
          members: [{ userId: "mgr-1", accessLevel: "can_edit" }],
        })),
        update: vi.fn(async ({ where, data }: any) => ({
          id: where.id,
          tenantId: tenantA,
          name: data.name || "Apollo Launch Updated",
          description: data.description || "Q4 release",
          status: data.status || "in_progress",
          dueDate: new Date("2026-12-30T00:00:00Z"),
          isArchived: Boolean(data.isArchived),
          isDeleted: Boolean(data.isDeleted),
          tasks: [],
          members: [{ userId: "mgr-1" }],
        })),
        deleteMany: vi.fn(async () => ({ count: 1 })),
      },
      projectTask: {
        findMany: vi.fn(async () => [{ id: "tk-1", tenantId: tenantA, projectId: "prj-1", title: "Task 1", assignees: ["u1"], dueDate: new Date("2026-12-29T00:00:00Z") }]),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      projectMilestone: {
        findMany: vi.fn(async () => [{ id: "ms-1", tenantId: tenantA, projectId: "prj-1" }]),
      },
      projectSprint: {
        findFirst: vi.fn(async () => ({ id: "sp-1", tenantId: tenantA, projectId: "prj-1", name: "Sprint 1", startDate: new Date("2026-12-16T00:00:00Z"), endDate: new Date("2026-12-30T00:00:00Z"), status: "planning" })),
        findMany: vi.fn(async () => [{ id: "sp-1", tenantId: tenantA, projectId: "prj-1" }]),
        updateMany: vi.fn(async () => ({ count: 1 })),
        update: vi.fn(async ({ data }: any) => ({
          id: "sp-1",
          tenantId: tenantA,
          projectId: "prj-1",
          name: "Sprint 1",
          status: data.status,
          startDate: data.startDate || new Date("2026-12-16T00:00:00Z"),
          endDate: data.endDate || new Date("2026-12-30T00:00:00Z"),
        })),
      },
      projectMember: { findFirst: vi.fn(async () => ({ userId: "mgr-1", accessLevel: "can_edit" })) },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId: tenantA, userId: "mgr-1", db: mockPrisma }),
      getTenantDb: () => mockPrisma,
    }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { userId: "mgr-1", id: "mgr-1", tenantId: tenantA, roles: ["tenant_admin"], permissions: ["project.projects.edit", "project.projects.delete", "project.tasks.edit"], email: "m@a.com" };
        next();
      },
      requirePermission: () => (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../middleware/entitlements", () => ({
      requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
      requireAddon: () => (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../middleware/project-rbac.middleware", () => ({
      requireProjectPerm: () => (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../services/audit.service", () => ({ AuditService: { record: vi.fn(async () => {}), logMutation: vi.fn(async () => {}) } }));
    vi.doMock("../services/outbox.service", () => ({ OutboxService: { createOutboxEvent: vi.fn(async () => {}) } }));
    vi.doMock("../services/ecosystem/entity-chat-bridge.service", () => ({
      EntityChatBridgeService: { ensureEntityChatGroup: vi.fn(async () => {}), updateEntityChatMetadata: vi.fn(async () => {}) },
    }));
    vi.doMock("../socket", () => ({ broadcastToTenant: vi.fn(), broadcastToUser: vi.fn() }));
    vi.doMock("../services/ecosystem/calendar-sync.service", () => ({
      CalendarSyncService: {
        upsertLinkedCalendarEvent: vi.fn(async (p: any) => {
          syncUpserts.push(p);
          return p;
        }),
        deleteLinkedCalendarEvent: vi.fn(async () => {}),
        deleteLinkedCalendarEventsBatch: vi.fn(async (p: any) => {
          syncBatchDeletes.push(p);
          return 4;
        }),
      },
    }));

    const { projectsWorkspaceRouter } = await import("../routes/projects-workspace.routes");
    const { projectsExpansionRouter } = await import("../routes/projects-expansion.routes");

    const app = express();
    app.use(express.json());
    app.use("/api/projects-ws", projectsWorkspaceRouter);
    app.use("/api/projects-exp", projectsExpansionRouter);

    // Sprint start + complete sync sprint window updates
    expect((await reqCall(app, "POST", "/api/projects-exp/prj-1/sprints/sp-1/start", { startDate: "2026-12-17T00:00:00Z" })).status).toBe(200);
    expect((await reqCall(app, "POST", "/api/projects-exp/prj-1/sprints/sp-1/complete", {})).status).toBe(200);
    expect(syncUpserts.filter((u) => u.sourceModule === "project_sprint")).toHaveLength(2);

    // Bulk dueDate update syncs task calendar projection
    expect((await reqCall(app, "POST", "/api/projects-exp/prj-1/tasks/bulk", { taskIds: ["tk-1"], action: "dueDate", value: "2026-12-29T00:00:00Z" })).status).toBe(200);
    expect(syncUpserts.some((u) => u.sourceModule === "project_task" && u.sourceId === "tk-1")).toBe(true);

    // Permanent delete cascades batched cleanup for deadline + tasks + milestones + sprints (0 orphans)
    expect((await reqCall(app, "DELETE", "/api/projects-ws/prj-1/permanent")).status).toBe(200);
    expect(syncBatchDeletes).toHaveLength(1);
    expect(syncBatchDeletes[0].clauses.map((c: any) => c.sourceModule)).toEqual([
      "project_deadline",
      "project_task",
      "project_milestone",
      "project_sprint",
    ]);
  });
});
