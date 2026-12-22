"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ManagedSchedulerService = exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY = exports.ManagedScheduler = exports.PrismaScheduledJobRunStore = exports.InMemoryScheduledJobRunStore = exports.SchedulerError = exports.VALID_JOB_RUN_STATUSES = void 0;
exports.sanitizeErrorMessage = sanitizeErrorMessage;
exports.sanitizeSummaryJson = sanitizeSummaryJson;
exports.registerPayrollAutopilotSweepJob = registerPayrollAutopilotSweepJob;
const crypto_1 = __importDefault(require("crypto"));
const client_1 = require("@prisma/client");
const prisma_1 = require("../../prisma");
exports.VALID_JOB_RUN_STATUSES = new Set([
    "queued",
    "running",
    "succeeded",
    "retrying",
    "dead_letter",
]);
class SchedulerError extends Error {
    statusCode;
    code;
    constructor(message, statusCode = 400, code = "SCHEDULER_ERROR") {
        super(message);
        this.name = "SchedulerError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.SchedulerError = SchedulerError;
// =========================================================================
// ERROR & PAYLOAD SANITIZATION (ZERO SECRET OR STACK TRACE LEAKAGE)
// =========================================================================
const SENSITIVE_KEY_PATTERN = /pass(word)?|passwd|pwd|secret|token|api[_-]?key|private[_-]?key|auth(orization)?|credential|cookie|jwt|signature|webhook[_-]?secret|client[_-]?secret|access[_-]?key/i;
function redactSensitiveText(input) {
    return input
        // Authorization headers / Bearer & Basic tokens
        .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi, "$1 [REDACTED]")
        // URLs containing embedded user:password@ credentials (Postgres, Redis, HTTPS, etc.)
        .replace(/\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?|https?):\/\/[^:\s/@]+:[^@\s/]+@/gi, "$1://[REDACTED]@")
        // Well-known secret/token prefixes
        .replace(/\b(sk|pk|rk|whsec|ghp|gho|ghu|ghs|xoxb|xoxp|xoxa|AIza|rzp_live|rzp_test)[_-]?[A-Za-z0-9_\-]{8,}\b/g, "$1_[REDACTED]")
        // JWTs (three base64url segments)
        .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_JWT]")
        // key=value or key: value secret assignments
        .replace(/\b(api[_-]?key|client[_-]?secret|jwt[_-]?secret|database[_-]?url|secret|token|password|passwd|pwd|authorization|private[_-]?key|access[_-]?key)\b(\s*[:=]\s*)(["']?)[^\s,'";}\]]+\3/gi, "$1$2[REDACTED]");
}
/**
 * Produces a single-line, redacted, length-bounded error message safe for DB persistence and API responses.
 */
function sanitizeErrorMessage(err, maxLength = 500) {
    let raw;
    if (err instanceof Error) {
        raw = err.message || err.name || "Unknown error";
    }
    else if (typeof err === "string") {
        raw = err;
    }
    else if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
        raw = err.message;
    }
    else {
        try {
            raw = JSON.stringify(err) ?? "Unknown error";
        }
        catch {
            raw = String(err ?? "Unknown error");
        }
    }
    // Strip multi-line stack traces (keep only message text before any stack frame)
    const firstLine = raw.split(/\r?\n/)[0] || "Unknown error";
    const singleLine = firstLine.replace(/\s+at\s+\S+\s+\(.*$/i, "").trim() || "Unknown error";
    const redacted = redactSensitiveText(singleLine);
    if (redacted.length <= maxLength) {
        return redacted;
    }
    return `${redacted.slice(0, Math.max(0, maxLength - 3))}...`;
}
function sanitizeJsonValue(value, depth, seen) {
    if (value === null || value === undefined)
        return null;
    if (typeof value === "boolean" || typeof value === "number") {
        return Number.isFinite(value) || typeof value === "boolean" ? value : null;
    }
    if (typeof value === "bigint") {
        const asNum = Number(value);
        return Number.isSafeInteger(asNum) ? asNum : value.toString();
    }
    if (typeof value === "string") {
        const redacted = redactSensitiveText(value);
        return redacted.length > 500 ? `${redacted.slice(0, 497)}...` : redacted;
    }
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value.toISOString();
    }
    if (value instanceof Error) {
        return { error: sanitizeErrorMessage(value) };
    }
    if (depth >= 4) {
        return "[truncated]";
    }
    if (typeof value === "object") {
        if (seen.has(value))
            return "[circular]";
        seen.add(value);
        if (Array.isArray(value)) {
            return value.slice(0, 25).map((item) => sanitizeJsonValue(item, depth + 1, seen));
        }
        const out = {};
        const entries = Object.entries(value).slice(0, 50);
        for (const [k, v] of entries) {
            if (v === undefined || typeof v === "function")
                continue;
            out[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : sanitizeJsonValue(v, depth + 1, seen);
        }
        return out;
    }
    return String(value);
}
/**
 * Sanitizes arbitrary handler return payloads into a bounded, redacted JSON object suitable for ScheduledJobRun.summaryJson.
 */
