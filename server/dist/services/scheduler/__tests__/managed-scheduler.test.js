"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const managed_scheduler_service_1 = require("../managed-scheduler.service");
vitest_1.vi.mock("../../../lib/super-audit", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        superAuditMiddleware: () => (_req, _res, next) => next(),
    };
});
const managed_scheduler_routes_1 = require("../../../routes/managed-scheduler.routes");
const silentLogger = {
    log: () => { },
    warn: () => { },
    error: () => { },
};
async function waitUntil(predicate, timeoutMs = 3000, pollMs = 15) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await predicate())
            return;
        await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
    throw new Error(`Condition not met within ${timeoutMs}ms`);
}
(0, vitest_1.describe)("ManagedSchedulerService", () => {
    let store;
    let scheduler;
    (0, vitest_1.beforeEach)(() => {
        store = new managed_scheduler_service_1.InMemoryScheduledJobRunStore();
        scheduler = new managed_scheduler_service_1.ManagedScheduler({ store, logger: silentLogger });
    });
    (0, vitest_1.afterEach)(() => {
        scheduler.stopAll();
    });
    (0, vitest_1.it)("records successful runs with timing metadata and redacted summaryJson", async () => {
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
        (0, vitest_1.expect)(result.skipped).toBe(false);
        (0, vitest_1.expect)(result.run).not.toBeNull();
        (0, vitest_1.expect)(result.run?.status).toBe("succeeded");
        (0, vitest_1.expect)(result.run?.triggerType).toBe("manual");
        (0, vitest_1.expect)(result.run?.tenantId).toBe("tenant-alpha");
        (0, vitest_1.expect)(result.run?.attempt).toBe(1);
        (0, vitest_1.expect)(result.run?.maxAttempts).toBe(3);
        (0, vitest_1.expect)(result.run?.durationMs).toBeGreaterThanOrEqual(0);
        (0, vitest_1.expect)(result.run?.finishedAt).toBeInstanceOf(Date);
        (0, vitest_1.expect)(result.run?.errorMessage).toBeNull();
        (0, vitest_1.expect)(result.run?.summaryJson).toEqual({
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
        (0, vitest_1.expect)(jobs).toHaveLength(1);
        (0, vitest_1.expect)(jobs[0].lastRun?.id).toBe(result.run?.id);
        (0, vitest_1.expect)(jobs[0].failuresLast24h).toBe(0);
    });
    (0, vitest_1.it)("prevents overlapping concurrent executions for the same jobKey", async () => {
        let executions = 0;
        let releaseFirst;
        const firstGate = new Promise((resolve) => {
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
        (0, vitest_1.expect)(overlapping.skipped).toBe(true);
        (0, vitest_1.expect)(overlapping.reason).toBe("already_running");
        (0, vitest_1.expect)(overlapping.run).toBeNull();
        (0, vitest_1.expect)(executions).toBe(1);
        releaseFirst();
        const firstResult = await firstPromise;
        (0, vitest_1.expect)(firstResult.skipped).toBe(false);
        (0, vitest_1.expect)(firstResult.run?.status).toBe("succeeded");
        // Once completed, the lock is released and a subsequent run succeeds
        const secondResult = await scheduler.triggerJob("biometric.auto_sync", { triggerType: "manual" });
        (0, vitest_1.expect)(secondResult.skipped).toBe(false);
        (0, vitest_1.expect)(secondResult.run?.status).toBe("succeeded");
        (0, vitest_1.expect)(executions).toBe(2);
    });
    (0, vitest_1.it)("isolates concurrency locks per tenant for tenantScoped jobs while blocking same-tenant overlap", async () => {
        let releaseA;
        const gateA = new Promise((resolve) => {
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
        (0, vitest_1.expect)(duplicateA.skipped).toBe(true);
        (0, vitest_1.expect)(duplicateA.reason).toBe("already_running");
        const runB = await scheduler.triggerJob("hr.probation_contract_expiry", {
            triggerType: "manual",
            tenantId: "tenant-b",
        });
        (0, vitest_1.expect)(runB.skipped).toBe(false);
        (0, vitest_1.expect)(runB.run?.status).toBe("succeeded");
        releaseA();
        const runA = await runAPromise;
        (0, vitest_1.expect)(runA.skipped).toBe(false);
        (0, vitest_1.expect)(runA.run?.status).toBe("succeeded");
    });
    (0, vitest_1.it)("retries failed jobs with exponential backoff and marks succeeded upon recovery", async () => {
        const attemptTimestamps = [];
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
        (0, vitest_1.expect)(initial.skipped).toBe(false);
        (0, vitest_1.expect)(initial.run?.status).toBe("retrying");
        (0, vitest_1.expect)(initial.run?.attempt).toBe(1);
        (0, vitest_1.expect)(initial.run?.nextRetryAt).toBeInstanceOf(Date);
        const runId = initial.run.id;
        await waitUntil(async () => {
            const current = await store.findById(runId);
            return current?.status === "succeeded";
        }, 2000);
        const finalRun = await store.findById(runId);
        (0, vitest_1.expect)(attemptCount).toBe(3);
        (0, vitest_1.expect)(finalRun?.status).toBe("succeeded");
        (0, vitest_1.expect)(finalRun?.attempt).toBe(3);
        (0, vitest_1.expect)(finalRun?.errorMessage).toBeNull();
        (0, vitest_1.expect)(finalRun?.nextRetryAt).toBeNull();
        (0, vitest_1.expect)(finalRun?.summaryJson).toEqual({ recoveredOnAttempt: 3 });
        // Verify exponential backoff increased delay between attempt 2->3 compared to 1->2
        (0, vitest_1.expect)(attemptTimestamps).toHaveLength(3);
        const delay1 = attemptTimestamps[1] - attemptTimestamps[0];
        const delay2 = attemptTimestamps[2] - attemptTimestamps[1];
        (0, vitest_1.expect)(delay1).toBeGreaterThanOrEqual(15);
        (0, vitest_1.expect)(delay2).toBeGreaterThanOrEqual(35);
    });
    (0, vitest_1.it)("transitions to dead_letter after maxAttempts exhaustion, redacts secrets, and supports retryDeadLetterRun", async () => {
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
                    const err = new Error("SMTP auth failed with Bearer superSecretToken12345 and postgres://admin:dbPass99@db.internal:5432/hrms api_key=sk_live_9876543210abcdef\n    at secretFrame (/app/server/src/cron.ts:99:12)");
                    throw err;
                }
                return { remindersSent: 7 };
            },
        });
        const initial = await scheduler.triggerJob("subscription.expiry_reminders", {
            triggerType: "scheduled",
            tenantId: "tenant-dlq",
        });
        const dlqRunId = initial.run.id;
        await waitUntil(async () => {
            const current = await store.findById(dlqRunId);
            return current?.status === "dead_letter";
        }, 2000);
        const deadLetterRun = await store.findById(dlqRunId);
        (0, vitest_1.expect)(deadLetterRun?.status).toBe("dead_letter");
        (0, vitest_1.expect)(deadLetterRun?.attempt).toBe(3);
        (0, vitest_1.expect)(deadLetterRun?.nextRetryAt).toBeNull();
        (0, vitest_1.expect)(deadLetterRun?.finishedAt).toBeInstanceOf(Date);
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).toBeTruthy();
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).not.toContain("superSecretToken12345");
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).not.toContain("dbPass99");
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).not.toContain("sk_live_9876543210abcdef");
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).not.toContain("secretFrame");
        (0, vitest_1.expect)(deadLetterRun?.errorMessage).toContain("[REDACTED]");
        // Verify 24h failure count reflects the dead-lettered run
        const jobs = await scheduler.listJobs({ tenantId: "tenant-dlq" });
        (0, vitest_1.expect)(jobs[0].failuresLast24h).toBe(1);
        // Cross-tenant DLQ retry must fail closed with 403
        await (0, vitest_1.expect)(scheduler.retryDeadLetterRun(dlqRunId, { expectedTenantId: "tenant-other", tenantScopedOnly: true })).rejects.toMatchObject({ statusCode: 403, code: "TENANT_MISMATCH" });
        // Recover handler and retry dead-letter run as authorized owner
        shouldFail = false;
        const retryResult = await scheduler.retryDeadLetterRun(dlqRunId, {
            expectedTenantId: "tenant-dlq",
            tenantScopedOnly: true,
        });
        (0, vitest_1.expect)(retryResult.skipped).toBe(false);
        (0, vitest_1.expect)(retryResult.run?.id).not.toBe(dlqRunId);
        (0, vitest_1.expect)(retryResult.run?.triggerType).toBe("retry");
        (0, vitest_1.expect)(retryResult.run?.status).toBe("succeeded");
        (0, vitest_1.expect)(retryResult.run?.summaryJson).toEqual({
            remindersSent: 7,
            retriedFromRunId: dlqRunId,
        });
        // Retrying a succeeded run must be rejected with 400
        await (0, vitest_1.expect)(scheduler.retryDeadLetterRun(retryResult.run.id)).rejects.toThrow(managed_scheduler_service_1.SchedulerError);
        await (0, vitest_1.expect)(scheduler.retryDeadLetterRun(retryResult.run.id)).rejects.toMatchObject({
            statusCode: 400,
            code: "RUN_NOT_DEAD_LETTER",
        });
    });
    (0, vitest_1.it)("gates scheduled runs when paused and re-enables them on resume", async () => {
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
        (0, vitest_1.expect)(scheduler.isStarted()).toBe(true);
        const pausedJob = await scheduler.pauseJob("leave.compoff_expiry");
        (0, vitest_1.expect)(pausedJob.paused).toBe(true);
        (0, vitest_1.expect)(pausedJob.nextRunAt).toBeNull();
        // Direct scheduled trigger is skipped while paused
        const skippedScheduled = await scheduler.triggerJob("leave.compoff_expiry", {
            triggerType: "scheduled",
        });
        (0, vitest_1.expect)(skippedScheduled.skipped).toBe(true);
        (0, vitest_1.expect)(skippedScheduled.reason).toBe("paused");
        (0, vitest_1.expect)(runCount).toBe(0);
        // Wait longer than intervalMs to prove the interval timer is completely disarmed while paused
        await new Promise((resolve) => setTimeout(resolve, 90));
        (0, vitest_1.expect)(runCount).toBe(0);
        // Manual Run Now remains available to operators even while automatic schedule is paused
        const manualRun = await scheduler.triggerJob("leave.compoff_expiry", {
            triggerType: "manual",
        });
        (0, vitest_1.expect)(manualRun.skipped).toBe(false);
        (0, vitest_1.expect)(manualRun.run?.status).toBe("succeeded");
        (0, vitest_1.expect)(runCount).toBe(1);
        // Resume re-arms schedule and allows scheduled executions again
        const resumedJob = await scheduler.resumeJob("leave.compoff_expiry");
        (0, vitest_1.expect)(resumedJob.paused).toBe(false);
        (0, vitest_1.expect)(resumedJob.nextRunAt).not.toBeNull();
        await waitUntil(() => runCount >= 2, 1000);
        (0, vitest_1.expect)(runCount).toBeGreaterThanOrEqual(2);
        scheduler.stopAll();
        (0, vitest_1.expect)(scheduler.isStarted()).toBe(false);
    });
    (0, vitest_1.it)("computes daily UTC schedules accurately before and after the daily cutoff", () => {
        scheduler.registerJob({
            jobKey: "biometric.reconcile",
            name: "Nightly Biometric Reconciliation",
            category: "attendance",
            scheduleLabel: "Daily at 02:00 IST (20:30 UTC)",
            dailyUtcHour: 20,
            dailyUtcMinute: 30,
            handler: async () => { },
        });
        const beforeCutoff = new Date("2026-06-15T18:00:00.000Z");
        const nextSameDay = scheduler.computeNextRunAt("biometric.reconcile", beforeCutoff);
        (0, vitest_1.expect)(nextSameDay?.toISOString()).toBe("2026-06-15T20:30:00.000Z");
        const afterCutoff = new Date("2026-06-15T21:00:00.000Z");
        const nextDay = scheduler.computeNextRunAt("biometric.reconcile", afterCutoff);
        (0, vitest_1.expect)(nextDay?.toISOString()).toBe("2026-06-16T20:30:00.000Z");
    });
    (0, vitest_1.it)("sanitizes long error messages, JWTs, credentials, and circular payloads safely", () => {
        const longMsg = `Failed authorization=secret123 jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signatureVal123 ${"x".repeat(600)}`;
        const sanitizedErr = (0, managed_scheduler_service_1.sanitizeErrorMessage)(new Error(longMsg), 200);
        (0, vitest_1.expect)(sanitizedErr.length).toBeLessThanOrEqual(200);
        (0, vitest_1.expect)(sanitizedErr).toContain("[REDACTED]");
        (0, vitest_1.expect)(sanitizedErr).not.toContain("secret123");
        (0, vitest_1.expect)(sanitizedErr).not.toContain("signatureVal123");
        const circular = { count: 5, clientSecret: "shhh" };
        circular.self = circular;
        const summary = (0, managed_scheduler_service_1.sanitizeSummaryJson)(circular);
        (0, vitest_1.expect)(summary).toEqual({
            count: 5,
            clientSecret: "[REDACTED]",
            self: "[circular]",
        });
    });
});
(0, vitest_1.describe)("managedSchedulerRouter (/api/scheduler)", () => {
    let originalStore;
    let memStore;
    let testServer;
    let baseUrl;
    let activeRoleHeader = null;
    let shouldFailTenantJob = false;
    (0, vitest_1.beforeEach)(async () => {
        originalStore = managed_scheduler_service_1.ManagedSchedulerService.getStore();
        memStore = new managed_scheduler_service_1.InMemoryScheduledJobRunStore();
        managed_scheduler_service_1.ManagedSchedulerService.setStore(memStore);
        shouldFailTenantJob = false;
        managed_scheduler_service_1.ManagedSchedulerService.registerJob({
            jobKey: "test.platform_job",
            name: "Test Platform Job",
            category: "platform",
            scheduleLabel: "Every 30 minutes",
            intervalMs: 30 * 60 * 1000,
            tenantScoped: false,
            handler: async () => ({ processed: 10 }),
        });
        managed_scheduler_service_1.ManagedSchedulerService.registerJob({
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
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        app.use((req, _res, next) => {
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
        app.use("/api/scheduler", managed_scheduler_routes_1.managedSchedulerRouter);
        testServer = http_1.default.createServer(app);
        await new Promise((resolve) => {
            testServer.listen(0, "127.0.0.1", () => resolve());
        });
        const addr = testServer.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
    });
    (0, vitest_1.afterEach)(async () => {
        managed_scheduler_service_1.ManagedSchedulerService.unregisterJob("test.platform_job");
        managed_scheduler_service_1.ManagedSchedulerService.unregisterJob("test.tenant_job");
        managed_scheduler_service_1.ManagedSchedulerService.setStore(originalStore);
        await new Promise((resolve) => testServer.close(() => resolve()));
    });
    (0, vitest_1.it)("blocks regular employees with 403 and unauthenticated requests with 401", async () => {
        activeRoleHeader = null;
        const unauthRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
        (0, vitest_1.expect)(unauthRes.status).toBe(401);
        activeRoleHeader = { roles: ["employee"], tenantId: "tenant-1" };
        const empRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
        (0, vitest_1.expect)(empRes.status).toBe(403);
    });
    (0, vitest_1.it)("gives Super Admin full control over jobs, runs, pause/resume, and manual triggers", async () => {
        activeRoleHeader = { roles: ["super_admin"], tenantId: null };
        const jobsRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
        (0, vitest_1.expect)(jobsRes.status).toBe(200);
        const jobsBody = (await jobsRes.json());
        const keys = jobsBody.jobs.map((j) => j.jobKey);
        (0, vitest_1.expect)(keys).toContain("test.platform_job");
        (0, vitest_1.expect)(keys).toContain("test.tenant_job");
        const runRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/run`, { method: "POST" });
        (0, vitest_1.expect)(runRes.status).toBe(200);
        const runBody = (await runRes.json());
        (0, vitest_1.expect)(runBody.run.status).toBe("succeeded");
        (0, vitest_1.expect)(runBody.run.summaryJson).toEqual({ processed: 10 });
        const pauseRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/pause`, { method: "POST" });
        (0, vitest_1.expect)(pauseRes.status).toBe(200);
        (0, vitest_1.expect)((await pauseRes.json()).job.paused).toBe(true);
        const resumeRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/resume`, { method: "POST" });
        (0, vitest_1.expect)(resumeRes.status).toBe(200);
        (0, vitest_1.expect)((await resumeRes.json()).job.paused).toBe(false);
        const runsRes = await fetch(`${baseUrl}/api/scheduler/runs?jobKey=test.platform_job&status=succeeded`);
        (0, vitest_1.expect)(runsRes.status).toBe(200);
        const runsBody = (await runsRes.json());
        (0, vitest_1.expect)(runsBody.total).toBe(1);
        (0, vitest_1.expect)(runsBody.runs[0].jobKey).toBe("test.platform_job");
    });
    (0, vitest_1.it)("enforces fail-closed tenant isolation for Workspace Admins on jobs, runs, manual runs, pause, and DLQ retry", async () => {
        // Seed a dead-letter run for tenant-2 as Super Admin
        activeRoleHeader = { roles: ["super_admin"] };
        shouldFailTenantJob = true;
        const t2FailRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tenantId: "tenant-2" }),
        });
        const t2FailBody = (await t2FailRes.json());
        (0, vitest_1.expect)(t2FailBody.run.status).toBe("dead_letter");
        const tenant2DlqRunId = t2FailBody.run.id;
        // Now act as Tenant Admin for tenant-1
        activeRoleHeader = { roles: ["tenant_admin"], tenantId: "tenant-1", workspaceRole: "Workspace Admin" };
        shouldFailTenantJob = false;
        // Only tenantScoped jobs are visible
        const jobsRes = await fetch(`${baseUrl}/api/scheduler/jobs`);
        (0, vitest_1.expect)(jobsRes.status).toBe(200);
        const jobsBody = (await jobsRes.json());
        const keys = jobsBody.jobs.map((j) => j.jobKey);
        (0, vitest_1.expect)(keys).toContain("test.tenant_job");
        (0, vitest_1.expect)(keys).not.toContain("test.platform_job");
        // Cannot run platform-wide job
        const platformRunRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.platform_job/run`, { method: "POST" });
        (0, vitest_1.expect)(platformRunRes.status).toBe(403);
        // Cannot pause/resume platform schedule (Super Admin only)
        const pauseRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/pause`, { method: "POST" });
        (0, vitest_1.expect)(pauseRes.status).toBe(403);
        // Can trigger tenant-scoped job strictly bound to own tenant-1 (ignoring spoofed tenantId in body)
        const tenantRunRes = await fetch(`${baseUrl}/api/scheduler/jobs/test.tenant_job/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tenantId: "tenant-2" }),
        });
        (0, vitest_1.expect)(tenantRunRes.status).toBe(200);
        const tenantRunBody = (await tenantRunRes.json());
        (0, vitest_1.expect)(tenantRunBody.run.tenantId).toBe("tenant-1");
        (0, vitest_1.expect)(tenantRunBody.run.summaryJson).toEqual({ scopedTenant: "tenant-1" });
        // Cannot see tenant-2 runs even if passing ?tenantId=tenant-2
        const runsRes = await fetch(`${baseUrl}/api/scheduler/runs?tenantId=tenant-2`);
        (0, vitest_1.expect)(runsRes.status).toBe(200);
        const runsBody = (await runsRes.json());
        (0, vitest_1.expect)(runsBody.runs.every((r) => r.tenantId === "tenant-1")).toBe(true);
        // Cannot retry tenant-2's dead-letter run
        const crossRetryRes = await fetch(`${baseUrl}/api/scheduler/runs/${tenant2DlqRunId}/retry`, {
            method: "POST",
        });
        (0, vitest_1.expect)(crossRetryRes.status).toBe(403);
    });
});
