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
exports.EMPLOYEE_AVATAR_SELECT = exports.hrPayrollRouter = void 0;
exports.invalidatePayrollRunsCache = invalidatePayrollRunsCache;
exports.enrichPayslip = enrichPayslip;
exports.generatePayslipPdfBuffer = generatePayslipPdfBuffer;
exports.servePayslipPdf = servePayslipPdf;
exports.servePayslipExcel = servePayslipExcel;
exports.computeSalaryBreakdown = computeSalaryBreakdown;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const exceljs_1 = __importDefault(require("exceljs"));
const tenant_context_1 = require("../context/tenant-context");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const socket_1 = require("../socket");
const ledger_posting_service_1 = require("../services/ledger-posting.service");
const loan_service_1 = require("../services/loan.service");
const payroll_attendance_service_1 = require("../services/payroll-attendance.service");
const payroll_engine_service_1 = require("../services/payroll-engine.service");
const evaluator_1 = require("../services/formula-engine/evaluator");
const jurisdictions_1 = require("../constants/jurisdictions");
const statutory_rule_registry_service_1 = require("../services/statutory-rule-registry.service");
const statutory_amendment_ingestion_service_1 = require("../services/statutory-amendment-ingestion.service");
const leave_encashment_compoff_service_1 = require("../services/leave-encashment-compoff.service");
const media_service_1 = require("../services/media/media.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const india_tax_surcharge_1 = require("../lib/india-tax-surcharge");
const financial_year_1 = require("../utils/financial-year");
const payroll_orchestrator_service_1 = require("../services/payroll-orchestrator.service");
const payroll_phase3_routes_1 = require("./payroll-phase3.routes");
const payroll_cycles_routes_1 = require("./payroll-cycles.routes");
const paydesk_payroll_service_1 = require("../services/paydesk-payroll.service");
const payroll_routes_1 = require("./payroll.routes");
const pagination_1 = require("../lib/pagination");
exports.hrPayrollRouter = (0, express_1.Router)();
const HR_PAYROLL_ADMIN_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "finance_admin",
    "payroll_admin",
    "payroll_manager",
    "payroll_officer",
];
function requirePayrollAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_PAYROLL_ADMIN_ROLES.includes(String(r).toLowerCase())))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Payroll Admin role required." });
}
// Apply Auth, Tenant Context, and Payroll Admin RBAC to all HR Payroll Endpoints
exports.hrPayrollRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, requirePayrollAdmin);
exports.hrPayrollRouter.use("/phase3", payroll_phase3_routes_1.hrPayrollPhase3Router);
// FIX-071: Canonical mount for payroll cycle orchestration (legacy /api/payroll/cycles remains mounted)
exports.hrPayrollRouter.use("/cycles", payroll_cycles_routes_1.payrollCyclesRouter);
function isBasicEntryName(name, code) {
    return (0, payroll_orchestrator_service_1.isBasicComponentName)(name, code);
}
function getFinancialYearVariants(rawFy) {
    const normalized = (0, financial_year_1.normalizeFinancialYear)(rawFy);
    const parts = normalized.split("-");
    const variants = new Set([normalized, String(rawFy || "").trim()]);
    if (parts.length === 2 && parts[1].length === 4) {
        variants.add(`${parts[0]}-${parts[1].slice(-2)}`);
    }
    return Array.from(variants).filter(Boolean);
}
function shiftMatchesAllowanceWindow(startTime, endTime, shiftWindow) {
    const toMin = (t) => {
        const [h, m] = String(t || "00:00").split(":").map((v) => Number(v) || 0);
        return h * 60 + m;
    };
    const w = String(shiftWindow || "night").toLowerCase();
    const sMin = toMin(startTime);
    const eMin = toMin(endTime);
    if (w === "night")
        return sMin >= 20 * 60 || eMin <= 7 * 60 || eMin < sMin;
    if (w === "evening")
        return sMin >= 14 * 60 && sMin < 21 * 60;
    return true;
}
function normalizePayslipBreakdown(ps, snap) {
    const bd = ps?.breakdown && typeof ps.breakdown === "object" && !Array.isArray(ps.breakdown)
        ? ps.breakdown
        : {};
    // Handle BOTH hr-payroll array-shaped breakdown AND payroll-engine object-shaped breakdown
    const rawEarningsObj = !Array.isArray(bd.earnings) && bd.earnings && typeof bd.earnings === "object" ? bd.earnings : null;
    const rawDeductionsObj = !Array.isArray(bd.deductions) && bd.deductions && typeof bd.deductions === "object" ? bd.deductions : null;
    const rawEarningsArr = Array.isArray(bd.earnings)
        ? bd.earnings
        : Array.isArray(rawEarningsObj?.itemized)
            ? rawEarningsObj.itemized
            : [];
    const rawDeductionsArr = Array.isArray(bd.deductions)
        ? bd.deductions
        : Array.isArray(rawDeductionsObj?.itemized)
            ? rawDeductionsObj.itemized
            : [];
    const basicFromItemized = rawEarningsArr.find((e) => isBasicEntryName(e?.name, e?.code));
    const basicSalary = Number(bd.basicSalary ?? rawEarningsObj?.basicSalary ?? basicFromItemized?.amount ?? ps?.grossSalary ?? 0);
    const earningsList = rawEarningsArr
        .filter((e) => !isBasicEntryName(e?.name, e?.code))
        .map((e) => ({
        code: e?.code || "",
        name: e?.name || e?.code || "Allowance",
        amount: Math.round(Number(e?.amount || 0) * 100) / 100,
    }));
    const deductionsList = rawDeductionsArr
        .map((d) => ({
        code: d?.code || "",
        name: d?.name || d?.code || "Deduction",
        amount: Math.round(Number(d?.amount || 0) * 100) / 100,
    }))
        .filter((d) => d.amount > 0);
    const att = bd.attendance && typeof bd.attendance === "object" ? bd.attendance : {};
    const workingDays = Number(att.workingDays ?? bd.totalWorkingDays ?? snap?.payableDays ?? 26);
    const lopDays = Number(att.lopDays ?? bd.lossOfPayDays ?? snap?.lopDays ?? 0);
    const presentDays = Number(att.presentDays ?? bd.presentDays ?? Math.max(0, workingDays - lopDays));
    const unpaidLeave = Number(att.unpaidLeave ?? 0);
    const otHours = Number(att.overtimeHours ?? 0);
    const otAmount = Number(bd.overtimeEarnings ?? bd.calculatedValues?.OVERTIME_EARNED ?? 0);
    const componentEarnings = Number(bd.componentEarnings ??
        Math.round(earningsList.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100);
    const lopDeduction = Number(bd.lopDeduction ?? 0);
    const componentDeductions = Number(bd.componentDeductions ??
        rawDeductionsObj?.totalDeductions ??
        Math.round(deductionsList.reduce((s, d) => s + Number(d.amount || 0), 0) * 100) / 100);
    return {
        bd,
        rawEarningsObj,
        rawDeductionsObj,
        basicSalary: Math.round(basicSalary * 100) / 100,
        componentEarnings: Math.round(componentEarnings * 100) / 100,
        lopDeduction: Math.round(lopDeduction * 100) / 100,
        overtimeEarnings: Math.round(otAmount * 100) / 100,
        componentDeductions: Math.round(componentDeductions * 100) / 100,
        grossPay: Math.round(Number(bd.grossPay ?? rawEarningsObj?.totalGross ?? ps?.grossSalary ?? 0) * 100) / 100,
        totalDeductions: Math.round(Number(bd.totalDeductions ?? rawDeductionsObj?.totalDeductions ?? ps?.deductions ?? 0) * 100) / 100,
        netPay: Math.round(Number(bd.netPay ?? ps?.netSalary ?? 0) * 100) / 100,
        earningsList,
        deductionsList,
        attendance: {
            workingDays,
            presentDays,
            absentDays: Number(att.absentDays ?? 0),
            halfDays: Number(att.halfDays ?? bd.halfDays ?? 0),
            holidayDays: Number(att.holidayDays ?? 0),
            paidLeave: Number(att.paidLeave ?? bd.approvedLeaveDays ?? 0),
            unpaidLeave,
            lopDays,
            effectivePaidDays: Number(att.effectivePaidDays ?? bd.payableDays ?? presentDays),
            overtimeHours: otHours,
        },
    };
}
// =========================================================================
// 1. PAYROLL RUNS LIFECYCLE (HR-PAY-02) — FULL REST CRUD
// =========================================================================
exports.EMPLOYEE_AVATAR_SELECT = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    email: true,
    department: { select: { name: true } },
    user: { select: { profile: { select: { avatarUrl: true } } } },
};
function flattenEmployeeAvatar(emp) {
    if (!emp)
        return null;
    const { user, ...rest } = emp;
    return {
        ...rest,
        avatarUrl: emp.avatarUrl || user?.profile?.avatarUrl || null,
    };
}
const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];
function getRunMeta(run) {
    const vs = run?.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
        ? run.varianceSummary
        : {};
    const meta = vs.meta && typeof vs.meta === "object" && !Array.isArray(vs.meta)
        ? vs.meta
        : {};
    const monthIdx = Math.max(0, Math.min(11, Number(run?.periodMonth || 1) - 1));
    const year = Number(run?.periodYear || new Date().getFullYear());
    const defaultStart = `${year}-${String(monthIdx + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(year, monthIdx + 1, 0).getDate();
    const defaultEnd = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    const nextMonthDate = new Date(year, monthIdx + 1, 5);
    const defaultPayDate = nextMonthDate.toISOString().slice(0, 10);
    return {
        title: meta.title || `${MONTH_NAMES[monthIdx]} ${year} Payroll`,
        frequency: meta.frequency || "Monthly",
        payPeriodStart: meta.payPeriodStart || defaultStart,
        payPeriodEnd: meta.payPeriodEnd || defaultEnd,
        payDate: meta.payDate || defaultPayDate,
        notes: meta.notes || "",
        isCancelled: Boolean(meta.isCancelled),
    };
}
// Lean select for GET /runs — excludes massive JSON blobs (statutoryManifest) and nested payslip arrays (M-P2-08)
const PAYROLL_RUN_LIST_SELECT = {
    id: true,
    tenantId: true,
    periodMonth: true,
    periodYear: true,
    totalAmount: true,
    totalNet: true,
    totalDeductions: true,
    employeeCount: true,
    approvalStatus: true,
    approvedBy: true,
    approvedAt: true,
    status: true,
    processedAt: true,
    createdAt: true,
    isPublished: true,
    publishedAt: true,
    publishedBy: true,
    runType: true,
    payCalendarId: true,
    autopilotEnabled: true,
    costCenterId: true,
    notes: true,
    varianceSummary: true,
    _count: {
        select: { payslips: true, snapshots: true },
    },
};
const PAYROLL_RUNS_CACHE_TTL_MS = 15_000;
const PAYROLL_RUNS_CACHE_MAX = 500;
const payrollRunsListCache = new Map();
function invalidatePayrollRunsCache(tenantId) {
    if (!tenantId) {
        payrollRunsListCache.clear();
        return;
    }
    const prefix = `${tenantId}:`;
    for (const key of Array.from(payrollRunsListCache.keys())) {
        if (key.startsWith(prefix))
            payrollRunsListCache.delete(key);
    }
}
function enrichPayrollRun(run, options) {
    const meta = getRunMeta(run);
    const approvalLower = String(run.approvalStatus || "").toLowerCase();
    const displayStatus = meta.isCancelled
        ? "cancelled"
        : run.status === "paid" ||
            run.status === "completed" ||
            approvalLower === "finalized" ||
            approvalLower === "closed"
            ? "completed"
            : run.status === "processing" ||
                approvalLower === "calculated" ||
                approvalLower === "preview_ready" ||
                approvalLower === "under_review" ||
                approvalLower === "approved"
                ? "processing"
                : "draft";
    const base = options?.compact
        ? (() => {
            const { varianceSummary: _vs, statutoryManifest: _sm, ...rest } = run;
            return rest;
        })()
        : run;
    return {
        ...base,
        title: meta.title,
        frequency: meta.frequency,
        payPeriodStart: meta.payPeriodStart,
        payPeriodEnd: meta.payPeriodEnd,
        payDate: meta.payDate,
        notes: meta.notes,
        displayStatus,
        grossPay: Number(run.totalAmount || 0),
        totalDeductions: Number(run.totalDeductions || 0),
        netPay: Number(run.totalNet || 0),
        employeeCount: Number(run.employeeCount || run._count?.payslips || run._count?.snapshots || 0),
    };
}
/**
 * GET /runs — List payroll runs with month/year/status/search filters (lean select + _count + 15s cache)
 */
exports.hrPayrollRouter.get("/runs", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { month, year, status, search } = req.query;
        const cacheKey = `${tenantId}:${year || ""}:${month || ""}:${status || ""}:${String(search || "").trim().toLowerCase()}`;
        const cached = payrollRunsListCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            res.setHeader("X-Payroll-Runs-Cache", "HIT");
            return res.json(cached.payload);
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const allYearWhere = { tenantId };
        if (year)
            allYearWhere.periodYear = Number(year);
        const allYearRuns = await db.payrollRun.findMany({
            where: allYearWhere,
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
            select: PAYROLL_RUN_LIST_SELECT,
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const enrichedAll = allYearRuns.map((r) => enrichPayrollRun(r, { compact: true }));
        const activeMonths = Array.from(new Set(enrichedAll.map((r) => Number(r.periodMonth))));
        const monthFiltered = month
            ? enrichedAll.filter((r) => Number(r.periodMonth) === Number(month))
            : enrichedAll;
        const counts = {
            all: monthFiltered.length,
            draft: monthFiltered.filter((r) => r.displayStatus === "draft").length,
            processing: monthFiltered.filter((r) => r.displayStatus === "processing").length,
            completed: monthFiltered.filter((r) => r.displayStatus === "completed").length,
            cancelled: monthFiltered.filter((r) => r.displayStatus === "cancelled").length,
        };
        let filtered = monthFiltered;
        if (status && status !== "all") {
            filtered = filtered.filter((r) => r.displayStatus === String(status).toLowerCase());
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            filtered = filtered.filter((r) => (r.title || "").toLowerCase().includes(q) ||
                (r.frequency || "").toLowerCase().includes(q));
        }
        const payload = { runs: filtered, counts, activeMonths };
        if (payrollRunsListCache.size >= PAYROLL_RUNS_CACHE_MAX) {
            const firstKey = payrollRunsListCache.keys().next().value;
            if (firstKey)
                payrollRunsListCache.delete(firstKey);
        }
        payrollRunsListCache.set(cacheKey, {
            expiresAt: Date.now() + PAYROLL_RUNS_CACHE_TTL_MS,
            payload,
        });
        res.setHeader("X-Payroll-Runs-Cache", "MISS");
        return res.json(payload);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /runs — Create a new payroll run (supports Title, Frequency, Pay Period, Pay Date, Notes)
 */
exports.hrPayrollRouter.post("/runs", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { title, frequency, payPeriodStart, payPeriodEnd, payDate, notes } = req.body;
        const runType = String(req.body.runType || "regular").toLowerCase().trim() || "regular";
        let periodMonth = Number(req.body.periodMonth || 0);
        let periodYear = Number(req.body.periodYear || 0);
        if ((!periodMonth || !periodYear) && payPeriodStart) {
            const d = new Date(payPeriodStart);
            if (!Number.isNaN(d.getTime())) {
                periodMonth = d.getMonth() + 1;
                periodYear = d.getFullYear();
            }
        }
        if (!periodMonth || !periodYear) {
            const now = new Date();
            periodMonth = now.getMonth() + 1;
            periodYear = now.getFullYear();
        }
        const db = (0, tenant_context_1.getTenantDb)();
        // Enforce duplicate regular-run protection for (tenantId, periodMonth, periodYear, runType)
        if (runType === "regular") {
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /runs (payrollRun) requires complete scoped set for transactional/business integrity
            const existingSamePeriod = await db.payrollRun.findMany({
                where: { tenantId, periodMonth, periodYear, runType: "regular" },
                orderBy: { createdAt: "desc" },
            });
            const activeDuplicate = existingSamePeriod.find((r) => !getRunMeta(r).isCancelled);
            if (activeDuplicate) {
                return res.status(409).json({
                    error: `An active regular payroll run already exists for ${MONTH_NAMES[periodMonth - 1]} ${periodYear}.`,
                    code: "DUPLICATE_PAYROLL_RUN",
                    existingRunId: activeDuplicate.id,
                });
            }
        }
        const meta = {
            title: String(title || `${MONTH_NAMES[periodMonth - 1]} ${periodYear} Payroll`).trim(),
            frequency: String(frequency || "Monthly").trim(),
            payPeriodStart: payPeriodStart || `${periodYear}-${String(periodMonth).padStart(2, "0")}-01`,
            payPeriodEnd: payPeriodEnd ||
                `${periodYear}-${String(periodMonth).padStart(2, "0")}-${String(new Date(periodYear, periodMonth, 0).getDate()).padStart(2, "0")}`,
            payDate: payDate || new Date(periodYear, periodMonth, 5).toISOString().slice(0, 10),
            notes: String(notes || "").trim(),
            isCancelled: false,
        };
        const run = await db.payrollRun.create({
            data: {
                tenantId,
                periodMonth,
                periodYear,
                runType,
                approvalStatus: "draft",
                status: "draft",
                isPublished: false,
                varianceSummary: { meta },
            },
            include: {
                _count: { select: { payslips: true, snapshots: true } },
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYROLL_RUN_CREATED",
            resourceType: "PayrollRun",
            resourceId: run.id,
            details: { periodMonth, periodYear, title: meta.title },
        }).catch(() => { });
        invalidatePayrollRunsCache(tenantId);
        return res.status(201).json({ run: enrichPayrollRun(run) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * GET /runs/:id — Get single payroll run with detailed employee entries
 */
exports.hrPayrollRouter.get("/runs/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                payslips: {
                    include: {
                        employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                    },
                    orderBy: { createdAt: "asc" },
                },
                snapshots: {
                    include: {
                        employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                    },
                },
            },
        });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const snapshotByEmp = new Map();
        for (const s of run.snapshots || []) {
            snapshotByEmp.set(s.employeeId, s);
        }
        const earningColSet = new Set();
        const deductionColSet = new Set();
        const entries = (run.payslips || []).map((ps) => {
            const snap = snapshotByEmp.get(ps.employeeId);
            const norm = normalizePayslipBreakdown(ps, snap);
            const earningsMap = {};
            const deductionsMap = {};
            for (const e of norm.earningsList) {
                earningColSet.add(e.name);
                earningsMap[e.name] = Math.round(((earningsMap[e.name] || 0) + e.amount) * 100) / 100;
            }
            for (const d of norm.deductionsList) {
                deductionColSet.add(d.name);
                deductionsMap[d.name] = Math.round(((deductionsMap[d.name] || 0) + d.amount) * 100) / 100;
            }
            return {
                id: ps.id,
                payslipId: ps.id,
                employeeId: ps.employeeId,
                employee: flattenEmployeeAvatar(ps.employee),
                basicSalary: norm.basicSalary,
                workingDays: norm.attendance.workingDays,
                presentDays: norm.attendance.presentDays,
                lopDays: norm.attendance.lopDays,
                unpaidLeave: norm.attendance.unpaidLeave,
                otHours: norm.attendance.overtimeHours,
                otAmount: norm.overtimeEarnings,
                componentEarnings: norm.componentEarnings,
                lopDeduction: norm.lopDeduction,
                componentDeductions: norm.componentDeductions,
                grossPay: norm.grossPay,
                deductions: norm.totalDeductions,
                netPay: norm.netPay,
                earningsList: norm.earningsList,
                deductionsList: norm.deductionsList,
                earningsMap,
                deductionsMap,
            };
        });
        return res.json({
            run: enrichPayrollRun(run),
            entries,
            componentColumns: {
                earnings: Array.from(earningColSet),
                deductions: Array.from(deductionColSet),
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * Helper: Build live Pre-Payroll Readiness Checklist for a PayrollRun
 */
async function buildPrePayrollChecklist(db, tenantId, run) {
    const periodStart = new Date(run.periodYear, run.periodMonth - 1, 1);
    const periodEnd = new Date(run.periodYear, run.periodMonth, 0, 23, 59, 59, 999);
    const [activeEmployees, salaryAssignments, pendingLeaves, pendingRegs, activeLoans, approvedClaims, attendanceCount,] = await Promise.all([
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (employee) totals
        db.employee.findMany({
            where: { tenantId, status: "active" },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
                bankAccount: true,
                bankIfsc: true,
                pan: true,
            },
        }),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (employeeSalaryAssignment) totals
        db.employeeSalaryAssignment.findMany({
            where: { tenantId, isCurrent: true },
            select: { employeeId: true },
        }),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (leaveRequest) totals
        db.leaveRequest.findMany({
            where: {
                tenantId,
                status: "pending",
                startDate: { lte: periodEnd },
                endDate: { gte: periodStart },
            },
            include: { employee: { select: { firstName: true, lastName: true } } },
        }),
        db.attendanceRegularization
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (attendanceRegularization) totals
            ? db.attendanceRegularization
                .findMany({
                where: {
                    tenantId,
                    status: "pending",
                    date: { gte: periodStart, lte: periodEnd },
                },
                include: { employee: { select: { firstName: true, lastName: true } } },
            })
                .catch(() => [])
            : Promise.resolve([]),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (employeeLoan) totals
        db.employeeLoan
            .findMany({
            where: { tenantId, status: { in: ["active", "approved"] } },
            select: { id: true, monthlyEmi: true, employeeId: true },
        })
            .catch(() => []),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (expenseClaim) totals
        db.expenseClaim
            .findMany({
            where: {
                tenantId,
                reimbursementMethod: "payroll_addition",
                status: { in: ["finance_approved", "approved"] },
            },
            select: { id: true, amount: true, employeeId: true },
        })
            .catch(() => []),
        db.attendance
            .count({
            where: { tenantId, date: { gte: periodStart, lte: periodEnd } },
        })
            .catch(() => 0),
    ]);
    const salaryEmpSet = new Set(salaryAssignments.map((a) => a.employeeId));
    const missingSalaryEmps = activeEmployees.filter((e) => !salaryEmpSet.has(e.id));
    const missingBankEmps = activeEmployees.filter((e) => !e.bankAccount || !e.bankIfsc);
    const vs = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
        ? run.varianceSummary
        : {};
    const syncInfo = vs.checklistSync && typeof vs.checklistSync === "object" ? vs.checklistSync : null;
    const totalLoanEmi = activeLoans.reduce((s, l) => s + Number(l.monthlyEmi || 0), 0);
    const totalClaims = approvedClaims.reduce((s, c) => s + Number(c.amount || 0), 0);
    const checks = [
        {
            id: "salary_structures",
            title: "Employee Salary Structures",
            description: salaryAssignments.length > 0
                ? `${salaryAssignments.length} of ${activeEmployees.length} active employees have active salary structures.`
                : "No active employee salary structures configured yet.",
            severity: "blocker",
            status: salaryAssignments.length > 0 && missingSalaryEmps.length === 0
                ? "passed"
                : salaryAssignments.length > 0
                    ? "warning"
                    : "failed",
            affectedCount: missingSalaryEmps.length,
            affectedItems: missingSalaryEmps
                .slice(0, 8)
                .map((e) => `${e.firstName || ""} ${e.lastName || ""}`.trim()),
            fixUrl: "/hr/payroll/employee-salaries",
            fixLabel: "Configure Salaries",
        },
        {
            id: "attendance_sync",
            title: "Attendance & LOP Sync",
            description: syncInfo?.syncedAt
                ? `Attendance synced (${attendanceCount} records). Pending regularizations: ${pendingRegs.length}.`
                : `${attendanceCount} attendance records found. Run Sync Agent to calculate LOP & lock period.`,
            severity: "blocker",
            status: pendingRegs.length > 0 ? "failed" : syncInfo?.syncedAt ? "passed" : "warning",
            affectedCount: pendingRegs.length,
            affectedItems: pendingRegs
                .slice(0, 8)
                .map((r) => `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.trim()),
            fixUrl: "/hr/attendance",
            fixLabel: "Review Attendance",
        },
        {
            id: "leave_approvals",
            title: "Leave Approvals Reconciled",
            description: pendingLeaves.length === 0
                ? "Zero pending leave requests for this pay period."
                : `${pendingLeaves.length} pending leave request(s) overlap this pay period.`,
            severity: "blocker",
            status: pendingLeaves.length === 0 ? "passed" : "failed",
            affectedCount: pendingLeaves.length,
            affectedItems: pendingLeaves
                .slice(0, 8)
                .map((l) => `${l.employee?.firstName || ""} ${l.employee?.lastName || ""}`.trim()),
            fixUrl: "/hr/leave",
            fixLabel: "Review Leaves",
        },
        {
            id: "reimbursements_loans",
            title: "Reimbursements & Loan EMIs",
            description: `${approvedClaims.length} approved reimbursement(s) (₹${totalClaims.toLocaleString("en-IN")}) & ${activeLoans.length} active loan EMI(s) (₹${totalLoanEmi.toLocaleString("en-IN")}).`,
            severity: "auto",
            status: "passed",
            affectedCount: approvedClaims.length + activeLoans.length,
            affectedItems: [],
            fixUrl: "/hr/payroll/reimbursements-loans",
            fixLabel: "Manage Loans & Claims",
        },
        {
            id: "tax_declarations",
            title: "Tax Declarations & TDS Regime",
            description: "Employee Old/New regime preferences & verified proofs ready for TDS calculation.",
            severity: "auto",
            status: "passed",
            affectedCount: 0,
            affectedItems: [],
            fixUrl: "/hr/payroll/tax",
            fixLabel: "Review Tax Proofs",
        },
        {
            id: "bank_statutory",
            title: "Bank Account & Statutory KYC",
            description: missingBankEmps.length === 0
                ? "All active employees have bank account & IFSC details."
                : `${missingBankEmps.length} employee(s) missing bank account or IFSC details.`,
            severity: "warning",
            status: missingBankEmps.length === 0 ? "passed" : "warning",
            affectedCount: missingBankEmps.length,
            affectedItems: missingBankEmps
                .slice(0, 8)
                .map((e) => `${e.firstName || ""} ${e.lastName || ""}`.trim()),
            fixUrl: "/hr/employees",
            fixLabel: "Update Employee KYC",
        },
    ];
    const passedCount = checks.filter((c) => c.status === "passed").length;
    const blockerFailures = checks.filter((c) => c.severity === "blocker" && c.status === "failed").length;
    const warnings = checks.filter((c) => c.status === "warning").length;
    return {
        runId: run.id,
        readyCount: passedCount,
        totalCount: checks.length,
        blockerCount: blockerFailures,
        warningCount: warnings,
        canRun: blockerFailures === 0,
        lastSyncedAt: syncInfo?.syncedAt || null,
        checks,
    };
}
/**
 * GET /runs/:id/checklist — Live Pre-Payroll Readiness Checklist
 */
exports.hrPayrollRouter.get("/runs/:id/checklist", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const checklist = await buildPrePayrollChecklist(db, tenantId, run);
        return res.json(checklist);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load checklist" });
    }
});
/**
 * POST /runs/:id/sync-agent — 1-Click Payroll Sync Agent
 */
exports.hrPayrollRouter.post("/runs/:id/sync-agent", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        // Compute live attendance summary via PayrollAttendanceService
        let attendanceSyncedEmployees = 0;
        try {
            const attendanceService = new payroll_attendance_service_1.PayrollAttendanceService(db);
            const map = await attendanceService.computeTenantAttendance(tenantId, {
                periodMonth: run.periodMonth,
                periodYear: run.periodYear,
            });
            attendanceSyncedEmployees = map.size;
        }
        catch {
            attendanceSyncedEmployees = 0;
        }
        const currentVs = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
            ? run.varianceSummary
            : {};
        const syncedAt = new Date().toISOString();
        const updatedRun = await db.payrollRun.update({
            where: { id: run.id },
            data: {
                varianceSummary: {
                    ...currentVs,
                    checklistSync: {
                        syncedAt,
                        syncedBy: req.user?.email || "HR Admin",
                        attendanceSyncedEmployees,
                    },
                },
            },
        });
        const checklist = await buildPrePayrollChecklist(db, tenantId, updatedRun);
        return res.json({
            success: true,
            message: `Payroll Sync Agent completed (${checklist.readyCount}/${checklist.totalCount} checks ready).`,
            checklist,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Payroll Sync Agent failed" });
    }
});
/**
 * PUT & PATCH /runs/:id — Update payroll run details or status
 */
