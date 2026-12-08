import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultService } from "../security/credential-vault.service";
import { SsrfGuardError, type DnsLookupFn } from "../security/ssrf-guard.service";

const mockSettingStore = vi.hoisted(() => new Map<string, any>());

function settingMapKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => ({
  setting: {
    findFirst: vi.fn(async (args: any) => {
      const w = args?.where || {};
      const entry = mockSettingStore.get(settingMapKey(w.scope || "TENANT", w.scopeId, w.key));
      if (!entry) return null;
      if (w.group && entry.group !== w.group) return null;
      return entry;
    }),
    upsert: vi.fn(async (args: any) => {
      const uniq = args?.where?.scope_scopeId_key;
      const k = settingMapKey(uniq.scope, uniq.scopeId, uniq.key);
      const existing = mockSettingStore.get(k);
      const now = new Date();
      const record = existing
        ? { ...existing, ...args.update, updatedAt: now }
        : { id: `set_${mockSettingStore.size + 1}`, ...args.create, createdAt: now, updatedAt: now };
      mockSettingStore.set(k, record);
      return record;
    }),
    create: vi.fn(async (args: any) => {
      const d = args.data;
      const k = settingMapKey(d.scope || "TENANT", d.scopeId, d.key);
      const now = new Date();
      const record = { id: `set_${mockSettingStore.size + 1}`, ...d, createdAt: now, updatedAt: now };
      mockSettingStore.set(k, record);
      return record;
    }),
    update: vi.fn(async (args: any) => {
      for (const [k, v] of mockSettingStore.entries()) {
        if (v.id === args?.where?.id) {
          const updated = { ...v, ...args.data, updatedAt: new Date() };
          mockSettingStore.set(k, updated);
          return updated;
        }
      }
      return null;
    }),
  },
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
    }
    return next();
  },
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  BookingConferencingError,
  BookingConferencingService,
  InMemoryBookingConferencingStore,
  VIDEO_CONFERENCING_PROVIDERS,
  VIDEO_CONFERENCING_PROVIDER_IDS,
  type VideoConferencingProviderId,
} from "../booking-conferencing.service";
import { calendarRouter } from "../../routes/calendar.routes";

const publicDnsLookup: DnsLookupFn = async (hostname) => {
  if (hostname === "rebind-imds.evil.test") {
    return [{ address: "169.254.169.254", family: 4 }];
  }
  if (hostname === "rebind-private.evil.test") {
    return [{ address: "10.0.0.42", family: 4 }];
  }
  return [{ address: "93.184.216.34", family: 4 }];
};

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; text: string }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral test port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload !== undefined
              ? {
                  "Content-Type": "application/json",
                  "Content-Length": Buffer.byteLength(payload),
                }
              : {}),
            ...headers,
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = JSON.parse(text);
            } catch {
              json = null;
            }
            server.close(() => resolve({ status: res.statusCode || 500, json, text }));
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  });
}

function buildCalendarTestApp(user?: { userId: string; tenantId: string; roles: string[] }): express.Express {
  const app = express();
  app.use(express.json());
  if (user) {
    app.use((req: any, _res, next) => {
      req.user = user;
      next();
    });
  }
  app.use("/api/calendar", calendarRouter);
  return app;
}

