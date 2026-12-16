import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockDb } = vi.hoisted(() => {
  const workspaceTodos: any[] = [];
  const meetingActionItems: any[] = [];
  const meetings: any[] = [];
  const employees: any[] = [];
  const roleAssignments = new Map<string, any>();
  const permissionOverrides: any[] = [];
  let currentAuthUser: any = null;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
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
        const found = employees.find(
          (e) =>
            (!where?.tenantId || e.tenantId === where.tenantId) &&
            (!where?.userId || e.userId === where.userId)
        );
        return found ? clone(found) : null;
      }),
    },
    workspaceTodo: {
      findFirst: vi.fn(async ({ where }: any) => {
        const found = workspaceTodos.find(
          (t) => t.id === where?.id && t.tenantId === where?.tenantId
        );
        return found ? clone(found) : null;
      }),
      findMany: vi.fn(async ({ where }: any = {}) =>
        workspaceTodos
          .filter(
            (t) =>
              (!where?.tenantId || t.tenantId === where.tenantId) &&
              (!where?.userId || t.userId === where.userId)
          )
          .map(clone)
      ),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const t of workspaceTodos) {
          if (where?.id && t.id !== where.id) continue;
          if (where?.tenantId && t.tenantId !== where.tenantId) continue;
          if (where?.userId && t.userId !== where.userId) continue;
          Object.assign(t, data);
          count++;
        }
        return { count };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (let i = workspaceTodos.length - 1; i >= 0; i--) {
          const t = workspaceTodos[i];
          if (where?.id && t.id !== where.id) continue;
          if (where?.tenantId && t.tenantId !== where.tenantId) continue;
          if (where?.userId && t.userId !== where.userId) continue;
          workspaceTodos.splice(i, 1);
          count++;
        }
        return { count };
      }),
    },
    meetingActionItem: {
      findFirst: vi.fn(async ({ where }: any) => {
        const found = meetingActionItems.find(
          (a) => a.id === where?.id && a.tenantId === where?.tenantId
        );
        if (!found) return null;
        const meeting = meetings.find((m) => m.id === found.meetingId) || null;
        return { ...clone(found), meeting: meeting ? clone(meeting) : null };
      }),
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const a of meetingActionItems) {
          if (where?.id && a.id !== where.id) continue;
          if (where?.tenantId && a.tenantId !== where.tenantId) continue;
          Object.assign(a, data);
          count++;
        }
        return { count };
      }),
    },
    assetAssignment: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    documentAcknowledgement: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    approvalRequest: { findMany: vi.fn(async () => []) },
    projectTask: { findMany: vi.fn(async () => []) },
  };

  return {
    store: {
      workspaceTodos,
      meetingActionItems,
      meetings,
      employees,
      roleAssignments,
      permissionOverrides,
      setAuth(u: any) {
        currentAuthUser = u;
      },
      getAuth() {
        return currentAuthUser;
      },
      reset() {
        workspaceTodos.length = 0;
        meetingActionItems.length = 0;
        meetings.length = 0;
        employees.length = 0;
        roleAssignments.clear();
        permissionOverrides.length = 0;
      },
    },
    mockDb: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = store.getAuth();
    next();
  },
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = store.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware.js", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/calendar-audit.service.js", () => ({
  CalendarAuditService: { record: vi.fn(async () => {}) },
}));
vi.mock("../services/notification.service.js", () => ({
  NotificationService: { getUserNotifications: vi.fn(async () => ({ items: [] })) },
}));

import { hrCollaborationRouter } from "../routes/hr-collaboration.routes";
import { meCollaborationRouter } from "../routes/me-collaboration.routes";

function asUser(userId: string, tenantId: string, roles: string[], permissions: string[] = [], deniedPermissions: string[] = []) {
  store.setAuth({ userId, id: userId, tenantId, roles, permissions, deniedPermissions, email: `${userId}@test.local` });
}