const handleUpdateRun = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.payrollRun.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Payroll run not found" });
        const currentVs = existing.varianceSummary && typeof existing.varianceSummary === "object" && !Array.isArray(existing.varianceSummary)
            ? existing.varianceSummary
            : {};
        const currentMeta = getRunMeta(existing);
        const nextMeta = {
            ...currentMeta,
            ...(req.body.title !== undefined ? { title: String(req.body.title).trim() } : {}),
            ...(req.body.frequency !== undefined ? { frequency: String(req.body.frequency).trim() } : {}),
            ...(req.body.payPeriodStart !== undefined ? { payPeriodStart: req.body.payPeriodStart } : {}),
            ...(req.body.payPeriodEnd !== undefined ? { payPeriodEnd: req.body.payPeriodEnd } : {}),
            ...(req.body.payDate !== undefined ? { payDate: req.body.payDate } : {}),
            ...(req.body.notes !== undefined ? { notes: String(req.body.notes).trim() } : {}),
        };
        const updateData = {
            varianceSummary: { ...currentVs, meta: nextMeta },
        };
        if (req.body.payPeriodStart) {
            const d = new Date(req.body.payPeriodStart);
            if (!Number.isNaN(d.getTime())) {
                updateData.periodMonth = d.getMonth() + 1;
                updateData.periodYear = d.getFullYear();
            }
        }
        if (req.body.status !== undefined) {
            const st = String(req.body.status).toLowerCase();
            if (st === "cancelled") {
                nextMeta.isCancelled = true;
                updateData.varianceSummary = { ...currentVs, meta: nextMeta };
            }
            else {
                nextMeta.isCancelled = false;
                updateData.varianceSummary = { ...currentVs, meta: nextMeta };
                if (st === "draft" || st === "processing" || st === "completed" || st === "paid") {
                    updateData.status = st;
                }
            }
        }
        const updated = await db.payrollRun.update({
            where: { id: existing.id },
            data: updateData,
            include: { _count: { select: { payslips: true, snapshots: true } } },
        });
        invalidatePayrollRunsCache(tenantId);
        return res.json({ run: enrichPayrollRun(updated) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.hrPayrollRouter.put("/runs/:id", handleUpdateRun);
exports.hrPayrollRouter.patch("/runs/:id", handleUpdateRun);
/**
 * Unified Payroll Run Calculation Engine (shared by POST /runs/:id/generate-payslips and POST /runs/:id/calculate).
 * - Resolves salaries from active EmployeeSalaryAssignment (with or without explicit items) AND positive Employee.salary fallback.
 * - Eliminates Basic double-counting via computeSalaryBreakdown / isBasicComponentName.
 * - Uses single canonical Factories Act overtime formula (2x Basic / 26 / 8).
 * - Ingests approved/validated/locked PayrollVariableInput, active ShiftAllowanceRule,
 *   approved/scheduled LeaveEncashmentRequest, and disbursed unrecovered EwaDrawdownRequest
 *   (EWA deducted cleanly post-tax without corrupting statutory PF/ESI/PT/TDS gross).
 * - Enforces draft/unpublished state machine: payslips saved as status: "draft", isPublished: false;
 *   run saved as status: "draft", approvalStatus: "calculated", isPublished: false.
 */
async function executeUnifiedPayrollCalculation(db, tenantId, run) {
    const approvalLower = String(run.approvalStatus || "").toLowerCase();
    if (run.status === "paid" ||
        run.isPublished ||
        ["approved", "finalized", "outputs_generated", "closed"].includes(approvalLower)) {
        throw Object.assign(new Error("Cannot calculate or regenerate payslips for an approved, finalized, or published payroll run."), { statusCode: 400 });
    }
    const meta = getRunMeta(run);
    const canonicalFy = (0, financial_year_1.getFinancialYearFromPeriod)(run.periodMonth, run.periodYear);
    const fyVariants = getFinancialYearVariants(canonicalFy);
    const periodStartDate = new Date(Date.UTC(run.periodYear, run.periodMonth - 1, 1));
    const periodEndDate = new Date(Date.UTC(run.periodYear, run.periodMonth, 0, 23, 59, 59, 999));
    const [rawAssignments, activeEmployeesWithBaseSalary, attendanceMap, activeLoans, approvedClaims, pendingArrears, statutoryRules, taxDeclarations, variableInputs, activeShiftRules, scheduledEncashments, ewaPolicy,] = await Promise.all([
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (employeeSalaryAssignment) totals
        db.employeeSalaryAssignment.findMany({
            where: { tenantId, isCurrent: true, employee: { status: "active" } },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        employeeCode: true,
                        email: true,
                        salary: true,
                        departmentId: true,
                        state: true,
                        workStateCode: true,
                        taxRegime: true,
                        employmentType: true,
                        pfEligible: true,
                        esiEligible: true,
                        ptEligible: true,
                        tdsEligible: true,
                    },
                },
                structure: {
                    include: { items: { include: { component: true } } },
                },
                items: { include: { component: true } },
            },
        }),
        db.employee
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (employee) totals
            ? db.employee
                .findMany({
                where: { tenantId, status: "active", salary: { gt: 0 } },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    employeeCode: true,
                    email: true,
                    salary: true,
                    departmentId: true,
                    state: true,
                    workStateCode: true,
                    taxRegime: true,
                    employmentType: true,
                    pfEligible: true,
                    esiEligible: true,
                    ptEligible: true,
                    tdsEligible: true,
                },
            })
                .catch(() => [])
            : Promise.resolve([]),
        new payroll_attendance_service_1.PayrollAttendanceService(db)
            .computeTenantAttendance(tenantId, {
            periodMonth: run.periodMonth,
            periodYear: run.periodYear,
        })
            .catch(() => new Map()),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (employeeLoan) totals
        db.employeeLoan
            .findMany({
            where: { tenantId, status: { in: ["active", "approved"] }, outstandingBalance: { gt: 0 } },
            select: { id: true, employeeId: true, monthlyEmi: true, outstandingBalance: true },
        })
            .catch(() => []),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (expenseClaim) totals
        db.expenseClaim
            .findMany({
            where: {
                tenantId,
                reimbursementMethod: "payroll_addition",
                status: { in: ["finance_approved", "approved"] },
                payrollRunId: null,
            },
            select: { id: true, employeeId: true, amount: true },
        })
            .catch(() => []),
        db.payrollArrearEntry
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (payrollArrearEntry) totals
            ? db.payrollArrearEntry
                .findMany({
                where: { tenantId, status: "pending" },
                select: { id: true, employeeId: true, totalArrearAmount: true },
            })
                .catch(() => [])
            : Promise.resolve([]),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (statutoryRule) totals
        db.statutoryRule
            .findMany({
            where: {
                // FIX-026: Filter StatutoryRule by effectiveFrom/effectiveTo matching the payroll period
                AND: [
                    {
                        OR: [
                            { tenantId, isActive: true },
                            { isGlobal: true, isActive: true },
                        ],
                    },
                    { effectiveFrom: { lte: periodEndDate } },
                    {
                        OR: [
                            { effectiveTo: null },
                            { effectiveTo: { gte: periodStartDate } },
                        ],
                    },
                ],
                publicationStatus: "published",
            },
            orderBy: [{ version: "desc" }, { effectiveFrom: "desc" }],
        })
            .catch(() => []),
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (employeeTaxDeclaration) totals
        db.employeeTaxDeclaration
            .findMany({
            where: { tenantId, financialYear: { in: fyVariants } },
        })
            .catch(() => []),
        db.payrollVariableInput
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (payrollVariableInput) totals
            ? db.payrollVariableInput
                .findMany({
                where: {
                    tenantId,
                    status: { in: ["approved", "validated", "locked"] },
                    OR: [
                        { payrollRunId: run.id },
                        { periodMonth: run.periodMonth, periodYear: run.periodYear },
                    ],
                },
            })
                .catch(() => [])
            : Promise.resolve([]),
        db.shiftAllowanceRule
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (shiftAllowanceRule) totals
            ? db.shiftAllowanceRule
                .findMany({
                where: { tenantId, isActive: true },
            })
                .catch(() => [])
            : Promise.resolve([]),
        db.leaveEncashmentRequest
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (leaveEncashmentRequest) totals
            ? db.leaveEncashmentRequest
                .findMany({
                where: {
                    tenantId,
                    type: "ENCASHMENT",
                    OR: [
                        {
                            payrollPeriodMonth: run.periodMonth,
                            payrollPeriodYear: run.periodYear,
                            status: { in: ["PAYROLL_PENDING", "PAYROLL_PROCESSING", "APPROVED", "approved"] },
                        },
                        {
                            payrollPeriodMonth: null,
                            payrollRef: null,
                            status: { in: ["APPROVED", "approved"] },
                        },
                    ],
                },
                include: {
                    payrollComponent: true,
                    leaveType: true,
                },
            })
                .catch(() => [])
            : Promise.resolve([]),
        db.ewaPolicyConfig
            ? db.ewaPolicyConfig
                .findUnique({ where: { tenantId } })
                .catch(() => null)
            : Promise.resolve(null),
    ]);
    const fyStartYear = run.periodMonth >= 4 ? run.periodYear : run.periodYear - 1;
    const priorFyPeriods = [];
    for (let m = 4; m <= 12; m++) {
        if (fyStartYear < run.periodYear || (fyStartYear === run.periodYear && m < run.periodMonth)) {
            priorFyPeriods.push({ periodMonth: m, periodYear: fyStartYear });
        }
    }
    for (let m = 1; m <= 3; m++) {
        const y = fyStartYear + 1;
        if (y < run.periodYear || (y === run.periodYear && m < run.periodMonth)) {
            priorFyPeriods.push({ periodMonth: m, periodYear: y });
        }
    }
    const [periodShiftRosters, ewaDrawdowns, priorFyPayslips] = await Promise.all([
        Array.isArray(activeShiftRules) && activeShiftRules.length > 0 && db.shiftRoster
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (shiftRoster) totals
            ? db.shiftRoster
                .findMany({
                where: {
                    tenantId,
                    rosterDate: { gte: periodStartDate, lte: periodEndDate },
                },
                include: { shift: true },
            })
                .catch(() => [])
            : Promise.resolve([]),
        ewaPolicy?.autoRecoverInPayroll === false || !db.ewaDrawdownRequest
            ? Promise.resolve([])
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (ewaDrawdownRequest) totals
            : db.ewaDrawdownRequest
                .findMany({
                where: {
                    tenantId,
                    status: "disbursed",
                    recoveredAt: null,
                },
            })
                .catch(() => []),
        priorFyPeriods.length > 0 && db.payslip
            // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (payslip) totals
            ? db.payslip
                .findMany({
                where: {
                    tenantId,
                    isPublished: true,
                    payrollRunId: { not: run.id },
                    OR: priorFyPeriods,
                },
                select: {
                    employeeId: true,
                    periodMonth: true,
                    periodYear: true,
                    grossSalary: true,
                    breakdown: true,
                },
            })
                .catch(() => [])
            : Promise.resolve([]),
    ]);
    // Merge active EmployeeSalaryAssignments with active employees having positive base Employee.salary
    const assignmentsByEmp = new Map();
    for (const a of rawAssignments) {
        const empFallbackSalary = Number(a.employee?.salary || 0);
        const hasPositiveCtc = Number(a.ctcMonthly || 0) > 0;
        const hasItems = (Array.isArray(a.items) && a.items.length > 0) ||
            (Array.isArray(a.structure?.items) && a.structure.items.length > 0);
        if (!hasPositiveCtc && !hasItems && empFallbackSalary <= 0) {
            continue;
        }
        const normalizedAssignment = !hasPositiveCtc && empFallbackSalary > 0
            ? { ...a, ctcMonthly: empFallbackSalary, ctcAnnual: empFallbackSalary * 12 }
            : a;
        assignmentsByEmp.set(a.employeeId, normalizedAssignment);
    }
    for (const emp of activeEmployeesWithBaseSalary) {
        if (assignmentsByEmp.has(emp.id))
            continue;
        const baseSal = Number(emp.salary || 0);
        if (baseSal <= 0)
            continue;
        assignmentsByEmp.set(emp.id, {
            id: `base-${emp.id}`,
            employeeId: emp.id,
            employee: emp,
            ctcMonthly: baseSal,
            ctcAnnual: baseSal * 12,
            items: [],
            structure: null,
        });
    }
    const assignments = Array.from(assignmentsByEmp.values());
    if (assignments.length === 0) {
        throw Object.assign(new Error("No active employee salaries found. Please configure Employee Salaries first."), { statusCode: 400 });
    }
    const loanByEmp = new Map();
    for (const l of activeLoans) {
        const emi = Math.min(Number(l.monthlyEmi || 0), Number(l.outstandingBalance ?? l.monthlyEmi ?? 0));
        if (emi > 0)
            loanByEmp.set(l.employeeId, Math.round(((loanByEmp.get(l.employeeId) || 0) + emi) * 100) / 100);
    }
    const claimsByEmp = new Map();
    for (const c of approvedClaims) {
        if (Number(c.amount || 0) <= 0)
            continue;
        const list = claimsByEmp.get(c.employeeId) || [];
        list.push(c);
        claimsByEmp.set(c.employeeId, list);
    }
    const arrearsByEmp = new Map();
    for (const ar of pendingArrears) {
        const amt = Number(ar.totalArrearAmount || 0);
        if (amt <= 0)
            continue;
        const cur = arrearsByEmp.get(ar.employeeId) || { amount: 0, ids: [] };
        cur.amount = Math.round((cur.amount + amt) * 100) / 100;
        cur.ids.push(ar.id);
        arrearsByEmp.set(ar.employeeId, cur);
    }
    const declByEmp = new Map();
    for (const d of taxDeclarations) {
        declByEmp.set(d.employeeId, d);
    }
    const varInputsByEmp = new Map();
    for (const vi of variableInputs) {
        const list = varInputsByEmp.get(vi.employeeId) || [];
        list.push(vi);
        varInputsByEmp.set(vi.employeeId, list);
    }
    const rostersByEmp = new Map();
    for (const r of periodShiftRosters) {
        const list = rostersByEmp.get(r.employeeId) || [];
        list.push(r);
        rostersByEmp.set(r.employeeId, list);
    }
    const encashmentsByEmp = new Map();
    for (const enc of scheduledEncashments) {
        const list = encashmentsByEmp.get(enc.employeeId) || [];
        list.push(enc);
        encashmentsByEmp.set(enc.employeeId, list);
    }
    const ewaByEmp = new Map();
    for (const ewa of ewaDrawdowns) {
        const list = ewaByEmp.get(ewa.employeeId) || [];
        list.push(ewa);
        ewaByEmp.set(ewa.employeeId, list);
    }
    const ytdByEmp = new Map();
    const seenEmpPeriod = new Set();
    for (const p of (priorFyPayslips || [])) {
        const dedupKey = `${p.employeeId}:${p.periodYear}-${p.periodMonth}`;
        if (seenEmpPeriod.has(dedupKey))
            continue;
        seenEmpPeriod.add(dedupKey);
        const cur = ytdByEmp.get(p.employeeId) || { gross: 0, tds: 0, months: 0 };
        const bd = p.breakdown && typeof p.breakdown === "object" ? p.breakdown : {};
        const dedArr = Array.isArray(bd.deductions) ? bd.deductions : [];
        const tdsFromArr = dedArr
            .filter((d) => ["TDS", "IT"].includes(String(d?.code || "").toUpperCase()) || String(d?.name || "").toLowerCase().includes("tds"))
            .reduce((s, d) => s + Number(d?.amount || 0), 0);
        const tdsVal = Number((!Array.isArray(bd.deductions) ? bd.deductions?.tds : undefined) ??
            bd.employerStatutory?.incomeTax ??
            tdsFromArr ??
            0);
        cur.gross = Math.round((cur.gross + Number(p.grossSalary || 0)) * 100) / 100;
        cur.tds = Math.round((cur.tds + tdsVal) * 100) / 100;
        cur.months += 1;
        ytdByEmp.set(p.employeeId, cur);
    }
    const epfRule = statutoryRules.find((r) => r.ruleType === "EPF");
    const esiRule = statutoryRules.find((r) => r.ruleType === "ESI");
    let totalGross = 0;
    let totalDed = 0;
    let totalNet = 0;
    const monthDays = new Date(run.periodYear, run.periodMonth, 0).getDate();
    const VAR_DEDUCTION_TYPES = new Set(["deduction", "advance_recovery"]);
    await db.$transaction(async (tx) => {
        await tx.payrollSnapshot.deleteMany({ where: { payrollRunId: run.id, tenantId } });
        await tx.payslip.deleteMany({ where: { payrollRunId: run.id, tenantId } });
        for (const a of assignments) {
            const emp = a.employee || {};
            const bd = computeSalaryBreakdown(a);
            const attSummary = attendanceMap.get(a.employeeId);
            const workingDays = Number(attSummary?.totalMonthDays || monthDays);
            const lopDays = Math.max(0, Math.min(workingDays, Number(attSummary?.finalLopDays || 0)));
            const presentDays = Math.max(0, Math.round((workingDays - lopDays) * 100) / 100);
            const proration = workingDays > 0 ? Math.max(0, (workingDays - lopDays) / workingDays) : 1;
            const overtimeHours = Math.max(0, Number(attSummary?.overtimeHours || 0));
            const earnedBasic = Math.round(bd.basicSalary * proration * 100) / 100;
            const earningsList = bd.components
                .filter((c) => c.type !== "deduction" && !c.isBasic)
                .map((c) => ({
                code: c.code || "",
                name: c.name,
                amount: Math.round(Number(c.monthlyAmount || 0) * proration * 100) / 100,
            }));
            const nominalMonthlyEarnings = Math.round((bd.basicSalary + bd.additionalEarnings) * 100) / 100;
            const earnedComponentSum = Math.round(earningsList.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
            const lopDeduction = Math.max(0, Math.round((nominalMonthlyEarnings - (earnedBasic + earnedComponentSum)) * 100) / 100);
            // Single canonical Factories Act OT = 2x hourly Basic rate (26 working days × 8 hrs)
            const overtimeEarnings = (0, payroll_orchestrator_service_1.computeUnifiedOvertimeAmount)(bd.basicSalary, overtimeHours);
            const empClaims = claimsByEmp.get(a.employeeId) || [];
            const reimbursementAmount = Math.round(empClaims.reduce((s, c) => s + Number(c.amount || 0), 0) * 100) / 100;
            const arrearInfo = arrearsByEmp.get(a.employeeId) || { amount: 0, ids: [] };
            const arrearAmount = arrearInfo.amount;
            if (overtimeEarnings > 0) {
                earningsList.push({ code: "OVERTIME", name: "Overtime Earnings", amount: overtimeEarnings });
            }
            if (arrearAmount > 0) {
                earningsList.push({ code: "ARREARS", name: "Salary Arrears", amount: arrearAmount });
            }
            if (reimbursementAmount > 0) {
                earningsList.push({ code: "REIMBURSEMENT", name: "Approved Reimbursements", amount: reimbursementAmount });
            }
            // Active Shift Allowance Rules
            const empRosters = rostersByEmp.get(a.employeeId) || [];
            let shiftAllowanceAmount = 0;
            let shiftAllowancePfWages = 0;
            const shiftAllowanceItems = [];
            for (const rule of activeShiftRules) {
                const allowedDepts = Array.isArray(rule.departmentsJson) && rule.departmentsJson.length > 0
                    ? new Set(rule.departmentsJson)
                    : null;
                if (allowedDepts && !allowedDepts.has(emp.departmentId))
                    continue;
                const excludedTypes = new Set(Array.isArray(rule.excludeEmploymentTypes) ? rule.excludeEmploymentTypes : []);
                if (excludedTypes.has(String(emp.employmentType || "")))
                    continue;
                const qualifyingShifts = empRosters.filter((r) => r.shift && shiftMatchesAllowanceWindow(r.shift.startTime, r.shift.endTime, rule.shiftWindow)).length;
                if (qualifyingShifts <= 0 || qualifyingShifts < Number(rule.minDaysWorked || 0))
                    continue;
                let ruleAmt = Math.round(qualifyingShifts * Number(rule.ratePerShift || 0) * 100) / 100;
                if (rule.monthlyCap !== null && rule.monthlyCap !== undefined && ruleAmt > Number(rule.monthlyCap)) {
                    ruleAmt = Math.round(Number(rule.monthlyCap) * 100) / 100;
                }
                if (ruleAmt > 0) {
                    shiftAllowanceAmount = Math.round((shiftAllowanceAmount + ruleAmt) * 100) / 100;
                    if (rule.includeInPf === true) {
                        shiftAllowancePfWages = Math.round((shiftAllowancePfWages + ruleAmt) * 100) / 100;
                    }
                    shiftAllowanceItems.push({
                        ruleId: rule.id,
                        ruleName: rule.name,
                        shifts: qualifyingShifts,
                        amount: ruleAmt,
                    });
                    earningsList.push({
                        code: "SHIFT_ALLOWANCE",
                        name: rule.name || "Shift Allowance",
                        amount: ruleAmt,
                    });
                }
            }
            // Approved / Scheduled Leave Encashments
            const empEncashments = encashmentsByEmp.get(a.employeeId) || [];
            let leaveEncashmentAmount = 0;
            for (const enc of empEncashments) {
                const rawEncAmt = enc.netPayableAmount ?? enc.grossAmount ?? Number(enc.approvedDays ?? enc.days ?? 0) * (bd.basicSalary / 30);
                const encAmt = Math.round(Number(rawEncAmt || 0) * 100) / 100;
                if (encAmt > 0) {
                    leaveEncashmentAmount = Math.round((leaveEncashmentAmount + encAmt) * 100) / 100;
                    earningsList.push({
                        code: enc.payrollComponent?.code || "LEAVE_ENCASH",
                        name: enc.payrollComponent?.name || `Leave Encashment (${enc.leaveType?.name || "Leave"})`,
                        amount: encAmt,
                    });
                }
            }
            // Approved / Validated / Locked Payroll Variable Inputs (earnings & post-tax deductions separated)
            const empVariableInputs = varInputsByEmp.get(a.employeeId) || [];
            let variableEarnings = 0;
            let variableReimbursementEarnings = 0;
            let variableDeductions = 0;
            const variableDeductionItems = [];
            for (const vi of empVariableInputs) {
                const amt = Math.round(Number(vi.amount || 0) * 100) / 100;
                if (amt <= 0)
                    continue;
                const inputTypeLower = String(vi.inputType || "").toLowerCase();
                if (VAR_DEDUCTION_TYPES.has(inputTypeLower)) {
                    variableDeductions = Math.round((variableDeductions + amt) * 100) / 100;
                    variableDeductionItems.push({
                        code: inputTypeLower.toUpperCase() || "VAR_DED",
                        name: vi.label || "Variable Deduction",
                        amount: amt,
                    });
                }
                else {
                    variableEarnings = Math.round((variableEarnings + amt) * 100) / 100;
                    if (inputTypeLower === "reimbursement") {
                        variableReimbursementEarnings = Math.round((variableReimbursementEarnings + amt) * 100) / 100;
                    }
                    earningsList.push({
                        code: inputTypeLower.toUpperCase() || "VARIABLE",
                        name: vi.label || "Variable Pay",
                        amount: amt,
                    });
                }
            }
            const totalComponentEarnings = Math.round(earningsList.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
            const grossPay = Math.round((earnedBasic + totalComponentEarnings) * 100) / 100;
            // Statutory PF/ESI/PT/TDS gross excludes non-taxable reimbursements and is NEVER corrupted by EWA or post-tax deductions
            const statutoryGross = Math.max(0, Math.round((grossPay - reimbursementAmount - variableReimbursementEarnings) * 100) / 100);
            // Custom deduction components assigned to this employee
            const deductionsList = bd.components
                .filter((c) => c.type === "deduction")
                .map((c) => ({
                code: c.code || "",
                name: c.name,
                amount: Math.round(Number(c.monthlyAmount || 0) * 100) / 100,
            }))
                .filter((d) => d.amount > 0);
            const hasDedMatch = (codes, keywords) => deductionsList.some((d) => {
                const c = String(d.code || "").toUpperCase();
                const n = String(d.name || "").toLowerCase();
                return codes.includes(c) || keywords.some((k) => n.includes(k));
            });
            // 1. EPF (respects pfEligible & includeInPf components)
            const pfExtraWages = bd.components
                .filter((c) => c.type !== "deduction" && !c.isBasic && c.includeInPf)
                .reduce((s, c) => s + Math.round(Number(c.monthlyAmount || 0) * proration * 100) / 100, 0) +
                shiftAllowancePfWages;
            const pfWageBase = Math.round((earnedBasic + pfExtraWages) * 100) / 100;
            const hasPfComp = hasDedMatch(["PF", "EPF", "PF_EE"], ["provident fund", "epf"]);
            const pfCalc = emp.pfEligible !== false
                ? (0, payroll_engine_service_1.calculateStatutoryEPF)(pfWageBase, true, epfRule)
                : { employeePf: 0, epfEmployer: 0, eps: 0, edli: 0, adminCharges: 0, totalEmployerCost: 0 };
            const epfEmployee = hasPfComp
                ? deductionsList
                    .filter((d) => ["PF", "EPF", "PF_EE"].includes(String(d.code || "").toUpperCase()) ||
                    String(d.name || "").toLowerCase().includes("pf") ||
                    String(d.name || "").toLowerCase().includes("provident"))
                    .reduce((s, d) => s + Number(d.amount || 0), 0)
                : pfCalc.employeePf;
            const epfEmployer = Math.round(((pfCalc.epfEmployer || 0) + (pfCalc.eps || 0)) * 100) / 100;
            const edliCharges = Number(pfCalc.edli || 0);
            const pfAdminCharges = Number(pfCalc.adminCharges || 0);
            if (!hasPfComp && epfEmployee > 0) {
                deductionsList.push({ code: "PF", name: "Provident Fund (EPF)", amount: epfEmployee });
            }
            // 2. ESIC (0.75% Employee / 3.25% Employer; FIX-020: ESIC Reg 4 6-month contribution cycle lock)
            const hasEsiComp = hasDedMatch(["ESI", "ESIC", "ESI_EE"], ["esi", "state insurance"]);
            const esiCyclePeriods = (0, india_tax_surcharge_1.getPriorEsiCyclePeriods)(Number(run.periodMonth), Number(run.periodYear));
            const wasEsiEligibleInCycle = esiCyclePeriods.length > 0 &&
                priorFyPayslips.some((ps) => ps.employeeId === emp.id &&
                    esiCyclePeriods.some((cp) => cp.periodMonth === Number(ps.periodMonth) && cp.periodYear === Number(ps.periodYear)) &&
                    (Number(ps.breakdown?.esicEmployee || ps.breakdown?.esi || 0) > 0 ||
                        (Array.isArray(ps.breakdown?.deductions) &&
                            ps.breakdown.deductions.some((d) => ["ESI", "ESIC", "ESI_EE"].includes(String(d?.code || "").toUpperCase()) &&
                                Number(d?.amount || 0) > 0))));
            const esiCalc = emp.esiEligible !== false
                ? (0, payroll_engine_service_1.calculateStatutoryESI)(statutoryGross, false, esiRule, {
                    wasEligibleAtCycleStart: wasEsiEligibleInCycle,
                })
                : { isEligible: false, employeeEsi: 0, employerEsi: 0 };
            const esicEmployee = hasEsiComp
                ? deductionsList
                    .filter((d) => ["ESI", "ESIC", "ESI_EE"].includes(String(d.code || "").toUpperCase()) ||
                    String(d.name || "").toLowerCase().includes("esi"))
                    .reduce((s, d) => s + Number(d.amount || 0), 0)
                : esiCalc.employeeEsi;
            const esicEmployer = Number(esiCalc.employerEsi || 0);
            if (!hasEsiComp && esicEmployee > 0) {
                deductionsList.push({ code: "ESI", name: "Employee State Insurance (ESIC)", amount: esicEmployee });
            }
            // 3. State Professional Tax (PT)
            const hasPtComp = hasDedMatch(["PT", "PROF_TAX"], ["professional tax"]);
            const empState = emp.workStateCode || emp.state || "MH";
            const ptAmount = hasPtComp
                ? deductionsList
                    .filter((d) => ["PT", "PROF_TAX"].includes(String(d.code || "").toUpperCase()) ||
                    String(d.name || "").toLowerCase().includes("professional tax"))
                    .reduce((s, d) => s + Number(d.amount || 0), 0)
                : emp.ptEligible !== false && presentDays > 0
                    ? (0, payroll_engine_service_1.calculateProfessionalTax)(statutoryGross, empState, run.periodMonth, statutoryRules, { gender: emp.gender })
                    : 0;
            if (!hasPtComp && ptAmount > 0) {
                deductionsList.push({ code: "PT", name: "Professional Tax (PT)", amount: ptAmount });
            }
            // 4. Income Tax TDS (Section 392 — realistic FY YTD projection & remaining-period withholding)
            const hasTdsComp = hasDedMatch(["TDS", "IT"], ["income tax", "tds"]);
            const empDecl = declByEmp.get(a.employeeId);
            const effectiveRegime = (String(empDecl?.taxRegime || emp.taxRegime || "new").toLowerCase() === "old" ? "old" : "new");
            const remainingFyPeriods = run.periodMonth >= 4 ? Math.max(1, 16 - run.periodMonth) : Math.max(1, 4 - run.periodMonth);
            const ytdStat = ytdByEmp.get(a.employeeId) || { gross: 0, tds: 0, months: 0 };
            const projectedAnnualGross = ytdStat.months > 0
                ? Math.round((ytdStat.gross + statutoryGross * remainingFyPeriods) * 100) / 100
                : Math.round(statutoryGross * 12 * 100) / 100;
            const tdsCalcResult = !hasTdsComp && emp.tdsEligible !== false
                ? (0, payroll_engine_service_1.calculateAnnualTDS)(projectedAnnualGross, effectiveRegime, empDecl
                    ? {
                        taxRegime: effectiveRegime,
                        houseRentPaid: Number(empDecl.houseRentPaid || 0),
                        section80C: Number(empDecl.section80C || 0),
                        section80D: Number(empDecl.section80D || 0),
                        section80G: Number(empDecl.section80G || 0),
                        homeLoanInterest: Number(empDecl.homeLoanInterest || 0),
                        otherIncome: Number(empDecl.otherIncome || 0),
                    }
                    : undefined, {
                    statutoryRules: statutoryRules,
                    periodMonth: run.periodMonth,
                    periodYear: run.periodYear,
                    financialYear: canonicalFy,
                    tdsAlreadyDeducted: ytdStat.tds,
                    remainingPeriods: remainingFyPeriods,
                    redistributeRemaining: true,
                    isFinalPeriod: remainingFyPeriods === 1,
                })
                : null;
            const tdsAmount = hasTdsComp
                ? deductionsList
                    .filter((d) => ["TDS", "IT"].includes(String(d.code || "").toUpperCase()) ||
                    String(d.name || "").toLowerCase().includes("tds") ||
                    String(d.name || "").toLowerCase().includes("income tax"))
                    .reduce((s, d) => s + Number(d.amount || 0), 0)
                : Number(tdsCalcResult?.monthlyTdsDeduction || 0);
            if (!hasTdsComp && tdsAmount > 0) {
                deductionsList.push({ code: "TDS", name: "Income Tax (TDS)", amount: tdsAmount });
            }
            // 5. Post-tax Voluntary / Advance Recoveries (NEVER corrupt statutory PF/ESI/PT/TDS gross)
            const loanEmi = loanByEmp.get(a.employeeId) || 0;
            if (loanEmi > 0) {
                deductionsList.push({ code: "LOAN_EMI", name: "Loan EMI Recovery", amount: loanEmi });
            }
            for (const vd of variableDeductionItems) {
                deductionsList.push(vd);
            }
            const empEwaList = ewaByEmp.get(a.employeeId) || [];
            const ewaRecovery = Math.round(empEwaList.reduce((s, reqItem) => s + Number(reqItem.requestedAmountInr || 0), 0) * 100) / 100;
            if (ewaRecovery > 0) {
                deductionsList.push({
                    code: "EWA_RECOVERY",
                    name: "Earned Wage Access Advance Recovery",
                    amount: ewaRecovery,
                });
            }
            const deductions = Math.round(deductionsList.reduce((s, d) => s + Number(d.amount || 0), 0) * 100) / 100;
            const netPay = Math.round(Math.max(0, grossPay - deductions) * 100) / 100;
            const ctc = Math.round((grossPay + epfEmployer + edliCharges + pfAdminCharges + esicEmployer) * 100) / 100;
            const mmu = Math.round((ctc - edliCharges - pfAdminCharges) * 0.1 * 100) / 100;
            const gst = Math.round((ctc + mmu) * 0.18 * 100) / 100;
            const totalBilling = Math.round((ctc + mmu + gst) * 100) / 100;
            totalGross = Math.round((totalGross + grossPay) * 100) / 100;
            totalDed = Math.round((totalDed + deductions) * 100) / 100;
            totalNet = Math.round((totalNet + netPay) * 100) / 100;
            const breakdownPayload = {
                basicSalary: earnedBasic,
                nominalBasicSalary: bd.basicSalary,
                componentEarnings: totalComponentEarnings,
                totalEarnings: grossPay,
                lopDeduction,
                overtimeEarnings,
                shiftAllowanceAmount,
                shiftAllowanceItems,
                leaveEncashmentAmount,
                encashmentRequestIds: empEncashments.map((e) => e.id),
                variableEarnings,
                variableDeductions,
                variableInputIds: empVariableInputs.map((v) => v.id),
                ewaRecovery,
                ewaDrawdownIds: empEwaList.map((e) => e.id),
                loanRecovery: loanEmi,
                reimbursements: reimbursementAmount,
                claimIds: empClaims.map((c) => c.id),
                arrearAmount,
                arrearIds: arrearInfo.ids,
                statutoryGross,
                grossPay,
                componentDeductions: deductions,
                totalDeductions: deductions,
                netPay,
                payDate: meta.payDate,
                payPeriodStart: meta.payPeriodStart,
                payPeriodEnd: meta.payPeriodEnd,
                earnings: earningsList,
                deductions: deductionsList,
                employerStatutory: {
                    epfEmployee,
                    epfEmployer,
                    edliCharges,
                    pfAdminCharges,
                    esicEmployee,
                    esicEmployer,
                    professionalTax: ptAmount,
                    incomeTax: tdsAmount,
                    ctc,
                },
                employerContributions: {
                    epf: epfEmployer,
                    eps: 0,
                    edli: edliCharges,
                    adminCharges: pfAdminCharges,
                    esiEmployer: esicEmployer,
                    lwfEmployer: 0,
                    totalEmployerCost: Math.round((epfEmployer + edliCharges + pfAdminCharges + esicEmployer) * 100) / 100,
                },
                tdsProjection: tdsCalcResult
                    ? {
                        financialYear: canonicalFy,
                        taxRegime: effectiveRegime,
                        projectedAnnualGross,
                        netTaxableIncome: tdsCalcResult.netTaxableIncome,
                        totalAnnualTds: tdsCalcResult.totalAnnualTds,
                        tdsAlreadyDeducted: ytdStat.tds,
                        remainingPeriods: remainingFyPeriods,
                        monthlyTds: tdsAmount,
                    }
                    : null,
                billing: {
                    billableCtc: ctc,
                    serviceChargePct: 10,
                    mmu,
                    gst,
                    totalBilling,
                },
                attendance: {
                    workingDays,
                    presentDays,
                    absentDays: Math.max(0, Math.round((workingDays - presentDays) * 100) / 100),
                    halfDays: Number(attSummary?.halfDays || 0),
                    holidayDays: 0,
                    paidLeave: Number(attSummary?.approvedPaidLeaveDays || 0),
                    unpaidLeave: Number(attSummary?.approvedUnpaidLeaveDays || 0),
                    lopDays,
                    effectivePaidDays: presentDays,
                    overtimeHours,
                },
            };
            await tx.payrollSnapshot.create({
                data: {
                    tenantId,
                    payrollRunId: run.id,
                    employeeId: a.employeeId,
                    periodMonth: run.periodMonth,
                    periodYear: run.periodYear,
                    snapshotData: breakdownPayload,
                    ctcAnnual: new decimal_js_1.default(a.ctcAnnual || Number(a.ctcMonthly || 0) * 12),
                    grossEarned: new decimal_js_1.default(grossPay),
                    totalDeductions: new decimal_js_1.default(deductions),
                    netPay: new decimal_js_1.default(netPay),
                    lopDays: new decimal_js_1.default(lopDays),
                    payableDays: new decimal_js_1.default(presentDays),
                },
            });
            const createdPayslip = await tx.payslip.create({
                data: {
                    tenantId,
                    payrollRunId: run.id,
                    employeeId: a.employeeId,
                    periodMonth: run.periodMonth,
                    periodYear: run.periodYear,
                    grossSalary: new decimal_js_1.default(grossPay),
                    deductions: new decimal_js_1.default(deductions),
                    netSalary: new decimal_js_1.default(netPay),
                    breakdown: breakdownPayload,
                    status: "draft",
                    isPublished: false,
                    publishedAt: null,
                },
            });
            if (empVariableInputs.length > 0 && tx.payrollVariableInput) {
                await tx.payrollVariableInput
                    .updateMany({
                    where: { tenantId, id: { in: empVariableInputs.map((v) => v.id) } },
                    data: { payrollRunId: run.id },
                })
                    .catch(() => { });
            }
            if (empEncashments.length > 0 && tx.leaveEncashmentRequest) {
                await tx.leaveEncashmentRequest
                    .updateMany({
                    where: {
                        tenantId,
                        id: { in: empEncashments.map((e) => e.id) },
                        status: { in: ["PAYROLL_PENDING", "PAYROLL_PROCESSING", "APPROVED", "approved"] },
                    },
                    data: {
                        status: "PAYROLL_PROCESSING",
                        payrollStatus: "PAYROLL_PROCESSING",
                        payrollRunId: run.id,
                        payslipId: createdPayslip.id,
                    },
                })
                    .catch(() => { });
            }
        }
        const currentVs = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
            ? run.varianceSummary
            : {};
        // Strictly save calculated run in draft/calculated unpublished state (NEVER auto-complete/approve/publish!)
        await tx.payrollRun.update({
            where: { id: run.id },
            data: {
                employeeCount: assignments.length,
                totalAmount: new decimal_js_1.default(totalGross).toDecimalPlaces(2),
                totalDeductions: new decimal_js_1.default(totalDed).toDecimalPlaces(2),
                totalNet: new decimal_js_1.default(totalNet).toDecimalPlaces(2),
                status: "draft",
                approvalStatus: "calculated",
                processedAt: new Date(),
                isPublished: false,
                publishedAt: null,
                varianceSummary: {
                    ...currentVs,
                    meta,
                },
            },
        });
    });
    const refreshed = await db.payrollRun.findUnique({
        where: { id: run.id },
        include: { _count: { select: { payslips: true, snapshots: true } } },
    });
    return {
        employeeCount: assignments.length,
        totalGross,
        totalDeductions: totalDed,
        totalNet,
        meta,
        run: refreshed,
    };
}
/**
 * POST /runs/:id/generate-payslips — Process run & generate draft unpublished payslips via unified engine.
 */
exports.hrPayrollRouter.post("/runs/:id/generate-payslips", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const result = await executeUnifiedPayrollCalculation(db, tenantId, run);
        invalidatePayrollRunsCache(tenantId);
        return res.json({
            success: true,
            message: `Generated ${result.employeeCount} draft payslips for ${result.meta.title} (pending approval & publish)`,
            employeeCount: result.employeeCount,
            totalGross: result.totalGross,
            totalDeductions: result.totalDeductions,
            totalNet: result.totalNet,
            run: enrichPayrollRun(result.run),
        });
    }
    catch (err) {
        return res.status(err?.statusCode || 400).json({ error: err.message });
    }
});
/**
 * Helper: Convert INR amount to Indian Rupees words (Lakhs / Thousands / Paise)
 */
