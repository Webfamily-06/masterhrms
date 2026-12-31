import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";

// ── Hoisted stateful mock DB & socket/auth controls ─────────────────────────
const {
  state,
  mockPrisma,
  mockSocketEmissions,
  mockBroadcastToTenant,
  mockGetIO,
} = vi.hoisted(() => {
  const socketEmissions: Array<{ room: string; event: string; payload: any }> = [];
  const broadcastCalls: Array<{ tenantId: string; event: string; payload: any }> = [];

  const st = {
    ioActive: true,
    user: {
      userId: "user-emp-1",
      id: "user-emp-1",
      email: "emp@tenant-a.com",
      tenantId: "tenant-a",
      roles: ["employee"],
      permissions: ["ess.view"],
      workspaceRole: "Employee",
    } as any,
    settings: [] as any[],
    notifications: [] as any[],
    globalNotifications: [] as any[],
    globalRecipients: [] as any[],
    globalDeliveries: [] as any[],
    tenants: [] as any[],
    tenantSubscriptions: [] as any[],
    userRoles: [] as any[],
    wsAssignments: [] as any[],
    employees: [] as any[],
    sosAlerts: [] as any[],
    outboxEvents: [] as any[],
    executeRawCalls: [] as any[],
  };

  function matchWhere(row: any, where: any): boolean {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === "OR" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (k === "AND" && Array.isArray(cond)) {
        if (!cond.every((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      const val = row[k];
      if (cond === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof cond === "object" && !(cond instanceof Date)) {
        const c = cond as any;
        if ("in" in c) {
          if (!c.in.includes(val)) return false;
        }
        if ("notIn" in c) {
          if (c.notIn.includes(val)) return false;
        }
        if ("not" in c) {
          if (c.not === null) {
            if (val === null || val === undefined) return false;
          } else if (val === c.not) {
            return false;
          }
        }
        if ("gte" in c) {
          if (new Date(val).getTime() < new Date(c.gte).getTime()) return false;
        }
        if ("gt" in c) {
          if (new Date(val).getTime() <= new Date(c.gt).getTime()) return false;
        }
        if ("lte" in c) {
          if (new Date(val).getTime() > new Date(c.lte).getTime()) return false;
        }
        if ("equals" in c) {
          if (val !== c.equals) return false;
        }
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => (typeof fn === "function" ? fn(dbOps) : Promise.all(fn))),
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...values: any[]) => {
      st.executeRawCalls.push({ sql: strings.join("?"), values });
      return 1;
    }),

    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        return st.settings.find((r) => matchWhere(r, where)) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return st.settings.filter((r) => matchWhere(r, where));
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: `set-${st.settings.length + 1}`,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        st.settings.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = st.settings.findIndex((r) => r.id === where.id);
        if (idx === -1) throw new Error("Setting not found");
        const next = {
          ...st.settings[idx],
          ...data,
          version:
            typeof data.version === "object" && data.version?.increment
              ? (st.settings[idx].version || 1) + data.version.increment
              : data.version ?? st.settings[idx].version,
          updatedAt: data.updatedAt || new Date(),
        };
        st.settings[idx] = next;
        return next;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const keySpec = where.scope_scopeId_key || where;
        const idx = st.settings.findIndex(
          (r) =>
            r.scope === keySpec.scope &&
            r.scopeId === keySpec.scopeId &&
            r.key === keySpec.key
        );
        if (idx >= 0) {
          st.settings[idx] = {
            ...st.settings[idx],
            ...update,
            updatedAt: update.updatedAt || new Date(),
          };
          return st.settings[idx];
        }
        const row = {
          id: `set-${st.settings.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        st.settings.push(row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = st.settings.length;
        st.settings = st.settings.filter((r) => !matchWhere(r, where));
        return { count: before - st.settings.length };
      }),
    },

    notification: {
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: data.id || `notif-${st.notifications.length + 1}`,
          readAt: null,
          createdAt: new Date(),
          ...data,
        };
        st.notifications.push(row);
        return row;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return st.notifications.filter((r) => matchWhere(r, where));
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return st.notifications.find((r) => matchWhere(r, where)) || null;
      }),
      count: vi.fn(async ({ where }: any) => {
        return st.notifications.filter((r) => matchWhere(r, where)).length;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of st.notifications) {
          if (matchWhere(r, where)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const before = st.notifications.length;
        st.notifications = st.notifications.filter((r) => !matchWhere(r, where));
        return { count: before - st.notifications.length };
      }),
    },

    globalNotification: {
      findUnique: vi.fn(async ({ where }: any) => {
        return st.globalNotifications.find((r) => r.id === where.id) || null;
      }),
      findMany: vi.fn(async ({ where }: any = {}) => {
        return st.globalNotifications.filter((r) => matchWhere(r, where));
      }),
      groupBy: vi.fn(async () => {
        const counts = new Map<string, number>();
        for (const g of st.globalNotifications) {
          counts.set(g.status, (counts.get(g.status) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([status, c]) => ({
          status,
          _count: { _all: c },
        }));
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = st.globalNotifications.findIndex((r) => r.id === where.id);
        if (idx === -1) throw new Error("GlobalNotification not found");
        st.globalNotifications[idx] = {
          ...st.globalNotifications[idx],
          ...data,
          updatedAt: new Date(),
        };
        return st.globalNotifications[idx];
      }),
    },

    globalNotificationAudience: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async () => ({ count: 0 })),
    },

    globalNotificationRecipient: {
      findMany: vi.fn(async ({ where, include }: any = {}) => {
        const matched = st.globalRecipients.filter((r) => {
          const { notification: notifCond, ...rest } = where || {};
          if (!matchWhere(r, rest)) return false;
          if (notifCond) {
            const notif = st.globalNotifications.find((n) => n.id === r.notificationId);
            if (!notif || !matchWhere(notif, notifCond)) return false;
          }
          return true;
        });
        if (include?.notification || where?.notification) {
          return matched.map((r) => ({
            ...r,
            notification: st.globalNotifications.find((n) => n.id === r.notificationId) || null,
          }));
        }
        return matched.map((r) => ({
          ...r,
          notification: st.globalNotifications.find((n) => n.id === r.notificationId) || null,
        }));
      }),
      findFirst: vi.fn(async ({ where, include }: any = {}) => {
        const rec = st.globalRecipients.find((r) => matchWhere(r, where)) || null;
        if (!rec) return null;
        if (include?.notification) {
          return {
            ...rec,
            notification: st.globalNotifications.find((n) => n.id === rec.notificationId) || null,
          };
        }
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = st.globalRecipients.findIndex((r) => r.id === where.id);
        if (idx === -1) throw new Error("Recipient not found");
        st.globalRecipients[idx] = { ...st.globalRecipients[idx], ...data };
        return st.globalRecipients[idx];
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of st.globalRecipients) {
          if (matchWhere(r, where)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      }),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          st.globalRecipients.push({
            id: `rec-${st.globalRecipients.length + 1}`,
            readAt: null,
            acknowledgedAt: null,
            dismissedAt: null,
            deletedAt: null,
            popupShownCount: 0,
            lastPopupShownAt: null,
            ...item,
          });
        }
        return { count: data.length };
      }),
    },

    globalNotificationDelivery: {
      findMany: vi.fn(async ({ where, include }: any = {}) => {
        const matched = st.globalDeliveries.filter((d) => matchWhere(d, where));
        return matched.map((d) => ({
          ...d,
          ...(include?.recipient
            ? { recipient: st.globalRecipients.find((r) => r.id === d.recipientId) || null }
            : {}),
        }));
      }),
      groupBy: vi.fn(async ({ where }: any = {}) => {
        const matched = st.globalDeliveries.filter((d) => matchWhere(d, where));
        const counts = new Map<string, number>();
        for (const d of matched) {
          counts.set(d.status, (counts.get(d.status) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([status, c]) => ({
          status,
          _count: { _all: c },
        }));
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = st.globalDeliveries.findIndex((d) => d.id === where.id);
        if (idx === -1) throw new Error("Delivery not found");
        st.globalDeliveries[idx] = { ...st.globalDeliveries[idx], ...data };
        return st.globalDeliveries[idx];
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const d of st.globalDeliveries) {
          if (matchWhere(d, where)) {
            Object.assign(d, data);
            count++;
          }
        }
        return { count };
      }),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          st.globalDeliveries.push({
            id: `del-${st.globalDeliveries.length + 1}`,
            attempts: 0,
            deliveredAt: null,
            ...item,
          });
        }
        return { count: data.length };
      }),
    },

    tenant: {
      count: vi.fn(async () => st.tenants.length),
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.tenants.filter((t) => matchWhere(t, where))
      ),
      findFirst: vi.fn(async ({ where }: any = {}) =>
        st.tenants.find((t) => matchWhere(t, where)) || null
      ),
      findUnique: vi.fn(async ({ where }: any) =>
        st.tenants.find((t) => t.id === where.id) || null
      ),
    },

    tenantSubscription: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.tenantSubscriptions.filter((s) => matchWhere(s, where))
      ),
      findUnique: vi.fn(async ({ where }: any) =>
        st.tenantSubscriptions.find((s) => s.tenantId === where.tenantId) || null
      ),
    },

    userRole: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.userRoles.filter((ur) => matchWhere(ur, where))
      ),
    },

    userRoleAssignment: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.wsAssignments.filter((a) => matchWhere(a, where))
      ),
    },

    employee: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.employees.filter((e) => matchWhere(e, where))
      ),
      findFirst: vi.fn(async ({ where }: any = {}) =>
        st.employees.find((e) => matchWhere(e, where)) || null
      ),
    },

    sosAlert: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        st.sosAlerts.filter((a) => matchWhere(a, where))
      ),
      findFirst: vi.fn(async ({ where }: any = {}) =>
        st.sosAlerts.find((a) => matchWhere(a, where)) || null
      ),
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: `sos-${st.sosAlerts.length + 1}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          resolvedAt: null,
          resolvedById: null,
          resolutionNotes: null,
          ...data,
        };
        st.sosAlerts.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = st.sosAlerts.findIndex((a) => a.id === where.id);
        if (idx === -1) throw new Error("SOS not found");
        st.sosAlerts[idx] = { ...st.sosAlerts[idx], ...data, updatedAt: new Date() };
        return st.sosAlerts[idx];
      }),
    },

    product: { findMany: vi.fn(async () => []) },
    sale: { count: vi.fn(async () => 0) },
    purchase: { count: vi.fn(async () => 0) },
    productBatch: { findMany: vi.fn(async () => []) },
    cmsPage: { findFirst: vi.fn(async () => null) },
    outboxEvent: {
      findUnique: vi.fn(async ({ where }: any) =>
        st.outboxEvents.find((e) => e.eventId === where.eventId) || null
      ),
      create: vi.fn(async ({ data }: any) => {
        st.outboxEvents.push(data);
        return data;
      }),
    },
  };

  const getIOMock = vi.fn(() => {
    if (!st.ioActive) return null;
    return {
      to: (room: string) => ({
        emit: (event: string, payload: any) => {
          socketEmissions.push({ room, event, payload });
        },
      }),
      emit: (event: string, payload: any) => {
        socketEmissions.push({ room: "*", event, payload });
      },
    };
  });

  const broadcastMock = vi.fn((tenantId: string, event: string, payload: any) => {
    broadcastCalls.push({ tenantId, event, payload });
  });

  return {
    state: st,
    mockPrisma: dbOps,
    mockSocketEmissions: socketEmissions,
    mockBroadcastToTenant: broadcastMock,
    mockGetIO: getIOMock,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantContext: () => ({ tenantId: state.user?.tenantId || "tenant-a", db: mockPrisma }),
  getTenantDb: () => mockPrisma,
}));

