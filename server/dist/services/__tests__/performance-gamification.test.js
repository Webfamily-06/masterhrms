"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const performance_gamification_service_1 = require("../performance-gamification.service");
// Mock tenant DB and auth middlewares for HTTP route integration tests
const employeeUserLookup = vitest_1.vi.hoisted(() => new Map());
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../context/tenant-context", () => ({
    getTenantDb: () => ({
        employee: {
            findFirst: vitest_1.vi.fn(async (args) => {
                const tenantId = args?.where?.tenantId;
                const userId = args?.where?.userId;
                if (!tenantId || !userId)
                    return null;
                const empId = employeeUserLookup.get(`${tenantId}::${userId}`);
                return empId ? { id: empId } : null;
            }),
        },
    }),
}));
const hr_performance_routes_1 = require("../../routes/hr-performance.routes");
async function invokeApp(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? {
                        "Content-Type": "application/json",
                        "Content-Length": Buffer.byteLength(payload),
                    }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => {
                        resolve({ status: res.statusCode || 500, json, text });
                    });
                });
            });
            req.on("error", (err) => {
                server.close(() => reject(err));
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("Plan 2.2 — Performance Gamification Engine", () => {
    let store;
    let service;
    const TENANT_A = "tenant-alpha";
    const TENANT_B = "tenant-beta";
    (0, vitest_1.beforeEach)(() => {
        store = new performance_gamification_service_1.InMemoryGamificationStore();
        store.seedEmployees(TENANT_A, [
            {
                id: "emp-mgr-1",
                userId: "user-mgr-1",
                firstName: "Aarav",
                lastName: "Mehta",
                email: "aarav@alpha.test",
                employeeCode: "EMP-001",
                departmentId: "dept-eng",
                departmentName: "Engineering",
                designationName: "Engineering Manager",
            },
            {
                id: "emp-dev-1",
                userId: "user-dev-1",
                firstName: "Priya",
                lastName: "Sharma",
                email: "priya@alpha.test",
                employeeCode: "EMP-002",
                departmentId: "dept-eng",
                departmentName: "Engineering",
                designationName: "Senior Engineer",
            },
            {
                id: "emp-dev-2",
                userId: "user-dev-2",
                firstName: "Rohan",
                lastName: "Verma",
                email: "rohan@alpha.test",
                employeeCode: "EMP-003",
                departmentId: "dept-eng",
                departmentName: "Engineering",
                designationName: "Backend Engineer",
            },
            {
                id: "emp-des-1",
                userId: "user-des-1",
                firstName: "Meera",
                lastName: "Nair",
                email: "meera@alpha.test",
                employeeCode: "EMP-004",
                departmentId: "dept-design",
                departmentName: "Design",
                designationName: "Product Designer",
            },
        ]);
        store.seedEmployees(TENANT_B, [
            {
                id: "emp-beta-1",
                userId: "user-beta-1",
                firstName: "Kabir",
                lastName: "Singh",
                email: "kabir@beta.test",
                employeeCode: "B-001",
                departmentId: "dept-ops",
                departmentName: "Operations",
                designationName: "Ops Lead",
            },
            {
                id: "emp-beta-2",
                userId: "user-beta-2",
                firstName: "Ananya",
                lastName: "Rao",
                email: "ananya@beta.test",
                employeeCode: "B-002",
                departmentId: "dept-ops",
                departmentName: "Operations",
                designationName: "Operations Analyst",
            },
        ]);
        service = performance_gamification_service_1.PerformanceGamificationService.createInstance(store);
        performance_gamification_service_1.PerformanceGamificationService.setStore(store);
        employeeUserLookup.clear();
        employeeUserLookup.set(`${TENANT_A}::user-mgr-1`, "emp-mgr-1");
        employeeUserLookup.set(`${TENANT_A}::user-dev-1`, "emp-dev-1");
        employeeUserLookup.set(`${TENANT_A}::user-dev-2`, "emp-dev-2");
        employeeUserLookup.set(`${TENANT_A}::user-des-1`, "emp-des-1");
    });
    (0, vitest_1.afterEach)(() => {
        performance_gamification_service_1.PerformanceGamificationService.resetStore();
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. ANTI-SELF-AWARD & POINT VALIDATION GUARDS
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Anti-self-award & award validation guards", () => {
        (0, vitest_1.it)("rejects self-awards with HTTP 400 SELF_AWARD_FORBIDDEN and leaves ledger untouched", async () => {
            await (0, vitest_1.expect)(service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-dev-1",
                toEmployeeId: "emp-dev-1",
                points: 25,
                category: "Delivery",
                reason: "Self recognition attempt",
            })).rejects.toSatisfy((err) => {
                return (err instanceof performance_gamification_service_1.PerformanceGamificationError &&
                    err.statusCode === 400 &&
                    err.code === "SELF_AWARD_FORBIDDEN");
            });
            const ledger = await service.getLedgerTransactions(TENANT_A);
            (0, vitest_1.expect)(ledger).toHaveLength(0);
        });
        (0, vitest_1.it)("rejects zero, negative, fractional, and above-maxPointsPerAward point values with HTTP 400", async () => {
            await service.updateBudgetConfig(TENANT_A, {
                monthlyTeamPointBudget: 200,
                maxPointsPerAward: 50,
                xpConversionRate: 10,
            });
            for (const badPoints of [0, -10, 12.5, Number.NaN]) {
                await (0, vitest_1.expect)(service.awardTeamPoints(TENANT_A, {
                    fromEmployeeId: "emp-mgr-1",
                    toEmployeeId: "emp-dev-1",
                    points: badPoints,
                    category: "Quality",
                    reason: "Invalid value test",
                })).rejects.toSatisfy((err) => {
                    return (err instanceof performance_gamification_service_1.PerformanceGamificationError &&
                        err.statusCode === 400 &&
                        err.code === "INVALID_POINTS");
                });
            }
            await (0, vitest_1.expect)(service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-1",
                points: 51,
                category: "Quality",
                reason: "Exceeds single-award cap",
            })).rejects.toSatisfy((err) => {
                return (err instanceof performance_gamification_service_1.PerformanceGamificationError &&
                    err.statusCode === 400 &&
                    err.code === "MAX_POINTS_PER_AWARD_EXCEEDED");
            });
            (0, vitest_1.expect)(await service.getLedgerTransactions(TENANT_A)).toHaveLength(0);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. MONTHLY MANAGER POINT BUDGET ENFORCEMENT (HTTP 422)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Monthly manager point budget caps & month rollover", () => {
        (0, vitest_1.it)("enforces monthlyTeamPointBudget with HTTP 422 and resets cleanly on the next month", async () => {
            await service.updateBudgetConfig(TENANT_A, {
                monthlyTeamPointBudget: 120,
                maxPointsPerAward: 80,
                xpConversionRate: 10,
            });
            const novDate = new Date("2026-11-15T10:00:00.000Z");
            const decDate = new Date("2026-12-02T10:00:00.000Z");
            const first = await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-1",
                points: 70,
                category: "Delivery Excellence",
                reason: "Zero-downtime payroll migration",
                now: novDate,
            });
            (0, vitest_1.expect)(first.senderMonthlyBudget.spent).toBe(70);
            (0, vitest_1.expect)(first.senderMonthlyBudget.remaining).toBe(50);
            (0, vitest_1.expect)(first.recipientWallet.teamPointsBalance).toBe(70);
            const second = await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-2",
                points: 50,
                category: "Mentorship",
                reason: "Onboarded new backend engineers",
                now: novDate,
            });
            (0, vitest_1.expect)(second.senderMonthlyBudget.spent).toBe(120);
            (0, vitest_1.expect)(second.senderMonthlyBudget.remaining).toBe(0);
            // Exceeding monthly budget must reject with HTTP 422 MONTHLY_BUDGET_EXCEEDED
            await (0, vitest_1.expect)(service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-des-1",
                points: 10,
                category: "Innovation",
                reason: "Over budget recognition",
                now: novDate,
            })).rejects.toSatisfy((err) => {
                return (err instanceof performance_gamification_service_1.PerformanceGamificationError &&
                    err.statusCode === 422 &&
                    err.code === "MONTHLY_BUDGET_EXCEEDED" &&
                    err.details?.remainingBudget === 0);
            });
            // Next month starts with a fresh budget
            const decAward = await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-des-1",
                points: 60,
                category: "Innovation",
                reason: "New design system components",
                now: decDate,
            });
            (0, vitest_1.expect)(decAward.senderMonthlyBudget.monthKey).toBe("2026-12");
            (0, vitest_1.expect)(decAward.senderMonthlyBudget.spent).toBe(60);
            (0, vitest_1.expect)(decAward.senderMonthlyBudget.remaining).toBe(60);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. XP CONVERSION MATH, LEVEL PROGRESSION & IMMUTABLE LEDGER
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("XP conversion, tier progression & immutable historical ledger", () => {
        (0, vitest_1.it)("computes all 5 tiers accurately (Bronze, Silver, Gold, Platinum, Apex)", () => {
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(0, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Bronze");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(499, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Bronze");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(500, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Silver");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(1500, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Gold");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(3500, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Platinum");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(7500, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).level).toBe("Apex");
            (0, vitest_1.expect)((0, performance_gamification_service_1.computeGamificationLevel)(12000, performance_gamification_service_1.DEFAULT_LEVEL_THRESHOLDS).nextLevel).toBeNull();
        });
        (0, vitest_1.it)("converts Team Points to XP, progresses through tiers, rejects overdraft with 422, and keeps historical ledger immutable", async () => {
            await service.updateBudgetConfig(TENANT_A, {
                monthlyTeamPointBudget: 1000,
                maxPointsPerAward: 500,
                xpConversionRate: 10,
                levelThresholds: {
                    Bronze: 0,
                    Silver: 500,
                    Gold: 1500,
                    Platinum: 3500,
                    Apex: 7500,
                },
            });
            const awardRes = await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-1",
                points: 200,
                category: "Delivery Excellence",
                reason: "Shipped Q4 security hardening",
            });
            const firstTxSnapshot = { ...awardRes.transaction };
            // Convert 60 pts at 10x -> 600 XP (Bronze -> Silver)
            const conv1 = await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-1",
                points: 60,
            });
            (0, vitest_1.expect)(conv1.xpGained).toBe(600);
            (0, vitest_1.expect)(conv1.conversionRateApplied).toBe(10);
            (0, vitest_1.expect)(conv1.wallet.teamPointsBalance).toBe(140);
            (0, vitest_1.expect)(conv1.wallet.xpTotal).toBe(600);
            (0, vitest_1.expect)(conv1.wallet.level).toBe("Silver");
            (0, vitest_1.expect)(conv1.wallet.nextLevel).toBe("Gold");
            (0, vitest_1.expect)(conv1.wallet.xpToNextLevel).toBe(900);
            // Update conversion rate prospectively to 15x — historical 600 XP MUST remain intact
            await service.updateBudgetConfig(TENANT_A, { xpConversionRate: 15 });
            const walletBeforeSecond = await service.getWallet(TENANT_A, "emp-dev-1");
            (0, vitest_1.expect)(walletBeforeSecond.xpTotal).toBe(600);
            // Convert 100 pts at 15x -> +1500 XP -> 2100 XP total (Silver -> Gold)
            const conv2 = await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-1",
                points: 100,
            });
            (0, vitest_1.expect)(conv2.xpGained).toBe(1500);
            (0, vitest_1.expect)(conv2.wallet.teamPointsBalance).toBe(40);
            (0, vitest_1.expect)(conv2.wallet.xpTotal).toBe(2100);
            (0, vitest_1.expect)(conv2.wallet.level).toBe("Gold");
            // Converting more than remaining 40 pts must fail with HTTP 422
            await (0, vitest_1.expect)(service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-1",
                points: 41,
            })).rejects.toSatisfy((err) => {
                return (err instanceof performance_gamification_service_1.PerformanceGamificationError &&
                    err.statusCode === 422 &&
                    err.code === "INSUFFICIENT_TEAM_POINTS");
            });
            // Verify historical ledger entries were strictly appended and never mutated
            const ledger = await service.getLedgerTransactions(TENANT_A);
            (0, vitest_1.expect)(ledger).toHaveLength(3);
            (0, vitest_1.expect)(ledger[0]).toEqual(firstTxSnapshot);
            (0, vitest_1.expect)(ledger[1].type).toBe("CONVERT_XP");
            (0, vitest_1.expect)(ledger[1].conversionRateApplied).toBe(10);
            (0, vitest_1.expect)(ledger[1].xpDelta).toBe(600);
            (0, vitest_1.expect)(ledger[2].type).toBe("CONVERT_XP");
            (0, vitest_1.expect)(ledger[2].conversionRateApplied).toBe(15);
            (0, vitest_1.expect)(ledger[2].xpDelta).toBe(1500);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 4. CROSS-TENANT ISOLATION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Cross-tenant ledger & configuration isolation", () => {
        (0, vitest_1.it)("strictly isolates budgets, wallets, transactions, and leaderboards between tenants", async () => {
            await service.updateBudgetConfig(TENANT_A, {
                monthlyTeamPointBudget: 300,
                xpConversionRate: 12,
                maxPointsPerAward: 100,
            });
            await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-1",
                points: 100,
                category: "Leadership",
                reason: "Tenant A achievement",
            });
            await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-1",
                points: 50,
            });
            // Tenant B must retain default config & zero activity from Tenant A
            const configB = await service.getBudgetConfig(TENANT_B);
            (0, vitest_1.expect)(configB.monthlyTeamPointBudget).toBe(500);
            (0, vitest_1.expect)(configB.xpConversionRate).toBe(10);
            const leaderboardB = await service.getLeaderboard(TENANT_B);
            (0, vitest_1.expect)(leaderboardB.summary.totalXpAwarded).toBe(0);
            (0, vitest_1.expect)(leaderboardB.summary.totalPointsCirculating).toBe(0);
            (0, vitest_1.expect)(leaderboardB.entries.map((e) => e.employeeId)).toEqual(["emp-beta-2", "emp-beta-1"]);
            (0, vitest_1.expect)(leaderboardB.entries.some((e) => e.employeeId === "emp-dev-1")).toBe(false);
            (0, vitest_1.expect)(leaderboardB.recentTransactions).toHaveLength(0);
            // Tenant B querying Tenant A employee ID must see 0 balance and no Tenant A history
            const isolatedWallet = await service.getWallet(TENANT_B, "emp-dev-1");
            (0, vitest_1.expect)(isolatedWallet.xpTotal).toBe(0);
            (0, vitest_1.expect)(isolatedWallet.teamPointsBalance).toBe(0);
            (0, vitest_1.expect)(isolatedWallet.recentTransactions).toHaveLength(0);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 5. DETERMINISTIC LEADERBOARD SORTING & DEPARTMENT/PERIOD FILTERS
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Deterministic leaderboard sorting & department/period filtering", () => {
        (0, vitest_1.it)("ranks by xpTotal desc, then teamPointsBalance desc, and filters cleanly by department & period", async () => {
            await service.updateBudgetConfig(TENANT_A, {
                monthlyTeamPointBudget: 1000,
                maxPointsPerAward: 500,
                xpConversionRate: 10,
            });
            const oct = new Date("2026-10-10T10:00:00.000Z");
            const dec = new Date("2026-12-08T10:00:00.000Z");
            // Meera (Design): 100 pts awarded in Oct, 80 converted -> 800 XP, 20 pts balance
            await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-des-1",
                points: 100,
                now: oct,
            });
            await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-des-1",
                points: 80,
                now: oct,
            });
            // Priya (Engineering): 100 pts awarded in Dec, 50 converted -> 500 XP, 50 pts balance
            await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-1",
                points: 100,
                now: dec,
            });
            await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-1",
                points: 50,
                now: dec,
            });
            // Rohan (Engineering): 120 pts awarded in Dec, 50 converted -> 500 XP (tied with Priya!), 70 pts balance (beats Priya on tie-break!)
            await service.awardTeamPoints(TENANT_A, {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-2",
                points: 120,
                now: dec,
            });
            await service.convertPointsToXp(TENANT_A, {
                employeeId: "emp-dev-2",
                points: 50,
                now: dec,
            });
            // Global all-time leaderboard:
            // #1 Meera (800 XP, 20 pts)
            // #2 Rohan (500 XP, 70 pts) — beats Priya (500 XP, 50 pts)
            // #3 Priya (500 XP, 50 pts)
            // #4 Aarav (0 XP, 0 pts)
            const globalBoard = await service.getLeaderboard(TENANT_A, { period: "all", now: dec });
            (0, vitest_1.expect)(globalBoard.entries.map((e) => e.employeeId)).toEqual([
                "emp-des-1",
                "emp-dev-2",
                "emp-dev-1",
                "emp-mgr-1",
            ]);
            (0, vitest_1.expect)(globalBoard.entries[0].rank).toBe(1);
            (0, vitest_1.expect)(globalBoard.entries[0].xpTotal).toBe(800);
            (0, vitest_1.expect)(globalBoard.entries[1].rank).toBe(2);
            (0, vitest_1.expect)(globalBoard.entries[1].teamPointsBalance).toBe(70);
            (0, vitest_1.expect)(globalBoard.entries[2].rank).toBe(3);
            (0, vitest_1.expect)(globalBoard.entries[2].teamPointsBalance).toBe(50);
            // Department filter (Engineering only — excludes Meera)
            const engBoard = await service.getLeaderboard(TENANT_A, {
                departmentId: "dept-eng",
                period: "all",
                now: dec,
            });
            (0, vitest_1.expect)(engBoard.entries.map((e) => e.employeeId)).toEqual([
                "emp-dev-2",
                "emp-dev-1",
                "emp-mgr-1",
            ]);
            // Monthly filter (Dec 2026 — Meera's Oct activity is 0 in Dec)
            const decBoard = await service.getLeaderboard(TENANT_A, { period: "month", now: dec });
            (0, vitest_1.expect)(decBoard.entries[0].employeeId).toBe("emp-dev-2");
            (0, vitest_1.expect)(decBoard.entries[1].employeeId).toBe("emp-dev-1");
            const meeraDec = decBoard.entries.find((e) => e.employeeId === "emp-des-1");
            (0, vitest_1.expect)(meeraDec?.xpTotal).toBe(0);
            // Limit parameter
            const topTwo = await service.getLeaderboard(TENANT_A, { period: "all", limit: 2, now: dec });
            (0, vitest_1.expect)(topTwo.entries).toHaveLength(2);
            (0, vitest_1.expect)(topTwo.summary.totalParticipants).toBe(4);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 6. EXPRESS ROUTE INTEGRATION (/api/hr/performance/gamification/*)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Express routes on hrPerformanceRouter", () => {
        function buildApp(user) {
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use((req, _res, next) => {
                req.user = user;
                req.tenantId = user.tenantId;
                next();
            });
            app.use("/api/hr/performance", hr_performance_routes_1.hrPerformanceRouter);
            return app;
        }
        (0, vitest_1.it)("gates PUT /gamification/budget to admins and enforces anti-self-award, monthly caps, and self-service XP conversion", async () => {
            const employeeApp = buildApp({
                userId: "user-dev-1",
                tenantId: TENANT_A,
                roles: ["employee"],
            });
            const managerApp = buildApp({
                userId: "user-mgr-1",
                tenantId: TENANT_A,
                roles: ["manager"],
            });
            const adminApp = buildApp({
                userId: "user-mgr-1",
                tenantId: TENANT_A,
                roles: ["tenant_admin"],
            });
            // Employee and non-admin Manager cannot mutate tenant gamification budget
            const empBudgetPut = await invokeApp(employeeApp, "PUT", "/api/hr/performance/gamification/budget", {
                monthlyTeamPointBudget: 9999,
            });
            (0, vitest_1.expect)(empBudgetPut.status).toBe(403);
            const mgrBudgetPut = await invokeApp(managerApp, "PUT", "/api/hr/performance/gamification/budget", {
                monthlyTeamPointBudget: 9999,
            });
            (0, vitest_1.expect)(mgrBudgetPut.status).toBe(403);
            (0, vitest_1.expect)(mgrBudgetPut.json?.code).toBe("TENANT_ADMIN_REQUIRED");
            // Tenant Admin configures budget & conversion rate
            const adminBudgetPut = await invokeApp(adminApp, "PUT", "/api/hr/performance/gamification/budget", {
                monthlyTeamPointBudget: 100,
                maxPointsPerAward: 60,
                xpConversionRate: 10,
            });
            (0, vitest_1.expect)(adminBudgetPut.status).toBe(200);
            (0, vitest_1.expect)(adminBudgetPut.json?.data?.monthlyTeamPointBudget).toBe(100);
            // Employee self-award blocked with HTTP 400
            const selfAward = await invokeApp(employeeApp, "POST", "/api/hr/performance/gamification/award-points", {
                toEmployeeId: "emp-dev-1",
                points: 20,
                category: "Collaboration",
                reason: "Self kudos",
            });
            (0, vitest_1.expect)(selfAward.status).toBe(400);
            (0, vitest_1.expect)(selfAward.json?.code).toBe("SELF_AWARD_FORBIDDEN");
            // Non-HR employee cannot spoof another sender's budget
            const spoofAward = await invokeApp(employeeApp, "POST", "/api/hr/performance/gamification/award-points", {
                fromEmployeeId: "emp-mgr-1",
                toEmployeeId: "emp-dev-2",
                points: 20,
            });
            (0, vitest_1.expect)(spoofAward.status).toBe(403);
            (0, vitest_1.expect)(spoofAward.json?.code).toBe("SENDER_MISMATCH");
            // Manager awards 60 pts to Priya (201)
            const award1 = await invokeApp(managerApp, "POST", "/api/hr/performance/gamification/award-points", {
                toEmployeeId: "emp-dev-1",
                points: 60,
                category: "Delivery Excellence",
                reason: "Launched gamification API",
            });
            (0, vitest_1.expect)(award1.status).toBe(201);
            (0, vitest_1.expect)(award1.json?.data?.senderMonthlyBudget?.remaining).toBe(40);
            // Manager tries awarding 50 more pts (exceeds 100 monthly cap -> HTTP 422)
            const awardOver = await invokeApp(managerApp, "POST", "/api/hr/performance/gamification/award-points", {
                toEmployeeId: "emp-dev-2",
                points: 50,
                category: "Collaboration",
                reason: "Over monthly cap",
            });
            (0, vitest_1.expect)(awardOver.status).toBe(422);
            (0, vitest_1.expect)(awardOver.json?.code).toBe("MONTHLY_BUDGET_EXCEEDED");
            // Employee cannot convert another colleague's points
            const otherConvert = await invokeApp(employeeApp, "POST", "/api/hr/performance/gamification/convert-xp", {
                employeeId: "emp-dev-2",
                points: 10,
            });
            (0, vitest_1.expect)(otherConvert.status).toBe(403);
            (0, vitest_1.expect)(otherConvert.json?.code).toBe("OWNERSHIP_REQUIRED");
            // Employee converts 50 of their own Team Points -> 500 XP (Silver tier)
            const selfConvert = await invokeApp(employeeApp, "POST", "/api/hr/performance/gamification/convert-xp", {
                points: 50,
            });
            (0, vitest_1.expect)(selfConvert.status).toBe(200);
            (0, vitest_1.expect)(selfConvert.json?.data?.xpGained).toBe(500);
            (0, vitest_1.expect)(selfConvert.json?.data?.wallet?.level).toBe("Silver");
            (0, vitest_1.expect)(selfConvert.json?.data?.wallet?.teamPointsBalance).toBe(10);
            // GET /wallet/me returns Priya's wallet
            const myWallet = await invokeApp(employeeApp, "GET", "/api/hr/performance/gamification/wallet/me");
            (0, vitest_1.expect)(myWallet.status).toBe(200);
            (0, vitest_1.expect)(myWallet.json?.data?.employeeId).toBe("emp-dev-1");
            (0, vitest_1.expect)(myWallet.json?.data?.xpTotal).toBe(500);
            // GET /leaderboard ranks Priya #1
            const boardRes = await invokeApp(employeeApp, "GET", "/api/hr/performance/gamification/leaderboard");
            (0, vitest_1.expect)(boardRes.status).toBe(200);
            (0, vitest_1.expect)(boardRes.json?.data?.entries?.[0]?.employeeId).toBe("emp-dev-1");
            (0, vitest_1.expect)(boardRes.json?.data?.entries?.[0]?.rank).toBe(1);
            (0, vitest_1.expect)(boardRes.json?.data?.entries?.[0]?.level).toBe("Silver");
        });
    });
});
