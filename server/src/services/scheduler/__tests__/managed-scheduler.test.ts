import http from "http";
import express from "express";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ManagedScheduler,
  ManagedSchedulerService,
  InMemoryScheduledJobRunStore,
  SchedulerError,
  sanitizeErrorMessage,
  sanitizeSummaryJson,
  ScheduledJobRunStore,
} from "../managed-scheduler.service";

vi.mock("../../../lib/super-audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/super-audit")>();
  return {
    ...actual,
    superAuditMiddleware: () => (_req: any, _res: any, next: any) => next(),
  };
});

import { managedSchedulerRouter } from "../../../routes/managed-scheduler.routes";

const silentLogger: Pick<Console, "log" | "warn" | "error"> = {
  log: () => {},
  warn: () => {},
  error: () => {},
};

async function waitUntil(
  predicate: () => Promise<boolean> | boolean,
  timeoutMs = 3000,
  pollMs = 15
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  throw new Error(`Condition not met within ${timeoutMs}ms`);
}

describe("ManagedSchedulerService", () => {
  let store: InMemoryScheduledJobRunStore;
  let scheduler: ManagedScheduler;

  beforeEach(() => {
    store = new InMemoryScheduledJobRunStore();
    scheduler = new ManagedScheduler({ store, logger: silentLogger });
  });

  afterEach(() => {
    scheduler.stopAll();
  });

  it("records successful runs with timing metadata and redacted summaryJson", async () => {
    scheduler.registerJob({
      jobKey: "documents.expiry_monitor",
      name: "Document Expiry Monitor",
      category: "compliance",
      scheduleLabel: "Daily at 01:00 UTC",
      dailyUtcHour: 1,
      dailyUtcMinute: 0,
      tenantScoped: true,
      handler: async (ctx) => ({
        tenantsEvaluated: 1,
        tenantId: ctx.tenantId,
        documentsChecked: 14,
        apiKey: "sk_live_should_be_redacted_123456",
        nested: {
          password: "top-secret-password",
          ok: true,
        },
      }),
    });

    const result = await scheduler.triggerJob("documents.expiry_monitor", {
      triggerType: "manual",
      tenantId: "tenant-alpha",
    });

    expect(result.skipped).toBe(false);
    expect(result.run).not.toBeNull();
    expect(result.run?.status).toBe("succeeded");
    expect(result.run?.triggerType).toBe("manual");
    expect(result.run?.tenantId).toBe("tenant-alpha");
    expect(result.run?.attempt).toBe(1);
    expect(result.run?.maxAttempts).toBe(3);
    expect(result.run?.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.run?.finishedAt).toBeInstanceOf(Date);
    expect(result.run?.errorMessage).toBeNull();
    expect(result.run?.summaryJson).toEqual({
      tenantsEvaluated: 1,
      tenantId: "tenant-alpha",
      documentsChecked: 14,
      apiKey: "[REDACTED]",
      nested: {
        password: "[REDACTED]",
        ok: true,
      },
    });

    const jobs = await scheduler.listJobs({ tenantId: "tenant-alpha" });
    expect(jobs).toHaveLength(1);
    expect(jobs[0].lastRun?.id).toBe(result.run?.id);
    expect(jobs[0].failuresLast24h).toBe(0);
  });

  it("prevents overlapping concurrent executions for the same jobKey", async () => {
    let executions = 0;
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    scheduler.registerJob({
      jobKey: "biometric.auto_sync",
      name: "Biometric Auto-Sync",
      category: "attendance",
      scheduleLabel: "Every 30 minutes",
      intervalMs: 30 * 60 * 1000,
      handler: async () => {
        executions += 1;
        await firstGate;
        return { synced: 42 };
      },
    });

    const firstPromise = scheduler.triggerJob("biometric.auto_sync", { triggerType: "scheduled" });
    const overlapping = await scheduler.triggerJob("biometric.auto_sync", { triggerType: "manual" });

    expect(overlapping.skipped).toBe(true);
    expect(overlapping.reason).toBe("already_running");
    expect(overlapping.run).toBeNull();
    expect(executions).toBe(1);

    releaseFirst();
    const firstResult = await firstPromise;
    expect(firstResult.skipped).toBe(false);
    expect(firstResult.run?.status).toBe("succeeded");

    // Once completed, the lock is released and a subsequent run succeeds
    const secondResult = await scheduler.triggerJob("biometric.auto_sync", { triggerType: "manual" });
    expect(secondResult.skipped).toBe(false);
    expect(secondResult.run?.status).toBe("succeeded");
    expect(executions).toBe(2);
  });

  it("isolates concurrency locks per tenant for tenantScoped jobs while blocking same-tenant overlap", async () => {
    let releaseA!: () => void;
    const gateA = new Promise<void>((resolve) => {
      releaseA = resolve;
    });

    scheduler.registerJob({
      jobKey: "hr.probation_contract_expiry",
      name: "Probation Expiry",
      category: "hr",
      scheduleLabel: "Daily at 01:15 UTC",
      tenantScoped: true,
      handler: async (ctx) => {
        if (ctx.tenantId === "tenant-a") {
          await gateA;
        }
        return { tenantId: ctx.tenantId };
      },
    });

    const runAPromise = scheduler.triggerJob("hr.probation_contract_expiry", {
      triggerType: "manual",
      tenantId: "tenant-a",
    });

    const duplicateA = await scheduler.triggerJob("hr.probation_contract_expiry", {
      triggerType: "manual",
      tenantId: "tenant-a",
    });
    expect(duplicateA.skipped).toBe(true);
    expect(duplicateA.reason).toBe("already_running");

    const runB = await scheduler.triggerJob("hr.probation_contract_expiry", {
      triggerType: "manual",
      tenantId: "tenant-b",
    });
    expect(runB.skipped).toBe(false);
    expect(runB.run?.status).toBe("succeeded");

    releaseA();
    const runA = await runAPromise;
    expect(runA.skipped).toBe(false);
    expect(runA.run?.status).toBe("succeeded");
  });

  it("retries failed jobs with exponential backoff and marks succeeded upon recovery", async () => {
    const attemptTimestamps: number[] = [];
    let attemptCount = 0;

    scheduler.registerJob({
      jobKey: "billing.saas_lifecycle",
      name: "SaaS Billing Lifecycle",
      category: "billing",
      scheduleLabel: "Daily at 03:00 UTC",
      maxAttempts: 3,
      backoffBaseMs: 25,
      handler: async (ctx) => {
        attemptCount += 1;
        attemptTimestamps.push(Date.now());
        if (ctx.attempt < 3) {
          throw new Error(`Transient upstream timeout on attempt ${ctx.attempt}`);
        }
        return { recoveredOnAttempt: ctx.attempt };
      },
    });

    const initial = await scheduler.triggerJob("billing.saas_lifecycle", {
      triggerType: "scheduled",
    });

    expect(initial.skipped).toBe(false);
    expect(initial.run?.status).toBe("retrying");
    expect(initial.run?.attempt).toBe(1);
    expect(initial.run?.nextRetryAt).toBeInstanceOf(Date);

    const runId = initial.run!.id;

    await waitUntil(async () => {
      const current = await store.findById(runId);
      return current?.status === "succeeded";
    }, 2000);

    const finalRun = await store.findById(runId);
    expect(attemptCount).toBe(3);
    expect(finalRun?.status).toBe("succeeded");
    expect(finalRun?.attempt).toBe(3);
    expect(finalRun?.errorMessage).toBeNull();
    expect(finalRun?.nextRetryAt).toBeNull();
    expect(finalRun?.summaryJson).toEqual({ recoveredOnAttempt: 3 });

    // Verify exponential backoff increased delay between attempt 2->3 compared to 1->2
    expect(attemptTimestamps).toHaveLength(3);
    const delay1 = attemptTimestamps[1] - attemptTimestamps[0];
    const delay2 = attemptTimestamps[2] - attemptTimestamps[1];
    expect(delay1).toBeGreaterThanOrEqual(15);
    expect(delay2).toBeGreaterThanOrEqual(35);
  });

  it("transitions to dead_letter after maxAttempts exhaustion, redacts secrets, and supports retryDeadLetterRun", async () => {
    let shouldFail = true;

    scheduler.registerJob({
      jobKey: "subscription.expiry_reminders",
      name: "Subscription Expiry Reminders",
      category: "billing",
      scheduleLabel: "Daily at 08:00 UTC",
      maxAttempts: 3,
      backoffBaseMs: 15,
      tenantScoped: true,
      handler: async () => {
        if (shouldFail) {
          const err = new Error(
            "SMTP auth failed with Bearer superSecretToken12345 and postgres://admin:dbPass99@db.internal:5432/hrms api_key=sk_live_9876543210abcdef\n    at secretFrame (/app/server/src/cron.ts:99:12)"
          );
          throw err;
        }
        return { remindersSent: 7 };
      },
    });

    const initial = await scheduler.triggerJob("subscription.expiry_reminders", {
      triggerType: "scheduled",
      tenantId: "tenant-dlq",
    });

    const dlqRunId = initial.run!.id;

    await waitUntil(async () => {
      const current = await store.findById(dlqRunId);
      return current?.status === "dead_letter";
    }, 2000);

    const deadLetterRun = await store.findById(dlqRunId);
    expect(deadLetterRun?.status).toBe("dead_letter");
    expect(deadLetterRun?.attempt).toBe(3);
    expect(deadLetterRun?.nextRetryAt).toBeNull();
    expect(deadLetterRun?.finishedAt).toBeInstanceOf(Date);
    expect(deadLetterRun?.errorMessage).toBeTruthy();
    expect(deadLetterRun?.errorMessage).not.toContain("superSecretToken12345");
    expect(deadLetterRun?.errorMessage).not.toContain("dbPass99");
    expect(deadLetterRun?.errorMessage).not.toContain("sk_live_9876543210abcdef");
    expect(deadLetterRun?.errorMessage).not.toContain("secretFrame");
    expect(deadLetterRun?.errorMessage).toContain("[REDACTED]");

    // Verify 24h failure count reflects the dead-lettered run
    const jobs = await scheduler.listJobs({ tenantId: "tenant-dlq" });
    expect(jobs[0].failuresLast24h).toBe(1);

    // Cross-tenant DLQ retry must fail closed with 403
    await expect(
      scheduler.retryDeadLetterRun(dlqRunId, { expectedTenantId: "tenant-other", tenantScopedOnly: true })
    ).rejects.toMatchObject({ statusCode: 403, code: "TENANT_MISMATCH" });

    // Recover handler and retry dead-letter run as authorized owner
    shouldFail = false;
    const retryResult = await scheduler.retryDeadLetterRun(dlqRunId, {
      expectedTenantId: "tenant-dlq",
      tenantScopedOnly: true,
    });

    expect(retryResult.skipped).toBe(false);
    expect(retryResult.run?.id).not.toBe(dlqRunId);
    expect(retryResult.run?.triggerType).toBe("retry");
    expect(retryResult.run?.status).toBe("succeeded");
    expect(retryResult.run?.summaryJson).toEqual({
      remindersSent: 7,
      retriedFromRunId: dlqRunId,
    });

    // Retrying a succeeded run must be rejected with 400
    await expect(scheduler.retryDeadLetterRun(retryResult.run!.id)).rejects.toThrow(SchedulerError);
    await expect(scheduler.retryDeadLetterRun(retryResult.run!.id)).rejects.toMatchObject({
      statusCode: 400,
      code: "RUN_NOT_DEAD_LETTER",
    });
  });

  it("gates scheduled runs when paused and re-enables them on resume", async () => {
    let runCount = 0;

    scheduler.registerJob({
      jobKey: "leave.compoff_expiry",
      name: "Comp-Off Expiry",
      category: "leave",
      scheduleLabel: "Every 40ms (test)",
      intervalMs: 40,
      handler: async () => {
        runCount += 1;
        return { swept: runCount };
      },
    });

    scheduler.startAll();
    expect(scheduler.isStarted()).toBe(true);

    const pausedJob = await scheduler.pauseJob("leave.compoff_expiry");
    expect(pausedJob.paused).toBe(true);
    expect(pausedJob.nextRunAt).toBeNull();

    // Direct scheduled trigger is skipped while paused
    const skippedScheduled = await scheduler.triggerJob("leave.compoff_expiry", {
      triggerType: "scheduled",
    });
    expect(skippedScheduled.skipped).toBe(true);
    expect(skippedScheduled.reason).toBe("paused");
    expect(runCount).toBe(0);

    // Wait longer than intervalMs to prove the interval timer is completely disarmed while paused
    await new Promise((resolve) => setTimeout(resolve, 90));
    expect(runCount).toBe(0);

    // Manual Run Now remains available to operators even while automatic schedule is paused
    const manualRun = await scheduler.triggerJob("leave.compoff_expiry", {
      triggerType: "manual",
    });
    expect(manualRun.skipped).toBe(false);
    expect(manualRun.run?.status).toBe("succeeded");
    expect(runCount).toBe(1);

    // Resume re-arms schedule and allows scheduled executions again
    const resumedJob = await scheduler.resumeJob("leave.compoff_expiry");
    expect(resumedJob.paused).toBe(false);
    expect(resumedJob.nextRunAt).not.toBeNull();

    await waitUntil(() => runCount >= 2, 1000);
    expect(runCount).toBeGreaterThanOrEqual(2);

    scheduler.stopAll();
    expect(scheduler.isStarted()).toBe(false);
  });

  it("computes daily UTC schedules accurately before and after the daily cutoff", () => {
    scheduler.registerJob({
      jobKey: "biometric.reconcile",
      name: "Nightly Biometric Reconciliation",
      category: "attendance",
      scheduleLabel: "Daily at 02:00 IST (20:30 UTC)",
      dailyUtcHour: 20,
      dailyUtcMinute: 30,
      handler: async () => {},
    });

    const beforeCutoff = new Date("2026-06-15T18:00:00.000Z");
    const nextSameDay = scheduler.computeNextRunAt("biometric.reconcile", beforeCutoff);
    expect(nextSameDay?.toISOString()).toBe("2026-06-15T20:30:00.000Z");

    const afterCutoff = new Date("2026-06-15T21:00:00.000Z");
    const nextDay = scheduler.computeNextRunAt("biometric.reconcile", afterCutoff);
    expect(nextDay?.toISOString()).toBe("2026-06-16T20:30:00.000Z");
  });

  it("sanitizes long error messages, JWTs, credentials, and circular payloads safely", () => {
    const longMsg = `Failed authorization=secret123 jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signatureVal123 ${"x".repeat(600)}`;
    const sanitizedErr = sanitizeErrorMessage(new Error(longMsg), 200);
    expect(sanitizedErr.length).toBeLessThanOrEqual(200);
    expect(sanitizedErr).toContain("[REDACTED]");
    expect(sanitizedErr).not.toContain("secret123");
    expect(sanitizedErr).not.toContain("signatureVal123");

    const circular: Record<string, unknown> = { count: 5, clientSecret: "shhh" };
    circular.self = circular;
    const summary = sanitizeSummaryJson(circular);
    expect(summary).toEqual({
      count: 5,
      clientSecret: "[REDACTED]",
      self: "[circular]",
    });
  });
});

