"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollPhase3Service = exports.DEFAULT_FBP_COMPONENTS = exports.DEFAULT_AUTOPILOT_STATE = exports.DEFAULT_AUTOPILOT_CONFIG = exports.PayrollPhase3Error = exports.CANONICAL_FBP_CODES = exports.MAX_BANK_SPLITS = exports.IFSC_REGEX = void 0;
exports.getAutoPilotConfigAndState = getAutoPilotConfigAndState;
exports.updateAutoPilotConfig = updateAutoPilotConfig;
exports.evaluateAutoPilotRun = evaluateAutoPilotRun;
exports.cancelAutoPilotWindow = cancelAutoPilotWindow;
exports.runScheduledAutopilotSweep = runScheduledAutopilotSweep;
exports.deltaRecalcEmployeePayslip = deltaRecalcEmployeePayslip;
exports.listRunDeltas = listRunDeltas;
exports.getTenantFbpConfig = getTenantFbpConfig;
exports.updateTenantFbpConfig = updateTenantFbpConfig;
exports.computeEmployeeAnnualFbpEnvelope = computeEmployeeAnnualFbpEnvelope;
exports.getEmployeeFbpDashboard = getEmployeeFbpDashboard;
exports.saveEmployeeFbpDeclaration = saveEmployeeFbpDeclaration;
exports.submitEmployeeFbpClaim = submitEmployeeFbpClaim;
exports.listTenantFbpDeclarationsAndClaims = listTenantFbpDeclarationsAndClaims;
exports.reviewFbpClaim = reviewFbpClaim;
exports.getApprovedFbpClaimsForPeriod = getApprovedFbpClaimsForPeriod;
exports.markFbpClaimsPaidInPayroll = markFbpClaimsPaidInPayroll;
exports.maskBankAccountNumber = maskBankAccountNumber;
exports.validateBankSplits = validateBankSplits;
exports.toPublicBankSplit = toPublicBankSplit;
exports.computePaycheckSplitPreview = computePaycheckSplitPreview;
exports.getEmployeeBankSplits = getEmployeeBankSplits;
exports.saveEmployeeBankSplits = saveEmployeeBankSplits;
exports.getEmployeeBankSplitsForPayout = getEmployeeBankSplitsForPayout;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const tenant_context_1 = require("../context/tenant-context");
const prisma_1 = require("../prisma");
const crypto_config_1 = require("../lib/crypto-config");
const audit_service_1 = require("./audit.service");
const payroll_engine_service_1 = require("./payroll-engine.service");
const payroll_orchestrator_service_1 = require("./payroll-orchestrator.service");
const financial_year_1 = require("../utils/financial-year");
const SETTING_GROUP = "payroll_phase3";
const AUTOPILOT_CONFIG_KEY = "autopilot_config";
const AUTOPILOT_STATE_KEY = "autopilot_state";
const FBP_CONFIG_KEY = "fbp_config";
exports.IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
exports.MAX_BANK_SPLITS = 3;
exports.CANONICAL_FBP_CODES = new Set([
    "FUEL",
    "MEAL_VOUCHER",
    "LTA",
    "BOOKS_PERIODICALS",
    "TELECOM",
    "GADGET_ALLOWANCE",
]);
function resolvePhase3Db() {
    const ctx = typeof tenant_context_1.getTenantContext === "function" ? (0, tenant_context_1.getTenantContext)() : undefined;
    if (ctx?.db)
        return ctx.db;
    return prisma_1.rawPrisma || (0, tenant_context_1.getTenantDb)();
}
async function withSystemTenantContext(tenantId, fn) {
    if (typeof tenant_context_1.runWithTenantContext === "function") {
        const ctx = {
            tenantId,
            userId: "system-autopilot",
            roles: ["payroll_admin", "finance_admin"],
            status: "ACTIVE",
            tenancyStrategy: "SHARED_SCHEMA",
            db: prisma_1.rawPrisma,
        };
        return (0, tenant_context_1.runWithTenantContext)(ctx, fn);
    }
    return fn();
}
function encryptSettlementAccountNumber(rawAccount) {
    const clean = String(rawAccount || "").trim().replace(/\s+/g, "");
    if (!clean)
        return "";
    const { active } = (0, crypto_config_1.getSettingsEncryptionKeys)();
    const iv = crypto_1.default.randomBytes(12);
    const cipher = crypto_1.default.createCipheriv("aes-256-gcm", active, iv);
    const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}
function decryptSettlementAccountNumber(payload) {
    if (!payload || typeof payload !== "string")
        return null;
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1")
        return null;
    const [, ivHex, tagHex, dataHex] = parts;
    if (!ivHex || !tagHex || !dataHex)
        return null;
    let keys;
    try {
        const { active, legacy } = (0, crypto_config_1.getSettingsEncryptionKeys)();
        keys = [active, ...legacy];
    }
    catch {
        return null;
    }
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");
    const ciphertext = Buffer.from(dataHex, "hex");
    for (const key of keys) {
        try {
            const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", key, iv);
            decipher.setAuthTag(authTag);
            const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
            if (decrypted)
                return decrypted;
        }
        catch {
            // Try next key in rotation ring
        }
    }
    return null;
}
class PayrollPhase3Error extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, code, message, details) {
        super(message);
        this.name = "PayrollPhase3Error";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }
}
exports.PayrollPhase3Error = PayrollPhase3Error;
function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}
// =========================================================================
// SHARED TENANT SETTING HELPERS (ZERO schema.prisma edits)
// =========================================================================
async function readTenantSettingJson(db, tenantId, key) {
    if (!db?.setting?.findFirst)
        return null;
    const row = await db.setting.findFirst({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: SETTING_GROUP,
            key,
        },
    });
    if (!row || row.valueJson === null || row.valueJson === undefined)
        return null;
    return row.valueJson;
}
async function writeTenantSettingJson(db, tenantId, key, valueJson, updatedBy) {
    if (!db?.setting?.upsert)
        return valueJson;
    await db.setting.upsert({
        where: {
            scope_scopeId_key: {
                scope: "TENANT",
                scopeId: tenantId,
                key,
            },
        },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: SETTING_GROUP,
            key,
            valueJson: valueJson,
            valueType: "json",
            updatedBy: updatedBy || null,
        },
        update: {
            group: SETTING_GROUP,
            valueJson: valueJson,
            valueType: "json",
            updatedBy: updatedBy || null,
        },
    });
    return valueJson;
}
exports.DEFAULT_AUTOPILOT_CONFIG = {
    enabled: false,
    runDayOfMonth: 25,
    maxVariancePct: 5,
    requirePositiveLiquidity: true,
    cancelWindowHours: 24,
    notifyEmails: [],
    autoPublishPayslips: true,
};
exports.DEFAULT_AUTOPILOT_STATE = {
    status: "IDLE",
    runId: null,
    periodMonth: null,
    periodYear: null,
    eligible: false,
    variancePct: 0,
    signedVariancePct: 0,
    hasBaseline: false,
    baselineRunId: null,
    baselineTotalNet: 0,
    currentTotalNet: 0,
    availableLiquidity: 0,
    requiredDisbursement: 0,
    liquidityOk: false,
    blockers: [],
    evaluatedAt: null,
    scheduledDisbursementAt: null,
    cancelWindowEndsAt: null,
    cancelWindowHours: 24,
    tMinus1NotifiedAt: null,
    autopilotExecutedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
};
function sanitizeEmails(raw) {
    if (!Array.isArray(raw))
        return [];
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const seen = new Set();
    const out = [];
    for (const item of raw) {
        const clean = String(item || "").trim().toLowerCase();
        if (clean && emailRe.test(clean) && !seen.has(clean)) {
            seen.add(clean);
            out.push(clean);
        }
        if (out.length >= 20)
            break;
    }
    return out;
}
async function getAutoPilotConfigAndState(tenantId) {
    const db = (0, tenant_context_1.getTenantDb)();
    const [storedCfg, storedState] = await Promise.all([
        readTenantSettingJson(db, tenantId, AUTOPILOT_CONFIG_KEY),
        readTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY),
    ]);
    const config = {
        ...exports.DEFAULT_AUTOPILOT_CONFIG,
        ...(storedCfg || {}),
        notifyEmails: Array.isArray(storedCfg?.notifyEmails) ? storedCfg.notifyEmails : [],
    };
    const state = {
        ...exports.DEFAULT_AUTOPILOT_STATE,
        ...(storedState || {}),
        blockers: Array.isArray(storedState?.blockers) ? storedState.blockers : [],
    };
    let remainingWindowSeconds = 0;
    let windowActive = false;
    if (state.status === "SCHEDULED_24H_WINDOW" && state.cancelWindowEndsAt) {
        const diffMs = new Date(state.cancelWindowEndsAt).getTime() - Date.now();
        if (diffMs > 0) {
            remainingWindowSeconds = Math.ceil(diffMs / 1000);
            windowActive = true;
        }
    }
    return { config, state, windowActive, remainingWindowSeconds };
}
async function updateAutoPilotConfig(tenantId, payload, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const current = await getAutoPilotConfigAndState(tenantId);
    const runDayOfMonth = payload.runDayOfMonth !== undefined ? Math.floor(Number(payload.runDayOfMonth)) : current.config.runDayOfMonth;
    if (!Number.isFinite(runDayOfMonth) || runDayOfMonth < 1 || runDayOfMonth > 28) {
        throw new PayrollPhase3Error(400, "INVALID_RUN_DAY", "runDayOfMonth must be an integer between 1 and 28.");
    }
    const maxVariancePct = payload.maxVariancePct !== undefined ? Number(payload.maxVariancePct) : current.config.maxVariancePct;
    if (!Number.isFinite(maxVariancePct) || maxVariancePct < 0 || maxVariancePct > 100) {
        throw new PayrollPhase3Error(400, "INVALID_MAX_VARIANCE", "maxVariancePct must be between 0 and 100.");
    }
    const cancelWindowHours = payload.cancelWindowHours !== undefined ? Number(payload.cancelWindowHours) : current.config.cancelWindowHours;
    if (!Number.isFinite(cancelWindowHours) || cancelWindowHours < 1 || cancelWindowHours > 72) {
        throw new PayrollPhase3Error(400, "INVALID_CANCEL_WINDOW", "cancelWindowHours must be between 1 and 72 hours.");
    }
    const nextConfig = {
        enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : current.config.enabled,
        runDayOfMonth,
        maxVariancePct: round2(maxVariancePct),
        requirePositiveLiquidity: payload.requirePositiveLiquidity !== undefined
            ? Boolean(payload.requirePositiveLiquidity)
            : current.config.requirePositiveLiquidity,
        cancelWindowHours: round2(cancelWindowHours),
        notifyEmails: payload.notifyEmails !== undefined ? sanitizeEmails(payload.notifyEmails) : current.config.notifyEmails,
        autoPublishPayslips: payload.autoPublishPayslips !== undefined
            ? Boolean(payload.autoPublishPayslips)
            : current.config.autoPublishPayslips,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.actorEmail || actor.actorId || "system",
    };
    await writeTenantSettingJson(db, tenantId, AUTOPILOT_CONFIG_KEY, nextConfig, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "AUTOPILOT_CONFIG_UPDATED",
        entityType: "PayrollAutoPilotConfig",
        entityId: tenantId,
        details: nextConfig,
    }).catch(() => { });
    return { config: nextConfig, state: current.state };
}
async function evaluateAutoPilotRun(tenantId, params, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const { config } = await getAutoPilotConfigAndState(tenantId);
    const now = params.now instanceof Date && !Number.isNaN(params.now.getTime()) ? params.now : new Date();
    let targetRun = null;
    if (params.runId) {
        targetRun = await db.payrollRun.findFirst({
            where: { id: params.runId, tenantId },
        });
    }
    else if (params.periodMonth && params.periodYear) {
        const runs = await db.payrollRun.findMany({
            where: {
                tenantId,
                periodMonth: Number(params.periodMonth),
                periodYear: Number(params.periodYear),
            },
            orderBy: { createdAt: "desc" },
        });
        targetRun = runs.find((r) => !Boolean(r.varianceSummary?.meta?.isCancelled)) || null;
    }
    else {
        const runs = await db.payrollRun.findMany({
            where: { tenantId },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        });
        targetRun =
            runs.find((r) => !Boolean(r.varianceSummary?.meta?.isCancelled) && !r.isPublished && r.status !== "paid") ||
                runs.find((r) => !Boolean(r.varianceSummary?.meta?.isCancelled)) ||
                null;
    }
    if (!targetRun) {
        throw new PayrollPhase3Error(404, "PAYROLL_RUN_NOT_FOUND", "Target payroll run not found for AutoPilot evaluation.");
    }
    // Resolve target net pay & statutory payout requirement
    const targetPayslips = db.payslip?.findMany
        ? await db.payslip.findMany({ where: { tenantId, payrollRunId: targetRun.id } }).catch(() => [])
        : [];
    const payslipsNetSum = round2(targetPayslips.reduce((s, p) => s + Number(p.netSalary || 0), 0));
    const currentTotalNet = round2(Number(targetRun.totalNet || 0) > 0 ? Number(targetRun.totalNet) : payslipsNetSum);
    const employeeCount = Number(targetRun.employeeCount || targetPayslips.length || 0);
    // Resolve baseline: latest completed/published run prior to / other than targetRun with net > 0
    const candidateBaselines = await db.payrollRun.findMany({
        where: {
            tenantId,
            id: { not: targetRun.id },
            OR: [{ isPublished: true }, { status: { in: ["completed", "paid"] } }],
        },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
    });
    const baselineRun = candidateBaselines.find((r) => !Boolean(r.varianceSummary?.meta?.isCancelled) && Number(r.totalNet || 0) > 0) || null;
    const baselineTotalNet = baselineRun ? round2(Number(baselineRun.totalNet || 0)) : 0;
    const hasBaseline = Boolean(baselineRun && baselineTotalNet > 0);
    const signedVariancePct = hasBaseline
        ? round2(((currentTotalNet - baselineTotalNet) / baselineTotalNet) * 100)
        : 0;
    const variancePct = Math.abs(signedVariancePct);
    // Evaluate treasury liquidity across connected company bank accounts
    const bankAccounts = db.companyBankAccount?.findMany
        ? await db.companyBankAccount.findMany({ where: { tenantId } }).catch(() => [])
        : [];
    const activeAccounts = bankAccounts.filter((acct) => String(acct.status || "connected").toLowerCase() !== "disconnected");
    const payrollAccounts = activeAccounts.filter((acct) => ["payroll", "operating"].includes(String(acct.purpose || "payroll").toLowerCase()));
    const liquidityPool = payrollAccounts.length > 0 ? payrollAccounts : activeAccounts;
    const availableLiquidity = round2(liquidityPool.reduce((s, a) => s + Math.max(0, Number(a.balance || 0)), 0));
    const requiredDisbursement = currentTotalNet;
    const liquidityOk = config.requirePositiveLiquidity
        ? availableLiquidity > 0 && availableLiquidity >= requiredDisbursement
        : true;
    const blockers = [];
    if (!config.enabled) {
        blockers.push("AutoPilot is disabled. Enable AutoPilot in Payroll Settings to schedule zero-touch runs.");
    }
    if (targetRun.isPublished || targetRun.status === "paid") {
        blockers.push("Target payroll run is already published or paid.");
    }
    if (currentTotalNet <= 0 || employeeCount <= 0) {
        blockers.push("Target payroll run has zero calculated net pay or zero eligible employees.");
    }
    if (hasBaseline && variancePct > config.maxVariancePct) {
        blockers.push(`Net payroll variance (${variancePct}% vs baseline ₹${baselineTotalNet.toLocaleString("en-IN")}) exceeds maxVariancePct threshold (${config.maxVariancePct}%).`);
    }
    if (config.requirePositiveLiquidity && !liquidityOk) {
        blockers.push(`Treasury liquidity insufficient: ₹${availableLiquidity.toLocaleString("en-IN")} available vs ₹${requiredDisbursement.toLocaleString("en-IN")} required.`);
    }
    const eligible = blockers.length === 0;
    const cancelWindowHours = Number(config.cancelWindowHours || 24);
    const scheduledDisbursementAt = eligible
        ? new Date(now.getTime() + cancelWindowHours * 3600_000).toISOString()
        : null;
    const cancelWindowEndsAt = scheduledDisbursementAt;
    const status = eligible ? "SCHEDULED_24H_WINDOW" : "BLOCKED";
    const nextState = {
        status,
        runId: targetRun.id,
        periodMonth: Number(targetRun.periodMonth),
        periodYear: Number(targetRun.periodYear),
        eligible,
        variancePct,
        signedVariancePct,
        hasBaseline,
        baselineRunId: baselineRun?.id || null,
        baselineTotalNet,
        currentTotalNet,
        availableLiquidity,
        requiredDisbursement,
        liquidityOk,
        blockers,
        evaluatedAt: now.toISOString(),
        scheduledDisbursementAt,
        cancelWindowEndsAt,
        cancelWindowHours,
        cancelledAt: null,
        cancelledBy: null,
        cancelReason: null,
    };
    if (!params.dryRun) {
        await writeTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY, nextState, actor.actorId);
        const existingVs = targetRun.varianceSummary && typeof targetRun.varianceSummary === "object" && !Array.isArray(targetRun.varianceSummary)
            ? targetRun.varianceSummary
            : {};
        await db.payrollRun
            .update({
            where: { id: targetRun.id },
            data: {
                autopilotEnabled: eligible,
                varianceSummary: {
                    ...existingVs,
                    autopilotWindow: nextState,
                },
            },
        })
            .catch(() => { });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: actor.actorId,
            actorEmail: actor.actorEmail,
            action: eligible ? "AUTOPILOT_SCHEDULED_24H_WINDOW" : "AUTOPILOT_EVALUATION_BLOCKED",
            entityType: "PayrollRun",
            entityId: targetRun.id,
            details: {
                status,
                eligible,
                variancePct,
                maxVariancePct: config.maxVariancePct,
                liquidityOk,
                availableLiquidity,
                requiredDisbursement,
                blockers,
                scheduledDisbursementAt,
                cancelWindowEndsAt,
            },
        }).catch(() => { });
    }
    return {
        status,
        eligible,
        variancePct,
        signedVariancePct,
        maxVariancePct: config.maxVariancePct,
        hasBaseline,
        baselineRunId: baselineRun?.id || null,
        baselineTotalNet,
        currentTotalNet,
        liquidityOk,
        availableLiquidity,
        requiredDisbursement,
        blockers,
        scheduledDisbursementAt,
        cancelWindowEndsAt,
        cancelWindowHours,
        runId: targetRun.id,
        state: nextState,
    };
}
async function cancelAutoPilotWindow(tenantId, params, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const { state } = await getAutoPilotConfigAndState(tenantId);
    const now = params.now instanceof Date && !Number.isNaN(params.now.getTime()) ? params.now : new Date();
    if (state.status !== "SCHEDULED_24H_WINDOW") {
        throw new PayrollPhase3Error(409, "NO_ACTIVE_AUTOPILOT_WINDOW", `AutoPilot is not in SCHEDULED_24H_WINDOW state (current state: ${state.status}).`);
    }
    if (state.cancelWindowEndsAt && now.getTime() > new Date(state.cancelWindowEndsAt).getTime()) {
        throw new PayrollPhase3Error(409, "CANCEL_WINDOW_EXPIRED", "The 24-hour AutoPilot cancel safety window has already expired.");
    }
    const targetRunId = params.runId || state.runId;
    if (params.runId && state.runId && params.runId !== state.runId) {
        throw new PayrollPhase3Error(409, "AUTOPILOT_RUN_MISMATCH", `Scheduled AutoPilot window belongs to run ${state.runId}, not ${params.runId}.`);
    }
    const reason = String(params.reason || "Immediate HR/Admin halt during 24-hour safety window").trim();
    const cancelledState = {
        ...state,
        status: "CANCELLED_TO_MANUAL",
        eligible: false,
        scheduledDisbursementAt: null,
        cancelWindowEndsAt: null,
        cancelledAt: now.toISOString(),
        cancelledBy: actor.actorEmail || actor.actorId || "hr_admin",
        cancelReason: reason,
    };
    await writeTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY, cancelledState, actor.actorId);
    if (targetRunId) {
        const run = await db.payrollRun.findFirst({ where: { id: targetRunId, tenantId } });
        if (run) {
            const existingVs = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
                ? run.varianceSummary
                : {};
            const nextApprovalStatus = !run.isPublished && run.status !== "paid" ? "manual_review" : run.approvalStatus;
            await db.payrollRun
                .update({
                where: { id: run.id },
                data: {
                    autopilotEnabled: false,
                    approvalStatus: nextApprovalStatus,
                    varianceSummary: {
                        ...existingVs,
                        autopilotWindow: cancelledState,
                    },
                },
            })
                .catch(() => { });
        }
    }
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "AUTOPILOT_CANCELLED_24H_WINDOW",
        entityType: "PayrollRun",
        entityId: targetRunId || tenantId,
        details: {
            previousScheduledAt: state.scheduledDisbursementAt,
            cancelledAt: cancelledState.cancelledAt,
            reason,
            revertedTo: "manual_review",
        },
    }).catch(() => { });
    return {
        cancelled: true,
        status: cancelledState.status,
        runId: targetRunId,
        revertedTo: "manual_review",
        state: cancelledState,
    };
}
/**
 * Scheduled AutoPilot Payroll Sweep (invoked hourly by ManagedScheduler `payroll_autopilot_sweep`).
 * Iterates all tenants with `autopilot.enabled === true`:
 * 1. On `runDayOfMonth`, automatically evaluates the current period's regular run against variance &
 *    treasury liquidity -> if clean, arms `SCHEDULED_24H_WINDOW` and logs/sends T-1 notification.
 * 2. For any run already in `SCHEDULED_24H_WINDOW` whose `cancelWindowEndsAt <= now` and NOT cancelled,
 *    re-verifies variance & liquidity (halting immediately if liquidity dropped or variance spiked)
 *    and automatically finalizes/publishes the run cleanly.
 */
