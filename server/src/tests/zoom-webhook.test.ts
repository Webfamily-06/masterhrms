import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import crypto from "crypto";

const { state, mockPrisma } = vi.hoisted(() => {
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const tenants = new Map<string, any>([
    ["t1", { id: "t1", slug: "acme", name: "Acme Corp", timezone: "America/New_York" }],
    ["t2", { id: "t2", slug: "beta", name: "Beta Ltd", timezone: "Asia/Kolkata" }],
  ]);

  const zoomMeetings: any[] = [];
  const hrMeetings: any[] = [];
  const meetingAttendees: any[] = [];
  const meetingMinutes: any[] = [];
  const calendarEvents: any[] = [];
  const notifications: any[] = [];
  const auditLogs: any[] = [];
  const socketEmits: Array<{ room: string; event: string; payload: any }> = [];
  const pusherEmits: Array<{ tenantId: string; userId: string; event: string; payload: any }> = [];
  const overrides: any[] = [];
  const users: any[] = [];
  const employees: any[] = [];
  let authUser: any = null;

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => clone(tenants.get(where?.id) || null)),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const t of tenants.values()) {
          if (where?.id === t.id || where?.slug === t.slug) return clone(t);
          if (Array.isArray(where?.OR)) {
            for (const c of where.OR) {
              if (c.id === t.id || c.slug === t.slug) return clone(t);
            }
          }
        }
        return null;
      }),
    },
    tenantAddon: { findFirst: vi.fn(async () => null) },
    userRoleAssignment: {
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async ({ where }: any) =>
        users
          .filter((u) => u.tenantId === where?.tenantId && ["HR_ADMIN", "TENANT_ADMIN"].includes(u.role))
          .map((u) => ({ userId: u.id }))
      ),
    },
    userPermissionOverride: {
      findMany: vi.fn(async ({ where }: any) =>
        clone(overrides.filter((o) => o.userId === where?.userId && o.tenantId === where?.tenantId))
      ),
    },
    user: {
      findFirst: vi.fn(async ({ where }: any) => {
        const eq = String(where?.email?.equals || where?.email || "").toLowerCase();
        const tid = where?.profile?.tenantId;
        const hit = users.find((u) => u.email.toLowerCase() === eq && (!tid || u.tenantId === tid));
        return hit ? clone(hit) : null;
      }),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = employees.find(
          (e) => e.tenantId === where?.tenantId && (!where?.userId || e.userId === where.userId)
        );
        return hit ? clone(hit) : null;
      }),
    },
    auditLog: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `aud-${auditLogs.length + 1}`, createdAt: new Date().toISOString(), ...clone(data) };
        auditLogs.push(row);
        return clone(row);
      }),
    },
    notification: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `notif-${notifications.length + 1}`, ...clone(data) };
        notifications.push(row);
        return clone(row);
      }),
    },
  };

  return {
    state: {
      clone,
      tenants,
      zoomMeetings,
      hrMeetings,
      meetingAttendees,
      meetingMinutes,
      calendarEvents,
      notifications,
      auditLogs,
      socketEmits,
      pusherEmits,
      overrides,
      users,
      employees,
      get authUser() {
        return authUser;
      },
      set authUser(val: any) {
        authUser = val;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantContext: () => (state.authUser ? { tenantId: state.authUser.tenantId, db: mockPrisma } : null),
  getTenantDb: () => mockPrisma,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.authUser) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.authUser;
    return next();
  },
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!state.authUser) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.authUser;
    return next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/tenant-context.middleware.js", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => next(),
}));

vi.mock("../socket", () => ({
  getIO: () => ({
    to: (room: string) => ({
      emit: (event: string, payload: any) => {
        state.socketEmits.push({ room, event, payload });
      },
    }),
  }),
  broadcastToTenant: (tenantId: string, event: string, payload: any) => {
    state.socketEmits.push({ room: `tenant:${tenantId}`, event, payload });
  },
  broadcastToUser: (userId: string, event: string, payload: any) => {
    state.socketEmits.push({ room: `user:${userId}`, event, payload });
  },
}));