vi.mock("../socket", () => ({
  getIO: mockGetIO,
  broadcastToTenant: mockBroadcastToTenant,
  broadcastToAll: vi.fn(),
  broadcastToPlatform: vi.fn(),
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.user;
    req.tenantId = state.user?.tenantId;
    next();
  },
  requireSuperAdmin: (req: any, res: any, next: any) => {
    if (req.user?.roles?.includes("super_admin")) return next();
    return res.status(403).json({ error: "Super Admin required" });
  },
  invalidateAuthCache: vi.fn(),
  isDeviceUidRevoked: vi.fn(async () => false),
  markDeviceUidRevokedInCache: vi.fn(async () => {}),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "tenant-a";
    next();
  },
}));

vi.mock("../services/vapid.service", () => ({
  VapidService: {
    getVapidKeys: vi.fn(() => ({
      publicKey: "test-vapid-pub",
      privateKey: "test-vapid-priv",
      subject: "mailto:alerts@masterhrms.com",
    })),
    sendNotification: vi.fn(async () => ({ success: true })),
  },
}));

vi.mock("../services/email-outbox.service", () => ({
  EmailOutboxService: {
    queueEmail: vi.fn(async (opts: any) => ({
      queued: true,
      eventId: `outbox-${opts.idempotencyKey || "1"}`,
    })),
  },
}));

