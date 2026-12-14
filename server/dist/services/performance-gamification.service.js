"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceGamificationService = exports.PrismaGamificationStore = exports.InMemoryGamificationStore = exports.DEFAULT_MAX_POINTS_PER_AWARD = exports.DEFAULT_XP_CONVERSION_RATE = exports.DEFAULT_MONTHLY_TEAM_POINT_BUDGET = exports.PerformanceGamificationError = exports.DEFAULT_LEVEL_THRESHOLDS = exports.GAMIFICATION_TIERS = exports.GAMIFICATION_LEDGER_KEY = exports.GAMIFICATION_BUDGET_CONFIG_KEY = exports.GAMIFICATION_SETTING_GROUP = void 0;
exports.computeGamificationLevel = computeGamificationLevel;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
/**
 * MASTERHRMS — Performance Gamification Service (Plan 2.2)
 *
 * Tenant-scoped dual-currency Team Points -> XP Budget -> Leaderboard engine.
 *
 * Architectural & Security Invariants:
 *  - Persisted in tenant-scoped Prisma `setting` rows (group `performance_gamification`,
 *    scope `TENANT`, scopeId = `tenantId`) with zero destructive DB migrations.
 *  - Anti-self-award guard rejects `fromEmployeeId === toEmployeeId` with HTTP 400.
 *  - Per-award cap (`points > 0 && points <= maxPointsPerAward`) rejects invalid/excessive
 *    awards with HTTP 400.
 *  - Monthly manager/sender point budget cap rejects over-budget awards with HTTP 422.
 *  - Append-only immutable transaction ledger: historical award & conversion records are
 *    never modified or deleted, and prospective `xpConversionRate` changes never rewrite
 *    previously converted XP totals.
 *  - Injectable `GamificationStore` enables deterministic Vitest tests with zero live DB.
 */
