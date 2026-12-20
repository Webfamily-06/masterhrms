import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockPrisma } = vi.hoisted(() => {
  const calendarEvents: any[] = [];
  const settings: any[] = [];
  let authUser: any = null;
  let seq = 1;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "t1" ? { id: "t1", timezone: "America/New_York" } : null,
      ),
    },
    tenantAddon: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    addon: { findMany: vi.fn(async () => []) },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = settings.find(
          (s) => s.scope === where?.scope && s.scopeId === where?.scopeId && s.key === where?.key,
        );
        return hit ? clone(hit) : null;
      }),
    },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        return calendarEvents
          .filter((ev) => {
            if (where?.tenantId && ev.tenantId !== where.tenantId) return false;
            if (where?.userId && ev.userId !== where.userId) return false;
            if (where?.sourceModule && ev.sourceModule !== where.sourceModule) return false;
            if (where?.sourceId?.in && !where.sourceId.in.includes(ev.sourceId)) return false;
            return true;
          })
          .map((e) => clone(e));
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = {
          id: `ce-ics-${seq++}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...clone(data),
        };
        calendarEvents.push(rec);
        return clone(rec);
      }),
    },
  };

  return {
    state: {
      calendarEvents,
      settings,
      setAuth(u: any) {
        authUser = u;
      },
      getAuth() {
        return authUser;
      },
      reset() {
        calendarEvents.length = 0;
        settings.length = 0;
        seq = 1;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => ({ tenantId: "t1" }),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlements", () => ({
  checkTenantEntitlement: vi.fn(async () => ({ entitled: false, status: "not_installed" })),
  requireEntitlement: (slug: string) => (_req: any, res: any) =>
    res.status(403).json({
      success: false,
      code: "ADDON_REQUIRED",
      requiredEntitlement: slug,
    }),
}));
vi.mock("../lib/calendar-feed-helpers", async () => {
  const actual = await vi.importActual<any>("../lib/calendar-feed-helpers");
  return {
    ...actual,
    emitCalendarRealtime: vi.fn(async () => {}),
  };
});

import { calendarRouter } from "../routes/calendar.routes";
import {
  IcsImportError,
  IcsImportService,
  MAX_ICS_BYTES,
  MAX_ICS_EVENTS_PER_IMPORT,
} from "../services/calendar/ics-import.service";

async function reqRaw(
  app: express.Express,
  method: string,
  path: string,
  init?: { headers?: Record<string, string>; body?: any },
) {
  return await new Promise<{ status: number; data: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          headers: init?.headers,
          body: init?.body,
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

describe("Wave 6.3 — Bulk .ics Calendar Import (CAL-DEF-005)", () => {
  const app = express();
  app.use(express.json({ limit: "3mb" }));
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    state.reset();
    vi.clearAllMocks();
    state.setAuth({
      userId: "u1",
      id: "u1",
      tenantId: "t1",
      roles: ["employee"],
      permissions: ["hrm.events.create", "hrm.events.view"],
      deniedPermissions: [],
    });
  });

  it("parses RFC 5545 folded lines, VALUE=DATE, TZID, UTC Z, floating times, RRULE, EXDATE, STATUS, nested VALARM & sanitizes XSS/URLs", () => {
    const sampleIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Test//Calendar//EN",
      "X-WR-CALNAME:Engineering\\, Roadmap",
      "X-WR-TIMEZONE:Asia/Kolkata",
      "BEGIN:VEVENT",
      "UID:evt-folded-001@example.com",
      "SUMMARY:Quarterly Planning ",
      " & Architecture Review<script>alert(1)</script>",
      "DESCRIPTION:Agenda line 1\\nAgenda line 2\\, with ",
      "\tcontinued folded text",
      "LOCATION:Conf Room A\\; Floor 3",
      "URL:https://meet.example.com/q-plan",
      "DTSTART;TZID=America/New_York:20260715T090000",
      "DTEND;TZID=America/New_York:20260715T103000",
      "RRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=4",
      "EXDATE;TZID=America/New_York:20260722T090000,20260729T090000",
      "STATUS:CONFIRMED",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "SUMMARY:Alarm Summary Should Not Overwrite Event",
      "DESCRIPTION:Alarm Description Should Not Overwrite Event",
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:evt-allday-002@example.com",
      "SUMMARY:Company Offsite",
      "DTSTART;VALUE=DATE:20260810",
      "DTEND;VALUE=DATE:20260812",
      "URL:javascript:alert('xss')",
      "STATUS:TENTATIVE",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:evt-utc-003@example.com",
      "SUMMARY:Global Incident Retro",
      "DTSTART:20260901T140000Z",
      "DURATION:PT45M",
      "STATUS:CANCELLED",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:evt-floating-004@example.com",
      "SUMMARY:Local Standup",
      "DTSTART:20260902T093000",
      "DTEND:20260902T100000",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = IcsImportService.parseIcsCalendar(sampleIcs);
    expect(parsed.calendarName).toBe("Engineering, Roadmap");
    expect(parsed.calendarTimezone).toBe("Asia/Kolkata");
    expect(parsed.events).toHaveLength(4);
    expect(parsed.skippedInvalid).toBe(0);

    // 1. Folded TZID recurring event + VALARM isolation + script tag stripped
    const ev1 = parsed.events[0];
    expect(ev1.uid).toBe("evt-folded-001@example.com");
    expect(ev1.title).toBe("Quarterly Planning & Architecture Review");
    expect(ev1.description).toBe("Agenda line 1\nAgenda line 2, with continued folded text");
    expect(ev1.location).toBe("Conf Room A; Floor 3");
    expect(ev1.meetingLink).toBe("https://meet.example.com/q-plan");
    expect(ev1.timezone).toBe("America/New_York");
    // EDT in July is UTC-4: 09:00 EDT = 13:00Z, 10:30 EDT = 14:30Z
    expect(ev1.startDate.toISOString()).toBe("2026-07-15T13:00:00.000Z");
    expect(ev1.endDate.toISOString()).toBe("2026-07-15T14:30:00.000Z");
    expect(ev1.recurrenceRule).toBe("FREQ=WEEKLY;BYDAY=WE;COUNT=4");
    expect(ev1.recurrenceCount).toBe(4);
    expect(ev1.exdates).toEqual([
      "2026-07-22T13:00:00.000Z",
      "2026-07-29T13:00:00.000Z",
    ]);

    // 2. All-day multi-day event (exclusive DTEND 20260812 -> inclusive 2026-08-11 23:59:59.999Z) & javascript: URL rejected
    const ev2 = parsed.events[1];
    expect(ev2.allDay).toBe(true);
    expect(ev2.startDate.toISOString()).toBe("2026-08-10T00:00:00.000Z");
    expect(ev2.endDate.toISOString()).toBe("2026-08-11T23:59:59.999Z");
    expect(ev2.meetingLink).toBeNull();
    expect(ev2.status).toBe("tentative");

    // 3. UTC Z + DURATION PT45M + CANCELLED
    const ev3 = parsed.events[2];
    expect(ev3.startDate.toISOString()).toBe("2026-09-01T14:00:00.000Z");
    expect(ev3.endDate.toISOString()).toBe("2026-09-01T14:45:00.000Z");
    expect(ev3.status).toBe("cancelled");

    // 4. Floating time resolved in X-WR-TIMEZONE (Asia/Kolkata = UTC+5:30 -> 09:30 IST = 04:00Z)
    const ev4 = parsed.events[3];
    expect(ev4.timezone).toBe("Asia/Kolkata");
    expect(ev4.startDate.toISOString()).toBe("2026-09-02T04:00:00.000Z");
    expect(ev4.endDate.toISOString()).toBe("2026-09-02T04:30:00.000Z");
  });

  it("enforces 2MB size guard, 500 events/import cap, and invalid VCALENDAR rejection", () => {
    expect(() => IcsImportService.parseIcsCalendar("NOT A CALENDAR")).toThrowError(IcsImportError);

    const oversized = `BEGIN:VCALENDAR\r\n${"X".repeat(MAX_ICS_BYTES + 100)}\r\nEND:VCALENDAR`;
    try {
      IcsImportService.parseIcsCalendar(oversized);
      expect.fail("Should have thrown ICS_PAYLOAD_TOO_LARGE");
    } catch (err: any) {
      expect(err).toBeInstanceOf(IcsImportError);
      expect(err.code).toBe("ICS_PAYLOAD_TOO_LARGE");
      expect(err.statusCode).toBe(413);
    }

    const tooManyLines = ["BEGIN:VCALENDAR", "VERSION:2.0"];
    for (let i = 0; i <= MAX_ICS_EVENTS_PER_IMPORT; i++) {
      tooManyLines.push(
        "BEGIN:VEVENT",
        `UID:cap-${i}@test.local`,
        `SUMMARY:Event ${i}`,
        "DTSTART:20261001T100000Z",
        "DTEND:20261001T110000Z",
        "END:VEVENT",
      );
    }
    tooManyLines.push("END:VCALENDAR");

    try {
      IcsImportService.parseIcsCalendar(tooManyLines.join("\r\n"));
      expect.fail("Should have thrown ICS_EVENT_LIMIT_EXCEEDED");
    } catch (err: any) {
      expect(err).toBeInstanceOf(IcsImportError);
      expect(err.code).toBe("ICS_EVENT_LIMIT_EXCEEDED");
      expect(err.statusCode).toBe(400);
    }
  });

  it("supports free-plan JSON import, dryRun preview, idempotent deduplication, multipart upload & RBAC explicit DENY", async () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:sync-uid-1@company.test",
      "SUMMARY:Sprint Kickoff",
      "DTSTART:20261101T100000Z",
      "DTEND:20261101T110000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:sync-uid-2@company.test",
      "SUMMARY:Design Critique",
      "DTSTART:20261102T150000Z",
      "DTEND:20261102T160000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    // 1. Dry-run with ZERO add-ons purchased -> succeeds (free built-in feature) without writing DB rows
    const dryRes = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icsContent: ics, category: "meeting", dryRun: true }),
    });
    expect(dryRes.status).toBe(200);
    expect(dryRes.data.success).toBe(true);
    expect(dryRes.data.dryRun).toBe(true);
    expect(dryRes.data.summary.totalParsed).toBe(2);
    expect(dryRes.data.summary.wouldImport).toBe(2);
    expect(dryRes.data.summary.imported).toBe(0);
    expect(state.calendarEvents).toHaveLength(0);

    // 2. Real JSON import -> creates 2 rows
    const firstImport = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icsContent: ics, category: "meeting" }),
    });
    expect(firstImport.status).toBe(201);
    expect(firstImport.data.summary.imported).toBe(2);
    expect(firstImport.data.summary.skippedDuplicates).toBe(0);
    expect(state.calendarEvents).toHaveLength(2);

    // 3. Re-importing identical .ics -> idempotently skips all duplicates!
    const dupImport = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icsContent: ics, category: "meeting" }),
    });
    expect(dupImport.status).toBe(201);
    expect(dupImport.data.summary.imported).toBe(0);
    expect(dupImport.data.summary.skippedDuplicates).toBe(2);
    expect(state.calendarEvents).toHaveLength(2);

    // 4. Multipart/form-data .ics upload with 1 duplicate + 1 brand-new event
    const mixedIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:sync-uid-1@company.test",
      "SUMMARY:Sprint Kickoff",
      "DTSTART:20261101T100000Z",
      "DTEND:20261101T110000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:sync-uid-3@company.test",
      "SUMMARY:Release Retrospective",
      "DTSTART:20261103T120000Z",
      "DTEND:20261103T130000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const form = new FormData();
    form.append("file", new Blob([mixedIcs], { type: "text/calendar" }), "team.ics");
    form.append("category", "event");

    const mpRes = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      body: form,
    });
    expect(mpRes.status).toBe(201);
    expect(mpRes.data.summary.imported).toBe(1);
    expect(mpRes.data.summary.skippedDuplicates).toBe(1);
    expect(state.calendarEvents).toHaveLength(3);

    // 5. Explicit RBAC DENY on hrm.events.create blocks import cleanly with 403
    state.setAuth({
      userId: "u1",
      id: "u1",
      tenantId: "t1",
      roles: ["tenant_admin"],
      permissions: ["hrm.events.create"],
      deniedPermissions: ["hrm.events.create"],
    });
    const deniedRes = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icsContent: ics }),
    });
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.data.code).toBe("RBAC_EXPLICIT_DENY");
  });

  it("handles Windows TZID aliases, intra-file duplicate UIDs, missing UID deterministic dedup, and multipart >2MB rejection", async () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "SUMMARY:India Townhall",
      "DTSTART;TZID=India Standard Time:20261201T103000",
      "DTEND;TZID=India Standard Time:20261201T113000",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:India Townhall",
      "DTSTART;TZID=India Standard Time:20261201T103000",
      "DTEND;TZID=India Standard Time:20261201T113000",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const res = await reqRaw(app, "POST", "/api/calendar/import/ics", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icsContent: ics }),
    });
    expect(res.status).toBe(201);
    expect(res.data.summary.totalParsed).toBe(2);
    expect(res.data.summary.imported).toBe(1);
    expect(res.data.summary.skippedDuplicates).toBe(1);
    // 10:30 IST (UTC+5:30) = 05:00Z
    expect(res.data.events[0].startDate).toBe("2026-12-01T05:00:00.000Z");
    expect(res.data.events[0].timezone).toBe("Asia/Kolkata");

    // Oversized multipart upload (>2MB) fails with 413 ICS_PAYLOAD_TOO_LARGE
    const hugeForm = new FormData();
    hugeForm.append(
      "file",
      new Blob([`BEGIN:VCALENDAR\r\n${"A".repeat(MAX_ICS_BYTES + 2048)}\r\nEND:VCALENDAR`], {
        type: "text/calendar",
      }),
      "huge.ics",
    );
    const hugeRes = await reqRaw(app, "POST", "/api/calendar/import/ics", { body: hugeForm });
    expect(hugeRes.status).toBe(413);
    expect(hugeRes.data.code).toBe("ICS_PAYLOAD_TOO_LARGE");
  });

  it("strips ALL HTML/XSS injection tags (<img onerror>, <svg onload>, <a href=javascript:>) across all text fields", () => {
    const xssIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      'X-WR-CALNAME:Team <img src=x onerror="alert(1)"> Calendar',
      "BEGIN:VEVENT",
      "UID:xss-audit-1@test.local",
      'SUMMARY:Kickoff <img src=x onerror=alert(1)> & <svg onload=alert(2)>Review</svg>',
      'DESCRIPTION:<a href="javascript:alert(3)">Agenda</a> <img src=1 onerror=alert(4)> Details',
      'LOCATION:Room <svg onload="alert(5)"/> 404',
      'ORGANIZER;CN="Alice <img src=x onerror=alert(6)>":MAILTO:alice@test.local',
      "URL:javascript:alert(7)",
      "DTSTART:20261210T100000Z",
      "DTEND:20261210T110000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = IcsImportService.parseIcsCalendar(xssIcs);
    expect(parsed.calendarName).toBe("Team Calendar");
    expect(parsed.events).toHaveLength(1);
    const ev = parsed.events[0];
    expect(ev.title).toBe("Kickoff &");
    expect(ev.title).not.toContain("<img");
    expect(ev.title).not.toContain("<svg");
    expect(ev.title).not.toContain("onerror");
    expect(ev.description).toBe("Agenda  Details");
    expect(ev.description).not.toContain("javascript:");
    expect(ev.description).not.toContain("<img");
    expect(ev.location).toBe("Room 404");
    expect(ev.organizerName).toBe("Alice");
    expect(ev.meetingLink).toBeNull();
  });
});