async function runScheduledAutopilotSweep(now, options) {
    const sweepNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const sweepIso = sweepNow.toISOString();
    const result = {
        sweptAt: sweepIso,
        enabledTenantCount: 0,
        armed: [],
        executed: [],
        halted: [],
        blocked: [],
        waiting: [],
        skipped: [],
        errors: [],
    };
    const rootDb = resolvePhase3Db();
    if (!rootDb?.setting?.findMany) {
        return result;
    }
    let configRows = [];
    try {
        configRows = await rootDb.setting.findMany({
            where: {
                scope: "TENANT",
                group: SETTING_GROUP,
                key: AUTOPILOT_CONFIG_KEY,
                ...(options?.tenantId ? { scopeId: options.tenantId } : {}),
            },
        });
    }
    catch (err) {
        result.errors.push({
            tenantId: options?.tenantId || "global",
            error: err?.message || "Failed to query autopilot_config settings",
        });
        return result;
    }
    const enabledTenants = [];
    for (const row of configRows || []) {
        const tenantId = String(row?.scopeId || "").trim();
        const val = row?.valueJson;
        if (tenantId && val && val.enabled === true) {
            enabledTenants.push({ tenantId, config: val });
        }
    }
    result.enabledTenantCount = enabledTenants.length;
    const systemActor = { actorId: "system-autopilot", actorEmail: "autopilot@system" };
    for (const entry of enabledTenants) {
        const { tenantId } = entry;
        try {
            await withSystemTenantContext(tenantId, async () => {
                const db = resolvePhase3Db();
                const { config, state } = await getAutoPilotConfigAndState(tenantId);
                if (!config.enabled) {
                    result.skipped.push({ tenantId, reason: "AUTOPILOT_DISABLED" });
                    return;
                }
                // ------------------------------------------------------------------
                // PHASE B: Execute any armed run whose 24h cancel window has expired
                // ------------------------------------------------------------------
                if (state.status === "SCHEDULED_24H_WINDOW") {
                    if (state.cancelledAt) {
                        result.skipped.push({ tenantId, reason: "CANCELLED_TO_MANUAL" });
                        return;
                    }
                    if (!state.runId) {
                        result.skipped.push({ tenantId, reason: "MISSING_RUN_ID" });
                        return;
                    }
                    const armedRun = await db.payrollRun.findFirst({
                        where: { id: state.runId, tenantId },
                    });
                    if (!armedRun) {
                        result.skipped.push({ tenantId, reason: "ARMED_RUN_NOT_FOUND" });
                        return;
                    }
                    const existingVs = armedRun.varianceSummary &&
                        typeof armedRun.varianceSummary === "object" &&
                        !Array.isArray(armedRun.varianceSummary)
                        ? armedRun.varianceSummary
                        : {};
                    if (Boolean(existingVs?.meta?.isCancelled) ||
                        existingVs?.autopilotWindow?.status === "CANCELLED_TO_MANUAL" ||
                        armedRun.autopilotEnabled === false) {
                        result.skipped.push({ tenantId, reason: "CANCELLED_TO_MANUAL" });
                        return;
                    }
                    if (armedRun.isPublished || armedRun.status === "paid" || armedRun.approvalStatus === "CLOSED") {
                        result.skipped.push({ tenantId, reason: "ALREADY_FINALIZED" });
                        return;
                    }
                    const windowEndsMs = state.cancelWindowEndsAt
                        ? new Date(state.cancelWindowEndsAt).getTime()
                        : NaN;
                    if (!Number.isFinite(windowEndsMs) || windowEndsMs > sweepNow.getTime()) {
                        result.waiting.push({
                            tenantId,
                            runId: armedRun.id,
                            cancelWindowEndsAt: state.cancelWindowEndsAt,
                        });
                        return;
                    }
                    // Re-verify liquidity & variance right before automated execution!
                    const recheck = await evaluateAutoPilotRun(tenantId, { runId: armedRun.id, dryRun: true, now: sweepNow }, systemActor);
                    if (!recheck.eligible) {
                        const haltedState = {
                            ...state,
                            status: "BLOCKED",
                            eligible: false,
                            variancePct: recheck.variancePct,
                            signedVariancePct: recheck.signedVariancePct,
                            currentTotalNet: recheck.currentTotalNet,
                            availableLiquidity: recheck.availableLiquidity,
                            requiredDisbursement: recheck.requiredDisbursement,
                            liquidityOk: recheck.liquidityOk,
                            blockers: recheck.blockers,
                            evaluatedAt: sweepIso,
                            scheduledDisbursementAt: null,
                            cancelWindowEndsAt: null,
                        };
                        await writeTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY, haltedState, systemActor.actorId);
                        await db.payrollRun
                            .update({
                            where: { id: armedRun.id },
                            data: {
                                autopilotEnabled: false,
                                approvalStatus: "manual_review",
                                varianceSummary: {
                                    ...existingVs,
                                    autopilotWindow: haltedState,
                                    autopilotHaltedAt: sweepIso,
                                },
                            },
                        })
                            .catch(() => { });
                        await audit_service_1.AuditService.log({
                            tenantId,
                            actorId: systemActor.actorId,
                            actorEmail: systemActor.actorEmail,
                            action: "AUTOPILOT_EXECUTION_HALTED",
                            entityType: "PayrollRun",
                            entityId: armedRun.id,
                            details: {
                                reason: "Safety verification failed after 24h window expiration",
                                variancePct: recheck.variancePct,
                                maxVariancePct: config.maxVariancePct,
                                availableLiquidity: recheck.availableLiquidity,
                                requiredDisbursement: recheck.requiredDisbursement,
                                liquidityOk: recheck.liquidityOk,
                                blockers: recheck.blockers,
                                haltedAt: sweepIso,
                            },
                        }).catch(() => { });
                        result.halted.push({
                            tenantId,
                            runId: armedRun.id,
                            blockers: recheck.blockers,
                        });
                        return;
                    }
                    // Clean! Automatically finalize & publish the payroll run
                    const runPayslips = db.payslip?.findMany
                        ? await db.payslip.findMany({ where: { tenantId, payrollRunId: armedRun.id } }).catch(() => [])
                        : [];
                    if (config.autoPublishPayslips !== false && db.payslip?.updateMany) {
                        await db.payslip
                            .updateMany({
                            where: { payrollRunId: armedRun.id, tenantId },
                            data: {
                                status: "published",
                                isPublished: true,
                                publishedAt: sweepNow,
                            },
                        })
                            .catch(() => { });
                    }
                    // Mark approved FBP claims included in this run as paid_in_payroll
                    const fbpClaimIds = [];
                    const ewaIds = [];
                    const expenseClaimIds = [];
                    for (const slip of runPayslips) {
                        const bd = slip?.breakdown;
                        if (Array.isArray(bd?.fbpClaimIds))
                            fbpClaimIds.push(...bd.fbpClaimIds);
                        if (Array.isArray(bd?.ewaDrawdownIds))
                            ewaIds.push(...bd.ewaDrawdownIds);
                        if (Array.isArray(bd?.claimIds))
                            expenseClaimIds.push(...bd.claimIds);
                    }
                    let fbpClaimsMarkedPaid = 0;
                    if (fbpClaimIds.length > 0) {
                        const paidFbp = await markFbpClaimsPaidInPayroll(tenantId, {
                            claimIds: Array.from(new Set(fbpClaimIds)),
                            payrollRunId: armedRun.id,
                            periodMonth: Number(armedRun.periodMonth),
                            periodYear: Number(armedRun.periodYear),
                            actorId: systemActor.actorId,
                            actorEmail: systemActor.actorEmail,
                        }).catch(() => ({ updatedCount: 0, paidClaimIds: [] }));
                        fbpClaimsMarkedPaid = paidFbp.updatedCount;
                    }
                    if (ewaIds.length > 0 && db.ewaDrawdownRequest?.updateMany) {
                        await db.ewaDrawdownRequest
                            .updateMany({
                            where: { id: { in: Array.from(new Set(ewaIds)) }, tenantId, recoveredAt: null },
                            data: { recoveredAt: sweepNow, status: "recovered_in_payroll" },
                        })
                            .catch(() => { });
                    }
                    if (expenseClaimIds.length > 0 && db.expenseClaim?.updateMany) {
                        await db.expenseClaim
                            .updateMany({
                            where: { id: { in: Array.from(new Set(expenseClaimIds)) } },
                            data: {
                                status: "reimbursed",
                                payrollRunId: armedRun.id,
                                payrollMonth: `${armedRun.periodYear}-${String(armedRun.periodMonth).padStart(2, "0")}`,
                                reimbursedAt: sweepNow,
                            },
                        })
                            .catch(() => { });
                    }
                    const executedState = {
                        ...state,
                        status: "DISBURSED",
                        eligible: true,
                        variancePct: recheck.variancePct,
                        signedVariancePct: recheck.signedVariancePct,
                        currentTotalNet: recheck.currentTotalNet,
                        availableLiquidity: recheck.availableLiquidity,
                        requiredDisbursement: recheck.requiredDisbursement,
                        liquidityOk: true,
                        blockers: [],
                        evaluatedAt: sweepIso,
                        autopilotExecutedAt: sweepIso,
                    };
                    await writeTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY, executedState, systemActor.actorId);
                    await db.payrollRun.update({
                        where: { id: armedRun.id },
                        data: {
                            status: "completed",
                            approvalStatus: "CLOSED",
                            isPublished: config.autoPublishPayslips !== false,
                            publishedAt: config.autoPublishPayslips !== false ? sweepNow : armedRun.publishedAt,
                            publishedBy: systemActor.actorEmail,
                            processedAt: sweepNow,
                            autopilotEnabled: true,
                            varianceSummary: {
                                ...existingVs,
                                autopilotWindow: executedState,
                                autopilotExecutedAt: sweepIso,
                            },
                        },
                    });
                    await audit_service_1.AuditService.log({
                        tenantId,
                        actorId: systemActor.actorId,
                        actorEmail: systemActor.actorEmail,
                        action: "AUTOPILOT_PAYROLL_EXECUTED",
                        entityType: "PayrollRun",
                        entityId: armedRun.id,
                        details: {
                            periodMonth: Number(armedRun.periodMonth),
                            periodYear: Number(armedRun.periodYear),
                            autopilotExecutedAt: sweepIso,
                            totalNet: recheck.currentTotalNet,
                            variancePct: recheck.variancePct,
                            availableLiquidity: recheck.availableLiquidity,
                            autoPublishPayslips: config.autoPublishPayslips !== false,
                            fbpClaimsMarkedPaid,
                            notifyEmails: config.notifyEmails,
                        },
                    }).catch(() => { });
                    result.executed.push({
                        tenantId,
                        runId: armedRun.id,
                        periodMonth: Number(armedRun.periodMonth),
                        periodYear: Number(armedRun.periodYear),
                        autopilotExecutedAt: sweepIso,
                        totalNet: recheck.currentTotalNet,
                        fbpClaimsMarkedPaid,
                    });
                    return;
                }
                // ------------------------------------------------------------------
                // PHASE A: On runDayOfMonth, evaluate & arm 24h cancel safety window
                // ------------------------------------------------------------------
                const currentDay = sweepNow.getUTCDate();
                const currentMonth = sweepNow.getUTCMonth() + 1;
                const currentYear = sweepNow.getUTCFullYear();
                if (currentDay !== config.runDayOfMonth) {
                    result.skipped.push({
                        tenantId,
                        reason: `NOT_RUN_DAY (today=${currentDay}, runDayOfMonth=${config.runDayOfMonth})`,
                    });
                    return;
                }
                // Never re-arm a period that HR explicitly cancelled to manual or already disbursed
                if (state.periodMonth === currentMonth &&
                    state.periodYear === currentYear &&
                    (state.status === "CANCELLED_TO_MANUAL" || state.status === "DISBURSED")) {
                    result.skipped.push({ tenantId, reason: state.status });
                    return;
                }
                const periodRuns = await db.payrollRun.findMany({
                    where: {
                        tenantId,
                        periodMonth: currentMonth,
                        periodYear: currentYear,
                    },
                    orderBy: { createdAt: "desc" },
                });
                const targetRun = periodRuns.find((r) => {
                    const vs = r?.varianceSummary;
                    const isCancelled = Boolean(vs?.meta?.isCancelled);
                    const isRegular = !r.runType || r.runType === "regular";
                    return !isCancelled && isRegular && !r.isPublished && r.status !== "paid";
                }) || null;
                if (!targetRun) {
                    result.skipped.push({ tenantId, reason: "NO_ELIGIBLE_REGULAR_RUN" });
                    return;
                }
                const targetVs = targetRun.varianceSummary &&
                    typeof targetRun.varianceSummary === "object" &&
                    !Array.isArray(targetRun.varianceSummary)
                    ? targetRun.varianceSummary
                    : {};
                if (targetVs?.autopilotWindow?.status === "CANCELLED_TO_MANUAL") {
                    result.skipped.push({ tenantId, reason: "CANCELLED_TO_MANUAL" });
                    return;
                }
                const evalRes = await evaluateAutoPilotRun(tenantId, { runId: targetRun.id, dryRun: false, now: sweepNow }, systemActor);
                if (evalRes.eligible && evalRes.status === "SCHEDULED_24H_WINDOW") {
                    const notifiedState = {
                        ...evalRes.state,
                        tMinus1NotifiedAt: sweepIso,
                    };
                    await writeTenantSettingJson(db, tenantId, AUTOPILOT_STATE_KEY, notifiedState, systemActor.actorId);
                    await db.payrollRun
                        .update({
                        where: { id: targetRun.id },
                        data: {
                            autopilotEnabled: true,
                            varianceSummary: {
                                ...targetVs,
                                autopilotWindow: notifiedState,
                            },
                        },
                    })
                        .catch(() => { });
                    await audit_service_1.AuditService.log({
                        tenantId,
                        actorId: systemActor.actorId,
                        actorEmail: systemActor.actorEmail,
                        action: "AUTOPILOT_T_MINUS_1_NOTIFICATION_SENT",
                        entityType: "PayrollRun",
                        entityId: targetRun.id,
                        details: {
                            periodMonth: currentMonth,
                            periodYear: currentYear,
                            notifyEmails: config.notifyEmails,
                            cancelWindowHours: evalRes.cancelWindowHours,
                            cancelWindowEndsAt: evalRes.cancelWindowEndsAt,
                            currentTotalNet: evalRes.currentTotalNet,
                            variancePct: evalRes.variancePct,
                            availableLiquidity: evalRes.availableLiquidity,
                            message: `T-1 AutoPilot notice: Payroll run ${targetRun.id} (${currentMonth}/${currentYear}) armed for automatic execution at ${evalRes.cancelWindowEndsAt}.`,
                        },
                    }).catch(() => { });
                    result.armed.push({
                        tenantId,
                        runId: targetRun.id,
                        periodMonth: currentMonth,
                        periodYear: currentYear,
                        cancelWindowEndsAt: evalRes.cancelWindowEndsAt,
                        notifyEmails: config.notifyEmails,
                    });
                }
                else {
                    result.blocked.push({
                        tenantId,
                        runId: targetRun.id,
                        blockers: evalRes.blockers,
                    });
                }
            });
        }
        catch (err) {
            result.errors.push({
                tenantId,
                error: err?.message || String(err),
            });
        }
    }
    return result;
}
function deltaLogKey(runId) {
    return `delta_log_${runId}`;
}
function extractPayslipMetrics(ps, defaultWorkingDays) {
    const bd = ps?.breakdown && typeof ps.breakdown === "object" && !Array.isArray(ps.breakdown)
        ? { ...ps.breakdown }
        : {};
    const earningsArr = Array.isArray(bd.earnings)
        ? bd.earnings.map((e) => ({
            code: String(e?.code || ""),
            name: String(e?.name || e?.code || "Allowance"),
            amount: round2(Number(e?.amount || 0)),
        }))
        : [];
    const deductionsArr = Array.isArray(bd.deductions)
        ? bd.deductions.map((d) => ({
            code: String(d?.code || ""),
            name: String(d?.name || d?.code || "Deduction"),
            amount: round2(Number(d?.amount || 0)),
        }))
        : [];
    const att = bd.attendance && typeof bd.attendance === "object" ? bd.attendance : {};
    const es = bd.employerStatutory && typeof bd.employerStatutory === "object" ? bd.employerStatutory : {};
    const findDed = (codes, fallback) => {
        const sum = deductionsArr
            .filter((d) => codes.includes(d.code.toUpperCase()))
            .reduce((s, d) => s + d.amount, 0);
        return sum > 0 ? round2(sum) : round2(fallback);
    };
    const grossSalary = round2(Number(ps?.grossSalary ?? bd.grossPay ?? 0));
    const deductions = round2(Number(ps?.deductions ?? bd.totalDeductions ?? 0));
    const netSalary = round2(Number(ps?.netSalary ?? bd.netPay ?? Math.max(0, grossSalary - deductions)));
    const basicSalary = round2(Number(bd.basicSalary ?? grossSalary * 0.5));
    const workingDays = Math.max(1, Number(att.workingDays ?? bd.totalWorkingDays ?? defaultWorkingDays));
    const lopDays = Math.max(0, Number(att.lopDays ?? bd.lossOfPayDays ?? 0));
    const overtimeHours = Math.max(0, Number(att.overtimeHours ?? 0));
    const pf = findDed(["PF", "EPF", "PF_EE"], Number(es.epfEmployee ?? 0));
    const esi = findDed(["ESI", "ESIC", "ESI_EE"], Number(es.esicEmployee ?? 0));
    const pt = findDed(["PT", "PROF_TAX"], Number(es.professionalTax ?? 0));
    const tds = findDed(["TDS", "IT"], Number(es.incomeTax ?? 0));
    return {
        metrics: {
            basicSalary,
            grossSalary,
            deductions,
            netSalary,
            pf,
            esi,
            pt,
            tds,
            lopDays,
            workingDays,
            overtimeHours,
        },
        bd,
        earningsArr,
        deductionsArr,
    };
}
async function deltaRecalcEmployeePayslip(tenantId, runId, input, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const employeeId = String(input.employeeId || "").trim();
    if (!employeeId) {
        throw new PayrollPhase3Error(400, "EMPLOYEE_ID_REQUIRED", "employeeId is required for delta recalculation.");
    }
    const overrides = input.overrides || {};
    const hasAnyOverride = overrides.lopDays !== undefined ||
        (overrides.lopDaysDelta !== undefined && Number(overrides.lopDaysDelta) !== 0) ||
        (overrides.variableBonus !== undefined && Number(overrides.variableBonus) !== 0) ||
        (overrides.reimbursementDelta !== undefined && Number(overrides.reimbursementDelta) !== 0) ||
        (overrides.customDeductionDelta !== undefined && Number(overrides.customDeductionDelta) !== 0) ||
        (overrides.overtimeHoursDelta !== undefined && Number(overrides.overtimeHoursDelta) !== 0);
    if (!hasAnyOverride) {
        throw new PayrollPhase3Error(400, "DELTA_OVERRIDE_REQUIRED", "Provide at least one non-zero adjustment (lopDaysDelta, lopDays, variableBonus, reimbursementDelta, customDeductionDelta, or overtimeHoursDelta).");
    }
    const run = await db.payrollRun.findFirst({ where: { id: runId, tenantId } });
    if (!run) {
        throw new PayrollPhase3Error(404, "PAYROLL_RUN_NOT_FOUND", "Payroll run not found.");
    }
    const allRunPayslips = await db.payslip.findMany({
        where: { tenantId, payrollRunId: run.id },
        include: {
            employee: {
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    state: true,
                    workStateCode: true,
                    taxRegime: true,
                    pfEligible: true,
                    esiEligible: true,
                    ptEligible: true,
                    tdsEligible: true,
                },
            },
        },
    });
    const targetPayslip = allRunPayslips.find((p) => p.employeeId === employeeId);
    if (!targetPayslip) {
        throw new PayrollPhase3Error(404, "EMPLOYEE_PAYSLIP_NOT_FOUND", `No payslip found for employee ${employeeId} in payroll run ${run.id}.`);
    }
    const emp = targetPayslip.employee || {};
    const employeeName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || employeeId;
    const employeeCode = String(emp.employeeCode || "");
    const monthDays = new Date(Number(run.periodYear), Number(run.periodMonth), 0).getDate();
    const { metrics: before, bd, earningsArr, deductionsArr } = extractPayslipMetrics(targetPayslip, monthDays);
    // Derive nominal (full-month) Basic & recurring allowances before LOP
    const priorProration = before.workingDays > 0 && before.workingDays > before.lopDays
        ? (before.workingDays - before.lopDays) / before.workingDays
        : 1;
    const nominalBasic = round2(Number(bd.nominalBasicSalary || (priorProration > 0 ? before.basicSalary / priorProration : before.basicSalary)));
    // Compute new LOP days
    const requestedLop = overrides.lopDays !== undefined
        ? Number(overrides.lopDays)
        : before.lopDays + Number(overrides.lopDaysDelta || 0);
    if (!Number.isFinite(requestedLop) || requestedLop < 0 || requestedLop > before.workingDays) {
        throw new PayrollPhase3Error(400, "INVALID_LOP_DAYS", `Resulting LOP days (${requestedLop}) must be between 0 and ${before.workingDays}.`);
    }
    const lopDaysAfter = round2(requestedLop);
    const presentDaysAfter = round2(Math.max(0, before.workingDays - lopDaysAfter));
    const prorationAfter = before.workingDays > 0 ? presentDaysAfter / before.workingDays : 1;
    // Compute new Basic salary under updated LOP
    const basicAfter = round2(nominalBasic * prorationAfter);
    const basicDeltaFromLop = round2(basicAfter - before.basicSalary);
    // Also prorate non-basic fixed allowances proportionally if LOP changed
    const nonProratableCodes = new Set([
        "OVERTIME",
        "ARREARS",
        "REIMBURSEMENT",
        "DELTA_BONUS",
        "DELTA_REIMBURSEMENT",
        "LEAVE_ENCASH",
        "SHIFT_ALLOWANCE",
    ]);
    const updatedEarnings = earningsArr.map((e) => {
        if (lopDaysAfter !== before.lopDays && !nonProratableCodes.has(e.code.toUpperCase()) && priorProration > 0) {
            const nominalAmt = e.amount / priorProration;
            return { ...e, amount: round2(nominalAmt * prorationAfter) };
        }
        return { ...e };
    });
    // Apply Overtime Hours Delta
    const overtimeHoursDelta = Number(overrides.overtimeHoursDelta || 0);
    const overtimeHoursAfter = round2(Math.max(0, before.overtimeHours + overtimeHoursDelta));
    if (overtimeHoursDelta !== 0) {
        const otDeltaAmt = (0, payroll_orchestrator_service_1.computeUnifiedOvertimeAmount)(nominalBasic, Math.abs(overtimeHoursDelta)) * (overtimeHoursDelta >= 0 ? 1 : -1);
        const existingOt = updatedEarnings.find((e) => e.code.toUpperCase() === "OVERTIME");
        if (existingOt) {
            existingOt.amount = round2(Math.max(0, existingOt.amount + otDeltaAmt));
        }
        else if (otDeltaAmt > 0) {
            updatedEarnings.push({ code: "OVERTIME", name: "Overtime Earnings (Delta)", amount: round2(otDeltaAmt) });
        }
    }
    // Apply Variable Bonus Delta (taxable)
    const variableBonus = round2(Number(overrides.variableBonus || 0));
    if (variableBonus !== 0) {
        updatedEarnings.push({
            code: "DELTA_BONUS",
            name: variableBonus > 0 ? "Post-Cutoff Variable Bonus" : "Post-Cutoff Variable Adjustment",
            amount: variableBonus,
        });
    }
    // Apply Reimbursement Delta (non-taxable)
    const reimbursementDelta = round2(Number(overrides.reimbursementDelta || 0));
    if (reimbursementDelta !== 0) {
        updatedEarnings.push({
            code: "DELTA_REIMBURSEMENT",
            name: "Post-Cutoff Reimbursement Adjustment",
            amount: reimbursementDelta,
        });
    }
    const componentEarningsAfter = round2(updatedEarnings.reduce((s, e) => s + e.amount, 0));
    // Preserve any earnings difference that wasn't itemized in bd.earnings
    const priorItemizedGross = round2(before.basicSalary + earningsArr.reduce((s, e) => s + e.amount, 0));
    const unitemizedDeltaBase = round2(before.grossSalary - priorItemizedGross);
    const unitemizedAfter = lopDaysAfter !== before.lopDays && priorProration > 0
        ? round2((unitemizedDeltaBase / priorProration) * prorationAfter)
        : unitemizedDeltaBase;
    const grossAfter = round2(Math.max(0, basicAfter + componentEarningsAfter + unitemizedAfter));
    const priorReimbursements = round2(Number(bd.reimbursements || 0));
    const reimbursementsAfter = round2(Math.max(0, priorReimbursements + reimbursementDelta));
    const statutoryGrossBefore = round2(Number(bd.statutoryGross ?? Math.max(0, before.grossSalary - priorReimbursements)));
    const statutoryGrossAfter = round2(Math.max(0, grossAfter - reimbursementsAfter));
    // Recalculate Statutory PF, ESI, PT, TDS
    const pfCalcAfter = emp.pfEligible !== false
        ? (0, payroll_engine_service_1.calculateStatutoryEPF)(basicAfter, true)
        : { employeePf: 0, epfEmployer: 0, eps: 0, edli: 0, adminCharges: 0 };
    const pfAfter = round2(pfCalcAfter.employeePf);
    // FIX-020: Preserve ESIC 6-month contribution cycle lock during post-cutoff delta recalculation
    const wasEsiLocked = Number(before.esi || 0) > 0 || Boolean(bd?.esiLockedForContributionPeriod);
    const esiCalcAfter = emp.esiEligible !== false
        ? (0, payroll_engine_service_1.calculateStatutoryESI)(statutoryGrossAfter, false, undefined, {
            wasEligibleAtCycleStart: wasEsiLocked,
        })
        : { isEligible: false, employeeEsi: 0, employerEsi: 0 };
    const esiAfter = round2(esiCalcAfter.employeeEsi);
    const empState = emp.workStateCode || emp.state || "MH";
    const ptAfter = emp.ptEligible !== false && presentDaysAfter > 0
        ? round2((0, payroll_engine_service_1.calculateProfessionalTax)(statutoryGrossAfter, empState, Number(run.periodMonth)))
        : 0;
    // Incremental TDS recalculation via Income-tax Act 2025 engine
    let tdsAfter = before.tds;
    if (emp.tdsEligible !== false && statutoryGrossAfter !== statutoryGrossBefore) {
        const regime = (String(bd.tdsProjection?.taxRegime || emp.taxRegime || "new").toLowerCase() === "old" ? "old" : "new");
        const fy = String(bd.tdsProjection?.financialYear || (0, financial_year_1.getFinancialYearFromPeriod)(Number(run.periodMonth), Number(run.periodYear)));
        const remainingPeriods = Number(bd.tdsProjection?.remainingPeriods ??
            (Number(run.periodMonth) >= 4 ? Math.max(1, 16 - Number(run.periodMonth)) : Math.max(1, 4 - Number(run.periodMonth))));
        const baseAnnualGross = Number(bd.tdsProjection?.projectedAnnualGross ?? statutoryGrossBefore * 12);
        const grossShiftThisMonth = round2(statutoryGrossAfter - statutoryGrossBefore);
        const annualGrossAfter = Math.max(0, round2(baseAnnualGross + grossShiftThisMonth));
        const taxBeforeRes = (0, payroll_engine_service_1.calculateAnnualTDS)(baseAnnualGross, regime, undefined, {
            periodMonth: Number(run.periodMonth),
            periodYear: Number(run.periodYear),
            financialYear: fy,
        });
        const taxAfterRes = (0, payroll_engine_service_1.calculateAnnualTDS)(annualGrossAfter, regime, undefined, {
            periodMonth: Number(run.periodMonth),
            periodYear: Number(run.periodYear),
            financialYear: fy,
        });
        const annualTdsDiff = round2(taxAfterRes.totalAnnualTds - taxBeforeRes.totalAnnualTds);
        // Spread or absorb post-cutoff delta tax impact in the remaining FY periods (immediate impact for one-time bonus)
        const monthlyTdsShift = variableBonus !== 0 && lopDaysAfter === before.lopDays
            ? annualTdsDiff
            : round2(annualTdsDiff / Math.max(1, remainingPeriods));
        tdsAfter = round2(Math.max(0, before.tds + monthlyTdsShift));
    }
    // Rebuild deductions list preserving non-statutory deductions (loans, EWA, custom)
    const STATUTORY_CODES = new Set(["PF", "EPF", "PF_EE", "ESI", "ESIC", "ESI_EE", "PT", "PROF_TAX", "TDS", "IT"]);
    const updatedDeductions = deductionsArr
        .filter((d) => !STATUTORY_CODES.has(d.code.toUpperCase()))
        .map((d) => ({ ...d }));
    if (pfAfter > 0)
        updatedDeductions.push({ code: "PF", name: "Provident Fund (EPF)", amount: pfAfter });
    if (esiAfter > 0)
        updatedDeductions.push({ code: "ESI", name: "Employee State Insurance (ESIC)", amount: esiAfter });
    if (ptAfter > 0)
        updatedDeductions.push({ code: "PT", name: "Professional Tax (PT)", amount: ptAfter });
    if (tdsAfter > 0)
        updatedDeductions.push({ code: "TDS", name: "Income Tax (TDS)", amount: tdsAfter });
    const customDeductionDelta = round2(Number(overrides.customDeductionDelta || 0));
    if (customDeductionDelta !== 0) {
        updatedDeductions.push({
            code: "DELTA_DEDUCTION",
            name: "Post-Cutoff Deduction Adjustment",
            amount: customDeductionDelta,
        });
    }
    const priorStatutorySum = round2(before.pf + before.esi + before.pt + before.tds);
    const priorNonStatDed = round2(Math.max(0, before.deductions - priorStatutorySum));
    const afterStatutorySum = round2(pfAfter + esiAfter + ptAfter + tdsAfter);
    const deductionsAfter = round2(Math.max(0, priorNonStatDed + afterStatutorySum + customDeductionDelta));
    const netAfter = round2(Math.max(0, grossAfter - deductionsAfter));
    const after = {
        basicSalary: basicAfter,
        grossSalary: grossAfter,
        deductions: deductionsAfter,
        netSalary: netAfter,
        pf: pfAfter,
        esi: esiAfter,
        pt: ptAfter,
        tds: tdsAfter,
        lopDays: lopDaysAfter,
        workingDays: before.workingDays,
        overtimeHours: overtimeHoursAfter,
    };
    const diff = {
        grossDelta: round2(after.grossSalary - before.grossSalary),
        deductionsDelta: round2(after.deductions - before.deductions),
        netDelta: round2(after.netSalary - before.netSalary),
        pfDelta: round2(after.pf - before.pf),
        esiDelta: round2(after.esi - before.esi),
        ptDelta: round2(after.pt - before.pt),
        tdsDelta: round2(after.tds - before.tds),
    };
    const reason = String(input.reason || "Post-cutoff single-employee delta recalculation").trim();
    const isAlreadyPublished = Boolean(run.isPublished || run.status === "paid" || targetPayslip.isPublished);
    const mode = isAlreadyPublished
        ? "CARRY_FORWARD_ARREAR"
        : "IN_PLACE_PAYSLIP_UPDATE";
    const nowIso = new Date().toISOString();
    const deltaId = crypto_1.default.randomUUID();
    let carryForwardPeriod = null;
    let arrearEntryId = null;
    let updatedRunTotals = null;
    if (mode === "IN_PLACE_PAYSLIP_UPDATE") {
        const epfEmployerAfter = round2((pfCalcAfter.epfEmployer || 0) + (pfCalcAfter.eps || 0));
        const updatedBreakdown = {
            ...bd,
            basicSalary: basicAfter,
            nominalBasicSalary: nominalBasic,
            componentEarnings: componentEarningsAfter,
            totalEarnings: grossAfter,
            grossPay: grossAfter,
            statutoryGross: statutoryGrossAfter,
            reimbursements: reimbursementsAfter,
            componentDeductions: deductionsAfter,
            totalDeductions: deductionsAfter,
            netPay: netAfter,
            earnings: updatedEarnings,
            deductions: updatedDeductions,
            employerStatutory: {
                ...(bd.employerStatutory || {}),
                epfEmployee: pfAfter,
                epfEmployer: epfEmployerAfter,
                edliCharges: round2(pfCalcAfter.edli || 0),
                pfAdminCharges: round2(pfCalcAfter.adminCharges || 0),
                esicEmployee: esiAfter,
                esicEmployer: round2(esiCalcAfter.employerEsi || 0),
                professionalTax: ptAfter,
                incomeTax: tdsAfter,
            },
            attendance: {
                ...(bd.attendance || {}),
                workingDays: before.workingDays,
                presentDays: presentDaysAfter,
                lopDays: lopDaysAfter,
                effectivePaidDays: presentDaysAfter,
                overtimeHours: overtimeHoursAfter,
            },
            lastDeltaRecalc: {
                id: deltaId,
                reason,
                basicDeltaFromLop,
                diff,
                appliedAt: nowIso,
                appliedBy: actor.actorEmail || actor.actorId || "hr_admin",
            },
        };
        // Update ONLY this single employee's payslip (NEVER reset PayrollRun to draft!)
        await db.payslip.update({
            where: { id: targetPayslip.id },
            data: {
                grossSalary: new decimal_js_1.default(grossAfter),
                deductions: new decimal_js_1.default(deductionsAfter),
                netSalary: new decimal_js_1.default(netAfter),
                breakdown: updatedBreakdown,
            },
        });
        // Recompute run totals cleanly without mutating run.status or run.approvalStatus
        let nextTotalGross = 0;
        let nextTotalDed = 0;
        let nextTotalNet = 0;
        for (const p of allRunPayslips) {
            if (p.id === targetPayslip.id) {
                nextTotalGross = round2(nextTotalGross + grossAfter);
                nextTotalDed = round2(nextTotalDed + deductionsAfter);
                nextTotalNet = round2(nextTotalNet + netAfter);
            }
            else {
                nextTotalGross = round2(nextTotalGross + Number(p.grossSalary || 0));
                nextTotalDed = round2(nextTotalDed + Number(p.deductions || 0));
                nextTotalNet = round2(nextTotalNet + Number(p.netSalary || 0));
            }
        }
        updatedRunTotals = {
            totalAmount: nextTotalGross,
            totalDeductions: nextTotalDed,
            totalNet: nextTotalNet,
        };
        await db.payrollRun.update({
            where: { id: run.id },
            data: {
                totalAmount: new decimal_js_1.default(nextTotalGross),
                totalDeductions: new decimal_js_1.default(nextTotalDed),
                totalNet: new decimal_js_1.default(nextTotalNet),
            },
        });
    }
    else {
        // Published / Paid run -> IMMUTABLE payslip! Record structured Carry-Forward Arrear Delta for next month
        const nextMonth = Number(run.periodMonth) === 12 ? 1 : Number(run.periodMonth) + 1;
        const nextYear = Number(run.periodMonth) === 12 ? Number(run.periodYear) + 1 : Number(run.periodYear);
        const label = `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
        carryForwardPeriod = { periodMonth: nextMonth, periodYear: nextYear, label };
        const periodStart = new Date(Date.UTC(Number(run.periodYear), Number(run.periodMonth) - 1, 1));
        const periodEnd = new Date(Date.UTC(Number(run.periodYear), Number(run.periodMonth), 0));
        if (db.payrollArrearEntry?.create) {
            const arrearRow = await db.payrollArrearEntry
                .create({
                data: {
                    tenantId,
                    employeeId,
                    payrollRunId: run.id,
                    sourceType: "post_cutoff_delta",
                    effectiveFrom: periodStart,
                    effectiveTo: periodEnd,
                    monthsCount: new decimal_js_1.default(1),
                    monthlyDiffAmount: new decimal_js_1.default(diff.netDelta),
                    totalArrearAmount: new decimal_js_1.default(diff.netDelta),
                    status: "pending",
                    remarks: `[Carry-Forward to ${label}] ${reason} (Gross Δ ${diff.grossDelta}, Deductions Δ ${diff.deductionsDelta}, Net Δ ${diff.netDelta}, PF Δ ${diff.pfDelta}, TDS Δ ${diff.tdsDelta})`,
                },
            })
                .catch(() => null);
            arrearEntryId = arrearRow?.id || `arrear-cf-${deltaId.slice(0, 8)}`;
        }
        else {
            arrearEntryId = `arrear-cf-${deltaId.slice(0, 8)}`;
        }
    }
    const deltaRecord = {
        id: deltaId,
        runId: run.id,
        tenantId,
        employeeId,
        employeeCode,
        employeeName,
        mode,
        reason,
        overrides,
        before,
        after,
        diff,
        carryForwardPeriod,
        arrearEntryId,
        actorId: actor.actorId || "system",
        actorEmail: actor.actorEmail || "hr_admin",
        createdAt: nowIso,
    };
    const existingLog = (await readTenantSettingJson(db, tenantId, deltaLogKey(run.id))) || [];
    const nextLog = [deltaRecord, ...existingLog].slice(0, 200);
    await writeTenantSettingJson(db, tenantId, deltaLogKey(run.id), nextLog, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: mode === "CARRY_FORWARD_ARREAR" ? "PAYROLL_DELTA_CARRY_FORWARD_ARREAR" : "PAYROLL_DELTA_RECALC_APPLIED",
        entityType: "PayrollRun",
        entityId: run.id,
        details: {
            deltaId,
            employeeId,
            mode,
            reason,
            diff,
            carryForwardPeriod,
            arrearEntryId,
        },
    }).catch(() => { });
    return {
        mode,
        runId: run.id,
        payslipId: targetPayslip.id,
        payslipImmutable: mode === "CARRY_FORWARD_ARREAR",
        runStatusPreserved: run.status,
        approvalStatusPreserved: run.approvalStatus,
        employeeId,
        employeeCode,
        employeeName,
        before,
        after,
        diff,
        runTotals: updatedRunTotals,
        carryForwardPeriod,
        arrearEntryId,
        deltaRecord,
    };
}
async function listRunDeltas(tenantId, runId) {
    const db = (0, tenant_context_1.getTenantDb)();
    const run = await db.payrollRun.findFirst({ where: { id: runId, tenantId } });
    if (!run) {
        throw new PayrollPhase3Error(404, "PAYROLL_RUN_NOT_FOUND", "Payroll run not found.");
    }
    const deltas = (await readTenantSettingJson(db, tenantId, deltaLogKey(runId))) || [];
    return {
        runId,
        count: deltas.length,
        deltas,
    };
}
exports.DEFAULT_FBP_COMPONENTS = [
    {
        code: "FUEL",
        name: "Fuel & Motor Vehicle Maintenance",
        annualCap: 28800,
        taxExemptCeiling: 28800,
        requiresReceipt: true,
        enabled: true,
        description: "Reimbursement for official fuel, driver & motor car running expenses (Sec 10(14)).",
    },
    {
        code: "MEAL_VOUCHER",
        name: "Meal Vouchers / Food Card",
        annualCap: 26400,
        taxExemptCeiling: 26400,
        requiresReceipt: false,
        enabled: true,
        description: "Tax-exempt meal coupons up to ₹50/meal × 2 meals/day (₹2,200/month).",
    },
    {
        code: "LTA",
        name: "Leave Travel Allowance (LTA)",
        annualCap: 60000,
        taxExemptCeiling: 60000,
        requiresReceipt: true,
        enabled: true,
        description: "Domestic travel fare exemption on approved leave under Section 10(5).",
    },
    {
        code: "BOOKS_PERIODICALS",
        name: "Books & Periodicals",
        annualCap: 18000,
        taxExemptCeiling: 18000,
        requiresReceipt: true,
        enabled: true,
        description: "Professional journals, technical books, and skill learning subscriptions.",
    },
    {
        code: "TELECOM",
        name: "Telephone & Internet (Telecom)",
        annualCap: 24000,
        taxExemptCeiling: 24000,
        requiresReceipt: true,
        enabled: true,
        description: "Mobile postpaid and home broadband reimbursement for business use.",
    },
    {
        code: "GADGET_ALLOWANCE",
        name: "Gadget & Home-Office Allowance",
        annualCap: 36000,
        taxExemptCeiling: 36000,
        requiresReceipt: true,
        enabled: true,
        description: "Monitors, ergonomic accessories, headsets, and productivity peripherals.",
    },
];
function fbpDeclarationsKey(fy) {
    return `fbp_declarations_${(0, financial_year_1.normalizeFinancialYear)(fy)}`;
}
function fbpClaimsKey(fy) {
    return `fbp_claims_${(0, financial_year_1.normalizeFinancialYear)(fy)}`;
}
async function getTenantFbpConfig(tenantId) {
    const db = (0, tenant_context_1.getTenantDb)();
    const stored = await readTenantSettingJson(db, tenantId, FBP_CONFIG_KEY);
    const fy = stored?.financialYear ? (0, financial_year_1.normalizeFinancialYear)(stored.financialYear) : (0, financial_year_1.getCurrentFinancialYear)();
    return {
        enabled: stored?.enabled !== false,
        financialYear: fy,
        envelopePctOfCtc: Number(stored?.envelopePctOfCtc ?? 20),
        minAnnualEnvelope: Number(stored?.minAnnualEnvelope ?? 60000),
        maxAnnualEnvelope: Number(stored?.maxAnnualEnvelope ?? 300000),
        declarationWindowOpen: stored?.declarationWindowOpen !== false,
        components: Array.isArray(stored?.components) && stored.components.length > 0
            ? stored.components
            : exports.DEFAULT_FBP_COMPONENTS.map((c) => ({ ...c })),
        updatedAt: stored?.updatedAt,
        updatedBy: stored?.updatedBy,
    };
}
async function updateTenantFbpConfig(tenantId, payload, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const current = await getTenantFbpConfig(tenantId);
    const envelopePctOfCtc = payload.envelopePctOfCtc !== undefined ? Number(payload.envelopePctOfCtc) : current.envelopePctOfCtc;
    if (!Number.isFinite(envelopePctOfCtc) || envelopePctOfCtc <= 0 || envelopePctOfCtc > 80) {
        throw new PayrollPhase3Error(400, "INVALID_FBP_PCT", "envelopePctOfCtc must be between 1 and 80.");
    }
    const minAnnualEnvelope = payload.minAnnualEnvelope !== undefined ? Number(payload.minAnnualEnvelope) : current.minAnnualEnvelope;
    const maxAnnualEnvelope = payload.maxAnnualEnvelope !== undefined ? Number(payload.maxAnnualEnvelope) : current.maxAnnualEnvelope;
    if (!Number.isFinite(minAnnualEnvelope) || minAnnualEnvelope < 0 || !Number.isFinite(maxAnnualEnvelope) || maxAnnualEnvelope < minAnnualEnvelope) {
        throw new PayrollPhase3Error(400, "INVALID_FBP_ENVELOPE_BOUNDS", "maxAnnualEnvelope must be >= minAnnualEnvelope >= 0.");
    }
    let components = current.components;
    if (Array.isArray(payload.components)) {
        const seenCodes = new Set();
        components = payload.components.map((raw) => {
            const code = String(raw.code || "").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
            if (!code || seenCodes.has(code)) {
                throw new PayrollPhase3Error(400, "INVALID_FBP_COMPONENT_CODE", `Duplicate or invalid FBP component code: ${raw.code}`);
            }
            seenCodes.add(code);
            const annualCap = round2(Number(raw.annualCap ?? 0));
            const taxExemptCeiling = round2(Number(raw.taxExemptCeiling ?? annualCap));
            if (!Number.isFinite(annualCap) || annualCap < 0 || !Number.isFinite(taxExemptCeiling) || taxExemptCeiling < 0) {
                throw new PayrollPhase3Error(400, "INVALID_FBP_CAP", `Caps for ${code} must be non-negative numbers.`);
            }
            if (taxExemptCeiling > annualCap) {
                throw new PayrollPhase3Error(400, "INVALID_TAX_CEILING", `taxExemptCeiling (₹${taxExemptCeiling}) for ${code} cannot exceed annualCap (₹${annualCap}).`);
            }
            return {
                code,
                name: String(raw.name || code).trim(),
                annualCap,
                taxExemptCeiling,
                requiresReceipt: raw.requiresReceipt !== false,
                enabled: raw.enabled !== false,
                description: String(raw.description || "").trim(),
            };
        });
    }
    const nextConfig = {
        enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : current.enabled,
        financialYear: payload.financialYear ? (0, financial_year_1.normalizeFinancialYear)(payload.financialYear) : current.financialYear,
        envelopePctOfCtc: round2(envelopePctOfCtc),
        minAnnualEnvelope: round2(minAnnualEnvelope),
        maxAnnualEnvelope: round2(maxAnnualEnvelope),
        declarationWindowOpen: payload.declarationWindowOpen !== undefined ? Boolean(payload.declarationWindowOpen) : current.declarationWindowOpen,
        components,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.actorEmail || actor.actorId || "hr_admin",
    };
    await writeTenantSettingJson(db, tenantId, FBP_CONFIG_KEY, nextConfig, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "FBP_CONFIG_UPDATED",
        entityType: "FbpConfig",
        entityId: tenantId,
        details: {
            financialYear: nextConfig.financialYear,
            componentCount: nextConfig.components.length,
            envelopePctOfCtc: nextConfig.envelopePctOfCtc,
        },
    }).catch(() => { });
    return nextConfig;
}
async function computeEmployeeAnnualFbpEnvelope(db, tenantId, employee, config) {
    const assignment = db.employeeSalaryAssignment?.findFirst
        ? await db.employeeSalaryAssignment
            .findFirst({
            where: { tenantId, employeeId: employee.id, isCurrent: true },
        })
            .catch(() => null)
        : null;
    const annualCtc = assignment?.ctcAnnual
        ? Number(assignment.ctcAnnual)
        : assignment?.ctcMonthly
            ? Number(assignment.ctcMonthly) * 12
            : Number(employee?.salary || 0) * 12;
    if (!Number.isFinite(annualCtc) || annualCtc <= 0) {
        return round2(config.minAnnualEnvelope);
    }
    const computed = round2((annualCtc * config.envelopePctOfCtc) / 100);
    return round2(Math.min(config.maxAnnualEnvelope, Math.max(config.minAnnualEnvelope, computed)));
}
async function getEmployeeFbpDashboard(tenantId, employee, rawFy) {
    const db = (0, tenant_context_1.getTenantDb)();
    const config = await getTenantFbpConfig(tenantId);
    const fy = rawFy ? (0, financial_year_1.normalizeFinancialYear)(rawFy) : config.financialYear;
    const annualEnvelope = await computeEmployeeAnnualFbpEnvelope(db, tenantId, employee, config);
    const [declMap, allClaims] = await Promise.all([
        readTenantSettingJson(db, tenantId, fbpDeclarationsKey(fy)),
        readTenantSettingJson(db, tenantId, fbpClaimsKey(fy)),
    ]);
    const savedDecl = declMap?.[employee.id] || null;
    const myClaims = (allClaims || []).filter((c) => c.employeeId === employee.id);
    const allocByCode = new Map();
    for (const a of savedDecl?.allocations || []) {
        allocByCode.set(a.componentCode.toUpperCase(), a);
    }
    const componentBalances = config.components
        .filter((c) => c.enabled)
        .map((c) => {
        const alloc = allocByCode.get(c.code.toUpperCase());
        const declaredAnnual = round2(alloc?.annualAmount || 0);
        const approvedClaimed = round2(myClaims
            .filter((cl) => cl.componentCode.toUpperCase() === c.code.toUpperCase() &&
            (cl.status === "approved" || cl.status === "paid_in_payroll"))
            .reduce((s, cl) => s + Number(cl.approvedAmount ?? cl.amount ?? 0), 0));
        const pendingClaimed = round2(myClaims
            .filter((cl) => cl.componentCode.toUpperCase() === c.code.toUpperCase() && cl.status === "pending")
            .reduce((s, cl) => s + Number(cl.amount || 0), 0));
        const remainingBalance = round2(Math.max(0, declaredAnnual - approvedClaimed - pendingClaimed));
        return {
            ...c,
            declaredAnnual,
            declaredMonthly: round2(declaredAnnual / 12),
            approvedClaimed,
            pendingClaimed,
            remainingBalance,
        };
    });
    const totalDeclared = round2(componentBalances.reduce((s, b) => s + b.declaredAnnual, 0));
    const totalClaimedApproved = round2(componentBalances.reduce((s, b) => s + b.approvedClaimed, 0));
    const totalClaimedPending = round2(componentBalances.reduce((s, b) => s + b.pendingClaimed, 0));
    const remainingUnallocated = round2(Math.max(0, annualEnvelope - totalDeclared));
    const remainingClaimable = round2(Math.max(0, totalDeclared - totalClaimedApproved - totalClaimedPending));
    const totalTaxExemptAnnual = round2(componentBalances.reduce((s, b) => s + Math.min(b.declaredAnnual, b.taxExemptCeiling), 0));
    return {
        financialYear: fy,
        config,
        envelope: {
            annualEnvelope,
            totalDeclared,
            remainingUnallocated,
            totalTaxExemptAnnual,
            monthlyTaxExemptEstimate: round2(totalTaxExemptAnnual / 12),
            totalClaimedApproved,
            totalClaimedPending,
            remainingClaimable,
        },
        declaration: savedDecl,
        componentBalances,
        claims: myClaims,
    };
}
async function saveEmployeeFbpDeclaration(tenantId, employee, input, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const config = await getTenantFbpConfig(tenantId);
    if (!config.enabled) {
        throw new PayrollPhase3Error(400, "FBP_DISABLED", "Flexible Benefit Plan (FBP) is not enabled for this workspace.");
    }
    if (!config.declarationWindowOpen) {
        throw new PayrollPhase3Error(403, "FBP_WINDOW_CLOSED", "FBP declaration window is currently closed by HR.");
    }
    const fy = input.financialYear ? (0, financial_year_1.normalizeFinancialYear)(input.financialYear) : config.financialYear;
    const annualEnvelope = await computeEmployeeAnnualFbpEnvelope(db, tenantId, employee, config);
    const rawAllocations = Array.isArray(input.allocations) ? input.allocations : [];
    const compMap = new Map(config.components.map((c) => [c.code.toUpperCase(), c]));
    const seen = new Set();
    const validated = [];
    let totalDeclared = 0;
    for (const item of rawAllocations) {
        const code = String(item.componentCode || "").trim().toUpperCase();
        if (!code)
            continue;
        if (seen.has(code)) {
            throw new PayrollPhase3Error(400, "DUPLICATE_FBP_COMPONENT", `Duplicate FBP component allocation for ${code}.`);
        }
        seen.add(code);
        const comp = compMap.get(code);
        if (!comp || !comp.enabled) {
            throw new PayrollPhase3Error(400, "UNKNOWN_FBP_COMPONENT", `FBP component '${code}' is not enabled or does not exist.`);
        }
        const annualAmount = item.annualAmount !== undefined
            ? round2(Number(item.annualAmount))
            : round2(Number(item.monthlyAmount || 0) * 12);
        if (!Number.isFinite(annualAmount) || annualAmount < 0) {
            throw new PayrollPhase3Error(400, "NEGATIVE_FBP_AMOUNT", `Allocation for ${comp.name} must be >= 0.`);
        }
        if (annualAmount > comp.annualCap) {
            throw new PayrollPhase3Error(400, "FBP_COMPONENT_CAP_EXCEEDED", `Declared annual amount ₹${annualAmount.toLocaleString("en-IN")} for ${comp.code} exceeds component annual cap of ₹${comp.annualCap.toLocaleString("en-IN")}.`, { componentCode: comp.code, declared: annualAmount, annualCap: comp.annualCap });
        }
        totalDeclared = round2(totalDeclared + annualAmount);
        if (annualAmount > 0) {
            validated.push({
                componentCode: comp.code,
                componentName: comp.name,
                annualAmount,
                monthlyAmount: round2(annualAmount / 12),
                taxExemptAmount: round2(Math.min(annualAmount, comp.taxExemptCeiling)),
            });
        }
    }
    if (totalDeclared > annualEnvelope) {
        throw new PayrollPhase3Error(400, "FBP_ENVELOPE_EXCEEDED", `Total FBP declaration ₹${totalDeclared.toLocaleString("en-IN")} exceeds your annual FBP envelope of ₹${annualEnvelope.toLocaleString("en-IN")}.`, { totalDeclared, annualEnvelope });
    }
    const employeeName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.id;
    const record = {
        employeeId: employee.id,
        employeeCode: String(employee.employeeCode || ""),
        employeeName,
        financialYear: fy,
        annualEnvelope,
        totalDeclared,
        remainingUnallocated: round2(Math.max(0, annualEnvelope - totalDeclared)),
        allocations: validated,
        updatedAt: new Date().toISOString(),
    };
    const declMap = (await readTenantSettingJson(db, tenantId, fbpDeclarationsKey(fy))) || {};
    declMap[employee.id] = record;
    await writeTenantSettingJson(db, tenantId, fbpDeclarationsKey(fy), declMap, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "FBP_DECLARATION_UPDATED",
        entityType: "EmployeeFbpDeclaration",
        entityId: `${employee.id}:${fy}`,
        details: { financialYear: fy, totalDeclared, annualEnvelope, components: validated.map((v) => v.componentCode) },
    }).catch(() => { });
    return getEmployeeFbpDashboard(tenantId, employee, fy);
}
async function submitEmployeeFbpClaim(tenantId, employee, input, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const dashboard = await getEmployeeFbpDashboard(tenantId, employee, input.financialYear);
    const fy = dashboard.financialYear;
    const code = String(input.componentCode || "").trim().toUpperCase();
    const balance = dashboard.componentBalances.find((b) => b.code.toUpperCase() === code);
    if (!balance) {
        throw new PayrollPhase3Error(400, "UNKNOWN_FBP_COMPONENT", `FBP component '${code}' is not active.`);
    }
    if (balance.declaredAnnual <= 0) {
        throw new PayrollPhase3Error(400, "FBP_COMPONENT_NOT_DECLARED", `You have not declared any annual FBP allocation for ${balance.name}. Update your FBP declaration first.`);
    }
    const amount = round2(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
        throw new PayrollPhase3Error(400, "INVALID_CLAIM_AMOUNT", "Claim amount must be a positive number.");
    }
    if (amount > balance.remainingBalance) {
        throw new PayrollPhase3Error(400, "FBP_BALANCE_EXCEEDED", `Claim ₹${amount.toLocaleString("en-IN")} exceeds remaining ${balance.code} balance of ₹${balance.remainingBalance.toLocaleString("en-IN")}.`, { componentCode: balance.code, requested: amount, remainingBalance: balance.remainingBalance });
    }
    const billNumber = String(input.billNumber || "").trim();
    const receiptUrl = input.receiptUrl && String(input.receiptUrl).trim() ? String(input.receiptUrl).trim() : null;
    if (balance.requiresReceipt && !billNumber && !receiptUrl) {
        throw new PayrollPhase3Error(400, "RECEIPT_REQUIRED", `Component ${balance.name} requires a receiptUrl or billNumber.`);
    }
    const now = new Date();
    const claimMonth = input.claimMonth ? Math.max(1, Math.min(12, Math.floor(Number(input.claimMonth)))) : now.getMonth() + 1;
    const claimYear = input.claimYear ? Math.floor(Number(input.claimYear)) : now.getFullYear();
    const claim = {
        id: `fbp-clm-${crypto_1.default.randomUUID().slice(0, 12)}`,
        tenantId,
        employeeId: employee.id,
        employeeCode: String(employee.employeeCode || ""),
        employeeName: `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.id,
        financialYear: fy,
        componentCode: balance.code,
        componentName: balance.name,
        claimMonth,
        claimYear,
        amount,
        approvedAmount: null,
        billNumber,
        billDate: input.billDate ? String(input.billDate).slice(0, 10) : now.toISOString().slice(0, 10),
        receiptUrl,
        notes: String(input.notes || "").trim(),
        status: "pending",
        reviewerId: null,
        reviewerEmail: null,
        reviewNotes: null,
        reviewedAt: null,
        createdAt: now.toISOString(),
    };
    const allClaims = (await readTenantSettingJson(db, tenantId, fbpClaimsKey(fy))) || [];
    const nextClaims = [claim, ...allClaims];
    await writeTenantSettingJson(db, tenantId, fbpClaimsKey(fy), nextClaims, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "FBP_CLAIM_SUBMITTED",
        entityType: "FbpClaim",
        entityId: claim.id,
        details: { employeeId: employee.id, componentCode: claim.componentCode, amount: claim.amount, financialYear: fy },
    }).catch(() => { });
    return {
        claim,
        remainingBalance: round2(Math.max(0, balance.remainingBalance - amount)),
    };
}
async function listTenantFbpDeclarationsAndClaims(tenantId, filters) {
    const db = (0, tenant_context_1.getTenantDb)();
    const config = await getTenantFbpConfig(tenantId);
    const fy = filters?.financialYear ? (0, financial_year_1.normalizeFinancialYear)(filters.financialYear) : config.financialYear;
    const [declMap, allClaims] = await Promise.all([
        readTenantSettingJson(db, tenantId, fbpDeclarationsKey(fy)),
        readTenantSettingJson(db, tenantId, fbpClaimsKey(fy)),
    ]);
    const declarations = Object.values(declMap || {}).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    let claims = Array.isArray(allClaims) ? [...allClaims] : [];
    if (filters?.status && filters.status !== "all") {
        claims = claims.filter((c) => c.status === filters.status);
    }
    if (filters?.employeeId) {
        claims = claims.filter((c) => c.employeeId === filters.employeeId);
    }
    return {
        financialYear: fy,
        config,
        declarations,
        claims,
        summary: {
            totalDeclarations: declarations.length,
            totalDeclaredAnnual: round2(declarations.reduce((s, d) => s + Number(d.totalDeclared || 0), 0)),
            pendingClaimsCount: (allClaims || []).filter((c) => c.status === "pending").length,
            approvedClaimsCount: (allClaims || []).filter((c) => c.status === "approved" || c.status === "paid_in_payroll").length,
            paidInPayrollCount: (allClaims || []).filter((c) => c.status === "paid_in_payroll").length,
            approvedClaimsTotal: round2((allClaims || [])
                .filter((c) => c.status === "approved" || c.status === "paid_in_payroll")
                .reduce((s, c) => s + Number(c.approvedAmount ?? c.amount ?? 0), 0)),
        },
    };
}
async function reviewFbpClaim(tenantId, claimId, input, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const config = await getTenantFbpConfig(tenantId);
    const fy = input.financialYear ? (0, financial_year_1.normalizeFinancialYear)(input.financialYear) : config.financialYear;
    const status = String(input.status || "").toLowerCase();
    if (status !== "approved" && status !== "rejected") {
        throw new PayrollPhase3Error(400, "INVALID_CLAIM_STATUS", "Status must be 'approved' or 'rejected'.");
    }
    const allClaims = (await readTenantSettingJson(db, tenantId, fbpClaimsKey(fy))) || [];
    const idx = allClaims.findIndex((c) => c.id === claimId);
    if (idx < 0) {
        throw new PayrollPhase3Error(404, "FBP_CLAIM_NOT_FOUND", `FBP claim '${claimId}' not found.`);
    }
    const existing = allClaims[idx];
    let approvedAmount = null;
    if (status === "approved") {
        const requestedApproved = input.approvedAmount !== undefined ? round2(Number(input.approvedAmount)) : existing.amount;
        if (!Number.isFinite(requestedApproved) || requestedApproved <= 0 || requestedApproved > existing.amount) {
            throw new PayrollPhase3Error(400, "INVALID_APPROVED_AMOUNT", `approvedAmount must be > 0 and <= claimed amount (₹${existing.amount}).`);
        }
        // Verify employee declared cap is not breached by total approved claims
        const declMap = (await readTenantSettingJson(db, tenantId, fbpDeclarationsKey(fy))) || {};
        const empDecl = declMap[existing.employeeId];
        const alloc = empDecl?.allocations.find((a) => a.componentCode.toUpperCase() === existing.componentCode.toUpperCase());
        if (alloc) {
            const otherApproved = allClaims
                .filter((c) => c.id !== existing.id &&
                c.employeeId === existing.employeeId &&
                c.componentCode.toUpperCase() === existing.componentCode.toUpperCase() &&
                (c.status === "approved" || c.status === "paid_in_payroll"))
                .reduce((s, c) => s + Number(c.approvedAmount ?? c.amount ?? 0), 0);
            if (round2(otherApproved + requestedApproved) > alloc.annualAmount) {
                throw new PayrollPhase3Error(400, "FBP_DECLARED_LIMIT_EXCEEDED", `Approving ₹${requestedApproved} would exceed employee's declared ₹${alloc.annualAmount} cap for ${existing.componentCode}.`);
            }
        }
        approvedAmount = requestedApproved;
    }
    const updated = {
        ...existing,
        status: status,
        approvedAmount,
        reviewerId: actor.actorId || "hr_admin",
        reviewerEmail: actor.actorEmail || "hr_admin",
        reviewNotes: input.reviewNotes ? String(input.reviewNotes).trim() : null,
        reviewedAt: new Date().toISOString(),
    };
    allClaims[idx] = updated;
    await writeTenantSettingJson(db, tenantId, fbpClaimsKey(fy), allClaims, actor.actorId);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "FBP_CLAIM_REVIEWED",
        entityType: "FbpClaim",
        entityId: updated.id,
        details: {
            employeeId: updated.employeeId,
            componentCode: updated.componentCode,
            status: updated.status,
            approvedAmount: updated.approvedAmount,
            reviewNotes: updated.reviewNotes,
        },
    }).catch(() => { });
    return { claim: updated };
}
/**
 * Returns per-employee approved, unpaid FBP claims eligible for ingestion in the specified payroll period.
 * Covers all canonical tax-exempt FBP components (FUEL, MEAL_VOUCHER, LTA, BOOKS_PERIODICALS,
 * TELECOM, GADGET_ALLOWANCE) and any enabled tenant-configured FBP components.
 */