exports.GAMIFICATION_SETTING_GROUP = "performance_gamification";
exports.GAMIFICATION_BUDGET_CONFIG_KEY = "gamification_budget_config";
exports.GAMIFICATION_LEDGER_KEY = "gamification_ledger";
exports.GAMIFICATION_TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Apex"];
exports.DEFAULT_LEVEL_THRESHOLDS = {
    Bronze: 0,
    Silver: 500,
    Gold: 1500,
    Platinum: 3500,
    Apex: 7500,
};
class PerformanceGamificationError extends Error {
    statusCode;
    status;
    code;
    details;
    constructor(message, statusCode = 400, code = "GAMIFICATION_ERROR", details) {
        super(message);
        this.name = "PerformanceGamificationError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = code;
        this.details = details;
    }
}
exports.PerformanceGamificationError = PerformanceGamificationError;
exports.DEFAULT_MONTHLY_TEAM_POINT_BUDGET = 500;
exports.DEFAULT_XP_CONVERSION_RATE = 10;
exports.DEFAULT_MAX_POINTS_PER_AWARD = 100;
const MAX_MONTHLY_BUDGET_CAP = 1_000_000;
const MAX_XP_CONVERSION_RATE_CAP = 10_000;
const MAX_LEADERBOARD_LIMIT = 500;
const DEFAULT_LEADERBOARD_LIMIT = 50;
function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
}
function getMonthKey(date = new Date()) {
    return date.toISOString().slice(0, 7);
}
function requireTenantId(tenantId) {
    const cleaned = String(tenantId || "").trim();
    if (!cleaned) {
        throw new PerformanceGamificationError("Tenant context is required for performance gamification.", 400, "TENANT_REQUIRED");
    }
    return cleaned;
}
function formatFullName(meta) {
    const joined = `${meta.firstName || ""} ${meta.lastName || ""}`.trim();
    return joined || meta.email || meta.employeeCode || meta.id;
}
function normalizeThresholds(incoming, base = exports.DEFAULT_LEVEL_THRESHOLDS) {
    const next = {
        Bronze: incoming?.Bronze !== undefined ? Number(incoming.Bronze) : base.Bronze,
        Silver: incoming?.Silver !== undefined ? Number(incoming.Silver) : base.Silver,
        Gold: incoming?.Gold !== undefined ? Number(incoming.Gold) : base.Gold,
        Platinum: incoming?.Platinum !== undefined ? Number(incoming.Platinum) : base.Platinum,
        Apex: incoming?.Apex !== undefined ? Number(incoming.Apex) : base.Apex,
    };
    for (const tier of exports.GAMIFICATION_TIERS) {
        const val = next[tier];
        if (!Number.isFinite(val) || val < 0) {
            throw new PerformanceGamificationError(`Level threshold for ${tier} must be a non-negative finite number.`, 400, "INVALID_BUDGET_CONFIG");
        }
        next[tier] = Math.round(val);
    }
    if (!(next.Bronze <= next.Silver &&
        next.Silver < next.Gold &&
        next.Gold < next.Platinum &&
        next.Platinum < next.Apex)) {
        throw new PerformanceGamificationError("Level thresholds must strictly increase from Silver through Apex (Bronze <= Silver < Gold < Platinum < Apex).", 400, "INVALID_BUDGET_CONFIG");
    }
    return next;
}
function defaultBudgetConfig(tenantId) {
    return {
        tenantId,
        monthlyTeamPointBudget: exports.DEFAULT_MONTHLY_TEAM_POINT_BUDGET,
        xpConversionRate: exports.DEFAULT_XP_CONVERSION_RATE,
        maxPointsPerAward: exports.DEFAULT_MAX_POINTS_PER_AWARD,
        levelThresholds: { ...exports.DEFAULT_LEVEL_THRESHOLDS },
        updatedAt: null,
        updatedBy: null,
    };
}
function normalizeStoredBudgetConfig(tenantId, raw) {
    const fallback = defaultBudgetConfig(tenantId);
    if (!raw || typeof raw !== "object")
        return fallback;
    const obj = raw;
    const monthlyTeamPointBudget = Number.isFinite(Number(obj.monthlyTeamPointBudget)) && Number(obj.monthlyTeamPointBudget) >= 1
        ? Math.min(MAX_MONTHLY_BUDGET_CAP, Math.round(Number(obj.monthlyTeamPointBudget)))
        : fallback.monthlyTeamPointBudget;
    const xpConversionRate = Number.isFinite(Number(obj.xpConversionRate)) && Number(obj.xpConversionRate) >= 1
        ? Math.min(MAX_XP_CONVERSION_RATE_CAP, Number(obj.xpConversionRate))
        : fallback.xpConversionRate;
    const maxPointsPerAward = Number.isFinite(Number(obj.maxPointsPerAward)) && Number(obj.maxPointsPerAward) >= 1
        ? Math.min(monthlyTeamPointBudget, Math.round(Number(obj.maxPointsPerAward)))
        : Math.min(monthlyTeamPointBudget, fallback.maxPointsPerAward);
    let levelThresholds = { ...exports.DEFAULT_LEVEL_THRESHOLDS };
    try {
        if (obj.levelThresholds && typeof obj.levelThresholds === "object") {
            levelThresholds = normalizeThresholds(obj.levelThresholds, exports.DEFAULT_LEVEL_THRESHOLDS);
        }
    }
    catch {
        levelThresholds = { ...exports.DEFAULT_LEVEL_THRESHOLDS };
    }
    return {
        tenantId,
        monthlyTeamPointBudget,
        xpConversionRate,
        maxPointsPerAward,
        levelThresholds,
        updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : null,
        updatedBy: typeof obj.updatedBy === "string" ? obj.updatedBy : null,
    };
}
function normalizeLedger(raw, tenantId) {
    if (!raw || typeof raw !== "object") {
        return { version: 1, transactions: [] };
    }
    const obj = raw;
    const txs = Array.isArray(obj.transactions) ? obj.transactions : [];
    const clean = [];
    for (const item of txs) {
        if (!item || typeof item !== "object")
            continue;
        // Enforce tenant fail-closed isolation even if corrupted JSON were ever encountered
        if (item.tenantId && item.tenantId !== tenantId)
            continue;
        if (item.type !== "AWARD_POINTS" && item.type !== "CONVERT_XP")
            continue;
        clean.push(Object.freeze({
            id: String(item.id || ""),
            tenantId,
            type: item.type,
            monthKey: String(item.monthKey || String(item.createdAt || "").slice(0, 7)),
            fromEmployeeId: item.fromEmployeeId ? String(item.fromEmployeeId) : null,
            toEmployeeId: String(item.toEmployeeId || ""),
            points: Number(item.points || 0),
            xpDelta: Number(item.xpDelta || 0),
            conversionRateApplied: item.conversionRateApplied !== null && item.conversionRateApplied !== undefined
                ? Number(item.conversionRateApplied)
                : null,
            category: String(item.category || "Collaboration"),
            reason: String(item.reason || ""),
            createdAt: String(item.createdAt || new Date(0).toISOString()),
        }));
    }
    return {
        version: Number(obj.version || 1),
        transactions: clean,
    };
}
function computeGamificationLevel(xpTotal, thresholds = exports.DEFAULT_LEVEL_THRESHOLDS) {
    const safeXp = Math.max(0, Number.isFinite(xpTotal) ? xpTotal : 0);
    let tierIndex = 0;
    for (let i = exports.GAMIFICATION_TIERS.length - 1; i >= 0; i--) {
        const tier = exports.GAMIFICATION_TIERS[i];
        if (safeXp >= thresholds[tier]) {
            tierIndex = i;
            break;
        }
    }
    const level = exports.GAMIFICATION_TIERS[tierIndex];
    const nextLevel = tierIndex < exports.GAMIFICATION_TIERS.length - 1 ? exports.GAMIFICATION_TIERS[tierIndex + 1] : null;
    const xpForCurrentLevel = thresholds[level];
    const xpForNextLevel = nextLevel ? thresholds[nextLevel] : null;
    const xpToNextLevel = xpForNextLevel !== null ? Math.max(0, xpForNextLevel - safeXp) : 0;
    let levelProgressPercent = 100;
    if (xpForNextLevel !== null) {
        const span = Math.max(1, xpForNextLevel - xpForCurrentLevel);
        const progressed = Math.max(0, safeXp - xpForCurrentLevel);
        levelProgressPercent = Math.min(100, Math.max(0, Math.round((progressed / span) * 100)));
    }
    return {
        level,
        levelNumber: tierIndex + 1,
        nextLevel,
        xpForCurrentLevel,
        xpForNextLevel,
        xpToNextLevel,
        levelProgressPercent,
    };
}
function matchesPeriod(tx, period, now) {
    const normalized = String(period || "all").trim().toLowerCase();
    if (!normalized || normalized === "all" || normalized === "all_time") {
        return true;
    }
    if (/^\d{4}-\d{2}$/.test(normalized)) {
        return tx.monthKey === normalized;
    }
    const txDate = new Date(tx.createdAt);
    if (Number.isNaN(txDate.getTime())) {
        return false;
    }
    const nowYear = now.getUTCFullYear();
    const nowMonth = now.getUTCMonth();
    if (normalized === "month" || normalized === "monthly") {
        return tx.monthKey === getMonthKey(now);
    }
    if (normalized === "quarter" || normalized === "quarterly") {
        const nowQuarter = Math.floor(nowMonth / 3);
        const txQuarter = Math.floor(txDate.getUTCMonth() / 3);
        return txDate.getUTCFullYear() === nowYear && txQuarter === nowQuarter;
    }
    if (normalized === "year" || normalized === "yearly" || normalized === "annual") {
        return txDate.getUTCFullYear() === nowYear;
    }
    return true;
}
/**
 * In-memory tenant-isolated store for deterministic Vitest tests and sandbox execution.
 */