describe("managedSchedulerRouter (/api/scheduler)", () => {
  let originalStore: ScheduledJobRunStore;
  let memStore: InMemoryScheduledJobRunStore;
  let testServer: http.Server;
  let baseUrl: string;
  let activeRoleHeader: { roles: string[]; tenantId?: string | null; workspaceRole?: string } | null = null;
  let shouldFailTenantJob = false;

  beforeEach(async () => {
    originalStore = ManagedSchedulerService.getStore();
    memStore = new InMemoryScheduledJobRunStore();
    ManagedSchedulerService.setStore(memStore);
    shouldFailTenantJob = false;

    ManagedSchedulerService.registerJob({
      jobKey: "test.platform_job",
      name: "Test Platform Job",
      category: "platform",
      scheduleLabel: "Every 30 minutes",
      intervalMs: 30 * 60 * 1000,
      tenantScoped: false,
      handler: async () => ({ processed: 10 }),
    });

    ManagedSchedulerService.registerJob({
      jobKey: "test.tenant_job",
      name: "Test Tenant Job",
      category: "compliance",
      scheduleLabel: "Daily at 01:00 UTC",
      dailyUtcHour: 1,
      dailyUtcMinute: 0,
      maxAttempts: 1,
      backoffBaseMs: 10,
      tenantScoped: true,
      handler: async (ctx) => {
        if (shouldFailTenantJob) {
          throw new Error("Simulated tenant failure");
        }
        return { scopedTenant: ctx.tenantId };
      },
    });

    const app = express();
    app.use(express.json());
    app.use((req: any, _res, next) => {
      if (activeRoleHeader) {
        req.user = {
          userId: "user-test-1",
          email: "test@masterhrms.local",
          roles: activeRoleHeader.roles,
          tenantId: activeRoleHeader.tenantId ?? null,
          workspaceRole: activeRoleHeader.workspaceRole,
        };
        if (activeRoleHeader.tenantId) {
          req.tenantId = activeRoleHeader.tenantId;
        }
      }
      next();
    });
    app.use("/api/scheduler", managedSchedulerRouter);

    testServer = http.createServer(app);
    await new Promise<void>((resolve) => {
      testServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = testServer.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    ManagedSchedulerService.unregisterJob("test.platform_job");
    ManagedSchedulerService.unregisterJob("test.tenant_job");
    ManagedSchedulerService.setStore(originalStore);
    await new Promise<void>((resolve) => testServer.close(() => resolve()));
  });

  it("blocks regular employees with 403 and unauthenticated requests with 401", async () => {
    activeRoleHeader = null;
    const unauthRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
    expect(unauthRes.status).toBe(401);

    activeRoleHeader = { roles: ["employee"], tenantId: "tenant-1" };
    const empRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
    expect(empRes.status).toBe(403);
  });

  it("gives Super Admin full control over jobs, runs, pause/resume, and manual triggers", async () => {
    activeRoleHeader = { roles: ["super_admin"], tenantId: null };

    const jobsRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
    expect(jobsRes.status).toBe(200);
    const jobsBody = (await jobsRes.json()) as any;
    const keys = jobsBody.jobs.map((j: any) => j.jobKey);
    expect(keys).toContain("test.platform_job");
    expect(keys).toContain("test.tenant_job");

    const runRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/run`, { method: "POST" });
    expect(runRes.status).toBe(200);
    const runBody = (await runRes.json()) as any;
    expect(runBody.run.status).toBe("succeeded");
    expect(runBody.run.summaryJson).toEqual({ processed: 10 });

    const pauseRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/pause`, { method: "POST" });
    expect(pauseRes.status).toBe(200);
    expect(((await pauseRes.json()) as any).job.paused).toBe(true);

    const resumeRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/resume`, { method: "POST" });
    expect(resumeRes.status).toBe(200);
    expect(((await resumeRes.json()) as any).job.paused).toBe(false);

    const runsRes = await fetch(`${baseUrl}/api/scheduler/runs?jobKey=test.platform_job&status=succeeded`);
    expect(runsRes.status).toBe(200);
    const runsBody = (await runsRes.json()) as any;
    expect(runsBody.total).toBe(1);
    expect(runsBody.runs[0].jobKey).toBe("test.platform_job");
  });

  it("enforces fail-closed tenant isolation for Workspace Admins on jobs, runs, manual runs, pause, and DLQ retry", async () => {
    // Seed a dead-letter run for tenant-2 as Super Admin
    activeRoleHeader = { roles: ["super_admin"] };
    shouldFailTenantJob = true;
    const t2FailRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: "tenant-2" }),
    });
    const t2FailBody = (await t2FailRes.json()) as any;
    expect(t2FailBody.run.status).toBe("dead_letter");
    const tenant2DlqRunId = t2FailBody.run.id;

    // Now act as Tenant Admin for tenant-1
    activeRoleHeader = { roles: ["tenant_admin"], tenantId: "tenant-1", workspaceRole: "Workspace Admin" };
    shouldFailTenantJob = false;

    // Only tenantScoped jobs are visible
    const jobsRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
    expect(jobsRes.status).toBe(200);
    const jobsBody = (await jobsRes.json()) as any;
    const keys = jobsBody.jobs.map((j: any) => j.jobKey);
    expect(keys).toContain("test.tenant_job");
    expect(keys).not.toContain("test.platform_job");

    // Cannot run platform-wide job
    const platformRunRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/run`, { method: "POST" });
    expect(platformRunRes.status).toBe(403);

    // Cannot pause/resume platform schedule (Super Admin only)
    const pauseRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/pause`, { method: "POST" });
    expect(pauseRes.status).toBe(403);

    // Can trigger tenant-scoped job strictly bound to own tenant-1 (ignoring spoofed tenantId in body)
    const tenantRunRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: "tenant-2" }),
    });
    expect(tenantRunRes.status).toBe(200);
    const tenantRunBody = (await tenantRunRes.json()) as any;
    expect(tenantRunBody.run.tenantId).toBe("tenant-1");
    expect(tenantRunBody.run.summaryJson).toEqual({ scopedTenant: "tenant-1" });

    // Cannot see tenant-2 runs even if passing ?tenantId=tenant-2
    const runsRes = await fetch(`${baseUrl}/api/scheduler/runs?tenantId=tenant-2`);
    expect(runsRes.status).toBe(200);
    const runsBody = (await runsRes.json()) as any;
    expect(runsBody.runs.every((r: any) => r.tenantId === "tenant-1")).toBe(true);

    // Cannot retry tenant-2's dead-letter run
    const crossRetryRes = await fetch(`${baseUrl}/api/scheduler/runs/${tenant2DlqRunId}/retry`, {
      method: "POST",
    });
    expect(crossRetryRes.status).toBe(403);
  });
});
