import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import { createDynamicPrismaProxy } from "../facade/prisma-proxy.facade";
import { runWithTenantContext } from "../context/tenant-context";

const { state, mockPrisma, encryptSettingsSecret, decryptSettingsSecret, proxyBox } = vi.hoisted(() => {
  const settings = new Map<string, any>();
  const calendarEvents = new Map<string, any>();
  const tenantAddons: Array<{ tenantId: string; addonSlug: string; status: string }> = [];
  let authUser: any = null;
  let seq = 1;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const settingMapKey = (scope: string, scopeId: string | null | undefined, key: string) =>
    `${scope}:${scopeId ?? "null"}:${key}`;

  const encSecret = vi.fn((plain: string) => ({
    ciphertext: Buffer.from(plain, "utf8").toString("base64"),
    iv: "iv-sync-test",
    authTag: "tag-sync-test",
    keyVersion: 1,
  }));
  const decSecret = vi.fn((ciphertext: string) =>
    Buffer.from(ciphertext, "base64").toString("utf8"),
  );

  const dbOps: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => ({ id: where?.id || "t1", timezone: "UTC" })),
    },
    addon: { findMany: vi.fn(async () => []) },
    tenantAddon: {
      findFirst: vi.fn(async ({ where }: any) => {
        const slugs: string[] = where?.addonSlug?.in || (where?.addonSlug ? [where.addonSlug] : []);
        return (
          tenantAddons.find(
            (r) => r.tenantId === where?.tenantId && slugs.includes(r.addonSlug),
          ) || null
        );
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const slugs: string[] = where?.addonSlug?.in || [];
        return tenantAddons.filter(
          (r) => r.tenantId === where?.tenantId && slugs.includes(r.addonSlug),
        );
      }),
    },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const k = settingMapKey(where.scope, where.scopeId, where.key);
        const hit = settings.get(k);
        if (!hit) return null;
        if (where.group && hit.group !== where.group) return null;
        return clone(hit);
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `set-${seq++}`, ...clone(data) };
        settings.set(settingMapKey(row.scope, row.scopeId, row.key), row);
        return clone(row);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, row] of settings.entries()) {
          if (row.id === where.id) {
            const next = { ...row, ...clone(data) };
            settings.set(k, next);
            return clone(next);
          }
        }
        throw new Error("Setting not found");
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = settingMapKey(
          where.scope_scopeId_key.scope,
          where.scope_scopeId_key.scopeId,
          where.scope_scopeId_key.key,
        );
        const prev = settings.get(k);
        if (prev) {
          const next = { ...prev, ...clone(update) };
          settings.set(k, next);
          return clone(next);
        }
        const row = { id: `set-${seq++}`, ...clone(create) };
        settings.set(k, row);
        return clone(row);
      }),
    },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const out: any[] = [];
        for (const ev of calendarEvents.values()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.userId && ev.userId !== where.userId) continue;
          out.push(clone(ev));
        }
        return out;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = {
          id: `ce-ext-${seq++}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...clone(data),
        };
        calendarEvents.set(rec.id, rec);
        return clone(rec);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = calendarEvents.get(where.id);
        if (!cur) throw new Error("Event not found");
        const next = { ...cur, ...clone(data), updatedAt: data.updatedAt || new Date() };
        calendarEvents.set(where.id, next);
        return clone(next);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, ev] of calendarEvents.entries()) {
          if (where?.id && id !== where.id) continue;
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          calendarEvents.set(id, { ...ev, ...clone(data) });
          count++;
        }
        return { count };
      }),
    },
  };

  return {
    proxyBox: { instance: null as any },
    encryptSettingsSecret: encSecret,
    decryptSettingsSecret: decSecret,
    state: {
      settings,
      calendarEvents,
      tenantAddons,
      setAuth(u: any) {
        authUser = u;
      },
      getAuth() {
        return authUser;
      },
      reset() {
        settings.clear();
        calendarEvents.clear();
        tenantAddons.length = 0;
        seq = 1;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getSharedClient: () => mockPrisma,
      getClientForTenant: async () => ({
        client: mockPrisma,
        strategy: "SHARED_SCHEMA",
        status: "ACTIVE",
      }),
    }),
  },
}));
vi.mock("../prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get(_target, prop, receiver) {
        if (!proxyBox.instance) {
          throw new Error("Dynamic proxy not initialized");
        }
        return Reflect.get(proxyBox.instance, prop, receiver);
      },
    },
  ),
  rawPrisma: mockPrisma,
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", async () => {
  const { runWithTenantContext: runCtx } = await vi.importActual<any>("../context/tenant-context");
  return {
    resolveTenantContext: (req: any, _res: any, next: any) => {
      const tenantId = req.user?.tenantId || "t1";
      const userId = req.user?.userId || "u1";
      runCtx(
        {
          tenantId,
          userId,
          roles: req.user?.roles || [],
          status: "ACTIVE",
          tenancyStrategy: "SHARED_SCHEMA",
          db: mockPrisma,
        },
        () => next(),
      );
    },
  };
});
vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    getGroup: vi.fn(async () => ({ values: {} })),
  },
  encryptSecret: encryptSettingsSecret,
  decryptSecret: decryptSettingsSecret,
}));
vi.mock("../lib/calendar-feed-helpers", async () => {
  const actual = await vi.importActual<any>("../lib/calendar-feed-helpers");
  return {
    ...actual,
    emitCalendarRealtime: vi.fn(async () => {}),
  };
});

import { calendarRouter } from "../routes/calendar.routes";
import { ExternalCalendarSyncService } from "../services/calendar/external-calendar-sync.service";

proxyBox.instance = createDynamicPrismaProxy(mockPrisma as any);

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any,
  extraHeaders?: Record<string, string>,
) {
  return await new Promise<{ status: number; data: any; headers: Headers }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          redirect: "manual",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(extraHeaders || {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const data = await r.json().catch(() => null);
        resolve({ status: r.status, data, headers: r.headers });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe("Wave 6.1 — Real Two-Way External Calendar Sync (Google v3, Outlook Graph, Apple iCloud CalDAV)", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    state.reset();
    ExternalCalendarSyncService.resetFetchTransport();
    ExternalCalendarSyncService.resetSsrfDnsLookup();
    vi.clearAllMocks();
    state.setAuth({
      userId: "u1",
      id: "u1",
      tenantId: "t1",
      roles: ["employee"],
      permissions: ["hrm.events.view", "hrm.events.create"],
      deniedPermissions: [],
    });
  });

  afterEach(() => {
    ExternalCalendarSyncService.resetFetchTransport();
    ExternalCalendarSyncService.resetSsrfDnsLookup();
  });

  it("reports honest unified provider status and enforces strict add-on entitlements + fail-closed checks", async () => {
    const initial = await reqJson(app, "GET", "/api/calendar/external-sync/providers");
    expect(initial.status).toBe(200);
    expect(initial.data.providers).toHaveLength(3);
    expect(initial.data.providers.map((p: any) => p.provider)).toEqual([
      "google",
      "outlook",
      "ios",
    ]);
    expect(initial.data.providers.every((p: any) => p.entitled === false && p.connected === false)).toBe(
      true,
    );
    expect(initial.data.providers.every((p: any) => p.status === "not_entitled")).toBe(true);

    // Without add-ons, all 3 sync endpoints return 403 ADDON_REQUIRED
    expect((await reqJson(app, "POST", "/api/calendar/google-sync")).status).toBe(403);
    expect((await reqJson(app, "POST", "/api/calendar/outlook-sync")).status).toBe(403);
    expect((await reqJson(app, "POST", "/api/calendar/ios-sync")).status).toBe(403);

    // Entitle google-calendar ONLY -> without OAuth credentials, connect & sync fail closed with PROVIDER_NOT_CONFIGURED
    state.tenantAddons.push({ tenantId: "t1", addonSlug: "google-calendar", status: "active" });
    const noConfigConnect = await reqJson(app, "POST", "/api/calendar/google-sync/connect", {});
    expect(noConfigConnect.status).toBe(422);
    expect(noConfigConnect.data.code).toBe("PROVIDER_NOT_CONFIGURED");

    const noConfigSync = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(noConfigSync.status).toBe(422);
    expect(noConfigSync.data.code).toBe("PROVIDER_NOT_CONFIGURED");

    // Seed platform Google OAuth config -> still unconnected so sync fails closed with ACCOUNT_NOT_CONNECTED
    state.settings.set("PLATFORM:null:google", {
      id: "plat-google",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "google",
      valueJson: {
        enabled: true,
        clientId: "gcal-client-id",
        clientSecretEnc: encryptSettingsSecret("gcal-client-secret"),
      },
    });

    const notConnSync = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(notConnSync.status).toBe(422);
    expect(notConnSync.data.code).toBe("ACCOUNT_NOT_CONNECTED");

    const providersNow = await reqJson(app, "GET", "/api/calendar/external-sync/providers");
    const g = providersNow.data.providers.find((p: any) => p.provider === "google");
    expect(g).toMatchObject({
      provider: "google",
      entitled: true,
      oauthConfigured: true,
      connected: false,
      status: "not_connected",
    });
  });

  it("runs complete Google Calendar v3 OAuth, AES-256-GCM storage, token refresh rotation, delta syncToken pull, push CRUD & conflict reconciliation", async () => {
    state.tenantAddons.push({ tenantId: "t1", addonSlug: "google-calendar", status: "active" });
    state.settings.set("PLATFORM:null:google", {
      id: "plat-google",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "google",
      valueJson: {
        enabled: true,
        clientId: "gcal-cid",
        clientSecretEnc: encryptSettingsSecret("gcal-csec"),
      },
    });

    const calls: Array<{ method: string; url: string; body?: string }> = [];
    let syncPhase = 1;

    ExternalCalendarSyncService.setFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const method = String(init?.method || "GET").toUpperCase();
      calls.push({ method, url: u, body: init?.body ? String(init.body) : undefined });

      if (u === "https://oauth2.googleapis.com/token" && String(init?.body).includes("authorization_code")) {
        return new Response(
          JSON.stringify({
            access_token: "g-access-initial",
            refresh_token: "g-refresh-v1",
            expires_in: 3600,
          }),
          { status: 200 },
        );
      }
      if (u === "https://oauth2.googleapis.com/token" && String(init?.body).includes("refresh_token")) {
        return new Response(
          JSON.stringify({
            access_token: "g-access-rotated",
            refresh_token: "g-refresh-v2",
            expires_in: 3600,
          }),
          { status: 200 },
        );
      }
      if (u === "https://www.googleapis.com/oauth2/v2/userinfo") {
        return new Response(JSON.stringify({ email: "alex@acme.test" }), { status: 200 });
      }
      if (u.startsWith("https://www.googleapis.com/calendar/v3/calendars/primary/events") && method === "GET") {
        if (syncPhase === 1) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "g-evt-1",
                  etag: '"etag-1"',
                  status: "confirmed",
                  summary: "Board Review",
                  description: "Q3 financials",
                  location: "HQ",
                  start: { dateTime: "2026-10-10T10:00:00Z", timeZone: "UTC" },
                  end: { dateTime: "2026-10-10T11:00:00Z", timeZone: "UTC" },
                  updated: "2026-10-01T10:00:00Z",
                },
              ],
              nextSyncToken: "sync-tok-1",
            }),
            { status: 200 },
          );
        }
        // Phase 2: incremental syncToken pull with remote update (conflict test) + remote cancel
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "g-evt-1",
                etag: '"etag-2"',
                status: "confirmed",
                summary: "Board Review (Remote Newer)",
                start: { dateTime: "2026-10-10T10:00:00Z", timeZone: "UTC" },
                end: { dateTime: "2026-10-10T11:30:00Z", timeZone: "UTC" },
                updated: new Date(Date.now() + 600_000).toISOString(),
              },
            ],
            nextSyncToken: "sync-tok-2",
          }),
          { status: 200 },
        );
      }
      if (u === "https://www.googleapis.com/calendar/v3/calendars/primary/events" && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "g-pushed-1",
            etag: '"etag-p1"',
            updated: new Date().toISOString(),
          }),
          { status: 200 },
        );
      }
      if (u.includes("/events/g-pushed-1") && method === "PATCH") {
        return new Response(
          JSON.stringify({
            id: "g-pushed-1",
            etag: '"etag-p2"',
            updated: new Date().toISOString(),
          }),
          { status: 200 },
        );
      }
      if (u.includes("/events/g-pushed-1") && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    // 1. Connect URL
    const connectRes = await reqJson(app, "POST", "/api/calendar/google-sync/connect", {});
    expect(connectRes.status).toBe(200);
    expect(connectRes.data.data.authUrl).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    const oauthState = connectRes.data.data.state;

    // 2. Callback exchange
    const cbRes = await reqJson(app, "POST", "/api/calendar/google-sync/callback", {
      code: "auth-code-123",
      state: oauthState,
    });
    expect(cbRes.status).toBe(200);
    expect(cbRes.data.data.connected).toBe(true);
    expect(cbRes.data.data.accountEmail).toBe("alex@acme.test");

    // Verify AES-256-GCM encryption at rest (no plaintext token in Setting JSON!)
    const storedRow = state.settings.get("TENANT:t1:extcal:google:u1");
    expect(storedRow).toBeTruthy();
    const rawSerialized = JSON.stringify(storedRow.valueJson);
    expect(rawSerialized).not.toContain("g-access-initial");
    expect(rawSerialized).not.toContain("g-refresh-v1");
    expect(storedRow.valueJson.encryptedCredentials.ciphertext).toBeTruthy();
    expect(storedRow.valueJson.encryptedCredentials.iv).toHaveLength(24); // 12 bytes hex
    expect(storedRow.valueJson.encryptedCredentials.authTag).toHaveLength(32); // 16 bytes hex

    // Seed 1 local event to push to Google
    state.calendarEvents.set("local-1", {
      id: "local-1",
      tenantId: "t1",
      userId: "u1",
      title: "1:1 with Manager",
      description: "Weekly check-in",
      startDate: new Date("2026-10-12T09:00:00Z"),
      endDate: new Date("2026-10-12T09:30:00Z"),
      allDay: false,
      status: "confirmed",
      timezone: "UTC",
      updatedAt: new Date(),
    });

    // 3. First sync: pulls g-evt-1 + pushes local-1
    const sync1 = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(sync1.status).toBe(200);
    expect(sync1.data.pulled).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(sync1.data.pushed).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(sync1.data.syncCursor).toBe("sync-tok-1");

    // 4. Expire token + modify both local-1 and pulled g-evt-1 -> verify refresh rotation + PATCH push + conflict reconciliation
    const connAfter1 = state.settings.get("TENANT:t1:extcal:google:u1");
    connAfter1.valueJson.tokenExpiresAt = new Date(Date.now() - 120_000).toISOString();
    const local1 = state.calendarEvents.get("local-1");
    local1.title = "1:1 with Manager (Updated)";
    local1.updatedAt = new Date(Date.now() + 5_000);

    const pulledLocal = Array.from(state.calendarEvents.values()).find(
      (e) => e.sourceModule === "google_calendar",
    );
    pulledLocal.title = "Board Review (Local Older)";
    pulledLocal.updatedAt = new Date(Date.now() + 5_000);

    syncPhase = 2;
    const sync2 = await reqJson(app, "POST", "/api/calendar/google-sync", {
      conflictStrategy: "newest_wins",
    });
    expect(sync2.status).toBe(200);
    expect(calls.some((c) => c.url === "https://oauth2.googleapis.com/token" && c.body?.includes("refresh_token"))).toBe(
      true,
    );
    expect(calls.some((c) => c.url.includes("syncToken=sync-tok-1"))).toBe(true);
    expect(sync2.data.conflicts).toHaveLength(1);
    expect(sync2.data.conflicts[0].resolution).toBe("remote_applied");
    expect(sync2.data.pushed.updated).toBe(1);
    expect(sync2.data.syncCursor).toBe("sync-tok-2");

    // 5. Cancel local-1 -> pushes DELETE to Google
    local1.status = "cancelled";
    local1.updatedAt = new Date(Date.now() + 20_000);
    const sync3 = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(sync3.status).toBe(200);
    expect(sync3.data.pushed.deleted).toBe(1);
    expect(calls.some((c) => c.method === "DELETE" && c.url.includes("g-pushed-1"))).toBe(true);

    // 6. Status + Disconnect
    const statusRes = await reqJson(app, "GET", "/api/calendar/google-sync/status");
    expect(statusRes.status).toBe(200);
    expect(statusRes.data.connected).toBe(true);
    expect(statusRes.data.accountEmail).toBe("alex@acme.test");

    const discRes = await reqJson(app, "POST", "/api/calendar/google-sync/disconnect", {});
    expect(discRes.status).toBe(200);
    expect(discRes.data.data.connected).toBe(false);
    const afterDisc = await reqJson(app, "GET", "/api/calendar/google-sync/status");
    expect(afterDisc.data.connected).toBe(false);
  });

  it("runs complete Outlook / Microsoft Graph OAuth, delta pull, @removed delete & /me/events push", async () => {
    state.tenantAddons.push({ tenantId: "t1", addonSlug: "outlook-calendar", status: "active" });
    state.settings.set("PLATFORM:null:onenote", {
      id: "plat-ms",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "onenote",
      valueJson: {
        enabled: true,
        clientId: "ms-cid",
        clientSecretEnc: encryptSettingsSecret("ms-csec"),
        azureTenantId: "common",
      },
    });

    const calls: Array<{ method: string; url: string }> = [];
    let deltaRun = 1;

    ExternalCalendarSyncService.setFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const method = String(init?.method || "GET").toUpperCase();
      calls.push({ method, url: u });

      if (u.includes("login.microsoftonline.com/common/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({
            access_token: "ms-access-1",
            refresh_token: "ms-refresh-1",
            expires_in: 3600,
          }),
          { status: 200 },
        );
      }
      if (u === "https://graph.microsoft.com/v1.0/me") {
        return new Response(JSON.stringify({ mail: "pat@contoso.test" }), { status: 200 });
      }
      if (u.startsWith("https://graph.microsoft.com/v1.0/me/calendarView/delta")) {
        if (deltaRun === 1) {
          return new Response(
            JSON.stringify({
              value: [
                {
                  id: "ms-evt-1",
                  "@odata.etag": 'W/"ms-e1"',
                  subject: "Customer QBR",
                  bodyPreview: "Quarterly review",
                  start: { dateTime: "2026-10-20T14:00:00.0000000", timeZone: "UTC" },
                  end: { dateTime: "2026-10-20T15:00:00.0000000", timeZone: "UTC" },
                  location: { displayName: "Teams" },
                  onlineMeeting: { joinUrl: "https://teams.microsoft.com/l/meetup-join/qbr" },
                  lastModifiedDateTime: "2026-10-01T12:00:00Z",
                },
              ],
              "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=dt-1",
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            value: [{ id: "ms-evt-1", "@removed": { reason: "deleted" } }],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=dt-2",
          }),
          { status: 200 },
        );
      }
      if (u === "https://graph.microsoft.com/v1.0/me/events" && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "ms-pushed-1",
            "@odata.etag": 'W/"ms-p1"',
            lastModifiedDateTime: new Date().toISOString(),
          }),
          { status: 201 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    const conn = await reqJson(app, "POST", "/api/calendar/outlook-sync/connect", {});
    expect(conn.status).toBe(200);
    expect(conn.data.data.authUrl).toContain("login.microsoftonline.com/common/oauth2/v2.0/authorize");

    const cb = await reqJson(app, "POST", "/api/calendar/outlook-sync/callback", {
      code: "ms-code-1",
      state: conn.data.data.state,
    });
    expect(cb.status).toBe(200);
    expect(cb.data.data.accountEmail).toBe("pat@contoso.test");

    state.calendarEvents.set("local-ms-1", {
      id: "local-ms-1",
      tenantId: "t1",
      userId: "u1",
      title: "Product Demo",
      startDate: new Date("2026-10-22T11:00:00Z"),
      endDate: new Date("2026-10-22T12:00:00Z"),
      allDay: false,
      status: "confirmed",
      timezone: "UTC",
      updatedAt: new Date(),
    });

    const sync1 = await reqJson(app, "POST", "/api/calendar/outlook-sync", {});
    expect(sync1.status).toBe(200);
    expect(sync1.data.pulled).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(sync1.data.pushed).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(sync1.data.syncCursor).toContain("$deltatoken=dt-1");

    // Delta run 2: remote deletion via @removed
    deltaRun = 2;
    const sync2 = await reqJson(app, "POST", "/api/calendar/outlook-sync", {});
    expect(sync2.status).toBe(200);
    expect(sync2.data.pulled.deleted).toBe(1);
    expect(calls.some((c) => c.url.includes("$deltatoken=dt-1"))).toBe(true);
  });

  it("validates iOS CalDAV SSRF hosts, encrypts app-specific passwords, and runs PROPFIND/REPORT pull + PUT/DELETE push", async () => {
    state.tenantAddons.push({ tenantId: "t1", addonSlug: "ios-calendar", status: "active" });

    // SSRF checks: block loopback, IMDS, non-HTTPS, and private IP DNS rebinding
    const ssrfLoopback = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "https://127.0.0.1/cal",
    });
    expect(ssrfLoopback.status).toBe(400);
    expect(ssrfLoopback.data.code).toBe("SSRF_BLOCKED");

    const ssrfHttp = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "http://caldav.icloud.com",
    });
    expect(ssrfHttp.status).toBe(400);
    expect(ssrfHttp.data.code).toBe("SSRF_BLOCKED");

    ExternalCalendarSyncService.setSsrfDnsLookup(async () => [{ address: "10.0.0.8", family: 4 }]);
    const ssrfRebind = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "https://caldav.internal-rebind.example",
    });
    expect(ssrfRebind.status).toBe(400);
    expect(ssrfRebind.data.code).toBe("SSRF_BLOCKED");

    // Allow public IP resolution for caldav.icloud.com
    ExternalCalendarSyncService.setSsrfDnsLookup(async () => [{ address: "17.248.190.10", family: 4 }]);

    const caldavCalls: Array<{ method: string; url: string; body?: string }> = [];
    ExternalCalendarSyncService.setFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const method = String(init?.method || "GET").toUpperCase();
      caldavCalls.push({ method, url: u, body: init?.body ? String(init.body) : undefined });

      if (method === "PROPFIND") {
        return new Response(
          `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/</d:href>
    <d:propstat>
      <d:prop>
        <c:calendar-home-set><d:href>/12345/calendars/work/</d:href></c:calendar-home-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`,
          { status: 207, headers: { "Content-Type": "application/xml" } },
        );
      }

      if (method === "REPORT") {
        return new Response(
          `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/12345/calendars/work/icloud-evt-1.ics</d:href>
    <d:propstat>
      <d:prop>
        <d:getetag>"caldav-etag-1"</d:getetag>
        <c:calendar-data><![CDATA[BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:icloud-uid-1@icloud.com
SUMMARY:Apple Design Review
LOCATION:Cupertino
DTSTART:20261110T160000Z
DTEND:20261110T170000Z
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR]]></c:calendar-data>
      </d:prop>
    </d:propstat>
  </d:response>
</d:multistatus>`,
          { status: 207, headers: { "Content-Type": "application/xml" } },
        );
      }

      if (method === "PUT") {
        return new Response(null, { status: 201, headers: { ETag: '"pushed-etag-1"' } });
      }
      if (method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    const connRes = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "designer@icloud.com",
      appSpecificPassword: "xxxx-yyyy-zzzz-wwww",
      caldavUrl: "https://caldav.icloud.com",
    });
    expect(connRes.status).toBe(200);
    expect(connRes.data.data.connected).toBe(true);
    expect(connRes.data.data.calendarUrl).toBe("https://caldav.icloud.com/12345/calendars/work");

    // Verify password is encrypted at rest (AES-256-GCM) and never stored plaintext
    const iosRow = state.settings.get("TENANT:t1:extcal:ios:u1");
    expect(JSON.stringify(iosRow.valueJson)).not.toContain("xxxx-yyyy-zzzz-wwww");

    // Seed local event to push via CalDAV PUT
    state.calendarEvents.set("local-ios-1", {
      id: "local-ios-1",
      tenantId: "t1",
      userId: "u1",
      title: "Mobile Release Sync",
      startDate: new Date("2026-11-12T10:00:00Z"),
      endDate: new Date("2026-11-12T11:00:00Z"),
      allDay: false,
      status: "confirmed",
      timezone: "UTC",
      updatedAt: new Date(),
    });

    const syncRes = await reqJson(app, "POST", "/api/calendar/ios-sync", {});
    expect(syncRes.status).toBe(200);
    expect(syncRes.data.pulled).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(syncRes.data.pushed).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(caldavCalls.some((c) => c.method === "REPORT")).toBe(true);
    const putCall = caldavCalls.find((c) => c.method === "PUT");
    expect(putCall?.body).toContain("BEGIN:VEVENT");
    expect(putCall?.body).toContain("SUMMARY:Mobile Release Sync");

    // Cancel local event -> sends CalDAV DELETE
    const localIos = state.calendarEvents.get("local-ios-1");
    localIos.status = "cancelled";
    localIos.updatedAt = new Date(Date.now() + 10_000);
    const syncDel = await reqJson(app, "POST", "/api/calendar/ios-sync", {});
    expect(syncDel.status).toBe(200);
    expect(syncDel.data.pushed.deleted).toBe(1);
    expect(caldavCalls.some((c) => c.method === "DELETE")).toBe(true);

    // 401 on CalDAV connect fails closed with CALDAV_AUTH_FAILED
    ExternalCalendarSyncService.setFetchTransport((async () => new Response("Unauthorized", { status: 401 })) as any);
    const badAuth = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "wrong@icloud.com",
      appSpecificPassword: "badp-assw-ord1-2345",
      caldavUrl: "https://caldav.icloud.com",
    });
    expect(badAuth.status).toBe(422);
    expect(badAuth.data.code).toBe("CALDAV_AUTH_FAILED");
  });

  it("handles pre-auth GET OAuth callback, rejects tampered state JWT, and auto-recovers from Google 410 Gone expired syncToken", async () => {
    state.tenantAddons.push({ tenantId: "t1", addonSlug: "google-calendar", status: "active" });
    state.settings.set("PLATFORM:null:google", {
      id: "plat-google",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "google",
      valueJson: {
        enabled: true,
        clientId: "gcal-cid",
        clientSecretEnc: encryptSettingsSecret("gcal-csec"),
      },
    });

    // Tampered JWT state rejected cleanly with 400 INVALID_OAUTH_STATE
    const badCb = await reqJson(
      app,
      "GET",
      "/api/calendar/google-sync/callback?code=abc&state=tampered.jwt.token",
    );
    expect(badCb.status).toBe(400);
    expect(badCb.data.code).toBe("INVALID_OAUTH_STATE");

    const conn = await reqJson(app, "POST", "/api/calendar/google-sync/connect", {});
    let listCalls = 0;
    ExternalCalendarSyncService.setFetchTransport((async (url: any) => {
      const u = String(url);
      if (u === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "g-tok", refresh_token: "g-ref", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u === "https://www.googleapis.com/oauth2/v2/userinfo") {
        return new Response(JSON.stringify({ email: "sre@acme.test" }), { status: 200 });
      }
      if (u.includes("/calendars/primary/events")) {
        listCalls++;
        if (u.includes("syncToken=expired-tok")) {
          return new Response(JSON.stringify({ error: { message: "Sync token is no longer valid" } }), {
            status: 410,
          });
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "g-full-resync-1",
                status: "confirmed",
                summary: "Recovered After 410",
                start: { date: "2026-12-15" },
                end: { date: "2026-12-16" },
                updated: "2026-12-01T00:00:00Z",
              },
            ],
            nextSyncToken: "fresh-tok-after-410",
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    // Pre-auth GET callback succeeds with valid signed state + active google-calendar entitlement
    const getCb = await reqJson(
      app,
      "GET",
      `/api/calendar/google-sync/callback?code=code-get&state=${encodeURIComponent(conn.data.data.state)}`,
    );
    expect(getCb.status).toBe(200);
    expect(getCb.data.data.connected).toBe(true);
    expect(getCb.data.data.accountEmail).toBe("sre@acme.test");

    // Inject an expired syncToken -> verify 410 Gone triggers clean full resync automatically!
    const stored = state.settings.get("TENANT:t1:extcal:google:u1");
    stored.valueJson.syncToken = "expired-tok";

    const syncRes = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(syncRes.status).toBe(200);
    expect(listCalls).toBe(2);
    expect(syncRes.data.pulled.created).toBe(1);
    expect(syncRes.data.syncCursor).toBe("fresh-tok-after-410");
  });

  it("blocks CalDAV 3xx redirect SSRF, strips Authorization on cross-origin redirects, blocks OAuth open-redirect/untrusted redirectUri, and sanitizes pulled Google/Outlook XSS+javascript URLs under real prismaProxy", async () => {
    // 1. Verify real dynamic prismaProxy throws TENANT_CONTEXT_REQUIRED when called directly outside context
    const dynamicProxy = createDynamicPrismaProxy(mockPrisma as any);
    expect(() => (dynamicProxy as any).setting.findFirst({})).toThrow(/TENANT_CONTEXT_REQUIRED/);

    // 2. CalDAV 3xx redirect to IMDS (169.254.169.254) MUST fail closed with SSRF_BLOCKED and pass redirect: "manual"
    state.tenantAddons.push(
      { tenantId: "t1", addonSlug: "ios-calendar", status: "active" },
      { tenantId: "t1", addonSlug: "google-calendar", status: "active" },
      { tenantId: "t1", addonSlug: "outlook-calendar", status: "active" },
    );
    ExternalCalendarSyncService.setSsrfDnsLookup(async () => [{ address: "17.248.190.10", family: 4 }]);

    const observedRedirects: Array<{ url: string; redirect?: string; hasAuth: boolean }> = [];
    ExternalCalendarSyncService.setFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const headers = (init?.headers || {}) as Record<string, string>;
      observedRedirects.push({
        url: u,
        redirect: init?.redirect,
        hasAuth: Object.keys(headers).some((k) => k.toLowerCase() === "authorization"),
      });
      if (u.startsWith("https://caldav.icloud.com")) {
        return new Response(null, {
          status: 302,
          headers: { Location: "http://169.254.169.254/latest/meta-data/iam/" },
        });
      }
      return new Response("Unexpected", { status: 500 });
    }) as any);

    const ssrfRedir = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "https://caldav.icloud.com",
    });
    expect(ssrfRedir.status).toBe(400);
    expect(ssrfRedir.data.code).toBe("SSRF_BLOCKED");
    expect(observedRedirects).toHaveLength(1);
    expect(observedRedirects[0].redirect).toBe("manual");

    // 2b. Cross-origin HTTPS CalDAV redirect validates hop AND strips Authorization header!
    observedRedirects.length = 0;
    ExternalCalendarSyncService.setFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const headers = (init?.headers || {}) as Record<string, string>;
      observedRedirects.push({
        url: u,
        redirect: init?.redirect,
        hasAuth: Object.keys(headers).some((k) => k.toLowerCase() === "authorization"),
      });
      if (u === "https://caldav.icloud.com") {
        return new Response(null, {
          status: 307,
          headers: { Location: "https://p01-caldav.icloud.com/calendar" },
        });
      }
      return new Response(
        `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/calendar/</d:href></d:response></d:multistatus>`,
        { status: 207 },
      );
    }) as any);

    const crossOrigOk = await reqJson(app, "POST", "/api/calendar/ios-sync/connect", {
      appleId: "user@icloud.com",
      appSpecificPassword: "abcd-efgh-ijkl-mnop",
      caldavUrl: "https://caldav.icloud.com",
    });
    expect(crossOrigOk.status).toBe(200);
    expect(observedRedirects).toHaveLength(2);
    expect(observedRedirects[0].hasAuth).toBe(true);
    expect(observedRedirects[1].url).toBe("https://p01-caldav.icloud.com/calendar");
    expect(observedRedirects[1].hasAuth).toBe(false);

    // 3. OAuth open-redirect protection (//evil.example, /\evil.example) & untrusted redirectUri block
    state.settings.set("PLATFORM:null:google", {
      id: "plat-google",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "google",
      valueJson: {
        enabled: true,
        clientId: "gcal-cid",
        clientSecretEnc: encryptSettingsSecret("gcal-csec"),
      },
    });
    state.settings.set("PLATFORM:null:onenote", {
      id: "plat-ms",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "onenote",
      valueJson: {
        enabled: true,
        clientId: "ms-cid",
        clientSecretEnc: encryptSettingsSecret("ms-csec"),
      },
    });

    const badRedirectUri = await reqJson(app, "POST", "/api/calendar/google-sync/connect", {
      redirectUri: "https://evil.example/api/calendar/google-sync/callback",
    });
    expect(badRedirectUri.status).toBe(400);
    expect(badRedirectUri.data.code).toBe("INVALID_OAUTH_STATE");

    const openRedirAttempt = await reqJson(app, "POST", "/api/calendar/google-sync/connect", {
      returnPath: "//evil.example/phish",
    });
    expect(openRedirAttempt.status).toBe(200);

    ExternalCalendarSyncService.setFetchTransport((async (url: any) => {
      const u = String(url);
      if (u === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "g-tok", refresh_token: "g-ref", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u === "https://www.googleapis.com/oauth2/v2/userinfo") {
        return new Response(JSON.stringify({ email: "sec@acme.test" }), { status: 200 });
      }
      if (u.includes("/calendars/primary/events")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "g-xss-1",
                status: "confirmed",
                summary: 'Standup <img src=x onerror="alert(1)"> Team',
                description: '<svg onload=alert(2)>Bad</svg><a href="javascript:alert(3)">Notes</a>',
                location: 'Room <img src=1 onerror=x> B',
                hangoutLink: "javascript:alert(99)",
                start: { dateTime: "2026-12-20T10:00:00Z", timeZone: "UTC" },
                end: { dateTime: "2026-12-20T10:30:00Z", timeZone: "UTC" },
              },
            ],
            nextSyncToken: "tok-xss",
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    // Pre-auth GET callback with mode=redirect MUST stay on safe relative /hr/calendar (never //evil.example!)
    const redirectCb = await reqJson(
      app,
      "GET",
      `/api/calendar/google-sync/callback?code=c1&state=${encodeURIComponent(openRedirAttempt.data.data.state)}&mode=redirect`,
      undefined,
      { Accept: "text/html" },
    );
    expect(redirectCb.status).toBe(302);
    const loc = redirectCb.headers.get("location") || "";
    expect(loc.startsWith("/hr/calendar?")).toBe(true);
    expect(loc).not.toContain("evil.example");

    // 4. Sync pulled Google event with XSS & javascript: hangoutLink -> sanitized!
    const gSync = await reqJson(app, "POST", "/api/calendar/google-sync", {});
    expect(gSync.status).toBe(200);
    const pulledG = Array.from(state.calendarEvents.values()).find(
      (e) => e.sourceModule === "google_calendar",
    );
    expect(pulledG.title).toBe("Standup Team");
    expect(pulledG.description).toBe("Notes");
    expect(pulledG.location).toBe("Room B");
    expect(pulledG.meetingLink).toBeNull();

    // 5. Outlook pulled event with raw HTML body.content & javascript: joinUrl -> sanitized!
    const msConn = await reqJson(app, "POST", "/api/calendar/outlook-sync/connect", {
      returnPath: "/hr/calendar?tab=sync",
    });
    ExternalCalendarSyncService.setFetchTransport((async (url: any) => {
      const u = String(url);
      if (u.includes("oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({ access_token: "ms-tok", refresh_token: "ms-ref", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u === "https://graph.microsoft.com/v1.0/me") {
        return new Response(JSON.stringify({ mail: "sec@contoso.test" }), { status: 200 });
      }
      if (u.includes("/me/calendarView/delta")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "ms-xss-1",
                subject: "Review <svg onload=alert(1)>Q4</svg>",
                body: { content: '<html><body><p>Clean text</p><img src=x onerror="evil()"></body></html>' },
                onlineMeeting: { joinUrl: "javascript:void(0)" },
                start: { dateTime: "2026-12-21T10:00:00", timeZone: "UTC" },
                end: { dateTime: "2026-12-21T11:00:00", timeZone: "UTC" },
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=ms-xss",
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    const msRedirCb = await reqJson(
      app,
      "GET",
      `/api/calendar/outlook-sync/callback?code=c2&state=${encodeURIComponent(msConn.data.data.state)}&mode=redirect`,
      undefined,
      { Accept: "text/html" },
    );
    expect(msRedirCb.status).toBe(302);
    expect(msRedirCb.headers.get("location")).toContain("/hr/calendar?tab=sync&calendarConnected=outlook");

    const msSync = await reqJson(app, "POST", "/api/calendar/outlook-sync", {});
    expect(msSync.status).toBe(200);
    const pulledMs = Array.from(state.calendarEvents.values()).find(
      (e) => e.sourceModule === "outlook_calendar",
    );
    expect(pulledMs.title).toBe("Review");
    expect(pulledMs.description).toBe("Clean text");
    expect(pulledMs.meetingLink).toBeNull();
  });
});