async function getApprovedFbpClaimsForPeriod(tenantId, periodMonth, periodYear) {
    const db = resolvePhase3Db();
    const fy = (0, financial_year_1.getFinancialYearFromPeriod)(periodMonth, periodYear);
    const [storedCfg, allClaims] = await Promise.all([
        readTenantSettingJson(db, tenantId, FBP_CONFIG_KEY),
        readTenantSettingJson(db, tenantId, fbpClaimsKey(fy)),
    ]);
    if (!Array.isArray(allClaims) || allClaims.length === 0) {
        return {};
    }
    const allowedCodes = new Set(exports.CANONICAL_FBP_CODES);
    if (Array.isArray(storedCfg?.components)) {
        for (const comp of storedCfg.components) {
            if (comp?.enabled !== false && comp?.code) {
                allowedCodes.add(String(comp.code).trim().toUpperCase());
            }
        }
    }
    const byEmployee = {};
    for (const claim of allClaims) {
        if (!claim || claim.status !== "approved")
            continue;
        if (claim.payrollRunId || claim.paidInPayrollAt)
            continue;
        const code = String(claim.componentCode || "").trim().toUpperCase();
        if (!allowedCodes.has(code))
            continue;
        const cYear = Number(claim.claimYear || periodYear);
        const cMonth = Number(claim.claimMonth || periodMonth);
        const isEligiblePeriod = cYear < periodYear || (cYear === periodYear && cMonth <= periodMonth);
        if (!isEligiblePeriod)
            continue;
        const amount = round2(Number(claim.approvedAmount ?? claim.amount ?? 0));
        if (!Number.isFinite(amount) || amount <= 0)
            continue;
        if (!byEmployee[claim.employeeId]) {
            byEmployee[claim.employeeId] = {
                employeeId: claim.employeeId,
                totalTaxExemptAmount: 0,
                claimIds: [],
                claims: [],
            };
        }
        const bucket = byEmployee[claim.employeeId];
        bucket.totalTaxExemptAmount = round2(bucket.totalTaxExemptAmount + amount);
        bucket.claimIds.push(claim.id);
        bucket.claims.push({
            id: claim.id,
            componentCode: code,
            componentName: claim.componentName || code,
            amount,
            claimMonth: cMonth,
            claimYear: cYear,
            billNumber: claim.billNumber || "",
            financialYear: claim.financialYear || fy,
        });
    }
    return byEmployee;
}
/**
 * Marks ingested approved FBP claims as `paid_in_payroll` upon payroll run finalization/publish.
 * Idempotent: already-paid claims are never modified or double-counted.
 */
