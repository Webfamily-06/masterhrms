import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import http from "node:http";

async function httpReq(
  app: express.Express,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  rawBody?: string
) {
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = (srv.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers,
      body: rawBody,
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

describe("Calendar P1 Stage C — Test Matrix E: Secure Pre-Auth Internal Cron Endpoint", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.INTERNAL_CRON_SECRET = "local-test-cron-secret-9988";
    process.env.CRON_SECRET = "vercel-cron-secret-7766";
  });

  it("authenticates internal cron BEFORE requireAuth without leaking secrets, enforces POST/JSON/rate-safe checks, rejects missing/invalid secrets, and keeps Admin scoped", async () => {
    let authUser: any = null;
    const runScheduledTickSpy = vi.fn(async (tenantId?: string) => ({
      events: {
        evaluatedCount: 2,
        dispatchedCount: 1,
        details: [{ eventId: "e1", reminderId: "r1", minutesBefore: 15, channel: "in_app" }],
        metrics: {
          queryDurationMs: 1,
          batchDurationMs: 2,
          totalDurationMs: 3,
          lockAcquisitions: 1,
          lockContentions: 0,
          claimedCount: 1,
          dispatchedCount: 1,
          emailSentCount: 0,
          emailFailedCount: 0,
          inAppSentCount: 1,
          inAppFailedCount: 0,
          retryScheduledCount: 0,
          recoveredClaimCount: 0,
          expiredCount: 0,
          oldestDueAgeMs: 0,
          scopedTenantId: tenantId || "ALL",
        },
      },
      todos: { evaluatedCount: 1, dispatchedCount: 1, details: [] },
    }));

    const mockDb: any = {
      tenant: { findUnique: vi.fn(async () => ({ id: "t-1", timezone: "UTC" })) },
      userRoleAssignment: { findUnique: vi.fn(async () => null) },
      userPermissionOverride: { findMany: vi.fn(async () => []) },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, res: any, next: any) => {
        if (!authUser) return res.status(401).json({ error: "Unauthorized" });
        req.user = authUser;
        next();
      },
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../services/calendar-reminder.scheduler", async (importOriginal) => {
      const actual: any = await importOriginal();
      return {
        ...actual,
        CalendarReminderScheduler: {
          ...actual.CalendarReminderScheduler,
          runScheduledTick: runScheduledTickSpy,
          getHealthState: vi.fn(() => ({ jobKey: "calendar.reminders_tick", inFlightTicks: 0 })),
        },
      };
    });

    const { calendarRouter } = await import("../routes/calendar.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/calendar", calendarRouter);

    // 1. Valid x-internal-cron-secret WITHOUT any user session -> succeeds BEFORE requireAuth!
    const validRes = await httpReq(app, "POST", "/api/calendar/reminders/process-due", {
      "x-internal-cron-secret": "local-test-cron-secret-9988",
      "Content-Type": "application/json",
    });
    expect(validRes.status).toBe(200);
    expect(validRes.body.success).toBe(true);
    expect(validRes.body.data.dispatchedCount).toBe(1);
    expect(runScheduledTickSpy).toHaveBeenCalledWith(undefined);
    expect(JSON.stringify(validRes.body)).not.toContain("local-test-cron-secret-9988");

    // 2. Valid Vercel Authorization: Bearer <CRON_SECRET> -> succeeds cleanly!
    const bearerRes = await httpReq(app, "POST", "/api/calendar/reminders/process-due", {
      Authorization: "Bearer vercel-cron-secret-7766",
    });
    expect(bearerRes.status).toBe(200);
    expect(JSON.stringify(bearerRes.body)).not.toContain("vercel-cron-secret-7766");

    // 3. Invalid secret -> 401 INVALID_CRON_SECRET, zero invocations
    const countBeforeBad = runScheduledTickSpy.mock.calls.length;
    const badRes = await httpReq(app, "POST", "/api/calendar/reminders/process-due", {
      "x-internal-cron-secret": "wrong-secret",
    });
    expect(badRes.status).toBe(401);
    expect(badRes.body.code).toBe("INVALID_CRON_SECRET");
    expect(runScheduledTickSpy.mock.calls.length).toBe(countBeforeBad);

    // 4. Browser request without secret or JWT (even with spoofed headers) -> 401 Unauthorized!
    const browserNoAuth = await httpReq(app, "POST", "/api/calendar/reminders/process-due", {
      Origin: "https://evil.example.com",
      "x-cron-trigger": "true",
    });
    expect(browserNoAuth.status).toBe(401);
    expect(runScheduledTickSpy.mock.calls.length).toBe(countBeforeBad);

    // 5. Invalid HTTP method (GET) -> 405 Method Not Allowed
    const getRes = await httpReq(app, "GET", "/api/calendar/reminders/process-due", {
      "x-internal-cron-secret": "local-test-cron-secret-9988",
    });
    expect(getRes.status).toBe(405);
    expect(getRes.body.code).toBe("METHOD_NOT_ALLOWED");

    // 6. Malformed Content-Type with payload -> 415 Unsupported Media Type
    const ctRes = await httpReq(
      app,
      "POST",
      "/api/calendar/reminders/process-due",
      {
        "x-internal-cron-secret": "local-test-cron-secret-9988",
        "Content-Type": "text/plain",
      },
      "raw-text"
    );
    expect(ctRes.status).toBe(415);

    // 7. Malformed tenantId filter -> 400 INVALID_TENANT_ID
    const badTenant = await httpReq(
      app,
      "POST",
      "/api/calendar/reminders/process-due",
      {
        "x-internal-cron-secret": "local-test-cron-secret-9988",
        "Content-Type": "application/json",
      },
      JSON.stringify({ tenantId: "bad;drop table" })
    );
    expect(badTenant.status).toBe(400);
    expect(badTenant.body.code).toBe("INVALID_TENANT_ID");

    // 8. Authenticated Employee -> 403; Authenticated Tenant Admin -> 200 scoped strictly to caller's tenantId
    authUser = { userId: "emp-1", tenantId: "t-1", roles: ["employee"] };
    expect((await httpReq(app, "POST", "/api/calendar/reminders/process-due")).status).toBe(403);

    authUser = { userId: "admin-1", tenantId: "t-1", roles: ["tenant_admin"] };
    const adminRes = await httpReq(app, "POST", "/api/calendar/reminders/process-due");
    expect(adminRes.status).toBe(200);
    expect(runScheduledTickSpy).toHaveBeenLastCalledWith("t-1");
  });
});