class InMemoryGamificationStore {
    settings = new Map();
    employees = new Map();
    settingKey(tenantId, key) {
        return `${tenantId}::${key}`;
    }
    seedEmployees(tenantId, list) {
        const bucket = this.employees.get(tenantId) || new Map();
        for (const emp of list) {
            bucket.set(emp.id, deepClone({ status: "active", ...emp }));
        }
        this.employees.set(tenantId, bucket);
    }
    clear() {
        this.settings.clear();
        this.employees.clear();
    }
    async getSetting(tenantId, key) {
        const val = this.settings.get(this.settingKey(tenantId, key));
        if (val === undefined || val === null)
            return null;
        return deepClone(val);
    }
    async setSetting(tenantId, key, value) {
        this.settings.set(this.settingKey(tenantId, key), deepClone(value));
    }
    async listActiveEmployees(tenantId, filters) {
        const bucket = this.employees.get(tenantId);
        if (!bucket)
            return [];
        const deptFilter = filters?.departmentId ? String(filters.departmentId).trim() : "";
        const results = [];
        for (const emp of bucket.values()) {
            if (emp.status && emp.status !== "active")
                continue;
            if (deptFilter &&
                deptFilter !== "all" &&
                emp.departmentId !== deptFilter &&
                String(emp.departmentName || "").toLowerCase() !== deptFilter.toLowerCase()) {
                continue;
            }
            results.push(deepClone(emp));
        }
        return results;
    }
    async getEmployeeById(tenantId, employeeId) {
        const bucket = this.employees.get(tenantId);
        if (!bucket)
            return null;
        const found = bucket.get(employeeId);
        return found ? deepClone(found) : null;
    }
}
exports.InMemoryGamificationStore = InMemoryGamificationStore;
/**
 * Production tenant-scoped Prisma store backed by `Setting` (group `performance_gamification`)
 * and `Employee` metadata queries.
 */
