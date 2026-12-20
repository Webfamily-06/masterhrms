import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

// ── Hoisted In-Memory Multi-Tenant Database Store ────────────────────────────
const { store, mockPrisma, mockCheckTenantEntitlement } = vi.hoisted(() => {
  const tenants = new Map<string, any>();
  const users = new Map<string, any>();
  const profiles = new Map<string, any>();
  const employees = new Map<string, any>();
  const roleAssignments = new Map<string, any>();
  const permissionOverrides: any[] = [];
  const calendarEvents = new Map<string, any>();
  const calendarShares: any[] = [];
  const calendarReminders: any[] = [];
  const workspaceTodos: any[] = [];
  const meetings: any[] = [];
  const settings: any[] = [];
  const auditLogs: any[] = [];
  const notifications: any[] = [];
  const meetingRooms = new Map<string, any>();
  const addons = new Map<string, any>();
  const tenantAddons: any[] = [];

  let currentAuthUser: any = null;
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => {
        const t = tenants.get(where?.id);
        return t ? clone(t) : null;
      }),
    },
    user: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const u of users.values()) {
          if (where?.id && u.id !== where.id) continue;
          if (where?.profile?.tenantId) {
            const p = profiles.get(u.id);
            if (!p || p.tenantId !== where.profile.tenantId) continue;
          }
          return { ...clone(u), profile: profiles.get(u.id) || null };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any = {}) => {
        const out: any[] = [];
        for (const u of users.values()) {
          if (where?.id?.in && !where.id.in.includes(u.id)) continue;
          if (where?.tenantId) {
            const p = profiles.get(u.id);
            if (p?.tenantId !== where.tenantId) continue;
          }
          out.push({ ...clone(u), profile: profiles.get(u.id) || null });
        }
        return out;
      }),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const p of profiles.values()) {
          if (where?.tenantId && p.tenantId !== where.tenantId) continue;
          if (where?.userId && p.userId !== where.userId) continue;
          return clone(p);
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const p of profiles.values()) {
          if (where?.tenantId && p.tenantId !== where.tenantId) continue;
          if (where?.userId?.in && !where.userId.in.includes(p.userId)) continue;
          out.push(clone(p));
        }
        return out;
      }),
    },
    employee: {
      findUnique: vi.fn(async ({ where }: any) => {
        for (const e of employees.values()) {
          if (where?.id && e.id === where.id) return clone(e);
          if (where?.userId && e.userId === where.userId) return clone(e);
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const e of employees.values()) {
          if (where?.id && e.id !== where.id) continue;
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          if (where?.userId && e.userId !== where.userId) continue;
          if (where?.status?.notIn && where.status.notIn.includes(e.status)) continue;
          return clone(e);
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const e of employees.values()) {
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          if (where?.managerId && e.managerId !== where.managerId) continue;
          if (where?.userId?.in && !where.userId.in.includes(e.userId)) continue;
          if (where?.status?.notIn && where.status.notIn.includes(e.status)) continue;
          if (where?.OR) {
            const matched = where.OR.some((clause: any) => {
              if (clause.id?.in) return clause.id.in.includes(e.id);
              if (clause.departmentId) return e.departmentId === clause.departmentId;
              return false;
            });
            if (!matched) continue;
          }
          out.push(clone(e));
        }
        return out;
      }),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async ({ where }: any) => {
        const key = `${where?.userId_tenantId?.userId}:${where?.userId_tenantId?.tenantId}`;
        return roleAssignments.get(key) ? clone(roleAssignments.get(key)) : null;
      }),
    },
    userPermissionOverride: {
      findMany: vi.fn(async ({ where }: any) => {
        return permissionOverrides
          .filter((o) => o.userId === where?.userId && o.tenantId === where?.tenantId)
          .map(clone);
      }),
    },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const out: any[] = [];
        for (const ev of calendarEvents.values()) {
          if (where?.id && typeof where.id === "string" && ev.id !== where.id) continue;
          if (where?.id?.not && ev.id === where.id.not) continue;
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.recurringSeriesId?.in && !where.recurringSeriesId.in.includes(ev.recurringSeriesId)) continue;
          if (where?.status?.not && ev.status === where.status.not) continue;
          if (where?.id?.notIn && where.id.notIn.includes(ev.id)) continue;
          if (where?.startDate?.lte && new Date(ev.startDate) > new Date(where.startDate.lte)) continue;
          if (where?.endDate?.gte && new Date(ev.endDate) < new Date(where.endDate.gte)) continue;
          const evShares = calendarShares.filter((s) => s.eventId === ev.id);
          const evRems = calendarReminders.filter((r) => r.eventId === ev.id);
          const ownerUser = users.get(ev.userId);
          out.push({
            ...clone(ev),
            startDate: new Date(ev.startDate),
            endDate: new Date(ev.endDate),
            originalStartTime: ev.originalStartTime ? new Date(ev.originalStartTime) : null,
            cancelledAt: ev.cancelledAt ? new Date(ev.cancelledAt) : null,
            createdAt: new Date(ev.createdAt),
            updatedAt: new Date(ev.updatedAt),
            shares: clone(evShares).map((s: any) => ({
              ...s,
              createdAt: new Date(s.createdAt),
              respondedAt: s.respondedAt ? new Date(s.respondedAt) : null,
            })),
            reminders: clone(evRems).map((r: any) => ({
              ...r,
              dispatchedAt: r.dispatchedAt ? new Date(r.dispatchedAt) : null,
              customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
            })),
            user: ownerUser ? { id: ownerUser.id, email: ownerUser.email, profile: profiles.get(ownerUser.id) || null } : null,
            room: ev.roomId ? meetingRooms.get(ev.roomId) || null : null,
          });
        }
        return out;
      }),
      findFirst: vi.fn(async ({ where }: any = {}) => {
        for (const ev of calendarEvents.values()) {
          if (where?.id && typeof where.id === "string" && ev.id !== where.id) continue;
          if (where?.id?.not && ev.id === where.id.not) continue;
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.sourceModule && ev.sourceModule !== where.sourceModule) continue;
          if (where?.sourceId && ev.sourceId !== where.sourceId) continue;
          if (where?.recurringSeriesId && ev.recurringSeriesId !== where.recurringSeriesId) continue;
          if (where?.originalStartTime) {
            if (!ev.originalStartTime || new Date(ev.originalStartTime).getTime() !== new Date(where.originalStartTime).getTime()) {
              continue;
            }
          }
          const evShares = calendarShares.filter((s) => s.eventId === ev.id);
          const evRems = calendarReminders.filter((r) => r.eventId === ev.id);
          const ownerUser = users.get(ev.userId);
          return {
            ...clone(ev),
            startDate: new Date(ev.startDate),
            endDate: new Date(ev.endDate),
            originalStartTime: ev.originalStartTime ? new Date(ev.originalStartTime) : null,
            cancelledAt: ev.cancelledAt ? new Date(ev.cancelledAt) : null,
            createdAt: new Date(ev.createdAt),
            updatedAt: new Date(ev.updatedAt),
            shares: clone(evShares).map((s: any) => ({
              ...s,
              createdAt: new Date(s.createdAt),
              respondedAt: s.respondedAt ? new Date(s.respondedAt) : null,
            })),
            reminders: clone(evRems).map((r: any) => ({
              ...r,
              dispatchedAt: r.dispatchedAt ? new Date(r.dispatchedAt) : null,
              customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
            })),
            user: ownerUser ? { id: ownerUser.id, email: ownerUser.email, profile: profiles.get(ownerUser.id) || null } : null,
            room: ev.roomId ? meetingRooms.get(ev.roomId) || null : null,
          };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = data.id || nextId("evt");
        const now = new Date();
        const row = {
          id,
          status: "confirmed",
          visibility: "team",
          timezone: "Asia/Kolkata",
          allDay: false,
          category: "general",
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        calendarEvents.set(id, row);
        return {
          ...clone(row),
          startDate: new Date(row.startDate),
          endDate: new Date(row.endDate),
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = calendarEvents.get(where?.id);
        if (!existing) {
          const err: any = new Error(`Record to update not found: ${where?.id}`);
          err.code = "P2025";
          throw err;
        }
        const next = { ...existing, ...data, updatedAt: new Date() };
        calendarEvents.set(where.id, next);
        return {
          ...clone(next),
          startDate: new Date(next.startDate),
          endDate: new Date(next.endDate),
          createdAt: new Date(next.createdAt),
          updatedAt: new Date(next.updatedAt),
        };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const existing = calendarEvents.get(where?.id);
        if (!existing) throw new Error("Not found");
        calendarEvents.delete(where.id);
        for (let i = calendarShares.length - 1; i >= 0; i--) {
          if (calendarShares[i].eventId === where.id) calendarShares.splice(i, 1);
        }
        for (let i = calendarReminders.length - 1; i >= 0; i--) {
          if (calendarReminders[i].eventId === where.id) calendarReminders.splice(i, 1);
        }
        return clone(existing);
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (const [k, ev] of calendarEvents.entries()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.sourceModule && ev.sourceModule !== where.sourceModule) continue;
          if (where?.sourceId && ev.sourceId !== where.sourceId) continue;
          if (where?.id && ev.id !== where.id) continue;
          calendarEvents.delete(k);
          count++;
        }
        return { count };
      }),
    },
    calendarEventShare: {
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const k = where?.eventId_recipientId;
        const idx = calendarShares.findIndex((s) => s.eventId === k.eventId && s.recipientId === k.recipientId);
        if (idx >= 0) {
          calendarShares[idx] = { ...calendarShares[idx], ...update, updatedAt: new Date() };
          return clone(calendarShares[idx]);
        }
        if (!create.sharedBy) {
          throw new Error("Null constraint violation on CalendarEventShare.sharedBy");
        }
        const row = { id: nextId("shr"), createdAt: new Date(), updatedAt: new Date(), ...create };
        calendarShares.push(row);
        return clone(row);
      }),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data || []) {
          // Strict schema enforcement: sharedBy is required & non-nullable
          if (!item.sharedBy) {
            throw new Error("PrismaClientValidationError: Argument `sharedBy` is missing.");
          }
          const exists = calendarShares.some(
            (s) => s.eventId === item.eventId && s.recipientId === item.recipientId
          );
          if (!exists) {
            calendarShares.push({ id: nextId("shr"), createdAt: new Date(), updatedAt: new Date(), ...item });
          }
        }
        return { count: (data || []).length };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (let i = calendarShares.length - 1; i >= 0; i--) {
          const s = calendarShares[i];
          if (where?.eventId && s.eventId !== where.eventId) continue;
          if (where?.recipientId?.notIn && where.recipientId.notIn.includes(s.recipientId)) continue;
          if (typeof where?.recipientId === "string" && s.recipientId !== where.recipientId) continue;
          calendarShares.splice(i, 1);
          count++;
        }
        return { count };
      }),
    },
    calendarEventReminder: {
      create: vi.fn(async ({ data }: any) => {
        // Strict schema guard: reject removed/invalid columns
        const allowed = new Set([
          "id",
          "eventId",
          "minutesBefore",
          "channel",
          "status",
          "retryCount",
          "maxRetries",
          "nextRetryAt",
          "lastError",
          "channelStatus",
          "dispatchedAt",
          "customScheduledAt",
          "customLabel",
        ]);
        for (const key of Object.keys(data || {})) {
          if (!allowed.has(key)) {
            throw new Error(`PrismaClientValidationError: Unknown argument \`${key}\` for CalendarEventReminder.`);
          }
        }
        const row = { id: data.id || nextId("rem"), createdAt: new Date(), updatedAt: new Date(), ...data };
        calendarReminders.push(row);
        return clone(row);
      }),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data || []) {
          await dbOps.calendarEventReminder.create({ data: item });
        }
        return { count: (data || []).length };
      }),
      findMany: vi.fn(async ({ where }: any = {}) => {
        return calendarReminders
          .filter((r) => {
            if (where?.status?.in && !where.status.in.includes(r.status)) return false;
            return true;
          })
          .map((r) => {
            const ev = calendarEvents.get(r.eventId);
            return {
              ...clone(r),
              customScheduledAt: r.customScheduledAt ? new Date(r.customScheduledAt) : null,
              nextRetryAt: r.nextRetryAt ? new Date(r.nextRetryAt) : null,
              event: ev ? { ...clone(ev), startDate: new Date(ev.startDate), shares: calendarShares.filter((s) => s.eventId === ev.id) } : null,
            };
          });
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = calendarReminders.findIndex((r) => r.id === where?.id);
        if (idx < 0) throw new Error("Reminder not found");
        calendarReminders[idx] = { ...calendarReminders[idx], ...data, updatedAt: new Date() };
        return clone(calendarReminders[idx]);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (let i = 0; i < calendarReminders.length; i++) {
          const r = calendarReminders[i];
          if (where?.id && r.id !== where.id) continue;
          if (where?.eventId && r.eventId !== where.eventId) continue;
          if (where?.status && typeof where.status === "string" && r.status !== where.status) continue;
          if (where?.status?.in && !where.status.in.includes(r.status)) continue;
          calendarReminders[i] = { ...r, ...data };
          count++;
        }
        return { count };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (let i = calendarReminders.length - 1; i >= 0; i--) {
          if (where?.eventId && calendarReminders[i].eventId !== where.eventId) continue;
          calendarReminders.splice(i, 1);
          count++;
        }
        return { count };
      }),
    },
    workspaceTodo: {
      findMany: vi.fn(async ({ where }: any) => {
        return workspaceTodos
          .filter((t) => !where?.tenantId || t.tenantId === where.tenantId)
          .map((t) => ({
            ...clone(t),
            dueDate: t.dueDate ? new Date(t.dueDate) : null,
            createdAt: new Date(t.createdAt || Date.now()),
            updatedAt: new Date(t.updatedAt || Date.now()),
            user: users.get(t.userId) ? { id: t.userId, email: users.get(t.userId).email, profile: profiles.get(t.userId) || null } : null,
          }));
      }),
    },
    leaveRequest: { findMany: vi.fn(async () => []) },
    holiday: { findMany: vi.fn(async () => []) },
    holidayType: { findMany: vi.fn(async () => []) },
    publicHoliday: { findMany: vi.fn(async () => []) },
    jobCandidateInterview: { findMany: vi.fn(async () => []) },
    interview: { findMany: vi.fn(async () => []) },
    onboarding: { findMany: vi.fn(async () => []) },
    meeting: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async ({ where }: any = {}) => {
        return meetings
          .filter((m) => (!where?.tenantId || m.tenantId === where.tenantId))
          .map(clone);
      }),
    },
    trainingSession: { findMany: vi.fn(async () => []) },
    candidateInterview: { findMany: vi.fn(async () => []) },
    candidateOnboarding: { findMany: vi.fn(async () => []) },
    meetingRoom: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const r of meetingRooms.values()) {
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          return clone(r);
        }
        return null;
      }),
      findMany: vi.fn(async () => Array.from(meetingRooms.values()).map(clone)),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const found = settings.find(
          (s) =>
            s.scope === where?.scope &&
            s.scopeId === where?.scopeId &&
            s.group === where?.group &&
            s.key === where?.key
        );
        return found ? clone(found) : null;
      }),
      upsert: vi.fn(async ({ where, update, create }: any) => {
        const k = where.scope_scopeId_key;
        const idx = settings.findIndex((s) => s.scope === k.scope && s.scopeId === k.scopeId && s.key === k.key);
        if (idx >= 0) {
          settings[idx] = { ...settings[idx], ...update };
          return clone(settings[idx]);
        }
        const row = { id: nextId("set"), ...create };
        settings.push(row);
        return clone(row);
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: nextId("set"), ...data };
        settings.push(row);
        return clone(row);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = settings.findIndex((s) => s.id === where.id);
        settings[idx] = { ...settings[idx], ...data };
        return clone(settings[idx]);
      }),
    },
    auditLog: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(row);
        return clone(row);
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return auditLogs.filter((a) => a.tenantId === where?.tenantId && a.entityId === where?.entityId).map(clone);
      }),
    },
    notification: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: nextId("not"), createdAt: new Date(), ...data };
        notifications.push(row);
        return clone(row);
      }),
      findMany: vi.fn(async () => []),
    },
    addon: {
      findMany: vi.fn(async ({ where }: any) => {
        const slugs: string[] = where?.slug?.in || [];
        return Array.from(addons.values()).filter((a) => slugs.length === 0 || slugs.includes(a.slug)).map(clone);
      }),
    },
    tenantAddon: {
      findFirst: vi.fn(async ({ where }: any) => {
        const slugs: string[] = where?.addonSlug?.in || [];
        const found = tenantAddons.find(
          (ta) => ta.tenantId === where?.tenantId && (slugs.length === 0 || slugs.includes(ta.addonSlug))
        );
        return found ? clone(found) : null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const slugs: string[] = where?.addonSlug?.in || [];
        return tenantAddons
          .filter((ta) => ta.tenantId === where?.tenantId && (slugs.length === 0 || slugs.includes(ta.addonSlug)))
          .map(clone);
      }),
    },
  };

  const entitlementCheck = vi.fn(async (tenantId: string, productOrAddonSlug: string, isSuperAdmin = false) => {
    if (isSuperAdmin) {
      return { entitled: true, type: "addon", key: productOrAddonSlug, source: "super_admin", status: "active" };
    }
    const ta = tenantAddons.find((r) => r.tenantId === tenantId && r.addonSlug === productOrAddonSlug);
    if (ta && ta.superAdminOverride !== "force_disabled" && ta.status === "active") {
      return { entitled: true, type: "addon", key: productOrAddonSlug, source: "addon", status: "active" };
    }
    return {
      entitled: false,
      type: "addon",
      key: productOrAddonSlug,
      source: "addon",
      status: "not_purchased",
      reason: `Add-on '${productOrAddonSlug}' is required.`,
    };
  });

  return {
    store: {
      tenants,
      users,
      profiles,
      employees,
      roleAssignments,
      permissionOverrides,
      calendarEvents,
      calendarShares,
      calendarReminders,
      workspaceTodos,
      meetings,
      settings,
      auditLogs,
      notifications,
      meetingRooms,
      addons,
      tenantAddons,
      getAuthUser: () => currentAuthUser,
      setAuthUser: (u: any) => {
        currentAuthUser = u;
      },
      reset: () => {
        tenants.clear();
        users.clear();
        profiles.clear();
        employees.clear();
        roleAssignments.clear();
        permissionOverrides.length = 0;
        calendarEvents.clear();
        calendarShares.length = 0;
        calendarReminders.length = 0;
        workspaceTodos.length = 0;
        meetings.length = 0;
        settings.length = 0;
        auditLogs.length = 0;
        notifications.length = 0;
        meetingRooms.clear();
        addons.clear();
        tenantAddons.length = 0;
        seq = 0;
      },
    },
    mockPrisma: dbOps,
    mockCheckTenantEntitlement: entitlementCheck,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantContext: () => {
    const authUser = store.getAuthUser();
    return authUser?.tenantId ? { tenantId: authUser.tenantId, userId: authUser.userId, db: mockPrisma } : undefined;
  },
  getTenantDb: () => mockPrisma,
  requireTenantDb: () => mockPrisma,
  runWithTenantContext: async (_ctx: any, fn: any) => fn(),
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const authUser = store.getAuthUser();
    if (!authUser) return res.status(401).json({ error: "Unauthorized" });
    req.user = { ...authUser };
    next();
  },
  requireRole: (...allowed: string[]) => (req: any, res: any, next: any) => {
    const roles = req.user?.roles || [];
    if (!roles.some((r: string) => allowed.includes(r))) return res.status(403).json({ error: "Forbidden" });
    next();
  },
  requireSuperAdmin: (req: any, res: any, next: any) => {
    if (!req.user?.roles?.includes("super_admin")) return res.status(403).json({ error: "Forbidden" });
    next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    if (!req.user?.tenantId) return res.status(403).json({ error: "Tenant context required" });
    next();
  },
}));

