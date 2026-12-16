import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma } = vi.hoisted(() => {
  const calendarEvents = new Map<string, any>();
  const workspaceTodos: any[] = [];
  const employees = new Map<string, any>();
  const permissionOverrides: any[] = [];
  const roleAssignments = new Map<string, any>();
  const tenants = new Map<string, any>([["t1", { id: "t1", timezone: "UTC" }], ["t2", { id: "t2", timezone: "UTC" }]]);
  let currentAuthUser: any = null;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    tenant: { findUnique: vi.fn(async ({ where }: any) => clone(tenants.get(where?.id) || null)) },
    userRoleAssignment: {
      findUnique: vi.fn(async ({ where }: any) => {
        const key = `${where?.userId_tenantId?.userId}:${where?.userId_tenantId?.tenantId}`;
        return roleAssignments.get(key) ? clone(roleAssignments.get(key)) : null;
      }),
    },
    userPermissionOverride: {
      findMany: vi.fn(async ({ where }: any) =>
        permissionOverrides
          .filter((o) => o.userId === where?.userId && o.tenantId === where?.tenantId)
          .map(clone)
      ),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const e of employees.values()) {
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          if (where?.userId && e.userId !== where.userId) continue;
          return clone(e);
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const e of employees.values()) {
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          if (where?.OR) {
            const ok = where.OR.some(
              (c: any) =>
                (c.departmentId && e.departmentId === c.departmentId) ||
                (c.id?.in && c.id.in.includes(e.id))
            );
            if (!ok) continue;
          }
          out.push(clone(e));
        }
        return out;
      }),
    },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const out: any[] = [];
        for (const ev of calendarEvents.values()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.id?.notIn && where.id.notIn.includes(ev.id)) continue;
          if (where?.recurringSeriesId === null && ev.recurringSeriesId !== null) continue;
          if (where?.recurrenceRule?.not === null && !ev.recurrenceRule) continue;
          if (where?.status?.not && ev.status === where.status.not) continue;
          if (where?.startDate?.lte && new Date(ev.startDate).getTime() > new Date(where.startDate.lte).getTime()) continue;
          if (where?.endDate?.gte && new Date(ev.endDate).getTime() < new Date(where.endDate.gte).getTime()) continue;
          out.push({
            ...clone(ev),
            user: { email: `${ev.userId}@t.local`, profile: { fullName: ev.userId } },
            room: null,
          });
        }
        return out;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const ev of calendarEvents.values()) {
          if (where?.id && ev.id !== where.id) continue;
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          return {
            ...clone(ev),
            user: { email: `${ev.userId}@t.local`, profile: { fullName: ev.userId } },
            room: null,
          };
        }
        return null;
      }),
    },
    workspaceTodo: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        workspaceTodos
          .filter((t) => !where?.tenantId || t.tenantId === where.tenantId)
          .map((t) => ({ ...clone(t), user: { email: `${t.userId}@t.local`, profile: { fullName: t.userId } } }))
      ),
    },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  return {
    store: {
      calendarEvents,
      workspaceTodos,
      employees,
      permissionOverrides,
      setAuth(u: any) {
        currentAuthUser = u;
      },
      getAuth() {
        return currentAuthUser;
      },
      reset() {
        calendarEvents.clear();
        workspaceTodos.length = 0;
        employees.clear();
        permissionOverrides.length = 0;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = store.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlement", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

import { calendarRouter } from "../routes/calendar.routes";

function asUser(userId: string, tenantId: string, roles: string[], permissions: string[] = [], deniedPermissions: string[] = []) {
  store.setAuth({ userId, id: userId, tenantId, roles, permissions, deniedPermissions, email: `${userId}@t.local` });
}

async function reqText(app: express.Express, path: string) {
  return await new Promise<{ status: number; body: string }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`);
        const body = await r.text();
        resolve({ status: r.status, body });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe("CAL-DEF-002: ICS & Google CSV Export Privacy & Authorization", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    store.reset();
    const now = Date.now();
    const iso = (offsetDays: number) => new Date(now + offsetDays * 86400000).toISOString();

    store.employees.set("emp-1", { id: "emp-1", tenantId: "t1", userId: "emp-1", departmentId: "dept-eng", status: "active" });
    store.employees.set("emp-2", { id: "emp-2", tenantId: "t1", userId: "emp-2", departmentId: "dept-sales", status: "active" });
    store.employees.set("mgr-eng", { id: "mgr-eng", tenantId: "t1", userId: "mgr-eng", departmentId: "dept-eng", status: "active" });

    store.workspaceTodos.push(
      { id: "wt-secret", tenantId: "t1", userId: "emp-1", title: "CONFIDENTIAL SALARY DISPUTE", description: "My personal note", dueDate: new Date(iso(2)) },
      { id: "wt-trash", tenantId: "t1", userId: "emp-1", title: "TRASHED TASK", description: `<!--TODO_META:${JSON.stringify({ isTrash: true })}-->`, dueDate: new Date(iso(2)) },
      { id: "wt-archived", tenantId: "t1", userId: "emp-1", title: "ARCHIVED TASK", description: `<!--TODO_META:${JSON.stringify({ isArchived: true })}-->`, dueDate: new Date(iso(2)) },
      { id: "wt-t2", tenantId: "t2", userId: "admin-t2", title: "TENANT2_SECRET_TODO", description: "", dueDate: new Date(iso(2)) }
    );

    store.calendarEvents.set("ev-team-eng", {
      id: "ev-team-eng",
      tenantId: "t1",
      userId: "emp-1",
      title: "Engineering Sprint Sync",
      description: "",
      startDate: new Date(iso(1)),
      endDate: new Date(iso(1)),
      allDay: false,
      visibility: "team",
      category: "meeting",
      status: "confirmed",
      recurringSeriesId: null,
      recurrenceRule: null,
      shares: [],
    });
    store.calendarEvents.set("ev-shared-legacy", {
      id: "ev-shared-legacy",
      tenantId: "t1",
      userId: "emp-2",
      title: "Shared Sales Demo",
      description: "[SharedWith:emp-1] Agenda notes",
      startDate: new Date(iso(2)),
      endDate: new Date(iso(2)),
      allDay: false,
      visibility: "private",
      category: "meeting",
      status: "confirmed",
      recurringSeriesId: null,
      recurrenceRule: null,
      shares: [],
    });
    store.calendarEvents.set("ev-prior-rec", {
      id: "ev-prior-rec",
      tenantId: "t1",
      userId: "emp-1",
      title: "Long Running Weekly Standup",
      description: "",
      startDate: new Date(now - 90 * 86400000),
      endDate: new Date(now - 90 * 86400000 + 3600000),
      allDay: false,
      visibility: "organization",
      category: "company",
      status: "confirmed",
      recurringSeriesId: null,
      recurrenceRule: "FREQ=WEEKLY",
      recurrenceUntil: new Date(now + 90 * 86400000),
      shares: [],
    });
  });

  it("HR Admin & Tenant Admin ICS/CSV exports never leak employees' private WorkspaceTodos or cross-tenant items", async () => {
    asUser("hr-1", "t1", ["hr_admin"]);
    const ics = await reqText(app, "/api/calendar/export/ics");
    expect(ics.status).toBe(200);
    expect(ics.body).not.toContain("CONFIDENTIAL SALARY DISPUTE");
    expect(ics.body).not.toContain("TENANT2_SECRET_TODO");

    asUser("ta-1", "t1", ["tenant_admin"]);
    const csv = await reqText(app, "/api/calendar/export/google-csv");
    expect(csv.status).toBe(200);
    expect(csv.body).not.toContain("CONFIDENTIAL SALARY DISPUTE");
    expect(csv.body).not.toContain("TENANT2_SECRET_TODO");
  });

  it("Employee export excludes trashed/archived Todos, includes shared & prior overlapping recurring masters", async () => {
    asUser("emp-1", "t1", ["employee"]);
    const ics = await reqText(app, "/api/calendar/export/ics");
    expect(ics.status).toBe(200);
    expect(ics.body).toContain("CONFIDENTIAL SALARY DISPUTE");
    expect(ics.body).not.toContain("TRASHED TASK");
    expect(ics.body).not.toContain("ARCHIVED TASK");
    expect(ics.body).toContain("Shared Sales Demo");
    expect(ics.body).toContain("Long Running Weekly Standup");
  });

  it("Manager export includes same-department team events but excludes private Todos of other employees", async () => {
    asUser("mgr-eng", "t1", ["manager"]);
    const ics = await reqText(app, "/api/calendar/export/ics");
    expect(ics.status).toBe(200);
    expect(ics.body).toContain("Engineering Sprint Sync");
    expect(ics.body).not.toContain("Shared Sales Demo");
    expect(ics.body).not.toContain("CONFIDENTIAL SALARY DISPUTE");
  });

  it("Explicit DENY on hrm.events.view blocks both ICS and CSV exports", async () => {
    asUser("emp-1", "t1", ["employee"], ["hrm.events.view"], ["hrm.events.view"]);
    const ics = await reqText(app, "/api/calendar/export/ics");
    const csv = await reqText(app, "/api/calendar/export/google-csv");
    expect(ics.status).toBe(403);
    expect(csv.status).toBe(403);
  });
});