describe("Plan 4.3 — Appointment Booking Slot Engine & Unified 6-Provider Video Conferencing Hub", () => {
  const originalEnv = { ...process.env };
  let store: InMemoryBookingConferencingStore;

  beforeEach(() => {
    process.env = { ...originalEnv };
    mockSettingStore.clear();
    store = new InMemoryBookingConferencingStore();
    BookingConferencingService.setStore(store);
    BookingConferencingService.setDnsLookup(publicDnsLookup);
    vi.clearAllMocks();
  });

  afterEach(() => {
    BookingConferencingService.resetStore();
    BookingConferencingService.resetDnsLookup();
    process.env = { ...originalEnv };
  });

  // ── 1. Unified 6-Provider Video Conferencing Hub ─────────────────────────
  describe("Unified 6-Provider Video Conferencing Hub", () => {
    it("registers all 6 exact WorkDo video conferencing providers", async () => {
      expect(VIDEO_CONFERENCING_PROVIDERS).toHaveLength(6);
      expect(VIDEO_CONFERENCING_PROVIDERS.map((p) => p.id)).toEqual([
        "zoom",
        "google_meet",
        "jitsi",
        "zoho_meeting",
        "livestorm",
        "whereby",
      ]);
      expect(VIDEO_CONFERENCING_PROVIDER_IDS).toHaveLength(6);

      const listed = await BookingConferencingService.listProviders("tenant-a");
      expect(listed).toHaveLength(6);
      for (const p of listed) {
        expect(p.configured).toBe(false);
        expect(p.enabled).toBe(false);
        expect(p.maskedSecrets).toEqual({});
      }
    });

    it("encrypts secrets via CredentialVaultService with tenant AAD and returns strictly masked reads for all 6 providers", async () => {
      const tenantId = "tenant-vault-1";
      const providerConfigs: Record<VideoConferencingProviderId, Record<string, any>> = {
        zoom: {
          accountId: "acct_zoom_01",
          clientId: "cid_zoom_01",
          clientSecret: "zoom_super_secret_token_9012",
          webhookSecret: "zoom_wh_secret_7788",
        },
        google_meet: {
          clientId: "gmeet-client-id.apps.googleusercontent.com",
          clientSecret: "GOCSPX-google-meet-secret-4567",
          calendarId: "interviews@acme.com",
        },
        jitsi: {
          serverUrl: "https://meet.acme-hrms.example/",
          jwtAppId: "acme-jitsi-app",
          jwtSecret: "jitsi_jwt_signing_secret_3344",
        },
        zoho_meeting: {
          clientId: "1000.ZOHOCLIENT",
          clientSecret: "zoho_secret_key_value_5566",
          orgId: "org_789012",
          dataCenter: "eu",
        },
        livestorm: {
          apiToken: "ls_live_token_abcdef_8899",
          defaultOwnerEmail: "host@acme.com",
        },
        whereby: {
          apiKey: "wb_live_api_key_xyz_2211",
          roomMode: "group",
          subdomain: "acme-rooms",
        },
      };

      const rawSecrets = [
        "zoom_super_secret_token_9012",
        "zoom_wh_secret_7788",
        "GOCSPX-google-meet-secret-4567",
        "jitsi_jwt_signing_secret_3344",
        "zoho_secret_key_value_5566",
        "ls_live_token_abcdef_8899",
        "wb_live_api_key_xyz_2211",
      ];

      for (const providerId of VIDEO_CONFERENCING_PROVIDER_IDS) {
        const saved = await BookingConferencingService.saveProviderConfig(
          tenantId,
          providerId,
          providerConfigs[providerId],
          "admin-1"
        );
        expect(saved.configured).toBe(true);
        expect(saved.enabled).toBe(true);
        const serializedResponse = JSON.stringify(saved);
        for (const secret of rawSecrets) {
          expect(serializedResponse).not.toContain(secret);
        }
      }

      // Inspect raw stored records: every provider holds a v1 GCM envelope and ZERO plaintext secrets
      const rawStored = store.getRawProviderConfigs(tenantId);
      const serializedStored = JSON.stringify(rawStored);
      for (const secret of rawSecrets) {
        expect(serializedStored).not.toContain(secret);
      }

      for (const providerId of VIDEO_CONFERENCING_PROVIDER_IDS) {
        const entry = rawStored[providerId];
        expect(entry?.encryptedSecrets).toBeTruthy();
        expect(CredentialVaultService.isEncryptedEnvelope(entry!.encryptedSecrets)).toBe(true);

        // Tenant AAD enforcement: decrypting under a different tenant MUST fail
        expect(() =>
          CredentialVaultService.decryptJson("tenant-attacker", `conferencing:${providerId}`, entry!.encryptedSecrets!)
        ).toThrow(/Failed to decrypt/i);
      }

      // Verify masked reads from listProviders()
      const listed = await BookingConferencingService.listProviders(tenantId);
      const byId = Object.fromEntries(listed.map((p) => [p.id, p])) as Record<
        VideoConferencingProviderId,
        (typeof listed)[number]
      >;

      expect(byId.zoom.maskedSecrets.clientSecret).toBe("****...9012");
      expect(byId.zoom.maskedSecrets.webhookSecret).toBe("****...7788");
      expect(byId.google_meet.maskedSecrets.clientSecret).toBe("****...4567");
      expect(byId.jitsi.config.serverUrl).toBe("https://meet.acme-hrms.example");
      expect(byId.jitsi.maskedSecrets.jwtSecret).toBe("****...3344");
      expect(byId.zoho_meeting.maskedSecrets.clientSecret).toBe("****...5566");
      expect(byId.livestorm.maskedSecrets.apiToken).toBe("****...8899");
      expect(byId.whereby.maskedSecrets.apiKey).toBe("****...2211");

      // Partial update passing a masked placeholder preserves the existing encrypted secret
      const updatedZoom = await BookingConferencingService.saveProviderConfig(
        tenantId,
        "zoom",
        { accountId: "acct_zoom_02", clientSecret: "****...9012" },
        "admin-2"
      );
      expect(updatedZoom.config.accountId).toBe("acct_zoom_02");
      expect(updatedZoom.maskedSecrets.clientSecret).toBe("****...9012");

      const decryptedAfterUpdate = CredentialVaultService.decryptJson<Record<string, string>>(
        tenantId,
        "conferencing:zoom",
        store.getRawProviderConfigs(tenantId).zoom!.encryptedSecrets!
      );
      expect(decryptedAfterUpdate.clientSecret).toBe("zoom_super_secret_token_9012");
    });

    it("blocks SSRF payloads on self-hosted Jitsi serverUrl and custom webhookUrl", async () => {
      const maliciousUrls = [
        "http://169.254.169.254",
        "https://169.254.169.254/latest/meta-data/",
        "http://127.0.0.1",
        "https://127.0.0.1:8443",
        "https://localhost/jitsi",
        "https://10.0.0.15/jitsi",
        "https://[::1]/jitsi",
        "https://rebind-imds.evil.test",
        "https://rebind-private.evil.test",
      ];

      for (const badUrl of maliciousUrls) {
        await expect(
          BookingConferencingService.saveProviderConfig("tenant-ssrf", "jitsi", {
            serverUrl: badUrl,
          })
        ).rejects.toThrow(SsrfGuardError);
      }

      // Webhook URLs on other providers are also SSRF-guarded
      await expect(
        BookingConferencingService.saveProviderConfig("tenant-ssrf", "zoom", {
          accountId: "acct_1",
          clientId: "cid_1",
          clientSecret: "zoom_secret_123456789",
          webhookUrl: "http://169.254.169.254/hook",
        })
      ).rejects.toThrow(SsrfGuardError);
    });

    it("provisions deterministic meeting rooms with provider-formatted links and RFC-5545 .ics across all 6 providers", async () => {
      const tenantId = "tenant-rooms";
      await BookingConferencingService.saveProviderConfig(tenantId, "jitsi", {
        serverUrl: "https://video.company.example",
      });
      await BookingConferencingService.saveProviderConfig(tenantId, "zoho_meeting", {
        clientId: "z_cid",
        clientSecret: "zoho_secret_key_12345",
        orgId: "z_org_1",
        dataCenter: "eu",
      });
      await BookingConferencingService.saveProviderConfig(tenantId, "whereby", {
        apiKey: "whereby_api_key_12345",
        subdomain: "hr-team",
      });

      const baseInput = {
        title: "Technical Panel Interview",
        startIso: "2026-06-15T10:00:00.000Z",
        durationMinutes: 45,
        hostEmail: "recruiter@company.example",
      };

      const zoomRoom1 = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "zoom",
      });
      const zoomRoom2 = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "zoom",
      });
      expect(zoomRoom1.joinUrl).toBe(zoomRoom2.joinUrl);
      expect(zoomRoom1.joinUrl).toMatch(/^https:\/\/zoom\.us\/j\/\d{11}\?pwd=[A-Z0-9]{6}$/);
      expect(zoomRoom1.hostUrl).toMatch(/^https:\/\/zoom\.us\/s\/\d{11}\?role=host&pwd=[A-Z0-9]{6}$/);
      expect(zoomRoom1.passcode).toMatch(/^[A-Z0-9]{6}$/);
      expect(zoomRoom1.ics).toContain("BEGIN:VCALENDAR");
      expect(zoomRoom1.ics).toContain("BEGIN:VEVENT");
      expect(zoomRoom1.ics).toContain("DTSTART:20260615T100000Z");
      expect(zoomRoom1.ics).toContain("DTEND:20260615T104500Z");
      expect(zoomRoom1.ics).toContain(`URL:${zoomRoom1.joinUrl}`);
      expect(zoomRoom1.ics).toContain("END:VCALENDAR");

      const gmeet = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "google_meet",
      });
      expect(gmeet.joinUrl).toMatch(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);

      const jitsi = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "jitsi",
      });
      expect(jitsi.joinUrl).toMatch(/^https:\/\/video\.company\.example\/mhr-[a-f0-9]{12}$/);

      const zoho = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "zoho_meeting",
      });
      expect(zoho.joinUrl).toMatch(/^https:\/\/meeting\.zoho\.eu\/meeting\/join\?key=\d{10}$/);

      const livestorm = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "livestorm",
      });
      expect(livestorm.joinUrl).toMatch(/^https:\/\/app\.livestorm\.co\/p\/ls-[a-f0-9]{12}$/);

      const whereby = await BookingConferencingService.provisionMeetingRoom(tenantId, {
        ...baseInput,
        providerId: "whereby",
      });
      expect(whereby.joinUrl).toMatch(/^https:\/\/hr-team\.whereby\.com\/wb-[a-f0-9]{12}$/);
    });
  });

  // ── 2. Appointment / Booking Slot Engine ─────────────────────────────────
  describe("Appointment / Booking Slot Engine", () => {
    it("computes weekday availability slices with timezone-accurate UTC ISO timestamps", async () => {
      const tenantId = "tenant-slots";
      // 2026-06-15 is a Monday (weekday = 1); 2026-06-14 is a Sunday (weekday = 0)
      await BookingConferencingService.saveBookingType(tenantId, {
        slug: "hr-screening",
        title: "HR Screening Call",
        hostName: "Priya Sharma",
        hostEmail: "priya@acme.example",
        timezone: "Asia/Kolkata", // UTC+05:30
        durationMinutes: 30,
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 0,
        maxBookingsPerDay: 10,
        conferenceProvider: "google_meet",
        weeklyAvailability: {
          1: [{ start: "09:00", end: "11:00" }],
        },
      });

      const mondaySlots = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "hr-screening",
        "2026-06-15"
      );
      expect(mondaySlots.weekday).toBe(1);
      expect(mondaySlots.slots).toHaveLength(4);
      expect(mondaySlots.slots.map((s) => `${s.startTime}-${s.endTime}`)).toEqual([
        "09:00-09:30",
        "09:30-10:00",
        "10:00-10:30",
        "10:30-11:00",
      ]);
      // 09:00 Asia/Kolkata (+05:30) == 03:30 UTC
      expect(mondaySlots.slots[0].startIso).toBe("2026-06-15T03:30:00.000Z");
      expect(mondaySlots.slots[0].endIso).toBe("2026-06-15T04:00:00.000Z");

      // Sunday (closed) yields zero slots
      const sundaySlots = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "hr-screening",
        "2026-06-14"
      );
      expect(sundaySlots.weekday).toBe(0);
      expect(sundaySlots.slots).toEqual([]);
    });

    it("enforces before/after buffers, rejects double-booking with HTTP 409 SLOT_ALREADY_BOOKED, and releases slot immediately on cancellation", async () => {
      const tenantId = "tenant-buffers";
      await BookingConferencingService.saveBookingType(tenantId, {
        slug: "discovery-30",
        title: "30-Min Discovery",
        hostName: "Alex Mercer",
        hostEmail: "alex@acme.example",
        timezone: "UTC",
        durationMinutes: 30,
        bufferBeforeMinutes: 15,
        bufferAfterMinutes: 15,
        maxBookingsPerDay: 5,
        conferenceProvider: "zoom",
        weeklyAvailability: {
          1: [{ start: "09:00", end: "12:00" }],
        },
      });

      // Initially 6 open slots: 09:00, 09:30, 10:00, 10:30, 11:00, 11:30
      const initial = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "discovery-30",
        "2026-06-15"
      );
      expect(initial.slots.map((s) => s.startTime)).toEqual([
        "09:00",
        "09:30",
        "10:00",
        "10:30",
        "11:00",
        "11:30",
      ]);

      // Book 10:00-10:30
      const booked = await BookingConferencingService.bookAppointment(tenantId, "discovery-30", {
        dateYmd: "2026-06-15",
        startTime: "10:00",
        inviteeName: "Jordan Lee",
        inviteeEmail: "jordan@client.example",
        notes: "Interested in enterprise HRMS rollout",
      });

      expect(booked.booking.status).toBe("confirmed");
      expect(booked.joinUrl).toMatch(/^https:\/\/zoom\.us\/j\//);
      expect(booked.cancelToken).toHaveLength(48);
      expect((booked.booking as any).cancelTokenHash).toBeUndefined();
      expect(booked.ics).toContain("BEGIN:VCALENDAR");
      expect(booked.ics).toContain(booked.joinUrl!);

      // With 15m before & after buffers, 09:30 (ends 10:00, overlaps 09:45-10:00),
      // 10:00 (exact slot), and 10:30 (starts 10:30, overlaps 10:30-10:45) are blocked.
      const afterBooking = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "discovery-30",
        "2026-06-15"
      );
      expect(afterBooking.slots.map((s) => s.startTime)).toEqual(["09:00", "11:00", "11:30"]);

      // Double-booking exact slot OR adjacent buffered slots rejects with HTTP 409 SLOT_ALREADY_BOOKED
      for (const conflictingTime of ["10:00", "09:30", "10:30", "10:15"]) {
        await expect(
          BookingConferencingService.bookAppointment(tenantId, "discovery-30", {
            dateYmd: "2026-06-15",
            startTime: conflictingTime,
            inviteeName: "Second Caller",
            inviteeEmail: "second@client.example",
          })
        ).rejects.toMatchObject({
          statusCode: 409,
          code: "SLOT_ALREADY_BOOKED",
        });
      }

      // Cancel via cancelToken -> slot + adjacent buffer slots are immediately released
      const cancelled = await BookingConferencingService.cancelAppointment(
        tenantId,
        booked.cancelToken,
        "Rescheduling to next week"
      );
      expect(cancelled.booking.status).toBe("cancelled");
      expect(cancelled.slotReleased).toBe(true);
      expect(cancelled.alreadyCancelled).toBe(false);

      const afterCancel = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "discovery-30",
        "2026-06-15"
      );
      expect(afterCancel.slots.map((s) => s.startTime)).toEqual([
        "09:00",
        "09:30",
        "10:00",
        "10:30",
        "11:00",
        "11:30",
      ]);

      // Re-booking 10:00 now succeeds cleanly
      const rebooked = await BookingConferencingService.bookAppointment(tenantId, "discovery-30", {
        dateYmd: "2026-06-15",
        startTime: "10:00",
        inviteeName: "Third Caller",
        inviteeEmail: "third@client.example",
      });
      expect(rebooked.booking.status).toBe("confirmed");
    });

    it("enforces maxBookingsPerDay and prevents concurrent race double-bookings", async () => {
      const tenantId = "tenant-cap";
      await BookingConferencingService.saveBookingType(tenantId, {
        slug: "exec-briefing",
        title: "Executive Briefing",
        hostName: "Dana Patel",
        timezone: "UTC",
        durationMinutes: 30,
        maxBookingsPerDay: 2,
        weeklyAvailability: {
          1: [{ start: "09:00", end: "12:00" }],
        },
      });

      // Concurrent race on 09:00: exactly 1 succeeds, 1 rejects with 409 SLOT_ALREADY_BOOKED
      const [r1, r2] = await Promise.allSettled([
        BookingConferencingService.bookAppointment(tenantId, "exec-briefing", {
          dateYmd: "2026-06-15",
          startTime: "09:00",
          inviteeName: "Race A",
          inviteeEmail: "racea@example.com",
        }),
        BookingConferencingService.bookAppointment(tenantId, "exec-briefing", {
          dateYmd: "2026-06-15",
          startTime: "09:00",
          inviteeName: "Race B",
          inviteeEmail: "raceb@example.com",
        }),
      ]);

      const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
      const rejected = [r1, r2].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(BookingConferencingError);
      expect(rejected[0].reason.statusCode).toBe(409);
      expect(rejected[0].reason.code).toBe("SLOT_ALREADY_BOOKED");

      // Book 2nd slot (10:00) to hit maxBookingsPerDay = 2
      await BookingConferencingService.bookAppointment(tenantId, "exec-briefing", {
        dateYmd: "2026-06-15",
        startTime: "10:00",
        inviteeName: "Guest Two",
        inviteeEmail: "two@example.com",
      });

      const cappedSlots = await BookingConferencingService.computeAvailableSlots(
        tenantId,
        "exec-briefing",
        "2026-06-15"
      );
      expect(cappedSlots.dailyLimitReached).toBe(true);
      expect(cappedSlots.remainingCapacity).toBe(0);
      expect(cappedSlots.slots).toEqual([]);

      // 3rd booking attempt on an otherwise open time (11:00) rejects with 409 SLOT_ALREADY_BOOKED
      await expect(
        BookingConferencingService.bookAppointment(tenantId, "exec-briefing", {
          dateYmd: "2026-06-15",
          startTime: "11:00",
          inviteeName: "Guest Three",
          inviteeEmail: "three@example.com",
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        code: "SLOT_ALREADY_BOOKED",
      });
    });

    it("enforces strict cross-tenant isolation for booking types, appointments, and provider configs", async () => {
      await BookingConferencingService.saveBookingType("tenant-alpha", {
        slug: "intro-call",
        title: "Alpha Intro",
        hostName: "Alpha Host",
        timezone: "UTC",
        durationMinutes: 30,
        weeklyAvailability: { 1: [{ start: "09:00", end: "11:00" }] },
      });
      await BookingConferencingService.saveBookingType("tenant-beta", {
        slug: "intro-call",
        title: "Beta Intro",
        hostName: "Beta Host",
        timezone: "UTC",
        durationMinutes: 30,
        weeklyAvailability: { 1: [{ start: "09:00", end: "11:00" }] },
      });

      const alphaBook = await BookingConferencingService.bookAppointment("tenant-alpha", "intro-call", {
        dateYmd: "2026-06-15",
        startTime: "09:00",
        inviteeName: "Alpha Invitee",
        inviteeEmail: "a@example.com",
      });

      // Beta's 09:00 slot MUST remain completely unaffected and open
      const betaSlots = await BookingConferencingService.computeAvailableSlots(
        "tenant-beta",
        "intro-call",
        "2026-06-15"
      );
      expect(betaSlots.slots.some((s) => s.startTime === "09:00")).toBe(true);

      // Beta cannot list or cancel Alpha's appointment
      expect(await BookingConferencingService.listBookings("tenant-beta")).toHaveLength(0);
      await expect(
        BookingConferencingService.cancelAppointment("tenant-beta", alphaBook.cancelToken)
      ).rejects.toMatchObject({ statusCode: 404, code: "BOOKING_NOT_FOUND" });
    });
  });

  // ── 3. Express HTTP Router Integration (calendar.routes.ts) ──────────────
  describe("Express Router Integration (/api/calendar/*)", () => {
    it("serves unauthenticated public booking pages (200/201/409/cancel) with zero internal PII while protecting existing /api/calendar/* routes", async () => {
      const tenantId = "tenant-http-1";
      const adminApp = buildCalendarTestApp({
        userId: "user-admin-1",
        tenantId,
        roles: ["tenant_admin"],
      });
      const publicApp = buildCalendarTestApp(); // NO req.user (unauthenticated)

      // 1. Existing /api/calendar/categories & /api/calendar/events MUST stay auth-protected (401 without JWT)
      const unauthCategories = await invokeApp(publicApp, "GET", "/api/calendar/categories");
      expect(unauthCategories.status).toBe(401);

      const unauthEvents = await invokeApp(publicApp, "GET", "/api/calendar/events");
      expect(unauthEvents.status).toBe(401);

      const authCategories = await invokeApp(adminApp, "GET", "/api/calendar/categories");
      expect(authCategories.status).toBe(200);
      expect(authCategories.json.success).toBe(true);
      expect(authCategories.json.data.length).toBeGreaterThanOrEqual(10);

      // 2. Authenticated admin creates a booking type via POST /api/calendar/bookings/types
      const unauthCreateType = await invokeApp(publicApp, "POST", "/api/calendar/bookings/types", {
        title: "Unauthorized",
        hostName: "No Auth",
      });
      expect(unauthCreateType.status).toBe(401);

      const createTypeRes = await invokeApp(adminApp, "POST", "/api/calendar/bookings/types", {
        slug: "candidate-chat",
        title: "Candidate Intro Chat",
        hostName: "Maya Lin",
        hostEmail: "maya-internal-pii@acme.example",
        timezone: "UTC",
        durationMinutes: 30,
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 15,
        maxBookingsPerDay: 3,
        conferenceProvider: "jitsi",
        weeklyAvailability: {
          1: [{ start: "10:00", end: "12:00" }],
        },
      });
      expect(createTypeRes.status).toBe(201);
      expect(createTypeRes.json.data.slug).toBe("candidate-chat");
      const typeId = createTypeRes.json.data.id;

      // 3. Public GET metadata works WITHOUT JWT and leaks ZERO internal PII (hostEmail omitted)
      const pubMeta = await invokeApp(publicApp, "GET", `/api/calendar/public/bookings/${tenantId}/candidate-chat`);
      expect(pubMeta.status).toBe(200);
      expect(pubMeta.json.data.title).toBe("Candidate Intro Chat");
      expect(pubMeta.json.data.hostName).toBe("Maya Lin");
      expect(pubMeta.json.data.hostEmail).toBeUndefined();
      expect(pubMeta.text).not.toContain("maya-internal-pii@acme.example");

      // 4. Public GET slots works WITHOUT JWT
      const pubSlots = await invokeApp(
        publicApp,
        "GET",
        `/api/calendar/public/bookings/${tenantId}/candidate-chat/slots?date=2026-06-15`
      );
      expect(pubSlots.status).toBe(200);
      expect(pubSlots.json.data.slots.map((s: any) => s.startTime)).toEqual([
        "10:00",
        "10:30",
        "11:00",
        "11:30",
      ]);

      // 5. Public POST book works WITHOUT JWT (201 + joinUrl + ics)
      const pubBook = await invokeApp(
        publicApp,
        "POST",
        `/api/calendar/public/bookings/${tenantId}/candidate-chat/book`,
        {
          dateYmd: "2026-06-15",
          startTime: "10:00",
          inviteeName: "Samira Khan",
          inviteeEmail: "samira@candidate.example",
        }
      );
      expect(pubBook.status).toBe(201);
      expect(pubBook.json.data.joinUrl).toMatch(/^https:\/\/meet\.jit\.si\/mhr-/);
      expect(pubBook.json.data.ics).toContain("BEGIN:VCALENDAR");
      expect(pubBook.json.data.cancelToken).toBeTruthy();

      // 6. Repeating exact same slot (or after-buffer 10:30) returns HTTP 409 SLOT_ALREADY_BOOKED
      const pubConflict = await invokeApp(
        publicApp,
        "POST",
        `/api/calendar/public/bookings/${tenantId}/candidate-chat/book`,
        {
          dateYmd: "2026-06-15",
          startTime: "10:00",
          inviteeName: "Duplicate Invitee",
          inviteeEmail: "dup@candidate.example",
        }
      );
      expect(pubConflict.status).toBe(409);
      expect(pubConflict.json.code).toBe("SLOT_ALREADY_BOOKED");

      // 7. Public cancel endpoint rejects internal booking IDs (tokenOnly security), accepts real cancelToken
      const cancelWithId = await invokeApp(
        publicApp,
        "POST",
        `/api/calendar/public/bookings/${tenantId}/cancel/${pubBook.json.data.booking.id}`
      );
      expect(cancelWithId.status).toBe(404);

      const cancelWithToken = await invokeApp(
        publicApp,
        "POST",
        `/api/calendar/public/bookings/${tenantId}/cancel/${pubBook.json.data.cancelToken}`,
        { reason: "Found another slot" }
      );
      expect(cancelWithToken.status).toBe(200);
      expect(cancelWithToken.json.data.slotReleased).toBe(true);

      // 8. Authenticated admin endpoints: list, update, delete booking type & list appointments
      const listAppts = await invokeApp(adminApp, "GET", "/api/calendar/bookings/appointments");
      expect(listAppts.status).toBe(200);
      expect(listAppts.json.data).toHaveLength(1);
      expect(listAppts.json.data[0].status).toBe("cancelled");

      const updateType = await invokeApp(adminApp, "PUT", `/api/calendar/bookings/types/${typeId}`, {
        title: "Updated Candidate Chat",
      });
      expect(updateType.status).toBe(200);
      expect(updateType.json.data.title).toBe("Updated Candidate Chat");

      const delType = await invokeApp(adminApp, "DELETE", `/api/calendar/bookings/types/${typeId}`);
      expect(delType.status).toBe(200);
      expect(delType.json.data.deleted).toBe(true);
    });

    it("enforces JWT auth on /api/calendar/conferencing/*, masks secrets, and returns HTTP 400 on SSRF Jitsi URL", async () => {
      const tenantId = "tenant-http-conf";
      const publicApp = buildCalendarTestApp();
      const adminApp = buildCalendarTestApp({
        userId: "user-admin-2",
        tenantId,
        roles: ["tenant_admin"],
      });

      // Unauthenticated conferencing calls MUST fail with 401
      expect((await invokeApp(publicApp, "GET", "/api/calendar/conferencing/providers")).status).toBe(401);
      expect(
        (await invokeApp(publicApp, "PUT", "/api/calendar/conferencing/providers/jitsi", {
          serverUrl: "https://meet.acme.example",
        })).status
      ).toBe(401);
      expect(
        (await invokeApp(publicApp, "POST", "/api/calendar/conferencing/rooms", {
          providerId: "zoom",
          title: "Unauth",
          startIso: "2026-06-15T10:00:00.000Z",
          durationMinutes: 30,
        })).status
      ).toBe(401);

      // Malicious SSRF Jitsi URLs MUST return HTTP 400
      const ssrfImds = await invokeApp(adminApp, "PUT", "/api/calendar/conferencing/providers/jitsi", {
        serverUrl: "http://169.254.169.254",
      });
      expect(ssrfImds.status).toBe(400);

      const ssrfLoopback = await invokeApp(adminApp, "PUT", "/api/calendar/conferencing/providers/jitsi", {
        serverUrl: "http://127.0.0.1:8080",
      });
      expect(ssrfLoopback.status).toBe(400);

      // Valid public Jitsi config succeeds with masked JWT secret
      const validJitsi = await invokeApp(adminApp, "PUT", "/api/calendar/conferencing/providers/jitsi", {
        serverUrl: "https://meet.acme-secure.example",
        jwtAppId: "acme-app",
        jwtSecret: "jitsi_top_secret_signing_key_7890",
      });
      expect(validJitsi.status).toBe(200);
      expect(validJitsi.json.data.maskedSecrets.jwtSecret).toBe("****...7890");
      expect(validJitsi.text).not.toContain("jitsi_top_secret_signing_key_7890");

      // GET /conferencing/providers returns all 6 providers with masked secrets
      const listProviders = await invokeApp(adminApp, "GET", "/api/calendar/conferencing/providers");
      expect(listProviders.status).toBe(200);
      expect(listProviders.json.data).toHaveLength(6);
      expect(listProviders.text).not.toContain("jitsi_top_secret_signing_key_7890");

      // POST /conferencing/rooms provisions instant room using tenant's custom Jitsi server
      const roomRes = await invokeApp(adminApp, "POST", "/api/calendar/conferencing/rooms", {
        providerId: "jitsi",
        title: "Architecture Review",
        startIso: "2026-06-15T14:00:00.000Z",
        durationMinutes: 60,
      });
      expect(roomRes.status).toBe(201);
      expect(roomRes.json.data.joinUrl).toMatch(/^https:\/\/meet\.acme-secure\.example\/mhr-/);
      expect(roomRes.json.data.hostUrl).toMatch(/^https:\/\/meet\.acme-secure\.example\/mhr-/);
      expect(roomRes.json.data.ics).toContain("BEGIN:VCALENDAR");
    });

    it("mounts requireAuth BEFORE every non-public route on calendarRouter", () => {
      const stack = (calendarRouter as any).stack || [];
      const authMiddlewareIndex = stack.findIndex(
        (layer: any) => !layer.route && layer.name === "requireAuth"
      );
      expect(authMiddlewareIndex).toBeGreaterThan(-1);

      const routesBeforeAuth: string[] = [];
      const routesAfterAuth: string[] = [];

      stack.forEach((layer: any, idx: number) => {
        if (layer?.route?.path) {
          if (idx < authMiddlewareIndex) {
            routesBeforeAuth.push(layer.route.path);
          } else {
            routesAfterAuth.push(layer.route.path);
          }
        }
      });

      // ONLY /public/bookings/* routes appear before requireAuth
      expect(routesBeforeAuth.length).toBe(4);
      for (const routePath of routesBeforeAuth) {
        expect(routePath.startsWith("/public/bookings/")).toBe(true);
      }

      // Existing calendar routes and authenticated booking/conferencing routes appear AFTER requireAuth
      expect(routesAfterAuth).toContain("/categories");
      expect(routesAfterAuth).toContain("/events");
      expect(routesAfterAuth).toContain("/rooms");
      expect(routesAfterAuth).toContain("/bookings/types");
      expect(routesAfterAuth).toContain("/bookings/appointments");
      expect(routesAfterAuth).toContain("/conferencing/providers");
      expect(routesAfterAuth).toContain("/conferencing/rooms");
    });

    it("cancels appointments via authenticated POST /api/calendar/bookings/appointments/:id/cancel and persists cleanly via Prisma Setting store", async () => {
      // Switch to default PrismaBookingConferencingStore backed by mocked prisma.setting
      BookingConferencingService.resetStore();

      const tenantId = "tenant-prisma-persist";
      const publicApp = buildCalendarTestApp();
      const adminApp = buildCalendarTestApp({
        userId: "admin-prisma",
        tenantId,
        roles: ["tenant_admin"],
      });

      // Save Zoom provider into Prisma Setting (scope=TENANT, group=booking_conferencing)
      const saveProv = await invokeApp(adminApp, "PUT", "/api/calendar/conferencing/providers/zoom", {
        accountId: "acct_prisma",
        clientId: "cid_prisma",
        clientSecret: "prisma_vault_secret_4321",
      });
      expect(saveProv.status).toBe(200);
      expect(saveProv.json.data.maskedSecrets.clientSecret).toBe("****...4321");

      const rawSetting = mockSettingStore.get(`TENANT::${tenantId}::conferencing_providers`);
      expect(rawSetting).toBeTruthy();
      expect(rawSetting.group).toBe("booking_conferencing");
      expect(rawSetting.isSecret).toBe(true);
      expect(JSON.stringify(rawSetting.valueJson)).not.toContain("prisma_vault_secret_4321");
      expect(CredentialVaultService.isEncryptedEnvelope(rawSetting.valueJson.zoom.encryptedSecrets)).toBe(true);

      // Create booking type and book via public endpoint
      await invokeApp(adminApp, "POST", "/api/calendar/bookings/types", {
        slug: "prisma-consult",
        title: "Prisma Consultation",
        hostName: "Nikhil Rao",
        timezone: "UTC",
        durationMinutes: 30,
        conferenceProvider: "zoom",
        weeklyAvailability: { 1: [{ start: "09:00", end: "10:00" }] },
      });

      const booked = await invokeApp(
        publicApp,
        "POST",
        `/api/calendar/public/bookings/${tenantId}/prisma-consult/book`,
        {
          dateYmd: "2026-06-15",
          startTime: "09:00",
          inviteeName: "Elena Park",
          inviteeEmail: "elena@example.com",
        }
      );
      expect(booked.status).toBe(201);
      const apptId = booked.json.data.booking.id;

      // Unauthenticated attempt on admin cancel endpoint fails with 401
      expect(
        (await invokeApp(publicApp, "POST", `/api/calendar/bookings/appointments/${apptId}/cancel`)).status
      ).toBe(401);

      // Authenticated admin cancels by appointment ID -> frees 09:00 slot immediately
      const adminCancel = await invokeApp(
        adminApp,
        "POST",
        `/api/calendar/bookings/appointments/${apptId}/cancel`,
        { reason: "Host rescheduled" }
      );
      expect(adminCancel.status).toBe(200);
      expect(adminCancel.json.data.slotReleased).toBe(true);

      const slotsAfter = await invokeApp(
        publicApp,
        "GET",
        `/api/calendar/public/bookings/${tenantId}/prisma-consult/slots?date=2026-06-15`
      );
      expect(slotsAfter.status).toBe(200);
      expect(slotsAfter.json.data.slots.map((s: any) => s.startTime)).toEqual(["09:00", "09:30"]);
    });
  });
});