async function reqJson(app: express.Express, method: string, path: string, body?: any) {
  return await new Promise<{ status: number; data: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const data = await r.json().catch(() => null);
        resolve({ status: r.status, data });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe("CAL-DEF-001: Todo & MeetingActionItem Centralized Authorization", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/hr", hrCollaborationRouter);
  app.use("/api/v1/me", meCollaborationRouter);

  beforeEach(() => {
    store.reset();
    store.employees.push(
      { id: "emp-a", tenantId: "tenant-1", userId: "user-a", status: "active" },
      { id: "emp-b", tenantId: "tenant-1", userId: "user-b", status: "active" },
      { id: "emp-hr", tenantId: "tenant-1", userId: "user-hr", status: "active" }
    );
    store.workspaceTodos.push(
      { id: "todo-b", tenantId: "tenant-1", userId: "user-b", title: "User B Private Todo", description: "Secret medical bill", completed: false },
      { id: "todo-b-tenant2", tenantId: "tenant-2", userId: "user-x", title: "Tenant 2 Todo", description: "", completed: false },
      {
        id: "todo-assigned",
        tenantId: "tenant-1",
        userId: "user-b",
        title: "Delegated Todo",
        description: "[Assignee:user-a] Please review",
        completed: false,
      }
    );
    store.meetings.push({
      id: "mtg-1",
      tenantId: "tenant-1",
      title: "Q4 Planning",
      organizerId: "emp-hr",
    });
    store.meetingActionItems.push({
      id: "mai-1",
      tenantId: "tenant-1",
      meetingId: "mtg-1",
      assigneeId: "emp-a",
      creatorId: "emp-hr",
      title: "Prepare slide deck",
      status: "open",
    });
  });

  it("Employee A cannot update or delete Employee B's personal Todo", async () => {
    asUser("user-a", "tenant-1", ["employee"]);

    const patchRes = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-b",
      completed: true,
    });
    expect(patchRes.status).toBe(403);
    expect(store.workspaceTodos.find((t) => t.id === "todo-b")?.completed).toBe(false);

    const delRes = await reqJson(app, "DELETE", "/api/v1/me/todo/items/todo-b");
    expect(delRes.status).toBe(403);
    expect(store.workspaceTodos.some((t) => t.id === "todo-b")).toBe(true);
  });

  it("Employee A can update and delete their own personal Todo or assigned Todo status", async () => {
    store.workspaceTodos.push({ id: "todo-a", tenantId: "tenant-1", userId: "user-a", title: "My task", description: "", completed: false });
    asUser("user-a", "tenant-1", ["employee"]);

    const patchOwn = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-a",
      completed: true,
    });
    expect(patchOwn.status).toBe(200);
    expect(store.workspaceTodos.find((t) => t.id === "todo-a")?.completed).toBe(true);

    const patchAssigned = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-assigned",
      completed: true,
    });
    expect(patchAssigned.status).toBe(200);
    expect(store.workspaceTodos.find((t) => t.id === "todo-assigned")?.completed).toBe(true);

    const delOwn = await reqJson(app, "DELETE", "/api/v1/me/todo/items/todo-a");
    expect(delOwn.status).toBe(200);
  });

  it("HR permission alone (e.g., hrm.todo.view / hr_admin) does NOT bypass personal Todo ownership for mutation or deletion", async () => {
    asUser("user-hr", "tenant-1", ["hr_admin"], ["hrm.todo.view", "hrm.events.manage"]);

    const hrPatch = await reqJson(app, "PATCH", "/api/v1/hr/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-b",
      completed: true,
    });
    expect(hrPatch.status).toBe(403);
    expect(store.workspaceTodos.find((t) => t.id === "todo-b")?.completed).toBe(false);

    const hrDel = await reqJson(app, "DELETE", "/api/v1/hr/todo/items/todo-b");
    expect(hrDel.status).toBe(403);
    expect(store.workspaceTodos.some((t) => t.id === "todo-b")).toBe(true);
  });

  it("Authorized assignee and authorized HR Admin can update MeetingActionItem, while another employee cannot", async () => {
    asUser("user-a", "tenant-1", ["employee"]);
    const assigneeRes = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "meeting_action",
      sourceId: "mai-1",
      completed: true,
    });
    expect(assigneeRes.status).toBe(200);

    asUser("user-b", "tenant-1", ["employee"]);
    const unauthRes = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "meeting_action",
      sourceId: "mai-1",
      completed: false,
    });
    expect(unauthRes.status).toBe(403);

    asUser("user-hr", "tenant-1", ["hr_admin"]);
    const adminRes = await reqJson(app, "PATCH", "/api/v1/hr/todo/items/status", {
      sourceDomain: "meeting_action",
      sourceId: "mai-1",
      completed: false,
    });
    expect(adminRes.status).toBe(200);
    expect(store.meetingActionItems[0].status).toBe("open");
  });

  it("Returns safe 404 on cross-tenant Todo IDs and enforces explicit DENY overrides", async () => {
    asUser("user-a", "tenant-1", ["employee"]);
    const crossTenant = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-b-tenant2",
      completed: true,
    });
    expect(crossTenant.status).toBe(404);

    store.workspaceTodos.push({ id: "todo-a2", tenantId: "tenant-1", userId: "user-a", title: "Denied test", description: "", completed: false });
    asUser("user-a", "tenant-1", ["employee"], ["hrm.todo.manage"], ["hrm.todo.manage"]);
    const denied = await reqJson(app, "PATCH", "/api/v1/me/todo/items/status", {
      sourceDomain: "workspace_todo",
      sourceId: "todo-a2",
      completed: true,
    });
    expect(denied.status).toBe(403);
    expect(denied.data.code).toBe("RBAC_EXPLICIT_DENY");
  });
});
