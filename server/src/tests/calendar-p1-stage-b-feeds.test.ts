import { describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  resolveEffectiveTimezone,
  zonedWallClockToUtcDate,
} from "../lib/calendar-timezone";
import { CalendarRecurrenceService } from "../services/calendar-recurrence.service";

async function callRoute(app: express.Express, path: string) {
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = (srv.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`);
    const body = await res.json();
    return { status: res.status, body };
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

describe("Calendar P1 Stage B — Test Matrix A: Unified Feed, Timezone Fallback & Ambiguous DST", () => {
  it("reconciles timezone fallback (explicit -> tenant -> UTC without Asia/Kolkata override) and tests LA/UTC/Kolkata + ambiguous NY fall-back 01:30", () => {
    expect(DEFAULT_CALENDAR_TIMEZONE).toBe("UTC");
    expect(resolveEffectiveTimezone(undefined, undefined)).toBe("UTC");
    expect(resolveEffectiveTimezone("UTC", "Asia/Kolkata")).toBe("UTC");
    expect(resolveEffectiveTimezone(undefined, "UTC")).toBe("UTC");
    expect(resolveEffectiveTimezone("America/Los_Angeles", "Asia/Kolkata")).toBe("America/Los_Angeles");
    expect(resolveEffectiveTimezone(undefined, "America/Los_Angeles")).toBe("America/Los_Angeles");
    expect(resolveEffectiveTimezone(undefined, "Asia/Kolkata")).toBe("Asia/Kolkata");

    // Ambiguous fall-back wall-clock: America/New_York 2026-11-01 01:30
    // Compatible deterministic policy selects first occurrence (01:30 EDT = 05:30:00.000Z)
    const ambigUtc = zonedWallClockToUtcDate(2026, 11, 1, 1, 30, 0, 0, "America/New_York");
    expect(ambigUtc.toISOString()).toBe("2026-11-01T05:30:00.000Z");

    // Weekly recurrence at 01:30 America/New_York across fall-back transition stays deterministic
    const occs = CalendarRecurrenceService.previewOccurrences({
      startDate: new Date("2026-10-25T05:30:00.000Z"), // 01:30 EDT
      endDate: new Date("2026-10-25T06:00:00.000Z"),
      recurrenceRule: "FREQ=WEEKLY;COUNT=4",
      timezone: "America/New_York",
      count: 4,
    });
    expect(occs.map((o) => o.startDate)).toEqual([
      "2026-10-25T05:30:00.000Z", // 01:30 EDT
      "2026-11-01T05:30:00.000Z", // 01:30 EDT (first ambiguous occurrence)
      "2026-11-08T06:30:00.000Z", // 01:30 EST
      "2026-11-15T06:30:00.000Z", // 01:30 EST
    ]);
  });

  it("loads prior-month recurring masters, excludes out-of-range non-recurring, deduplicates leaves/exceptions, filters branch/category holidays, and batch-enriches shares without N+1", async () => {
    const tenantId = "tenant-b1";
    const hrUserId = "user-hr";
    const empUserId = "user-emp-1";
    let activeUser = { userId: empUserId, roles: ["employee"], email: "emp1@t.com" };

    // Master series started in OCTOBER 2026, still active in DECEMBER 2026!
    const priorRecurringMaster = {
      id: "master-oct",
      tenantId,
      userId: hrUserId,
      title: "Monthly Sync",
      description: "Agenda<!--META:{\"shares\":[],\"reminders\":[]}-->",
      startDate: new Date("2026-10-05T14:00:00.000Z"),
      endDate: new Date("2026-10-05T15:00:00.000Z"),
      allDay: false,
      category: "Meetings",
      location: "Boardroom",
      meetingLink: null,
      status: "confirmed",
      visibility: "organization",
      timezone: "UTC",
      recurrenceRule: "FREQ=MONTHLY;COUNT=5",
      recurrenceUntil: null,
      recurringSeriesId: null,
      originalStartTime: null,
      cancelledAt: null,
      cancelledById: null,
      roomId: null,
      room: null,
      shares: [
        { id: "sh-1", eventId: "master-oct", recipientId: empUserId, permission: "view", rsvpStatus: "accepted", sharedBy: hrUserId, respondedAt: null, createdAt: new Date() },
        { id: "sh-2", eventId: "master-oct", recipientId: "deleted-user-99", permission: "view", rsvpStatus: "pending", sharedBy: hrUserId, respondedAt: null, createdAt: new Date() },
      ],
      reminders: [],
      user: { id: hrUserId, email: "hr@t.com", profile: { fullName: "HR Lead", avatarUrl: "https://cdn/hr.png" } },
      createdAt: new Date("2026-10-01T00:00:00Z"),
      updatedAt: new Date("2026-10-01T00:00:00Z"),
    };

    const octOutOfRangeSingle = {
      ...priorRecurringMaster,
      id: "single-oct-old",
      title: "Old October Meeting",
      recurrenceRule: null,
      shares: [],
    };

    const decException = {
      ...priorRecurringMaster,
      id: "exc-dec",
      title: "Monthly Sync (Rescheduled Dec)",
      recurrenceRule: null,
      recurringSeriesId: "master-oct",
      originalStartTime: new Date("2026-12-05T14:00:00.000Z"),
      startDate: new Date("2026-12-06T14:00:00.000Z"),
      endDate: new Date("2026-12-06T15:00:00.000Z"),
      shares: priorRecurringMaster.shares,
    };

    // Duplicate leave projection row created by LeaveService (sourceModule: "hrms_leave")
    const syncedLeaveCalendarEvent = {
      id: "ce-leave-dup-1",
      tenantId,
      userId: empUserId,
      title: "Leave: Emp One (Annual Leave)",
      description: "",
      startDate: new Date("2026-12-10T00:00:00.000Z"),
      endDate: new Date("2026-12-12T23:59:59.000Z"),
      allDay: true,
      category: "leave",
      sourceModule: "hrms_leave",
      sourceId: "leave-req-1",
      visibility: "team",
      status: "confirmed",
      timezone: "UTC",
      shares: [],
      reminders: [],
      user: { id: empUserId, email: "emp1@t.com", profile: { fullName: "Emp One", avatarUrl: null } },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    let userFindManyCalls = 0;

    const mockDb = {
      tenant: { findUnique: vi.fn(async () => ({ id: tenantId, timezone: "UTC" })) },
      userRoleAssignment: { findUnique: vi.fn(async () => null) },
      userPermissionOverride: { findMany: vi.fn(async () => []) },
      user: {
        findMany: vi.fn(async ({ where }: any) => {
          userFindManyCalls++;
          const ids: string[] = where?.id?.in || [];
          const rows = [
            { id: empUserId, email: "emp1@t.com", profile: { fullName: "Emp One", avatarUrl: "https://cdn/emp1.png", tenantId } },
            // cross-tenant profile must be filtered cleanly by where.profile.tenantId
          ];
          return rows.filter((r) => ids.includes(r.id) && r.profile.tenantId === where?.profile?.tenantId);
        }),
      },
      employee: {
        findFirst: vi.fn(async ({ where }: any) => {
          if (where?.userId === empUserId) {
            return { id: "emp-row-1", departmentId: "dept-eng", managerId: null, branchId: "branch-blr" };
          }
          return null;
        }),
        findMany: vi.fn(async () => []),
      },
      calendarEvent: {
        findMany: vi.fn(async ({ where }: any) => {
          if (where?.recurringSeriesId?.in) return [decException];
          if (where?.recurrenceRule?.not === null) return [priorRecurringMaster];
          return [octOutOfRangeSingle, decException, syncedLeaveCalendarEvent].filter((ev) => {
            if (where?.startDate?.lte && ev.startDate > where.startDate.lte) return false;
            if (where?.endDate?.gte && ev.endDate < where.endDate.gte) return false;
            return true;
          });
        }),
      },
      workspaceTodo: { findMany: vi.fn(async () => []) },
      leaveRequest: {
        findMany: vi.fn(async () => [
          {
            id: "leave-req-1",
            tenantId,
            employeeId: "emp-row-1",
            startDate: new Date("2026-12-10T00:00:00.000Z"),
            endDate: new Date("2026-12-12T00:00:00.000Z"),
            days: 3,
            reason: "Family trip",
            status: "approved",
            createdAt: new Date(),
            updatedAt: new Date(),
            employee: { id: "emp-row-1", firstName: "Emp", lastName: "One", employeeCode: "E01", userId: empUserId, department: { name: "Eng" } },
            leaveType: { name: "Annual Leave", color: "#f59e0b", isPaid: true },
          },
          {
            id: "leave-req-2",
            tenantId,
            employeeId: "emp-row-2",
            startDate: new Date("2026-12-10T00:00:00.000Z"),
            endDate: new Date("2026-12-10T00:00:00.000Z"),
            days: 1,
            reason: "Personal",
            status: "approved",
            createdAt: new Date(),
            updatedAt: new Date(),
            employee: { id: "emp-row-2", firstName: "Emp", lastName: "Two", employeeCode: "E02", userId: "user-emp-2", department: { name: "Eng" } },
            leaveType: { name: "Casual Leave", color: "#10b981", isPaid: true },
          },
        ]),
      },
      holiday: {
        findMany: vi.fn(async () => [
          { id: "hol-all", tenantId, name: "National Day", date: new Date("2026-12-25T00:00:00.000Z"), type: "Public", status: "active", branchIds: [] },
          { id: "hol-blr", tenantId, name: "BLR Regional", date: new Date("2026-12-18T00:00:00.000Z"), type: "Regional", status: "active", branchIds: ["branch-blr"] },
          { id: "hol-nyc", tenantId, name: "NYC Only", date: new Date("2026-12-19T00:00:00.000Z"), type: "Regional", status: "active", branchIds: ["branch-nyc"] },
        ]),
      },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...activeUser, tenantId };
        next();
      },
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (_req: any, _res: any, next: any) => next(),
    }));

    const { calendarRouter } = await import("../routes/calendar.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/calendar", calendarRouter);

    // 1. Full December window
    const { status, body } = await callRoute(
      app,
      "/api/calendar/events?startDate=2026-12-01T00:00:00.000Z&endDate=2026-12-31T23:59:59.000Z"
    );

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    const items = body.data as any[];

    // Out-of-range non-recurring event must be excluded
    expect(items.some((i) => i.id === "single-oct-old")).toBe(false);

    // Prior-month recurring master expanded Dec occurrence ONCE (overridden by decException) + preserved metadata
    const syncMatches = items.filter((i) => i.id === "exc-dec");
    expect(syncMatches).toHaveLength(1);
    expect(syncMatches[0].masterEventId).toBe("master-oct");
    expect(syncMatches[0].organizerName).toBe("HR Lead");
    expect(syncMatches[0].description).toBe("Agenda"); // META stripped
    expect(syncMatches[0].userRsvp).toBe("accepted");
    expect(syncMatches[0].shares[0].recipientName).toBe("Emp One");
    expect(syncMatches[0].shares[0].recipientEmail).toBe("emp1@t.com");
    expect(syncMatches[0].shares[0].recipientAvatarUrl).toBe("https://cdn/emp1.png");
    // Missing/deleted user gets safe fallback instead of raw UUID
    expect(syncMatches[0].shares[1].recipientName).toBe("Former Member");
    // Single batched query used for recipient enrichment
    expect(userFindManyCalls).toBe(1);

    // Approved leave #1 appears ONCE (no hrms_leave duplicate) + multi-day end bound preserved
    const leave1Matches = items.filter((i) => i.sourceId === "leave-req-1");
    expect(leave1Matches).toHaveLength(1);
    expect(leave1Matches[0].id).toBe("leave-leave-req-1");
    expect(leave1Matches[0].endDate).toBe("2026-12-12T23:59:59.999Z");
    // Two employees' separate leaves remain distinct
    expect(items.filter((i) => i.sourceDomain === "leave")).toHaveLength(2);

    // Holidays filtered to org-wide + employee branch (branch-nyc excluded!)
    const holidayIds = items.filter((i) => i.sourceDomain === "holiday").map((i) => i.id);
    expect(holidayIds).toContain("holiday-hol-all");
    expect(holidayIds).toContain("holiday-hol-blr");
    expect(holidayIds).not.toContain("holiday-hol-nyc");

    // 2. Category filtering suppresses unrelated holidays (?category=Meetings -> zero holidays)
    const { body: meetingOnly } = await callRoute(
      app,
      "/api/calendar/events?startDate=2026-12-01T00:00:00.000Z&endDate=2026-12-31T23:59:59.000Z&category=Meetings"
    );
    expect((meetingOnly.data as any[]).some((i) => i.sourceDomain === "holiday")).toBe(false);
  });

  it("CalendarService.getEvents queries synced project/crm/helpdesk categories and deduplicates hrms_leave", async () => {
    const tenantId = "tenant-cs";
    const mockDb = {
      tenant: { findUnique: vi.fn(async () => ({ id: tenantId, timezone: "America/Los_Angeles" })) },
      employee: { findMany: vi.fn(async () => []), findUnique: vi.fn(async () => null) },
      meeting: { findMany: vi.fn(async () => []) },
      trainingSession: { findMany: vi.fn(async () => []) },
      holiday: { findMany: vi.fn(async () => []) },
      holidayType: { findMany: vi.fn(async () => []) },
      jobCandidateInterview: { findMany: vi.fn(async () => []) },
      candidateOnboarding: { findMany: vi.fn(async () => []) },
      workspaceTodo: { findMany: vi.fn(async () => []) },
      leaveRequest: {
        findMany: vi.fn(async () => [
          {
            id: "lr-1",
            tenantId,
            employeeId: "e-1",
            startDate: new Date("2026-12-14T00:00:00Z"),
            endDate: new Date("2026-12-14T00:00:00Z"),
            status: "approved",
            employee: { firstName: "Jane", lastName: "Doe" },
            leaveType: { name: "Casual" },
          },
        ]),
      },
      calendarEvent: {
        findMany: vi.fn(async ({ where }: any) => {
          const rows = [
            {
              id: "proj-ev-1",
              tenantId,
              userId: "u-hr",
              title: "Release Milestone",
              description: "",
              startDate: new Date("2026-12-15T00:00:00Z"),
              endDate: new Date("2026-12-15T23:59:59Z"),
              allDay: true,
              category: "projects",
              sourceModule: "project_milestone",
              visibility: "team",
              status: "confirmed",
              shares: [],
            },
            {
              id: "leave-ce-dup",
              tenantId,
              userId: "u-1",
              title: "Leave Dup",
              description: "",
              startDate: new Date("2026-12-14T00:00:00Z"),
              endDate: new Date("2026-12-14T23:59:59Z"),
              allDay: true,
              category: "leave",
              sourceModule: "hrms_leave",
              sourceId: "lr-1",
              visibility: "team",
              status: "confirmed",
              shares: [],
            },
          ];
          if (where?.AND) {
            return rows.filter((r) => r.category === "projects");
          }
          return rows;
        }),
      },
    };

    vi.resetModules();
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId, userId: "u-hr", db: mockDb }),
      getTenantDb: () => mockDb,
      requireTenantDb: () => mockDb,
    }));

    const { CalendarService } = await import("../services/calendar.service");
    const allItems = await CalendarService.getEvents(tenantId, {
      userId: "u-hr",
      roles: ["hr_admin"],
      isHR: true,
      startDate: new Date("2026-12-01T00:00:00Z"),
      endDate: new Date("2026-12-31T23:59:59Z"),
    });

    // Duplicate hrms_leave suppressed
    expect(allItems.filter((i) => i.category === "leave")).toHaveLength(1);
    expect(allItems.some((i) => i.sourceId === "proj-ev-1")).toBe(true);

    // Filtering by category="projects" still returns synced CalendarEvent records!
    const projectOnly = await CalendarService.getEvents(tenantId, {
      userId: "u-hr",
      roles: ["hr_admin"],
      isHR: true,
      category: "projects",
      startDate: new Date("2026-12-01T00:00:00Z"),
      endDate: new Date("2026-12-31T23:59:59Z"),
    });
    expect(projectOnly).toHaveLength(1);
    expect(projectOnly[0].sourceDomain).toBe("projects");
  });
});