class PrismaGamificationStore {
    async getSetting(tenantId, key) {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.GAMIFICATION_SETTING_GROUP,
                key,
            },
        });
        if (!row || row.valueJson === null || row.valueJson === undefined) {
            return null;
        }
        return deepClone(row.valueJson);
    }
    async setSetting(tenantId, key, value, updatedBy) {
        await prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key,
                },
            },
            update: {
                group: exports.GAMIFICATION_SETTING_GROUP,
                valueJson: value,
                valueType: "json",
                isSecret: false,
                version: { increment: 1 },
                updatedBy: updatedBy || null,
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.GAMIFICATION_SETTING_GROUP,
                key,
                valueJson: value,
                valueType: "json",
                isSecret: false,
                version: 1,
                updatedBy: updatedBy || null,
            },
        });
    }
    async listActiveEmployees(tenantId, filters) {
        const deptFilter = filters?.departmentId ? String(filters.departmentId).trim() : "";
        const where = {
            tenantId,
            status: "active",
        };
        if (deptFilter && deptFilter !== "all") {
            where.OR = [
                { departmentId: deptFilter },
                { department: { name: { equals: deptFilter, mode: "insensitive" } } },
            ];
        }
        const employees = await prisma.employee.findMany({
            where,
            select: {
                id: true,
                userId: true,
                firstName: true,
                lastName: true,
                email: true,
                employeeCode: true,
                position: true,
                departmentId: true,
                designationId: true,
                status: true,
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                user: { select: { profile: { select: { avatarUrl: true } } } },
            },
            orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        });
        return employees.map((e) => ({
            id: e.id,
            userId: e.userId ?? null,
            firstName: e.firstName,
            lastName: e.lastName,
            email: e.email ?? null,
            employeeCode: e.employeeCode ?? null,
            position: e.position ?? null,
            departmentId: e.departmentId ?? null,
            departmentName: e.department?.name ?? null,
            designationId: e.designationId ?? null,
            designationName: e.designation?.name ?? e.position ?? null,
            avatarUrl: e.user?.profile?.avatarUrl ?? null,
            status: e.status ?? "active",
        }));
    }
    async getEmployeeById(tenantId, employeeId) {
        const e = await prisma.employee.findFirst({
            where: { tenantId, id: employeeId },
            select: {
                id: true,
                userId: true,
                firstName: true,
                lastName: true,
                email: true,
                employeeCode: true,
                position: true,
                departmentId: true,
                designationId: true,
                status: true,
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                user: { select: { profile: { select: { avatarUrl: true } } } },
            },
        });
        if (!e)
            return null;
        return {
            id: e.id,
            userId: e.userId ?? null,
            firstName: e.firstName,
            lastName: e.lastName,
            email: e.email ?? null,
            employeeCode: e.employeeCode ?? null,
            position: e.position ?? null,
            departmentId: e.departmentId ?? null,
            departmentName: e.department?.name ?? null,
            designationId: e.designationId ?? null,
            designationName: e.designation?.name ?? e.position ?? null,
            avatarUrl: e.user?.profile?.avatarUrl ?? null,
            status: e.status ?? "active",
        };
    }
}
exports.PrismaGamificationStore = PrismaGamificationStore;
function createEmptyMetrics() {
    return {
        teamPointsBalance: 0,
        xpTotal: 0,
        lifetimePointsReceived: 0,
        lifetimePointsAwarded: 0,
        lifetimePointsConverted: 0,
        awardsReceivedCount: 0,
        conversionsCount: 0,
    };
}
function aggregateTransactions(transactions) {
    const map = new Map();
    const ensure = (id) => {
        let m = map.get(id);
        if (!m) {
            m = createEmptyMetrics();
            map.set(id, m);
        }
        return m;
    };
    for (const tx of transactions) {
        if (tx.type === "AWARD_POINTS") {
            if (tx.toEmployeeId) {
                const recipient = ensure(tx.toEmployeeId);
                recipient.teamPointsBalance += tx.points;
                recipient.lifetimePointsReceived += tx.points;
                recipient.awardsReceivedCount += 1;
            }
            if (tx.fromEmployeeId) {
                const sender = ensure(tx.fromEmployeeId);
                sender.lifetimePointsAwarded += tx.points;
            }
        }
        else if (tx.type === "CONVERT_XP") {
            if (tx.toEmployeeId) {
                const owner = ensure(tx.toEmployeeId);
                owner.teamPointsBalance = Math.max(0, owner.teamPointsBalance - tx.points);
                owner.xpTotal += tx.xpDelta;
                owner.lifetimePointsConverted += tx.points;
                owner.conversionsCount += 1;
            }
        }
    }
    return map;
}
function computeMonthlySpent(transactions, fromEmployeeId, monthKey) {
    let spent = 0;
    for (const tx of transactions) {
        if (tx.type === "AWARD_POINTS" &&
            tx.fromEmployeeId === fromEmployeeId &&
            tx.monthKey === monthKey) {
            spent += tx.points;
        }
    }
    return spent;
}
class PerformanceGamificationService {
    static activeStore = new PrismaGamificationStore();
    store;
    constructor(store) {
        this.store = store || PerformanceGamificationService.activeStore;
    }
    static setStore(store) {
        PerformanceGamificationService.activeStore = store;
    }
    static resetStore() {
        PerformanceGamificationService.activeStore = new PrismaGamificationStore();
    }
    static createInstance(store) {
        return new PerformanceGamificationService(store);
    }
    // ── Static singleton delegates ──────────────────────────────────────────────
    static getBudgetConfig(tenantId) {
        return new PerformanceGamificationService().getBudgetConfig(tenantId);
    }
    static updateBudgetConfig(tenantId, input, updatedBy) {
        return new PerformanceGamificationService().updateBudgetConfig(tenantId, input, updatedBy);
    }
    static awardTeamPoints(tenantId, input) {
        return new PerformanceGamificationService().awardTeamPoints(tenantId, input);
    }
    static convertPointsToXp(tenantId, input) {
        return new PerformanceGamificationService().convertPointsToXp(tenantId, input);
    }
    static getWallet(tenantId, employeeId, now) {
        return new PerformanceGamificationService().getWallet(tenantId, employeeId, now);
    }
    static getLeaderboard(tenantId, options) {
        return new PerformanceGamificationService().getLeaderboard(tenantId, options);
    }
    static getLedgerTransactions(tenantId) {
        return new PerformanceGamificationService().getLedgerTransactions(tenantId);
    }
    // ── Instance methods ────────────────────────────────────────────────────────
    async readLedger(tenantId) {
        const raw = await this.store.getSetting(tenantId, exports.GAMIFICATION_LEDGER_KEY);
        return normalizeLedger(raw, tenantId);
    }
    async appendLedgerTransaction(tenantId, ledger, transaction, updatedBy) {
        // Strictly append-only: never mutate prior transaction entries
        const nextLedger = {
            version: ledger.version + 1,
            transactions: [...ledger.transactions, Object.freeze({ ...transaction })],
        };
        await this.store.setSetting(tenantId, exports.GAMIFICATION_LEDGER_KEY, nextLedger, updatedBy || null);
        return nextLedger;
    }
    async getLedgerTransactions(tenantId) {
        const tid = requireTenantId(tenantId);
        const ledger = await this.readLedger(tid);
        return ledger.transactions.map((tx) => Object.freeze({ ...tx }));
    }
    async getBudgetConfig(tenantId) {
        const tid = requireTenantId(tenantId);
        const raw = await this.store.getSetting(tid, exports.GAMIFICATION_BUDGET_CONFIG_KEY);
        return normalizeStoredBudgetConfig(tid, raw);
    }
    async updateBudgetConfig(tenantId, input, updatedBy) {
        const tid = requireTenantId(tenantId);
        const current = await this.getBudgetConfig(tid);
        const nextMonthlyBudget = input.monthlyTeamPointBudget !== undefined
            ? Number(input.monthlyTeamPointBudget)
            : current.monthlyTeamPointBudget;
        if (!Number.isFinite(nextMonthlyBudget) ||
            !Number.isInteger(nextMonthlyBudget) ||
            nextMonthlyBudget < 1 ||
            nextMonthlyBudget > MAX_MONTHLY_BUDGET_CAP) {
            throw new PerformanceGamificationError(`monthlyTeamPointBudget must be a positive integer between 1 and ${MAX_MONTHLY_BUDGET_CAP}.`, 400, "INVALID_BUDGET_CONFIG");
        }
        const nextConversionRate = input.xpConversionRate !== undefined
            ? Number(input.xpConversionRate)
            : current.xpConversionRate;
        if (!Number.isFinite(nextConversionRate) ||
            nextConversionRate < 1 ||
            nextConversionRate > MAX_XP_CONVERSION_RATE_CAP) {
            throw new PerformanceGamificationError(`xpConversionRate must be a finite number between 1 and ${MAX_XP_CONVERSION_RATE_CAP}.`, 400, "INVALID_BUDGET_CONFIG");
        }
        const nextMaxPointsPerAward = input.maxPointsPerAward !== undefined
            ? Number(input.maxPointsPerAward)
            : Math.min(current.maxPointsPerAward, nextMonthlyBudget);
        if (!Number.isFinite(nextMaxPointsPerAward) ||
            !Number.isInteger(nextMaxPointsPerAward) ||
            nextMaxPointsPerAward < 1 ||
            nextMaxPointsPerAward > nextMonthlyBudget) {
            throw new PerformanceGamificationError(`maxPointsPerAward must be a positive integer between 1 and monthlyTeamPointBudget (${nextMonthlyBudget}).`, 400, "INVALID_BUDGET_CONFIG");
        }
        const nextThresholds = input.levelThresholds
            ? normalizeThresholds(input.levelThresholds, current.levelThresholds)
            : { ...current.levelThresholds };
        const updated = {
            tenantId: tid,
            monthlyTeamPointBudget: nextMonthlyBudget,
            xpConversionRate: Number(nextConversionRate.toFixed(2)),
            maxPointsPerAward: nextMaxPointsPerAward,
            levelThresholds: nextThresholds,
            updatedAt: new Date().toISOString(),
            updatedBy: updatedBy ? String(updatedBy) : current.updatedBy,
        };
        await this.store.setSetting(tid, exports.GAMIFICATION_BUDGET_CONFIG_KEY, updated, updatedBy || null);
        return deepClone(updated);
    }
    async awardTeamPoints(tenantId, input) {
        const tid = requireTenantId(tenantId);
        const fromEmployeeId = String(input?.fromEmployeeId || "").trim();
        const toEmployeeId = String(input?.toEmployeeId || "").trim();
        const points = Number(input?.points);
        const category = String(input?.category || "Collaboration").trim().slice(0, 80) || "Collaboration";
        const reason = String(input?.reason || "Team recognition").trim().slice(0, 500) || "Team recognition";
        const now = input?.now instanceof Date && !Number.isNaN(input.now.getTime()) ? input.now : new Date();
        if (!fromEmployeeId || !toEmployeeId) {
            throw new PerformanceGamificationError("Both fromEmployeeId and toEmployeeId are required.", 400, "VALIDATION_ERROR");
        }
        // Anti-self-award guard (HTTP 400)
        if (fromEmployeeId === toEmployeeId) {
            throw new PerformanceGamificationError("Employees cannot award Team Points to themselves.", 400, "SELF_AWARD_FORBIDDEN", { fromEmployeeId, toEmployeeId });
        }
        // Positive integer points guard (HTTP 400)
        if (!Number.isFinite(points) || !Number.isInteger(points) || points <= 0) {
            throw new PerformanceGamificationError("Team Points awarded must be a positive whole number.", 400, "INVALID_POINTS", { points: input?.points });
        }
        const [config, ledger] = await Promise.all([
            this.getBudgetConfig(tid),
            this.readLedger(tid),
        ]);
        if (points > config.maxPointsPerAward) {
            throw new PerformanceGamificationError(`Award exceeds maximum points per recognition (${config.maxPointsPerAward} pts).`, 400, "MAX_POINTS_PER_AWARD_EXCEEDED", {
                requestedPoints: points,
                maxPointsPerAward: config.maxPointsPerAward,
            });
        }
        const monthKey = getMonthKey(now);
        const spentThisMonth = computeMonthlySpent(ledger.transactions, fromEmployeeId, monthKey);
        const remainingBudget = Math.max(0, config.monthlyTeamPointBudget - spentThisMonth);
        // Monthly manager/sender point budget guard (HTTP 422)
        if (spentThisMonth + points > config.monthlyTeamPointBudget) {
            throw new PerformanceGamificationError(`Monthly Team Points budget exceeded for ${monthKey}. Remaining budget: ${remainingBudget} pts, requested: ${points} pts.`, 422, "MONTHLY_BUDGET_EXCEEDED", {
                monthKey,
                monthlyBudget: config.monthlyTeamPointBudget,
                spentThisMonth,
                remainingBudget,
                requestedPoints: points,
            });
        }
        const transaction = Object.freeze({
            id: crypto_1.default.randomUUID(),
            tenantId: tid,
            type: "AWARD_POINTS",
            monthKey,
            fromEmployeeId,
            toEmployeeId,
            points,
            xpDelta: 0,
            conversionRateApplied: null,
            category,
            reason,
            createdAt: now.toISOString(),
        });
        const nextLedger = await this.appendLedgerTransaction(tid, ledger, transaction, fromEmployeeId);
        const metricsMap = aggregateTransactions(nextLedger.transactions);
        const recipientMetrics = metricsMap.get(toEmployeeId) || createEmptyMetrics();
        const levelInfo = computeGamificationLevel(recipientMetrics.xpTotal, config.levelThresholds);
        const newSpent = spentThisMonth + points;
        return {
            transaction: { ...transaction },
            senderMonthlyBudget: {
                monthKey,
                limit: config.monthlyTeamPointBudget,
                spent: newSpent,
                remaining: Math.max(0, config.monthlyTeamPointBudget - newSpent),
                maxPointsPerAward: config.maxPointsPerAward,
            },
            recipientWallet: {
                employeeId: toEmployeeId,
                teamPointsBalance: recipientMetrics.teamPointsBalance,
                xpTotal: recipientMetrics.xpTotal,
                level: levelInfo.level,
                levelNumber: levelInfo.levelNumber,
            },
        };
    }
    async convertPointsToXp(tenantId, input) {
        const tid = requireTenantId(tenantId);
        const employeeId = String(input?.employeeId || "").trim();
        const points = Number(input?.points);
        const now = input?.now instanceof Date && !Number.isNaN(input.now.getTime()) ? input.now : new Date();
        if (!employeeId) {
            throw new PerformanceGamificationError("employeeId is required to convert Team Points to XP.", 400, "VALIDATION_ERROR");
        }
        if (!Number.isFinite(points) || !Number.isInteger(points) || points <= 0) {
            throw new PerformanceGamificationError("Points to convert must be a positive whole number.", 400, "INVALID_POINTS", { points: input?.points });
        }
        const [config, ledger] = await Promise.all([
            this.getBudgetConfig(tid),
            this.readLedger(tid),
        ]);
        const currentMetrics = aggregateTransactions(ledger.transactions).get(employeeId) || createEmptyMetrics();
        if (points > currentMetrics.teamPointsBalance) {
            throw new PerformanceGamificationError(`Insufficient Team Points balance. Available: ${currentMetrics.teamPointsBalance} pts, requested: ${points} pts.`, 422, "INSUFFICIENT_TEAM_POINTS", {
                availablePoints: currentMetrics.teamPointsBalance,
                requestedPoints: points,
            });
        }
        const xpGained = Math.round(points * config.xpConversionRate);
        const monthKey = getMonthKey(now);
        const transaction = Object.freeze({
            id: crypto_1.default.randomUUID(),
            tenantId: tid,
            type: "CONVERT_XP",
            monthKey,
            fromEmployeeId: employeeId,
            toEmployeeId: employeeId,
            points,
            xpDelta: xpGained,
            conversionRateApplied: config.xpConversionRate,
            category: "XP Conversion",
            reason: `Converted ${points} Team Points to ${xpGained} XP at ${config.xpConversionRate}x rate`,
            createdAt: now.toISOString(),
        });
        await this.appendLedgerTransaction(tid, ledger, transaction, employeeId);
        const wallet = await this.getWallet(tid, employeeId, now);
        return {
            transaction: { ...transaction },
            conversionRateApplied: config.xpConversionRate,
            xpGained,
            wallet,
        };
    }
    async getWallet(tenantId, employeeId, now = new Date()) {
        const tid = requireTenantId(tenantId);
        const empId = String(employeeId || "").trim();
        if (!empId) {
            throw new PerformanceGamificationError("employeeId is required.", 400, "VALIDATION_ERROR");
        }
        const [config, ledger, employeeMeta] = await Promise.all([
            this.getBudgetConfig(tid),
            this.readLedger(tid),
            this.store.getEmployeeById(tid, empId),
        ]);
        const metrics = aggregateTransactions(ledger.transactions).get(empId) || createEmptyMetrics();
        const levelInfo = computeGamificationLevel(metrics.xpTotal, config.levelThresholds);
        const monthKey = getMonthKey(now);
        const spentThisMonth = computeMonthlySpent(ledger.transactions, empId, monthKey);
        const recentTransactions = ledger.transactions
            .filter((tx) => tx.toEmployeeId === empId || tx.fromEmployeeId === empId)
            .slice(-25)
            .reverse()
            .map((tx) => ({ ...tx }));
        return {
            tenantId: tid,
            employeeId: empId,
            employee: employeeMeta
                ? {
                    id: employeeMeta.id,
                    fullName: formatFullName(employeeMeta),
                    email: employeeMeta.email ?? null,
                    employeeCode: employeeMeta.employeeCode ?? null,
                    departmentId: employeeMeta.departmentId ?? null,
                    departmentName: employeeMeta.departmentName ?? null,
                    designationName: employeeMeta.designationName ?? employeeMeta.position ?? null,
                    avatarUrl: employeeMeta.avatarUrl ?? null,
                }
                : null,
            teamPointsBalance: metrics.teamPointsBalance,
            xpTotal: metrics.xpTotal,
            ...levelInfo,
            lifetimePointsReceived: metrics.lifetimePointsReceived,
            lifetimePointsAwarded: metrics.lifetimePointsAwarded,
            lifetimePointsConverted: metrics.lifetimePointsConverted,
            monthlyBudget: {
                monthKey,
                limit: config.monthlyTeamPointBudget,
                spent: spentThisMonth,
                remaining: Math.max(0, config.monthlyTeamPointBudget - spentThisMonth),
                maxPointsPerAward: config.maxPointsPerAward,
            },
            xpConversionRate: config.xpConversionRate,
            recentTransactions,
        };
    }
    async getLeaderboard(tenantId, options = {}) {
        const tid = requireTenantId(tenantId);
        const now = options.now instanceof Date && !Number.isNaN(options.now.getTime()) ? options.now : new Date();
        const period = String(options.period || "all").trim() || "all";
        const departmentId = options.departmentId && String(options.departmentId).trim() !== "all"
            ? String(options.departmentId).trim()
            : undefined;
        const rawLimit = options.limit !== undefined ? Number(options.limit) : DEFAULT_LEADERBOARD_LIMIT;
        const limit = Number.isFinite(rawLimit)
            ? Math.min(MAX_LEADERBOARD_LIMIT, Math.max(1, Math.round(rawLimit)))
            : DEFAULT_LEADERBOARD_LIMIT;
        const [config, ledger, activeEmployees] = await Promise.all([
            this.getBudgetConfig(tid),
            this.readLedger(tid),
            this.store.listActiveEmployees(tid, departmentId ? { departmentId } : undefined),
        ]);
        const periodTransactions = ledger.transactions.filter((tx) => matchesPeriod(tx, period, now));
        const metricsMap = aggregateTransactions(periodTransactions);
        const employeeMap = new Map();
        for (const emp of activeEmployees) {
            employeeMap.set(emp.id, emp);
        }
        // Build candidate participant IDs:
        // - Always include all matching active employees.
        // - When unscoped by department, also include any ledger participant IDs (graceful fallback when
        //   employee metadata isn't seeded, e.g., in unit tests or archival rows).
        const participantIds = new Set(employeeMap.keys());
        if (!departmentId) {
            for (const empId of metricsMap.keys()) {
                participantIds.add(empId);
            }
        }
        const unranked = [];
        for (const empId of participantIds) {
            const meta = employeeMap.get(empId);
            const metrics = metricsMap.get(empId) || createEmptyMetrics();
            const levelInfo = computeGamificationLevel(metrics.xpTotal, config.levelThresholds);
            unranked.push({
                employeeId: empId,
                employeeName: meta ? formatFullName(meta) : empId,
                email: meta?.email ?? null,
                employeeCode: meta?.employeeCode ?? null,
                departmentId: meta?.departmentId ?? null,
                departmentName: meta?.departmentName ?? null,
                designationName: meta?.designationName ?? meta?.position ?? null,
                avatarUrl: meta?.avatarUrl ?? null,
                xpTotal: metrics.xpTotal,
                teamPointsBalance: metrics.teamPointsBalance,
                lifetimePointsReceived: metrics.lifetimePointsReceived,
                lifetimePointsAwarded: metrics.lifetimePointsAwarded,
                lifetimePointsConverted: metrics.lifetimePointsConverted,
                awardsReceivedCount: metrics.awardsReceivedCount,
                conversionsCount: metrics.conversionsCount,
                level: levelInfo.level,
                levelNumber: levelInfo.levelNumber,
                nextLevel: levelInfo.nextLevel,
                xpToNextLevel: levelInfo.xpToNextLevel,
                levelProgressPercent: levelInfo.levelProgressPercent,
            });
        }
        // Deterministic leaderboard sorting: xpTotal desc -> teamPointsBalance desc -> lifetimePointsReceived desc -> employeeName asc -> employeeId asc
        unranked.sort((a, b) => {
            if (b.xpTotal !== a.xpTotal)
                return b.xpTotal - a.xpTotal;
            if (b.teamPointsBalance !== a.teamPointsBalance)
                return b.teamPointsBalance - a.teamPointsBalance;
            if (b.lifetimePointsReceived !== a.lifetimePointsReceived) {
                return b.lifetimePointsReceived - a.lifetimePointsReceived;
            }
            const nameDiff = a.employeeName.localeCompare(b.employeeName);
            if (nameDiff !== 0)
                return nameDiff;
            return a.employeeId.localeCompare(b.employeeId);
        });
        const rankedAll = unranked.map((entry, idx) => ({
            rank: idx + 1,
            ...entry,
        }));
        let totalXpAwarded = 0;
        let totalPointsCirculating = 0;
        let totalPointsAwarded = 0;
        let totalAwardsCount = 0;
        let totalConversionsCount = 0;
        for (const entry of rankedAll) {
            totalXpAwarded += entry.xpTotal;
            totalPointsCirculating += entry.teamPointsBalance;
            totalPointsAwarded += entry.lifetimePointsReceived;
            totalAwardsCount += entry.awardsReceivedCount;
            totalConversionsCount += entry.conversionsCount;
        }
        const visibleIdSet = new Set(rankedAll.map((r) => r.employeeId));
        const filteredTxs = departmentId
            ? periodTransactions.filter((tx) => visibleIdSet.has(tx.toEmployeeId) || (tx.fromEmployeeId ? visibleIdSet.has(tx.fromEmployeeId) : false))
            : periodTransactions;
        const recentTransactions = filteredTxs
            .slice(-20)
            .reverse()
            .map((tx) => {
            const fromMeta = tx.fromEmployeeId ? employeeMap.get(tx.fromEmployeeId) : undefined;
            const toMeta = employeeMap.get(tx.toEmployeeId);
            return {
                ...tx,
                fromEmployeeName: tx.fromEmployeeId
                    ? fromMeta
                        ? formatFullName(fromMeta)
                        : tx.fromEmployeeId
                    : null,
                toEmployeeName: toMeta ? formatFullName(toMeta) : tx.toEmployeeId,
            };
        });
        return {
            tenantId: tid,
            period,
            departmentId: departmentId || null,
            config,
            summary: {
                totalParticipants: rankedAll.length,
                totalXpAwarded,
                totalPointsCirculating,
                totalPointsAwarded,
                totalAwardsCount,
                totalConversionsCount,
                topPerformer: rankedAll[0] || null,
            },
            entries: rankedAll.slice(0, limit),
            recentTransactions,
        };
    }
}
exports.PerformanceGamificationService = PerformanceGamificationService;