function numberToIndianRupeesWords(amount) {
    const ones = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const twoDigits = (n) => {
        if (n < 20)
            return ones[n];
        return `${tens[Math.floor(n / 10)]}${n % 10 ? " " + ones[n % 10] : ""}`;
    };
    const threeDigits = (n) => {
        if (n >= 100) {
            return `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? " and " + twoDigits(n % 100) : ""}`;
        }
        return twoDigits(n);
    };
    const rupees = Math.floor(Math.abs(amount));
    const paise = Math.round((Math.abs(amount) - rupees) * 100);
    let words = "";
    if (rupees === 0) {
        words = "Zero";
    }
    else {
        const crores = Math.floor(rupees / 10000000);
        const lakhs = Math.floor((rupees % 10000000) / 100000);
        const thousands = Math.floor((rupees % 100000) / 1000);
        const rem = rupees % 1000;
        const parts = [];
        if (crores)
            parts.push(`${twoDigits(crores)} Crore`);
        if (lakhs)
            parts.push(`${twoDigits(lakhs)} Lakh`);
        if (thousands)
            parts.push(`${twoDigits(thousands)} Thousand`);
        if (rem)
            parts.push(threeDigits(rem));
        words = parts.join(" ");
    }
    return `Indian Rupees ${words}${paise > 0 ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}
/**
 * Helper: Compute Client Billing Reconciliation for a Payroll Run
 */
async function computeRunBillingSummary(db, tenantId, runId, serviceChargePct = 10) {
    const run = await db.payrollRun.findFirst({
        where: { id: runId, tenantId },
        include: {
            payslips: {
                include: {
                    employee: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            gender: true,
                            position: true,
                            dateOfBirth: true,
                            joinedAt: true,
                            pan: true,
                            aadhaar: true,
                            phone: true,
                            email: true,
                            uan: true,
                            pfNumber: true,
                            esiNumber: true,
                            bankName: true,
                            bankAccount: true,
                            bankIfsc: true,
                            department: { select: { name: true } },
                        },
                    },
                },
                orderBy: { createdAt: "asc" },
            },
        },
    });
    if (!run)
        return null;
    const meta = getRunMeta(run);
    const monthDays = new Date(run.periodYear, run.periodMonth, 0).getDate();
    let totalBasic = 0;
    let totalGross = 0;
    let totalEpfEE = 0;
    let totalEpfER = 0;
    let totalEdli = 0;
    let totalPfAdmin = 0;
    let totalEsicEE = 0;
    let totalEsicER = 0;
    let totalPt = 0;
    let totalIt = 0;
    let totalDeductions = 0;
    let totalNetPay = 0;
    let totalCtc = 0;
    let totalMmu = 0;
    const earningColSet = new Set();
    const deductionColSet = new Set();
    const rows = (run.payslips || []).map((ps) => {
        const norm = normalizePayslipBreakdown(ps);
        const bd = norm.bd;
        const empStat = bd.employerStatutory || {};
        const empContrib = bd.employerContributions || {};
        const basic = norm.basicSalary;
        const gross = norm.grossPay;
        const epfWage = Math.min(basic, 15000);
        const epfEE = Number(empStat.epfEmployee ?? norm.rawDeductionsObj?.providentFund ?? Math.min(1800, Math.round(epfWage * 0.12)));
        const epfER = Number(empStat.epfEmployer ?? ((empContrib.epf || 0) + (empContrib.eps || 0) || Math.min(1800, Math.round(epfWage * 0.12))));
        const edli = Number(empStat.edliCharges ?? empContrib.edli ?? Math.min(75, Math.round(epfWage * 0.005)));
        const pfAdmin = Number(empStat.pfAdminCharges ?? empContrib.adminCharges ?? Math.min(75, Math.round(epfWage * 0.005)));
        const esicEE = Number(empStat.esicEmployee ?? norm.rawDeductionsObj?.esi ?? 0);
        const esicER = Number(empStat.esicEmployer ?? empContrib.esiEmployer ?? 0);
        const pt = Number(empStat.professionalTax ?? norm.rawDeductionsObj?.professionalTax ?? 0);
        const it = Number(empStat.incomeTax ?? norm.rawDeductionsObj?.tds ?? 0);
        const ctc = Number(empStat.ctc ?? gross + epfER + edli + pfAdmin + esicER);
        const mmu = Math.round(((ctc - edli - pfAdmin) * (serviceChargePct / 100)) * 100) / 100;
        const gst = Math.round((ctc + mmu) * 0.18 * 100) / 100;
        const billing = Math.round((ctc + mmu + gst) * 100) / 100;
        const ded = norm.totalDeductions;
        const net = norm.netPay;
        const earningsMap = {};
        for (const e of norm.earningsList) {
            earningColSet.add(e.name);
            earningsMap[e.name] = Math.round(((earningsMap[e.name] || 0) + e.amount) * 100) / 100;
        }
        const deductionsMap = {};
        for (const d of norm.deductionsList) {
            deductionColSet.add(d.name);
            deductionsMap[d.name] = Math.round(((deductionsMap[d.name] || 0) + d.amount) * 100) / 100;
        }
        totalBasic += basic;
        totalGross += gross;
        totalEpfEE += epfEE;
        totalEpfER += epfER;
        totalEdli += edli;
        totalPfAdmin += pfAdmin;
        totalEsicEE += esicEE;
        totalEsicER += esicER;
        totalPt += pt;
        totalIt += it;
        totalDeductions += ded;
        totalNetPay += net;
        totalCtc += ctc;
        totalMmu += mmu;
        return {
            employee: ps.employee,
            monthDays,
            payableDays: Number(norm.attendance.presentDays ?? monthDays),
            lopDays: Number(norm.attendance.lopDays ?? 0),
            basic,
            gross,
            epfEE,
            epfER,
            edli,
            pfAdmin,
            esicEE,
            esicER,
            pt,
            it,
            ctc,
            mmu,
            gst,
            billing,
            deductions: ded,
            netPay: net,
            earnings: norm.earningsList,
            deductionsList: norm.deductionsList,
            earningsMap,
            deductionsMap,
        };
    });
    const billableCtc = Math.round(totalCtc * 100) / 100;
    const mmuAmount = Math.round(totalMmu * 100) / 100;
    const subTotal = Math.round((billableCtc + mmuAmount) * 100) / 100;
    const cgst = Math.round(subTotal * 0.09 * 100) / 100;
    const sgst = Math.round(subTotal * 0.09 * 100) / 100;
    const totalGst = Math.round((cgst + sgst) * 100) / 100;
    const invoiceTotal = Math.round((subTotal + totalGst) * 100) / 100;
    return {
        run: enrichPayrollRun(run),
        meta,
        rows,
        componentColumns: {
            earnings: Array.from(earningColSet),
            deductions: Array.from(deductionColSet),
        },
        summary: {
            employeeCount: rows.length,
            totalBasic: Math.round(totalBasic * 100) / 100,
            totalGross: Math.round(totalGross * 100) / 100,
            pfContribution: Math.round((totalEpfEE + totalEpfER + totalEdli + totalPfAdmin) * 100) / 100,
            epfEE: Math.round(totalEpfEE * 100) / 100,
            epfER: Math.round(totalEpfER * 100) / 100,
            edli: Math.round(totalEdli * 100) / 100,
            pfAdmin: Math.round(totalPfAdmin * 100) / 100,
            edliAndAdmin: Math.round((totalEdli + totalPfAdmin) * 100) / 100,
            esicEE: Math.round(totalEsicEE * 100) / 100,
            esicER: Math.round(totalEsicER * 100) / 100,
            esicContribution: Math.round((totalEsicEE + totalEsicER) * 100) / 100,
            incomeTax: Math.round(totalIt * 100) / 100,
            professionalTax: Math.round(totalPt * 100) / 100,
            totalDeductions: Math.round(totalDeductions * 100) / 100,
            netSalaryPayable: Math.round(totalNetPay * 100) / 100,
            billableCtc,
            serviceChargePct,
            mmuAmount,
            subTotal,
            cgst,
            sgst,
            totalGst,
            invoiceTotal,
            amountInWords: numberToIndianRupeesWords(invoiceTotal),
        },
    };
}
/**
 * GET /runs/:id/billing-summary — Live Client Billing & Statutory Reconciliation
 */
exports.hrPayrollRouter.get("/runs/:id/billing-summary", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const serviceChargePct = Number(req.query.serviceChargePct ?? 10);
        const db = (0, tenant_context_1.getTenantDb)();
        const billing = await computeRunBillingSummary(db, tenantId, req.params.id, serviceChargePct);
        if (!billing)
            return res.status(404).json({ error: "Payroll run not found" });
        return res.json(billing);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /runs/:id/export/master-excel — Dynamic Salary Component & Billing Master Sheet (.xlsx in INR)
 */
exports.hrPayrollRouter.get("/runs/:id/export/master-excel", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const serviceChargePct = Number(req.query.serviceChargePct ?? 10);
        const db = (0, tenant_context_1.getTenantDb)();
        const billing = await computeRunBillingSummary(db, tenantId, req.params.id, serviceChargePct);
        if (!billing)
            return res.status(404).json({ error: "Payroll run not found" });
        const earningCols = billing.componentColumns?.earnings || [];
        const deductionCols = billing.componentColumns?.deductions || [];
        const earningColKeys = earningCols.map((name, idx) => ({ name, key: `earn_${idx}` }));
        const deductionColKeys = deductionCols.map((name, idx) => ({ name, key: `ded_${idx}` }));
        const workbook = new exceljs_1.default.Workbook();
        const sheet = workbook.addWorksheet("Master Payroll & Billing");
        sheet.columns = [
            { header: "Employee ID", key: "code", width: 14 },
            { header: "Employee Name", key: "name", width: 24 },
            { header: "Gender", key: "gender", width: 10 },
            { header: "Designation", key: "designation", width: 22 },
            { header: "DOJ", key: "doj", width: 13 },
            { header: "PAN Number", key: "pan", width: 14 },
            { header: "Aadhaar Number", key: "aadhaar", width: 16 },
            { header: "Mobile", key: "phone", width: 14 },
            { header: "Email ID", key: "email", width: 24 },
            { header: "UAN No", key: "uan", width: 16 },
            { header: "EPF Number", key: "pfNo", width: 22 },
            { header: "ESIC Number", key: "esiNo", width: 16 },
            { header: "Bank Name", key: "bankName", width: 16 },
            { header: "Bank Account No", key: "bankAcc", width: 18 },
            { header: "IFSC Code", key: "ifsc", width: 14 },
            { header: "Month Days", key: "monthDays", width: 12 },
            { header: "Payable Days", key: "payableDays", width: 13 },
            { header: "LOP Days", key: "lopDays", width: 10 },
            { header: "Basic (INR)", key: "basic", width: 14 },
            ...earningColKeys.map((c) => ({ header: `${c.name} (INR)`, key: c.key, width: 16 })),
            { header: "Gross (INR)", key: "gross", width: 14 },
            { header: "EPFER (INR)", key: "epfER", width: 13 },
            { header: "EDLI (INR)", key: "edli", width: 12 },
            { header: "PF Admin (INR)", key: "pfAdmin", width: 14 },
            { header: "ESICER (INR)", key: "esicER", width: 13 },
            { header: "CTC (INR)", key: "ctc", width: 14 },
            { header: "MMU Service Charge", key: "mmu", width: 16 },
            { header: "GST 18%", key: "gst", width: 14 },
            { header: "Total Billing (INR)", key: "billing", width: 16 },
            ...deductionColKeys.map((c) => ({ header: `${c.name} (INR)`, key: c.key, width: 16 })),
            { header: "Total Deductions", key: "ded", width: 15 },
            { header: "NET Pay (INR)", key: "net", width: 15 },
        ];
        sheet.getRow(1).font = { bold: true };
        const dynamicTotals = {};
        for (const r of billing.rows) {
            const rowData = {
                code: r.employee?.employeeCode || "—",
                name: `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.trim(),
                gender: r.employee?.gender || "—",
                designation: r.employee?.position || "—",
                doj: r.employee?.joinedAt ? new Date(r.employee.joinedAt).toISOString().slice(0, 10) : "—",
                pan: r.employee?.pan || "—",
                aadhaar: r.employee?.aadhaar || "—",
                phone: r.employee?.phone || "—",
                email: r.employee?.email || "—",
                uan: r.employee?.uan || "—",
                pfNo: r.employee?.pfNumber || "—",
                esiNo: r.employee?.esiNumber || "Not Eligible",
                bankName: r.employee?.bankName || "—",
                bankAcc: r.employee?.bankAccount || "—",
                ifsc: r.employee?.bankIfsc || "—",
                monthDays: r.monthDays,
                payableDays: r.payableDays,
                lopDays: r.lopDays,
                basic: r.basic,
                gross: r.gross,
                epfER: r.epfER,
                edli: r.edli,
                pfAdmin: r.pfAdmin,
                esicER: r.esicER,
                ctc: r.ctc,
                mmu: r.mmu,
                gst: r.gst,
                billing: r.billing,
                ded: r.deductions,
                net: r.netPay,
            };
            for (const c of earningColKeys) {
                const amt = Number(r.earningsMap?.[c.name] || 0);
                rowData[c.key] = amt;
                dynamicTotals[c.key] = Math.round(((dynamicTotals[c.key] || 0) + amt) * 100) / 100;
            }
            for (const c of deductionColKeys) {
                const amt = Number(r.deductionsMap?.[c.name] || 0);
                rowData[c.key] = amt;
                dynamicTotals[c.key] = Math.round(((dynamicTotals[c.key] || 0) + amt) * 100) / 100;
            }
            sheet.addRow(rowData);
        }
        const totalRow = sheet.addRow({
            code: "TOTAL",
            basic: billing.summary.totalBasic,
            ...dynamicTotals,
            gross: billing.summary.totalGross,
            epfER: billing.summary.epfER,
            edli: billing.summary.edli,
            pfAdmin: billing.summary.pfAdmin,
            esicER: billing.summary.esicER,
            ctc: billing.summary.billableCtc,
            mmu: billing.summary.mmuAmount,
            gst: billing.summary.totalGst,
            billing: billing.summary.invoiceTotal,
            ded: billing.summary.totalDeductions,
            net: billing.summary.netSalaryPayable,
        });
        totalRow.font = { bold: true };
        [
            "basic",
            ...earningColKeys.map((c) => c.key),
            "gross",
            "epfER",
            "edli",
            "pfAdmin",
            "esicER",
            "ctc",
            "mmu",
            "gst",
            "billing",
            ...deductionColKeys.map((c) => c.key),
            "ded",
            "net",
        ].forEach((k) => {
            sheet.getColumn(k).numFmt = "₹#,##0.00";
        });
        const buffer = await workbook.xlsx.writeBuffer();
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="Master_Payroll_Billing_${billing.run.periodYear}_${String(billing.run.periodMonth).padStart(2, "0")}.xlsx"`);
        return res.send(Buffer.from(buffer));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /runs/:id/tax-invoice/pdf — Generate HSN 998517 Contract Staffing Tax Invoice PDF (INR)
 */
exports.hrPayrollRouter.post("/runs/:id/tax-invoice/pdf", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { invoiceNo = `INV/${new Date().getFullYear()}/${Date.now().toString().slice(-3)}`, invoiceDate = new Date().toISOString().slice(0, 10), dueDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), placeOfSupply = "Tamil Nadu (33)", supplierGstin = "", supplierBankDetails = "", clientName = "Client Organization", clientAddress = "", clientGstin = "", serviceChargePct = 10, } = req.body || {};
        const db = (0, tenant_context_1.getTenantDb)();
        const [billing, tenant] = await Promise.all([
            computeRunBillingSummary(db, tenantId, req.params.id, Number(serviceChargePct) || 10),
            db.tenant.findUnique({
                where: { id: tenantId },
                select: { name: true, logoUrl: true, address: true, phone: true },
            }),
        ]);
        if (!billing)
            return res.status(404).json({ error: "Payroll run not found" });
        const logoBuffer = await loadLogoBuffer(tenant?.logoUrl);
        const s = billing.summary;
        const monthName = MONTH_NAMES[Math.max(0, Math.min(11, billing.run.periodMonth - 1))].toUpperCase();
        const fmtInr = (n) => `Rs. ${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const doc = new pdfkit_1.default({ size: "A4", margin: 35 });
        const chunks = [];
        doc.on("data", (c) => chunks.push(c));
        const done = new Promise((resolve, reject) => {
            doc.on("end", () => resolve(Buffer.concat(chunks)));
            doc.on("error", reject);
        });
        const lx = 35;
        const w = 525;
        let y = 35;
        // Outer Header Box
        doc.rect(lx, y, w, 78).stroke("#334155");
        let tx = lx + 10;
        if (logoBuffer) {
            try {
                doc.image(logoBuffer, lx + 8, y + 12, { fit: [52, 52] });
                tx = lx + 68;
            }
            catch { }
        }
        doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a").text((tenant?.name || "COMPANY").toUpperCase(), tx, y + 10, { width: 290 });
        doc.font("Helvetica").fontSize(8.5).fillColor("#334155");
        if (tenant?.address)
            doc.text(tenant.address, tx, y + 28, { width: 290 });
        if (supplierGstin)
            doc.text(`GSTIN: ${supplierGstin}`, tx, y + 52);
        if (req.user?.email)
            doc.text(req.user.email, tx, y + 63);
        doc.font("Helvetica-Bold").fontSize(18).fillColor("#0f172a").text("TAX INVOICE", lx + 370, y + 26, { width: 145, align: "right" });
        // Invoice Meta Row
        y += 78;
        doc.rect(lx, y, w / 2, 52).stroke("#334155");
        doc.rect(lx + w / 2, y, w / 2, 52).stroke("#334155");
        doc.font("Helvetica").fontSize(8.5).fillColor("#0f172a");
        doc.text(`Invoice #: ${invoiceNo}`, lx + 8, y + 8);
        doc.text(`Invoice Date: ${fmtDateDMY(invoiceDate)}`, lx + 8, y + 20);
        doc.text(`Terms: Custom - Contract Staffing`, lx + 8, y + 32);
        doc.text(`Due Date: ${fmtDateDMY(dueDate)}`, lx + 8, y + 42);
        doc.text(`Place Of Supply: ${placeOfSupply}`, lx + w / 2 + 8, y + 8);
        // Bill To / Ship To
        y += 52;
        doc.rect(lx, y, w, 18).fill("#f1f5f9").stroke("#334155");
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.5);
        doc.text("Bill To", lx + 8, y + 5);
        doc.text("Ship To", lx + w / 2 + 8, y + 5);
        y += 18;
        doc.rect(lx, y, w / 2, 68).stroke("#334155");
        doc.rect(lx + w / 2, y, w / 2, 68).stroke("#334155");
        doc.font("Helvetica-Bold").fontSize(9).text(clientName, lx + 8, y + 8, { width: w / 2 - 16 });
        doc.text(clientName, lx + w / 2 + 8, y + 8, { width: w / 2 - 16 });
        doc.font("Helvetica").fontSize(8.5);
        if (clientAddress) {
            doc.text(clientAddress, lx + 8, y + 22, { width: w / 2 - 16 });
            doc.text(clientAddress, lx + w / 2 + 8, y + 22, { width: w / 2 - 16 });
        }
        if (clientGstin) {
            doc.text(`GSTIN: ${clientGstin}`, lx + 8, y + 52);
            doc.text(`GSTIN: ${clientGstin}`, lx + w / 2 + 8, y + 52);
        }
        // Line Items Table
        y += 68;
        doc.rect(lx, y, w, 24).fill("#f1f5f9").stroke("#334155");
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8);
        doc.text("#", lx + 5, y + 8, { width: 18 });
        doc.text("Item & Description", lx + 25, y + 8, { width: 180 });
        doc.text("HSN/SAC", lx + 210, y + 8, { width: 45 });
        doc.text("Qty", lx + 258, y + 8, { width: 28, align: "right" });
        doc.text("Rate", lx + 290, y + 8, { width: 65, align: "right" });
        doc.text("CGST 9%", lx + 358, y + 8, { width: 52, align: "right" });
        doc.text("SGST 9%", lx + 412, y + 8, { width: 52, align: "right" });
        doc.text("Amount", lx + 466, y + 8, { width: 54, align: "right" });
        y += 24;
        const lineItems = [
            {
                no: "1",
                desc: `Staffing Services - Contract Payroll ${monthName} - ${billing.run.periodYear}`,
                hsn: "998517",
                qty: "1.00",
                rate: s.billableCtc,
                cgst: Math.round(s.billableCtc * 0.09 * 100) / 100,
                sgst: Math.round(s.billableCtc * 0.09 * 100) / 100,
                amount: s.billableCtc,
            },
            {
                no: "2",
                desc: `Service Charges ${s.serviceChargePct}% On the CTC - EDLI and ADMN Charges`,
                hsn: "998517",
                qty: "1.00",
                rate: s.mmuAmount,
                cgst: Math.round(s.mmuAmount * 0.09 * 100) / 100,
                sgst: Math.round(s.mmuAmount * 0.09 * 100) / 100,
                amount: s.mmuAmount,
            },
        ];
        doc.font("Helvetica").fontSize(8.2);
        for (const it of lineItems) {
            doc.rect(lx, y, w, 34).stroke("#334155");
            doc.text(it.no, lx + 5, y + 8, { width: 18 });
            doc.text(it.desc, lx + 25, y + 8, { width: 180 });
            doc.text(it.hsn, lx + 210, y + 8, { width: 45 });
            doc.text(it.qty, lx + 258, y + 8, { width: 28, align: "right" });
            doc.text(it.rate.toLocaleString("en-IN", { minimumFractionDigits: 2 }), lx + 290, y + 8, { width: 65, align: "right" });
            doc.text(it.cgst.toLocaleString("en-IN", { minimumFractionDigits: 2 }), lx + 358, y + 8, { width: 52, align: "right" });
            doc.text(it.sgst.toLocaleString("en-IN", { minimumFractionDigits: 2 }), lx + 412, y + 8, { width: 52, align: "right" });
            doc.text(it.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 }), lx + 466, y + 8, { width: 54, align: "right" });
            y += 34;
        }
        // Totals & Amount in Words
        doc.rect(lx, y, w * 0.58, 92).stroke("#334155");
        doc.rect(lx + w * 0.58, y, w * 0.42, 92).stroke("#334155");
        doc.font("Helvetica").fontSize(8.5).text("Total In Words", lx + 8, y + 10);
        doc.font("Helvetica-BoldOblique").fontSize(9).text(s.amountInWords, lx + 8, y + 26, { width: w * 0.58 - 16 });
        const rx = lx + w * 0.58 + 10;
        const rw = w * 0.42 - 20;
        doc.font("Helvetica").fontSize(8.5);
        doc.text("Sub Total", rx, y + 10);
        doc.text(s.subTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 }), rx, y + 10, { width: rw, align: "right" });
        doc.text("CGST (9%)", rx, y + 28);
        doc.text(s.cgst.toLocaleString("en-IN", { minimumFractionDigits: 2 }), rx, y + 28, { width: rw, align: "right" });
        doc.text("SGST (9%)", rx, y + 46);
        doc.text(s.sgst.toLocaleString("en-IN", { minimumFractionDigits: 2 }), rx, y + 46, { width: rw, align: "right" });
        doc.moveTo(rx, y + 66).lineTo(rx + rw, y + 66).stroke("#334155");
        doc.font("Helvetica-Bold").fontSize(10).text("Total", rx, y + 72);
        doc.text(fmtInr(s.invoiceTotal), rx, y + 72, { width: rw, align: "right" });
        // Footer: Bank NEFT & Signature
        y += 92;
        doc.rect(lx, y, w * 0.58, 65).stroke("#334155");
        doc.rect(lx + w * 0.58, y, w * 0.42, 65).stroke("#334155");
        doc.font("Helvetica").fontSize(8).text("Thanks for your business.", lx + 8, y + 8);
        doc.text(supplierBankDetails || `NEFT / RTGS payable to ${tenant?.name || "Company"}`, lx + 8, y + 24, { width: w * 0.58 - 16 });
        doc.font("Helvetica").fontSize(8.5).text("Authorized Signature", rx, y + 48, { width: rw, align: "center" });
        doc.end();
        const buffer = await done;
        const safeInv = String(invoiceNo).replace(/[^a-zA-Z0-9_-]+/g, "_");
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Tax_Invoice_${safeInv}.pdf"`);
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate Tax Invoice PDF" });
    }
});
/**
 * DELETE /runs/:id — Delete payroll run and all linked children safely (no FK 500s)
 */
