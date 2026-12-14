"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.managedSchedulerRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const super_audit_1 = require("../lib/super-audit");
const managed_scheduler_service_1 = require("../services/scheduler/managed-scheduler.service");
exports.managedSchedulerRouter = (0, express_1.Router)();
const auditSuperMutation = (0, super_audit_1.superAuditMiddleware)("managed-scheduler");
exports.managedSchedulerRouter.use(auth_1.requireAuth);
exports.managedSchedulerRouter.use((req, res, next) => {
    if ((0, super_audit_1.isSuperAdminUser)(req)) {
        return auditSuperMutation(req, res, next);
    }
    return next();
});
function resolveVerifiedTenantId(req) {
    const raw = req.tenantId || req.user?.tenantId || null;
    if (!raw || typeof raw !== "string" || !raw.trim())
        return null;
    return raw.trim();
}
/**
 * Allows Platform Super Admins (full platform access) and verified Workspace/Tenant Admins
 * (strictly restricted to tenant-scoped jobs and their own tenant's runs).
 */
function requireSchedulerOperator(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    if ((0, super_audit_1.isSuperAdminUser)(req)) {
        return next();
    }
    if ((0, super_audit_1.isWorkspaceAdminUser)(req) && resolveVerifiedTenantId(req)) {
        return next();
    }
    return res.status(403).json({
        error: "Forbidden: Scheduler operations require Super Admin or Workspace Admin permissions.",
        code: "SCHEDULER_ACCESS_DENIED",
    });
}
function handleSchedulerRouteError(res, err) {
    if (err instanceof managed_scheduler_service_1.SchedulerError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            code: err.code,
        });
    }
    return res.status(500).json({
        success: false,
        error: (0, managed_scheduler_service_1.sanitizeErrorMessage)(err),
        code: "SCHEDULER_INTERNAL_ERROR",
    });
}
/**
 * GET /api/scheduler/jobs
 * Lists registered scheduled jobs merged with schedule status, last run, and 24h failure counts.
 */