vi.mock("../services/security/ssrf-guard.service", () => ({
  SsrfGuardError: class SsrfGuardError extends Error {
    code = "SSRF_BLOCKED";
  },
  SsrfGuardService: {
    assertSafeOutboundUrl: vi.fn(async (url: string) => ({ url })),
  },
}));

// Imports under test (after mocks)
import { NotificationPreferenceService, isWithinQuietHours } from "../services/notification-preference.service";
import { GlobalNotificationQueueService } from "../services/global-notifications/global-notification-queue.service";
import { GlobalNotificationService } from "../services/global-notifications/global-notification.service";
import { AudienceResolverService } from "../services/global-notifications/audience-resolver.service";
import { NotificationService } from "../services/notification.service";
import { NativePushStore } from "../services/native-push.store";
import { PushSubscriptionStore } from "../services/push-subscription.store";
import { NativePushDispatcher } from "../services/native-push-dispatcher.service";
import { PusherService } from "../services/pusher.service";
import {
  dispatchSlackNotification,
  dispatchTelegramNotification,
  getAlertHistory,
  updateAlertConfig,
} from "../services/alert-notification.service";
import { platformGlobalNotificationsRouter } from "../routes/global-notifications.routes";
import { platformBroadcastsRouter } from "../routes/super-broadcasts.routes";
import { pushRouter } from "../routes/push.routes";
import { pusherRouter } from "../routes/pusher.routes";
import { fieldOperationsRouter } from "../routes/field-operations.routes";
import { VapidService } from "../services/vapid.service";

