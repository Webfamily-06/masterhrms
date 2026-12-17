import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockPrisma, encryptMock, decryptMock } = vi.hoisted(() => {
  const settingsStore = new Map<string, any>();
  const addonsStore: any[] = [];
  const tenantAddonsStore: any[] = [];
  const makeKey = (where: any) =>
    `${where.scope || ""}:${where.scopeId ?? "null"}:${where.group || ""}:${where.key || ""}`;

  return {
    mockPrisma: {
      __store: settingsStore,
      __addons: addonsStore,
      __tenantAddons: tenantAddonsStore,
      addon: {
        findMany: vi.fn(async ({ where }: any) => {
          const slugs: string[] = where?.slug?.in || [];
          return addonsStore.filter((a) => slugs.includes(a.slug));
        }),
      },
      tenantAddon: {
        findMany: vi.fn(async ({ where }: any) => {
          const slugs: string[] = where?.addonSlug?.in || [];
          return tenantAddonsStore.filter(
            (r) => r.tenantId === where?.tenantId && slugs.includes(r.addonSlug),
          );
        }),
      },
      setting: {
        findFirst: vi.fn(async ({ where }: any) => {
          const k = makeKey(where);
          return settingsStore.get(k) || null;
        }),
        findMany: vi.fn(async ({ where }: any) => {
          const keys: string[] = where?.key?.in || [];
          const results: any[] = [];
          for (const row of settingsStore.values()) {
            if (
              row.scope === where?.scope &&
              (where?.scopeId === undefined || row.scopeId === where?.scopeId) &&
              row.group === where?.group &&
              (keys.length === 0 || keys.includes(row.key))
            ) {
              results.push(row);
            }
          }
          return results;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          for (const [k, row] of settingsStore.entries()) {
            if (row.id === where.id) {
              const updated = { ...row, ...data };
              settingsStore.set(k, updated);
              return updated;
            }
          }
          throw new Error("Row not found");
        }),
      },
    },
    encryptMock: vi.fn((plain: string) => ({
      ciphertext: Buffer.from(plain, "utf8").toString("base64"),
      iv: "iv-test",
      authTag: "tag-test",
      keyVersion: 1,
    })),
    decryptMock: vi.fn((ciphertext: string) => Buffer.from(ciphertext, "base64").toString("utf8")),
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../services/settings/settings.service", () => ({
  encryptSecret: encryptMock,
  decryptSecret: decryptMock,
}));

import { ZoomMeetingApiService } from "../services/zoom-meeting-api.service";
import { MeetingOAuthBridgeService } from "../services/meeting-oauth-bridge.service";