async function markFbpClaimsPaidInPayroll(tenantId, params) {
    const uniqueIds = Array.from(new Set((params.claimIds || []).filter(Boolean)));
    if (uniqueIds.length === 0) {
        return { updatedCount: 0, paidClaimIds: [] };
    }
    const db = resolvePhase3Db();
    const fy = (0, financial_year_1.getFinancialYearFromPeriod)(params.periodMonth, params.periodYear);
    const allClaims = (await readTenantSettingJson(db, tenantId, fbpClaimsKey(fy))) || [];
    if (allClaims.length === 0) {
        return { updatedCount: 0, paidClaimIds: [] };
    }
    const idSet = new Set(uniqueIds);
    const paidAtIso = new Date().toISOString();
    const paidClaimIds = [];
    const nextClaims = allClaims.map((claim) => {
        if (idSet.has(claim.id) && claim.status === "approved" && !claim.paidInPayrollAt) {
            paidClaimIds.push(claim.id);
            return {
                ...claim,
                status: "paid_in_payroll",
                payrollRunId: params.payrollRunId,
                paidInPayrollAt: paidAtIso,
            };
        }
        return claim;
    });
    if (paidClaimIds.length > 0) {
        await writeTenantSettingJson(db, tenantId, fbpClaimsKey(fy), nextClaims, params.actorId);
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: params.actorId,
            actorEmail: params.actorEmail,
            action: "FBP_CLAIMS_PAID_IN_PAYROLL",
            entityType: "PayrollRun",
            entityId: params.payrollRunId,
            details: {
                financialYear: fy,
                payrollRunId: params.payrollRunId,
                count: paidClaimIds.length,
                paidClaimIds,
            },
        }).catch(() => { });
    }
    return { updatedCount: paidClaimIds.length, paidClaimIds };
}
function maskBankAccountNumber(raw) {
    const clean = String(raw || "").trim().replace(/\s+/g, "");
    if (!clean)
        return "XXXX0000";
    if (/^X{4}[A-Za-z0-9]{4}$/.test(clean))
        return clean.toUpperCase();
    const last4 = clean.slice(-4).padStart(4, "0");
    return `XXXX${last4}`;
}
function validateBankSplits(rawSplits, existingById, options) {
    if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
        throw new PayrollPhase3Error(400, "BANK_SPLITS_EMPTY", "At least 1 bank account split is required.");
    }
    if (rawSplits.length > exports.MAX_BANK_SPLITS) {
        throw new PayrollPhase3Error(400, "BANK_SPLITS_MAX_EXCEEDED", `Paycheck can be split across at most ${exports.MAX_BANK_SPLITS} bank accounts.`);
    }
    let primaryCount = 0;
    const normalized = [];
    const seenAccountKeys = new Set();
    for (let i = 0; i < rawSplits.length; i++) {
        const item = rawSplits[i];
        const id = String(item.id || "").trim() || `bs-${crypto_1.default.randomUUID().slice(0, 10)}`;
        const accountHolder = String(item.accountHolder || "").trim();
        const bankName = String(item.bankName || "").trim();
        const ifsc = String(item.ifsc || "").trim().toUpperCase();
        const splitType = String(item.splitType || "").toLowerCase();
        const value = round2(Number(item.value));
        const isPrimary = Boolean(item.isPrimary);
        if (!accountHolder) {
            throw new PayrollPhase3Error(400, "INVALID_ACCOUNT_HOLDER", `Account #${i + 1}: accountHolder is required.`);
        }
        if (!bankName) {
            throw new PayrollPhase3Error(400, "INVALID_BANK_NAME", `Account #${i + 1}: bankName is required.`);
        }
        if (!exports.IFSC_REGEX.test(ifsc)) {
            throw new PayrollPhase3Error(400, "INVALID_IFSC", `Account #${i + 1}: IFSC '${ifsc}' is invalid. Expected 11-character Indian IFSC (e.g. HDFC0001234).`);
        }
        if (splitType !== "percentage" && splitType !== "fixed") {
            throw new PayrollPhase3Error(400, "INVALID_SPLIT_TYPE", `Account #${i + 1}: splitType must be 'percentage' or 'fixed'.`);
        }
        if (!Number.isFinite(value) || value < 0) {
            throw new PayrollPhase3Error(400, "NEGATIVE_SPLIT_VALUE", `Account #${i + 1}: split value cannot be negative.`);
        }
        if (splitType === "percentage" && (value <= 0 || value > 100)) {
            throw new PayrollPhase3Error(400, "INVALID_PERCENTAGE_RANGE", `Account #${i + 1}: percentage split must be > 0 and <= 100.`);
        }
        if (splitType === "fixed" && !isPrimary && value <= 0) {
            throw new PayrollPhase3Error(400, "INVALID_FIXED_AMOUNT", `Account #${i + 1}: non-primary fixed split amount must be greater than 0.`);
        }
        // Handle account number (preserve stored hash/mask if client re-sent masked value on existing id)
        const rawAcc = String(item.accountNumber || "").trim().replace(/\s+/g, "");
        const existing = existingById?.get(id);
        let masked;
        let last4;
        let hash;
        let encrypted;
        if (existing && (rawAcc === existing.accountNumberMasked || !rawAcc)) {
            masked = existing.accountNumberMasked;
            last4 = existing.accountNumberLast4;
            hash = existing.accountNumberHash;
            encrypted = existing.accountNumberEncrypted;
        }
        else if (options?.allowMasked && /^X{4}[A-Za-z0-9]{4}$/i.test(rawAcc)) {
            masked = rawAcc.toUpperCase();
            last4 = rawAcc.slice(-4);
            hash = crypto_1.default.createHash("sha256").update(`${ifsc}:${masked}:${i}`).digest("hex");
            encrypted = existing?.accountNumberEncrypted;
        }
        else {
            if (!/^[A-Za-z0-9]{6,24}$/.test(rawAcc) || /^X{4}/i.test(rawAcc)) {
                throw new PayrollPhase3Error(400, "INVALID_ACCOUNT_NUMBER", `Account #${i + 1}: accountNumber must be 6–24 valid alphanumeric characters.`);
            }
            masked = maskBankAccountNumber(rawAcc);
            last4 = rawAcc.slice(-4);
            hash = crypto_1.default.createHash("sha256").update(`${ifsc}:${rawAcc}`).digest("hex");
            encrypted = encryptSettlementAccountNumber(rawAcc);
        }
        const dedupKey = `${ifsc}:${hash}`;
        if (seenAccountKeys.has(dedupKey)) {
            throw new PayrollPhase3Error(400, "DUPLICATE_BANK_ACCOUNT", "Duplicate bank account & IFSC entry detected.");
        }
        seenAccountKeys.add(dedupKey);
        if (isPrimary)
            primaryCount += 1;
        normalized.push({
            id,
            accountHolder,
            bankName,
            accountNumberMasked: masked,
            accountNumberLast4: last4,
            accountNumberHash: hash,
            ...(encrypted ? { accountNumberEncrypted: encrypted } : {}),
            ifsc,
            splitType,
            value,
            isPrimary,
        });
    }
    if (primaryCount !== 1) {
        throw new PayrollPhase3Error(400, "PRIMARY_ACCOUNT_REQUIRED", "Exactly one bank account must be marked as Primary (isPrimary: true).");
    }
    const hasFixed = normalized.some((s) => s.splitType === "fixed");
    const pctSplits = normalized.filter((s) => s.splitType === "percentage");
    if (!hasFixed) {
        // Pure percentage mode: percentages MUST sum to exactly 100%
        const pctSum = round2(pctSplits.reduce((s, a) => s + a.value, 0));
        if (Math.abs(pctSum - 100) > 0.01) {
            throw new PayrollPhase3Error(400, "PERCENTAGE_SUM_INVALID", `Percentage splits must sum to exactly 100% (currently ${pctSum}%).`);
        }
    }
    else {
        // Fixed + Remainder to Primary mode:
        // Non-primary percentage splits alongside fixed splits must also sum to 100% of remainder if > 0 percentage accounts exist
        if (pctSplits.length > 0) {
            const pctSum = round2(pctSplits.reduce((s, a) => s + a.value, 0));
            if (Math.abs(pctSum - 100) > 0.01) {
                throw new PayrollPhase3Error(400, "REMAINDER_PERCENTAGE_SUM_INVALID", `When combining fixed splits with percentage remainder splits, percentage splits must sum to 100% (currently ${pctSum}%).`);
            }
        }
    }
    return normalized;
}
function toPublicBankSplit(acct) {
    return {
        id: acct.id,
        accountHolder: acct.accountHolder,
        bankName: acct.bankName,
        accountNumber: acct.accountNumberMasked,
        accountNumberMasked: acct.accountNumberMasked,
        ifsc: acct.ifsc,
        splitType: acct.splitType,
        value: acct.value,
        isPrimary: acct.isPrimary,
    };
}
/**
 * Pure deterministic paycheck split calculator returning exact rupee payouts per bank.
 * Guarantees sum(payouts) === netPay (exact 2-decimal precision, any 1-paise residual allocated to primary account).
 */
