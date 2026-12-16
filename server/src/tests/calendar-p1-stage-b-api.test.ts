import { describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

async function reqGet(app: express.Express, path: string) {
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

describe("Calendar P1 Stage B — Test Matrix B: Single-Event Lookup API (GET /api/calendar/events/:id)", () => {
  it("enforces owner, attendee/share, private denial, cross-tenant non-enumeration, recurring master, virtual occurrence, exception merge, and input validation", async () => {
    const tenantA = "tenant-a";
    const tenantB = "tenant-b";
    let authUser: any = { userId: "owner-a", tenantId: tenantA, roles: ["employee"], email: "owner@a.com" };

    const eventsMap = new Map<string, any>([
      [
        "evt-shared-a",
        {
          id: "evt-shared-a",
          tenantId: tenantA,
          userId: "owner-a",
          title: "Architecture Review",
          description: "Private notes<!--META:{\"shares\":[]}-->",
          startDate: new Date("2026-12-20T10:00:00.000Z"),
          endDate: new Date("2026-12-20T11:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          location: "Room 1",
          meetingLink: "https://meet.example.com/1",
          visibility: "private",
          status: "confirmed",
          timezone: "UTC",
          recurrenceRule: null,
          recurringSeriesId: null,
          originalStartTime: null,
          roomId: "room-1",
          room: { id: "room-1", name: "Boardroom", location: "HQ", capacity: 12 },
          user: { id: "owner-a", email: "owner@a.com", profile: { fullName: "Owner Alice", avatarUrl: "https://a/alice.png" } },
          shares: [
            { id: "sh-1", eventId: "evt-shared-a", recipientId: "attendee-a", permission: "edit", rsvpStatus: "tentative", sharedBy: "owner-a", respondedAt: null, createdAt: new Date() },
          ],
          reminders: [{ id: "rem-1", eventId: "evt-shared-a", minutesBefore: 15, channel: "in_app", status: "pending", dispatchedAt: null, customScheduledAt: null, customLabel: null }],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      [
        "evt-private-other",
        {
          id: "evt-private-other",
          tenantId: tenantA,
          userId: "emp-other",
          title: "Confidential Medical Appointment",
          description: "Secret<!--META:{}-->",
          startDate: new Date("2026-12-21T10:00:00.000Z"),
          endDate: new Date("2026-12-21T11:00:00.000Z"),
          allDay: false,
          category: "Personal",
          visibility: "private",
          status: "confirmed",
          timezone: "Asia/Kolkata",
          recurrenceRule: null,
          recurringSeriesId: null,
          originalStartTime: null,
          shares: [],
          reminders: [],
          user: { id: "emp-other", email: "other@a.com", profile: { fullName: "Other Emp", avatarUrl: null } },
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      [
        "master-weekly",
        {
          id: "master-weekly",
          tenantId: tenantA,
          userId: "owner-a",
          title: "Weekly Standup",
          description: "Base standup",
          startDate: new Date("2026-12-07T09:00:00.000Z"),
          endDate: new Date("2026-12-07T09:30:00.000Z"),
          allDay: false,
          category: "Meetings",
          visibility: "organization",
          status: "confirmed",
          timezone: "UTC",
          recurrenceRule: "FREQ=WEEKLY;COUNT=4",
          recurringSeriesId: null,
          originalStartTime: null,
          shares: [],
          reminders: [],
          user: { id: "owner-a", email: "owner@a.com", profile: { fullName: "Owner Alice", avatarUrl: null } },
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      [
        "exc-dec21",
        {
          id: "exc-dec21",
          tenantId: tenantA,
          userId: "owner-a",
          title: "Weekly Standup (Special Session)",
          description: "Moved room",
          startDate: new Date("2026-12-21T11:00:00.000Z"),
          endDate: new Date("2026-12-21T11:30:00.000Z"),
          allDay: false,
          category: "Meetings",
          visibility: "organization",
          status: "confirmed",
          timezone: "UTC",
          recurrenceRule: null,
          recurringSeriesId: "master-weekly",
          originalStartTime: new Date("2026-12-21T09:00:00.000Z"),
          shares: [],
          reminders: [],
          user: { id: "owner-a", email: "owner@a.com", profile: { fullName: "Owner Alice", avatarUrl: null } },
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    ]);

    const deniedOverrides = new Set<string>();

    const mockDb = {
      tenant: { findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, timezone: "UTC" })) },
      userRoleAssignment: { findUnique: vi.fn(async () => null) },
      userPermissionOverride: {
        findMany: vi.fn(async ({ where }: any) =>
          deniedOverrides.has(where?.userId)
            ? [{ permission: { code: "hrm.events.view" }, effect: "DENY" }]
            : []
        ),
      },
      employee: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
      user: {
        findMany: vi.fn(async ({ where }: any) => {
          const ids: string[] = where?.id?.in || [];
          if (where?.profile?.tenantId !== tenantA) return [];
          return ids.includes("attendee-a")
            ? [{ id: "attendee-a", email: "att@a.com", profile: { fullName: "Attendee Bob", avatarUrl: "https://a/bob.png", tenantId: tenantA } }]
            : [];
        }),
      },
      calendarEvent: {
        findFirst: vi.fn(async ({ where }: any) => {
          for (const ev of eventsMap.values()) {
            if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
            if (where?.id && ev.id !== where.id) continue;
            if (where?.recurringSeriesId && ev.recurringSeriesId !== where.recurringSeriesId) continue;
            if (where?.originalStartTime) {
              if (!ev.originalStartTime || new Date(ev.originalStartTime).getTime() !== new Date(where.originalStartTime).getTime()) {
                continue;
              }
            }
            return ev;
          }
          return null;
        }),
      },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...authUser };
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

    // 1. Owner lookup succeeds with enriched metadata & sanitized description
    const ownerRes = await reqGet(app, "/api/calendar/events/evt-shared-a");
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.success).toBe(true);
    expect(ownerRes.body.data.description).toBe("Private notes");
    expect(ownerRes.body.data.userPermission).toBe("owner");
    expect(ownerRes.body.data.shares[0].recipientName).toBe("Attendee Bob");
    expect(ownerRes.body.data.organizerEmail).toBe("owner@a.com");

    // 2. Shared attendee lookup succeeds with edit permission & RSVP state
    authUser = { userId: "attendee-a", tenantId: tenantA, roles: ["employee"], email: "att@a.com" };
    const attRes = await reqGet(app, "/api/calendar/events/evt-shared-a");
    expect(attRes.status).toBe(200);
    expect(attRes.body.data.userPermission).toBe("edit");
    expect(attRes.body.data.userRsvp).toBe("tentative");

    // 3. Unauthorized user & HR Admin denied on another user's private event
    authUser = { userId: "stranger-a", tenantId: tenantA, roles: ["hr_admin", "tenant_admin"], email: "hr@a.com" };
    const privRes = await reqGet(app, "/api/calendar/events/evt-private-other");
    expect(privRes.status).toBe(403);
    expect(JSON.stringify(privRes.body)).not.toContain("Confidential Medical");

    // 4. Explicit DENY override returns 403 RBAC_EXPLICIT_DENY
    deniedOverrides.add("denied-user");
    authUser = { userId: "denied-user", tenantId: tenantA, roles: ["employee"], email: "d@a.com" };
    const denyRes = await reqGet(app, "/api/calendar/events/master-weekly");
    expect(denyRes.status).toBe(403);
    expect(denyRes.body.code).toBe("RBAC_EXPLICIT_DENY");

    // 5. Cross-tenant lookup returns 404 (no cross-tenant enumeration)
    authUser = { userId: "owner-b", tenantId: tenantB, roles: ["tenant_admin"], email: "b@b.com" };
    const crossRes = await reqGet(app, "/api/calendar/events/evt-shared-a");
    expect(crossRes.status).toBe(404);

    // 6. Nonexistent event returns 404
    authUser = { userId: "owner-a", tenantId: tenantA, roles: ["employee"], email: "owner@a.com" };
    const missingRes = await reqGet(app, "/api/calendar/events/evt-does-not-exist");
    expect(missingRes.status).toBe(404);

    // 7. Recurring master lookup returns master with RRULE
    const masterRes = await reqGet(app, "/api/calendar/events/master-weekly");
    expect(masterRes.status).toBe(200);
    expect(masterRes.body.data.recurrenceRule).toBe("FREQ=WEEKLY;COUNT=4");

    // 8. Valid virtual occurrence lookup returns occurrence on Dec 14
    const occ2Ts = new Date("2026-12-14T09:00:00.000Z").getTime();
    const virtRes = await reqGet(app, `/api/calendar/events/rec-master-weekly-${occ2Ts}`);
    expect(virtRes.status).toBe(200);
    expect(virtRes.body.data.id).toBe(`rec-master-weekly-${occ2Ts}`);
    expect(virtRes.body.data.startDate).toBe("2026-12-14T09:00:00.000Z");
    expect(virtRes.body.data.masterEventId).toBe("master-weekly");

    // 9. Virtual occurrence Dec 21 with exception row merges exception cleanly
    const occ3Ts = new Date("2026-12-21T09:00:00.000Z").getTime();
    const virtExcRes = await reqGet(app, `/api/calendar/events/rec-master-weekly-${occ3Ts}`);
    expect(virtExcRes.status).toBe(200);
    expect(virtExcRes.body.data.id).toBe("exc-dec21");
    expect(virtExcRes.body.data.title).toBe("Weekly Standup (Special Session)");

    // 10. Invalid rec-* ID and bogus occurrence timestamp rejected with 400
    expect((await reqGet(app, "/api/calendar/events/rec-badid")).status).toBe(400);
    expect((await reqGet(app, "/api/calendar/events/rec-master-weekly-999999999999")).status).toBe(400);
    expect((await reqGet(app, "/api/calendar/events/bad!id%20spaces")).status).toBe(400);
  });
});