function sanitizeSummaryJson(value) {
    if (value === undefined || value === null)
        return null;
    const seen = new WeakSet();
    const sanitized = sanitizeJsonValue(value, 0, seen);
    if (sanitized === null)
        return null;
    if (typeof sanitized === "object" && !Array.isArray(sanitized)) {
        return sanitized;
    }
    return { result: sanitized };
}
// =========================================================================
// PERSISTENCE STORES (IN-MEMORY + PRISMA WITH GRACEFUL FALLBACK)
// =========================================================================
function cloneRun(rec) {
    return {
        ...rec,
        summaryJson: rec.summaryJson ? { ...rec.summaryJson } : null,
        nextRetryAt: rec.nextRetryAt ? new Date(rec.nextRetryAt.getTime()) : null,
        startedAt: new Date(rec.startedAt.getTime()),
        finishedAt: rec.finishedAt ? new Date(rec.finishedAt.getTime()) : null,
    };
}
class InMemoryScheduledJobRunStore {
    records = new Map();
    async create(input) {
        const id = `run_${crypto_1.default.randomBytes(10).toString("hex")}`;
        const record = {
            id,
            jobKey: input.jobKey,
            tenantId: input.tenantId,
            triggerType: input.triggerType,
            status: input.status,
            attempt: input.attempt,
            maxAttempts: input.maxAttempts,
            durationMs: null,
            summaryJson: null,
            errorMessage: null,
            nextRetryAt: null,
            startedAt: new Date(input.startedAt.getTime()),
            finishedAt: null,
        };
        this.records.set(id, record);
        return cloneRun(record);
    }
    async update(id, input) {
        const existing = this.records.get(id);
        if (!existing) {
            throw new SchedulerError(`Scheduled job run '${id}' not found`, 404, "RUN_NOT_FOUND");
        }
        const updated = {
            ...existing,
            status: input.status !== undefined ? input.status : existing.status,
            attempt: input.attempt !== undefined ? input.attempt : existing.attempt,
            durationMs: input.durationMs !== undefined ? input.durationMs : existing.durationMs,
            summaryJson: input.summaryJson !== undefined ? input.summaryJson : existing.summaryJson,
            errorMessage: input.errorMessage !== undefined ? input.errorMessage : existing.errorMessage,
            nextRetryAt: input.nextRetryAt !== undefined ? input.nextRetryAt : existing.nextRetryAt,
            finishedAt: input.finishedAt !== undefined ? input.finishedAt : existing.finishedAt,
        };
        this.records.set(id, updated);
        return cloneRun(updated);
    }
    async findById(id) {
        const rec = this.records.get(id);
        return rec ? cloneRun(rec) : null;
    }
    async findMany(filter) {
        const limit = Math.min(Math.max(1, filter.limit ?? 50), 200);
        const offset = Math.max(0, filter.offset ?? 0);
        const matched = Array.from(this.records.values())
            .filter((r) => {
            if (filter.jobKey && r.jobKey !== filter.jobKey)
                return false;
            if (filter.status && r.status !== filter.status)
                return false;
            if (filter.tenantId !== undefined && filter.tenantId !== null && r.tenantId !== filter.tenantId) {
                return false;
            }
            return true;
        })
            .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
        return {
            runs: matched.slice(offset, offset + limit).map(cloneRun),
            total: matched.length,
            limit,
            offset,
        };
    }
    async findLatestByJobKeys(jobKeys, tenantId) {
        const keySet = new Set(jobKeys);
        const latest = new Map();
        for (const r of this.records.values()) {
            if (!keySet.has(r.jobKey))
                continue;
            if (tenantId !== undefined && tenantId !== null && r.tenantId !== tenantId)
                continue;
            const prev = latest.get(r.jobKey);
            if (!prev || r.startedAt.getTime() > prev.startedAt.getTime()) {
                latest.set(r.jobKey, cloneRun(r));
            }
        }
        return latest;
    }
    async countFailuresSince(jobKeys, since, tenantId) {
        const keySet = new Set(jobKeys);
        const counts = new Map();
        const sinceMs = since.getTime();
        for (const r of this.records.values()) {
            if (!keySet.has(r.jobKey))
                continue;
            if (tenantId !== undefined && tenantId !== null && r.tenantId !== tenantId)
                continue;
            if (r.startedAt.getTime() < sinceMs)
                continue;
            if (r.status === "dead_letter" || r.status === "retrying") {
                counts.set(r.jobKey, (counts.get(r.jobKey) ?? 0) + 1);
            }
        }
        return counts;
    }
    clear() {
        this.records.clear();
    }
}
exports.InMemoryScheduledJobRunStore = InMemoryScheduledJobRunStore;
function mapPrismaRun(row) {
    const summary = row.summaryJson && typeof row.summaryJson === "object" && !Array.isArray(row.summaryJson)
        ? row.summaryJson
        : row.summaryJson !== null && row.summaryJson !== undefined
            ? { result: row.summaryJson }
            : null;
    return {
        id: row.id,
        jobKey: row.jobKey,
        tenantId: row.tenantId,
        triggerType: row.triggerType || "scheduled",
        status: row.status || "running",
        attempt: row.attempt,
        maxAttempts: row.maxAttempts,
        durationMs: row.durationMs,
        summaryJson: summary,
        errorMessage: row.errorMessage,
        nextRetryAt: row.nextRetryAt,
        startedAt: row.startedAt,
        finishedAt: row.finishedAt,
    };
}
class PrismaScheduledJobRunStore {
    fallback = new InMemoryScheduledJobRunStore();
    warnedFallback = false;
    warnFallbackOnce(err) {
        if (this.warnedFallback)
            return;
        this.warnedFallback = true;
        console.warn(`[ManagedScheduler] Prisma persistence unavailable (${sanitizeErrorMessage(err, 180)}); falling back to in-memory run store.`);
    }
    isDbConfigured() {
        return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
    }
    async create(input) {
        if (!this.isDbConfigured()) {
            return this.fallback.create(input);
        }
        try {
            const row = await prisma_1.rawPrisma.scheduledJobRun.create({
                data: {
                    jobKey: input.jobKey,
                    tenantId: input.tenantId,
                    triggerType: input.triggerType,
                    status: input.status,
                    attempt: input.attempt,
                    maxAttempts: input.maxAttempts,
                    startedAt: input.startedAt,
                },
            });
            return mapPrismaRun(row);
        }
        catch (err) {
            this.warnFallbackOnce(err);
            return this.fallback.create(input);
        }
    }
    async update(id, input) {
        // If record was created in fallback store (e.g. during transient DB outage), update there directly
        const fallbackExisting = await this.fallback.findById(id);
        if (fallbackExisting || !this.isDbConfigured()) {
            return this.fallback.update(id, input);
        }
        try {
            const data = {};
            if (input.status !== undefined)
                data.status = input.status;
            if (input.attempt !== undefined)
                data.attempt = input.attempt;
            if (input.durationMs !== undefined)
                data.durationMs = input.durationMs;
            if (input.summaryJson !== undefined) {
                data.summaryJson =
                    input.summaryJson === null
                        ? client_1.Prisma.JsonNull
                        : input.summaryJson;
            }
            if (input.errorMessage !== undefined)
                data.errorMessage = input.errorMessage;
            if (input.nextRetryAt !== undefined)
                data.nextRetryAt = input.nextRetryAt;
            if (input.finishedAt !== undefined)
                data.finishedAt = input.finishedAt;
            const row = await prisma_1.rawPrisma.scheduledJobRun.update({
                where: { id },
                data,
            });
            return mapPrismaRun(row);
        }
        catch (err) {
            this.warnFallbackOnce(err);
            const existing = await this.fallback.findById(id);
            if (existing) {
                return this.fallback.update(id, input);
            }
            return {
                id,
                jobKey: "unknown",
                tenantId: null,
                triggerType: "scheduled",
                status: input.status ?? "running",
                attempt: input.attempt ?? 1,
                maxAttempts: 3,
                durationMs: input.durationMs ?? null,
                summaryJson: input.summaryJson ?? null,
                errorMessage: input.errorMessage ?? null,
                nextRetryAt: input.nextRetryAt ?? null,
                startedAt: new Date(),
                finishedAt: input.finishedAt ?? null,
            };
        }
    }
    async findById(id) {
        const fallbackRec = await this.fallback.findById(id);
        if (fallbackRec)
            return fallbackRec;
        if (!this.isDbConfigured())
            return null;
        try {
            const row = await prisma_1.rawPrisma.scheduledJobRun.findUnique({ where: { id } });
            return row ? mapPrismaRun(row) : null;
        }
        catch (err) {
            this.warnFallbackOnce(err);
            return null;
        }
    }
    async findMany(filter) {
        const limit = Math.min(Math.max(1, filter.limit ?? 50), 200);
        const offset = Math.max(0, filter.offset ?? 0);
        if (!this.isDbConfigured()) {
            return this.fallback.findMany({ ...filter, limit, offset });
        }
        const where = {};
        if (filter.jobKey)
            where.jobKey = filter.jobKey;
        if (filter.status)
            where.status = filter.status;
        if (filter.tenantId !== undefined && filter.tenantId !== null) {
            where.tenantId = filter.tenantId;
        }
        try {
            const [rows, total] = await Promise.all([
                prisma_1.rawPrisma.scheduledJobRun.findMany({
                    where,
                    orderBy: { startedAt: "desc" },
                    take: limit,
                    skip: offset,
                }),
                prisma_1.rawPrisma.scheduledJobRun.count({ where }),
            ]);
            return {
                runs: rows.map(mapPrismaRun),
                total,
                limit,
                offset,
            };
        }
        catch (err) {
            this.warnFallbackOnce(err);
            return this.fallback.findMany({ ...filter, limit, offset });
        }
    }
    async findLatestByJobKeys(jobKeys, tenantId) {
        if (jobKeys.length === 0)
            return new Map();
        if (!this.isDbConfigured()) {
            return this.fallback.findLatestByJobKeys(jobKeys, tenantId);
        }
        const where = {
            jobKey: { in: jobKeys },
            ...(tenantId !== undefined && tenantId !== null ? { tenantId } : {}),
        };
        try {
            const rows = await prisma_1.rawPrisma.scheduledJobRun.findMany({
                where,
                orderBy: { startedAt: "desc" },
                distinct: ["jobKey"],
            });
            const map = new Map();
            for (const row of rows) {
                map.set(row.jobKey, mapPrismaRun(row));
            }
            return map;
        }
        catch (err) {
            this.warnFallbackOnce(err);
            return this.fallback.findLatestByJobKeys(jobKeys, tenantId);
        }
    }
    async countFailuresSince(jobKeys, since, tenantId) {
        if (jobKeys.length === 0)
            return new Map();
        if (!this.isDbConfigured()) {
            return this.fallback.countFailuresSince(jobKeys, since, tenantId);
        }
        const where = {
            jobKey: { in: jobKeys },
            status: { in: ["dead_letter", "retrying"] },
            startedAt: { gte: since },
            ...(tenantId !== undefined && tenantId !== null ? { tenantId } : {}),
        };
        try {
            const grouped = await prisma_1.rawPrisma.scheduledJobRun.groupBy({
                by: ["jobKey"],
                where,
                _count: { _all: true },
            });
            const map = new Map();
            for (const entry of grouped) {
                map.set(entry.jobKey, entry._count._all);
            }
            return map;
        }
        catch (err) {
            this.warnFallbackOnce(err);
            return this.fallback.countFailuresSince(jobKeys, since, tenantId);
        }
    }
}
exports.PrismaScheduledJobRunStore = PrismaScheduledJobRunStore;
const DAY_MS = 24 * 60 * 60 * 1000;
class ManagedScheduler {
    jobs = new Map();
    activeLocks = new Map();
    store;
    started = false;
    logger;
    constructor(options) {
        this.store = options?.store ?? new PrismaScheduledJobRunStore();
        this.logger = options?.logger ?? console;
    }
    setStore(store) {
        this.store = store;
    }
    getStore() {
        return this.store;
    }
    isStarted() {
        return this.started;
    }
    hasJob(jobKey) {
        return this.jobs.has(jobKey);
    }
    getJobDefinition(jobKey) {
        return this.jobs.get(jobKey)?.def;
    }
    registerJob(definition) {
        const jobKey = String(definition.jobKey || "").trim();
        if (!jobKey) {
            throw new SchedulerError("jobKey is required when registering a scheduled job", 400, "INVALID_JOB_KEY");
        }
        if (typeof definition.handler !== "function") {
            throw new SchedulerError(`Handler function is required for job '${jobKey}'`, 400, "INVALID_HANDLER");
        }
        const normalized = {
            ...definition,
            jobKey,
            name: definition.name?.trim() || jobKey,
            category: definition.category?.trim() || "platform",
            scheduleLabel: definition.scheduleLabel?.trim() || "Custom schedule",
            maxAttempts: Math.max(1, Math.floor(definition.maxAttempts ?? 3)),
            backoffBaseMs: Math.max(1, Math.floor(definition.backoffBaseMs ?? 5000)),
            tenantScoped: Boolean(definition.tenantScoped),
        };
        const existing = this.jobs.get(jobKey);
        if (existing) {
            this.clearScheduleTimer(existing);
            existing.def = normalized;
            if (this.started && !existing.paused) {
                this.armJobSchedule(existing, false);
            }
            return;
        }
        const state = {
            def: normalized,
            paused: false,
            scheduleTimer: null,
            scheduleTimerKind: null,
            retryTimers: new Map(),
            nextRunAt: null,
        };
        this.jobs.set(jobKey, state);
        if (this.started) {
            this.armJobSchedule(state, true);
        }
    }
    unregisterJob(jobKey) {
        const state = this.jobs.get(jobKey);
        if (!state)
            return false;
        this.clearScheduleTimer(state);
        this.clearRetryTimers(state);
        this.jobs.delete(jobKey);
        return true;
    }
    computeNextRunAt(jobKey, fromDate = new Date()) {
        const state = this.jobs.get(jobKey);
        if (!state)
            return null;
        return this.computeNextRunForDef(state.def, fromDate);
    }
    computeNextRunForDef(def, fromDate = new Date()) {
        if (typeof def.intervalMs === "number" && def.intervalMs > 0) {
            return new Date(fromDate.getTime() + def.intervalMs);
        }
        if (typeof def.dailyUtcHour === "number") {
            const hour = def.dailyUtcHour;
            const minute = def.dailyUtcMinute ?? 0;
            const next = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate(), hour, minute, 0, 0));
            if (next.getTime() <= fromDate.getTime()) {
                return new Date(next.getTime() + DAY_MS);
            }
            return next;
        }
        if (typeof def.dailyLocalHour === "number") {
            const hour = def.dailyLocalHour;
            const minute = def.dailyLocalMinute ?? 0;
            const next = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), hour, minute, 0, 0);
            if (next.getTime() <= fromDate.getTime()) {
                return new Date(next.getTime() + DAY_MS);
            }
            return next;
        }
        return null;
    }
    clearScheduleTimer(state) {
        if (state.scheduleTimer) {
            if (state.scheduleTimerKind === "interval") {
                clearInterval(state.scheduleTimer);
            }
            else {
                clearTimeout(state.scheduleTimer);
            }
            state.scheduleTimer = null;
            state.scheduleTimerKind = null;
        }
        state.nextRunAt = null;
    }
    clearRetryTimers(state) {
        for (const timer of state.retryTimers.values()) {
            clearTimeout(timer);
        }
        state.retryTimers.clear();
    }
    armJobSchedule(state, allowCatchUp) {
        this.clearScheduleTimer(state);
        if (!this.started || state.paused)
            return;
        const { def } = state;
        if (typeof def.intervalMs === "number" && def.intervalMs > 0) {
            state.nextRunAt = new Date(Date.now() + def.intervalMs);
            const timer = setInterval(() => {
                if (!this.started || state.paused)
                    return;
                state.nextRunAt = new Date(Date.now() + def.intervalMs);
                void this.triggerJob(def.jobKey, { triggerType: "scheduled" }).catch((err) => {
                    this.logger.error(`[ManagedScheduler] Interval dispatch failed for ${def.jobKey}:`, sanitizeErrorMessage(err));
                });
            }, def.intervalMs);
            if (typeof timer.unref === "function")
                timer.unref();
            state.scheduleTimer = timer;
            state.scheduleTimerKind = "interval";
            return;
        }
        if (typeof def.dailyUtcHour === "number" || typeof def.dailyLocalHour === "number") {
            const now = new Date();
            if (allowCatchUp && def.runIfMissedToday && typeof def.dailyLocalHour === "number") {
                const todayTarget = new Date(now.getFullYear(), now.getMonth(), now.getDate(), def.dailyLocalHour, def.dailyLocalMinute ?? 0, 0, 0);
                if (todayTarget.getTime() <= now.getTime()) {
                    void this.triggerJob(def.jobKey, { triggerType: "scheduled" }).catch((err) => {
                        this.logger.warn(`[ManagedScheduler] Catch-up execution warning for ${def.jobKey}:`, sanitizeErrorMessage(err));
                    });
                }
            }
            const nextRun = this.computeNextRunForDef(def, now);
            if (!nextRun)
                return;
            const delayMs = Math.max(1000, nextRun.getTime() - now.getTime());
            state.nextRunAt = nextRun;
            const timer = setTimeout(async () => {
                state.scheduleTimer = null;
                state.scheduleTimerKind = null;
                if (!this.started || state.paused)
                    return;
                try {
                    await this.triggerJob(def.jobKey, { triggerType: "scheduled" });
                }
                catch (err) {
                    this.logger.error(`[ManagedScheduler] Daily dispatch failed for ${def.jobKey}:`, sanitizeErrorMessage(err));
                }
                if (this.started && !state.paused) {
                    this.armJobSchedule(state, false);
                }
            }, delayMs);
            if (typeof timer.unref === "function")
                timer.unref();
            state.scheduleTimer = timer;
            state.scheduleTimerKind = "timeout";
        }
    }
    startAll() {
        if (this.started)
            return;
        this.started = true;
        let armedCount = 0;
        for (const state of this.jobs.values()) {
            if (!state.paused) {
                this.armJobSchedule(state, true);
                armedCount += 1;
            }
        }
        const activeJobKeys = Array.from(this.jobs.values())
            .filter((s) => !s.paused)
            .map((s) => s.def.jobKey);
        this.logger.log(`[ManagedScheduler] Started with ${armedCount}/${this.jobs.size} active scheduled job(s): [${activeJobKeys.join(", ")}]`);
    }
    stopAll() {
        this.started = false;
        for (const state of this.jobs.values()) {
            this.clearScheduleTimer(state);
            this.clearRetryTimers(state);
        }
        this.logger.log("[ManagedScheduler] All scheduled job timers and pending retries stopped.");
    }
    async pauseJob(jobKey) {
        const state = this.jobs.get(jobKey);
        if (!state) {
            throw new SchedulerError(`Scheduled job '${jobKey}' is not registered`, 404, "JOB_NOT_FOUND");
        }
        state.paused = true;
        this.clearScheduleTimer(state);
        this.clearRetryTimers(state);
        return this.getJob(jobKey);
    }
    async resumeJob(jobKey) {
        const state = this.jobs.get(jobKey);
        if (!state) {
            throw new SchedulerError(`Scheduled job '${jobKey}' is not registered`, 404, "JOB_NOT_FOUND");
        }
        state.paused = false;
        if (this.started) {
            this.armJobSchedule(state, false);
        }
        return this.getJob(jobKey);
    }
    getLockKey(def, tenantId) {
        return def.tenantScoped && tenantId ? `${def.jobKey}:${tenantId}` : def.jobKey;
    }
    getActiveRunIdForJob(jobKey, tenantId) {
        if (tenantId) {
            const scoped = this.activeLocks.get(`${jobKey}:${tenantId}`);
            if (scoped && scoped !== "pending")
                return scoped;
        }
        const direct = this.activeLocks.get(jobKey);
        if (direct && direct !== "pending")
            return direct;
        const prefix = `${jobKey}:`;
        for (const [k, v] of this.activeLocks.entries()) {
            if (k.startsWith(prefix) && v !== "pending")
                return v;
        }
        return null;
    }
    async triggerJob(jobKey, options = {}) {
        const state = this.jobs.get(jobKey);
        if (!state) {
            throw new SchedulerError(`Scheduled job '${jobKey}' is not registered`, 404, "JOB_NOT_FOUND");
        }
        const triggerType = options.triggerType ?? "scheduled";
        const tenantId = options.tenantId ?? null;
        const allowWhenPaused = options.allowWhenPaused ?? triggerType === "manual";
        if (state.paused && !allowWhenPaused) {
            return {
                skipped: true,
                reason: "paused",
                jobKey,
                run: null,
            };
        }
        const lockKey = this.getLockKey(state.def, tenantId);
        const existingLock = this.activeLocks.get(lockKey);
        if (existingLock) {
            return {
                skipped: true,
                reason: "already_running",
                jobKey,
                activeRunId: existingLock === "pending" ? undefined : existingLock,
                run: null,
            };
        }
        // Reserve local lock synchronously + acquire PostgreSQL advisory lock for multi-instance safety (CHK-10.09)
        this.activeLocks.set(lockKey, "pending");
        let pgAdvisoryAcquired = false;
        const pgLockName = `sched:${lockKey}`;
        try {
            const dbClient = prisma_1.rawPrisma;
            if (dbClient?.$queryRaw && process.env.NODE_ENV !== "test") {
                const rows = await dbClient.$queryRaw `SELECT pg_try_advisory_lock(hashtext(${pgLockName})) AS acquired`;
                pgAdvisoryAcquired = Boolean(Array.isArray(rows) ? rows[0]?.acquired : false);
                if (!pgAdvisoryAcquired) {
                    this.activeLocks.delete(lockKey);
                    return {
                        skipped: true,
                        reason: "already_running",
                        jobKey,
                        run: null,
                    };
                }
            }
        }
        catch {
            // Proceed with local lock if DB advisory lock is unavailable (e.g., mocked store)
            pgAdvisoryAcquired = false;
        }
        const releasePgAdvisoryLock = async () => {
            if (!pgAdvisoryAcquired)
                return;
            pgAdvisoryAcquired = false;
            try {
                const dbClient = prisma_1.rawPrisma;
                if (dbClient?.$queryRaw) {
                    await dbClient.$queryRaw `SELECT pg_advisory_unlock(hashtext(${pgLockName}))`;
                }
            }
            catch { }
        };
        let run;
        try {
            run = await this.store.create({
                jobKey: state.def.jobKey,
                tenantId,
                triggerType,
                status: "running",
                attempt: 1,
                maxAttempts: state.def.maxAttempts,
                startedAt: new Date(),
            });
            this.activeLocks.set(lockKey, run.id);
        }
        catch (err) {
            this.activeLocks.delete(lockKey);
            await releasePgAdvisoryLock();
            throw err;
        }
        let finalRun;
        try {
            finalRun = await this.executeAttempt(state, run, lockKey, options.retriedFromRunId ?? null);
        }
        finally {
            await releasePgAdvisoryLock();
        }
        return {
            skipped: false,
            jobKey,
            run: finalRun,
        };
    }
    async executeAttempt(state, run, lockKey, retriedFromRunId) {
        const attemptStartedAt = Date.now();
        try {
            const rawOutput = await state.def.handler({
                jobKey: state.def.jobKey,
                runId: run.id,
                attempt: run.attempt,
                maxAttempts: run.maxAttempts,
                triggerType: run.triggerType,
                tenantId: run.tenantId,
            });
            const durationMs = Math.max(0, Date.now() - attemptStartedAt);
            let summary = sanitizeSummaryJson(rawOutput);
            if (retriedFromRunId) {
                summary = { ...(summary ?? {}), retriedFromRunId };
            }
            const updated = await this.store.update(run.id, {
                status: "succeeded",
                durationMs,
                summaryJson: summary,
                errorMessage: null,
                nextRetryAt: null,
                finishedAt: new Date(),
            });
            return updated;
        }
        catch (err) {
            const durationMs = Math.max(0, Date.now() - attemptStartedAt);
            const errorMessage = sanitizeErrorMessage(err);
            if (run.attempt >= run.maxAttempts) {
                const updated = await this.store.update(run.id, {
                    status: "dead_letter",
                    durationMs,
                    errorMessage,
                    nextRetryAt: null,
                    finishedAt: new Date(),
                });
                this.logger.error(`[ManagedScheduler] Job '${state.def.jobKey}' exhausted ${run.maxAttempts} attempt(s) -> dead_letter (runId=${run.id}): ${errorMessage}`);
                return updated;
            }
            const backoffDelayMs = state.def.backoffBaseMs * Math.pow(2, run.attempt - 1);
            const nextRetryAt = new Date(Date.now() + backoffDelayMs);
            const updated = await this.store.update(run.id, {
                status: "retrying",
                durationMs,
                errorMessage,
                nextRetryAt,
                finishedAt: new Date(),
            });
            this.logger.warn(`[ManagedScheduler] Job '${state.def.jobKey}' attempt ${run.attempt}/${run.maxAttempts} failed (runId=${run.id}); retrying in ${backoffDelayMs}ms: ${errorMessage}`);
            this.scheduleRetry(state, updated, backoffDelayMs, lockKey, retriedFromRunId);
            return updated;
        }
        finally {
            const currentHolder = this.activeLocks.get(lockKey);
            if (currentHolder === run.id || currentHolder === "pending") {
                this.activeLocks.delete(lockKey);
            }
        }
    }
    scheduleRetry(state, failedRun, delayMs, lockKey, retriedFromRunId) {
        const existingTimer = state.retryTimers.get(failedRun.id);
        if (existingTimer) {
            clearTimeout(existingTimer);
        }
        const timer = setTimeout(async () => {
            state.retryTimers.delete(failedRun.id);
            // Respect pause state before re-attempting
            if (state.paused)
                return;
            // If another run acquired the lock concurrently, defer briefly
            if (this.activeLocks.has(lockKey)) {
                this.scheduleRetry(state, failedRun, Math.min(delayMs, 5000), lockKey, retriedFromRunId);
                return;
            }
            this.activeLocks.set(lockKey, failedRun.id);
            let nextAttemptRun;
            try {
                nextAttemptRun = await this.store.update(failedRun.id, {
                    attempt: failedRun.attempt + 1,
                    status: "running",
                    nextRetryAt: null,
                    finishedAt: null,
                });
            }
            catch (err) {
                this.activeLocks.delete(lockKey);
                this.logger.error(`[ManagedScheduler] Failed to transition retry run '${failedRun.id}' to running:`, sanitizeErrorMessage(err));
                return;
            }
            await this.executeAttempt(state, nextAttemptRun, lockKey, retriedFromRunId);
        }, delayMs);
        if (typeof timer.unref === "function")
            timer.unref();
        state.retryTimers.set(failedRun.id, timer);
    }
    async getJob(jobKey, options) {
        const state = this.jobs.get(jobKey);
        if (!state) {
            throw new SchedulerError(`Scheduled job '${jobKey}' is not registered`, 404, "JOB_NOT_FOUND");
        }
        const since = new Date(Date.now() - DAY_MS);
        const [latestMap, failuresMap] = await Promise.all([
            this.store.findLatestByJobKeys([jobKey], options?.tenantId),
            this.store.countFailuresSince([jobKey], since, options?.tenantId),
        ]);
        return this.buildJobSummary(state, latestMap.get(jobKey) ?? null, failuresMap.get(jobKey) ?? 0, options?.tenantId);
    }
    async listJobs(options) {
        const states = Array.from(this.jobs.values()).filter((s) => options?.tenantScopedOnly ? s.def.tenantScoped : true);
        const jobKeys = states.map((s) => s.def.jobKey);
        const since = new Date(Date.now() - DAY_MS);
        const [latestMap, failuresMap] = await Promise.all([
            this.store.findLatestByJobKeys(jobKeys, options?.tenantId),
            this.store.countFailuresSince(jobKeys, since, options?.tenantId),
        ]);
        return states.map((state) => this.buildJobSummary(state, latestMap.get(state.def.jobKey) ?? null, failuresMap.get(state.def.jobKey) ?? 0, options?.tenantId));
    }
    buildJobSummary(state, lastRun, failuresLast24h, tenantId) {
        const activeRunId = this.getActiveRunIdForJob(state.def.jobKey, tenantId);
        const computedNext = !state.paused && this.started
            ? state.nextRunAt ?? this.computeNextRunForDef(state.def)
            : null;
        return {
            jobKey: state.def.jobKey,
            name: state.def.name,
            category: state.def.category,
            description: state.def.description ?? null,
            scheduleLabel: state.def.scheduleLabel,
            intervalMs: state.def.intervalMs ?? null,
            dailyUtcHour: state.def.dailyUtcHour ?? null,
            dailyUtcMinute: state.def.dailyUtcMinute ?? null,
            dailyLocalHour: state.def.dailyLocalHour ?? null,
            dailyLocalMinute: state.def.dailyLocalMinute ?? null,
            maxAttempts: state.def.maxAttempts,
            backoffBaseMs: state.def.backoffBaseMs,
            tenantScoped: state.def.tenantScoped,
            paused: state.paused,
            isRunning: Boolean(activeRunId),
            activeRunId,
            nextRunAt: computedNext ? computedNext.toISOString() : null,
            failuresLast24h,
            lastRun,
        };
    }
    async listRuns(filter = {}) {
        if (filter.status && !exports.VALID_JOB_RUN_STATUSES.has(filter.status)) {
            throw new SchedulerError(`Invalid job run status '${filter.status}'`, 400, "INVALID_STATUS");
        }
        return this.store.findMany(filter);
    }
    async retryDeadLetterRun(runId, options) {
        const run = await this.store.findById(runId);
        if (!run) {
            throw new SchedulerError(`Scheduled job run '${runId}' not found`, 404, "RUN_NOT_FOUND");
        }
        const state = this.jobs.get(run.jobKey);
        if (!state) {
            throw new SchedulerError(`Scheduled job '${run.jobKey}' is not registered`, 404, "JOB_NOT_FOUND");
        }
        if (options?.tenantScopedOnly && !state.def.tenantScoped) {
            throw new SchedulerError("Forbidden: Platform-wide scheduled jobs require Super Admin permissions", 403, "SUPER_ADMIN_REQUIRED");
        }
        if (options?.expectedTenantId && run.tenantId !== options.expectedTenantId) {
            throw new SchedulerError("Forbidden: Cannot retry a scheduled job run belonging to another workspace", 403, "TENANT_MISMATCH");
        }
        if (run.status !== "dead_letter") {
            throw new SchedulerError(`Only 'dead_letter' runs can be retried (current status: '${run.status}')`, 400, "RUN_NOT_DEAD_LETTER");
        }
        return this.triggerJob(run.jobKey, {
            triggerType: "retry",
            tenantId: run.tenantId,
            retriedFromRunId: run.id,
            allowWhenPaused: true,
        });
    }
}
exports.ManagedScheduler = ManagedScheduler;
exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY = "payroll_autopilot_sweep";
/**
 * Registers the hourly Payroll AutoPilot 24h Window & Execution Sweep job on a ManagedScheduler
 * instance with single-flight lock protection and graceful error isolation.
 */