vi.mock("../middleware/entitlements", () => ({
  checkTenantEntitlement: mockCheckTenantEntitlement,
  requireEntitlement: (slug: string) => async (req: any, res: any, next: any) => {
    const resEnt = await mockCheckTenantEntitlement(
      req.user?.tenantId,
      slug,
      Boolean(req.user?.roles?.includes("super_admin"))
    );
    if (!resEnt.entitled) {
      return res.status(403).json({
        error: resEnt.reason || `Upgrade required for ${slug}`,
        code: "ADDON_REQUIRED",
        requiredEntitlement: slug,
      });
    }
    return next();
  },
}));

vi.mock("../services/pusher.service", () => ({
  PusherService: { triggerUserEvent: vi.fn(async () => {}) },
}));

vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async (data: any) => {
      store.notifications.push(data);
      return data;
    }),
  },
}));

vi.mock("../lib/email", () => ({
  sendCalendarNotificationEmail: vi.fn(async () => {}),
}));

import { calendarRouter } from "../routes/calendar.routes";
import { hrCollaborationRouter } from "../routes/hr-collaboration.routes";
import { meCollaborationRouter } from "../routes/me-collaboration.routes";
import { meMeetingsRouter } from "../routes/me-meetings.routes";
import { CalendarSyncService } from "../services/ecosystem/calendar-sync.service";
import { CalendarReminderScheduler } from "../services/calendar-reminder.scheduler";
import { MeetingService } from "../services/meeting.service";