function computePaycheckSplitPreview(netPayInput, splits) {
    const netPay = round2(Math.max(0, Number(netPayInput) || 0));
    if (!Array.isArray(splits) || splits.length === 0) {
        return { netPay, totalAllocated: 0, unallocatedRemainder: netPay, shortfall: false, payouts: [] };
    }
    const hasFixed = splits.some((s) => s.splitType === "fixed");
    const primaryIdx = Math.max(0, splits.findIndex((s) => s.isPrimary));
    const amounts = new Array(splits.length).fill(0);
    let shortfall = false;
    if (!hasFixed) {
        // Pure percentage split across all accounts
        let allocated = 0;
        for (let i = 0; i < splits.length; i++) {
            if (i === primaryIdx)
                continue;
            const amt = round2((netPay * Number(splits[i].value || 0)) / 100);
            amounts[i] = amt;
            allocated = round2(allocated + amt);
        }
        amounts[primaryIdx] = round2(Math.max(0, netPay - allocated));
    }
    else {
        // Fixed splits first (non-primary fixed accounts get priority), then remainder distributed to percentage accounts or primary
        let remaining = netPay;
        const pctIndices = [];
        for (let i = 0; i < splits.length; i++) {
            const s = splits[i];
            if (s.splitType === "fixed" && !s.isPrimary) {
                const wanted = round2(Math.max(0, Number(s.value || 0)));
                if (wanted > remaining) {
                    shortfall = true;
                    amounts[i] = remaining;
                    remaining = 0;
                }
                else {
                    amounts[i] = wanted;
                    remaining = round2(remaining - wanted);
                }
            }
            else if (s.splitType === "percentage") {
                pctIndices.push(i);
            }
        }
        if (pctIndices.length > 0) {
            let pctAllocated = 0;
            const anchorIdx = pctIndices.includes(primaryIdx) ? primaryIdx : pctIndices[0];
            for (const idx of pctIndices) {
                if (idx === anchorIdx)
                    continue;
                const amt = round2((remaining * Number(splits[idx].value || 0)) / 100);
                amounts[idx] = amt;
                pctAllocated = round2(pctAllocated + amt);
            }
            amounts[anchorIdx] = round2(Math.max(0, remaining - pctAllocated));
        }
        else {
            // Remainder goes directly to Primary account
            amounts[primaryIdx] = remaining;
        }
    }
    const payouts = splits.map((s, idx) => {
        const payoutAmount = round2(amounts[idx]);
        const masked = s.accountNumberMasked || maskBankAccountNumber(s.accountNumber);
        return {
            id: s.id || `bs-${idx + 1}`,
            accountHolder: s.accountHolder,
            bankName: s.bankName,
            accountNumber: masked,
            accountNumberMasked: masked,
            ifsc: String(s.ifsc || "").toUpperCase(),
            splitType: s.splitType,
            value: round2(Number(s.value || 0)),
            isPrimary: Boolean(s.isPrimary),
            payoutAmount,
            effectiveSharePct: netPay > 0 ? round2((payoutAmount / netPay) * 100) : 0,
        };
    });
    const totalAllocated = round2(payouts.reduce((s, p) => s + p.payoutAmount, 0));
    const unallocatedRemainder = round2(Math.max(0, netPay - totalAllocated));
    return {
        netPay,
        totalAllocated,
        unallocatedRemainder,
        shortfall,
        payouts,
    };
}
function bankSplitKey(employeeId) {
    return `bank_splits_${employeeId}`;
}
async function resolveEmployeeLatestNetPay(db, tenantId, employee) {
    const latestSlip = db.payslip?.findFirst
        ? await db.payslip
            .findFirst({
            where: { tenantId, employeeId: employee.id, isPublished: true },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        })
            .catch(() => null)
        : null;
    if (latestSlip && Number(latestSlip.netSalary || 0) > 0) {
        return round2(Number(latestSlip.netSalary));
    }
    const assignment = db.employeeSalaryAssignment?.findFirst
        ? await db.employeeSalaryAssignment
            .findFirst({
            where: { tenantId, employeeId: employee.id, isCurrent: true },
        })
            .catch(() => null)
        : null;
    const grossFallback = Number(assignment?.ctcMonthly || employee?.salary || 0);
    return grossFallback > 0 ? round2(grossFallback * 0.85) : 50000;
}
async function getEmployeeBankSplits(tenantId, employee) {
    const db = (0, tenant_context_1.getTenantDb)();
    const stored = await readTenantSettingJson(db, tenantId, bankSplitKey(employee.id));
    let publicSplits;
    if (Array.isArray(stored) && stored.length > 0) {
        publicSplits = stored.map(toPublicBankSplit);
    }
    else if (employee.bankAccount && employee.bankIfsc) {
        const masked = maskBankAccountNumber(String(employee.bankAccount));
        publicSplits = [
            {
                id: "primary-default",
                accountHolder: `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || "Employee",
                bankName: String(employee.bankName || "Primary Salary Bank"),
                accountNumber: masked,
                accountNumberMasked: masked,
                ifsc: String(employee.bankIfsc || "").toUpperCase(),
                splitType: "percentage",
                value: 100,
                isPrimary: true,
            },
        ];
    }
    else {
        publicSplits = [];
    }
    const latestNetPay = await resolveEmployeeLatestNetPay(db, tenantId, employee);
    const preview = computePaycheckSplitPreview(latestNetPay, publicSplits);
    return {
        employeeId: employee.id,
        employeeCode: employee.employeeCode || "",
        employeeName: `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.id,
        maxAccounts: exports.MAX_BANK_SPLITS,
        splits: publicSplits,
        latestNetPay,
        preview,
    };
}
async function saveEmployeeBankSplits(tenantId, employee, rawSplits, actor) {
    const db = (0, tenant_context_1.getTenantDb)();
    const existing = (await readTenantSettingJson(db, tenantId, bankSplitKey(employee.id))) || [];
    const existingById = new Map(existing.map((a) => [a.id, a]));
    if (!existingById.has("primary-default") && employee.bankAccount && employee.bankIfsc) {
        const rawPrimary = String(employee.bankAccount).trim().replace(/\s+/g, "");
        const ifscPrimary = String(employee.bankIfsc).trim().toUpperCase();
        existingById.set("primary-default", {
            id: "primary-default",
            accountHolder: `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || "Employee",
            bankName: String(employee.bankName || "Primary Salary Bank"),
            accountNumberMasked: maskBankAccountNumber(rawPrimary),
            accountNumberLast4: rawPrimary.slice(-4),
            accountNumberHash: crypto_1.default.createHash("sha256").update(`${ifscPrimary}:${rawPrimary}`).digest("hex"),
            accountNumberEncrypted: encryptSettlementAccountNumber(rawPrimary),
            ifsc: ifscPrimary,
            splitType: "percentage",
            value: 100,
            isPrimary: true,
        });
    }
    const validated = validateBankSplits(rawSplits, existingById);
    await writeTenantSettingJson(db, tenantId, bankSplitKey(employee.id), validated, actor.actorId);
    const publicSplits = validated.map(toPublicBankSplit);
    const latestNetPay = await resolveEmployeeLatestNetPay(db, tenantId, employee);
    const preview = computePaycheckSplitPreview(latestNetPay, publicSplits);
    await audit_service_1.AuditService.log({
        tenantId,
        actorId: actor.actorId,
        actorEmail: actor.actorEmail,
        action: "EMPLOYEE_BANK_SPLITS_UPDATED",
        entityType: "EmployeeBankSplits",
        entityId: employee.id,
        details: {
            accountCount: publicSplits.length,
            accounts: publicSplits.map((s) => ({
                bankName: s.bankName,
                accountNumberMasked: s.accountNumberMasked,
                ifsc: s.ifsc,
                splitType: s.splitType,
                value: s.value,
                isPrimary: s.isPrimary,
            })),
        },
    }).catch(() => { });
    return {
        employeeId: employee.id,
        maxAccounts: exports.MAX_BANK_SPLITS,
        splits: publicSplits,
        latestNetPay,
        preview,
    };
}
/**
 * Server-only settlement helper used strictly inside BankPayoutService / bank advice export
 * to resolve unmasked bank split account numbers for payout file generation.
 * NEVER expose the return payload of this function on public API responses.
 */
async function getEmployeeBankSplitsForPayout(tenantId, employeeIds) {
    const uniqueIds = Array.from(new Set((employeeIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
    if (uniqueIds.length === 0)
        return {};
    const db = resolvePhase3Db();
    const keyToEmpId = new Map();
    const keys = [];
    for (const empId of uniqueIds) {
        const k = bankSplitKey(empId);
        keyToEmpId.set(k, empId);
        keys.push(k);
    }
    const rawByEmp = new Map();
    if (typeof db?.setting?.findMany === "function") {
        const rows = await db.setting
            .findMany({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: SETTING_GROUP,
                key: { in: keys },
            },
        })
            .catch(() => []);
        for (const row of rows || []) {
            const empId = keyToEmpId.get(String(row?.key || ""));
            if (empId && Array.isArray(row?.valueJson) && row.valueJson.length > 0) {
                rawByEmp.set(empId, row.valueJson);
            }
        }
    }
    else if (typeof db?.setting?.findFirst === "function") {
        for (const empId of uniqueIds) {
            const stored = await readTenantSettingJson(db, tenantId, bankSplitKey(empId));
            if (Array.isArray(stored) && stored.length > 0) {
                rawByEmp.set(empId, stored);
            }
        }
    }
    const result = {};
    for (const [empId, storedSplits] of rawByEmp.entries()) {
        const resolved = storedSplits.map((acct) => {
            const decrypted = decryptSettlementAccountNumber(acct.accountNumberEncrypted) ||
                (typeof acct.accountNumberRaw === "string" ? String(acct.accountNumberRaw).trim() : "") ||
                "";
            return {
                id: acct.id,
                accountHolder: acct.accountHolder,
                bankName: acct.bankName,
                accountNumber: decrypted,
                accountNumberMasked: acct.accountNumberMasked,
                accountNumberLast4: acct.accountNumberLast4,
                ifsc: String(acct.ifsc || "").toUpperCase(),
                splitType: acct.splitType,
                value: round2(Number(acct.value || 0)),
                isPrimary: Boolean(acct.isPrimary),
            };
        });
        if (resolved.length > 0) {
            result[empId] = resolved;
        }
    }
    return result;
}
exports.PayrollPhase3Service = {
    getAutoPilotConfigAndState,
    updateAutoPilotConfig,
    evaluateAutoPilotRun,
    cancelAutoPilotWindow,
    runScheduledAutopilotSweep,
    deltaRecalcEmployeePayslip,
    listRunDeltas,
    getTenantFbpConfig,
    updateTenantFbpConfig,
    computeEmployeeAnnualFbpEnvelope,
    getEmployeeFbpDashboard,
    saveEmployeeFbpDeclaration,
    submitEmployeeFbpClaim,
    listTenantFbpDeclarationsAndClaims,
    reviewFbpClaim,
    getApprovedFbpClaimsForPeriod,
    markFbpClaimsPaidInPayroll,
    maskBankAccountNumber,
    validateBankSplits,
    toPublicBankSplit,
    computePaycheckSplitPreview,
    getEmployeeBankSplits,
    saveEmployeeBankSplits,
    getEmployeeBankSplitsForPayout,
};