vi.mock("../services/pusher.service", () => ({
  PusherService: {
    triggerUserEvent: async (tenantId: string, userId: string, event: string, payload: any) => {
      state.pusherEmits.push({ tenantId, userId, event, payload });
    },
  },
}));

import {
  BookingConferencingService,
  InMemoryBookingConferencingStore,
} from "../services/booking-conferencing.service";
import {
  computeZoomSignature,
  computeZoomValidationToken,
  verifyZoomWebhookSignature,
  ZoomWebhookService,
  type ZoomWebhookDbAdapter,
} from "../services/zoom-webhook.service";
import { zoomWebhookPublicRouter, zoomWebhookAdminRouter } from "../routes/zoom-webhook.routes";

function createTestDbAdapter(): ZoomWebhookDbAdapter {
  return {
    async findZoomMeetings(tenantId, zoomMeetingId) {
      return state.zoomMeetings
        .filter((m) => m.tenantId === tenantId && (m.zoomMeetingId === zoomMeetingId || (m.joinUrl || "").includes(zoomMeetingId)))
        .map((m) => state.clone(m));
    },
    async updateZoomMeeting(id, tenantId, data) {
      const hit = state.zoomMeetings.find((m) => m.id === id && m.tenantId === tenantId);
      if (hit) Object.assign(hit, state.clone(data));
    },
    async findHrMeetings(tenantId, zoomMeetingId) {
      return state.hrMeetings
        .filter((m) => m.tenantId === tenantId && (m.meetingUrl || "").includes(zoomMeetingId))
        .map((m) => ({
          ...state.clone(m),
          attendees: state.meetingAttendees
            .filter((a) => a.meetingId === m.id)
            .map((a) => ({
              ...state.clone(a),
              employee: state.employees.find((e) => e.id === a.employeeId) || null,
            })),
        }));
    },
    async updateHrMeeting(id, tenantId, data) {
      const hit = state.hrMeetings.find((m) => m.id === id && m.tenantId === tenantId);
      if (hit) Object.assign(hit, state.clone(data));
    },
    async updateMeetingAttendee(attendeeId, data) {
      const hit = state.meetingAttendees.find((a) => a.id === attendeeId);
      if (hit) Object.assign(hit, state.clone(data));
    },
    async createMeetingMinuteIfNew(params) {
      const dup = state.meetingMinutes.find(
        (mm) =>
          mm.tenantId === params.tenantId &&
          mm.meetingId === params.meetingId &&
          mm.topic === params.topic &&
          mm.content === params.content
      );
      if (dup) return false;
      state.meetingMinutes.push({ id: `min-${state.meetingMinutes.length + 1}`, ...state.clone(params) });
      return true;
    },
    async findCalendarEvents(tenantId, zoomMeetingId) {
      return state.calendarEvents
        .filter((e) => e.tenantId === tenantId && (e.meetingLink || "").includes(zoomMeetingId))
        .map((e) => state.clone(e));
    },
    async updateCalendarEvent(id, tenantId, data) {
      const hit = state.calendarEvents.find((e) => e.id === id && e.tenantId === tenantId);
      if (hit) Object.assign(hit, state.clone(data));
    },
    async findTenantAdminUserIds(tenantId) {
      return state.users
        .filter((u) => u.tenantId === tenantId && ["HR_ADMIN", "TENANT_ADMIN"].includes(u.role))
        .map((u) => u.id);
    },
    async resolveUserIdByEmail(tenantId, email) {
      const clean = email.trim().toLowerCase();
      const hit = state.users.find((u) => u.tenantId === tenantId && u.email.toLowerCase() === clean);
      return hit ? hit.id : null;
    },
  };
}

function buildTestApp() {
  const app = express();
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use("/api/webhooks/zoom", zoomWebhookPublicRouter);
  app.use("/api/hr-meetings/webhooks", (req: any, res: any, next: any) => {
    if (!state.authUser) return res.status(401).json({ error: "Unauthorized" });
    req.user = state.authUser;
    return next();
  }, zoomWebhookAdminRouter);
  return app;
}