exports.hrPayrollRouter.delete("/runs/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Payroll run not found" });
        // FIX-013: Forbid hard-deleting non-draft payroll runs (preserves GL, loans, claims & audit trail)
        const runStatus = String(existing.status || "draft").toLowerCase();
        const approvalStatus = String(existing.approvalStatus || "draft").toLowerCase();
        const lockedApprovalStates = new Set(["pending_approval", "approved", "published", "paid", "locked"]);
        if (runStatus !== "draft" || lockedApprovalStates.has(approvalStatus)) {
            return res.status(409).json({
                error: `Cannot delete a payroll run in status '${runStatus}' / approval '${approvalStatus}'. Only draft runs may be deleted; use a reversal workflow for finalized runs.`,
                code: "PAYROLL_RUN_DELETE_FORBIDDEN",
            });
        }
        await db.$transaction(async (tx) => {
            // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /runs/:id (payslip) requires complete scoped set for transactional/business integrity
            const runPayslips = await tx.payslip.findMany({
                where: { payrollRunId: existing.id, tenantId },
                select: { id: true },
            });
            const payslipIds = runPayslips.map((p) => p.id);
            // 0. Release any expense claims linked to this draft payroll run
            await tx.expenseClaim.updateMany({
                where: { tenantId, payrollRunId: existing.id },
                data: { payrollRunId: null, status: "finance_approved", reimbursedAt: null },
            });
            // 1. Unlink leave encashment requests referencing this run or its payslips
            await tx.leaveEncashmentRequest.updateMany({
                where: {
                    tenantId,
                    OR: [
                        { payrollRunId: existing.id },
                        ...(payslipIds.length ? [{ payslipId: { in: payslipIds } }] : []),
                    ],
                },
                data: { payrollRunId: null, payslipId: null },
            });
            // 2. Remove statutory return filings linked to this run
            await tx.statutoryReturnFiling.deleteMany({
                where: { payrollRunId: existing.id, tenantId },
            });
            // 3. Remove bank disbursement batches & their items linked to this run
            // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /runs/:id (bankDisbursementBatch) requires complete scoped set for transactional/business integrity
            const batches = await tx.bankDisbursementBatch.findMany({
                where: { payrollRunId: existing.id, tenantId },
                select: { id: true },
            });
            const batchIds = batches.map((b) => b.id);
            if (batchIds.length) {
                await tx.bankDisbursementItem.deleteMany({
                    where: { batchId: { in: batchIds } },
                });
                await tx.bankDisbursementBatch.deleteMany({
                    where: { id: { in: batchIds } },
                });
            }
            // 4. Delete snapshots, payslips, and the run itself
            await tx.payrollSnapshot.deleteMany({ where: { payrollRunId: existing.id, tenantId } });
            await tx.payslip.deleteMany({ where: { payrollRunId: existing.id, tenantId } });
            await tx.payrollRun.delete({ where: { id: existing.id } });
        });
        invalidatePayrollRunsCache(tenantId);
        return res.json({ success: true, message: "Payroll run deleted successfully" });
    }
    catch (err) {
        console.error("[hr-payroll] DELETE /runs/:id error:", err);
        return res.status(400).json({ error: err.message || "Failed to delete payroll run" });
    }
});
/**
 * POST /runs/:id/calculate — Execute batch payroll calculation via unified payroll engine
 */
exports.hrPayrollRouter.post("/runs/:id/calculate", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const runId = req.params.id;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({
            where: { id: runId, tenantId },
        });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const result = await executeUnifiedPayrollCalculation(db, tenantId, run);
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYROLL_CALCULATED",
            resourceType: "PayrollRun",
            resourceId: run.id,
            details: {
                employeeCount: result.employeeCount,
                totalNet: String(result.totalNet),
            },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createEvent(tenantId, "payroll.calculated", "PayrollRun", run.id, {
            periodMonth: run.periodMonth,
            periodYear: run.periodYear,
            employeeCount: result.employeeCount,
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "payroll.calculated", { runId: run.id });
        invalidatePayrollRunsCache(tenantId);
        return res.json({
            success: true,
            message: "Payroll calculated successfully (draft payslips awaiting approval)",
            employeeCount: result.employeeCount,
            totalNet: result.totalNet,
            totalGross: result.totalGross,
            totalDeductions: result.totalDeductions,
            run: enrichPayrollRun(result.run),
        });
    }
    catch (err) {
        return res.status(err?.statusCode || 500).json({ error: err.message });
    }
});
/**
 * GET /runs/:id/variance — Comparative audit against previous period
 */