describe("Phase 1 — Module 7: Shared Notification Foundation (Server)", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    state.ioActive = true;
    state.settings = [];
    state.notifications = [];
    state.globalNotifications = [];
    state.globalRecipients = [];
    state.globalDeliveries = [];
    state.tenants = [{ id: "tenant-a", name: "Acme Corp" }];
    state.tenantSubscriptions = [{ tenantId: "tenant-a", status: "active", planId: "plan-pro" }];
    state.userRoles = [];
    state.wsAssignments = [];
    state.employees = [];
    state.sosAlerts = [];
    state.outboxEvents = [];
    state.executeRawCalls = [];
    mockSocketEmissions.length = 0;
    mockBroadcastToTenant.mockClear();
    NativePushStore.clearMemoryCache();
    PushSubscriptionStore.clearMemoryCache();
    PusherService.resetInstance();
    process.env = { ...originalEnv, NODE_ENV: "test" };
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // ── 1. P0-NOTIF-001: Honest Delivery Status Tracking & KPI Separation ─────
  describe("P0-NOTIF-001: Honest Delivery Status Tracking & KPI Separation", () => {
    it("marks in_app & in_app_popup as queued (deliveredAt: null) until client confirmation, email as provider_queued, push as provider_accepted", async () => {
      process.env.SMTP_HOST = "smtp.example.com";
      process.env.SMTP_USER = "mailer@example.com";

      const notif = {
        id: "gn-1",
        title: "Policy Update",
        shortDescription: "Read new handbook",
        message: "Please review our updated handbook.",
        category: "policy_updates",
        priority: "normal",
        status: "processing",
        actionUrl: "/me/notifications",
        displayConfigJson: { requireAcknowledgement: false, allowDismiss: true, contentVersion: 1 },
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      };
      const rec = {
        id: "rec-1",
        notificationId: "gn-1",
        tenantId: "tenant-a",
        userId: "user-1",
        userName: "Asha",
        userEmail: "asha@acme.com",
        inAppNotificationId: null,
        deliveryStatus: "queued",
        readAt: null,
        acknowledgedAt: null,
        dismissedAt: null,
        deletedAt: null,
        popupShownCount: 0,
      };
      state.globalNotifications.push(notif);
      state.globalRecipients.push(rec);

      const dInApp = { id: "d-inapp", notificationId: "gn-1", recipientId: "rec-1", tenantId: "tenant-a", userId: "user-1", channel: "in_app", status: "queued", attempts: 0, recipient: rec };
      const dPopup = { id: "d-popup", notificationId: "gn-1", recipientId: "rec-1", tenantId: "tenant-a", userId: "user-1", channel: "in_app_popup", status: "queued", attempts: 0, recipient: rec };
      const dEmail = { id: "d-email", notificationId: "gn-1", recipientId: "rec-1", tenantId: "tenant-a", userId: "user-1", channel: "email", status: "queued", attempts: 0, recipient: rec };
      const dWebPush = { id: "d-webpush", notificationId: "gn-1", recipientId: "rec-1", tenantId: "tenant-a", userId: "user-1", channel: "web_push", status: "queued", attempts: 0, recipient: rec };
      state.globalDeliveries.push(dInApp, dPopup, dEmail, dWebPush);

      await PushSubscriptionStore.saveSubscription({
        tenantId: "tenant-a",
        userId: "user-1",
        deviceId: "web-dev-1",
        subscription: { endpoint: "https://push.example/sub1", keys: { p256dh: "p1", auth: "a1" } },
      });

      const rInApp = await GlobalNotificationQueueService.executeSingleDelivery(notif, dInApp, "Acme");
      const rPopup = await GlobalNotificationQueueService.executeSingleDelivery(notif, dPopup, "Acme");
      const rEmail = await GlobalNotificationQueueService.executeSingleDelivery(notif, dEmail, "Acme");
      const rWebPush = await GlobalNotificationQueueService.executeSingleDelivery(notif, dWebPush, "Acme");

      expect(rInApp).toBe("queued");
      expect(rPopup).toBe("queued");
      expect(rEmail).toBe("provider_queued");
      expect(rWebPush).toBe("provider_accepted");

      expect(state.globalDeliveries.find((d) => d.id === "d-inapp")!.status).toBe("queued");
      expect(state.globalDeliveries.find((d) => d.id === "d-inapp")!.deliveredAt).toBeNull();
      expect(state.globalDeliveries.find((d) => d.id === "d-popup")!.status).toBe("queued");
      expect(state.globalDeliveries.find((d) => d.id === "d-popup")!.deliveredAt).toBeNull();
      expect(state.globalDeliveries.find((d) => d.id === "d-email")!.status).toBe("provider_queued");
      expect(state.globalDeliveries.find((d) => d.id === "d-email")!.deliveredAt).toBeNull();
      expect(state.globalDeliveries.find((d) => d.id === "d-webpush")!.status).toBe("provider_accepted");
      expect(state.globalDeliveries.find((d) => d.id === "d-webpush")!.deliveredAt).toBeNull();

      // KPI Overview must separate deliveredCount (0) from acceptedCount (1) and queuedCount (3)!
      const overview = await GlobalNotificationService.getDashboardOverview();
      expect(overview.kpis.successfullyDelivered).toBe(0);
      expect(overview.kpis.deliveredCount).toBe(0);
      expect(overview.kpis.acceptedCount).toBe(1);
      expect(overview.kpis.queuedCount).toBe(3);

      // Client confirms popup display -> in_app_popup transitions to confirmed "delivered"
      await GlobalNotificationService.markPopupShown("gn-1", "user-1", "tenant-a");
      expect(state.globalDeliveries.find((d) => d.id === "d-popup")!.status).toBe("delivered");
      expect(state.globalDeliveries.find((d) => d.id === "d-popup")!.deliveredAt).toBeInstanceOf(Date);

      const overviewAfter = await GlobalNotificationService.getDashboardOverview();
      expect(overviewAfter.kpis.successfullyDelivered).toBe(1);
      expect(overviewAfter.kpis.acceptedCount).toBe(1);
    });

    it("logs status='failed' on non-2xx Slack & Telegram webhook HTTP responses", async () => {
      globalThis.fetch = vi.fn(async () => new Response("invalid_token", { status: 500 })) as any;

      await updateAlertConfig("tenant-alerts", {
        slack: {
          enabled: true,
          webhookUrl: "https://hooks.slack.com/services/T1/B1/REALTOKEN123",
          channelName: "#alerts",
          highValueThreshold: 1000,
          alertOnLowStock: true,
          alertOnRegisterClose: true,
        },
        telegram: {
          enabled: true,
          botToken: "123456789:ABCDEF1234567890abcdef",
          chatId: "99999",
          highValueThreshold: 1000,
          alertOnLowStock: true,
        },
      });

      await dispatchSlackNotification("tenant-alerts", "Test Slack");
      await dispatchTelegramNotification("tenant-alerts", "Test Telegram");

      const logs = getAlertHistory("tenant-alerts");
      expect(logs.length).toBe(2);
      expect(logs.find((l) => l.channel === "Slack")?.status).toBe("failed");
      expect(logs.find((l) => l.channel === "Telegram")?.status).toBe("failed");
    });
  });

  // ── 2. GAP-M003, GAP-M004, GAP-M022, P2-NOTIF-011 ─────────────────────────
  describe("GAP-M003, GAP-M004, GAP-M022 & P2-NOTIF-011: Live Alerts Lifecycle & Counter Hygiene", () => {
    it("GAP-M003: hides mandatory acknowledgement banner once acknowledged and exposes dismissible accurately", async () => {
      const notif = {
        id: "gn-mandatory",
        title: "Security Notice",
        shortDescription: "Acknowledge policy",
        message: "Must acknowledge.",
        category: "security_alerts",
        priority: "critical",
        status: "active",
        displayConfigJson: {
          showOnDashboard: true,
          requireAcknowledgement: true,
          allowDismiss: true,
          contentVersion: 2,
        },
        channelsJson: { inApp: true },
        createdAt: new Date(),
        publishedAt: new Date(),
        updatedAt: new Date(),
        expiresAt: null,
        scheduledAt: null,
      };
      const rec = {
        id: "rec-mand",
        notificationId: "gn-mandatory",
        userId: "user-1",
        tenantId: "tenant-a",
        readAt: null,
        acknowledgedAt: null as Date | null,
        dismissedAt: null as Date | null,
        deletedAt: null,
        popupShownCount: 0,
      };
      state.globalNotifications.push(notif);
      state.globalRecipients.push(rec);

      const beforeAck = await GlobalNotificationService.getActivePopupsForUser("user-1", "tenant-a");
      expect(beforeAck.banners).toHaveLength(1);
      expect(beforeAck.banners[0].dismissible).toBe(false);
      expect(beforeAck.banners[0].contentVersion).toBe(2);

      // Acknowledge it
      rec.acknowledgedAt = new Date();
      const afterAck = await GlobalNotificationService.getActivePopupsForUser("user-1", "tenant-a");
      expect(afterAck.banners).toHaveLength(0);
    });

    it("GAP-M004: refreshCampaignAggregates updates counters via $executeRaw WITHOUT touching updated_at", async () => {
      state.globalNotifications.push({
        id: "gn-counter",
        status: "active",
        expiresAt: null,
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      });
      state.globalRecipients.push({
        id: "r1",
        notificationId: "gn-counter",
        tenantId: "tenant-a",
        readAt: new Date(),
        acknowledgedAt: null,
        deliveryStatus: "delivered",
      });
      state.globalDeliveries.push({
        id: "d1",
        notificationId: "gn-counter",
        status: "delivered",
      });

      await GlobalNotificationQueueService.refreshCampaignAggregates("gn-counter");

      expect(state.executeRawCalls.length).toBe(1);
      expect(state.executeRawCalls[0].sql).toContain('UPDATE "global_notifications"');
      expect(state.executeRawCalls[0].sql).not.toContain("updated_at");
      expect(mockPrisma.globalNotification.update).not.toHaveBeenCalled();
    });

    it("GAP-M022: persists legacy broadcast dismissal per user and filters it out of GET /api/platform/broadcasts/active", async () => {
      // Seed one active legacy broadcast
      state.settings.push({
        id: "set-legacy-list",
        scope: "PLATFORM",
        scopeId: null,
        group: "broadcasts",
        key: "platform_broadcasts",
        valueJson: [
          {
            id: "legacy-b-1",
            title: "Legacy Maintenance",
            message: "Legacy alert body",
            severity: "info",
            category: "announcement",
            audienceType: "all",
            targetRoles: "all",
            displayMode: "banner",
            sendPush: false,
            startsAt: new Date(Date.now() - 60_000).toISOString(),
            endsAt: new Date(Date.now() + 3_600_000).toISOString(),
            dismissible: true,
            status: "active",
            createdBy: "super-1",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/platform/notifications", platformGlobalNotificationsRouter);
      app.use("/api/platform/broadcasts", platformBroadcastsRouter);

      state.user = {
        userId: "user-legacy-1",
        id: "user-legacy-1",
        tenantId: "tenant-a",
        roles: ["employee"],
      };

      const beforeRes = await request(app).get("/api/platform/broadcasts/active");
      expect(beforeRes.status).toBe(200);
      expect(beforeRes.body.broadcasts.map((b: any) => b.id)).toContain("legacy-b-1");

      // Dismiss via /api/platform/notifications/:id/dismiss fallback
      const dismissRes = await request(app).post("/api/platform/notifications/legacy-b-1/dismiss");
      expect(dismissRes.status).toBe(200);
      expect(dismissRes.body.data.legacyBroadcastDismissed).toBe(true);

      const afterRes = await request(app).get("/api/platform/broadcasts/active");
      expect(afterRes.status).toBe(200);
      expect(afterRes.body.broadcasts.map((b: any) => b.id)).not.toContain("legacy-b-1");
    });

    it("P2-NOTIF-011: blocks invalid campaign status transitions (published -> draft) on updateNotification", async () => {
      state.globalNotifications.push({
        id: "gn-pub-1",
        title: "Published Notice",
        message: "Body",
        status: "published",
        displayConfigJson: { contentVersion: 1 },
        updatedAt: new Date(),
      });

      await expect(
        GlobalNotificationService.updateNotification("gn-pub-1", { status: "draft" })
      ).rejects.toThrow(/Invalid campaign status transition/i);
    });
  });

  // ── 3. P0-NOTIF-005: Unified Zod Preferences & Quiet Hours Enforcement ────
  describe("P0-NOTIF-005: Unified Notification Preferences & Quiet Hours", () => {
    it("rejects mass-assignment fields and invalid HH:MM formats via strict Zod validation", async () => {
      await expect(
        NotificationPreferenceService.updatePreferences("tenant-a", "user-1", {
          isAdmin: true,
        } as any)
      ).rejects.toThrow(/Invalid notification preference/i);

      await expect(
        NotificationPreferenceService.updatePreferences("tenant-a", "user-1", {
          quietHours: { enabled: true, start: "25:99", end: "07:00" },
        })
      ).rejects.toThrow(/HH:MM/i);
    });

    it("mirrors updates to USER settings, enforces channel/category/quiet-hours suppression, and bypasses for mandatory/critical/security/sos", async () => {
      await NotificationPreferenceService.updatePreferences("tenant-a", "user-1", {
        channels: { push: false, email: true, inApp: true },
        quietHours: { enabled: true, start: "22:00", end: "07:00", timezone: "UTC" },
        categories: { wishes: false },
      });

      // Mirrored into USER settings
      const pushUserSetting = state.settings.find(
        (s) => s.scope === "USER" && s.scopeId === "user-1" && s.key === "user.notifications_push"
      );
      expect(pushUserSetting?.valueJson).toBe(false);

      // Push disabled -> suppressed
      const pushDecision = await NotificationPreferenceService.shouldDeliver({
        tenantId: "tenant-a",
        userId: "user-1",
        channel: "mobile_push",
        category: "general_announcement",
        priority: "normal",
        now: new Date("2026-06-01T12:00:00Z"),
      });
      expect(pushDecision.allowed).toBe(false);

      // Category opted out -> suppressed
      const wishDecision = await NotificationPreferenceService.shouldDeliver({
        tenantId: "tenant-a",
        userId: "user-1",
        channel: "email",
        category: "wishes",
        priority: "normal",
        now: new Date("2026-06-01T12:00:00Z"),
      });
      expect(wishDecision.allowed).toBe(false);

      // Quiet hours overnight window (23:30 UTC inside 22:00-07:00) -> email suppressed
      expect(
        isWithinQuietHours(
          { enabled: true, start: "22:00", end: "07:00", timezone: "UTC" },
          new Date("2026-06-01T23:30:00Z")
        )
      ).toBe(true);
      const quietEmail = await NotificationPreferenceService.shouldDeliver({
        tenantId: "tenant-a",
        userId: "user-1",
        channel: "email",
        category: "general_announcement",
        priority: "normal",
        now: new Date("2026-06-01T23:30:00Z"),
      });
      expect(quietEmail.allowed).toBe(false);
      expect(quietEmail.reason).toBe("quiet_hours_active");

      // Mandatory / critical / security / sos bypass quiet hours & opt-out!
      for (const override of [
        { isMandatory: true, priority: "normal", category: "wishes" },
        { isMandatory: false, priority: "critical", category: "general" },
        { isMandatory: false, priority: "normal", category: "security" },
        { isMandatory: false, priority: "normal", category: "sos" },
      ]) {
        const res = await NotificationPreferenceService.shouldDeliver({
          tenantId: "tenant-a",
          userId: "user-1",
          channel: "mobile_push",
          ...override,
          now: new Date("2026-06-01T23:30:00Z"),
        });
        expect(res.allowed).toBe(true);
      }

      // Queue records skipped_preferences when suppressed
      const notif = {
        id: "gn-pref",
        title: "Birthday",
        message: "Happy Birthday",
        category: "wishes",
        priority: "normal",
        displayConfigJson: { requireAcknowledgement: false },
      };
      const rec = { id: "rec-pref", userId: "user-1", tenantId: "tenant-a", userEmail: "a@b.com" };
      const del = {
        id: "del-pref",
        notificationId: "gn-pref",
        recipientId: "rec-pref",
        tenantId: "tenant-a",
        userId: "user-1",
        channel: "email",
        status: "queued",
        attempts: 0,
        recipient: rec,
      };
      state.globalDeliveries.push(del);
      const outcome = await GlobalNotificationQueueService.executeSingleDelivery(notif, del, "Acme");
      expect(outcome).toBe("skipped_preferences");
      expect(state.globalDeliveries.find((d) => d.id === "del-pref")!.status).toBe("skipped_preferences");
    });
  });

  // ── 4. P0-NOTIF-007: Cross-User Push Eviction, DB-Authoritative Cache & Web deviceId Revoke
  describe("P0-NOTIF-007: Shared Device Push Token Eviction & DB-Authoritative Cache", () => {
    it("evicts native push token across users/tenants on shared device re-login and honors DB truth on cache sync", async () => {
      const sharedToken = "ExponentPushToken[shared-device-xyz]";
      await NativePushStore.saveDeviceToken({
        tenantId: "tenant-a",
        userId: "user-a",
        token: sharedToken,
        deviceId: "device-shared",
        platform: "ios",
      });

      expect(await NativePushStore.getActiveDeviceTokens("tenant-a", "user-a")).toHaveLength(1);

      // User B signs into same device under Tenant B
      await NativePushStore.saveDeviceToken({
        tenantId: "tenant-b",
        userId: "user-b",
        token: sharedToken,
        deviceId: "device-shared",
        platform: "ios",
      });

      expect(await NativePushStore.getActiveDeviceTokens("tenant-a", "user-a")).toHaveLength(0);
      expect(await NativePushStore.getActiveDeviceTokens("tenant-b", "user-b")).toHaveLength(1);

      // Simulate external DB revocation on another serverless instance -> DB truth replaces memory!
      state.settings = state.settings.filter((s) => s.group !== "native_push");
      NativePushStore.clearMemoryCache();
      expect(await NativePushStore.getActiveDeviceTokens("tenant-b", "user-b")).toHaveLength(0);
    });

    it("evicts web push endpoint across users and revokes DB row by deviceId", async () => {
      const sharedEndpoint = "https://fcm.googleapis.com/fcm/send/shared-browser-sub";
      await PushSubscriptionStore.saveSubscription({
        tenantId: "tenant-a",
        userId: "user-a",
        deviceId: "browser-dev-99",
        subscription: { endpoint: sharedEndpoint, keys: { p256dh: "k1", auth: "a1" } },
      });

      // Re-register under user-b -> user-a evicted
      await PushSubscriptionStore.saveSubscription({
        tenantId: "tenant-b",
        userId: "user-b",
        deviceId: "browser-dev-99",
        subscription: { endpoint: sharedEndpoint, keys: { p256dh: "k1", auth: "a1" } },
      });
      expect(await PushSubscriptionStore.getActiveSubscriptions("tenant-a", "user-a")).toHaveLength(0);
      expect(await PushSubscriptionStore.getActiveSubscriptions("tenant-b", "user-b")).toHaveLength(1);

      // Revoke by deviceId (not endpoint!) removes DB row cleanly
      await PushSubscriptionStore.revokeDeviceSubscription("tenant-b", "user-b", "browser-dev-99");
      PushSubscriptionStore.clearMemoryCache();
      expect(await PushSubscriptionStore.getActiveSubscriptions("tenant-b", "user-b")).toHaveLength(0);
    });
  });

  // ── 5. P1-NOTIF-002, P1-NOTIF-004, P1-NOTIF-009 ───────────────────────────
  describe("P1-NOTIF-002, P1-NOTIF-004 & P1-NOTIF-009: NotificationService Guards, clearAll Protection & Sync", () => {
    it("skips missing/system userId, honors top-level idempotencyKey, never leaks tenant:notification, and syncs lifecycle events", async () => {
      const pusherSpy = vi
        .spyOn(PusherService, "triggerUserEvent")
        .mockResolvedValue({ success: true, delivered: true });

      // Missing userId -> returns null without crashing or writing "system"
      const skipped = await NotificationService.createNotification({
        tenantId: "tenant-a",
        title: "Orphan",
        message: "No target",
      });
      expect(skipped).toBeNull();
      expect(state.notifications).toHaveLength(0);

      // Top-level idempotencyKey deduplicates & stores metadataJson.idempotencyKey
      const first = await NotificationService.createNotification({
        tenantId: "tenant-a",
        userId: "user-1",
        title: "Payroll Ready",
        message: "Slip generated",
        type: "PAYROLL",
        idempotencyKey: "slip-2026-06-u1",
      });
      const second = await NotificationService.createNotification({
        tenantId: "tenant-a",
        userId: "user-1",
        title: "Payroll Ready",
        message: "Slip generated",
        type: "PAYROLL",
        idempotencyKey: "slip-2026-06-u1",
      });
      expect(first.id).toBe(second.id);
      expect(first.metadataJson.idempotencyKey).toBe("slip-2026-06-u1");
      expect(state.notifications).toHaveLength(1);

      // Zero leaky tenant:notification broadcasts!
      expect(mockSocketEmissions.some((e) => e.event === "tenant:notification")).toBe(false);
      expect(
        mockSocketEmissions.some((e) => e.room === "user:user-1" && e.event === "notification:new")
      ).toBe(true);

      // Lifecycle cross-device sync (Socket.IO + Pusher)
      await NotificationService.markAsRead("tenant-a", first.id, "user-1");
      expect(
        mockSocketEmissions.some((e) => e.room === "user:user-1" && e.event === "notification:read")
      ).toBe(true);
      expect(pusherSpy).toHaveBeenCalledWith(
        "tenant-a",
        "user-1",
        "notification:read",
        expect.objectContaining({ notificationId: first.id })
      );

      // P1-NOTIF-004: clearAll must NOT delete unacknowledged mandatory broadcasts!
      const mandatoryNotif = {
        id: "gn-mand-clear",
        displayConfigJson: { requireAcknowledgement: true },
      };
      const mandatoryInApp = {
        id: "inapp-mand-1",
        tenantId: "tenant-a",
        userId: "user-1",
        title: "Mandatory Security Ack",
        body: "Ack required",
        module: "SECURITY",
        readAt: null,
      };
      state.globalNotifications.push(mandatoryNotif);
      state.notifications.push(mandatoryInApp);
      state.globalRecipients.push({
        id: "rec-mand-clear",
        notificationId: "gn-mand-clear",
        inAppNotificationId: "inapp-mand-1",
        tenantId: "tenant-a",
        userId: "user-1",
        acknowledgedAt: null,
        deletedAt: null,
      });

      await NotificationService.clearAll("tenant-a", "user-1");

      // Normal notification deleted, mandatory unacknowledged notification preserved!
      expect(state.notifications.map((n) => n.id)).toEqual(["inapp-mand-1"]);
      expect(state.globalRecipients.find((r) => r.id === "rec-mand-clear")?.deletedAt).toBeNull();
    });
  });

  // ── 6. P1-NOTIF-003: Multi-Role Audience Resolution, Exclusions & /retail-alerts RBAC
  describe("P1-NOTIF-003: AudienceResolver Multi-Role / Active Filtering & /retail-alerts 403", () => {
    it("retains ALL workspace roles per user, excludes terminated employees & suspended tenants", async () => {
      state.tenants = [
        { id: "tenant-active", name: "Active Org" },
        { id: "tenant-suspended", name: "Suspended Org" },
      ];
      state.tenantSubscriptions = [
        { tenantId: "tenant-active", status: "active", planId: "p1" },
        { tenantId: "tenant-suspended", status: "suspended", planId: "p1" },
      ];
      state.userRoles = [
        {
          userId: "u-multi",
          tenantId: "tenant-active",
          role: "employee",
          user: { id: "u-multi", email: "multi@active.com", profile: { fullName: "Multi Role" } },
        },
        {
          userId: "u-exited",
          tenantId: "tenant-active",
          role: "employee",
          user: { id: "u-exited", email: "exited@active.com", profile: { fullName: "Exited User" } },
        },
        {
          userId: "u-susp",
          tenantId: "tenant-suspended",
          role: "employee",
          user: { id: "u-susp", email: "u@susp.com", profile: { fullName: "Suspended User" } },
        },
      ];
      state.wsAssignments = [
        { userId: "u-multi", tenantId: "tenant-active", roleId: "ws-hr", role: { id: "ws-hr", name: "HR Manager" } },
        { userId: "u-multi", tenantId: "tenant-active", roleId: "ws-payroll", role: { id: "ws-payroll", name: "Payroll Admin" } },
      ];
      state.employees = [
        { userId: "u-multi", tenantId: "tenant-active", firstName: "Multi", lastName: "Role", status: "active" },
        { userId: "u-exited", tenantId: "tenant-active", firstName: "Exited", lastName: "User", status: "terminated" },
      ];

      // Target by FIRST workspace role (previously overwritten by second!)
      const byFirstRole = await AudienceResolverService.resolveRecipients({
        mode: "role_based",
        workspaceRoleIds: ["ws-hr"],
      });
      expect(byFirstRole.map((r) => r.userId)).toEqual(["u-multi"]);
      expect(byFirstRole[0].roles).toContain("HR Manager");
      expect(byFirstRole[0].roles).toContain("Payroll Admin");

      // Global all users excludes terminated employee & suspended tenant
      const allActive = await AudienceResolverService.resolveRecipients({
        mode: "global_all_users",
      });
      expect(allActive.map((r) => r.userId)).toEqual(["u-multi"]);
    });

    it("returns 403 for ESS employee and 200 for HR/Ops on GET /api/v1/platform/notifications/retail-alerts", async () => {
      const app = express();
      app.use("/api/v1/platform/notifications", platformGlobalNotificationsRouter);

      state.user = {
        userId: "emp-1",
        tenantId: "tenant-a",
        roles: ["employee"],
        permissions: ["ess.view"],
        workspaceRole: "Employee",
      };
      const essRes = await request(app).get("/api/v1/platform/notifications/retail-alerts");
      expect(essRes.status).toBe(403);

      state.user = {
        userId: "hr-1",
        tenantId: "tenant-a",
        roles: ["hr_admin"],
        permissions: ["hrm.manage"],
        workspaceRole: "HR Admin",
      };
      const hrRes = await request(app).get("/api/v1/platform/notifications/retail-alerts");
      expect(hrRes.status).toBe(200);
      expect(hrRes.body.success).toBe(true);
    });
  });

  // ── 7. P1-NOTIF-006: push.routes.ts URL Sanitization ──────────────────────
  describe("P1-NOTIF-006: push.routes.ts Test Push actionUrl Sanitization", () => {
    it("sanitizes dangerous schemes and /hr/* or /super/* URLs for non-HR employees", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/notifications/push", pushRouter);

      state.user = {
        userId: "emp-push-1",
        id: "emp-push-1",
        tenantId: "tenant-a",
        roles: ["employee"],
        permissions: [],
      };
      await PushSubscriptionStore.saveSubscription({
        tenantId: "tenant-a",
        userId: "emp-push-1",
        subscription: { endpoint: "https://push.example/e1", keys: { p256dh: "p", auth: "a" } },
      });

      const sendSpy = vi.mocked(VapidService.sendNotification);
      for (const badUrl of ["javascript:alert(1)", "//evil.com", "/hr/payroll", "/super/audit"]) {
        sendSpy.mockClear();
        const res = await request(app)
          .post("/api/notifications/push/test")
          .send({ target: "web", actionUrl: badUrl });
        expect(res.status).toBe(200);
        const sentPayload = sendSpy.mock.calls[0]?.[1] as any;
        expect(sentPayload.actionUrl).toBe("/me/notifications");
        expect(sentPayload.linkTo).toBe("/me/notifications");
      }
    });
  });

  // ── 8. P1-NOTIF-008: Expo 100-Chunking, 429 Retry & Awaited Cleanup ───────
  describe("P1-NOTIF-008: NativePushDispatcher Expo 100-Batching, Retry & Awaited markExpired", () => {
    it("chunks 250 Expo tokens into 3 batches (100/100/50), retries HTTP 429, and awaits markExpired cleanup", async () => {
      const tokens = Array.from({ length: 250 }, (_, i) => ({
        id: `t-${i}`,
        tenantId: "tenant-a",
        userId: `u-${i}`,
        token: `ExponentPushToken[tok-${i}]`,
        platform: "android" as const,
        tokenType: "expo" as const,
        deviceId: `dev-${i}`,
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        status: "active" as const,
      }));

      const batchSizes: number[] = [];
      let firstCall = true;
      const markExpiredSpy = vi.spyOn(NativePushStore, "markExpired").mockResolvedValue();

      globalThis.fetch = vi.fn(async (_url: any, init: any) => {
        const body = JSON.parse(String(init?.body || "[]"));
        if (firstCall) {
          firstCall = false;
          return new Response("rate_limited", { status: 429 });
        }
        batchSizes.push(body.length);
        return new Response(
          JSON.stringify({
            data: body.map((_m: any, idx: number) =>
              batchSizes.length === 1 && idx === 0
                ? { status: "error", message: "Not registered", details: { error: "DeviceNotRegistered" } }
                : { status: "ok", id: `ticket-${batchSizes.length}-${idx}` }
            ),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const res = await NativePushDispatcher.dispatch(tokens, {
        id: "n-batch",
        tenantId: "tenant-a",
        title: "Batch Test",
        body: "Hello",
      });

      expect(batchSizes).toEqual([100, 100, 50]);
      expect(res.sent).toBe(249);
      expect(res.failed).toBe(1);
      expect(markExpiredSpy).toHaveBeenCalledTimes(1);
      expect(markExpiredSpy).toHaveBeenCalledWith("u-0", "ExponentPushToken[tok-0]");
    });
  });

  // ── 9. GAP-M024: SOS Pusher, Critical Notification, Full Employee Lookup & Ack/Reopen
  describe("GAP-M024: Field Operations SOS End-to-End Parity", () => {
    it("triggers Pusher & critical SOS notifications on POST /sos, resolves employeeName on GET /sos, and supports acknowledge/resolve/reopen on PATCH", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/field-ops", fieldOperationsRouter);

      const pusherTenantSpy = vi
        .spyOn(PusherService, "triggerTenantEvent")
        .mockResolvedValue({ success: true, delivered: true });
      vi.spyOn(PusherService, "triggerUserEvent").mockResolvedValue({
        success: true,
        delivered: true,
      });

      state.employees.push({
        id: "emp-field-77",
        userId: "user-field-77",
        tenantId: "tenant-a",
        firstName: "Vikram",
        lastName: "Field",
        phone: "+919876543210",
        status: "active",
      });
      state.userRoles.push({
        userId: "user-hr-mgr",
        tenantId: "tenant-a",
        role: "hr",
      });

      state.user = {
        userId: "user-field-77",
        id: "user-field-77",
        tenantId: "tenant-a",
        roles: ["employee"],
      };

      const createRes = await request(app).post("/api/v1/field-ops/sos").send({
        latitude: 12.9716,
        longitude: 77.5946,
        address: "MG Road, Bengaluru",
        message: "Need immediate help",
      });
      expect(createRes.status).toBe(201);
      const alertId = createRes.body.alert.id;
      expect(createRes.body.alert.employeeName).toBe("Vikram Field");

      expect(pusherTenantSpy).toHaveBeenCalledWith(
        "tenant-a",
        "field:sos:triggered",
        expect.objectContaining({ alert: expect.objectContaining({ id: alertId }) })
      );
      expect(
        state.notifications.some(
          (n) =>
            n.userId === "user-hr-mgr" &&
            n.metadataJson?.category === "sos" &&
            n.metadataJson?.priority === "critical"
        )
      ).toBe(true);

      // Manager fetches GET /sos and updates lifecycle: acknowledged -> resolved -> open (reopen)
      state.user = {
        userId: "user-hr-mgr",
        id: "user-hr-mgr",
        tenantId: "tenant-a",
        roles: ["hr_admin"],
        permissions: ["operations.manage"],
      };
      const listRes = await request(app).get("/api/v1/field-ops/sos");
      expect(listRes.status).toBe(200);
      expect(listRes.body.alerts[0].employeeName).toBe("Vikram Field");
      expect(listRes.body.alerts[0].employeePhone).toBe("+919876543210");

      const ackRes = await request(app)
        .patch(`/api/v1/field-ops/sos/${alertId}/resolve`)
        .send({ status: "acknowledged", resolutionNotes: "Calling agent" });
      expect(ackRes.status).toBe(200);
      expect(ackRes.body.alert.status).toBe("acknowledged");
      expect(pusherTenantSpy).toHaveBeenCalledWith(
        "tenant-a",
        "field:sos:updated",
        expect.objectContaining({ alert: expect.objectContaining({ status: "acknowledged" }) })
      );

      const reopenRes = await request(app)
        .patch(`/api/v1/field-ops/sos/${alertId}/resolve`)
        .send({ status: "open" });
      expect(reopenRes.status).toBe(200);
      expect(reopenRes.body.alert.status).toBe("open");
      expect(reopenRes.body.alert.resolvedAt).toBeNull();
    });
  });

  // ── 10. P2-NOTIF-011 & GAP-M030: Fail-Closed Pusher Auth + socketIoEnabled ─
  describe("P2-NOTIF-011 & GAP-M030: Fail-Closed Pusher Auth in Production & socketIoEnabled Config", () => {
    it("fails closed (503) in production when Pusher is unconfigured and exposes socketIoEnabled in /api/pusher/config", async () => {
      process.env.NODE_ENV = "production";
      delete process.env.PUSHER_APP_ID;
      delete process.env.PUSHER_KEY;
      delete process.env.PUSHER_SECRET;
      PusherService.resetInstance();

      const authRes = await PusherService.authorizeChannel(
        "123.456",
        "private-user-user-1",
        { userId: "user-1", tenantId: "tenant-a" }
      );
      expect(authRes.authorized).toBe(false);
      expect(authRes.statusCode).toBe(503);

      // Verify GET /api/pusher/config reports socketIoEnabled: false when Socket.IO is unavailable (serverless)
      state.ioActive = false;
      const app = express();
      app.use(express.json());
      app.use("/api/pusher", pusherRouter);

      const cfgRes = await request(app).get("/api/pusher/config");
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.body.socketIoEnabled).toBe(false);
      expect(cfgRes.body.data.socketIoEnabled).toBe(false);
    });
  });
});
