import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockPrisma, encryptMock, decryptMock, sentEmails, notificationsSent, auditLogs } = vi.hoisted(() => {
  const settings = new Map<string, any>();
  const addons: any[] = [];
  const tenantAddons: any[] = [];
  const calendarEvents: any[] = [];
  const emails: any[] = [];
  const notifs: any[] = [];
  const audits: any[] = [];
  let seq = 1;

  const makeKey = (where: any) =>
    `${where.scope || ""}:${where.scopeId ?? "null"}:${where.group || ""}:${where.key || ""}`;

  return {
    sentEmails: emails,
    notificationsSent: notifs,
    auditLogs: audits,
    encryptMock: vi.fn((plain: string) => ({
      ciphertext: Buffer.from(plain, "utf8").toString("base64"),
      iv: "iv-vc-test",
      authTag: "tag-vc-test",
      keyVersion: 1,
    })),
    decryptMock: vi.fn((ciphertext: string) => Buffer.from(ciphertext, "base64").toString("utf8")),
    mockPrisma: {
      __settings: settings,
      __addons: addons,
      __tenantAddons: tenantAddons,
      __calendarEvents: calendarEvents,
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
        findFirst: vi.fn(async ({ where }: any) => {
          return settings.get(makeKey(where)) || null;
        }),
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
          for (const [k, v] of settings.entries()) {
            if (v.id === where.id) {
              const updated = { ...v, ...data };
              settings.set(k, updated);
              return updated;
            }
          }
          throw new Error("Setting row not found");
        }),
      },
      calendarEvent: {
        create: vi.fn(async ({ data }: any) => {
          const ev = { id: `cal-${seq++}`, ...data };
          calendarEvents.push(ev);
          return ev;
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          for (let i = 0; i < calendarEvents.length; i++) {
            if (calendarEvents[i].id === where.id && calendarEvents[i].tenantId === where.tenantId) {
              calendarEvents[i] = { ...calendarEvents[i], ...data };
            }
          }
          return { count: 1 };
        }),
      },
      auditLog: {
        create: vi.fn(async ({ data }: any) => {
          audits.push(data);
          return { id: `aud-${seq++}`, ...data };
        }),
      },
      notification: {
        findMany: vi.fn(async () => []),
        create: vi.fn(async ({ data }: any) => {
          notifs.push(data);
          return { id: `notif-${seq++}`, ...data };
        }),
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

vi.mock("../lib/email", () => ({
  getDynamicEmailConfig: vi.fn(async () => ({
    appName: "MasterHRMS",
    smtpHost: "smtp.test.local",
    smtpPort: 587,
    smtpUser: "no-reply@masterhrms.test",
    smtpPass: "secret-smtp",
    smtpFromName: "MasterHRMS",
    smtpFromEmail: "no-reply@masterhrms.test",
  })),
  MailerFactory: {
    testTransport: true,
    getTransporter: vi.fn(async () => ({
      sendMail: vi.fn(async (msg: any) => {
        sentEmails.push(msg);
        return { messageId: `msg-${sentEmails.length}` };
      }),
    })),
  },
}));

import { VideoConferenceOrchestrator } from "../services/video-conferencing/conferencing-orchestrator.service";
import { VideoConferenceProviderRegistry } from "../services/video-conferencing/provider-registry";
import { ConferencingWebhookService } from "../services/video-conferencing/conferencing-webhook.service";
import { ConferencingSyncService } from "../services/video-conferencing/conferencing-sync.service";
import { VideoConferenceError } from "../services/video-conferencing/types";
import type { ConferencingActorContext } from "../services/video-conferencing/conferencing-rbac.service";

function makeActor(overrides: Partial<ConferencingActorContext> = {}): ConferencingActorContext {
  return {
    userId: "user-1",
    tenantId: "tenant-a",
    email: "recruiter@tenant-a.test",
    roles: ["employee"],
    grantedPermissions: ["meetings.view", "meetings.create", "meetings.edit", "meetings.reschedule", "meetings.cancel", "meetings.invite_external"],
    deniedPermissions: [],
    isSuperAdmin: false,
    isTenantAdmin: false,
    isHrAdmin: false,
    employeeId: "emp-1",
    ...overrides,
  };
}

function seedConnectedProvider(
  tenantId: string,
  oauthKey: "zoom-meeting" | "google-meet" | "zoho-meeting" | "microsoft-teams",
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
      connectedAccountEmail: `host@${tenantId}.test`,
      tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      accessTokenEnc: encryptMock(`${oauthKey}-token`),
      refreshTokenEnc: encryptMock(`${oauthKey}-refresh`),
      clientId: `${oauthKey}-cid`,
      clientSecretEnc: encryptMock(`${oauthKey}-csec`),
      ...extra,
    },
  });
}