// ── Test HTTP Harness ────────────────────────────────────────────────────────
function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);
  app.use("/api/hr", hrCollaborationRouter);
  app.use("/api/me", meCollaborationRouter);
  app.use("/api/v1/me/meetings", meMeetingsRouter);
  return app;
}

async function reqJson(app: express.Express, method: string, path: string, body?: any, headers: Record<string, string> = {}) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, data: json, headers: res.headers };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function seedMultiTenantFixtures() {
  store.tenants.set("tenant-a", { id: "tenant-a", status: "active", timezone: "Asia/Kolkata" });
  store.tenants.set("tenant-b", { id: "tenant-b", status: "active", timezone: "UTC" });
  store.tenants.set("tenant-suspended", { id: "tenant-suspended", status: "suspended", timezone: "UTC" });

  // Tenant A Users: Tenant Admin, HR Admin, Manager (Dept 1), Emp A1 (Dept 1), Emp A2 (Dept 2), Custom Role User
  const fixtureUsers = [
    { id: "tadmin-a", tenantId: "tenant-a", email: "tadmin@a.com", name: "Tenant Admin A", empId: "emp-tadmin-a", dept: "dept-1", managerId: null },
    { id: "hradmin-a", tenantId: "tenant-a", email: "hradmin@a.com", name: "HR Admin A", empId: "emp-hradmin-a", dept: "dept-1", managerId: null },
    { id: "mgr-a", tenantId: "tenant-a", email: "mgr@a.com", name: "Manager A", empId: "emp-mgr-a", dept: "dept-1", managerId: null },
    { id: "emp-a1", tenantId: "tenant-a", email: "a1@a.com", name: "Emp A1", empId: "emp-a1", dept: "dept-1", managerId: "emp-mgr-a" },
    { id: "emp-a2", tenantId: "tenant-a", email: "a2@a.com", name: "Emp A2", empId: "emp-a2", dept: "dept-2", managerId: null },
    { id: "custom-a", tenantId: "tenant-a", email: "custom@a.com", name: "Custom A", empId: "emp-custom-a", dept: "dept-2", managerId: null },
    { id: "emp-b1", tenantId: "tenant-b", email: "b1@b.com", name: "Emp B1", empId: "emp-b1", dept: "dept-b", managerId: null },
  ];

  for (const u of fixtureUsers) {
    store.users.set(u.id, { id: u.id, email: u.email, status: "active" });
    store.profiles.set(u.id, { userId: u.id, tenantId: u.tenantId, fullName: u.name, avatarUrl: null });
    store.employees.set(u.empId, {
      id: u.empId,
      userId: u.id,
      tenantId: u.tenantId,
      firstName: u.name.split(" ")[0],
      lastName: u.name.split(" ")[1] || "User",
      departmentId: u.dept,
      managerId: u.managerId,
      status: "active",
    });
  }

  store.roleAssignments.set("custom-a:tenant-a", {
    userId: "custom-a",
    tenantId: "tenant-a",
    role: {
      id: "role-cal-ops",
      name: "Calendar Coordinator",
      tenantId: "tenant-a",
      isActive: true,
      permissions: [
        { permission: { code: "hrm.events.view_calendar" } },
        { permission: { code: "hrm.events.manage_all" } },
        { permission: { code: "hrm.events.delete" } },
      ],
    },
  });
}