async function httpRequest(
  app: express.Express,
  method: "GET" | "POST",
  path: string,
  options?: {
    rawBody?: string;
    headers?: Record<string, string>;
  }
): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
      body: method === "POST" ? options?.rawBody : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, body: json };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("Zoom Meetings Webhooks — Verification, Multi-Tenant Sync & Security", () => {
  let store: InMemoryBookingConferencingStore;
  const SECRET_T1 = "zm_sec_tenant_one_abcdef123456";
  const SECRET_T2 = "zm_sec_tenant_two_zyxwvu987654";
  const MEETING_NUM = "98765432101";

  beforeEach(async () => {
    store = new InMemoryBookingConferencingStore();
    store.setTenantSlug("t1", "acme");
    store.setTenantSlug("t2", "beta");
    BookingConferencingService.setStore(store);
    ZoomWebhookService.setDbAdapterForTests(createTestDbAdapter());

    state.zoomMeetings.length = 0;
    state.hrMeetings.length = 0;
    state.meetingAttendees.length = 0;
    state.meetingMinutes.length = 0;
    state.calendarEvents.length = 0;
    state.notifications.length = 0;
    state.auditLogs.length = 0;
    state.socketEmits.length = 0;
    state.pusherEmits.length = 0;
    state.overrides.length = 0;
    state.users.length = 0;
    state.employees.length = 0;
    state.authUser = null;

    state.users.push(
      { id: "u-hr-1", tenantId: "t1", role: "HR_ADMIN", email: "hr@acme.com" },
      { id: "u-emp-1", tenantId: "t1", role: "EMPLOYEE", email: "alex@acme.com" },
      { id: "u-hr-2", tenantId: "t2", role: "HR_ADMIN", email: "hr@beta.com" }
    );
    state.employees.push(
      { id: "e-hr-1", tenantId: "t1", userId: "u-hr-1", email: "hr@acme.com" },
      { id: "e-emp-1", tenantId: "t1", userId: "u-emp-1", email: "alex@acme.com" }
    );

    await BookingConferencingService.saveProviderConfig(
      "t1",
      "zoom",
      {
        enabled: true,
        config: { accountId: "acct-t1", clientId: "cid-t1" },
        secrets: { clientSecret: "cs-t1", webhookSecret: SECRET_T1 },
      },
      "u-hr-1"
    );
    await BookingConferencingService.saveProviderConfig(
      "t2",
      "zoom",
      {
        enabled: true,
        config: { accountId: "acct-t2", clientId: "cid-t2" },
        secrets: { clientSecret: "cs-t2", webhookSecret: SECRET_T2 },
      },
      "u-hr-2"
    );

    state.zoomMeetings.push({
      id: "zm-1",
      tenantId: "t1",
      topic: "Q4 Architecture Review",
      startDate: new Date("2026-12-20T00:00:00.000Z"),
      startTime: "10:00",
      durationMinutes: 60,
      status: "scheduled",
      zoomMeetingId: MEETING_NUM,
      joinUrl: `https://zoom.us/j/${MEETING_NUM}?pwd=123`,
      startUrl: `https://zoom.us/s/${MEETING_NUM}`,
    });

    state.hrMeetings.push({
      id: "hm-1",
      tenantId: "t1",
      title: "Q4 Architecture Review",
      status: "scheduled",
      meetingUrl: `https://zoom.us/j/${MEETING_NUM}?pwd=123`,
      organizerId: "e-hr-1",
      organizer: { id: "e-hr-1", userId: "u-hr-1", email: "hr@acme.com" },
      startTime: new Date("2026-12-20T15:00:00.000Z"),
      endTime: new Date("2026-12-20T16:00:00.000Z"),
    });

    state.meetingAttendees.push({
      id: "att-1",
      meetingId: "hm-1",
      employeeId: "e-emp-1",
      rsvpStatus: "pending",
      attendanceStatus: "not_attended",
    });

    state.calendarEvents.push({
      id: "ce-1",
      tenantId: "t1",
      userId: "u-hr-1",
      title: "Q4 Architecture Review",
      status: "confirmed",
      meetingLink: `https://zoom.us/j/${MEETING_NUM}?pwd=123`,
      shares: [{ recipientId: "u-emp-1" }],
    });
  });

  it("handles official Zoom endpoint.url_validation HMAC challenge-response", async () => {
    const app = buildTestApp();
    const rawBody = JSON.stringify({
      event: "endpoint.url_validation",
      event_ts: Date.now(),
      payload: {
        plainToken: "zoom_challenge_plain_987654",
      },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = computeZoomSignature(SECRET_T1, ts, rawBody);

    const res = await httpRequest(app, "POST", "/api/webhooks/zoom/acme", {
      rawBody,
      headers: {
        "x-zm-request-timestamp": ts,
        "x-zm-signature": sig,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      plainToken: "zoom_challenge_plain_987654",
      encryptedToken: computeZoomValidationToken(SECRET_T1, "zoom_challenge_plain_987654"),
    });
  });

  it("rejects tampered rawBody, expired replay timestamps, and cross-tenant signatures with 401", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const raw = JSON.stringify({ event: "meeting.started", payload: { account_id: "acct-t1" } });
    const sig = computeZoomSignature(SECRET_T1, ts, raw);

    expect(
      verifyZoomWebhookSignature({
        secretToken: SECRET_T1,
        signatureHeader: sig,
        timestampHeader: ts,
        rawBody: raw,
      }).valid
    ).toBe(true);

    // Tampered payload fails constant-time check
    expect(
      verifyZoomWebhookSignature({
        secretToken: SECRET_T1,
        signatureHeader: sig,
        timestampHeader: ts,
        rawBody: raw.replace("meeting.started", "meeting.deleted"),
      }).valid
    ).toBe(false);

    // Expired timestamp (> 5 mins ago) rejected
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const staleSig = computeZoomSignature(SECRET_T1, staleTs, raw);
    expect(
      verifyZoomWebhookSignature({
        secretToken: SECRET_T1,
        signatureHeader: staleSig,
        timestampHeader: staleTs,
        rawBody: raw,
      }).valid
    ).toBe(false);
  });

  it("enforces tenant isolation when Tenant A secret tries to trigger Tenant B endpoint", async () => {
    const app = buildTestApp();
    const ts = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify({
      event: "meeting.started",
      event_ts: Date.now(),
      payload: {
        account_id: "acct-t2",
        object: { id: MEETING_NUM, uuid: "uuid-t2-1", host_id: "h2", topic: "T2 Sync" },
      },
    });
    const wrongSig = computeZoomSignature(SECRET_T1, ts, rawBody);

    const res = await httpRequest(app, "POST", "/api/webhooks/zoom", {
      rawBody,
      headers: {
        "x-zm-request-timestamp": ts,
        "x-zm-signature": wrongSig,
      },
    });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("INVALID_WEBHOOK_SIGNATURE");
  });

  it("syncs meeting.started, meeting.ended, meeting.updated, meeting.deleted, and meeting.recovered across DB and Realtime", async () => {
    const app = buildTestApp();
    const sendSigned = async (bodyObj: Record<string, unknown>, trackingId?: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const rawBody = JSON.stringify(bodyObj);
      return httpRequest(app, "POST", "/api/webhooks/zoom", {
        rawBody,
        headers: {
          "x-zm-request-timestamp": ts,
          "x-zm-signature": computeZoomSignature(SECRET_T1, ts, rawBody),
          ...(trackingId ? { "x-zm-trackingid": trackingId } : {}),
        },
      });
    };

    // 1. meeting.started (same event_ts + trackingId simulates Zoom redelivery)
    const startTs = Date.now();
    const startRes = await sendSigned(
      {
        event: "meeting.started",
        event_ts: startTs,
        payload: {
          account_id: "acct-t1",
          object: { id: MEETING_NUM, uuid: "uuid-1", host_id: "h1", topic: "Q4 Architecture Review" },
        },
      },
      "trk-start-1"
    );
    expect(startRes.status).toBe(200);
    expect(state.zoomMeetings[0].status).toBe("started");
    expect(state.hrMeetings[0].status).toBe("in_progress");
    expect(state.socketEmits.some((e) => e.event === "meeting:upcoming:sync")).toBe(true);
    expect(state.pusherEmits.some((e) => e.event === "calendar:event-updated" && e.userId === "u-emp-1")).toBe(true);

    // Duplicate redelivery returns duplicate: true without redundant writes
    const dupRes = await sendSigned(
      {
        event: "meeting.started",
        event_ts: startTs,
        payload: {
          account_id: "acct-t1",
          object: { id: MEETING_NUM, uuid: "uuid-1", host_id: "h1", topic: "Q4 Architecture Review" },
        },
      },
      "trk-start-1"
    );
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicate).toBe(true);

    // 2. meeting.updated
    const updRes = await sendSigned({
      event: "meeting.updated",
      event_ts: Date.now() + 10,
      payload: {
        account_id: "acct-t1",
        operator: "hr@acme.com",
        operator_id: "h1",
        time_stamp: Date.now(),
        scope: "all",
        old_object: null,
        object: {
          id: Number(MEETING_NUM),
          uuid: "uuid-1",
          topic: "Q4 Finalized Architecture Review",
          agenda: "Reviewed system diagram",
          start_time: "2026-12-21T19:00:00Z", // 14:00 America/New_York (EST)
          duration: 90,
          timezone: "America/New_York",
        },
      },
    });
    expect(updRes.status).toBe(200);
    expect(state.zoomMeetings[0].topic).toBe("Q4 Finalized Architecture Review");
    expect(state.zoomMeetings[0].durationMinutes).toBe(90);
    expect(state.zoomMeetings[0].startTime).toBe("14:00");
    expect(state.hrMeetings[0].title).toBe("Q4 Finalized Architecture Review");
    expect(state.calendarEvents[0].title).toBe("Q4 Finalized Architecture Review");
    expect(state.calendarEvents[0].timezone).toBe("America/New_York");

    // 3. meeting.ended
    const endRes = await sendSigned({
      event: "meeting.ended",
      event_ts: Date.now() + 20,
      payload: {
        account_id: "acct-t1",
        object: { id: MEETING_NUM, uuid: "uuid-1", host_id: "h1", topic: "Q4 Finalized Architecture Review" },
      },
    });
    expect(endRes.status).toBe(200);
    expect(state.zoomMeetings[0].status).toBe("ended");
    expect(state.hrMeetings[0].status).toBe("completed");

    // 4. meeting.deleted
    const delRes = await sendSigned({
      event: "meeting.deleted",
      event_ts: Date.now() + 30,
      payload: {
        account_id: "acct-t1",
        operator: "hr@acme.com",
        operator_id: "h1",
        operation: "all",
        object: { id: Number(MEETING_NUM), uuid: "uuid-1", host_id: "h1", topic: "Q4 Finalized Architecture Review", type: 2 },
      },
    });
    expect(delRes.status).toBe(200);
    expect(state.zoomMeetings[0].status).toBe("cancelled");
    expect(state.hrMeetings[0].status).toBe("cancelled");
    expect(state.calendarEvents[0].status).toBe("cancelled");
    expect(state.pusherEmits.some((e) => e.event === "calendar:event-cancelled")).toBe(true);

    // 5. meeting.recovered
    const recRes = await sendSigned({
      event: "meeting.recovered",
      event_ts: Date.now() + 40,
      payload: {
        account_id: "acct-t1",
        operator: "hr@acme.com",
        operator_id: "h1",
        object: { id: MEETING_NUM, uuid: "uuid-1", host_id: "h1", topic: "Q4 Finalized Architecture Review" },
      },
    });
    expect(recRes.status).toBe(200);
    expect(state.zoomMeetings[0].status).toBe("scheduled");
    expect(state.hrMeetings[0].status).toBe("scheduled");
    expect(state.calendarEvents[0].status).toBe("confirmed");
  });

  it("syncs participant attendance/RSVP, AI Companion summaries into MeetingMinute, security risk alerts, and redacts tokens/PINs", async () => {
    const app = buildTestApp();
    const postEvent = async (bodyObj: Record<string, unknown>) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const rawBody = JSON.stringify(bodyObj);
      return httpRequest(app, "POST", "/api/webhooks/zoom", {
        rawBody,
        headers: {
          "x-zm-request-timestamp": ts,
          "x-zm-signature": computeZoomSignature(SECRET_T1, ts, rawBody),
        },
      });
    };

    // invitation_accepted -> updates MeetingAttendee rsvpStatus
    await postEvent({
      event: "meeting.invitation_accepted",
      event_ts: 1700000001000,
      payload: {
        account_id: "acct-t1",
        operator: "alex@acme.com",
        operator_id: "u-emp-1",
        object: {
          id: MEETING_NUM,
          uuid: "u-inv-1",
          host_id: "h1",
          topic: "Q4 Architecture Review",
          participant: { participant_user_id: "u-emp-1", email: "alex@acme.com" },
        },
      },
    });
    expect(state.meetingAttendees[0].rsvpStatus).toBe("accepted");

    // participant_joined -> updates MeetingAttendee attendanceStatus = "present"
    await postEvent({
      event: "meeting.participant_joined",
      event_ts: 1700000002000,
      payload: {
        account_id: "acct-t1",
        object: {
          id: MEETING_NUM,
          uuid: "u-join-1",
          host_id: "h1",
          duration: 60,
          type: 2,
          participant: {
            user_id: "16779264",
            user_name: "Alex Employee",
            email: "alex@acme.com",
            join_time: "2026-12-20T15:01:00Z",
          },
        },
      },
    });
    expect(state.meetingAttendees[0].attendanceStatus).toBe("present");

    // participant_jbh_waiting -> notifies host
    const waitRes = await postEvent({
      event: "meeting.participant_jbh_waiting",
      event_ts: 1700000003000,
      payload: {
        account_id: "acct-t1",
        object: {
          id: MEETING_NUM,
          uuid: "u-jbh-1",
          host_id: "h1",
          topic: "Q4 Architecture Review",
          type: 2,
          duration: 60,
          participant: { user_name: "External Candidate" },
        },
      },
    });
    expect(waitRes.status).toBe(200);
    expect(state.notifications.some((n) => n.title.includes("Participant Waiting"))).toBe(true);

    // summary_recovered & aic_transcript_completed -> creates deduplicated MeetingMinute records
    await postEvent({
      event: "meeting.summary_recovered",
      event_ts: 1700000004000,
      payload: {
        account_id: "acct-t1",
        operator: "hr@acme.com",
        operator_id: "h1",
        object: {
          meeting_host_id: "h1",
          meeting_host_email: "hr@acme.com",
          meeting_uuid: "u-sum-1",
          meeting_id: Number(MEETING_NUM),
          meeting_topic: "Q4 Architecture Review",
          meeting_start_time: "2026-12-20T15:00:00Z",
          meeting_end_time: "2026-12-20T16:00:00Z",
          summary_start_time: "2026-12-20T15:00:00Z",
          summary_end_time: "2026-12-20T16:00:00Z",
          summary_created_time: "2026-12-20T16:01:00Z",
          summary_last_modified_time: "2026-12-20T16:05:00Z",
          summary_title: "Recovered Executive Summary",
        },
      },
    });
    await postEvent({
      event: "meeting.aic_transcript_completed",
      event_ts: 1700000005000,
      payload: {
        account_id: "acct-t1",
        object: {
          host_id: "h1",
          meeting_uuid: "u-trn-1",
          meeting_id: Number(MEETING_NUM),
          meeting_topic: "Q4 Architecture Review",
          meeting_start_time: "2026-12-20T15:00:00Z",
          file_id: "aDYlohsHRtCd4ii1uC290OP",
          attach_type: "durable_transcript",
        },
      },
    });
    expect(state.meetingMinutes.length).toBe(2);
    expect(state.meetingMinutes[0].topic).toContain("Recovered Executive Summary");
    expect(state.meetingMinutes[1].content).toContain("aDYlohsHRtCd4ii1uC290OP");

    // meeting.risk_alert -> high-priority security notification & socket alert
    await postEvent({
      event: "meeting.risk_alert",
      event_ts: 1700000006000,
      payload: {
        account_id: "acct-t1",
        object: {
          id: Number(MEETING_NUM),
          uuid: "u-risk-1",
          host_id: "h1",
          host_email: "hr@acme.com",
          topic: "Q4 Architecture Review",
          type: 2,
          armn_details: {
            post_platform: "Twitter",
            social_link: "https://twitter.com/example/status/123",
            recommended_enable_settings: ["enablePassword", "enableWaitingRoom"],
          },
        },
      },
    });
    expect(state.socketEmits.some((e) => e.event === "zoom:security:alert")).toBe(true);
    expect(state.notifications.some((n) => n.module === "SECURITY_ALERT")).toBe(true);

    // recording.archive_files_completed & user.tsp_created -> download_token and leader_pin redacted
    await postEvent({
      event: "recording.archive_files_completed",
      event_ts: 1700000007000,
      download_token: "SUPER_SECRET_DOWNLOAD_TOKEN_999",
      payload: {
        account_id: "acct-t1",
        object: {
          id: Number(MEETING_NUM),
          uuid: "u-arch-1",
          archive_files: [
            {
              id: "af-1",
              file_type: "MP4",
              file_name: "video.mp4",
              download_url: "https://zoom.us/rec/archive/download/xxx?access_token=LEAK_ME_NOT",
            },
          ],
        },
      },
    });
    await postEvent({
      event: "user.tsp_created",
      event_ts: 1700000008000,
      payload: {
        account_id: "acct-t1",
        operator: "hr@acme.com",
        operator_id: "h1",
        object: {
          id: "tsp-u1",
          email: "hr@acme.com",
          tsp_credentials: {
            conference_code: "998877",
            leader_pin: "SECRET_PIN_1234",
            dial_in_numbers: [{ code: "1", number: "+15551234567", type: "toll" }],
          },
        },
      },
    });

    const events = await ZoomWebhookService.listRecentWebhookEvents("t1", { limit: 20 });
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain("SUPER_SECRET_DOWNLOAD_TOKEN_999");
    expect(serialized).not.toContain("LEAK_ME_NOT");
    expect(serialized).not.toContain("SECRET_PIN_1234");
    expect(serialized).toContain("[REDACTED]");
  });

  it("enforces RBAC & explicit DENY on /api/hr-meetings/webhooks/* and hides webhookSecret", async () => {
    const app = buildTestApp();

    // HR Admin can fetch webhook setup without leaking secret plaintext
    state.authUser = { id: "u-hr-1", userId: "u-hr-1", tenantId: "t1", role: "HR_ADMIN", email: "hr@acme.com" };
    const cfgRes = await httpRequest(app, "GET", "/api/hr-meetings/webhooks/config");
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.data.hasWebhookSecret).toBe(true);
    expect(JSON.stringify(cfgRes.body)).not.toContain(SECRET_T1);

    const testRes = await httpRequest(app, "POST", "/api/hr-meetings/webhooks/test-challenge", {
      rawBody: JSON.stringify({ plainToken: "check-123" }),
    });
    expect(testRes.status).toBe(200);
    expect(testRes.body.data.signatureVerified).toBe(true);

    // Explicit DENY overrides HR Admin access
    state.overrides.push({ tenantId: "t1", userId: "u-hr-1", permissionCode: "hrm.meetings.manage", effect: "DENY" });
    const denyRes = await httpRequest(app, "GET", "/api/hr-meetings/webhooks/config");
    expect(denyRes.status).toBe(403);
    expect(denyRes.body.code).toBe("RBAC_EXPLICIT_DENY");

    // Employee without meetings permissions cannot read events
    state.authUser = { id: "u-emp-1", userId: "u-emp-1", tenantId: "t1", role: "EMPLOYEE", email: "alex@acme.com" };
    const empRes = await httpRequest(app, "GET", "/api/hr-meetings/webhooks/events");
    expect(empRes.status).toBe(403);
  });
});