exports.managedSchedulerRouter.get("/jobs", requireSchedulerOperator, async (req, res) => {
    try {
        const isSuper = (0, super_audit_1.isSuperAdminUser)(req);
        const tenantId = isSuper
            ? typeof req.query.tenantId === "string" && req.query.tenantId.trim()
                ? req.query.tenantId.trim()
                : undefined
            : resolveVerifiedTenantId(req);
        if (!isSuper && !tenantId) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Verified workspace context required.",
                code: "TENANT_CONTEXT_REQUIRED",
            });
        }
        const jobs = await managed_scheduler_service_1.ManagedSchedulerService.listJobs({
            tenantId: tenantId ?? undefined,
            tenantScopedOnly: !isSuper,
        });
        const summary = {
            total: jobs.length,
            active: jobs.filter((j) => !j.paused).length,
            paused: jobs.filter((j) => j.paused).length,
            running: jobs.filter((j) => j.isRunning).length,
            failuresLast24h: jobs.reduce((acc, j) => acc + j.failuresLast24h, 0),
        };
        return res.json({
            success: true,
            data: jobs,
            jobs,
            count: jobs.length,
            summary,
            schedulerStarted: managed_scheduler_service_1.ManagedSchedulerService.isStarted(),
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
/**
 * GET /api/scheduler/runs
 * Paginated execution history filterable by jobKey and status.
 */
exports.managedSchedulerRouter.get("/runs", requireSchedulerOperator, async (req, res) => {
    try {
        const isSuper = (0, super_audit_1.isSuperAdminUser)(req);
        const jobKey = typeof req.query.jobKey === "string" && req.query.jobKey.trim()
            ? req.query.jobKey.trim()
            : undefined;
        const rawStatus = typeof req.query.status === "string" && req.query.status.trim()
            ? req.query.status.trim()
            : undefined;
        if (rawStatus && !managed_scheduler_service_1.VALID_JOB_RUN_STATUSES.has(rawStatus)) {
            return res.status(400).json({
                success: false,
                error: `Invalid status '${rawStatus}'. Expected one of: ${Array.from(managed_scheduler_service_1.VALID_JOB_RUN_STATUSES).join(", ")}`,
                code: "INVALID_STATUS",
            });
        }
        const parsedLimit = Number.parseInt(String(req.query.limit ?? "50"), 10);
        const parsedOffset = Number.parseInt(String(req.query.offset ?? "0"), 10);
        const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;
        const offset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;
        let tenantId;
        if (isSuper) {
            tenantId =
                typeof req.query.tenantId === "string" && req.query.tenantId.trim()
                    ? req.query.tenantId.trim()
                    : undefined;
        }
        else {
            const verifiedTenantId = resolveVerifiedTenantId(req);
            if (!verifiedTenantId) {
                return res.status(403).json({
                    success: false,
                    error: "Forbidden: Verified workspace context required.",
                    code: "TENANT_CONTEXT_REQUIRED",
                });
            }
            if (jobKey) {
                const def = managed_scheduler_service_1.ManagedSchedulerService.getJobDefinition(jobKey);
                if (def && !def.tenantScoped) {
                    return res.status(403).json({
                        success: false,
                        error: "Forbidden: Platform-wide job runs require Super Admin access.",
                        code: "SUPER_ADMIN_REQUIRED",
                    });
                }
            }
            tenantId = verifiedTenantId;
        }
        const result = await managed_scheduler_service_1.ManagedSchedulerService.listRuns({
            jobKey,
            status: rawStatus,
            tenantId,
            limit,
            offset,
        });
        return res.json({
            success: true,
            data: result.runs,
            runs: result.runs,
            total: result.total,
            limit: result.limit,
            offset: result.offset,
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
/**
 * POST /api/scheduler/jobs/:jobKey/run
 * Manual "Run Now" trigger with overlap lock enforcement.
 */
exports.managedSchedulerRouter.post("/jobs/:jobKey/run", requireSchedulerOperator, async (req, res) => {
    try {
        const jobKey = decodeURIComponent(String(req.params.jobKey || "")).trim();
        if (!jobKey) {
            return res.status(400).json({ success: false, error: "jobKey parameter is required", code: "INVALID_JOB_KEY" });
        }
        const def = managed_scheduler_service_1.ManagedSchedulerService.getJobDefinition(jobKey);
        if (!def) {
            return res.status(404).json({
                success: false,
                error: `Scheduled job '${jobKey}' is not registered`,
                code: "JOB_NOT_FOUND",
            });
        }
        const isSuper = (0, super_audit_1.isSuperAdminUser)(req);
        let tenantId = null;
        if (isSuper) {
            tenantId =
                typeof req.body?.tenantId === "string" && req.body.tenantId.trim()
                    ? req.body.tenantId.trim()
                    : null;
        }
        else {
            if (!def.tenantScoped) {
                return res.status(403).json({
                    success: false,
                    error: "Forbidden: Platform-wide scheduled jobs can only be triggered by a Super Admin.",
                    code: "SUPER_ADMIN_REQUIRED",
                });
            }
            tenantId = resolveVerifiedTenantId(req);
            if (!tenantId) {
                return res.status(403).json({
                    success: false,
                    error: "Forbidden: Verified workspace context required.",
                    code: "TENANT_CONTEXT_REQUIRED",
                });
            }
        }
        const result = await managed_scheduler_service_1.ManagedSchedulerService.triggerJob(jobKey, {
            triggerType: "manual",
            tenantId,
        });
        if (result.skipped && result.reason === "already_running") {
            return res.status(409).json({
                success: false,
                error: `Job '${jobKey}' is already executing.`,
                code: "JOB_ALREADY_RUNNING",
                data: result,
            });
        }
        res.locals.superAudit = {
            action: "SCHEDULER_MANUAL_RUN",
            entityType: "ScheduledJob",
            entityId: jobKey,
            tenantId,
            after: { jobKey, runId: result.run?.id ?? null, status: result.run?.status ?? null },
        };
        return res.json({
            success: true,
            data: result.run,
            run: result.run,
            skipped: result.skipped,
            reason: result.reason ?? null,
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
/**
 * POST /api/scheduler/jobs/:jobKey/pause
 * Pauses automated scheduling and cancels pending backoff retries for a platform job (Super Admin only).
 */
exports.managedSchedulerRouter.post("/jobs/:jobKey/pause", auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const jobKey = decodeURIComponent(String(req.params.jobKey || "")).trim();
        const job = await managed_scheduler_service_1.ManagedSchedulerService.pauseJob(jobKey);
        res.locals.superAudit = {
            action: "SCHEDULER_PAUSE_JOB",
            entityType: "ScheduledJob",
            entityId: jobKey,
            after: { jobKey, paused: true },
        };
        return res.json({
            success: true,
            data: job,
            job,
            message: `Scheduled job '${jobKey}' paused.`,
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
/**
 * POST /api/scheduler/jobs/:jobKey/resume
 * Resumes automated scheduling for a previously paused job (Super Admin only).
 */
exports.managedSchedulerRouter.post("/jobs/:jobKey/resume", auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const jobKey = decodeURIComponent(String(req.params.jobKey || "")).trim();
        const job = await managed_scheduler_service_1.ManagedSchedulerService.resumeJob(jobKey);
        res.locals.superAudit = {
            action: "SCHEDULER_RESUME_JOB",
            entityType: "ScheduledJob",
            entityId: jobKey,
            after: { jobKey, paused: false, nextRunAt: job.nextRunAt },
        };
        return res.json({
            success: true,
            data: job,
            job,
            message: `Scheduled job '${jobKey}' resumed.`,
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
/**
 * POST /api/scheduler/runs/:runId/retry
 * Re-executes a failed dead-letter run.
 */
exports.managedSchedulerRouter.post("/runs/:runId/retry", requireSchedulerOperator, async (req, res) => {
    try {
        const runId = decodeURIComponent(String(req.params.runId || "")).trim();
        if (!runId) {
            return res.status(400).json({ success: false, error: "runId parameter is required", code: "INVALID_RUN_ID" });
        }
        const isSuper = (0, super_audit_1.isSuperAdminUser)(req);
        const verifiedTenantId = isSuper ? null : resolveVerifiedTenantId(req);
        if (!isSuper && !verifiedTenantId) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Verified workspace context required.",
                code: "TENANT_CONTEXT_REQUIRED",
            });
        }
        const result = await managed_scheduler_service_1.ManagedSchedulerService.retryDeadLetterRun(runId, {
            expectedTenantId: verifiedTenantId,
            tenantScopedOnly: !isSuper,
        });
        if (result.skipped && result.reason === "already_running") {
            return res.status(409).json({
                success: false,
                error: `Job '${result.jobKey}' is already executing.`,
                code: "JOB_ALREADY_RUNNING",
                data: result,
            });
        }
        res.locals.superAudit = {
            action: "SCHEDULER_RETRY_DLQ",
            entityType: "ScheduledJobRun",
            entityId: runId,
            tenantId: result.run?.tenantId ?? null,
            after: { retriedFromRunId: runId, newRunId: result.run?.id ?? null, status: result.run?.status ?? null },
        };
        return res.json({
            success: true,
            data: result.run,
            run: result.run,
            retriedFromRunId: runId,
        });
    }
    catch (err) {
        return handleSchedulerRouteError(res, err);
    }
});