function registerPayrollAutopilotSweepJob(scheduler = exports.ManagedSchedulerService) {
    if (scheduler.hasJob(exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY))
        return;
    scheduler.registerJob({
        jobKey: exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY,
        name: "Payroll AutoPilot 24h Window & Execution Sweep",
        category: "payroll",
        description: "Hourly AutoPilot sweep across enabled tenants: arms 24h cancel safety window on runDayOfMonth with T-1 notification, and auto-finalizes expired uncancelled runs after variance & liquidity re-verification.",
        scheduleLabel: "Every 60 minutes",
        intervalMs: 60 * 60 * 1000,
        maxAttempts: 2,
        backoffBaseMs: 30_000,
        tenantScoped: false,
        handler: async (ctx) => {
            try {
                const mod = await Promise.resolve().then(() => __importStar(require("../payroll-phase3.service")));
                if (typeof mod?.PayrollPhase3Service?.runScheduledAutopilotSweep === "function") {
                    return await mod.PayrollPhase3Service.runScheduledAutopilotSweep(new Date(), {
                        tenantId: ctx.tenantId,
                    });
                }
                if (typeof mod?.runScheduledAutopilotSweep === "function") {
                    return await mod.runScheduledAutopilotSweep(new Date(), {
                        tenantId: ctx.tenantId,
                    });
                }
                return { skipped: true, reason: "handler_unavailable" };
            }
            catch (err) {
                const message = sanitizeErrorMessage(err);
                console.error(`[ManagedScheduler] ${exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY} isolated error: ${message}`);
                return { ok: false, isolatedError: message };
            }
        },
    });
}
exports.ManagedSchedulerService = new ManagedScheduler();
try {
    registerPayrollAutopilotSweepJob(exports.ManagedSchedulerService);
}
catch (err) {
    console.error(`[ManagedScheduler] Failed to auto-register ${exports.PAYROLL_AUTOPILOT_SWEEP_JOB_KEY}:`, sanitizeErrorMessage(err));
}