describe("Video Conferencing Enterprise Ecosystem", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockPrisma.__settings.clear();
    mockPrisma.__addons.length = 0;
    mockPrisma.__tenantAddons.length = 0;
    mockPrisma.__calendarEvents.length = 0;
    sentEmails.length = 0;
    notificationsSent.length = 0;
    auditLogs.length = 0;
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("exposes 4 independent active adapters + Future Coming Soon providers in Registry & Marketplace", async () => {
    const descriptors = VideoConferenceProviderRegistry.listDescriptors();
    expect(descriptors.map((d) => d.id)).toEqual([
      "zoom",
      "google-meet",
      "zoho-meeting",
      "microsoft-teams",
    ]);

    const overview = await VideoConferenceOrchestrator.getMarketplaceOverview(makeActor());
    expect(overview.providers).toHaveLength(4);
    expect(overview.providers.every((p) => p.entitlement.entitled === false)).toBe(true);
    expect(overview.futureProviders.map((f) => f.id)).toContain("jitsi-meet");
    expect(overview.moduleRoutes.some((m) => m.route === "/hr/recruitment/interviews")).toBe(true);
  });

  it("enforces independent addon entitlement & separates entitlement vs OAuth connection vs user RBAC", async () => {
    mockPrisma.__tenantAddons.push({
      tenantId: "tenant-a",
      addonSlug: "zoom",
      status: "active",
    });

    const actor = makeActor({ tenantId: "tenant-a" });
    const overviewBeforePlatform = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    const zoomUnconfigured = overviewBeforePlatform.providers.find((p) => p.id === "zoom")!;
    expect(zoomUnconfigured.setupStage).toBe("needs_platform_config");

    // Seed platform OAuth client config -> now Zoom shows needs_oauth_connection while Teams remains locked
    mockPrisma.__settings.set("PLATFORM:null:platform_productivity_oauth:zoom", {
      id: "plat-zoom-1",
      scope: "PLATFORM",
      scopeId: null,
      group: "platform_productivity_oauth",
      key: "zoom",
      valueJson: { enabled: true, clientId: "plat-zoom-cid", clientSecretEnc: encryptMock("plat-zoom-sec") },
    });

    const overview = await VideoConferenceOrchestrator.getMarketplaceOverview(actor);
    const zoom = overview.providers.find((p) => p.id === "zoom")!;
    const teams = overview.providers.find((p) => p.id === "microsoft-teams")!;

    expect(zoom.entitlement.entitled).toBe(true);
    expect(zoom.connection.connected).toBe(false);
    expect(zoom.setupStage).toBe("needs_oauth_connection");
    expect(teams.entitlement.entitled).toBe(false);
    expect(teams.setupStage).toBe("addon_locked");

    // Scheduling locked addon fails loudly with 403 ADDON_NOT_ENTITLED
    await expect(
      VideoConferenceOrchestrator.scheduleMeeting(actor, {
        title: "Locked Teams Call",
        mode: "online",
        providerId: "microsoft-teams",
        startIso: "2027-01-15T10:00:00.000Z",
        durationMinutes: 45,
        sourceModule: "projects",
        projectId: "proj-1",
      }),
    ).rejects.toMatchObject({ code: "ADDON_NOT_ENTITLED", statusCode: 403 });
  });

  it("NEVER generates fake or simulated links when external provider API fails or is disconnected", async () => {
    mockPrisma.__tenantAddons.push({ tenantId: "tenant-a", addonSlug: "google-meet", status: "active" });

    // Case 1: Entitled but OAuth not connected -> must throw PROVIDER_NOT_CONNECTED
    await expect(
      VideoConferenceOrchestrator.scheduleMeeting(makeActor(), {
        title: "Candidate Round 1",
        mode: "online",
        providerId: "google-meet",
        startIso: "2027-01-15T11:00:00.000Z",
        durationMinutes: 45,
        sourceModule: "recruitment",
      }),
    ).rejects.toMatchObject({ code: "PROVIDER_NOT_CONNECTED", statusCode: 422 });

    // Case 2: OAuth connected but remote Google API returns HTTP 500 -> must throw PROVIDER_API_ERROR (NO fake URL!)
    seedConnectedProvider("tenant-a", "google-meet");
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Upstream 500" } }), { status: 500 })) as any;

    await expect(
      VideoConferenceOrchestrator.scheduleMeeting(makeActor(), {
        title: "Candidate Round 1",
        mode: "online",
        providerId: "google-meet",
        startIso: "2027-01-15T11:00:00.000Z",
        durationMinutes: 45,
        sourceModule: "recruitment",
      }),
    ).rejects.toMatchObject({ code: "PROVIDER_API_ERROR" });
    expect(sentEmails).toHaveLength(0);
  });

  it("enforces RBAC & explicit DENY override precedence even over admin or ALLOW role grants", async () => {
    mockPrisma.__tenantAddons.push({ tenantId: "tenant-a", addonSlug: "zoom", status: "active" });
    seedConnectedProvider("tenant-a", "zoom-meeting");

    // Denied meetings.create blocks scheduling
    const deniedCreateActor = makeActor({
      isTenantAdmin: true,
      deniedPermissions: ["meetings.create"],
    });
    await expect(
      VideoConferenceOrchestrator.scheduleMeeting(deniedCreateActor, {
        title: "Denied Scheduling",
        mode: "online",
        providerId: "zoom",
        startIso: "2027-01-15T12:00:00.000Z",
        durationMinutes: 30,
        sourceModule: "hr_meetings",
      }),
    ).rejects.toMatchObject({ code: "RBAC_PERMISSION_DENIED", statusCode: 403 });

    // Denied meetings.invite_external blocks external guests even with meetings.manage_all
    const deniedExternalActor = makeActor({
      grantedPermissions: ["meetings.manage_all", "meetings.create"],
      deniedPermissions: ["meetings.invite_external"],
    });
    await expect(
      VideoConferenceOrchestrator.scheduleMeeting(deniedExternalActor, {
        title: "Blocked External Guest",
        mode: "online",
        providerId: "zoom",
        startIso: "2027-01-15T12:00:00.000Z",
        durationMinutes: 30,
        sourceModule: "crm",
        externalAttendees: [{ email: "client@external.test", name: "Client", role: "client" }],
      }),
    ).rejects.toMatchObject({ code: "RBAC_PERMISSION_DENIED", statusCode: 403 });
  });

  it("provisions live Google Meet, sends external ICS invites WITHOUT hostUrl, handles RSVP, reschedule & cancel", async () => {
    mockPrisma.__tenantAddons.push({ tenantId: "tenant-a", addonSlug: "google-meet", status: "active" });
    seedConnectedProvider("tenant-a", "google-meet");

    const calls: Array<{ url: string; method: string }> = [];
    global.fetch = vi.fn(async (url: any, init?: any) => {
      const m = String(init?.method || "GET").toUpperCase();
      calls.push({ url: String(url), method: m });
      if (m === "POST" && String(url).includes("googleapis.com/calendar/v3/calendars")) {
        return new Response(
          JSON.stringify({
            id: "gcal-evt-99",
            hangoutLink: "https://meet.google.com/xyz-abcd-efg",
            status: "confirmed",
          }),
          { status: 200 },
        );
      }
      if (m === "PATCH") {
        return new Response(
          JSON.stringify({
            id: "gcal-evt-99",
            hangoutLink: "https://meet.google.com/xyz-abcd-efg",
            status: "confirmed",
          }),
          { status: 200 },
        );
      }
      if (m === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const actor = makeActor({ userId: "host-user-1", employeeId: "emp-host" });
    const created = await VideoConferenceOrchestrator.scheduleMeeting(actor, {
      title: "Senior Engineer Technical Interview",
      mode: "online",
      providerId: "google-meet",
      startIso: "2027-02-01T09:00:00.000Z",
      durationMinutes: 60,
      timezone: "Asia/Kolkata",
      sourceModule: "recruitment",
      interviewId: "int-123",
      internalEmployeeIds: ["emp-host"],
      idempotencyKey: "idem-int-123",
      externalAttendees: [
        { email: "candidate@example.com", name: "Ada Lovelace", role: "candidate" },
      ],
    });

    expect(created.joinUrl).toBe("https://meet.google.com/xyz-abcd-efg");
    expect(created.hostUrl).toContain("authuser=0"); // visible to host
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("candidate@example.com");
    // Security invariant: hostUrl MUST NOT appear in guest email HTML/text/ICS!
    expect(sentEmails[0].html).not.toContain("authuser=0");
    expect(sentEmails[0].attachments?.[0]?.filename).toBe("invite.ics");

    // Non-host viewer cannot see hostUrl
    const viewer = makeActor({ userId: "other-viewer", employeeId: "emp-host", grantedPermissions: ["meetings.view"] });
    const list = await VideoConferenceOrchestrator.listMeetings(viewer);
    expect(list[0].hostUrl).toBeNull();

    // Idempotency duplicate call does not trigger another API call
    const dup = await VideoConferenceOrchestrator.scheduleMeeting(actor, {
      title: "Senior Engineer Technical Interview",
      mode: "online",
      providerId: "google-meet",
      startIso: "2027-02-01T09:00:00.000Z",
      durationMinutes: 60,
      sourceModule: "recruitment",
      idempotencyKey: "idem-int-123",
    });
    expect(dup.id).toBe(created.id);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);

    // External guest RSVP works via rsvpToken
    const fullStored = await ConferencingSyncService.findById("tenant-a", created.id);
    const token = fullStored!.externalInvitations[0].rsvpToken;
    const rsvp = await VideoConferenceOrchestrator.respondExternalRsvp({
      tenantId: "tenant-a",
      rsvpToken: token,
      status: "accepted",
    });
    expect(rsvp.rsvpStatus).toBe("accepted");

    // Reschedule updates Google Calendar event and sends updated email
    const rescheduled = await VideoConferenceOrchestrator.rescheduleMeeting(actor, created.id, {
      startIso: "2027-02-02T10:30:00.000Z",
      durationMinutes: 45,
    });
    expect(rescheduled.durationMinutes).toBe(45);
    expect(calls.some((c) => c.method === "PATCH")).toBe(true);

    // Cancel deletes Google Calendar event and sends cancellation email
    const cancelled = await VideoConferenceOrchestrator.cancelMeeting(actor, created.id, {
      reason: "Role filled",
    });
    expect(cancelled.status).toBe("cancelled");
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    expect(sentEmails).toHaveLength(3);
  });

  it("supports Zoho India DC & Microsoft Teams lifecycle + multi-tenant isolation & webhook dedup", async () => {
    mockPrisma.__tenantAddons.push(
      { tenantId: "tenant-b", addonSlug: "zoho", status: "active" },
      { tenantId: "tenant-b", addonSlug: "microsoft-teams", status: "active" },
    );
    seedConnectedProvider("tenant-b", "zoho-meeting", { zohoRegion: "in" });
    seedConnectedProvider("tenant-b", "microsoft-teams");

    global.fetch = vi.fn(async (url: any, init?: any) => {
      const u = String(url);
      if (u === "https://meeting.zoho.in/api/v2/user.json") {
        return new Response(JSON.stringify({ userDetails: { zsoid: "6001122", zuid: "9901", email: "host@zoho.in" } }), { status: 200 });
      }
      if (u.includes("meeting.zoho.in/api/v2/6001122/sessions.json") && init?.method === "POST") {
        return new Response(JSON.stringify({ session: { meetingKey: "zkey-77", joinLink: "https://meeting.zoho.in/join?key=zkey-77", startLink: "https://meeting.zoho.in/start?key=zkey-77" } }), { status: 200 });
      }
      if (u === "https://graph.microsoft.com/v1.0/me/onlineMeetings" && init?.method === "POST") {
        return new Response(JSON.stringify({ id: "teams-id-55", joinWebUrl: "https://teams.microsoft.com/l/meetup-join/teams-id-55" }), { status: 201 });
      }
      return new Response("Not Found", { status: 404 });
    }) as any;

    const actorB = makeActor({ tenantId: "tenant-b", userId: "user-b" });
    const zohoMeeting = await VideoConferenceOrchestrator.scheduleMeeting(actorB, {
      title: "Zoho Client Onboarding",
      mode: "online",
      providerId: "zoho-meeting",
      startIso: "2027-03-10T08:00:00.000Z",
      durationMinutes: 60,
      sourceModule: "crm",
    });
    expect(zohoMeeting.joinUrl).toBe("https://meeting.zoho.in/join?key=zkey-77");

    const teamsMeeting = await VideoConferenceOrchestrator.scheduleMeeting(actorB, {
      title: "Teams Sprint Review",
      mode: "online",
      providerId: "microsoft-teams",
      startIso: "2027-03-10T10:00:00.000Z",
      durationMinutes: 45,
      sourceModule: "projects",
      projectId: "proj-b",
    });
    expect(teamsMeeting.joinUrl).toBe("https://teams.microsoft.com/l/meetup-join/teams-id-55");

    // Cross-tenant isolation check: Tenant A actor cannot read or cancel Tenant B meeting
    const actorA = makeActor({ tenantId: "tenant-a", isTenantAdmin: true });
    await expect(
      VideoConferenceOrchestrator.cancelMeeting(actorA, teamsMeeting.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });

    // Normalized webhook cancellation + idempotent deduplication
    const firstWh = await ConferencingWebhookService.handleNormalizedWebhook({
      providerId: "microsoft-teams",
      tenantId: "tenant-b",
      eventId: "wh-evt-1",
      eventType: "meeting.cancelled",
      externalMeetingId: "teams-id-55",
      status: "cancelled",
    });
    expect(firstWh).toEqual({ deduplicated: false, updated: true, meetingId: teamsMeeting.id });

    const dupWh = await ConferencingWebhookService.handleNormalizedWebhook({
      providerId: "microsoft-teams",
      tenantId: "tenant-b",
      eventId: "wh-evt-1",
      eventType: "meeting.cancelled",
      externalMeetingId: "teams-id-55",
      status: "cancelled",
    });
    expect(dupWh).toEqual({ deduplicated: true, updated: false });
  });
});