describe("ZoomMeetingApiService — OAuth Token Refresh & Live Meeting Scheduling", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockPrisma.__store.clear();
    mockPrisma.__addons.length = 0;
    mockPrisma.__tenantAddons.length = 0;
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reports platformReady when Super Admin Zoom OAuth app is enabled & configured", async () => {
    mockPrisma.__store.set("PLATFORM:null:platform_productivity_oauth:zoom", {
      id: "plat-zoom-1",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "zoom",
      valueJson: {
        enabled: true,
        clientId: "zoom-plat-client",
        clientSecretEnc: encryptMock("zoom-plat-secret"),
      },
    });

    const status = await ZoomMeetingApiService.getConnectionStatus("tenant-1");
    expect(status.connected).toBe(false);
    expect(status.platformReady).toBe(true);
    expect(status.connectionMode).toBeNull();
  });

  it("refreshes expired Platform OAuth token and creates live Zoom meeting via POST /v2/users/me/meetings", async () => {
    mockPrisma.__store.set("PLATFORM:null:platform_productivity_oauth:zoom", {
      id: "plat-zoom-1",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "zoom",
      valueJson: {
        enabled: true,
        clientId: "zoom-plat-cid",
        clientSecretEnc: encryptMock("zoom-plat-sec"),
      },
    });

    mockPrisma.__store.set("TENANT:tenant-1:tenant_productivity_oauth:zoom-meeting", {
      id: "ten-zoom-1",
      scope: "TENANT",
      scopeId: "tenant-1",
      group: "tenant_productivity_oauth",
      key: "zoom-meeting",
      valueJson: {
        enabled: true,
        authenticated: true,
        connectionMode: "platform",
        connectedAccountEmail: "hr@acme.com",
        connectedAccountName: "Acme HR",
        tokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
        accessTokenEnc: encryptMock("stale-token"),
        refreshTokenEnc: encryptMock("valid-refresh-token"),
      },
    });

    const calls: Array<{ url: string; init?: RequestInit }> = [];
    global.fetch = vi.fn(async (url: any, init?: any) => {
      calls.push({ url: String(url), init });
      if (String(url) === "https://zoom.us/oauth/token") {
        return new Response(
          JSON.stringify({
            access_token: "fresh-zoom-access-token",
            refresh_token: "rotated-refresh-token",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (String(url) === "https://api.zoom.us/v2/users/me/meetings") {
        return new Response(
          JSON.stringify({
            id: 88990011223,
            join_url: "https://zoom.us/j/88990011223?pwd=real",
            start_url: "https://zoom.us/s/88990011223?zak=host",
            password: "real",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const created = await ZoomMeetingApiService.createZoomApiMeeting("tenant-1", {
      topic: "Q4 Design Sync",
      startDate: "2026-12-20",
      startTime: "14:30",
      durationMinutes: 45,
      timezone: "Asia/Kolkata",
      passcode: "123456",
      description: "Design walkthrough",
    });

    expect(created).toEqual({
      zoomMeetingId: "88990011223",
      joinUrl: "https://zoom.us/j/88990011223?pwd=real",
      startUrl: "https://zoom.us/s/88990011223?zak=host",
      passcode: "real",
    });

    expect(calls[0].url).toBe("https://zoom.us/oauth/token");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from("zoom-plat-cid:zoom-plat-sec").toString("base64")}`,
    );

    expect(calls[1].url).toBe("https://api.zoom.us/v2/users/me/meetings");
    const body = JSON.parse(String(calls[1].init?.body || "{}"));
    expect(body).toMatchObject({
      topic: "Q4 Design Sync",
      type: 2,
      start_time: "2026-12-20T14:30:00",
      duration: 45,
      timezone: "Asia/Kolkata",
      password: "123456",
      agenda: "Design walkthrough",
    });

    const saved = mockPrisma.__store.get("TENANT:tenant-1:tenant_productivity_oauth:zoom-meeting")?.valueJson;
    expect(decryptMock(saved.accessTokenEnc.ciphertext)).toBe("fresh-zoom-access-token");
    expect(decryptMock(saved.refreshTokenEnc.ciphertext)).toBe("rotated-refresh-token");
  });

  it("updates and deletes Zoom meetings via Zoom REST API when connected", async () => {
    mockPrisma.__store.set("TENANT:tenant-1:tenant_productivity_oauth:zoom-meeting", {
      id: "ten-zoom-1",
      scope: "TENANT",
      scopeId: "tenant-1",
      group: "tenant_productivity_oauth",
      key: "zoom-meeting",
      valueJson: {
        enabled: true,
        authenticated: true,
        connectionMode: "manual",
        tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        accessTokenEnc: encryptMock("live-access-token"),
      },
    });

    const methods: Array<{ url: string; method?: string }> = [];
    global.fetch = vi.fn(async (url: any, init?: any) => {
      methods.push({ url: String(url), method: init?.method });
      return new Response(null, { status: 204 });
    }) as any;

    const updated = await ZoomMeetingApiService.updateZoomApiMeeting("tenant-1", "9988776655", {
      topic: "Updated Sync",
      durationMinutes: 60,
    });
    const deleted = await ZoomMeetingApiService.deleteZoomApiMeeting("tenant-1", "9988776655");

    expect(updated).toBe(true);
    expect(deleted).toBe(true);
    expect(methods).toEqual([
      { url: "https://api.zoom.us/v2/meetings/9988776655", method: "PATCH" },
      { url: "https://api.zoom.us/v2/meetings/9988776655", method: "DELETE" },
    ]);
  });

  it("gates Meeting Add-ons on tenant purchase (entitled vs locked) and creates Microsoft Teams & Google Meet rooms with meetingOptions", async () => {
    // By default with zero purchased tenantAddons, all 4 addons are locked (entitled = false)
    const initialAvail = await MeetingOAuthBridgeService.getMeetingAddonsAvailability("tenant-2", {
      isAdmin: false,
    });
    expect(initialAvail.map((a) => a.conferencingId)).toEqual([
      "zoom",
      "zoho_meeting",
      "microsoft_teams",
      "google_meet",
    ]);
    expect(initialAvail.every((a) => a.entitled === false && a.connected === false)).toBe(true);

    // Purchase Microsoft Teams & Google Meet for tenant-2
    mockPrisma.__tenantAddons.push(
      { tenantId: "tenant-2", addonSlug: "microsoft-teams", status: "active" },
      { tenantId: "tenant-2", addonSlug: "google-meet", status: "active" },
    );

    mockPrisma.__store.set("TENANT:tenant-2:tenant_productivity_oauth:microsoft-teams", {
      id: "ten-teams-1",
      scope: "TENANT",
      scopeId: "tenant-2",
      group: "tenant_productivity_oauth",
      key: "microsoft-teams",
      valueJson: {
        enabled: true,
        authenticated: true,
        connectedAccountEmail: "ops@tenant2.com",
        tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        accessTokenEnc: encryptMock("teams-access-token"),
      },
    });
    mockPrisma.__store.set("TENANT:tenant-2:tenant_productivity_oauth:google-meet", {
      id: "ten-gmeet-1",
      scope: "TENANT",
      scopeId: "tenant-2",
      group: "tenant_productivity_oauth",
      key: "google-meet",
      valueJson: {
        enabled: true,
        authenticated: true,
        connectedAccountEmail: "ops@tenant2.com",
        tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        accessTokenEnc: encryptMock("gmeet-access-token"),
      },
    });

    const avail = await MeetingOAuthBridgeService.getMeetingAddonsAvailability("tenant-2", {
      isAdmin: true,
    });
    const zoom = avail.find((a) => a.conferencingId === "zoom")!;
    const teams = avail.find((a) => a.conferencingId === "microsoft_teams")!;
    const meet = avail.find((a) => a.conferencingId === "google_meet")!;
    expect(zoom.entitled).toBe(false);
    expect(teams.entitled).toBe(true);
    expect(teams.connected).toBe(true);
    expect(meet.connected).toBe(true);

    const apiCalls: Array<{ url: string; body: any }> = [];
    global.fetch = vi.fn(async (url: any, init?: any) => {
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      apiCalls.push({ url: String(url), body: parsedBody });
      if (String(url).includes("graph.microsoft.com/v1.0/me/onlineMeetings")) {
        return new Response(
          JSON.stringify({ id: "teams-123", joinWebUrl: "https://teams.microsoft.com/l/meetup-join/live-123" }),
          { status: 201 },
        );
      }
      if (String(url).includes("googleapis.com/calendar/v3/calendars")) {
        return new Response(
          JSON.stringify({ id: "gcal-123", hangoutLink: "https://meet.google.com/abc-defg-hij" }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const teamsRoom = await MeetingOAuthBridgeService.createLiveMeetingRoom("tenant-2", "microsoft_teams", {
      topic: "All Hands",
      startIso: "2026-12-21T10:00:00.000Z",
      endIso: "2026-12-21T11:00:00.000Z",
      durationMinutes: 60,
      timezone: "Asia/Kolkata",
      meetingOptions: { waitingRoom: true, autoRecording: "cloud" },
    });
    expect(teamsRoom?.joinUrl).toBe("https://teams.microsoft.com/l/meetup-join/live-123");
    expect(apiCalls[0].body.lobbyBypassSettings?.scope).toBe("organizer");
    expect(apiCalls[0].body.recordAutomatically).toBe(true);

    const gmeetRoom = await MeetingOAuthBridgeService.createLiveMeetingRoom("tenant-2", "google_meet", {
      topic: "Interview",
      startIso: "2026-12-21T12:00:00.000Z",
      endIso: "2026-12-21T12:45:00.000Z",
      durationMinutes: 45,
      timezone: "Asia/Kolkata",
      meetingOptions: { attendeeEmails: ["alice@tenant2.com"] },
    });
    expect(gmeetRoom?.joinUrl).toBe("https://meet.google.com/abc-defg-hij");
    expect(apiCalls[1].body.attendees).toEqual([{ email: "alice@tenant2.com" }]);
  });
});