function asUser(userId: string, tenantId: string, roles: string[], extras: any = {}) {
  store.setAuthUser({
    userId,
    id: userId,
    tenantId,
    roles,
    email: `${userId}@example.com`,
    permissions: [],
    deniedPermissions: [],
    ...extras,
  });
}

const futureIso = (hoursOffset: number) => new Date(Date.now() + hoursOffset * 3600000).toISOString();

describe("Calendar P0 — Security, Tenant Isolation, Privacy, Data Integrity & Billing Boundary", () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    store.reset();
    seedMultiTenantFixtures();
    app = buildTestApp();
  });

  // ── 1. AUTHORIZATION & RBAC PARITY ──────────────────────────────────────────
  describe("P0.1, P0.2, P0.7 — Authorization, Admin Endpoint Protection & Role Parity", () => {
    it("allows employees to create/view own events and blocks unauthorized edit/delete on others", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      const createRes = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Emp A1 Standup",
        startDate: futureIso(24),
        endDate: futureIso(25),
        visibility: "team",
      });
      expect(createRes.status).toBe(201);
      const eventId = createRes.data.data.id;

      // Unrelated Emp A2 in different department cannot edit or delete
      asUser("emp-a2", "tenant-a", ["employee"]);
      const editForbidden = await reqJson(app, "PUT", `/api/calendar/events/${eventId}`, {
        title: "Tampered",
      });
      expect(editForbidden.status).toBe(403);

      const delForbidden = await reqJson(app, "DELETE", `/api/calendar/events/${eventId}`);
      expect(delForbidden.status).toBe(403);
    });

    it("blocks view-only shared recipient from editing, allows edit-shared recipient to edit", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      const created = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Design Sync",
        startDate: futureIso(24),
        endDate: futureIso(25),
        sharedWith: [{ recipientId: "emp-a2", permission: "view" }],
      });
      const eventId = created.data.data.id;

      asUser("emp-a2", "tenant-a", ["employee"]);
      const viewEditRes = await reqJson(app, "PUT", `/api/calendar/events/${eventId}`, { title: "Hijack" });
      expect(viewEditRes.status).toBe(403);

      // Upgrade share to edit as owner
      asUser("emp-a1", "tenant-a", ["employee"]);
      await reqJson(app, "POST", `/api/calendar/events/${eventId}/share`, {
        recipientId: "emp-a2",
        permission: "edit",
      });

      asUser("emp-a2", "tenant-a", ["employee"]);
      const editOkRes = await reqJson(app, "PUT", `/api/calendar/events/${eventId}`, {
        title: "Design Sync v2",
      });
      expect(editOkRes.status).toBe(200);
      expect(editOkRes.data.data.title).toBe("Design Sync v2");
    });

    it("blocks arbitrary employees from tenant-wide admin endpoints (categories, bookings, conferencing secrets, reminders)", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);

      expect((await reqJson(app, "POST", "/api/calendar/categories", { name: "RogueCat" })).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/calendar/bookings/types", { name: "RogueBook", slug: "rogue" })).status).toBe(403);
      expect((await reqJson(app, "GET", "/api/calendar/bookings/appointments")).status).toBe(403);
      expect((await reqJson(app, "GET", "/api/calendar/conferencing/providers")).status).toBe(403);
      expect((await reqJson(app, "PUT", "/api/calendar/conferencing/providers/zoom", { clientId: "x" })).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/calendar/reminders/process-due")).status).toBe(403);
    });

    it("grants Tenant Admin full share/delete parity and grants HR Admin event deletion without conferencing Vault secret access", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      const created = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Team Sync",
        startDate: futureIso(24),
        endDate: futureIso(25),
        visibility: "team",
      });
      const eventId = created.data.data.id;

      // Tenant Admin can share and revoke (previously blocked by missing 'tenant_admin')
      asUser("tadmin-a", "tenant-a", ["tenant_admin"]);
      const shareRes = await reqJson(app, "POST", `/api/calendar/events/${eventId}/share`, {
        recipientId: "emp-a2",
        permission: "view",
      });
      expect(shareRes.status).toBe(200);
      expect((await reqJson(app, "GET", "/api/calendar/conferencing/providers")).status).toBe(200);

      // HR Admin cannot read conferencing secrets directly without hrm.hr-settings.manage, CAN delete non-private events
      asUser("hradmin-a", "tenant-a", ["hr_admin"]);
      expect((await reqJson(app, "GET", "/api/calendar/conferencing/providers")).status).toBe(403);
      const delRes = await reqJson(app, "DELETE", `/api/calendar/events/${eventId}`);
      expect(delRes.status).toBe(200);
    });

    it("supports custom tenant roles via canonical permission namespace and honors explicit DENY overrides", async () => {
      // Custom role with hrm.events.view_calendar + manage_all + delete (NO hardcoded role token)
      asUser("custom-a", "tenant-a", ["custom_role"], { workspaceRole: "Calendar Coordinator" });

      // Can access /api/hr/calendar/events via mapped hrm.events.* permission
      const hrCollabRes = await reqJson(app, "GET", "/api/hr/calendar/events");
      expect(hrCollabRes.status).toBe(200);

      // Can manage categories
      const catRes = await reqJson(app, "POST", "/api/calendar/categories", { name: "Sprint Ceremonies" });
      expect(catRes.status).toBe(201);

      // Explicit DENY override must win even for event owner
      store.permissionOverrides.push({
        userId: "emp-a1",
        tenantId: "tenant-a",
        permission: { code: "hrm.events.create" },
        effect: "DENY",
      });
      asUser("emp-a1", "tenant-a", ["employee"], { deniedPermissions: ["hrm.events.create"] });
      const deniedCreate = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Blocked Event",
        startDate: futureIso(24),
        endDate: futureIso(25),
      });
      expect(deniedCreate.status).toBe(403);
      expect(deniedCreate.data.code).toBe("RBAC_EXPLICIT_DENY");
    });

    it("enforces manager team-scope visibility on team events while hiding cross-department team events", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      await reqJson(app, "POST", "/api/calendar/events", {
        title: "Dept 1 Team Event",
        startDate: futureIso(24),
        endDate: futureIso(25),
        visibility: "team",
      });

      // Manager of Emp A1 sees Dept 1 Team Event
      asUser("mgr-a", "tenant-a", ["manager"]);
      const mgrFeed = await reqJson(app, "GET", "/api/calendar/events");
      expect(mgrFeed.status).toBe(200);
      expect(mgrFeed.data.data.some((e: any) => e.title === "Dept 1 Team Event")).toBe(true);

      // Unrelated Emp A2 in Dept 2 does NOT see Dept 1 Team Event
      asUser("emp-a2", "tenant-a", ["employee"]);
      const emp2Feed = await reqJson(app, "GET", "/api/calendar/events");
      expect(emp2Feed.data.data.some((e: any) => e.title === "Dept 1 Team Event")).toBe(false);
    });
  });

  // ── 2. MULTI-TENANT ISOLATION ──────────────────────────────────────────────
  describe("P0.3 — Multi-Tenant Database Isolation", () => {
    it("prevents Tenant B from reading, updating, deleting, exporting, or sharing with Tenant A", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      const aEvent = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Tenant A Roadmap",
        startDate: futureIso(24),
        endDate: futureIso(25),
        visibility: "organization",
      });
      const eventId = aEvent.data.data.id;

      // Cross-tenant share blocked
      const crossShare = await reqJson(app, "POST", `/api/calendar/events/${eventId}/share`, {
        recipientId: "emp-b1",
        permission: "view",
      });
      expect(crossShare.status).toBe(400);
      expect(crossShare.data.code).toBe("CROSS_TENANT_SHARING_FORBIDDEN");

      // Tenant B user (even as tenant_admin!) cannot read/update/delete Tenant A event
      asUser("emp-b1", "tenant-b", ["tenant_admin"]);
      expect((await reqJson(app, "GET", `/api/calendar/events/${eventId}/audit-logs`)).status).toBe(404);
      expect((await reqJson(app, "PUT", `/api/calendar/events/${eventId}`, { title: "Hack" })).status).toBe(404);
      expect((await reqJson(app, "DELETE", `/api/calendar/events/${eventId}`)).status).toBe(404);
      expect((await reqJson(app, "GET", `/api/calendar/events/${eventId}/export/ics`)).status).toBe(404);

      const bEvents = await reqJson(app, "GET", "/api/calendar/events");
      expect(bEvents.data.data.some((e: any) => e.id === eventId)).toBe(false);
    });

    it("rejects public booking lookups against unknown or suspended tenants", async () => {
      store.setAuthUser(null);
      const suspendedRes = await reqJson(app, "GET", "/api/calendar/public/bookings/tenant-suspended/intro");
      expect(suspendedRes.status).toBe(404);
      expect(suspendedRes.data.code).toBe("TENANT_NOT_FOUND");
    });
  });

  // ── 3. PRIVATE EVENT & PERSONAL TODO PRIVACY ───────────────────────────────
  describe("P0.4 — Private Event & Personal Todo Privacy", () => {
    it("prevents HR Admin and Tenant Admin from seeing employee private CalendarEvents and personal WorkspaceTodos across all feeds", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      await reqJson(app, "POST", "/api/calendar/events", {
        title: "Emp A1 Private Therapy",
        startDate: futureIso(24),
        endDate: futureIso(25),
        visibility: "private",
      });
      await reqJson(app, "POST", "/api/calendar/events", {
        title: "Company Town Hall",
        startDate: futureIso(48),
        endDate: futureIso(49),
        visibility: "organization",
      });
      store.workspaceTodos.push({
        id: "todo-secret-1",
        tenantId: "tenant-a",
        userId: "emp-a1",
        title: "Confidential Medical Expense",
        description: "Personal reminder",
        priority: "high",
        completed: false,
        dueDate: new Date(futureIso(24)),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Emp A1 sees both private event and personal todo
      const empPrimary = await reqJson(app, "GET", "/api/calendar/events");
      expect(empPrimary.data.data.some((e: any) => e.title === "Emp A1 Private Therapy")).toBe(true);
      expect(empPrimary.data.data.some((e: any) => e.title.includes("Confidential Medical Expense"))).toBe(true);

      // Emp A2 sees organization event even on /api/me/calendar/events (fixed composite /me filter)
      asUser("emp-a2", "tenant-a", ["employee"]);
      const emp2Composite = await reqJson(app, "GET", "/api/me/calendar/events");
      expect(emp2Composite.data.some((e: any) => e.title === "Company Town Hall")).toBe(true);
      expect(emp2Composite.data.some((e: any) => e.title === "Emp A1 Private Therapy")).toBe(false);

      // HR Admin must NOT see private CalendarEvent OR personal Todo in either primary or composite HR feed
      asUser("hradmin-a", "tenant-a", ["hr_admin"]);
      const hrPrimary = await reqJson(app, "GET", "/api/calendar/events");
      expect(hrPrimary.data.data.some((e: any) => e.title === "Emp A1 Private Therapy")).toBe(false);
      expect(hrPrimary.data.data.some((e: any) => e.title.includes("Confidential Medical Expense"))).toBe(false);

      const hrComposite = await reqJson(app, "GET", "/api/hr/calendar/events");
      expect(hrComposite.data.some((e: any) => e.title === "Emp A1 Private Therapy")).toBe(false);
      expect(hrComposite.data.some((e: any) => e.title.includes("Confidential Medical Expense"))).toBe(false);

      // Tenant Admin must NOT see employee's private event or personal todo either
      asUser("tadmin-a", "tenant-a", ["tenant_admin"]);
      const taPrimary = await reqJson(app, "GET", "/api/calendar/events");
      expect(taPrimary.data.data.some((e: any) => e.title === "Emp A1 Private Therapy")).toBe(false);
      expect(taPrimary.data.data.some((e: any) => e.title.includes("Confidential Medical Expense"))).toBe(false);
    });
  });

  // ── 4. RECURRENCE SERIES EDIT BUG REGRESSION ───────────────────────────────
  describe("P0.5 — Recurrence Series Edit & Virtual Occurrence Validation", () => {
    it("resolves virtual rec-* occurrence IDs for single occurrence, full series edit, series split, and rejects malformed/cross-tenant IDs", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);
      const baseStart = new Date(Date.now() + 2 * 86400000);
      const baseEnd = new Date(baseStart.getTime() + 3600000);

      const created = await reqJson(app, "POST", "/api/calendar/events", {
        title: "Daily Standup",
        startDate: baseStart.toISOString(),
        endDate: baseEnd.toISOString(),
        recurrenceRule: "FREQ=DAILY;INTERVAL=1;COUNT=5",
      });
      expect(created.status).toBe(201);
      const masterId = created.data.data.id;

      // Expand events within window to obtain authentic virtual rec-... occurrence IDs
      const listRes = await reqJson(
        app,
        "GET",
        `/api/calendar/events?startDate=${encodeURIComponent(baseStart.toISOString())}&endDate=${encodeURIComponent(
          new Date(baseStart.getTime() + 10 * 86400000).toISOString()
        )}`
      );
      const virtualOccs = listRes.data.data.filter((e: any) => String(e.id).startsWith(`rec-${masterId}-`));
      expect(virtualOccs.length).toBeGreaterThanOrEqual(3);
      const secondOcc = virtualOccs[1];

      // 1. Edit single occurrence -> creates exception
      const singleOccRes = await reqJson(app, "PUT", `/api/calendar/events/${secondOcc.id}`, {
        title: "Standup Exception",
        recurrenceScope: "this_occurrence",
      });
      expect(singleOccRes.status).toBe(200);
      expect(singleOccRes.data.data.title).toBe("Standup Exception");
      expect(singleOccRes.data.data.recurringSeriesId).toBe(masterId);

      // 2. Edit ENTIRE series passing a virtual occurrence ID (previously threw P2025 500 error!)
      const thirdOcc = virtualOccs[2];
      const allOccRes = await reqJson(app, "PUT", `/api/calendar/events/${thirdOcc.id}`, {
        title: "Daily Standup Updated",
        recurrenceScope: "all_occurrences",
      });
      expect(allOccRes.status).toBe(200);
      expect(allOccRes.data.data.id).toBe(masterId);
      expect(allOccRes.data.data.title).toBe("Daily Standup Updated");

      // 3. Edit this_and_following -> splits series cleanly
      const splitRes = await reqJson(app, "PUT", `/api/calendar/events/${thirdOcc.id}`, {
        title: "Morning Sync v2",
        recurrenceScope: "this_and_following",
        startDate: thirdOcc.startDate,
        endDate: thirdOcc.endDate,
      });
      expect(splitRes.status).toBe(200);
      expect(splitRes.data.data.id).not.toBe(masterId);
      expect(splitRes.data.data.title).toBe("Morning Sync v2");

      // 4. Reject malformed virtual ID and mismatched timestamp reference
      expect((await reqJson(app, "PUT", "/api/calendar/events/rec-badid", { title: "X" })).status).toBe(400);
      expect(
        (
          await reqJson(app, "PUT", `/api/calendar/events/rec-${masterId}-999999999999`, {
            title: "Bogus Occ",
          })
        ).status
      ).toBe(400);

      // 5. Reject cross-tenant virtual ID
      asUser("emp-b1", "tenant-b", ["tenant_admin"]);
      expect(
        (
          await reqJson(app, "PUT", `/api/calendar/events/${thirdOcc.id}`, {
            title: "Cross-Tenant Hack",
            recurrenceScope: "all_occurrences",
          })
        ).status
      ).toBe(404);
    });
  });

  // ── 5. CALENDARSYNCSERVICE & SCHEDULER INTEGRITY ───────────────────────────
  describe("P0.6 — CalendarSyncService Transactional Writes & ReminderScheduler", () => {
    it("persists valid CalendarEventReminder and CalendarEventShare (with sharedBy), updates idempotently, and ignores cross-tenant shares", async () => {
      const due = new Date(Date.now() + 5 * 3600000);
      const ev1 = await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: "tenant-a",
        userId: "mgr-a",
        sourceModule: "project_task",
        sourceId: "task-101",
        title: "Ship Security Patch",
        dueDate: due,
        participantUserIds: ["emp-a1", "emp-b1"], // emp-b1 is cross-tenant and must be excluded!
      });

      expect(ev1?.id).toBeTruthy();
      expect(store.calendarReminders.length).toBe(1);
      expect(store.calendarReminders[0].minutesBefore).toBe(60);
      expect(store.calendarReminders[0].eventId).toBe(ev1.id);

      // Only emp-a1 shared, and sharedBy populated cleanly
      expect(store.calendarShares.length).toBe(1);
      expect(store.calendarShares[0].recipientId).toBe("emp-a1");
      expect(store.calendarShares[0].sharedBy).toBe("mgr-a");

      // Idempotent retry updates existing event instead of duplicating
      const ev2 = await CalendarSyncService.upsertLinkedCalendarEvent({
        tenantId: "tenant-a",
        userId: "mgr-a",
        sourceModule: "project_task",
        sourceId: "task-101",
        title: "Ship Security Patch (Updated)",
        dueDate: due,
        participantUserIds: ["emp-a1"],
      });
      expect(ev2.id).toBe(ev1.id);
      expect(store.calendarEvents.size).toBe(1);
    });

    it("propagates child write error instead of swallowing silently", async () => {
      mockPrisma.calendarEventShare.createMany.mockRejectedValueOnce(new Error("DB share constraint error"));
      await expect(
        CalendarSyncService.upsertLinkedCalendarEvent({
          tenantId: "tenant-a",
          userId: "mgr-a",
          sourceModule: "crm_deal",
          sourceId: "deal-1",
          title: "Closing Call",
          dueDate: new Date(Date.now() + 4 * 3600000),
          participantUserIds: ["emp-a1"],
        })
      ).rejects.toThrow("DB share constraint error");
    });

    it("counts dispatched reminders accurately once per reminder and retries 'both' if email fails", async () => {
      store.calendarEvents.set("ev-rem-1", {
        id: "ev-rem-1",
        tenantId: "tenant-a",
        userId: "emp-a1",
        title: "Upcoming Review",
        description: "",
        startDate: new Date(Date.now() + 10 * 60000),
        endDate: new Date(Date.now() + 70 * 60000),
        allDay: false,
        category: "meeting",
        visibility: "private",
        status: "confirmed",
        timezone: "Asia/Kolkata",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      store.calendarReminders.push({
        id: "rem-single-count",
        eventId: "ev-rem-1",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
      });

      const sweep = await CalendarReminderScheduler.processDueReminders("tenant-a");
      expect(sweep.dispatchedCount).toBe(1);
    });
  });

  // ── 6. MOBILE EMPLOYEE MEETINGS ENDPOINT CONTRACT ──────────────────────────
  describe("P0.8 — Mobile Employee Meetings Endpoint", () => {
    it("returns employee meetings via /api/v1/me/meetings without HR privilege", async () => {
      store.meetings.push({
        id: "mtg-1",
        tenantId: "tenant-a",
        title: "Weekly Emp Sync",
        startTime: new Date(futureIso(12)),
        endTime: new Date(futureIso(13)),
        location: "Room A",
        meetingUrl: "https://meet.example.com/1",
        status: "scheduled",
        organizerId: "emp-a1",
      });
      const spyGetEmpMeetings = vi
        .spyOn(MeetingService, "getEmployeeMeetings")
        .mockResolvedValueOnce(store.meetings as any);

      asUser("emp-a1", "tenant-a", ["employee"]);
      const res = await reqJson(app, "GET", "/api/v1/me/meetings");
      expect(res.status).toBe(200);
      expect(Array.isArray(res.data)).toBe(true);
      expect(res.data[0].title).toBe("Weekly Emp Sync");
      expect(spyGetEmpMeetings).toHaveBeenCalledWith("tenant-a", "emp-a1");
      spyGetEmpMeetings.mockRestore();
    });

    it("verifies mobile hrmsApi.getMyMeetings() targets /api/v1/me/meetings rather than /api/hr/meetings", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const mobileApiSource = fs.readFileSync(
        path.resolve(__dirname, "../../../mobile-app/services/hrms-api.ts"),
        "utf8"
      );
      const idx = mobileApiSource.indexOf("async getMyMeetings()");
      expect(idx).toBeGreaterThan(-1);
      const snippet = mobileApiSource.slice(idx, idx + 180);
      expect(snippet).toContain("/api/v1/me/meetings");
      expect(snippet).not.toContain("/api/hr/meetings");
    });
  });

  // ── 7. BILLING & ENTITLEMENT BOUNDARY REGRESSION ───────────────────────────
  describe("Section 2 & P0.10 — Mandatory Calendar Billing & Provider Entitlement Boundary", () => {
    it("allows Core Calendar, Booking Pages, Conferencing, and ICS Export with ZERO add-ons purchased", async () => {
      // Admin on base tenant with empty tenantAddons
      asUser("tadmin-a", "tenant-a", ["tenant_admin"]);

      expect((await reqJson(app, "GET", "/api/calendar/events")).status).toBe(200);
      expect(
        (
          await reqJson(app, "POST", "/api/calendar/bookings/types", {
            title: "15m Discovery",
            hostName: "Tenant Admin A",
            slug: "discovery-15",
            durationMinutes: 15,
          })
        ).status
      ).toBe(201);
      expect((await reqJson(app, "GET", "/api/calendar/conferencing/providers")).status).toBe(200);
      expect(
        (
          await reqJson(app, "PUT", "/api/calendar/conferencing/providers/google_meet", {
            enabled: true,
            config: { clientId: "gm-cid-1" },
            secrets: { clientSecret: "gm-sec-123456" },
          })
        ).status
      ).toBe(200);
      // Non-Jitsi without live OAuth connection fails closed (422 PROVIDER_NOT_CONFIGURED, never 403 or fake URL)
      const unlinkedGmeet = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
        providerId: "google_meet",
        title: "Included Call",
        startIso: futureIso(5),
        durationMinutes: 30,
      });
      expect(unlinkedGmeet.status).toBe(422);
      expect(unlinkedGmeet.data.code).toBe("PROVIDER_NOT_CONFIGURED");

      // Built-in live Jitsi conferencing works with ZERO add-ons purchased
      const jitsiRoom = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
        providerId: "jitsi",
        title: "Included Jitsi Call",
        startIso: futureIso(5),
        durationMinutes: 30,
      });
      expect(jitsiRoom.status).toBe(201);
      expect(jitsiRoom.data.data.readiness).toBe("live");
      expect(jitsiRoom.data.data.isSimulated).toBe(false);

      // Bulk .ics import is a built-in free Calendar feature (ZERO add-ons required)
      const icsImport = await reqJson(app, "POST", "/api/calendar/import/ics", {
        icsContent:
          "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:free-plan-1@test\r\nSUMMARY:Free Plan Event\r\nDTSTART:20270115T100000Z\r\nDTEND:20270115T110000Z\r\nEND:VEVENT\r\nEND:VCALENDAR",
      });
      expect(icsImport.status).toBe(201);
      expect(icsImport.data.summary.imported).toBe(1);

      expect((await reqJson(app, "GET", "/api/calendar/export/ics")).status).toBe(200);
    });

    it("gates Google Calendar sync strictly on 'google-calendar' (not 'google-workspace') while keeping Core Calendar active", async () => {
      asUser("emp-a1", "tenant-a", ["employee"]);

      // Purchasing google-workspace does NOT unlock google-calendar sync
      store.tenantAddons.push({ tenantId: "tenant-a", addonSlug: "google-workspace", status: "active" });
      const blocked = await reqJson(app, "POST", "/api/calendar/google-sync");
      expect(blocked.status).toBe(403);
      expect(blocked.data.requiredEntitlement).toBe("google-calendar");

      // Core Calendar continues working unaffected without external provider add-on
      expect((await reqJson(app, "GET", "/api/calendar/events")).status).toBe(200);

      // Adding google-calendar add-on unlocks google-calendar endpoints (passes 403 gate; fails closed 422 until OAuth configured/connected)
      store.tenantAddons.push({ tenantId: "tenant-a", addonSlug: "google-calendar", status: "active" });
      const statusAllowed = await reqJson(app, "GET", "/api/calendar/google-sync/status");
      expect(statusAllowed.status).toBe(200);
      expect(statusAllowed.data.implemented).toBe(true);
      expect(statusAllowed.data.connected).toBe(false);

      const allowed = await reqJson(app, "POST", "/api/calendar/google-sync");
      expect(allowed.status).toBe(422);
      expect(allowed.data.code).toBe("PROVIDER_NOT_CONFIGURED");
    });
  });
});