exports.hrPayrollRouter.get("/runs/:id/variance", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const runId = req.params.id;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const currentRun = await db.payrollRun.findFirst({
            where: { id: runId, tenantId },
            include: { snapshots: true },
        });
        if (!currentRun)
            return res.status(404).json({ error: "Run not found" });
        const prevMonth = currentRun.periodMonth === 1 ? 12 : currentRun.periodMonth - 1;
        const prevYear = currentRun.periodMonth === 1 ? currentRun.periodYear - 1 : currentRun.periodYear;
        const previousRun = await db.payrollRun.findFirst({
            where: { tenantId, periodMonth: prevMonth, periodYear: prevYear },
            include: { snapshots: true },
        });
        return res.json({
            currentRun: {
                period: `${currentRun.periodMonth}/${currentRun.periodYear}`,
                gross: currentRun.totalAmount,
                net: currentRun.totalNet,
                headcount: currentRun.employeeCount,
            },
            previousRun: previousRun
                ? {
                    period: `${previousRun.periodMonth}/${previousRun.periodYear}`,
                    gross: previousRun.totalAmount,
                    net: previousRun.totalNet,
                    headcount: previousRun.employeeCount,
                }
                : null,
            varianceSummary: currentRun.varianceSummary,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /runs/:id/approve — Maker-checker approval
 */
exports.hrPayrollRouter.post("/runs/:id/approve", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "hr_admin";
        const runId = req.params.id;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({
            where: { id: runId, tenantId },
        });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const approvalLower = String(run.approvalStatus || "").toLowerCase();
        if (!["calculated", "preview_ready", "under_review"].includes(approvalLower)) {
            return res.status(400).json({ error: `Cannot approve payroll in status: ${run.approvalStatus}` });
        }
        // FIX-032: Enforce maker-checker Segregation of Duties (approver must differ from creator/computer)
        const runMeta = run.varianceSummary || {};
        const makerId = runMeta?.computedBy || runMeta?.createdBy || run.publishedBy || null;
        if (makerId &&
            (makerId === actorId || (req.user?.email && makerId === req.user.email))) {
            return res.status(403).json({
                error: "Forbidden: Maker-checker policy prevents approving a payroll run you created or calculated.",
                code: "PAYROLL_SOD_VIOLATION",
            });
        }
        const updated = await db.payrollRun.update({
            where: { id: run.id },
            data: {
                approvalStatus: "approved",
                approvedBy: actorId,
                approvedAt: new Date(),
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYROLL_APPROVED",
            resourceType: "PayrollRun",
            resourceId: run.id,
            details: { approvedBy: actorId },
        });
        await outbox_service_1.OutboxService.createEvent(tenantId, "payroll.approved", "PayrollRun", run.id, {
            approvedBy: actorId,
        });
        invalidatePayrollRunsCache(tenantId);
        return res.json({ message: "Payroll run approved successfully", run: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /runs/:id/publish — Publish payslips to employee portal & freeze
 */
exports.hrPayrollRouter.post("/runs/:id/publish", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "hr_admin";
        const runId = req.params.id;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const run = await db.payrollRun.findFirst({
            where: { id: runId, tenantId },
        });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        if (String(run.approvalStatus || "").toLowerCase() !== "approved") {
            return res.status(400).json({ error: "Only approved payroll runs can be published." });
        }
        const publishedAt = new Date();
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /runs/:id/publish (payslip) requires complete scoped set for transactional/business integrity
        const runSlips = await db.payslip
            .findMany({
            where: { payrollRunId: run.id, tenantId },
            select: { id: true, employeeId: true, breakdown: true },
        })
            .catch(() => []);
        const ewaIdsToRecover = [];
        const varIdsToLock = [];
        const claimIdsToReimburse = [];
        for (const s of runSlips) {
            const bd = (s.breakdown || {});
            if (Array.isArray(bd.ewaDrawdownIds))
                ewaIdsToRecover.push(...bd.ewaDrawdownIds);
            if (Array.isArray(bd.variableInputIds))
                varIdsToLock.push(...bd.variableInputIds);
            if (Array.isArray(bd.claimIds))
                claimIdsToReimburse.push(...bd.claimIds);
        }
        await db.$transaction(async (tx) => {
            // Mark all payslips for this run as published
            await tx.payslip.updateMany({
                where: { payrollRunId: run.id, tenantId },
                data: {
                    status: "published",
                    isPublished: true,
                    publishedAt,
                },
            });
            if (ewaIdsToRecover.length > 0 && tx.ewaDrawdownRequest) {
                await tx.ewaDrawdownRequest
                    .updateMany({
                    where: { tenantId, id: { in: ewaIdsToRecover }, recoveredAt: null },
                    data: { status: "recovered_in_payroll", recoveredAt: publishedAt },
                })
                    .catch(() => { });
            }
            if (varIdsToLock.length > 0 && tx.payrollVariableInput) {
                await tx.payrollVariableInput
                    .updateMany({
                    where: { tenantId, id: { in: varIdsToLock } },
                    data: { status: "locked", payrollRunId: run.id },
                })
                    .catch(() => { });
            }
            if (claimIdsToReimburse.length > 0 && tx.expenseClaim) {
                await tx.expenseClaim
                    .updateMany({
                    where: { tenantId, id: { in: claimIdsToReimburse } },
                    data: {
                        status: "reimbursed",
                        payrollRunId: run.id,
                        payrollMonth: `${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}`,
                        reimbursedAt: publishedAt,
                    },
                })
                    .catch(() => { });
            }
            // Update run publish flags & transition status to completed strictly after approval
            await tx.payrollRun.update({
                where: { id: run.id },
                data: {
                    status: "completed",
                    isPublished: true,
                    publishedAt,
                    publishedBy: actorId,
                    approvalStatus: "finalized",
                },
            });
        });
        // Reconcile & mark scheduled Leave Encashment items as PAID strictly after verified payroll publish
        await leave_encashment_compoff_service_1.LeaveEncashmentCompOffService.reconcileAndMarkPayrollPaid(tenantId, {
            payrollRunId: run.id,
            actorUserId: actorId,
            actorEmail: req.user?.email || null,
        });
        const periodLabel = `${String(run.periodYear)}-${String(run.periodMonth).padStart(2, "0")}`;
        await (0, ledger_posting_service_1.autoPostPayrollToLedger)({
            tenantId,
            payrollRunId: run.id,
            period: periodLabel,
            totalGross: Number(run.totalAmount || 0),
            totalNet: Number(run.totalNet || 0),
            totalDeductions: Number(run.totalDeductions || 0),
        }).catch((glErr) => {
            console.warn(`[payroll:publish] Auto-post to GL deferred for run ${run.id}:`, glErr?.message);
        });
        invalidatePayrollRunsCache(tenantId);
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYROLL_PUBLISHED",
            resourceType: "PayrollRun",
            resourceId: run.id,
            details: { publishedBy: actorId },
        });
        await outbox_service_1.OutboxService.createEvent(tenantId, "payroll.published", "PayrollRun", run.id, {
            publishedBy: actorId,
        });
        (0, socket_1.broadcastToTenant)(tenantId, "payslip.published", {
            periodMonth: run.periodMonth,
            periodYear: run.periodYear,
        });
        return res.json({ message: "Payroll published and payslips released successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 2. PAYSLIPS MANAGEMENT (HR-PAY-01)
// =========================================================================
/**
 * GET /payslips — List payslips with month, year, employee, status, search filters & counts
 */
function enrichPayslip(ps) {
    const norm = normalizePayslipBreakdown(ps);
    const bd = norm.bd;
    const year = Number(ps.periodYear || new Date().getFullYear());
    const month = Number(ps.periodMonth || 1);
    const defaultStart = `${year}-${String(month).padStart(2, "0")}-01`;
    const defaultEnd = `${year}-${String(month).padStart(2, "0")}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;
    const defaultPayDate = new Date(year, month, 5).toISOString().slice(0, 10);
    const displayStatus = String(ps.status || "generated").toLowerCase() === "downloaded"
        ? "downloaded"
        : "generated";
    return {
        ...ps,
        employee: flattenEmployeeAvatar(ps.employee),
        grossSalary: Number(ps.grossSalary || 0),
        deductions: Number(ps.deductions || 0),
        netSalary: Number(ps.netSalary || 0),
        displayStatus,
        payDate: bd.payDate || defaultPayDate,
        payPeriodStart: bd.payPeriodStart || defaultStart,
        payPeriodEnd: bd.payPeriodEnd || defaultEnd,
        generatedOn: ps.createdAt,
        breakdown: {
            basicSalary: norm.basicSalary,
            componentEarnings: norm.componentEarnings,
            totalEarnings: norm.grossPay,
            lopDeduction: norm.lopDeduction,
            overtimeEarnings: norm.overtimeEarnings,
            grossPay: norm.grossPay,
            totalDeductions: norm.totalDeductions,
            netPay: norm.netPay,
            earnings: norm.earningsList,
            deductions: norm.deductionsList,
            attendance: norm.attendance,
        },
    };
}
exports.hrPayrollRouter.get("/payslips", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { periodMonth, month, periodYear, year, employeeId, isPublished, status, search } = req.query;
        const db = (0, tenant_context_1.getTenantDb)();
        const baseWhere = { tenantId };
        const resolvedMonth = periodMonth || month;
        const resolvedYear = periodYear || year;
        if (resolvedMonth)
            baseWhere.periodMonth = Number(resolvedMonth);
        if (resolvedYear)
            baseWhere.periodYear = Number(resolvedYear);
        if (employeeId && employeeId !== "all")
            baseWhere.employeeId = String(employeeId);
        if (isPublished !== undefined)
            baseWhere.isPublished = isPublished === "true";
        const allInPeriod = await db.payslip.findMany({
            where: baseWhere,
            include: {
                employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
            },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const enriched = allInPeriod.map(enrichPayslip);
        const counts = {
            all: enriched.length,
            generated: enriched.filter((p) => p.displayStatus === "generated").length,
            downloaded: enriched.filter((p) => p.displayStatus === "downloaded").length,
        };
        let filtered = enriched;
        if (status && status !== "all") {
            filtered = filtered.filter((p) => p.displayStatus === String(status).toLowerCase());
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            filtered = filtered.filter((p) => {
                const name = `${p.employee?.firstName || ""} ${p.employee?.lastName || ""}`.toLowerCase();
                const code = (p.employee?.employeeCode || "").toLowerCase();
                return name.includes(q) || code.includes(q);
            });
        }
        return res.json({ payslips: filtered, counts });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /payslips/export/excel — Bulk export filtered payslips to Excel (.xlsx) in INR
 */
exports.hrPayrollRouter.get("/payslips/export/excel", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { periodMonth, month, periodYear, year, employeeId } = req.query;
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (periodMonth || month)
            where.periodMonth = Number(periodMonth || month);
        if (periodYear || year)
            where.periodYear = Number(periodYear || year);
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /payslips/export/excel (payslip) export/statutory accuracy
        const rows = await db.payslip.findMany({
            where,
            include: { employee: { select: exports.EMPLOYEE_AVATAR_SELECT } },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        });
        const enriched = rows.map(enrichPayslip);
        const workbook = new exceljs_1.default.Workbook();
        const sheet = workbook.addWorksheet("Payslips (INR)");
        sheet.columns = [
            { header: "Employee Code", key: "code", width: 16 },
            { header: "Employee Name", key: "name", width: 26 },
            { header: "Department", key: "dept", width: 20 },
            { header: "Pay Period", key: "period", width: 24 },
            { header: "Pay Date", key: "payDate", width: 14 },
            { header: "Basic Salary (INR)", key: "basic", width: 18 },
            { header: "Gross Pay (INR)", key: "gross", width: 18 },
            { header: "Deductions (INR)", key: "deductions", width: 18 },
            { header: "Net Pay (INR)", key: "net", width: 18 },
            { header: "Status", key: "status", width: 14 },
        ];
        sheet.getRow(1).font = { bold: true };
        for (const ps of enriched) {
            const empName = ps.employee
                ? `${ps.employee.firstName || ""} ${ps.employee.lastName || ""}`.trim()
                : "Employee";
            sheet.addRow({
                code: ps.employee?.employeeCode || "—",
                name: empName,
                dept: ps.employee?.department?.name || "—",
                period: `${ps.payPeriodStart} to ${ps.payPeriodEnd}`,
                payDate: ps.payDate,
                basic: ps.breakdown.basicSalary,
                gross: ps.breakdown.grossPay,
                deductions: ps.breakdown.totalDeductions,
                net: ps.breakdown.netPay,
                status: ps.displayStatus,
            });
        }
        ["basic", "gross", "deductions", "net"].forEach((k) => {
            sheet.getColumn(k).numFmt = "₹#,##0.00";
        });
        const buffer = await workbook.xlsx.writeBuffer();
        const fileName = `Payslips_${where.periodYear || "All"}_${where.periodMonth || "All"}.xlsx`;
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        return res.send(Buffer.from(buffer));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to export Excel" });
    }
});
/**
 * Helper to load tenant logo buffer for PDFKit (supports data URL, local /uploads path, or HTTP URL)
 */
async function loadLogoBuffer(logoUrl) {
    if (!logoUrl || typeof logoUrl !== "string")
        return null;
    const trimmed = logoUrl.trim();
    if (!trimmed)
        return null;
    try {
        if (trimmed.startsWith("data:image/")) {
            const b64 = trimmed.split(",")[1];
            if (!b64)
                return null;
            return Buffer.from(b64, "base64");
        }
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            const safe = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(trimmed, {
                allowHttpInDev: process.env.NODE_ENV !== "production",
            });
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3000);
            try {
                const resp = await fetch(safe.url, { signal: ctrl.signal, redirect: "error" });
                if (!resp.ok)
                    return null;
                return Buffer.from(await resp.arrayBuffer());
            }
            finally {
                clearTimeout(timer);
            }
        }
        const uploadsRoot = path_1.default.resolve((0, media_service_1.getUploadsRoot)());
        const relPath = trimmed.replace(/^\/?uploads\/+/i, "");
        const localPath = path_1.default.resolve(uploadsRoot, relPath);
        if ((localPath === uploadsRoot || localPath.startsWith(uploadsRoot + path_1.default.sep)) &&
            fs_1.default.existsSync(localPath)) {
            return fs_1.default.readFileSync(localPath);
        }
    }
    catch {
        return null;
    }
    return null;
}
function fmtDateDMY(raw) {
    if (!raw)
        return "—";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime()))
        return String(raw);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
function fmtDateShortMon(raw) {
    if (!raw)
        return "—";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime()))
        return String(raw);
    const shortMons = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${String(d.getDate()).padStart(2, "0")} ${shortMons[d.getMonth()]} ${d.getFullYear()}`;
}
/**
 * GET /payslips/:id/download/pdf — Reference-layout Payslip PDF with Tenant Logo, Company Details & INR
 */
async function generatePayslipPdfBuffer(tenantId, payslipId, options) {
    const where = { id: payslipId, tenantId };
    if (options?.employeeId)
        where.employeeId = options.employeeId;
    if (options?.publishedOnly)
        where.isPublished = true;
    const db = (0, tenant_context_1.getTenantDb)();
    const [raw, tenant, companySettings] = await Promise.all([
        db.payslip.findFirst({
            where,
            include: {
                employee: {
                    select: {
                        ...exports.EMPLOYEE_AVATAR_SELECT,
                        bankName: true,
                        bankAccount: true,
                    },
                },
            },
        }),
        db.tenant.findUnique({
            where: { id: tenantId },
            select: { name: true, logoUrl: true, address: true, phone: true },
        }),
        // @bounded-exception: payroll-calculation-helper — Internal FN generatePayslipPdfBuffer (setting) requires complete scoped set for transactional/business integrity
        db.setting.findMany({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: { in: ["company", "general", "branding"] },
            },
        }),
    ]);
    if (!raw)
        return null;
    if (options?.markDownloaded !== false) {
        await db.payslip.update({
            where: { id: raw.id },
            data: { status: "downloaded" },
        });
    }
    // Resolve company details from Tenant + Settings
    const settingMap = new Map();
    for (const s of companySettings || []) {
        const val = s.valueJson;
        settingMap.set(s.key, val);
    }
    const companyName = String(settingMap.get("company_name") || tenant?.name || "Company").trim();
    const companyAddress = String(settingMap.get("company_address") || tenant?.address || "").trim();
    const companyEmail = String(settingMap.get("company_email") || settingMap.get("support_email") || options?.actorEmail || "").trim();
    const companyPhone = String(settingMap.get("company_phone") || tenant?.phone || "").trim();
    const companyLogoUrl = String(settingMap.get("company_logo") || settingMap.get("logo_url") || tenant?.logoUrl || "").trim();
    const logoBuffer = await loadLogoBuffer(companyLogoUrl);
    const ps = enrichPayslip({ ...raw, status: "downloaded" });
    const bd = ps.breakdown;
    const att = bd.attendance;
    const empName = ps.employee
        ? `${ps.employee.firstName || ""} ${ps.employee.lastName || ""}`.trim()
        : "Employee";
    const empCode = ps.employee?.employeeCode || "";
    const monthLabel = MONTH_NAMES[Math.max(0, Math.min(11, Number(ps.periodMonth || 1) - 1))];
    const fmtInr = (n) => `Rs. ${Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
    const doc = new pdfkit_1.default({ size: "A4", margin: 40 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    const pdfDone = new Promise((resolve, reject) => {
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
    });
    const leftX = 40;
    const pageW = 515;
    const rightX = leftX + pageW;
    const emerald = "#10b981";
    const darkText = "#0f172a";
    const mutedText = "#64748b";
    const lightBorder = "#e2e8f0";
    // 1. TOP COMPANY HEADER (Tenant Logo + Company Name + Address + Email | Phone)
    let y = 36;
    let textStartX = leftX;
    if (logoBuffer) {
        try {
            doc.image(logoBuffer, leftX, y, { fit: [48, 48] });
            textStartX = leftX + 58;
        }
        catch {
            textStartX = leftX;
        }
    }
    doc.fillColor(darkText).font("Helvetica-Bold").fontSize(17).text(companyName, textStartX, y);
    let headerTextY = y + 22;
    doc.font("Helvetica").fontSize(9).fillColor(mutedText);
    if (companyAddress) {
        doc.text(companyAddress, textStartX, headerTextY, { width: rightX - textStartX });
        headerTextY += 13;
    }
    const contactLine = [companyEmail, companyPhone].filter(Boolean).join(" | ");
    if (contactLine) {
        doc.text(contactLine, textStartX, headerTextY);
        headerTextY += 13;
    }
    y = Math.max(y + 52, headerTextY + 6);
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(1.8).strokeColor(emerald).stroke();
    // 2. TITLE & EMPLOYEE PAY SUMMARY
    y += 14;
    doc
        .fillColor(darkText)
        .font("Helvetica-Bold")
        .fontSize(12)
        .text(`Payslip for the month of ${monthLabel} ${ps.periodYear}`, leftX, y);
    y += 20;
    doc.fillColor(emerald).font("Helvetica-Bold").fontSize(9.5).text("Employee Pay Summary", leftX, y);
    y += 15;
    const summaryStartY = y;
    const summaryRows = [
        ["Employee Name:", empCode ? `${empName}, ${empCode}` : empName],
        ["Email:", ps.employee?.email || "—"],
        ["Bank Name:", raw.employee?.bankName || "—"],
        ["Account Number:", raw.employee?.bankAccount || "—"],
        ["Pay Period:", `${fmtDateShortMon(ps.payPeriodStart)} - ${fmtDateShortMon(ps.payPeriodEnd)}`],
        ["Pay Date:", fmtDateDMY(ps.payDate)],
        ["Generated On:", fmtDateDMY(ps.generatedOn)],
    ];
    for (const [label, val] of summaryRows) {
        doc.font("Helvetica").fontSize(9).fillColor(mutedText).text(label, leftX, y, { width: 95 });
        doc.font("Helvetica").fontSize(9).fillColor(darkText).text(val, leftX + 98, y, { width: 215 });
        y += 15;
    }
    // Right Hero Net Pay Block
    const heroX = leftX + 325;
    const heroW = pageW - 325;
    doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(mutedText)
        .text("Employee Net Pay", heroX, summaryStartY + 8, { width: heroW, align: "center" });
    doc
        .font("Helvetica-Bold")
        .fontSize(22)
        .fillColor(darkText)
        .text(fmtInr(bd.netPay), heroX, summaryStartY + 24, { width: heroW, align: "center" });
    doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(mutedText)
        .text(`Paid Days : ${att.effectivePaidDays.toFixed(2)} | LOP Days : ${att.lopDays.toFixed(2)}`, heroX, summaryStartY + 54, { width: heroW, align: "center" });
    // 3. ATTENDANCE SUMMARY TABLE (9 columns)
    y += 16;
    doc.fillColor(emerald).font("Helvetica-Bold").fontSize(9.5).text("Attendance Summary", leftX, y);
    y += 14;
    const fullPresent = Math.max(0, Math.round(att.presentDays - att.holidayDays - att.paidLeave - att.halfDays * 0.5));
    const attCols = [
        { label: "Working Days", val: String(att.workingDays) },
        { label: "Full Present", val: String(fullPresent) },
        { label: "Half Days", val: att.halfDays.toFixed(2) },
        { label: "Holidays", val: String(att.holidayDays) },
        { label: "Paid Leave", val: att.paidLeave.toFixed(2) },
        { label: "Unpaid Leave", val: att.unpaidLeave.toFixed(2) },
        { label: "Absent", val: String(att.absentDays) },
        { label: "LOP Days", val: att.lopDays.toFixed(2), bold: true },
        { label: "Overtime Hrs", val: att.overtimeHours.toFixed(2) },
    ];
    const colW = pageW / attCols.length;
    // Header row
    doc.rect(leftX, y, pageW, 18).fill("#f0f9ff").strokeColor(lightBorder).lineWidth(0.6).stroke();
    attCols.forEach((c, i) => {
        const cx = leftX + i * colW;
        if (i > 0)
            doc.moveTo(cx, y).lineTo(cx, y + 36).strokeColor(lightBorder).lineWidth(0.5).stroke();
        doc
            .fillColor("#0d9488")
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .text(c.label, cx + 2, y + 5, { width: colW - 4, align: "center" });
    });
    // Value row
    doc.rect(leftX, y + 18, pageW, 18).strokeColor(lightBorder).lineWidth(0.6).stroke();
    attCols.forEach((c, i) => {
        const cx = leftX + i * colW;
        doc
            .fillColor(darkText)
            .font(c.bold ? "Helvetica-Bold" : "Helvetica")
            .fontSize(8)
            .text(c.val, cx + 2, y + 23, { width: colW - 4, align: "center" });
    });
    // Attendance Formula Note Bar
    y += 42;
    doc.rect(leftX, y, pageW, 18).fill("#f8fafc");
    doc.rect(leftX, y, 2.5, 18).fill(emerald);
    doc
        .fillColor("#334155")
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Present Days = Full Present (${fullPresent}) + Holidays (${att.holidayDays}) + Paid Leave (${att.paidLeave.toFixed(2)}) + Half Days x 0.5 (${att.halfDays.toFixed(2)} x 0.5) = ${att.presentDays.toFixed(2)}  |  Overtime = ${att.overtimeHours.toFixed(2)} hrs = ${fmtInr(bd.overtimeEarnings)}`, leftX + 8, y + 5, { width: pageW - 12 });
    // 4. EARNINGS TABLE
    y += 28;
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(1.2).strokeColor(emerald).stroke();
    y += 6;
    doc.fillColor(emerald).font("Helvetica-Bold").fontSize(9.5);
    doc.text("Earnings", leftX + 4, y);
    doc.text("Amount", rightX - 130, y, { width: 126, align: "right" });
    y += 16;
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(0.6).strokeColor(lightBorder).stroke();
    const hasOtEntry = bd.earnings.some((e) => String(e.code || "").toUpperCase() === "OVERTIME" || String(e.name || "").toLowerCase().includes("overtime"));
    const earningRows = [
        { name: "Basic Salary", amount: bd.basicSalary },
        ...bd.earnings
            .filter((e) => !isBasicEntryName(e.name, e.code))
            .map((e) => ({ name: e.name, amount: Number(e.amount || 0) })),
        ...(bd.overtimeEarnings > 0 && !hasOtEntry ? [{ name: "Overtime Amount", amount: bd.overtimeEarnings }] : []),
    ];
    const grossEarningsDisplay = earningRows.reduce((s, r) => s + r.amount, 0);
    for (const row of earningRows) {
        y += 7;
        doc.fillColor(darkText).font("Helvetica").fontSize(9);
        doc.text(row.name, leftX + 4, y, { width: 350 });
        doc.text(fmtInr(row.amount), rightX - 130, y, { width: 126, align: "right" });
        y += 15;
        doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(0.4).strokeColor("#f1f5f9").stroke();
    }
    y += 7;
    doc.fillColor(darkText).font("Helvetica-Bold").fontSize(9.5);
    doc.text("Gross Earnings", leftX + 4, y);
    doc.text(fmtInr(grossEarningsDisplay), rightX - 130, y, { width: 126, align: "right" });
    y += 22;
    // 5. DEDUCTIONS TABLE
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(1.2).strokeColor(emerald).stroke();
    y += 6;
    doc.fillColor(emerald).font("Helvetica-Bold").fontSize(9.5);
    doc.text("Deductions", leftX + 4, y);
    doc.text("(-)Amount", rightX - 130, y, { width: 126, align: "right" });
    y += 16;
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(0.6).strokeColor(lightBorder).stroke();
    const deductionRows = [
        ...bd.deductions.map((d) => ({ name: d.name, amount: Number(d.amount || 0) })),
        ...(bd.lopDeduction > 0
            ? [{ name: `LOP Deduction (${att.lopDays.toFixed(2)} days)`, amount: bd.lopDeduction }]
            : []),
    ];
    const totalDeductionsDisplay = deductionRows.reduce((s, r) => s + r.amount, 0);
    if (deductionRows.length === 0) {
        y += 7;
        doc.fillColor(mutedText).font("Helvetica").fontSize(9);
        doc.text("No Deductions", leftX + 4, y);
        doc.text(fmtInr(0), rightX - 130, y, { width: 126, align: "right" });
        y += 15;
    }
    else {
        for (const row of deductionRows) {
            y += 7;
            doc.fillColor(darkText).font("Helvetica").fontSize(9);
            doc.text(row.name, leftX + 4, y, { width: 350 });
            doc.text(fmtInr(row.amount), rightX - 130, y, { width: 126, align: "right" });
            y += 15;
            doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(0.4).strokeColor("#f1f5f9").stroke();
        }
    }
    y += 7;
    doc.fillColor(darkText).font("Helvetica-Bold").fontSize(9.5);
    doc.text("Total Deductions", leftX + 4, y);
    doc.text(fmtInr(totalDeductionsDisplay), rightX - 130, y, { width: 126, align: "right" });
    // 6. NET PAY HIGHLIGHT BOX & TOTAL NET PAYABLE
    y += 22;
    doc.rect(leftX, y, pageW, 28).fill("#eff6ff").strokeColor("#cbd5e1").lineWidth(0.7).stroke();
    doc.moveTo(rightX - 140, y).lineTo(rightX - 140, y + 28).strokeColor("#cbd5e1").lineWidth(0.7).stroke();
    doc.fillColor(emerald).font("Helvetica-Bold").fontSize(10);
    doc.text("NET PAY (Gross Earnings - Total Deductions)", leftX + 10, y + 9);
    doc.text(fmtInr(bd.netPay), rightX - 136, y + 9, { width: 126, align: "right" });
    y += 42;
    doc
        .fillColor(darkText)
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(`Total Net Payable  ${fmtInr(bd.netPay)}`, leftX, y, { width: pageW, align: "center" });
    y += 24;
    doc.moveTo(leftX, y).lineTo(rightX, y).lineWidth(1.8).strokeColor(emerald).stroke();
    y += 14;
    doc
        .fillColor("#94a3b8")
        .font("Helvetica")
        .fontSize(8)
        .text("-- This document has been automatically generated; therefore, a signature is not required. --", leftX, y, { width: pageW, align: "center" });
    doc.end();
    const buffer = await pdfDone;
    const safeName = (ps.employee?.employeeCode || empName).replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fileName = `Payslip_${safeName}_${ps.periodYear}_${String(ps.periodMonth).padStart(2, "0")}.pdf`;
    return { buffer, fileName, raw, ps, companyName };
}
async function servePayslipPdf(req, res, scope) {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const generated = await generatePayslipPdfBuffer(tenantId, req.params.id, {
            ...scope,
            markDownloaded: true,
            actorEmail: req.user?.email,
        });
        if (!generated)
            return res.status(404).json({ error: "Payslip not found" });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${generated.fileName}"`);
        return res.send(generated.buffer);
    }
    catch (err) {
        console.error("[hr-payroll] PDF download error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate PDF payslip" });
    }
}
exports.hrPayrollRouter.get("/payslips/:id/download/pdf", (req, res) => servePayslipPdf(req, res));
/**
 * GET /payslips/:id/download/excel — Real Excel (.xlsx) payslip (INR) from live DB data
 */
async function servePayslipExcel(req, res, scope) {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const where = { id: req.params.id, tenantId };
        if (scope?.employeeId)
            where.employeeId = scope.employeeId;
        if (scope?.publishedOnly)
            where.isPublished = true;
        const db = (0, tenant_context_1.getTenantDb)();
        const raw = await db.payslip.findFirst({
            where,
            include: { employee: { select: exports.EMPLOYEE_AVATAR_SELECT } },
        });
        if (!raw)
            return res.status(404).json({ error: "Payslip not found" });
        await db.payslip.update({
            where: { id: raw.id },
            data: { status: "downloaded" },
        });
        const ps = enrichPayslip({ ...raw, status: "downloaded" });
        const bd = ps.breakdown;
        const empName = ps.employee
            ? `${ps.employee.firstName || ""} ${ps.employee.lastName || ""}`.trim()
            : "Employee";
        const workbook = new exceljs_1.default.Workbook();
        const sheet = workbook.addWorksheet("Pay Stub (INR)");
        sheet.columns = [
            { header: "Field / Component", key: "label", width: 32 },
            { header: "Category", key: "category", width: 18 },
            { header: "Amount (INR)", key: "amount", width: 20 },
        ];
        sheet.getRow(1).font = { bold: true };
        sheet.addRow({ label: "Employee Name", category: empName, amount: "" });
        sheet.addRow({ label: "Employee Code", category: ps.employee?.employeeCode || "—", amount: "" });
        sheet.addRow({ label: "Pay Period", category: `${ps.payPeriodStart} to ${ps.payPeriodEnd}`, amount: "" });
        sheet.addRow({ label: "Pay Date", category: ps.payDate, amount: "" });
        sheet.addRow({ label: "", category: "", amount: "" });
        sheet.addRow({ label: "Basic Salary", category: "Earning", amount: bd.basicSalary });
        const hasOtExcel = bd.earnings.some((e) => String(e.code || "").toUpperCase() === "OVERTIME" || String(e.name || "").toLowerCase().includes("overtime"));
        for (const e of bd.earnings) {
            if (isBasicEntryName(e.name, e.code))
                continue;
            sheet.addRow({ label: e.name, category: "Earning", amount: e.amount });
        }
        if (bd.overtimeEarnings > 0 && !hasOtExcel) {
            sheet.addRow({ label: "Overtime Earnings", category: "Earning", amount: bd.overtimeEarnings });
        }
        if (bd.lopDeduction > 0) {
            sheet.addRow({ label: "LOP Deduction", category: "Deduction", amount: -bd.lopDeduction });
        }
        for (const d of bd.deductions) {
            sheet.addRow({ label: d.name, category: "Deduction", amount: -d.amount });
        }
        sheet.addRow({ label: "", category: "", amount: "" });
        sheet.addRow({ label: "Gross Pay", category: "Summary", amount: bd.grossPay });
        sheet.addRow({ label: "Total Deductions", category: "Summary", amount: bd.totalDeductions });
        const netRow = sheet.addRow({ label: "Net Pay", category: "Summary", amount: bd.netPay });
        netRow.font = { bold: true };
        sheet.getColumn("amount").numFmt = "₹#,##0.00";
        const buffer = await workbook.xlsx.writeBuffer();
        const safeName = (ps.employee?.employeeCode || empName).replace(/[^a-zA-Z0-9_-]+/g, "_");
        const fileName = `Payslip_${safeName}_${ps.periodYear}_${String(ps.periodMonth).padStart(2, "0")}.xlsx`;
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        return res.send(Buffer.from(buffer));
    }
    catch (err) {
        console.error("[hr-payroll] Excel download error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate Excel payslip" });
    }
}
exports.hrPayrollRouter.get("/payslips/:id/download/excel", (req, res) => servePayslipExcel(req, res));
/**
 * GET /payslips/:id — Single payslip detail
 */
exports.hrPayrollRouter.get("/payslips/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const ps = await db.payslip.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
            },
        });
        if (!ps)
            return res.status(404).json({ error: "Payslip not found" });
        return res.json({ payslip: enrichPayslip(ps) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /payslips — Create a standalone payslip
 */
exports.hrPayrollRouter.post("/payslips", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, periodMonth, periodYear, grossSalary, deductions = 0, breakdown } = req.body;
        if (!employeeId)
            return res.status(400).json({ error: "employeeId is required" });
        const gross = Number(grossSalary || 0);
        const ded = Number(deductions || 0);
        const net = Math.max(0, gross - ded);
        const now = new Date();
        const db = (0, tenant_context_1.getTenantDb)();
        const created = await db.payslip.create({
            data: {
                tenantId,
                employeeId,
                periodMonth: Number(periodMonth || now.getMonth() + 1),
                periodYear: Number(periodYear || now.getFullYear()),
                grossSalary: new decimal_js_1.default(gross),
                deductions: new decimal_js_1.default(ded),
                netSalary: new decimal_js_1.default(net),
                breakdown: breakdown || {},
                status: "generated",
                isPublished: true,
                publishedAt: new Date(),
            },
            include: {
                employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
            },
        });
        return res.status(201).json({ payslip: enrichPayslip(created) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * PUT & PATCH /payslips/:id — Update payslip (e.g. mark downloaded or adjust amounts)
 */
const handleUpdatePayslip = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.payslip.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Payslip not found" });
        const data = {};
        if (req.body.status !== undefined)
            data.status = String(req.body.status).toLowerCase();
        if (req.body.grossSalary !== undefined)
            data.grossSalary = new decimal_js_1.default(Number(req.body.grossSalary));
        if (req.body.deductions !== undefined)
            data.deductions = new decimal_js_1.default(Number(req.body.deductions));
        if (req.body.netSalary !== undefined)
            data.netSalary = new decimal_js_1.default(Number(req.body.netSalary));
        if (req.body.breakdown !== undefined)
            data.breakdown = req.body.breakdown;
        const updated = await db.payslip.update({
            where: { id: existing.id },
            data,
            include: {
                employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
            },
        });
        return res.json({ payslip: enrichPayslip(updated) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.hrPayrollRouter.put("/payslips/:id", handleUpdatePayslip);
exports.hrPayrollRouter.patch("/payslips/:id", handleUpdatePayslip);
/**
 * DELETE /payslips/:id — Delete payslip
 */
exports.hrPayrollRouter.delete("/payslips/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.payslip.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Payslip not found" });
        await db.payslip.delete({ where: { id: existing.id } });
        return res.json({ success: true, message: "Payslip deleted successfully" });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * POST /payslips/bulk-publish — Bulk publish payslips
 */
exports.hrPayrollRouter.post("/payslips/bulk-publish", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "hr_admin";
        const { payslipIds, periodMonth, periodYear } = req.body;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        let requestedIds = null;
        if (payslipIds !== undefined) {
            if (!Array.isArray(payslipIds) || payslipIds.length === 0) {
                return res.status(400).json({ error: "payslipIds must be a non-empty array when provided.", code: "EMPTY_PAYSLIP_IDS" });
            }
            requestedIds = Array.from(new Set(payslipIds.map(String).filter(Boolean)));
            where.id = { in: requestedIds };
        }
        else if (periodMonth && periodYear) {
            where.periodMonth = Number(periodMonth);
            where.periodYear = Number(periodYear);
        }
        else {
            return res.status(400).json({ error: "Specify payslipIds or periodMonth & periodYear" });
        }
        let notFoundIds = [];
        if (requestedIds) {
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /payslips/bulk-publish (payslip) requires complete scoped set for transactional/business integrity
            const found = await db.payslip.findMany({ where, select: { id: true } });
            const foundSet = new Set(found.map((p) => p.id));
            notFoundIds = requestedIds.filter((id) => !foundSet.has(id));
            if (found.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: "No matching payslips found in this workspace.",
                    notFoundIds,
                });
            }
        }
        const result = await db.payslip.updateMany({
            where,
            data: {
                status: "published",
                isPublished: true,
                publishedAt: new Date(),
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYSLIPS_BULK_PUBLISHED",
            resourceType: "Payslip",
            resourceId: "bulk",
            details: { count: result.count, notFoundCount: notFoundIds.length },
        });
        const isPartial = result.count > 0 && notFoundIds.length > 0;
        return res.status(isPartial ? 207 : 200).json({
            success: !isPartial,
            partial: isPartial,
            publishedCount: result.count,
            requestedCount: requestedIds ? requestedIds.length : result.count,
            notFoundCount: notFoundIds.length,
            notFoundIds: notFoundIds.length > 0 ? notFoundIds : undefined,
            message: `Successfully published ${result.count} payslip(s).`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
function normalizeCalcType(raw) {
    const v = String(raw || "fixed").toLowerCase().trim();
    if (v === "percentage_of_ctc" || v === "pct_ctc")
        return "percentage_of_ctc";
    if (v === "percentage_of_gross" || v === "pct_gross")
        return "percentage_of_gross";
    if (v === "formula" || v === "expression")
        return "formula";
    if (v === "percentage_of_basic" || v === "percentage" || v === "pct" || v.includes("percent")) {
        return "percentage_of_basic";
    }
    return "fixed";
}
function computeSingleComponentAmount(comp, bases) {
    const calcType = normalizeCalcType(comp?.calculationType);
    const defaultVal = Number(comp?.defaultValue ?? 0);
    if (calcType === "percentage_of_basic") {
        return Math.round(((bases.basicSalary * defaultVal) / 100) * 100) / 100;
    }
    if (calcType === "percentage_of_ctc") {
        return Math.round(((bases.ctcBase * defaultVal) / 100) * 100) / 100;
    }
    if (calcType === "percentage_of_gross") {
        const grossRef = bases.preGrossBase ?? bases.basicSalary;
        return Math.round(((grossRef * defaultVal) / 100) * 100) / 100;
    }
    if (calcType === "formula" && comp?.formulaString) {
        try {
            const val = (0, evaluator_1.evaluateFormula)(String(comp.formulaString), {
                BASIC: bases.basicSalary,
                CTC: bases.ctcBase,
                GROSS: bases.preGrossBase ?? bases.basicSalary,
            });
            if (Number.isFinite(val))
                return Math.round(val * 100) / 100;
        }
        catch {
            // fall back to override/default value
        }
    }
    const fixedVal = bases.overrideFixed !== undefined && bases.overrideFixed !== null && Number(bases.overrideFixed) > 0
        ? Number(bases.overrideFixed)
        : defaultVal;
    return Math.round(fixedVal * 100) / 100;
}
function computeSalaryBreakdown(assignment) {
    const ctcBase = Number(assignment?.ctcMonthly || 0);
    const rawAssignItems = Array.isArray(assignment?.items) ? assignment.items : [];
    const rawStructItems = Array.isArray(assignment?.structure?.items) ? assignment.structure.items : [];
    // Prefer explicit employee salary items; fall back to linked structure items
    const sourceItems = rawAssignItems.length > 0
        ? rawAssignItems
            .filter((it) => it.component && it.component.isActive !== false)
            .map((it) => ({
            id: it.id,
            componentId: it.componentId,
            component: it.component,
            overrideFixed: it.monthlyAmount !== undefined && it.monthlyAmount !== null ? Number(it.monthlyAmount) : null,
        }))
        : rawStructItems
            .filter((si) => si.component && si.component.isActive !== false)
            .map((si) => ({
            id: si.id,
            componentId: si.componentId,
            component: {
                ...si.component,
                calculationType: si.calculationType || si.component?.calculationType,
                defaultValue: si.value ?? si.component?.defaultValue,
            },
            overrideFixed: null,
        }));
    // Resolve BASIC first so % of Basic components calculate accurately and BASIC is NEVER double-counted
    const basicEntries = sourceItems.filter((it) => isBasicEntryName(it.component?.name, it.component?.code));
    const primaryBasicEntry = basicEntries[0] || null;
    const basicSalary = primaryBasicEntry
        ? computeSingleComponentAmount(primaryBasicEntry.component, {
            basicSalary: ctcBase,
            ctcBase,
            overrideFixed: primaryBasicEntry.overrideFixed,
        })
        : Math.round(ctcBase * 100) / 100;
    // Pass 1: Non-gross-dependent components (fixed, percentage_of_basic, percentage_of_ctc, formula)
    const resolved = [];
    let pass1AdditionalEarnings = 0;
    let seenBasicInResolved = false;
    for (const it of sourceItems) {
        const comp = it.component;
        const calcType = normalizeCalcType(comp?.calculationType);
        if (calcType === "percentage_of_gross")
            continue;
        const isBasic = isBasicEntryName(comp?.name, comp?.code);
        if (isBasic) {
            if (seenBasicInResolved)
                continue; // Deduplicate duplicate BASIC components
            seenBasicInResolved = true;
        }
        const compType = String(comp?.type || "earning").toLowerCase();
        const computedMonthly = isBasic
            ? basicSalary
            : computeSingleComponentAmount(comp, {
                basicSalary,
                ctcBase,
                overrideFixed: it.overrideFixed,
            });
        if (!isBasic && compType !== "deduction") {
            pass1AdditionalEarnings += computedMonthly;
        }
        resolved.push({
            id: it.id,
            componentId: it.componentId,
            name: comp?.name || "Component",
            code: comp?.code || "",
            type: compType,
            calculationType: calcType,
            defaultValue: Number(comp?.defaultValue || 0),
            isTaxable: comp?.isTaxable !== false,
            isStatutory: Boolean(comp?.isStatutory),
            includeInPf: Boolean(comp?.includeInPf),
            includeInEsi: Boolean(comp?.includeInEsi),
            isBasic,
            monthlyAmount: computedMonthly,
            annualAmount: Math.round(computedMonthly * 12 * 100) / 100,
        });
    }
    // Pass 2: percentage_of_gross components (evaluated against basic + pass1 additional earnings)
    const preGrossBase = Math.round((basicSalary + pass1AdditionalEarnings) * 100) / 100;
    for (const it of sourceItems) {
        const comp = it.component;
        const calcType = normalizeCalcType(comp?.calculationType);
        if (calcType !== "percentage_of_gross")
            continue;
        const compType = String(comp?.type || "earning").toLowerCase();
        const computedMonthly = computeSingleComponentAmount(comp, {
            basicSalary,
            ctcBase,
            preGrossBase,
            overrideFixed: null,
        });
        resolved.push({
            id: it.id,
            componentId: it.componentId,
            name: comp?.name || "Component",
            code: comp?.code || "",
            type: compType,
            calculationType: calcType,
            defaultValue: Number(comp?.defaultValue || 0),
            isTaxable: comp?.isTaxable !== false,
            isStatutory: Boolean(comp?.isStatutory),
            includeInPf: Boolean(comp?.includeInPf),
            includeInEsi: Boolean(comp?.includeInEsi),
            isBasic: false,
            monthlyAmount: computedMonthly,
            annualAmount: Math.round(computedMonthly * 12 * 100) / 100,
        });
    }
    const additionalEarnings = Math.round(resolved
        .filter((c) => c.type !== "deduction" && !c.isBasic)
        .reduce((s, c) => s + Number(c.monthlyAmount || 0), 0) * 100) / 100;
    const totalDeductions = Math.round(resolved
        .filter((c) => c.type === "deduction")
        .reduce((s, c) => s + Number(c.monthlyAmount || 0), 0) * 100) / 100;
    const grossSalary = Math.round((basicSalary + additionalEarnings) * 100) / 100;
    const netSalary = Math.round(Math.max(0, grossSalary - totalDeductions) * 100) / 100;
    return {
        basicSalary: Math.round(basicSalary * 100) / 100,
        additionalEarnings,
        totalDeductions,
        grossSalary,
        netSalary,
        components: resolved,
    };
}
function enrichSalaryAssignment(a) {
    const breakdown = computeSalaryBreakdown(a);
    return {
        ...a,
        employee: flattenEmployeeAvatar(a.employee),
        basicSalary: breakdown.basicSalary,
        ctcMonthly: Number(a.ctcMonthly || 0),
        ctcAnnual: Number(a.ctcAnnual || 0),
        status: a.isCurrent ? "active" : "inactive",
        breakdown,
    };
}
/**
 * GET /components — List components & structures (with filters)
 */
exports.hrPayrollRouter.get("/components", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { search, type, calculationType, status } = req.query;
        const where = { tenantId };
        if (type && type !== "all") {
            where.type = String(type).toLowerCase();
        }
        if (status && status !== "all") {
            where.isActive = String(status).toLowerCase() === "active";
        }
        if (search && String(search).trim()) {
            const q = String(search).trim();
            where.OR = [
                { name: { contains: q, mode: "insensitive" } },
                { code: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
            ];
        }
        const db = (0, tenant_context_1.getTenantDb)();
        let components = await db.salaryComponent.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { sortOrder: "asc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        if (calculationType && calculationType !== "all") {
            const want = normalizeCalcType(String(calculationType));
            components = components.filter((c) => normalizeCalcType(c.calculationType) === want);
        }
        const normalized = components.map((c) => ({
            ...c,
            defaultValue: Number(c.defaultValue || 0),
            calculationType: normalizeCalcType(c.calculationType),
            status: c.isActive ? "active" : "inactive",
        }));
        const structures = await db.salaryStructure.findMany({
            where: { tenantId },
            include: {
                items: {
                    include: { component: true },
                    orderBy: { sortOrder: "asc" },
                },
            },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        return res.json({ components: normalized, structures });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /components — Create salary component
 */
exports.hrPayrollRouter.post("/components", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const name = String(req.body?.name || "").trim();
        const type = String(req.body?.type || "earning").toLowerCase().trim();
        if (!name) {
            return res.status(400).json({ error: "Component name is required" });
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const rawCode = String(req.body?.code || "")
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_]+/g, "_");
        let code = rawCode ||
            name
                .toUpperCase()
                .replace(/[^A-Z0-9]+/g, "_")
                .replace(/^_|_$/g, "")
                .slice(0, 32) ||
            `COMP_${Date.now().toString().slice(-4)}`;
        const dup = await db.salaryComponent.findFirst({ where: { tenantId, code } });
        if (dup) {
            code = `${code.slice(0, 24)}_${Date.now().toString().slice(-4)}`;
        }
        const calcType = normalizeCalcType(req.body?.calculationType);
        const amountVal = Number(req.body?.defaultValue ?? req.body?.amount ?? 0) || 0;
        const isActive = req.body?.isActive !== undefined
            ? Boolean(req.body.isActive)
            : req.body?.status !== undefined
                ? String(req.body.status).toLowerCase() === "active"
                : true;
        const component = await db.salaryComponent.create({
            data: {
                tenantId,
                name,
                code,
                type,
                calculationType: calcType,
                formulaString: req.body?.formulaString || null,
                defaultValue: new decimal_js_1.default(amountVal),
                isTaxable: req.body?.isTaxable ?? true,
                isStatutory: req.body?.isStatutory ?? false,
                includeInPf: req.body?.includeInPf ?? false,
                includeInEsi: req.body?.includeInEsi ?? false,
                isActive,
                description: req.body?.description ? String(req.body.description).trim() : null,
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "SALARY_COMPONENT_CREATED",
            resourceType: "SalaryComponent",
            resourceId: component.id,
            details: { code, name },
        }).catch(() => { });
        return res.status(201).json({
            component: {
                ...component,
                defaultValue: Number(component.defaultValue || 0),
                calculationType: normalizeCalcType(component.calculationType),
                status: component.isActive ? "active" : "inactive",
            },
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * PUT & PATCH /components/:id — Update or toggle salary component
 */
const handleUpdateComponent = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryComponent.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary component not found" });
        const data = {};
        if (req.body?.name !== undefined) {
            const cleanName = String(req.body.name).trim();
            if (!cleanName)
                return res.status(400).json({ error: "Component name cannot be empty" });
            data.name = cleanName;
        }
        if (req.body?.code !== undefined && String(req.body.code).trim()) {
            const cleanCode = String(req.body.code).trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_");
            const dup = await db.salaryComponent.findFirst({
                where: { tenantId, code: cleanCode, id: { not: existing.id } },
            });
            if (dup)
                return res.status(409).json({ error: `Component code '${cleanCode}' already exists.` });
            data.code = cleanCode;
        }
        if (req.body?.description !== undefined) {
            data.description = String(req.body.description).trim() || null;
        }
        if (req.body?.type !== undefined) {
            data.type = String(req.body.type).toLowerCase().trim();
        }
        if (req.body?.calculationType !== undefined) {
            data.calculationType = normalizeCalcType(req.body.calculationType);
        }
        if (req.body?.formulaString !== undefined) {
            data.formulaString = String(req.body.formulaString).trim() || null;
        }
        const amt = req.body?.defaultValue ?? req.body?.amount;
        if (amt !== undefined && amt !== "") {
            const parsedAmt = Number(amt);
            if (!Number.isFinite(parsedAmt) || parsedAmt < 0) {
                return res.status(400).json({ error: "Component amount/percentage must be a non-negative number." });
            }
            data.defaultValue = new decimal_js_1.default(parsedAmt);
        }
        if (req.body?.isActive !== undefined) {
            data.isActive = Boolean(req.body.isActive);
        }
        else if (req.body?.status !== undefined) {
            data.isActive = String(req.body.status).toLowerCase() === "active";
        }
        if (req.body?.isTaxable !== undefined)
            data.isTaxable = Boolean(req.body.isTaxable);
        if (req.body?.isStatutory !== undefined)
            data.isStatutory = Boolean(req.body.isStatutory);
        if (req.body?.includeInPf !== undefined)
            data.includeInPf = Boolean(req.body.includeInPf);
        if (req.body?.includeInEsi !== undefined)
            data.includeInEsi = Boolean(req.body.includeInEsi);
        if (req.body?.roundOff !== undefined)
            data.roundOff = Boolean(req.body.roundOff);
        const updated = await db.salaryComponent.update({
            where: { id: existing.id },
            data,
        });
        // Propagate updated defaultValue / calculationType to active employee salary items so sheets stay in sync
        if (data.defaultValue !== undefined || data.calculationType !== undefined || data.formulaString !== undefined) {
            // @bounded-exception: payroll-calculation-helper — Internal OTHER module (employeeSalaryItem) requires complete scoped set for transactional/business integrity
            const linkedItems = await db.employeeSalaryItem.findMany({
                where: {
                    componentId: updated.id,
                    assignment: { tenantId, isCurrent: true },
                },
                include: {
                    assignment: { select: { id: true, ctcMonthly: true } },
                },
            });
            for (const item of linkedItems) {
                const base = Number(item.assignment?.ctcMonthly || 0);
                const recalculated = computeSingleComponentAmount(updated, {
                    basicSalary: base,
                    ctcBase: base,
                    overrideFixed: null,
                });
                const mDec = new decimal_js_1.default(recalculated).toDecimalPlaces(2);
                await db.employeeSalaryItem.update({
                    where: { id: item.id },
                    data: {
                        monthlyAmount: mDec,
                        annualAmount: mDec.times(12).toDecimalPlaces(2),
                    },
                });
            }
        }
        return res.json({
            component: {
                ...updated,
                defaultValue: Number(updated.defaultValue || 0),
                calculationType: normalizeCalcType(updated.calculationType),
                status: updated.isActive ? "active" : "inactive",
            },
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.hrPayrollRouter.put("/components/:id", handleUpdateComponent);
exports.hrPayrollRouter.patch("/components/:id", handleUpdateComponent);
/**
 * DELETE /components/:id — Delete salary component
 */
exports.hrPayrollRouter.delete("/components/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryComponent.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary component not found" });
        await db.$transaction(async (tx) => {
            await tx.employeeSalaryItem.deleteMany({ where: { componentId: existing.id } });
            await tx.salaryStructureItem.deleteMany({ where: { componentId: existing.id } });
            await tx.salaryComponent.delete({ where: { id: existing.id } });
        });
        return res.json({ success: true, message: "Salary component deleted successfully" });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * POST /components/test-formula — Evaluate formula expression with DAG
 */
exports.hrPayrollRouter.post("/components/test-formula", async (req, res) => {
    try {
        const { formula, context } = req.body;
        if (!formula)
            return res.status(400).json({ error: "formula is required" });
        const sampleContext = context || {
            BASIC: 25000,
            HRA: 10000,
            CTC: 50000,
            SPECIAL: 10000,
            WORKING_DAYS: 30,
            PAYABLE_DAYS: 30,
        };
        const result = (0, evaluator_1.evaluateFormula)(formula, sampleContext);
        return res.json({ formula, context: sampleContext, result, isValid: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message, isValid: false });
    }
});
// =========================================================================
// 4. EMPLOYEE SALARY ASSIGNMENTS (HR-PAY-03) — FULL REST CRUD
// =========================================================================
/**
 * GET /employee-salaries — List employee salary assignments with filters & counts
 */
exports.hrPayrollRouter.get("/employee-salaries", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { search, employeeId, status } = req.query;
        const where = { tenantId };
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        if (status && status !== "all") {
            where.isCurrent = String(status).toLowerCase() === "active";
        }
        if (search && String(search).trim()) {
            const q = String(search).trim();
            where.employee = {
                OR: [
                    { firstName: { contains: q, mode: "insensitive" } },
                    { lastName: { contains: q, mode: "insensitive" } },
                    { employeeCode: { contains: q, mode: "insensitive" } },
                    { email: { contains: q, mode: "insensitive" } },
                ],
            };
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const [assignments, allCount, activeCount, inactiveCount] = await Promise.all([
            db.employeeSalaryAssignment.findMany({
                where,
                include: {
                    employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                    structure: true,
                    items: { include: { component: true } },
                },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
            db.employeeSalaryAssignment.count({ where: { tenantId } }),
            db.employeeSalaryAssignment.count({ where: { tenantId, isCurrent: true } }),
            db.employeeSalaryAssignment.count({ where: { tenantId, isCurrent: false } }),
        ]);
        return res.json({
            assignments: assignments.map(enrichSalaryAssignment),
            counts: {
                all: allCount,
                active: activeCount,
                inactive: inactiveCount,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /employee-salaries/:id — Get single employee salary details
 */
exports.hrPayrollRouter.get("/employee-salaries/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const assignment = await db.employeeSalaryAssignment.findFirst({
            where: { id: req.params.id, tenantId },
            include: {
                employee: {
                    select: {
                        id: true,
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        department: { select: { name: true } },
                    },
                },
                structure: true,
                items: { include: { component: true } },
            },
        });
        if (!assignment)
            return res.status(404).json({ error: "Employee salary record not found" });
        return res.json({ assignment: enrichSalaryAssignment(assignment) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /employee-salaries & /employee-salaries/assign — Create employee salary record
 */
const handleCreateEmployeeSalary = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, structureId, basicSalary, ctcAnnual, effectiveFrom, taxRegime, remarks, componentIds, status } = req.body;
        if (!employeeId) {
            return res.status(400).json({ error: "Employee is required" });
        }
        const monthlyNum = basicSalary !== undefined && basicSalary !== ""
            ? Number(basicSalary)
            : ctcAnnual !== undefined && ctcAnnual !== ""
                ? Number(ctcAnnual) / 12
                : 0;
        if (monthlyNum <= 0) {
            return res.status(400).json({ error: "Basic salary must be greater than 0" });
        }
        const monthly = new decimal_js_1.default(monthlyNum).toDecimalPlaces(2);
        const annual = monthly.times(12).toDecimalPlaces(2);
        const isCurrent = status !== undefined ? String(status).toLowerCase() === "active" : true;
        const effDate = effectiveFrom ? new Date(effectiveFrom) : new Date();
        const db = (0, tenant_context_1.getTenantDb)();
        const assignment = await db.$transaction(async (tx) => {
            if (isCurrent) {
                await tx.employeeSalaryAssignment.updateMany({
                    where: { tenantId, employeeId, isCurrent: true },
                    data: { isCurrent: false, effectiveTo: effDate },
                });
            }
            const created = await tx.employeeSalaryAssignment.create({
                data: {
                    tenantId,
                    employeeId,
                    structureId: structureId || null,
                    ctcAnnual: annual,
                    ctcMonthly: monthly,
                    effectiveFrom: effDate,
                    isCurrent,
                    taxRegime: taxRegime || "new",
                    remarks: remarks || null,
                },
            });
            let selectedIds = Array.isArray(componentIds) ? componentIds.filter(Boolean) : [];
            if (selectedIds.length === 0 && structureId) {
                const structure = await tx.salaryStructure.findFirst({
                    where: { id: structureId, tenantId },
                    include: { items: { select: { componentId: true } } },
                });
                if (structure?.items?.length) {
                    selectedIds = structure.items.map((it) => it.componentId).filter(Boolean);
                }
            }
            if (selectedIds.length > 0) {
                // @bounded-exception: payroll-calculation-helper — Internal OTHER module (salaryComponent) requires complete scoped set for transactional/business integrity
                const comps = await tx.salaryComponent.findMany({
                    where: { tenantId, id: { in: selectedIds }, isActive: true },
                });
                const itemsData = comps.map((c) => {
                    const mAmtVal = computeSingleComponentAmount(c, {
                        basicSalary: monthlyNum,
                        ctcBase: monthlyNum,
                        overrideFixed: null,
                    });
                    const mAmt = new decimal_js_1.default(mAmtVal).toDecimalPlaces(2);
                    return {
                        assignmentId: created.id,
                        componentId: c.id,
                        monthlyAmount: mAmt,
                        annualAmount: mAmt.times(12).toDecimalPlaces(2),
                    };
                });
                if (itemsData.length > 0) {
                    await tx.employeeSalaryItem.createMany({ data: itemsData });
                }
            }
            return tx.employeeSalaryAssignment.findUnique({
                where: { id: created.id },
                include: {
                    employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                    structure: true,
                    items: { include: { component: true } },
                },
            });
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "SALARY_ASSIGNED",
            resourceType: "EmployeeSalaryAssignment",
            resourceId: assignment.id,
            details: { employeeId, basicSalary: monthly.toString() },
        }).catch(() => { });
        return res.status(201).json({ assignment: enrichSalaryAssignment(assignment) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.hrPayrollRouter.post("/employee-salaries", handleCreateEmployeeSalary);
exports.hrPayrollRouter.post("/employee-salaries/assign", handleCreateEmployeeSalary);
/**
 * PUT & PATCH /employee-salaries/:id — Update or toggle employee salary record
 */
const handleUpdateEmployeeSalary = async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeSalaryAssignment.findFirst({
            where: { id: req.params.id, tenantId },
            include: { items: { include: { component: true } } },
        });
        if (!existing)
            return res.status(404).json({ error: "Employee salary record not found" });
        const updateData = {};
        let nextMonthlyNum = Number(existing.ctcMonthly || 0);
        if (req.body?.basicSalary !== undefined && req.body.basicSalary !== "") {
            nextMonthlyNum = Number(req.body.basicSalary);
            const m = new decimal_js_1.default(nextMonthlyNum).toDecimalPlaces(2);
            updateData.ctcMonthly = m;
            updateData.ctcAnnual = m.times(12).toDecimalPlaces(2);
        }
        else if (req.body?.ctcAnnual !== undefined && req.body.ctcAnnual !== "") {
            nextMonthlyNum = Number(req.body.ctcAnnual) / 12;
            const m = new decimal_js_1.default(nextMonthlyNum).toDecimalPlaces(2);
            updateData.ctcMonthly = m;
            updateData.ctcAnnual = new decimal_js_1.default(Number(req.body.ctcAnnual)).toDecimalPlaces(2);
        }
        if (req.body?.status !== undefined) {
            updateData.isCurrent = String(req.body.status).toLowerCase() === "active";
        }
        else if (req.body?.isCurrent !== undefined) {
            updateData.isCurrent = Boolean(req.body.isCurrent);
        }
        if (req.body?.effectiveFrom !== undefined && req.body.effectiveFrom) {
            updateData.effectiveFrom = new Date(req.body.effectiveFrom);
        }
        if (req.body?.remarks !== undefined) {
            updateData.remarks = req.body.remarks || null;
        }
        if (req.body?.employeeId !== undefined && req.body.employeeId) {
            updateData.employeeId = req.body.employeeId;
        }
        if (req.body?.structureId !== undefined) {
            updateData.structureId = req.body.structureId || null;
        }
        const updated = await db.$transaction(async (tx) => {
            await tx.employeeSalaryAssignment.update({
                where: { id: existing.id },
                data: updateData,
            });
            if (Array.isArray(req.body?.componentIds)) {
                await tx.employeeSalaryItem.deleteMany({ where: { assignmentId: existing.id } });
                const selectedIds = req.body.componentIds.filter(Boolean);
                if (selectedIds.length > 0) {
                    // @bounded-exception: payroll-calculation-helper — Internal OTHER module (salaryComponent) requires complete scoped set for transactional/business integrity
                    const comps = await tx.salaryComponent.findMany({
                        where: { tenantId, id: { in: selectedIds }, isActive: true },
                    });
                    const itemsData = comps.map((c) => {
                        const mAmtVal = computeSingleComponentAmount(c, {
                            basicSalary: nextMonthlyNum,
                            ctcBase: nextMonthlyNum,
                            overrideFixed: null,
                        });
                        const mAmt = new decimal_js_1.default(mAmtVal).toDecimalPlaces(2);
                        return {
                            assignmentId: existing.id,
                            componentId: c.id,
                            monthlyAmount: mAmt,
                            annualAmount: mAmt.times(12).toDecimalPlaces(2),
                        };
                    });
                    if (itemsData.length > 0) {
                        await tx.employeeSalaryItem.createMany({ data: itemsData });
                    }
                }
            }
            return tx.employeeSalaryAssignment.findUnique({
                where: { id: existing.id },
                include: {
                    employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                    structure: true,
                    items: { include: { component: true } },
                },
            });
        });
        return res.json({ assignment: enrichSalaryAssignment(updated) });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
exports.hrPayrollRouter.put("/employee-salaries/:id", handleUpdateEmployeeSalary);
exports.hrPayrollRouter.patch("/employee-salaries/:id", handleUpdateEmployeeSalary);
/**
 * DELETE /employee-salaries/:id — Delete employee salary record
 */
exports.hrPayrollRouter.delete("/employee-salaries/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeSalaryAssignment.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Employee salary record not found" });
        await db.$transaction(async (tx) => {
            await tx.employeeSalaryItem.deleteMany({ where: { assignmentId: existing.id } });
            await tx.employeeSalaryAssignment.delete({ where: { id: existing.id } });
        });
        return res.json({ success: true, message: "Employee salary deleted successfully" });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 5. EMPLOYEE LOANS & REIMBURSEMENTS (HR-PAY-07)
// =========================================================================
/**
 * GET /loans — List employee loans
 */
exports.hrPayrollRouter.get("/loans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const rawLoans = await loan_service_1.LoanService.listLoans(tenantId);
        const loans = (rawLoans || []).map((loan) => {
            const st = String(loan.status || "").toLowerCase();
            if (st === "closed" || st === "cancelled") {
                const reconciledInstallments = Array.isArray(loan.installments)
                    ? loan.installments.map((inst) => {
                        const ist = String(inst.status || "").toLowerCase();
                        if (ist === "pending" || ist === "scheduled" || ist === "overdue") {
                            return { ...inst, status: "cancelled" };
                        }
                        return inst;
                    })
                    : loan.installments;
                return {
                    ...loan,
                    outstandingBalance: 0,
                    installments: reconciledInstallments,
                };
            }
            return loan;
        });
        return res.json({ loans });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /loans — Create / approve a loan
 */
exports.hrPayrollRouter.post("/loans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, loanType, principal, interestRate, tenureMonths, deductionStartMonth, reason } = req.body;
        if (!employeeId || !principal || !tenureMonths || !deductionStartMonth) {
            return res.status(400).json({ error: "employeeId, principal, tenureMonths, deductionStartMonth required" });
        }
        const loan = await loan_service_1.LoanService.createLoan(tenantId, {
            employeeId,
            loanType,
            principal: Number(principal),
            interestRate: Number(interestRate || 0),
            tenureMonths: Number(tenureMonths),
            deductionStartMonth,
            reason,
        }, actorId);
        return res.status(201).json({ loan });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * PATCH /loans/:id — Update loan status (active / approved / closed / cancelled)
 * Automatically generates monthly LoanInstallment EMI schedule when approved/activated if none exist.
 */
exports.hrPayrollRouter.patch("/loans/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeLoan.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Loan not found" });
        const nextStatus = req.body.status !== undefined ? String(req.body.status).toLowerCase() : existing.status;
        const isActivating = nextStatus === "active" || nextStatus === "approved";
        const isClosing = nextStatus === "closed" || nextStatus === "cancelled";
        const updated = await db.$transaction(async (tx) => {
            const updateData = {
                ...(req.body.status !== undefined ? { status: nextStatus } : {}),
                ...(req.body.outstandingBalance !== undefined
                    ? { outstandingBalance: new decimal_js_1.default(Number(req.body.outstandingBalance)) }
                    : {}),
            };
            if (isClosing) {
                // M-P2-08: Reconcile closed/cancelled loan balance to 0 immediately
                updateData.outstandingBalance = new decimal_js_1.default(0);
            }
            if (isActivating) {
                if (!existing.approvedAt)
                    updateData.approvedAt = new Date();
                if (!existing.approverId)
                    updateData.approverId = actorId;
                if (Number(existing.disbursedAmount || 0) <= 0) {
                    updateData.disbursedAmount = new decimal_js_1.default(existing.principal);
                }
                if (!existing.disbursementDate) {
                    updateData.disbursementDate = new Date();
                }
            }
            const savedLoan = await tx.employeeLoan.update({
                where: { id: existing.id },
                data: updateData,
            });
            if (isClosing) {
                // M-P2-08: Cancel all remaining pending/scheduled/overdue installments when loan is closed or cancelled
                await tx.loanInstallment.updateMany({
                    where: {
                        loanId: existing.id,
                        status: { in: ["pending", "scheduled", "overdue"] },
                    },
                    data: { status: "cancelled" },
                });
            }
            if (isActivating) {
                const existingInstallmentCount = await tx.loanInstallment.count({
                    where: { loanId: existing.id },
                });
                if (existingInstallmentCount === 0) {
                    const tenureMonths = Math.max(1, Number(existing.tenureMonths || 1));
                    const principal = new decimal_js_1.default(existing.principal || 0);
                    const interestRate = Number(existing.interestRate || 0);
                    const computedEmi = Number(existing.monthlyEmi || 0) > 0
                        ? new decimal_js_1.default(existing.monthlyEmi)
                        : new decimal_js_1.default(loan_service_1.LoanService.calculateEmi(principal.toNumber(), interestRate, tenureMonths));
                    const startMatch = /^(\d{4})-(\d{1,2})$/.exec(String(existing.deductionStartMonth || "").trim());
                    const fallbackDate = new Date();
                    fallbackDate.setMonth(fallbackDate.getMonth() + 1);
                    let currentYear = startMatch ? parseInt(startMatch[1], 10) : fallbackDate.getFullYear();
                    let currentMonth = startMatch ? parseInt(startMatch[2], 10) : fallbackDate.getMonth() + 1;
                    if (currentMonth < 1 || currentMonth > 12) {
                        currentYear = fallbackDate.getFullYear();
                        currentMonth = fallbackDate.getMonth() + 1;
                    }
                    const monthlyPrincipal = principal.dividedBy(tenureMonths).toDecimalPlaces(2);
                    const monthlyInterest = computedEmi.minus(monthlyPrincipal).greaterThan(0)
                        ? computedEmi.minus(monthlyPrincipal).toDecimalPlaces(2)
                        : new decimal_js_1.default(0);
                    const installmentsData = [];
                    for (let i = 1; i <= tenureMonths; i++) {
                        installmentsData.push({
                            loanId: existing.id,
                            tenantId,
                            installmentNumber: i,
                            periodMonth: currentMonth,
                            periodYear: currentYear,
                            emiAmount: computedEmi,
                            principalComponent: monthlyPrincipal,
                            interestComponent: monthlyInterest,
                            status: "pending",
                        });
                        currentMonth++;
                        if (currentMonth > 12) {
                            currentMonth = 1;
                            currentYear++;
                        }
                    }
                    await tx.loanInstallment.createMany({ data: installmentsData });
                }
            }
            // @bounded-exception: mutation-batch-or-cascade — Internal PATCH /loans/:id (loanInstallment) requires complete scoped set for transactional/business integrity
            const installments = await tx.loanInstallment
                .findMany({
                where: { loanId: existing.id },
                orderBy: { installmentNumber: "asc" },
            })
                .catch(() => []);
            return { ...savedLoan, installments };
        });
        return res.json({ loan: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * DELETE /loans/:id — Delete employee loan and its scheduled LoanInstallment records
 */
exports.hrPayrollRouter.delete("/loans/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeLoan.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Loan not found" });
        await db.$transaction(async (tx) => {
            await tx.loanInstallment.deleteMany({ where: { loanId: existing.id, tenantId } });
            await tx.employeeLoan.delete({ where: { id: existing.id } });
        });
        return res.json({ success: true, message: "Loan deleted successfully" });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * GET /reimbursements — List payroll reimbursement claims
 */
exports.hrPayrollRouter.get("/reimbursements", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const claims = await db.expenseClaim.findMany({
            where: { tenantId, reimbursementMethod: "payroll_addition" },
            include: {
                employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                category: true,
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({
            reimbursements: claims.map((c) => ({
                ...c,
                amount: Number(c.amount || 0),
                employee: flattenEmployeeAvatar(c.employee),
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /reimbursements — Create a payroll reimbursement claim
 */
exports.hrPayrollRouter.post("/reimbursements", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, title, amount, expenseDate, description } = req.body;
        if (!employeeId || !amount) {
            return res.status(400).json({ error: "Employee and amount are required" });
        }
        const db = (0, tenant_context_1.getTenantDb)();
        let cat = await db.expenseCategory.findFirst({ where: { tenantId } });
        if (!cat) {
            cat = await db.expenseCategory.create({
                data: {
                    tenantId,
                    code: "PAYROLL_REIMB",
                    name: "Payroll Reimbursement",
                },
            });
        }
        const created = await db.expenseClaim.create({
            data: {
                tenantId,
                employeeId,
                categoryId: cat.id,
                claimCode: `CLM-${Date.now().toString().slice(-6)}`,
                merchant: String(req.body.merchant || title || "Direct Reimbursement").trim(),
                title: String(title || "Payroll Reimbursement").trim(),
                amount: new decimal_js_1.default(Number(amount)),
                expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
                description: description || null,
                status: "finance_approved",
                reimbursementMethod: "payroll_addition",
            },
            include: { employee: { select: exports.EMPLOYEE_AVATAR_SELECT }, category: true },
        });
        return res.status(201).json({
            reimbursement: {
                ...created,
                amount: Number(created.amount || 0),
                employee: flattenEmployeeAvatar(created.employee),
            },
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * PATCH /reimbursements/:id — Approve / reject / mark paid
 */
exports.hrPayrollRouter.patch("/reimbursements/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.expenseClaim.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Reimbursement not found" });
        const updated = await db.expenseClaim.update({
            where: { id: existing.id },
            data: {
                ...(req.body.status !== undefined ? { status: String(req.body.status).toLowerCase() } : {}),
                ...(req.body.amount !== undefined ? { amount: new decimal_js_1.default(Number(req.body.amount)) } : {}),
            },
        });
        return res.json({ reimbursement: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * DELETE /reimbursements/:id — Delete reimbursement claim
 */
exports.hrPayrollRouter.delete("/reimbursements/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.expenseClaim.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Reimbursement not found" });
        await db.expenseClaim.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// 6. TAX DECLARATIONS, STATUTORY REGISTERS & FORMS (HR-PAY-06, HR-PAY-08)
// =========================================================================
/**
 * GET /tax/declarations — List declarations (with financialYear normalization & canonical deduction totals)
 */
exports.hrPayrollRouter.get("/tax/declarations", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { financialYear } = req.query;
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (financialYear) {
            const variants = getFinancialYearVariants(String(financialYear));
            where.financialYear = variants.length === 1 ? variants[0] : { in: variants };
        }
        const declarations = await db.employeeTaxDeclaration.findMany({
            where,
            include: {
                employee: { select: exports.EMPLOYEE_AVATAR_SELECT },
                proofs: true,
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({
            declarations: declarations.map((d) => {
                const claimed = Number(d.totalDeductionClaimed ?? 0);
                const approved = Number(d.totalDeductionApproved ?? 0);
                return {
                    ...d,
                    employee: flattenEmployeeAvatar(d.employee),
                    regime: d.taxRegime,
                    totalDeductionClaimed: claimed,
                    totalDeductionApproved: approved,
                    totalDeclared: claimed,
                    totalApproved: approved,
                };
            }),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /tax/declarations — Create an employee tax declaration
 * Note: otherExemptions is NEVER written into taxable otherIncome.
 */
exports.hrPayrollRouter.post("/tax/declarations", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { employeeId, financialYear, regime, taxRegime, section80c = 0, section80C, section80d = 0, section80D, section80g = 0, section80G, hraExemption = 0, houseRentPaid, homeLoanInterest = 0, otherExemptions = 0, otherIncome = 0, } = req.body;
        if (!employeeId || !financialYear) {
            return res.status(400).json({ error: "Employee and financialYear are required" });
        }
        const s80c = Number(section80C ?? section80c ?? 0);
        const s80d = Number(section80D ?? section80d ?? 0);
        const s80g = Number(section80G ?? section80g ?? 0);
        const hra = Number(houseRentPaid ?? hraExemption ?? 0);
        const homeLoan = Number(homeLoanInterest ?? 0);
        const otherExempt = Number(otherExemptions ?? 0);
        const taxableOtherIncome = Number(otherIncome ?? 0);
        const totalDeclared = s80c + s80d + s80g + hra + homeLoan + otherExempt;
        const normalizedFy = (0, financial_year_1.normalizeFinancialYear)(String(financialYear));
        const resolvedRegime = String(taxRegime ?? regime ?? "new").toLowerCase();
        const db = (0, tenant_context_1.getTenantDb)();
        const declaration = await db.employeeTaxDeclaration.create({
            data: {
                tenantId,
                employeeId,
                financialYear: normalizedFy,
                taxRegime: resolvedRegime,
                section80C: new decimal_js_1.default(s80c),
                section80D: new decimal_js_1.default(s80d),
                section80G: new decimal_js_1.default(s80g + otherExempt),
                houseRentPaid: new decimal_js_1.default(hra),
                homeLoanInterest: new decimal_js_1.default(homeLoan),
                otherIncome: new decimal_js_1.default(taxableOtherIncome),
                totalDeductionClaimed: new decimal_js_1.default(totalDeclared),
                totalDeductionApproved: new decimal_js_1.default(0),
                status: "submitted",
            },
            include: { employee: { select: exports.EMPLOYEE_AVATAR_SELECT }, proofs: true },
        });
        return res.status(201).json({
            declaration: {
                ...declaration,
                employee: flattenEmployeeAvatar(declaration.employee),
                regime: declaration.taxRegime,
                totalDeductionClaimed: Number(declaration.totalDeductionClaimed ?? totalDeclared),
                totalDeductionApproved: Number(declaration.totalDeductionApproved ?? 0),
                totalDeclared: Number(declaration.totalDeductionClaimed ?? totalDeclared),
                totalApproved: Number(declaration.totalDeductionApproved ?? 0),
            },
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * PATCH /tax/declarations/:id — Approve / reject / update declaration
 */
exports.hrPayrollRouter.patch("/tax/declarations/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeTaxDeclaration.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Declaration not found" });
        const data = {};
        if (req.body.status !== undefined)
            data.status = String(req.body.status).toLowerCase();
        if (req.body.regime !== undefined || req.body.taxRegime !== undefined) {
            data.taxRegime = String(req.body.taxRegime ?? req.body.regime).toLowerCase();
        }
        if (req.body.totalApproved !== undefined || req.body.totalDeductionApproved !== undefined) {
            data.totalDeductionApproved = new decimal_js_1.default(Number(req.body.totalDeductionApproved ?? req.body.totalApproved));
        }
        else if (req.body.status === "verified" || req.body.status === "approved") {
            data.totalDeductionApproved = existing.totalDeductionClaimed;
        }
        const updated = await db.employeeTaxDeclaration.update({
            where: { id: existing.id },
            data,
        });
        return res.json({ declaration: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * DELETE /tax/declarations/:id — Delete declaration
 */
exports.hrPayrollRouter.delete("/tax/declarations/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.employeeTaxDeclaration.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Declaration not found" });
        await db.$transaction(async (tx) => {
            await tx.taxDeclarationProof.deleteMany({ where: { declarationId: existing.id } }).catch(() => { });
            await tx.employeeTaxDeclaration.delete({ where: { id: existing.id } });
        });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * PATCH /tax/proofs/:id — Review and verify / reject proof
 */
exports.hrPayrollRouter.patch("/tax/proofs/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const proofId = req.params.id;
        const { status, approvedAmount, rejectionReason } = req.body;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const proof = await db.taxDeclarationProof.update({
            where: { id: proofId },
            data: {
                status,
                approvedAmount: approvedAmount !== undefined ? new decimal_js_1.default(approvedAmount) : undefined,
                rejectionReason,
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "TAX_PROOF_VERIFIED",
            resourceType: "TaxDeclarationProof",
            resourceId: proof.id,
            details: { status, approvedAmount },
        }).catch(() => { });
        return res.json({ proof });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /forms/summary — Live statutory forms catalog & period-filtered metrics
 */
exports.hrPayrollRouter.get("/forms/summary", requirePayrollAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const year = req.query.year ? Number(req.query.year) : undefined;
        const month = req.query.month ? Number(req.query.month) : undefined;
        const periodWhere = { tenantId };
        if (year && Number.isFinite(year))
            periodWhere.periodYear = year;
        if (month && Number.isFinite(month) && month >= 1 && month <= 12)
            periodWhere.periodMonth = month;
        const db = (0, tenant_context_1.getTenantDb)();
        const [runsCount, payslipsCount, employeesCount, declarationsCount] = await Promise.all([
            db.payrollRun.count({ where: periodWhere }),
            db.payslip.count({ where: periodWhere }),
            db.employee.count({ where: { tenantId, status: "active" } }),
            db.employeeTaxDeclaration.count({ where: { tenantId } }),
        ]);
        return res.json({
            statutoryForms: [
                { code: "FORM_130", title: "Form 130 — Annual Salary TDS Certificate (TY 2026-27+)", act: "Income-tax Act, 2025 (Sec 395(4)(b) & Sec 392)", frequency: "Annual", status: "READY", era: "ITA_2025" },
                { code: "FORM_138", title: "Form 138 — Quarterly Salary TDS Return (TY 2026-27+)", act: "Income-tax Act, 2025 (Section 392)", frequency: "Quarterly", status: "READY", era: "ITA_2025" },
                { code: "LABOUR_CODE_WAGE_AUDIT", title: "Four Labour Codes 50% Wage & Gratuity Audit Register", act: "Code on Wages, 2019 s.2(y) & Code on Social Security, 2020", frequency: "Monthly", status: "READY", era: "LABOUR_CODES_2025" },
                { code: "FORM_16", title: "Form 16 (Legacy — FY 2025-26 & Prior)", act: "Income-tax Act, 1961 (Legacy)", frequency: "Annual", status: "READY", era: "ITA_1961" },
                { code: "FORM_24Q", title: "Form 24Q (Legacy Quarterly Salary TDS — FY 2025-26 & Prior)", act: "Income-tax Act, 1961 (Legacy)", frequency: "Quarterly", status: "READY", era: "ITA_1961" },
                { code: "PF_ECR", title: "EPF Electronic Challan-cum-Return (ECR)", act: "EPF & MP Act, 1952 / Code on Social Security, 2020", frequency: "Monthly", status: "READY", era: "STATUTORY" },
                { code: "ESIC_RETURN", title: "ESIC Monthly Contribution Return", act: "ESI Act, 1948 / Code on Social Security, 2020", frequency: "Monthly", status: "READY", era: "STATUTORY" },
                { code: "PT_FORM_5", title: "Professional Tax Return (Form 5)", act: "State Professional Tax Act", frequency: "Monthly", status: "READY", era: "STATUTORY" },
            ],
            metrics: { runsCount, payslipsCount, employeesCount, declarationsCount },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /forms/:code/download — Download live Statutory Form (.xlsx in INR)
 */
exports.hrPayrollRouter.get("/forms/:code/download", requirePayrollAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const code = String(req.params.code || "FORM_130").toUpperCase();
        const month = req.query.month ? Number(req.query.month) : undefined;
        const year = req.query.year ? Number(req.query.year) : undefined;
        const db = (0, tenant_context_1.getTenantDb)();
        if (code === "LABOUR_CODE_WAGE_AUDIT") {
            const { calculateCodeOnWagesBase, calculateStatutoryGratuity } = await Promise.resolve().then(() => __importStar(require("../services/payroll-engine.service")));
            const [activeEmps, appointmentLetters] = await Promise.all([
                // @bounded-exception: export-report-statutory — Complete dataset required for GET /forms/:code/download (employee) export/statutory accuracy
                db.employee.findMany({
                    where: { tenantId, status: { not: "terminated" } },
                    include: {
                        department: { select: { name: true } },
                        salaryAssignments: {
                            where: { isCurrent: true },
                            include: { items: { include: { component: true } } },
                            take: 1,
                        },
                    },
                    orderBy: { firstName: "asc" },
                }),
                // @bounded-exception: export-report-statutory — Complete dataset required for GET /forms/:code/download (generatedLetter) export/statutory accuracy
                db.generatedLetter
                    .findMany({
                    where: {
                        tenantId,
                        OR: [
                            { title: { contains: "appointment", mode: "insensitive" } },
                            { title: { contains: "offer", mode: "insensitive" } },
                        ],
                    },
                    select: { employeeId: true, issuedAt: true },
                })
                    .catch(() => []),
            ]);
            const letterSet = new Set(appointmentLetters.map((l) => l.employeeId).filter(Boolean));
            const workbook = new exceljs_1.default.Workbook();
            const sheet = workbook.addWorksheet("Labour_Codes_Audit");
            sheet.columns = [
                { header: "Employee Code", key: "code", width: 16 },
                { header: "Employee Name", key: "name", width: 24 },
                { header: "Department", key: "dept", width: 18 },
                { header: "Employment Type", key: "type", width: 16 },
                { header: "Monthly Gross (INR)", key: "gross", width: 18 },
                { header: "Core Basic+DA (INR)", key: "core", width: 18 },
                { header: "Core Ratio %", key: "ratio", width: 14 },
                { header: "50% Rule Add-Back (INR)", key: "addBack", width: 20 },
                { header: "Statutory Wages (INR)", key: "statWages", width: 20 },
                { header: "50% Rule Status", key: "status", width: 18 },
                { header: "Gratuity Eligibility", key: "gratStatus", width: 24 },
                { header: "Appointment Letter", key: "appt", width: 18 },
            ];
            sheet.getRow(1).font = { bold: true };
            for (const emp of activeEmps) {
                const assign = emp.salaryAssignments?.[0];
                let basic = 0;
                let da = 0;
                let excluded = 0;
                if (assign?.items?.length) {
                    const activeItems = assign.items.filter((it) => it.component?.isActive !== false);
                    for (const it of activeItems) {
                        if (String(it.component?.type || "").toLowerCase() === "deduction")
                            continue;
                        const c = String(it.component?.code || "").toUpperCase();
                        const n = String(it.component?.name || "").toUpperCase();
                        const amt = Number(it.monthlyAmount || 0);
                        if (c === "BASIC" || c === "BASIC_SALARY" || n.includes("BASIC"))
                            basic += amt;
                        else if (c === "DA" || n.includes("DEARNESS"))
                            da += amt;
                        else
                            excluded += amt;
                    }
                    if (basic === 0 && Number(assign?.ctcMonthly || 0) > 0) {
                        basic = Number(assign.ctcMonthly);
                    }
                }
                else {
                    const monthly = Number(assign?.ctcMonthly || emp.salary || 0);
                    basic = Math.round(monthly * 0.5 * 100) / 100;
                    excluded = Math.max(0, Math.round((monthly - basic) * 100) / 100);
                }
                const evalRes = calculateCodeOnWagesBase({
                    basicSalary: basic,
                    dearnessAllowance: da,
                    excludedAllowances: excluded,
                    employmentType: emp.employmentType,
                });
                const grat = calculateStatutoryGratuity({
                    lastDrawnStatutoryWages: evalRes.computedStatutoryWages,
                    joinedAt: emp.joinedAt,
                    employmentType: emp.employmentType,
                });
                const hasLetter = Boolean(emp.appointmentLetterIssuedAt || letterSet.has(emp.id));
                sheet.addRow({
                    code: emp.employeeCode || "—",
                    name: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
                    dept: emp.department?.name || "General",
                    type: emp.employmentType || "full_time",
                    gross: evalRes.totalRemuneration,
                    core: evalRes.coreWages,
                    ratio: `${evalRes.coreWageRatioPct}%`,
                    addBack: evalRes.statutoryWageAddBack,
                    statWages: evalRes.computedStatutoryWages,
                    status: evalRes.isCompliant50PercentRule ? "COMPLIANT" : "ADD-BACK APPLIED",
                    gratStatus: grat.isEligible ? `ELIGIBLE (${grat.ruleApplied})` : `NOT YET (${grat.minRequiredYears}yr rule)`,
                    appt: hasLetter ? "ISSUED" : "PENDING",
                });
            }
            ["gross", "core", "addBack", "statWages"].forEach((k) => {
                sheet.getColumn(k).numFmt = "₹#,##0.00";
            });
            const buf = await workbook.xlsx.writeBuffer();
            res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            res.setHeader("Content-Disposition", `attachment; filename="LABOUR_CODE_WAGE_AUDIT_${year || "All"}_${month || "All"}.xlsx"`);
            return res.send(Buffer.from(buf));
        }
        const where = { tenantId };
        if (month)
            where.periodMonth = month;
        if (year)
            where.periodYear = year;
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /forms/:code/download (payslip) export/statutory accuracy
        const payslips = await db.payslip.findMany({
            where,
            include: {
                employee: {
                    select: {
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        pan: true,
                        uan: true,
                        pfNumber: true,
                        esiNumber: true,
                        state: true,
                        workStateCode: true,
                        department: { select: { name: true } },
                    },
                },
            },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
        });
        const workbook = new exceljs_1.default.Workbook();
        const sheet = workbook.addWorksheet(code);
        if (code === "PF_ECR") {
            sheet.columns = [
                { header: "UAN", key: "uan", width: 18 },
                { header: "Employee Code", key: "code", width: 16 },
                { header: "Member Name", key: "name", width: 24 },
                { header: "Period", key: "period", width: 12 },
                { header: "Gross Wages (INR)", key: "gross", width: 16 },
                { header: "EPF Wage (INR)", key: "epfWage", width: 16 },
                { header: "EPF EE 12% (INR)", key: "epfEE", width: 16 },
                { header: "EPS ER 8.33% (INR)", key: "epsER", width: 16 },
                { header: "EPF ER Diff 3.67% (INR)", key: "epfERDiff", width: 18 },
                { header: "EDLI + Admin (INR)", key: "edliAdmin", width: 16 },
                { header: "NCP / LOP Days", key: "ncpDays", width: 14 },
            ];
            sheet.getRow(1).font = { bold: true };
            for (const ps of payslips) {
                const norm = normalizePayslipBreakdown(ps);
                const epfWage = Math.min(norm.basicSalary, 15000);
                const epfEE = Number(norm.bd?.employerStatutory?.epfEmployee ?? norm.rawDeductionsObj?.providentFund ?? Math.round(epfWage * 0.12));
                const epsER = Math.min(1250, Math.round(epfWage * 0.083333));
                const epfERDiff = Math.max(0, epfEE - epsER);
                const edliAdmin = Number(norm.bd?.employerStatutory?.edliCharges ?? Math.min(75, Math.round(epfWage * 0.005))) +
                    Number(norm.bd?.employerStatutory?.pfAdminCharges ?? Math.min(75, Math.round(epfWage * 0.005)));
                sheet.addRow({
                    uan: ps.employee?.uan || ps.employee?.pfNumber || "—",
                    code: ps.employee?.employeeCode || "—",
                    name: `${ps.employee?.firstName || ""} ${ps.employee?.lastName || ""}`.trim(),
                    period: `${ps.periodYear}-${String(ps.periodMonth).padStart(2, "0")}`,
                    gross: norm.grossPay,
                    epfWage,
                    epfEE,
                    epsER,
                    epfERDiff,
                    edliAdmin,
                    ncpDays: norm.attendance.lopDays,
                });
            }
            ["gross", "epfWage", "epfEE", "epsER", "epfERDiff", "edliAdmin"].forEach((k) => {
                sheet.getColumn(k).numFmt = "₹#,##0.00";
            });
        }
        else if (code === "ESIC_RETURN") {
            sheet.columns = [
                { header: "ESIC IP Number", key: "esi", width: 18 },
                { header: "Employee Code", key: "code", width: 16 },
                { header: "IP Name", key: "name", width: 24 },
                { header: "Period", key: "period", width: 12 },
                { header: "Payable Days", key: "days", width: 14 },
                { header: "Total Wages (INR)", key: "gross", width: 16 },
                { header: "ESIC EE 0.75% (INR)", key: "esicEE", width: 18 },
                { header: "ESIC ER 3.25% (INR)", key: "esicER", width: 18 },
                { header: "Total Contribution (INR)", key: "total", width: 20 },
            ];
            sheet.getRow(1).font = { bold: true };
            for (const ps of payslips) {
                const norm = normalizePayslipBreakdown(ps);
                const esicEE = Number(norm.bd?.employerStatutory?.esicEmployee ?? norm.rawDeductionsObj?.esi ?? (norm.grossPay <= 21000 ? Math.ceil(norm.grossPay * 0.0075) : 0));
                const esicER = Number(norm.bd?.employerStatutory?.esicEmployer ?? norm.bd?.employerContributions?.esiEmployer ?? (norm.grossPay <= 21000 ? Math.round(norm.grossPay * 0.0325) : 0));
                sheet.addRow({
                    esi: ps.employee?.esiNumber || "Not Covered",
                    code: ps.employee?.employeeCode || "—",
                    name: `${ps.employee?.firstName || ""} ${ps.employee?.lastName || ""}`.trim(),
                    period: `${ps.periodYear}-${String(ps.periodMonth).padStart(2, "0")}`,
                    days: norm.attendance.presentDays,
                    gross: norm.grossPay,
                    esicEE,
                    esicER,
                    total: Math.round((esicEE + esicER) * 100) / 100,
                });
            }
            ["gross", "esicEE", "esicER", "total"].forEach((k) => {
                sheet.getColumn(k).numFmt = "₹#,##0.00";
            });
        }
        else if (code === "PT_FORM_5") {
            sheet.columns = [
                { header: "Employee Code", key: "code", width: 16 },
                { header: "Employee Name", key: "name", width: 24 },
                { header: "Work State", key: "state", width: 14 },
                { header: "Period", key: "period", width: 12 },
                { header: "Monthly Gross (INR)", key: "gross", width: 18 },
                { header: "Professional Tax Deducted (INR)", key: "pt", width: 24 },
            ];
            sheet.getRow(1).font = { bold: true };
            for (const ps of payslips) {
                const norm = normalizePayslipBreakdown(ps);
                const pt = Number(norm.bd?.employerStatutory?.professionalTax ?? norm.rawDeductionsObj?.professionalTax ?? 0);
                sheet.addRow({
                    code: ps.employee?.employeeCode || "—",
                    name: `${ps.employee?.firstName || ""} ${ps.employee?.lastName || ""}`.trim(),
                    state: ps.employee?.workStateCode || ps.employee?.state || "MH",
                    period: `${ps.periodYear}-${String(ps.periodMonth).padStart(2, "0")}`,
                    gross: norm.grossPay,
                    pt,
                });
            }
            ["gross", "pt"].forEach((k) => {
                sheet.getColumn(k).numFmt = "₹#,##0.00";
            });
        }
        else {
            // FORM_130 / FORM_138 / FORM_16 / FORM_24Q (Salary TDS Statements)
            sheet.columns = [
                { header: "Employee Code", key: "code", width: 16 },
                { header: "Employee Name", key: "name", width: 26 },
                { header: "PAN", key: "pan", width: 16 },
                { header: "UAN / PF No", key: "uan", width: 18 },
                { header: "Period", key: "period", width: 14 },
                { header: "Gross Wages (INR)", key: "gross", width: 18 },
                { header: "TDS Withheld (INR)", key: "tds", width: 18 },
                { header: "Total Deductions (INR)", key: "ded", width: 18 },
                { header: "Net Payable (INR)", key: "net", width: 18 },
            ];
            sheet.getRow(1).font = { bold: true };
            for (const ps of payslips) {
                const norm = normalizePayslipBreakdown(ps);
                const tds = Number(norm.bd?.employerStatutory?.incomeTax ?? norm.rawDeductionsObj?.tds ?? 0);
                sheet.addRow({
                    code: ps.employee?.employeeCode || "—",
                    name: `${ps.employee?.firstName || ""} ${ps.employee?.lastName || ""}`.trim(),
                    pan: ps.employee?.pan || "—",
                    uan: ps.employee?.uan || "—",
                    period: `${ps.periodYear}-${String(ps.periodMonth).padStart(2, "0")}`,
                    gross: norm.grossPay,
                    tds,
                    ded: norm.totalDeductions,
                    net: norm.netPay,
                });
            }
            ["gross", "tds", "ded", "net"].forEach((k) => {
                sheet.getColumn(k).numFmt = "₹#,##0.00";
            });
        }
        const buffer = await workbook.xlsx.writeBuffer();
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="${code}_${year || "All"}_${month || "All"}.xlsx"`);
        return res.send(Buffer.from(buffer));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate statutory form" });
    }
});
/**
 * GET /statutory-registers/:code — Live Statutory Registers (Form U/V/W/X/S) from PostgreSQL
 */
exports.hrPayrollRouter.get("/statutory-registers/:code", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const code = String(req.params.code || "FORM_W").toUpperCase();
        const month = Number(req.query.month || new Date().getMonth() + 1);
        const year = Number(req.query.year || new Date().getFullYear());
        const db = (0, tenant_context_1.getTenantDb)();
        const [employees, payslips] = await Promise.all([
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-registers/:code (employee) export/statutory accuracy
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    position: true,
                    pan: true,
                    uan: true,
                    esiNumber: true,
                    bankAccount: true,
                    joinedAt: true,
                    department: { select: { name: true } },
                },
                orderBy: { firstName: "asc" },
            }),
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-registers/:code (payslip) export/statutory accuracy
            db.payslip.findMany({
                where: { tenantId, periodMonth: month, periodYear: year },
            }),
        ]);
        const psByEmp = new Map();
        for (const p of payslips)
            psByEmp.set(p.employeeId, p);
        const rows = employees.map((emp, idx) => {
            const ps = psByEmp.get(emp.id);
            const bd = ps?.breakdown && typeof ps.breakdown === "object" ? ps.breakdown : {};
            return {
                slNo: idx + 1,
                employeeCode: emp.employeeCode || "—",
                employeeName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
                department: emp.department?.name || "—",
                designation: emp.position || "—",
                pan: emp.pan || "—",
                uan: emp.uan || "—",
                esiNumber: emp.esiNumber || "—",
                workingDays: Number(bd.attendance?.workingDays ?? 22),
                presentDays: Number(bd.attendance?.presentDays ?? 22),
                lopDays: Number(bd.attendance?.lopDays ?? 0),
                grossWages: Number(ps?.grossSalary || 0),
                deductions: Number(ps?.deductions || 0),
                netWages: Number(ps?.netSalary || 0),
                status: ps ? "Computed" : "Pending Run",
            };
        });
        return res.json({ code, month, year, rows, totalEmployees: rows.length });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /statutory-registers/:code/export — Tamil Nadu Rule 16(1) / 18(4) Legal Excel (.xlsx) Export
 */
exports.hrPayrollRouter.get("/statutory-registers/:code/export", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const code = String(req.params.code || "FORM_W").toUpperCase();
        const month = Number(req.query.month || new Date().getMonth() + 1);
        const year = Number(req.query.year || new Date().getFullYear());
        const db = (0, tenant_context_1.getTenantDb)();
        const [tenant, employees, payslips] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId }, select: { name: true, address: true } }),
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-registers/:code/export (employee) export/statutory accuracy
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    gender: true,
                    fatherOrSpouseName: true,
                    dateOfBirth: true,
                    joinedAt: true,
                    position: true,
                    presentAddress: true,
                    permanentAddress: true,
                    pfNumber: true,
                    esiNumber: true,
                    aadhaar: true,
                    bankName: true,
                    bankAccount: true,
                    bankIfsc: true,
                    phone: true,
                    email: true,
                    department: { select: { name: true } },
                },
                orderBy: { firstName: "asc" },
            }),
            // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-registers/:code/export (payslip) export/statutory accuracy
            db.payslip.findMany({ where: { tenantId, periodMonth: month, periodYear: year } }),
        ]);
        const psByEmp = new Map();
        for (const p of payslips)
            psByEmp.set(p.employeeId, p);
        const monthLabel = MONTH_NAMES[Math.max(0, Math.min(11, month - 1))].toUpperCase();
        const daysInMonth = new Date(year, month, 0).getDate();
        const exportFormat = String(req.query.format || "xlsx").toLowerCase();
        const titleMap = {
            FORM_U: "FORM-U — EMPLOYEE REGISTER [Rule 16(1)]",
            FORM_V: `FORM-V — REGISTER OF EMPLOYMENT / MUSTER ROLL (${monthLabel} ${year}) [Rule 16(1)]`,
            FORM_W: `FORM-W — REGISTER OF WAGES (${monthLabel} ${year}) [Rule 16(1)]`,
            FORM_X: `FORM-X — REGISTER OF LEAVE & SOCIAL SECURITY BENEFITS (${monthLabel} ${year}) [Rule 16(1)]`,
            FORM_S: "FORM-S — NOTICE OF DAILY HOURS OF WORK & WAGES [Rule 18(4)]",
        };
        if (exportFormat === "pdf") {
            const doc = new pdfkit_1.default({ size: "A4", layout: "landscape", margin: 36 });
            const chunks = [];
            doc.on("data", (chunk) => chunks.push(chunk));
            const pdfPromise = new Promise((resolve, reject) => {
                doc.on("end", () => resolve(Buffer.concat(chunks)));
                doc.on("error", reject);
            });
            doc.fontSize(15).font("Helvetica-Bold").text(titleMap[code] || code, { align: "left" });
            doc.moveDown(0.25);
            doc
                .fontSize(9.5)
                .font("Helvetica")
                .fillColor("#444444")
                .text(`Establishment: ${tenant?.name || "Company"}${tenant?.address ? ` — ${tenant.address}` : ""} | Period: ${monthLabel} ${year} | Generated: ${new Date().toISOString().slice(0, 10)}`);
            doc.moveDown(0.8);
            const cols = code === "FORM_U"
                ? [
                    { label: "#", w: 26 },
                    { label: "Emp ID", w: 62 },
                    { label: "Employee Name", w: 135 },
                    { label: "Designation", w: 110 },
                    { label: "DOJ", w: 72 },
                    { label: "EPF No", w: 95 },
                    { label: "ESIC No", w: 85 },
                    { label: "Bank / IFSC", w: 120 },
                    { label: "Status", w: 55 },
                ]
                : code === "FORM_V"
                    ? [
                        { label: "#", w: 28 },
                        { label: "Emp ID", w: 72 },
                        { label: "Employee Name", w: 160 },
                        { label: "Work Hours", w: 110 },
                        { label: "Rest", w: 65 },
                        { label: "Days Worked", w: 90 },
                        { label: "LOP Days", w: 75 },
                        { label: "Remarks", w: 160 },
                    ]
                    : code === "FORM_X"
                        ? [
                            { label: "#", w: 28 },
                            { label: "Emp ID", w: 75 },
                            { label: "Employee Name", w: 165 },
                            { label: "EL Earned", w: 75 },
                            { label: "EL Availed", w: 75 },
                            { label: "EL Balance", w: 75 },
                            { label: "Gratuity Nom.", w: 95 },
                            { label: "EPF / ESIC", w: 172 },
                        ]
                        : code === "FORM_S"
                            ? [
                                { label: "#", w: 28 },
                                { label: "Emp ID", w: 75 },
                                { label: "Employee Name", w: 155 },
                                { label: "Designation", w: 125 },
                                { label: "Shift Window", w: 115 },
                                { label: "Weekly Off", w: 110 },
                                { label: "Rate of Wages (INR)", w: 152 },
                            ]
                            : [
                                { label: "#", w: 26 },
                                { label: "Emp ID", w: 64 },
                                { label: "Employee Name", w: 138 },
                                { label: "Days", w: 42 },
                                { label: "Basic (INR)", w: 86 },
                                { label: "Gross (INR)", w: 92 },
                                { label: "Deductions (INR)", w: 92 },
                                { label: "Net Wages (INR)", w: 96 },
                                { label: "Status", w: 124 },
                            ];
            const startX = 36;
            const drawRow = (cells, isHeader = false) => {
                if (doc.y > 530) {
                    doc.addPage({ size: "A4", layout: "landscape", margin: 36 });
                }
                const y = doc.y;
                const rowH = isHeader ? 20 : 17;
                if (isHeader) {
                    doc.save();
                    doc.rect(startX, y - 2, cols.reduce((s, c) => s + c.w, 0), rowH).fill("#F1F5F9");
                    doc.restore();
                }
                let x = startX;
                doc.fillColor("#0F172A").font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(isHeader ? 8.5 : 8);
                cols.forEach((col, i) => {
                    doc.text(String(cells[i] ?? "—"), x + 3, y + 3, {
                        width: col.w - 6,
                        ellipsis: true,
                        lineBreak: false,
                    });
                    x += col.w;
                });
                doc
                    .moveTo(startX, y + rowH - 2)
                    .lineTo(startX + cols.reduce((s, c) => s + c.w, 0), y + rowH - 2)
                    .strokeColor("#E2E8F0")
                    .lineWidth(0.5)
                    .stroke();
                doc.y = y + rowH;
            };
            drawRow(cols.map((c) => c.label), true);
            let totalGross = 0;
            let totalDed = 0;
            let totalNet = 0;
            employees.forEach((e, i) => {
                const ps = psByEmp.get(e.id);
                const bd = ps?.breakdown || {};
                const name = `${e.firstName || ""} ${e.lastName || ""}`.trim() || "—";
                const gross = Number(ps?.grossSalary || 0);
                const ded = Number(ps?.deductions || 0);
                const net = Number(ps?.netSalary || 0);
                totalGross += gross;
                totalDed += ded;
                totalNet += net;
                if (code === "FORM_U") {
                    drawRow([
                        String(i + 1),
                        e.employeeCode || "—",
                        name,
                        e.position || "—",
                        e.joinedAt ? new Date(e.joinedAt).toISOString().slice(0, 10) : "—",
                        e.pfNumber || "—",
                        e.esiNumber || "N/A",
                        `${e.bankAccount || "—"} ${e.bankIfsc || ""}`.trim(),
                        "Active",
                    ]);
                }
                else if (code === "FORM_V") {
                    drawRow([
                        String(i + 1),
                        e.employeeCode || "—",
                        name,
                        "09:00 AM - 06:00 PM",
                        "60 mins",
                        String(Number(bd.attendance?.presentDays ?? 22)),
                        String(Number(bd.attendance?.lopDays ?? 0)),
                        "Muster Verified",
                    ]);
                }
                else if (code === "FORM_X") {
                    drawRow([
                        String(i + 1),
                        e.employeeCode || "—",
                        name,
                        "1.0",
                        "0.0",
                        "1.0",
                        "Yes",
                        `${e.pfNumber || "—"} / ${e.esiNumber || "N/A"}`,
                    ]);
                }
                else if (code === "FORM_S") {
                    drawRow([
                        String(i + 1),
                        e.employeeCode || "—",
                        name,
                        e.position || "—",
                        "09:30 AM - 06:30 PM",
                        "Sat & Sun",
                        `INR ${gross.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                    ]);
                }
                else {
                    drawRow([
                        String(i + 1),
                        e.employeeCode || "—",
                        name,
                        String(Number(bd.attendance?.presentDays ?? daysInMonth)),
                        Number(bd.basicSalary || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        gross.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        ded.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        net.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        ps ? "Computed" : "Pending Run",
                    ]);
                }
            });
            doc.moveDown(0.8);
            doc
                .font("Helvetica-Bold")
                .fontSize(9)
                .fillColor("#0F172A")
                .text(`Total Employees: ${employees.length}  |  Total Gross Wages: INR ${totalGross.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}  |  Total Deductions: INR ${totalDed.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}  |  Total Net Wages: INR ${totalNet.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
            doc.moveDown(0.4);
            doc
                .font("Helvetica")
                .fontSize(7.5)
                .fillColor("#64748B")
                .text("Certified statutory compliance register generated by Master HRMS Payroll Engine.");
            doc.end();
            const pdfBuffer = await pdfPromise;
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader("Content-Disposition", `attachment; filename="${code}_${year}_${String(month).padStart(2, "0")}.pdf"`);
            return res.send(pdfBuffer);
        }
        const workbook = new exceljs_1.default.Workbook();
        const sheet = workbook.addWorksheet(code);
        sheet.addRow([titleMap[code] || code]).font = { bold: true, size: 13 };
        sheet.addRow([`Establishment: ${tenant?.name || "Company"} — ${tenant?.address || ""}`]);
        sheet.addRow([]);
        if (code === "FORM_U") {
            const hdr = sheet.addRow([
                "Sl No", "Employee Name", "Employee ID", "Gender", "Father/Spouse", "DOB", "DOJ",
                "Designation", "Present Address", "Permanent Address", "EPF No", "ESIC No",
                "Aadhaar No", "Bank A/c & IFSC", "Mobile", "Email", "Remarks",
            ]);
            hdr.font = { bold: true };
            employees.forEach((e, i) => {
                sheet.addRow([
                    i + 1, `${e.firstName} ${e.lastName}`.trim(), e.employeeCode || "—", e.gender || "—",
                    e.fatherOrSpouseName || "—", e.dateOfBirth ? new Date(e.dateOfBirth).toISOString().slice(0, 10) : "—",
                    e.joinedAt ? new Date(e.joinedAt).toISOString().slice(0, 10) : "—", e.position || "—",
                    e.presentAddress || "—", e.permanentAddress || "—", e.pfNumber || "—", e.esiNumber || "N/A",
                    e.aadhaar || "—", `${e.bankAccount || "—"} (${e.bankName || ""} ${e.bankIfsc || ""})`.trim(),
                    e.phone || "—", e.email || "—", "Active",
                ]);
            });
        }
        else if (code === "FORM_V") {
            const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));
            const hdr = sheet.addRow([
                "Sl No", "Employee Name", "Employee ID", "Work Commences", "Rest Interval", "Work Ends",
                ...dayHeaders, "Total Days Worked", "LOP Days", "Remarks",
            ]);
            hdr.font = { bold: true };
            employees.forEach((e, i) => {
                const ps = psByEmp.get(e.id);
                const bd = ps?.breakdown || {};
                const dayMarks = Array.from({ length: daysInMonth }, (_, dIdx) => {
                    const dow = new Date(year, month - 1, dIdx + 1).getDay();
                    return dow === 0 || dow === 6 ? "W" : "P";
                });
                sheet.addRow([
                    i + 1, `${e.firstName} ${e.lastName}`.trim(), e.employeeCode || "—", "9:00 AM", "60 mins", "6:00 PM",
                    ...dayMarks, Number(bd.attendance?.presentDays ?? 22), Number(bd.attendance?.lopDays ?? 0), "Present",
                ]);
            });
        }
        else if (code === "FORM_X") {
            const hdr = sheet.addRow([
                "Sl No", "Employee Name", "Employee ID", "EL Earned", "EL Availed", "EL Balance",
                "Medical Leave Availed", "Maternity Benefit", "Gratuity Nomination", "Remarks",
            ]);
            hdr.font = { bold: true };
            employees.forEach((e, i) => {
                sheet.addRow([
                    i + 1, `${e.firstName} ${e.lastName}`.trim(), e.employeeCode || "—", 1.0, 0, 1.0, 0, "N/A", "Yes", "",
                ]);
            });
        }
        else if (code === "FORM_S") {
            const hdr = sheet.addRow([
                "Sl No", "Employee Name", "Gender", "Designation", "Employee ID", "DOJ",
                "Work Starts", "Rest Interval", "Work Ends", "Weekly Holiday", "Rate of Wages (INR)",
            ]);
            hdr.font = { bold: true };
            employees.forEach((e, i) => {
                const ps = psByEmp.get(e.id);
                sheet.addRow([
                    i + 1, `${e.firstName} ${e.lastName}`.trim(), e.gender || "—", e.position || "—",
                    e.employeeCode || "—", e.joinedAt ? new Date(e.joinedAt).toISOString().slice(0, 10) : "—",
                    "9:30 AM", "60 mins", "6:30 PM", "Saturday & Sunday", Number(ps?.grossSalary || 0),
                ]);
            });
        }
        else {
            // FORM_W — Register of Wages
            const hdr = sheet.addRow([
                "Sl No", "Employee Name", "Employee ID", "Days Worked", "Basic Wage (INR)", "Allowances (INR)",
                "Gross Wages (INR)", "EPF No", "ESIC No", "Total Deductions (INR)", "Net Wages (INR)", "Remarks",
            ]);
            hdr.font = { bold: true };
            employees.forEach((e, i) => {
                const ps = psByEmp.get(e.id);
                const bd = ps?.breakdown || {};
                sheet.addRow([
                    i + 1, `${e.firstName} ${e.lastName}`.trim(), e.employeeCode || "—",
                    Number(bd.attendance?.presentDays ?? daysInMonth), Number(bd.basicSalary || 0),
                    Number(bd.componentEarnings || 0), Number(ps?.grossSalary || 0),
                    e.pfNumber || "—", e.esiNumber || "N/A", Number(ps?.deductions || 0),
                    Number(ps?.netSalary || 0), ps ? "Computed" : "Pending",
                ]);
            });
        }
        const buffer = await workbook.xlsx.writeBuffer();
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="${code}_${year}_${String(month).padStart(2, "0")}.xlsx"`);
        return res.send(Buffer.from(buffer));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /statutory-summary — Period-wise Statutory Liability Summary strictly from Published / Completed Payroll Runs
 * Fixes M-P1-20 statutory slice: never sums raw unpublished/duplicate payslips!
 */
exports.hrPayrollRouter.get("/statutory-summary", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const yearFilter = req.query.year ? Number(req.query.year) : undefined;
        const db = (0, tenant_context_1.getTenantDb)();
        // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /statutory-summary (payrollRun as any)) totals
        const runs = await db.payrollRun.findMany({
            where: {
                tenantId,
                ...(yearFilter ? { periodYear: yearFilter } : {}),
                OR: [
                    { isPublished: true },
                    { status: { in: ["completed", "paid"] } },
                ],
            },
            include: {
                payslips: {
                    select: {
                        id: true,
                        employeeId: true,
                        grossSalary: true,
                        deductions: true,
                        netSalary: true,
                        isPublished: true,
                        breakdown: true,
                    },
                },
            },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        });
        const round2Local = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;
        const periodsMap = new Map();
        for (const run of runs) {
            const slips = Array.isArray(run.payslips) ? run.payslips : [];
            if (slips.length === 0 && Number(run.employeeCount || 0) === 0)
                continue;
            const periodKey = `${run.periodYear}-${String(run.periodMonth).padStart(2, "0")}`;
            // Deduplicate same period if multiple runs exist — prefer published run (runs ordered desc)
            if (periodsMap.has(periodKey)) {
                const existing = periodsMap.get(periodKey);
                if (existing.isPublished || !run.isPublished)
                    continue;
            }
            let grossPay = 0;
            let netPay = 0;
            let pfEmployee = 0;
            let pfEmployer = 0;
            let esiEmployee = 0;
            let esiEmployer = 0;
            let ptTotal = 0;
            let tdsTotal = 0;
            let lwfTotal = 0;
            for (const s of slips) {
                const bd = (s.breakdown && typeof s.breakdown === "object" ? s.breakdown : {});
                const empStat = bd.employerStatutory || {};
                const empContrib = bd.employerContributions || {};
                const dedObj = !Array.isArray(bd.deductions) && bd.deductions ? bd.deductions : {};
                const dedArr = Array.isArray(bd.deductions) ? bd.deductions : [];
                const findDed = (codes, kws) => dedArr
                    .filter((d) => codes.includes(String(d?.code || "").toUpperCase()) || kws.some((k) => String(d?.name || "").toLowerCase().includes(k)))
                    .reduce((sum, d) => sum + Number(d?.amount || 0), 0);
                grossPay += Number(s.grossSalary || 0);
                netPay += Number(s.netSalary || 0);
                const eePf = Number(dedObj.providentFund ?? empStat.epfEmployee ?? findDed(["PF", "EPF"], ["provident fund", "epf"]));
                const erPf = Number(empContrib.epf || 0) + Number(empContrib.eps || 0) + Number(empContrib.edli || 0) + Number(empContrib.adminCharges || 0) ||
                    Number(empStat.epfEmployer || 0) + Number(empStat.edliCharges || 0) + Number(empStat.pfAdminCharges || 0);
                const eeEsi = Number(dedObj.esi ?? empStat.esicEmployee ?? findDed(["ESI", "ESIC"], ["state insurance", "esic", "esi"]));
                const erEsi = Number(empContrib.esiEmployer || 0) || Number(empStat.esicEmployer || 0);
                const pt = Number(dedObj.professionalTax ?? empStat.professionalTax ?? findDed(["PT", "PROF_TAX"], ["professional tax"]));
                const tds = Number(dedObj.tds ?? empStat.incomeTax ?? findDed(["TDS", "IT"], ["income tax", "tds"]));
                const lwf = Number(dedObj.lwf || 0) + Number(empContrib.lwfEmployer || 0);
                pfEmployee += eePf;
                pfEmployer += erPf;
                esiEmployee += eeEsi;
                esiEmployer += erEsi;
                ptTotal += pt;
                tdsTotal += tds;
                lwfTotal += lwf;
            }
            const pfTotal = round2Local(pfEmployee + pfEmployer);
            const esiTotal = round2Local(esiEmployee + esiEmployer);
            const totalStatutoryLiability = round2Local(pfTotal + esiTotal + ptTotal + tdsTotal + lwfTotal);
            const mName = MONTH_NAMES[Math.max(0, Math.min(11, Number(run.periodMonth) - 1))];
            periodsMap.set(periodKey, {
                periodKey,
                periodMonth: Number(run.periodMonth),
                periodYear: Number(run.periodYear),
                periodLabel: `${mName} ${run.periodYear}`,
                runId: run.id,
                runStatus: run.isPublished ? "published" : String(run.status || "completed"),
                isPublished: Boolean(run.isPublished),
                employeeCount: slips.length,
                grossPay: round2Local(grossPay),
                netPay: round2Local(netPay),
                pfEmployee: round2Local(pfEmployee),
                pfEmployer: round2Local(pfEmployer),
                pfTotal,
                esiEmployee: round2Local(esiEmployee),
                esiEmployer: round2Local(esiEmployer),
                esiTotal,
                ptTotal: round2Local(ptTotal),
                tdsTotal: round2Local(tdsTotal),
                lwfTotal: round2Local(lwfTotal),
                totalStatutoryLiability,
            });
        }
        const periods = Array.from(periodsMap.values()).sort((a, b) => b.periodYear - a.periodYear || b.periodMonth - a.periodMonth);
        const totals = periods.reduce((acc, p) => ({
            runsCount: acc.runsCount + 1,
            employeePayslips: acc.employeePayslips + p.employeeCount,
            grossPay: round2Local(acc.grossPay + p.grossPay),
            netPay: round2Local(acc.netPay + p.netPay),
            pfEmployee: round2Local(acc.pfEmployee + p.pfEmployee),
            pfEmployer: round2Local(acc.pfEmployer + p.pfEmployer),
            pfTotal: round2Local(acc.pfTotal + p.pfTotal),
            esiEmployee: round2Local(acc.esiEmployee + p.esiEmployee),
            esiEmployer: round2Local(acc.esiEmployer + p.esiEmployer),
            esiTotal: round2Local(acc.esiTotal + p.esiTotal),
            ptTotal: round2Local(acc.ptTotal + p.ptTotal),
            tdsTotal: round2Local(acc.tdsTotal + p.tdsTotal),
            lwfTotal: round2Local(acc.lwfTotal + p.lwfTotal),
            totalStatutoryLiability: round2Local(acc.totalStatutoryLiability + p.totalStatutoryLiability),
        }), {
            runsCount: 0,
            employeePayslips: 0,
            grossPay: 0,
            netPay: 0,
            pfEmployee: 0,
            pfEmployer: 0,
            pfTotal: 0,
            esiEmployee: 0,
            esiEmployer: 0,
            esiTotal: 0,
            ptTotal: 0,
            tdsTotal: 0,
            lwfTotal: 0,
            totalStatutoryLiability: 0,
        });
        return res.json({ periods, totals, publishedOnly: true });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 8. ALL-INDIA STATUTORY REGISTRY & HR PAYROLL SETTINGS
// =========================================================================
/**
 * GET /jurisdictions — List all 36 Indian States and Union Territories
 */
exports.hrPayrollRouter.get("/jurisdictions", async (_req, res) => {
    return res.json({
        jurisdictions: jurisdictions_1.ALL_INDIA_JURISDICTIONS,
        totalCount: jurisdictions_1.ALL_INDIA_JURISDICTIONS.length,
        statesCount: jurisdictions_1.ALL_INDIA_JURISDICTIONS.filter((j) => j.type === "STATE").length,
        unionTerritoriesCount: jurisdictions_1.ALL_INDIA_JURISDICTIONS.filter((j) => j.type === "UNION_TERRITORY").length,
    });
});
/**
 * GET /jurisdictions/:code/rules — Retrieve statutory rules for a specific jurisdiction
 */
exports.hrPayrollRouter.get("/jurisdictions/:code/rules", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const stateCode = req.params.code.toUpperCase();
        const rules = await statutory_rule_registry_service_1.StatutoryRuleRegistryService.listRules({
            stateCode: stateCode === "CENTRAL" || stateCode === "ALL" ? "ALL" : stateCode,
            tenantId,
        });
        return res.json({
            stateCode,
            rules,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /settings — Fetch current tenant's persisted payroll & statutory setup
 */
exports.hrPayrollRouter.get("/settings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const db = (0, tenant_context_1.getTenantDb)();
        const [settingRecord, defaultPayCalendar, activeRules] = await Promise.all([
            db.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "payroll",
                    key: "payroll_config",
                },
            }),
            db.payCalendar && typeof db.payCalendar.findFirst === "function"
                ? db.payCalendar
                    .findFirst({
                    where: { tenantId },
                    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
                    select: { id: true, cutoffDay: true, payDay: true, approvalDay: true, updatedAt: true },
                })
                    .catch(() => null)
                : Promise.resolve(null),
            statutory_rule_registry_service_1.StatutoryRuleRegistryService.listRules({
                publicationStatus: "published",
                tenantId,
            }),
        ]);
        const defaultSettings = {
            cutoffDay: 22,
            cutoffEndDay: 30,
            payCycle: "monthly",
            bankFormat: "HDFC_CMS",
            voluntaryPfAllowed: true,
            defaultWorkState: "TN",
            statutoryAutoDeduction: true,
            lwfEnabled: true,
            ptEnabled: true,
            epfCeiling: 15000,
            epfPercentage: 12,
            esiCeiling: 21000,
            esiEmployeePct: 0.75,
            esiEmployerPct: 3.25,
            workingDays: 26,
            updatedAt: null,
        };
        const persistedJson = settingRecord?.valueJson && typeof settingRecord.valueJson === "object"
            ? settingRecord.valueJson
            : null;
        // M-P2-08: Return REAL persisted updatedAt (never new Date() on read) and unify cutoffDay with PayCalendar
        const settingUpdatedAtDate = persistedJson?.updatedAt
            ? new Date(persistedJson.updatedAt)
            : settingRecord?.updatedAt
                ? new Date(settingRecord.updatedAt)
                : null;
        const validSettingDate = settingUpdatedAtDate && !Number.isNaN(settingUpdatedAtDate.getTime()) ? settingUpdatedAtDate : null;
        const calUpdatedAtDate = defaultPayCalendar?.updatedAt ? new Date(defaultPayCalendar.updatedAt) : null;
        const validCalDate = calUpdatedAtDate && !Number.isNaN(calUpdatedAtDate.getTime()) ? calUpdatedAtDate : null;
        const calendarIsNewer = Boolean(defaultPayCalendar) &&
            (!settingRecord ||
                (validCalDate !== null && validSettingDate !== null && validCalDate.getTime() > validSettingDate.getTime()));
        const unifiedCutoffDay = calendarIsNewer
            ? Number(defaultPayCalendar.cutoffDay)
            : persistedJson?.cutoffDay !== undefined && Number.isFinite(Number(persistedJson.cutoffDay))
                ? Number(persistedJson.cutoffDay)
                : defaultPayCalendar?.cutoffDay !== undefined
                    ? Number(defaultPayCalendar.cutoffDay)
                    : defaultSettings.cutoffDay;
        const realUpdatedAt = calendarIsNewer
            ? validCalDate?.toISOString() ?? validSettingDate?.toISOString() ?? null
            : validSettingDate?.toISOString() ?? validCalDate?.toISOString() ?? null;
        const currentSettings = {
            ...defaultSettings,
            ...(persistedJson || {}),
            cutoffDay: unifiedCutoffDay,
            updatedAt: realUpdatedAt,
        };
        return res.json({
            settings: currentSettings,
            activeRulesSummary: {
                totalRules: activeRules.length,
                epfRule: activeRules.find((r) => r.ruleType === "EPF"),
                esiRule: activeRules.find((r) => r.ruleType === "ESI"),
                tdsRule: activeRules.find((r) => r.ruleType === "TDS_ITA2025"),
                gratuityRule: activeRules.find((r) => r.ruleType === "GRATUITY"),
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /settings — Persist tenant's payroll & statutory configuration parameters
 * Unifies cutoffDay across PayrollSettings and default PayCalendar (M-P2-08)
 */
exports.hrPayrollRouter.post("/settings", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const body = req.body || {};
        const db = (0, tenant_context_1.getTenantDb)();
        // Load existing persisted settings so partial saves never drop statutory fields (fixes M-P1-02)
        const [existingRecord, defaultPayCalendar] = await Promise.all([
            db.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "payroll",
                    key: "payroll_config",
                },
            }),
            db.payCalendar && typeof db.payCalendar.findFirst === "function"
                ? db.payCalendar
                    .findFirst({
                    where: { tenantId },
                    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
                    select: { id: true, cutoffDay: true },
                })
                    .catch(() => null)
                : Promise.resolve(null),
        ]);
        const prev = (existingRecord?.valueJson && typeof existingRecord.valueJson === "object"
            ? existingRecord.valueJson
            : {});
        const resolveNum = (candidates, fallback) => {
            for (const c of candidates) {
                if (c !== undefined && c !== null && c !== "" && Number.isFinite(Number(c))) {
                    return Number(c);
                }
            }
            return fallback;
        };
        const rawCutoffDay = resolveNum([body.cutoffDay, prev.cutoffDay, defaultPayCalendar?.cutoffDay], 22);
        const unifiedCutoffDay = Math.max(1, Math.min(31, Math.round(rawCutoffDay)));
        const persistedUpdatedAt = new Date().toISOString();
        const configPayload = {
            ...prev,
            cutoffDay: unifiedCutoffDay,
            cutoffEndDay: resolveNum([body.cutoffEndDay, prev.cutoffEndDay], 30),
            payCycle: body.payCycle ?? prev.payCycle ?? "monthly",
            bankFormat: body.bankFormat ?? prev.bankFormat ?? "HDFC_CMS",
            voluntaryPfAllowed: body.voluntaryPfAllowed !== undefined
                ? Boolean(body.voluntaryPfAllowed)
                : prev.voluntaryPfAllowed !== false,
            defaultWorkState: body.defaultWorkState ?? prev.defaultWorkState ?? "TN",
            statutoryAutoDeduction: body.statutoryAutoDeduction !== undefined
                ? Boolean(body.statutoryAutoDeduction)
                : prev.statutoryAutoDeduction !== false,
            lwfEnabled: body.lwfEnabled !== undefined ? Boolean(body.lwfEnabled) : prev.lwfEnabled !== false,
            ptEnabled: body.ptEnabled !== undefined ? Boolean(body.ptEnabled) : prev.ptEnabled !== false,
            epfCeiling: resolveNum([body.epfCeiling, prev.epfCeiling], 15000),
            epfPercentage: resolveNum([body.epfPercentage, body.epfEmployeeRate, body.epfRate, prev.epfPercentage], 12),
            esiCeiling: resolveNum([body.esiCeiling, body.esiWageCeiling, prev.esiCeiling], 21000),
            esiEmployeePct: resolveNum([body.esiEmployeePct, body.esiEmployeeRate, body.esiEePct, prev.esiEmployeePct], 0.75),
            esiEmployerPct: resolveNum([body.esiEmployerPct, body.esiEmployerRate, body.esiErPct, prev.esiEmployerPct], 3.25),
            workingDays: resolveNum([body.workingDays, body.standardWorkingDays, prev.workingDays], 26),
            updatedAt: persistedUpdatedAt,
            updatedBy: actorId,
        };
        const setting = await db.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "payroll_config",
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "payroll",
                key: "payroll_config",
                valueType: "JSON",
                valueJson: configPayload,
                updatedBy: actorId,
            },
            update: {
                valueJson: configPayload,
                updatedBy: actorId,
            },
        });
        // M-P2-08: Synchronize default PayCalendar.cutoffDay so PayrollSettings & PayCalendar never drift
        if (defaultPayCalendar?.id && db.payCalendar && typeof db.payCalendar.update === "function") {
            await db.payCalendar
                .update({
                where: { id: defaultPayCalendar.id },
                data: { cutoffDay: unifiedCutoffDay },
            })
                .catch(() => null);
        }
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PAYROLL_SETTINGS_UPDATED",
            resourceType: "Setting",
            resourceId: setting.id,
            details: configPayload,
        });
        return res.json({
            success: true,
            message: "Payroll configuration persisted successfully to database",
            settings: configPayload,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /amendments/sources — List official statutory government sources monitored
 */
exports.hrPayrollRouter.get("/amendments/sources", async (_req, res) => {
    return res.json({
        sources: statutory_amendment_ingestion_service_1.StatutoryAmendmentIngestionService.getOfficialSources(),
    });
});
/**
 * POST /amendments/ingest — Ingest an official government gazette / circular amendment as DRAFT
 */
exports.hrPayrollRouter.post("/amendments/ingest", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const actorRole = req.user?.roles?.[0] || "hr_admin";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const result = await statutory_amendment_ingestion_service_1.StatutoryAmendmentIngestionService.ingestNotificationAsDraft(req.body, actorId, actorRole, tenantId);
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "STATUTORY_AMENDMENT_INGESTED",
            resourceType: "StatutoryRule",
            resourceId: result.draftRule.id,
            details: {
                notificationRef: req.body.notificationRef,
                ruleType: req.body.ruleType,
                stateCode: req.body.stateCode,
                diffSummary: result.diff,
            },
        });
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * POST /simulate — Interactive payroll calculation simulation with proposed or custom rules
 */
exports.hrPayrollRouter.post("/simulate", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const { monthlyGross = 50000, basicSalary = 25000, state = "TN", taxRegime = "new", isResident = true, pfEligible = true, esiEligible = true, ptEligible = true, lwfEligible = true, proposedRuleOverride, } = req.body;
        // Fetch baseline active statutory rules
        const activeRules = await statutory_rule_registry_service_1.StatutoryRuleRegistryService.listRules({
            publicationStatus: "published",
            tenantId,
        });
        const statutoryRules = [...activeRules];
        if (proposedRuleOverride && proposedRuleOverride.ruleType) {
            // Prepend proposed rule override to test against calculation engine
            statutoryRules.unshift({
                id: "SIM_PROPOSAL_" + Date.now(),
                ruleType: proposedRuleOverride.ruleType,
                stateCode: proposedRuleOverride.stateCode || "ALL",
                configJson: proposedRuleOverride.configJson,
                version: proposedRuleOverride.version || 99,
                effectiveFrom: new Date(),
                publicationStatus: "draft",
                isActive: true,
            });
        }
        const syntheticEmployee = {
            id: "SIM_EMP_001",
            employeeCode: "SIM001",
            firstName: "Simulation",
            lastName: "Subject",
            baseMonthlyCtc: Number(monthlyGross),
            state: state.toUpperCase(),
            taxRegime,
            isResident,
            pfEligible,
            esiEligible,
            ptEligible,
            lwfEligible,
        };
        const attendanceContext = {
            payableDays: 30,
            totalDays: 30,
            prorationFactor: 1.0,
            lopDays: 0,
        };
        const breakdown = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)(syntheticEmployee, attendanceContext, {
            statutoryRules: statutoryRules,
            periodMonth: 1,
            periodYear: 2026,
        });
        return res.json({
            simulation: {
                input: {
                    monthlyGross: Number(monthlyGross),
                    basicSalary: Number(basicSalary),
                    state: state.toUpperCase(),
                    taxRegime,
                },
                breakdown,
                statutoryManifest: breakdown.statutoryManifest,
                safetyNotice: "Simulation preview only. Release Gate is BLOCKED. Does not modify or publish live payslips.",
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /rules/draft — Create a tenant-specific draft rule override
 */
exports.hrPayrollRouter.post("/rules/draft", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const actorRole = req.user?.roles?.[0] || "hr_admin";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const draft = await statutory_rule_registry_service_1.StatutoryRuleRegistryService.createDraftRule(req.body, actorId, actorRole, tenantId);
        return res.status(201).json({ draft });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
/**
 * POST /rules/:id/submit — Submit a draft rule for compliance review
 */
exports.hrPayrollRouter.post("/rules/:id/submit", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "system";
        const actorRole = req.user?.roles?.[0] || "hr_admin";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const rule = await statutory_rule_registry_service_1.StatutoryRuleRegistryService.submitForReview(req.params.id, actorId, actorRole);
        return res.json({ rule });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
// =========================================================================
// FIX-071: CANONICAL SALARY COMPONENTS, STRUCTURES & LEAVE-PAYROLL IMPACT
// (Migrated from legacy /api/payroll and /api/payroll/suite; legacy routes preserved)
// =========================================================================
exports.hrPayrollRouter.get("/people/leave-payroll-impact", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const month = req.query.month ? Number(req.query.month) : undefined;
        const year = req.query.year ? Number(req.query.year) : undefined;
        const data = await paydesk_payroll_service_1.PaydeskPayrollService.getLeavePayrollImpact(tenantId, month, year);
        return res.json({ success: true, data });
    }
    catch (err) {
        const status = err?.status || err?.statusCode || 500;
        return res.status(status).json({
            success: false,
            error: err?.message || "Failed to load leave payroll impact.",
        });
    }
});
exports.hrPayrollRouter.get("/salary-components", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        await (0, payroll_routes_1.ensureSeedSalaryComponents)(tenantId);
        const pagination = (0, pagination_1.parsePaginationParams)(req, "sortOrder", 50);
        const where = { tenantId, isActive: true };
        const [total, components] = await Promise.all([
            db.salaryComponent.count({ where }),
            db.salaryComponent.findMany({
                where,
                orderBy: { sortOrder: "asc" },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(components, total, pagination));
        }
        return res.json(components);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch salary components." });
    }
});
exports.hrPayrollRouter.post("/salary-components", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, code, type, calculationType, defaultValue, formulaString, isTaxable, isStatutory, includeInPf, includeInEsi, roundOff, description, } = req.body;
        if (!name || !type) {
            return res.status(400).json({ error: "Name and type (earning/deduction) are required." });
        }
        const cleanCode = String(code || name.replace(/\s+/g, "_").toUpperCase()).trim();
        const created = await db.salaryComponent.create({
            data: {
                tenantId,
                name: String(name).trim(),
                code: cleanCode,
                type: type === "deduction" ? "deduction" : "earning",
                calculationType: calculationType || "percentage_of_ctc",
                defaultValue: Number(defaultValue || 0),
                formulaString: formulaString ? String(formulaString).trim() : null,
                isTaxable: isTaxable !== undefined ? Boolean(isTaxable) : true,
                isStatutory: Boolean(isStatutory),
                includeInPf: Boolean(includeInPf),
                includeInEsi: Boolean(includeInEsi),
                roundOff: roundOff || "nearest",
                description: description ? String(description).trim() : null,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create salary component." });
    }
});
exports.hrPayrollRouter.put("/salary-components/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryComponent.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary component not found." });
        const { name, code, type, calculationType, defaultValue, formulaString, isTaxable, isStatutory, includeInPf, includeInEsi, roundOff, description, isActive, } = req.body;
        const updated = await db.salaryComponent.update({
            where: { id: existing.id },
            data: {
                ...(name && { name: String(name).trim() }),
                ...(code && { code: String(code).trim().toUpperCase() }),
                ...(type && { type }),
                ...(calculationType && { calculationType }),
                ...(defaultValue !== undefined && { defaultValue: Number(defaultValue) }),
                ...(formulaString !== undefined && { formulaString }),
                ...(isTaxable !== undefined && { isTaxable: Boolean(isTaxable) }),
                ...(isStatutory !== undefined && { isStatutory: Boolean(isStatutory) }),
                ...(includeInPf !== undefined && { includeInPf: Boolean(includeInPf) }),
                ...(includeInEsi !== undefined && { includeInEsi: Boolean(includeInEsi) }),
                ...(roundOff && { roundOff }),
                ...(description !== undefined && { description }),
                ...(isActive !== undefined && { isActive: Boolean(isActive) }),
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update salary component." });
    }
});
exports.hrPayrollRouter.delete("/salary-components/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryComponent.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary component not found." });
        await db.salaryComponent.update({
            where: { id: existing.id },
            data: { isActive: false },
        });
        return res.json({ success: true, message: "Salary component deactivated." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to deactivate salary component." });
    }
});
exports.hrPayrollRouter.get("/salary-structures", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        await (0, payroll_routes_1.ensureSeedSalaryComponents)(tenantId);
        const pagination = (0, pagination_1.parsePaginationParams)(req, "createdAt", 50);
        const where = { tenantId };
        const [total, structures] = await Promise.all([
            db.salaryStructure.count({ where }),
            db.salaryStructure.findMany({
                where,
                include: {
                    items: {
                        include: { component: true },
                        orderBy: { sortOrder: "asc" },
                    },
                },
                orderBy: { createdAt: "asc" },
                ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
            }),
        ]);
        if (pagination.isPaginated) {
            return res.json((0, pagination_1.formatPaginatedResponse)(structures, total, pagination));
        }
        return res.json(structures);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch salary structures." });
    }
});
exports.hrPayrollRouter.post("/salary-structures/preview", async (req, res) => {
    try {
        const { ctcMonthly, ctcAnnual, items, state } = req.body;
        const monthlyCtc = Number(ctcMonthly || (ctcAnnual ? Number(ctcAnnual) / 12 : 50000));
        if (monthlyCtc <= 0 || Number.isNaN(monthlyCtc)) {
            return res.status(400).json({ error: "Valid monthly CTC is required for simulation." });
        }
        const structureComponents = Array.isArray(items)
            ? items.map((item) => ({
                code: item.code || item.componentCode || "CUSTOM",
                name: item.name || item.componentName || "Component",
                type: item.type || "earning",
                calculationType: item.calculationType || "percentage_of_ctc",
                value: Number(item.value || 0),
                formula: item.formula || null,
            }))
            : [];
        const breakdown = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({
            id: "preview-emp",
            employeeCode: "PREVIEW",
            firstName: "Structure",
            lastName: "Simulation",
            email: "simulation@masterhrms.local",
            state: state || "TN",
            baseMonthlyCtc: monthlyCtc,
            annualCtc: monthlyCtc * 12,
        }, {
            totalWorkingDays: 30,
            payableDays: 30,
            presentDays: 30,
            halfDays: 0,
            approvedLeaveDays: 0,
            lossOfPayDays: 0,
            prorationFactor: 1.0,
        }, { structureComponents });
        return res.json({
            monthlyCtc,
            annualCtc: monthlyCtc * 12,
            breakdown,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to preview salary structure." });
    }
});
exports.hrPayrollRouter.post("/salary-structures", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, description, isDefault, baseCalculationDays, items } = req.body;
        if (!name)
            return res.status(400).json({ error: "Structure name is required." });
        if (isDefault) {
            await db.salaryStructure.updateMany({
                where: { tenantId },
                data: { isDefault: false },
            });
        }
        const structure = await db.salaryStructure.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                isDefault: Boolean(isDefault),
                baseCalculationDays: Number(baseCalculationDays || 26),
                items: {
                    create: Array.isArray(items)
                        ? items.map((item, idx) => ({
                            componentId: item.componentId,
                            calculationType: item.calculationType || "percentage_of_ctc",
                            value: Number(item.value || 0),
                            formula: item.formula || null,
                            sortOrder: idx + 1,
                        }))
                        : [],
                },
            },
            include: {
                items: { include: { component: true } },
            },
        });
        return res.status(201).json(structure);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create salary structure." });
    }
});
exports.hrPayrollRouter.put("/salary-structures/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryStructure.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary structure not found." });
        const { name, description, isDefault, baseCalculationDays, items } = req.body;
        if (isDefault) {
            await db.salaryStructure.updateMany({
                where: { tenantId },
                data: { isDefault: false },
            });
        }
        if (Array.isArray(items)) {
            await db.salaryStructureItem.deleteMany({ where: { structureId: existing.id } });
        }
        const structure = await db.salaryStructure.update({
            where: { id: existing.id },
            data: {
                ...(name && { name: String(name).trim() }),
                ...(description !== undefined && { description }),
                ...(isDefault !== undefined && { isDefault: Boolean(isDefault) }),
                ...(baseCalculationDays && { baseCalculationDays: Number(baseCalculationDays) }),
                ...(Array.isArray(items) && {
                    items: {
                        create: items.map((item, idx) => ({
                            componentId: item.componentId,
                            calculationType: item.calculationType || "percentage_of_ctc",
                            value: Number(item.value || 0),
                            formula: item.formula || null,
                            sortOrder: idx + 1,
                        })),
                    },
                }),
            },
            include: {
                items: { include: { component: true } },
            },
        });
        return res.json(structure);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update salary structure." });
    }
});
exports.hrPayrollRouter.delete("/salary-structures/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required." });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.salaryStructure.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Salary structure not found." });
        await db.salaryStructure.delete({ where: { id: existing.id } });
        return res.json({ success: true, message: "Salary structure deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete salary structure." });
    }
});
