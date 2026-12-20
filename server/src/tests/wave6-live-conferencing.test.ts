import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockPrisma, encryptMock, decryptMock } = vi.hoisted(() => {
  const settings = new Map<string, any>();
  const addons: any[] = [];
  const tenantAddons: any[] = [];
  let seq = 1;

  const makeKey = (where: any) =>
    `${where.scope || ""}:${where.scopeId ?? "null"}:${where.group || ""}:${where.key || ""}`;

  const enc = vi.fn((plain: string) => ({
    ciphertext: Buffer.from(plain, "utf8").toString("base64"),
    iv: "iv-w6-vc",
    authTag: "tag-w6-vc",
    keyVersion: 1,
  }));
  const dec = vi.fn((ciphertext: string) => Buffer.from(ciphertext, "base64").toString("utf8"));

  return {
    encryptMock: enc,
    decryptMock: dec,
    mockPrisma: {
      __settings: settings,
      __addons: addons,
      __tenantAddons: tenantAddons,
      addon: {
        findMany: vi.fn(async ({ where }: any) => {
          const slugs: string[] = where?.slug?.in || [];
          return addons.filter((a) => slugs.includes(a.slug));
        }),
      },
      tenantAddon: {
        findMany: vi.fn(async ({ where }: any) => {
          const slugs: string[] = where?.addonSlug?.in || [];
          return tenantAddons.filter(
            (r) => r.tenantId === where?.tenantId && slugs.includes(r.addonSlug),
          );
        }),
      },
      setting: {
        findFirst: vi.fn(async ({ where }: any) => settings.get(makeKey(where)) || null),
        findMany: vi.fn(async ({ where }: any) => {
          const keys: string[] = where?.key?.in || [];
          const out: any[] = [];
          for (const row of settings.values()) {
            if (
              row.scope === where?.scope &&
              (where?.scopeId === undefined || row.scopeId === where?.scopeId) &&
              row.group === where?.group &&
              (keys.length === 0 || keys.includes(row.key))
            ) {
              out.push(row);
            }
          }
          return out;
        }),
        create: vi.fn(async ({ data }: any) => {
          const row = { id: `set-${seq++}`, ...data };
          settings.set(makeKey(data), row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          for (const [k, row] of settings.entries()) {
            if (row.id === where.id) {
              const updated = { ...row, ...data };
              settings.set(k, updated);
              return updated;
            }
          }
          throw new Error("Setting not found");
        }),
      },
      auditLog: {
        create: vi.fn(async ({ data }: any) => ({ id: `aud-${seq++}`, ...data })),
      },
    },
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

vi.mock("../lib/calendar-feed-helpers", () => ({
  emitCalendarRealtime: vi.fn(async () => {}),
}));

import {
  BookingConferencingService,
  InMemoryBookingConferencingStore,
} from "../services/booking-conferencing.service";
import {
  VideoConferenceProviderRegistry,
} from "../services/video-conferencing/provider-registry";
import {
  setConferencingFetchTransport,
  resetConferencingFetchTransport,
} from "../services/video-conferencing/adapters";
import { VideoConferenceOrchestrator } from "../services/video-conferencing/conferencing-orchestrator.service";
import type { ConferencingActorContext } from "../services/video-conferencing/conferencing-rbac.service";

function seedOAuthConnection(
  tenantId: string,
  oauthKey: "zoom-meeting" | "google-meet" | "microsoft-teams" | "zoho-meeting",
  extra: Record<string, any> = {},
) {
  mockPrisma.__settings.set(`TENANT:${tenantId}:tenant_productivity_oauth:${oauthKey}`, {
    id: `row-${tenantId}-${oauthKey}`,
    scope: "TENANT",
    scopeId: tenantId,
    group: "tenant_productivity_oauth",
    key: oauthKey,
    valueJson: {
      enabled: true,
      authenticated: true,
      connectionMode: "manual",
      connectedAccountEmail: `host-${oauthKey}@tenant.test`,
      tokenExpiresAt: new Date(Date.now() - 120_000).toISOString(), // Expired to exercise token refresh!
      accessTokenEnc: encryptMock(`stale-${oauthKey}`),
      refreshTokenEnc: encryptMock(`refresh-${oauthKey}`),
      clientId: `cid-${oauthKey}`,
      clientSecretEnc: encryptMock(`csec-${oauthKey}`),
      ...extra,
    },
  });
}

describe("Wave 6.2 — Real Live Non-Jitsi Conferencing Provisioning & Fail-Closed Readiness", () => {
  beforeEach(() => {
    mockPrisma.__settings.clear();
    mockPrisma.__addons.length = 0;
    mockPrisma.__tenantAddons.length = 0;
    BookingConferencingService.setStore(new InMemoryBookingConferencingStore());
    resetConferencingFetchTransport();
    vi.clearAllMocks();
  });

  afterEach(() => {
    resetConferencingFetchTransport();
    BookingConferencingService.resetStore();
  });

  it("fails closed with PROVIDER_NOT_CONFIGURED (zero fake URLs, isSimulated: false) when non-Jitsi providers lack live OAuth connection, while keeping Jitsi live", async () => {
    const initialProviders = await BookingConferencingService.listProviders("t1");
    const jitsi = initialProviders.find((p) => p.id === "jitsi")!;
    const zoom = initialProviders.find((p) => p.id === "zoom")!;
    const gmeet = initialProviders.find((p) => p.id === "google_meet")!;
    const teams = initialProviders.find((p) => p.id === "microsoft_teams")!;
    const zoho = initialProviders.find((p) => p.id === "zoho_meeting")!;

    expect(jitsi.readiness).toBe("live");
    expect(jitsi.isSimulated).toBe(false);
    expect(zoom.readiness).toBe("unconfigured");
    expect(zoom.isSimulated).toBe(false);
    expect(gmeet.readiness).toBe("unconfigured");
    expect(teams.readiness).toBe("unconfigured");
    expect(zoho.readiness).toBe("unconfigured");

    // Even after saving clientId + clientSecret WITHOUT connecting OAuth, non-Jitsi MUST fail closed (NO fabricated URLs!)
    await BookingConferencingService.saveProviderConfig("t1", "google_meet", {
      enabled: true,
      config: { clientId: "gm-cid-only" },
      secrets: { clientSecret: "gm-csec-only" },
    });
    await BookingConferencingService.saveProviderConfig("t1", "microsoft_teams", {
      enabled: true,
      config: { clientId: "ms-cid-only" },
      secrets: { clientSecret: "ms-csec-only" },
    });

    for (const providerId of ["zoom", "google_meet", "microsoft_teams", "zoho_meeting"] as const) {
      await expect(
        BookingConferencingService.provisionMeetingRoom("t1", {
          providerId,
          title: `Unconnected ${providerId}`,
          startIso: "2027-04-01T10:00:00.000Z",
          durationMinutes: 30,
        }),
      ).rejects.toMatchObject({
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 422,
        details: expect.objectContaining({ isSimulated: false, readiness: "unconfigured" }),
      });
    }

    // Jitsi remains genuinely live out of the box with zero external OAuth
    const jitsiRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "jitsi",
      title: "Instant Standup",
      startIso: "2027-04-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(jitsiRoom.readiness).toBe("live");
    expect(jitsiRoom.isSimulated).toBe(false);
    expect(jitsiRoom.joinUrl).toMatch(/^https:\/\/meet\.jit\.si\/mhr-/);
  });

  it("provisions, updates, and cancels live Zoom, Google Meet, Microsoft Teams, and Zoho Meeting rooms with injectable HTTP transport & automatic token refresh", async () => {
    seedOAuthConnection("t1", "zoom-meeting");
    seedOAuthConnection("t1", "google-meet");
    seedOAuthConnection("t1", "microsoft-teams");
    seedOAuthConnection("t1", "zoho-meeting", { zohoRegion: "in" });

    const calls: Array<{ method: string; url: string }> = [];
    setConferencingFetchTransport((async (url: any, init?: any) => {
      const u = String(url);
      const method = String(init?.method || "GET").toUpperCase();
      calls.push({ method, url: u });

      // Token refresh endpoints
      if (u === "https://zoom.us/oauth/token") {
        return new Response(
          JSON.stringify({ access_token: "fresh-zoom", refresh_token: "rot-zoom", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({ access_token: "fresh-gmeet", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u.includes("login.microsoftonline.com/common/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({ access_token: "fresh-teams", refresh_token: "rot-teams", expires_in: 3600 }),
          { status: 200 },
        );
      }
      if (u === "https://accounts.zoho.in/oauth/v2/token") {
        return new Response(
          JSON.stringify({ access_token: "fresh-zoho", expires_in: 3600 }),
          { status: 200 },
        );
      }

      // Zoom Meeting CRUD
      if (u === "https://api.zoom.us/v2/users/me/meetings" && method === "POST") {
        return new Response(
          JSON.stringify({
            id: 90123456789,
            join_url: "https://zoom.us/j/90123456789?pwd=live",
            start_url: "https://zoom.us/s/90123456789?zak=host",
            password: "live",
          }),
          { status: 201 },
        );
      }
      if (u === "https://api.zoom.us/v2/meetings/90123456789" && method === "PATCH") {
        return new Response(null, { status: 204 });
      }
      if (u === "https://api.zoom.us/v2/meetings/90123456789" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: 90123456789,
            join_url: "https://zoom.us/j/90123456789?pwd=live",
            start_url: "https://zoom.us/s/90123456789?zak=host",
          }),
          { status: 200 },
        );
      }
      if (u === "https://api.zoom.us/v2/meetings/90123456789" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }

      // Google Meet CRUD
      if (u.includes("googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1") && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "gcal-live-1",
            hangoutLink: "https://meet.google.com/abc-mnop-xyz",
            status: "confirmed",
          }),
          { status: 200 },
        );
      }
      if (u.includes("googleapis.com/calendar/v3/calendars/primary/events/gcal-live-1") && method === "PATCH") {
        return new Response(
          JSON.stringify({
            id: "gcal-live-1",
            hangoutLink: "https://meet.google.com/abc-mnop-xyz",
            status: "confirmed",
          }),
          { status: 200 },
        );
      }
      if (u.includes("googleapis.com/calendar/v3/calendars/primary/events/gcal-live-1") && method === "DELETE") {
        return new Response(null, { status: 204 });
      }

      // Microsoft Teams CRUD
      if (u === "https://graph.microsoft.com/v1.0/me/onlineMeetings" && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "teams-live-1",
            joinWebUrl: "https://teams.microsoft.com/l/meetup-join/live-room-1",
          }),
          { status: 201 },
        );
      }
      if (u === "https://graph.microsoft.com/v1.0/me/onlineMeetings/teams-live-1" && method === "PATCH") {
        return new Response(
          JSON.stringify({
            id: "teams-live-1",
            joinWebUrl: "https://teams.microsoft.com/l/meetup-join/live-room-1",
          }),
          { status: 200 },
        );
      }
      if (u === "https://graph.microsoft.com/v1.0/me/onlineMeetings/teams-live-1" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }

      // Zoho Meeting CRUD (.in DC)
      if (u === "https://meeting.zoho.in/api/v2/user.json") {
        return new Response(
          JSON.stringify({ userDetails: { zsoid: "6009988", zuid: "4455", email: "host@zoho.in" } }),
          { status: 200 },
        );
      }
      if (u === "https://meeting.zoho.in/api/v2/6009988/sessions.json" && method === "POST") {
        return new Response(
          JSON.stringify({
            session: {
              meetingKey: "zoho-live-1",
              joinLink: "https://meeting.zoho.in/join?key=zoho-live-1",
              startLink: "https://meeting.zoho.in/start?key=zoho-live-1",
            },
          }),
          { status: 200 },
        );
      }
      if (u === "https://meeting.zoho.in/api/v2/6009988/sessions/zoho-live-1.json" && method === "PUT") {
        return new Response(
          JSON.stringify({
            session: {
              meetingKey: "zoho-live-1",
              joinLink: "https://meeting.zoho.in/join?key=zoho-live-1",
            },
          }),
          { status: 200 },
        );
      }
      if (u === "https://meeting.zoho.in/api/v2/6009988/sessions/zoho-live-1.json" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }

      return new Response("Not Found", { status: 404 });
    }) as any);

    // Verify dynamic readiness is now "live", isSimulated: false for all 5 providers
    const liveProviders = await BookingConferencingService.listProviders("t1");
    expect(liveProviders.every((p) => p.readiness === "live" && p.isSimulated === false)).toBe(true);

    // 1. Zoom live create + update + cancel (with refresh)
    const zoomRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "zoom",
      title: "Live Zoom Call",
      startIso: "2027-05-01T10:00:00.000Z",
      durationMinutes: 45,
    });
    expect(zoomRoom).toMatchObject({
      providerId: "zoom",
      readiness: "live",
      isSimulated: false,
      externalMeetingId: "90123456789",
      joinUrl: "https://zoom.us/j/90123456789?pwd=live",
    });
    const zoomUpdated = await BookingConferencingService.updateMeetingRoom("t1", "zoom", {
      externalMeetingId: "90123456789",
      topic: "Updated Zoom Call",
    });
    expect(zoomUpdated.readiness).toBe("live");
    expect(zoomUpdated.isSimulated).toBe(false);
    expect(await BookingConferencingService.cancelMeetingRoom("t1", "zoom", "90123456789")).toBe(true);

    // 2. Google Meet live create + update + cancel (with refresh)
    const gmRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "google_meet",
      title: "Live Google Meet",
      startIso: "2027-05-02T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(gmRoom).toMatchObject({
      providerId: "google_meet",
      readiness: "live",
      isSimulated: false,
      joinUrl: "https://meet.google.com/abc-mnop-xyz",
    });
    await BookingConferencingService.updateMeetingRoom("t1", "google_meet", {
      externalMeetingId: "gcal-live-1",
      topic: "Updated Google Meet",
    });
    expect(await BookingConferencingService.cancelMeetingRoom("t1", "google_meet", "gcal-live-1")).toBe(
      true,
    );

    // 3. Microsoft Teams live create + update + cancel (with refresh)
    const teamsRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "microsoft_teams",
      title: "Live Teams Sync",
      startIso: "2027-05-03T10:00:00.000Z",
      durationMinutes: 60,
    });
    expect(teamsRoom).toMatchObject({
      providerId: "microsoft_teams",
      readiness: "live",
      isSimulated: false,
      joinUrl: "https://teams.microsoft.com/l/meetup-join/live-room-1",
    });
    await BookingConferencingService.updateMeetingRoom("t1", "microsoft_teams", {
      externalMeetingId: "teams-live-1",
      topic: "Updated Teams Sync",
    });
    expect(
      await BookingConferencingService.cancelMeetingRoom("t1", "microsoft_teams", "teams-live-1"),
    ).toBe(true);

    // 4. Zoho Meeting live create + update + cancel (with regional .in refresh)
    const zohoRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "zoho_meeting",
      title: "Live Zoho Session",
      startIso: "2027-05-04T10:00:00.000Z",
      durationMinutes: 45,
    });
    expect(zohoRoom).toMatchObject({
      providerId: "zoho_meeting",
      readiness: "live",
      isSimulated: false,
      joinUrl: "https://meeting.zoho.in/join?key=zoho-live-1",
    });
    await BookingConferencingService.updateMeetingRoom("t1", "zoho_meeting", {
      externalMeetingId: "zoho-live-1",
      topic: "Updated Zoho Session",
    });
    expect(
      await BookingConferencingService.cancelMeetingRoom("t1", "zoho_meeting", "zoho-live-1"),
    ).toBe(true);

    // Verify all 4 token refresh endpoints were invoked
    expect(calls.some((c) => c.url === "https://zoom.us/oauth/token")).toBe(true);
    expect(calls.some((c) => c.url === "https://oauth2.googleapis.com/token")).toBe(true);
    expect(calls.some((c) => c.url.includes("login.microsoftonline.com/common/oauth2/v2.0/token"))).toBe(
      true,
    );
    expect(calls.some((c) => c.url === "https://accounts.zoho.in/oauth/v2/token")).toBe(true);

    // Verify VideoConferenceOrchestrator marketplace readiness reports live & isSimulated: false
    const actor: ConferencingActorContext = {
      userId: "u1",
      tenantId: "t1",
      email: "admin@tenant.test",
      roles: ["tenant_admin"],
      grantedPermissions: ["meetings.view", "meetings.create", "meetings.manage_provider"],
      deniedPermissions: [],
      isSuperAdmin: false,
      isTenantAdmin: true,
      isHrAdmin: false,
    };
    const overview = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    expect(overview.providers.every((p) => p.readiness === "live" && p.isSimulated === false)).toBe(
      true,
    );
    expect(VideoConferenceProviderRegistry.listDescriptors()).toHaveLength(4);
  });

  it("supports Zoom Server-to-Server OAuth live provisioning, fails closed on upstream 500 without fake URLs, and validates disabled/SSRF Jitsi config", async () => {
    await BookingConferencingService.saveProviderConfig("t1", "zoom", {
      enabled: true,
      config: { accountId: "zoom-s2s-acc", clientId: "zoom-s2s-cid" },
      secrets: { clientSecret: "zoom-s2s-sec" },
    });

    const providers = await BookingConferencingService.listProviders("t1");
    const zoom = providers.find((p) => p.id === "zoom")!;
    expect(zoom.readiness).toBe("live");
    expect(zoom.isSimulated).toBe(false);

    setConferencingFetchTransport((async (url: any) => {
      const u = String(url);
      if (u.startsWith("https://zoom.us/oauth/token?grant_type=account_credentials")) {
        return new Response(JSON.stringify({ access_token: "s2s-tok", expires_in: 3600 }), {
          status: 200,
        });
      }
      if (u === "https://api.zoom.us/v2/users/me/meetings") {
        return new Response(
          JSON.stringify({
            id: 77889900112,
            join_url: "https://zoom.us/j/77889900112",
            start_url: "https://zoom.us/s/77889900112",
          }),
          { status: 201 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as any);

    const s2sRoom = await BookingConferencingService.provisionMeetingRoom("t1", {
      providerId: "zoom",
      title: "S2S Live Zoom",
      startIso: "2027-06-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(s2sRoom.readiness).toBe("live");
    expect(s2sRoom.isSimulated).toBe(false);
    expect(s2sRoom.joinUrl).toBe("https://zoom.us/j/77889900112");

    // Upstream 500 -> fails closed with PROVIDER_API_ERROR (zero fake URL fallback!)
    setConferencingFetchTransport((async (url: any) => {
      if (String(url).startsWith("https://zoom.us/oauth/token")) {
        return new Response(JSON.stringify({ access_token: "s2s-tok" }), { status: 200 });
      }
      return new Response(JSON.stringify({ message: "Zoom internal error" }), { status: 500 });
    }) as any);

    await expect(
      BookingConferencingService.provisionMeetingRoom("t1", {
        providerId: "zoom",
        title: "Should Fail Closed",
        startIso: "2027-06-01T11:00:00.000Z",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ code: "PROVIDER_API_ERROR", statusCode: 500 });

    // Disabled Jitsi fails closed with PROVIDER_NOT_CONFIGURED
    await BookingConferencingService.saveProviderConfig("t1", "jitsi", {
      enabled: false,
      config: { serverUrl: "https://meet.jit.si" },
    });
    await expect(
      BookingConferencingService.provisionMeetingRoom("t1", {
        providerId: "jitsi",
        title: "Disabled Jitsi",
        startIso: "2027-06-01T12:00:00.000Z",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED", statusCode: 422 });

    // Custom Jitsi serverUrl is respected on updateMeetingRoom & saveProviderConfig preserves oauthConnected/readiness
    BookingConferencingService.setDnsLookup(async () => [{ address: "93.184.216.34", family: 4 }]);
    await BookingConferencingService.saveProviderConfig("t1", "jitsi", {
      enabled: true,
      config: { serverUrl: "https://jitsi.company.example" },
    });
    const jitsiUpdated = await BookingConferencingService.updateMeetingRoom("t1", "jitsi", {
      externalMeetingId: "mhr-room-123",
      topic: "Updated Jitsi",
    });
    expect(jitsiUpdated.joinUrl).toBe("https://jitsi.company.example/mhr-room-123");
    BookingConferencingService.setDnsLookup(undefined);

    seedOAuthConnection("t1", "google-meet");
    const savedGmeetView = await BookingConferencingService.saveProviderConfig("t1", "google_meet", {
      enabled: true,
      config: { clientId: "gm-cid-live" },
      secrets: { clientSecret: "gm-csec-live" },
    });
    expect(savedGmeetView.oauthConnected).toBe(true);
    expect(savedGmeetView.readiness).toBe("live");
    expect(savedGmeetView.isSimulated).toBe(false);
  });
});
