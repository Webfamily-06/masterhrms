"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaydeskPayrollService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../prisma");
const statutory_builder_common_1 = require("./statutory/builders/statutory-builder-common");
const payroll_engine_service_1 = require("./payroll-engine.service");
const fiscal_period_service_1 = require("./fiscal-period.service");
const financial_year_1 = require("../utils/financial-year");
const mail_delivery_service_1 = require("./email/mail-delivery.service");
const hr_payroll_routes_1 = require("../routes/hr-payroll.routes");
const db = prisma_1.rawPrisma || prisma_1.prisma;
const PAYROLL_APPROVER_ROLES = ["hr_admin", "super_admin"];
function round2(n) {
    const num = Number(n ?? 0);
    if (!Number.isFinite(num))
        return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
}
// Strictly valid Prisma PayrollStatus enum values for DB queries
const COMPLETED_DB_RUN_STATUSES = ["completed", "paid"];
function isPublishedOrCompletedRun(run) {
    if (!run)
        return false;
    if (run.isPublished === true)
        return true;
    const st = String(run.status || "").toLowerCase();
    const ap = String(run.approvalStatus || "").toLowerCase();
    return (["completed", "closed", "disbursed", "paid"].includes(st) ||
        ["closed", "disbursed", "paid", "outputs_generated", "finalized"].includes(ap));
}
/**
 * Normalizes statutory employee deductions and employer statutory contributions
 * across both breakdown shapes:
 *  - payroll-engine.service.ts: `bd.deductions` (object) + `bd.employerContributions`
 *  - hr-payroll.routes.ts:      `bd.deductions` (array)  + `bd.employerStatutory`
 */
function extractPayslipStatutory(bdRaw) {
    const bd = bdRaw && typeof bdRaw === "object" ? bdRaw : {};
    const deds = bd.deductions;
    const dedList = Array.isArray(deds) ? deds : [];
    const dedObj = !Array.isArray(deds) && deds && typeof deds === "object" ? deds : {};
    const sumDedMatch = (codes, keywords) => dedList
        .filter((d) => {
        const c = String(d?.code || "").toUpperCase();
        const n = String(d?.name || "").toLowerCase();
        return codes.includes(c) || keywords.some((kw) => n.includes(kw));
    })
        .reduce((s, d) => s + Number(d?.amount || 0), 0);
    const empContrib = bd.employerContributions && typeof bd.employerContributions === "object" ? bd.employerContributions : {};
    const empStat = bd.employerStatutory && typeof bd.employerStatutory === "object" ? bd.employerStatutory : {};
    const eePf = round2(Number(dedObj.providentFund ??
        empStat.epfEmployee ??
        sumDedMatch(["PF", "EPF", "PF_EE", "VPF"], ["provident fund", "epf"])));
    const eeEsi = round2(Number(dedObj.esi ??
        empStat.esicEmployee ??
        sumDedMatch(["ESI", "ESIC", "ESI_EE"], ["state insurance", "esic", "esi"])));
    const eePt = round2(Number(dedObj.professionalTax ??
        empStat.professionalTax ??
        sumDedMatch(["PT", "PROF_TAX"], ["professional tax"])));
    const eeTds = round2(Number(dedObj.tds ??
        empStat.incomeTax ??
        sumDedMatch(["TDS", "IT"], ["income tax", "tds"])));
    const eeLwf = round2(Number(dedObj.lwf ?? empStat.lwfEmployee ?? sumDedMatch(["LWF"], ["labour welfare", "lwf"])));
    const empEpfFromContrib = Number(empContrib.epf || 0) +
        Number(empContrib.eps || 0) +
        Number(empContrib.edli || 0) +
        Number(empContrib.adminCharges || 0);
    const empEpfFromStat = Number(empStat.epfEmployer || 0) +
        Number(empStat.edliCharges || 0) +
        Number(empStat.pfAdminCharges || 0);
    const empEpf = round2(empEpfFromContrib > 0 ? empEpfFromContrib : empEpfFromStat);
    const empEsiFromContrib = Number(empContrib.esiEmployer || 0);
    const empEsiFromStat = Number(empStat.esicEmployer || 0);
    const empEsi = round2(empEsiFromContrib > 0 ? empEsiFromContrib : empEsiFromStat);
    const empLwf = round2(Number(empContrib.lwfEmployer || empStat.lwfEmployer || 0));
    const explicitEmployerTotal = Number(empContrib.totalEmployerCost || 0);
    const computedEmployerTotal = round2(empEpf + empEsi + empLwf);
    const employerTotal = round2(computedEmployerTotal > 0 ? computedEmployerTotal : explicitEmployerTotal);
    return {
        eePf,
        eeEsi,
        eePt,
        eeTds,
        eeLwf,
        empEpf,
        empEsi,
        empLwf,
        employerTotal,
        totalStatutory: round2(eePf + eeEsi + eePt + eeTds + eeLwf + employerTotal),
    };
}
function maskAccountNumber(raw) {
    if (!raw)
        return "••••";
    const clean = String(raw).replace(/\s+/g, "");
    if (clean.length <= 4)
        return `••••${clean}`;
    return `••••••${clean.slice(-4)}`;
}
function parseTimeToMinutes(hhmm) {
    const [h, m] = String(hhmm || "00:00").split(":").map((v) => Number(v) || 0);
    return h * 60 + m;
}
function shiftMatchesWindow(shiftStart, shiftEnd, shiftWindow) {
    const w = String(shiftWindow || "night").toLowerCase();
    const startMin = parseTimeToMinutes(shiftStart);
    const endMin = parseTimeToMinutes(shiftEnd);
    if (w === "night") {
        return startMin >= 20 * 60 || endMin <= 7 * 60 || endMin < startMin;
    }
    if (w === "evening") {
        return startMin >= 14 * 60 && startMin < 21 * 60;
    }
    return true;
}
function adjustForWeekendAndHoliday(date, holidayDates, rule) {
    const d = new Date(date.getTime());
    const step = rule === "next_business_day" ? 1 : -1;
    for (let guard = 0; guard < 10; guard++) {
        const dow = d.getUTCDay();
        const iso = d.toISOString().slice(0, 10);
        if (dow !== 0 && dow !== 6 && !holidayDates.has(iso)) {
            return d;
        }
        d.setUTCDate(d.getUTCDate() + step);
    }
    return d;
}
function getPreviousPeriod(month, year) {
    if (month === 1)
        return { month: 12, year: year - 1 };
    return { month: month - 1, year };
}
function getFyMonthsForYear(fy) {
    const match = /^(\d{4})-(\d{2,4})$/.exec(fy);
    const startYear = match ? Number(match[1]) : new Date().getUTCFullYear();
    const months = [];
    for (let m = 4; m <= 12; m++)
        months.push({ month: m, year: startYear });
    for (let m = 1; m <= 3; m++)
        months.push({ month: m, year: startYear + 1 });
    return months;
}
const DEFAULT_GL_MAPPINGS = [
    { componentKey: "GROSS_SALARY", componentLabel: "Salaries & Wages Expense", glAccountCode: "5010", glAccountName: "Employee Salaries & Wages", entryType: "debit", splitByCostCenter: true },
    { componentKey: "OVERTIME", componentLabel: "Overtime Expense", glAccountCode: "5015", glAccountName: "Overtime & Extra Hours Expense", entryType: "debit", splitByCostCenter: true },
    { componentKey: "SHIFT_ALLOWANCE", componentLabel: "Shift Allowance Expense", glAccountCode: "5020", glAccountName: "Shift & Night Allowance Expense", entryType: "debit", splitByCostCenter: true },
    { componentKey: "EMPLOYER_STATUTORY", componentLabel: "Employer Statutory Expense (EPF/ESI)", glAccountCode: "5030", glAccountName: "Employer Payroll Taxes & Statutory", entryType: "debit", splitByCostCenter: true },
    { componentKey: "REIMBURSEMENTS", componentLabel: "Employee Reimbursements", glAccountCode: "5040", glAccountName: "Staff Reimbursements", entryType: "debit", splitByCostCenter: true },
    { componentKey: "NET_SALARIES_PAYABLE", componentLabel: "Net Salaries Payable", glAccountCode: "2010", glAccountName: "Net Salaries Payable (Bank Clearing)", entryType: "credit", splitByCostCenter: false },
    { componentKey: "EPF_PAYABLE", componentLabel: "EPF Payable (Employee + Employer)", glAccountCode: "2031", glAccountName: "EPF Statutory Payable", entryType: "credit", splitByCostCenter: false },
    { componentKey: "ESI_PAYABLE", componentLabel: "ESI Payable (Employee + Employer)", glAccountCode: "2032", glAccountName: "ESI Statutory Payable", entryType: "credit", splitByCostCenter: false },
    { componentKey: "TDS_PAYABLE", componentLabel: "Income Tax TDS Payable", glAccountCode: "2033", glAccountName: "Salary TDS Withholding Payable", entryType: "credit", splitByCostCenter: false },
    { componentKey: "PT_LWF_PAYABLE", componentLabel: "Professional Tax & LWF Payable", glAccountCode: "2034", glAccountName: "Professional Tax & LWF Payable", entryType: "credit", splitByCostCenter: false },
    { componentKey: "LOAN_ADVANCE_RECOVERY", componentLabel: "Loan & EWA Advance Recovery", glAccountCode: "1120", glAccountName: "Employee Loans & Salary Advances", entryType: "credit", splitByCostCenter: false },
    { componentKey: "OTHER_DEDUCTIONS", componentLabel: "Other Payroll Deductions Payable", glAccountCode: "2039", glAccountName: "Other Payroll Deductions Payable", entryType: "credit", splitByCostCenter: false },
];
const QUICK_SEARCH_ACTIONS = [
    { id: "act-home", title: "Payroll Command Center", subtitle: "Overview, pay day countdown & readiness", href: "/hr/payroll/dashboard", category: "actions", keywords: ["home", "dashboard", "payroll", "overview"] },
    { id: "act-run", title: "Run Monthly Payroll", subtitle: "Calculate, review variance & approve cycle", href: "/hr/payroll/runs", category: "actions", keywords: ["run", "payroll", "cycle", "calculate"] },
    { id: "act-variable", title: "Variable Pay & Inputs", subtitle: "Import bonuses, commissions, deductions", href: "/hr/payroll/variable-inputs", category: "actions", keywords: ["bonus", "variable", "commission", "import", "csv"] },
    { id: "act-autopilot", title: "Payroll Autopilot", subtitle: "Automated pre-run checks & scheduling", href: "/hr/payroll/autopilot", category: "actions", keywords: ["autopilot", "automation", "checks"] },
    { id: "act-calendar", title: "Pay Calendar", subtitle: "12-month cut-off, approval & pay dates", href: "/hr/payroll/calendar", category: "actions", keywords: ["calendar", "schedule", "payday", "cutoff"] },
    { id: "act-disbursement", title: "Bulk Bank Disbursement", subtitle: "Smart payout routing & live UTR tracking", href: "/hr/payroll/disbursements", category: "actions", keywords: ["bank", "payout", "disbursement", "neft", "imps", "utr"] },
    { id: "act-contractors", title: "Contractor Payments", subtitle: "194J / 194C withholding & batch payout", href: "/hr/payroll/contractors", category: "actions", keywords: ["contractor", "vendor", "194j", "194c", "tds"] },
    { id: "act-payslips", title: "Payslips & Templates", subtitle: "Dispatch, delivery tracking & branding", href: "/hr/payroll/payslips", category: "actions", keywords: ["payslip", "template", "email", "delivery"] },
    { id: "act-fnf", title: "Final Pay (F&F) Settlement", subtitle: "Proration, gratuity, leave encashment", href: "/hr/payroll/final-pay", category: "actions", keywords: ["fnf", "final", "exit", "gratuity", "settlement"] },
    { id: "act-shift-rules", title: "Shift Allowance Rules", subtitle: "Night, evening & weekend shift premiums", href: "/hr/payroll/components/shift-rules", category: "actions", keywords: ["shift", "night", "allowance", "rule"] },
    { id: "act-treasury", title: "Treasury & Liquidity", subtitle: "Corporate bank balances & top-up transfers", href: "/hr/payroll/bank-accounts", category: "actions", keywords: ["treasury", "liquidity", "bank", "topup", "funding"] },
    { id: "act-gl", title: "Accounting & GL Sync", subtitle: "Cost center allocation & double-entry posting", href: "/hr/payroll/accounting-sync", category: "actions", keywords: ["gl", "accounting", "journal", "ledger", "cost center"] },
    { id: "act-simulator", title: "Batch What-If Simulator", subtitle: "Model raises, hiring & overtime caps", href: "/hr/payroll/simulator", category: "actions", keywords: ["simulator", "what-if", "raise", "budget", "forecast"] },
    { id: "act-guardrails", title: "Approval Guardrails", subtitle: "Dual-approval thresholds & security controls", href: "/hr/payroll/approvals", category: "actions", keywords: ["guardrails", "security", "approval", "2fa"] },
];
class PaydeskPayrollService {
    // =========================================================================
    // 0. HELPER: Resolve Payroll Run ("latest" or explicit id)
    // =========================================================================
    static async resolveRun(tenantId, runId) {
        if (runId && runId !== "latest" && runId !== "current") {
            return db.payrollRun.findFirst({ where: { id: runId, tenantId } });
        }
        return db.payrollRun.findFirst({
            where: { tenantId },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
        });
    }
    // =========================================================================
    // 1. GLOBAL SEARCH
    // =========================================================================
    static async globalSearch(tenantId, queryRaw, categoryRaw) {
        const q = String(queryRaw || "").trim();
        const qLower = q.toLowerCase();
        const category = String(categoryRaw || "all").toLowerCase();
        const wants = (c) => category === "all" ||
            category === c ||
            (c === "employees" && category === "people");
        const [employees, runs, payslips, loans, expenses, contractors, tasks] = await Promise.all([
            wants("employees")
                ? db.employee.findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                OR: [
                                    { firstName: { contains: q, mode: "insensitive" } },
                                    { lastName: { contains: q, mode: "insensitive" } },
                                    { employeeCode: { contains: q, mode: "insensitive" } },
                                    { email: { contains: q, mode: "insensitive" } },
                                    { position: { contains: q, mode: "insensitive" } },
                                ],
                            }
                            : {}),
                    },
                    select: {
                        id: true,
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        position: true,
                        status: true,
                        department: { select: { name: true } },
                    },
                    take: 8,
                    orderBy: { firstName: "asc" },
                })
                : [],
            wants("runs")
                ? db.payrollRun.findMany({
                    where: { tenantId },
                    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
                    take: 24,
                })
                : [],
            wants("payslips")
                ? db.payslip.findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                employee: {
                                    OR: [
                                        { firstName: { contains: q, mode: "insensitive" } },
                                        { lastName: { contains: q, mode: "insensitive" } },
                                        { employeeCode: { contains: q, mode: "insensitive" } },
                                    ],
                                },
                            }
                            : {}),
                    },
                    include: {
                        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 8,
                })
                : [],
            wants("loans")
                ? db.employeeLoan.findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                OR: [
                                    { loanType: { contains: q, mode: "insensitive" } },
                                    { reason: { contains: q, mode: "insensitive" } },
                                    {
                                        employee: {
                                            OR: [
                                                { firstName: { contains: q, mode: "insensitive" } },
                                                { lastName: { contains: q, mode: "insensitive" } },
                                                { employeeCode: { contains: q, mode: "insensitive" } },
                                            ],
                                        },
                                    },
                                ],
                            }
                            : {}),
                    },
                    include: {
                        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 6,
                })
                : [],
            wants("expenses")
                ? db.expenseClaim.findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                OR: [
                                    { claimCode: { contains: q, mode: "insensitive" } },
                                    { title: { contains: q, mode: "insensitive" } },
                                    { merchant: { contains: q, mode: "insensitive" } },
                                ],
                            }
                            : {}),
                    },
                    include: {
                        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 6,
                })
                : [],
            wants("contractors")
                ? db.contractorProfile.findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                OR: [
                                    { name: { contains: q, mode: "insensitive" } },
                                    { serviceCategory: { contains: q, mode: "insensitive" } },
                                    { email: { contains: q, mode: "insensitive" } },
                                    { taxId: { contains: q, mode: "insensitive" } },
                                ],
                            }
                            : {}),
                    },
                    orderBy: { createdAt: "desc" },
                    take: 6,
                })
                : [],
            wants("tasks") && typeof db.workspaceTodo?.findMany === "function"
                ? db.workspaceTodo
                    .findMany({
                    where: {
                        tenantId,
                        ...(q
                            ? {
                                OR: [
                                    { title: { contains: q, mode: "insensitive" } },
                                    { tag: { contains: q, mode: "insensitive" } },
                                ],
                            }
                            : {}),
                    },
                    orderBy: { updatedAt: "desc" },
                    take: 8,
                })
                    .catch(() => [])
                : [],
        ]);
        const filteredRuns = runs
            .filter((r) => {
            if (!qLower)
                return true;
            const label = `${String(r.periodMonth).padStart(2, "0")}/${r.periodYear} ${r.runType || "regular"} ${r.status} ${r.approvalStatus} ${r.notes || ""}`.toLowerCase();
            return label.includes(qLower);
        })
            .slice(0, 6);
        const actions = wants("actions")
            ? QUICK_SEARCH_ACTIONS.filter((a) => {
                if (!qLower)
                    return true;
                return (a.title.toLowerCase().includes(qLower) ||
                    a.subtitle.toLowerCase().includes(qLower) ||
                    a.keywords.some((k) => k.includes(qLower)));
            }).slice(0, 8)
            : [];
        return {
            query: q,
            category,
            employees: employees.map((e) => ({
                id: e.id,
                title: `${e.firstName} ${e.lastName}`.trim(),
                subtitle: `${e.employeeCode} · ${e.position || e.department?.name || e.email}`,
                status: e.status,
                href: `/hr/payroll/employee-salaries?employeeId=${e.id}`,
            })),
            runs: filteredRuns.map((r) => ({
                id: r.id,
                title: `Payroll ${String(r.periodMonth).padStart(2, "0")}/${r.periodYear}`,
                subtitle: `${r.runType || "regular"} · ${r.employeeCount} employees · Net ${round2(r.totalNet)}`,
                status: r.approvalStatus || r.status,
                href: `/hr/payroll/runs/${r.id}`,
            })),
            payslips: payslips.map((p) => ({
                id: p.id,
                title: `${p.employee?.firstName || ""} ${p.employee?.lastName || ""}`.trim() || p.employeeId,
                subtitle: `Payslip ${String(p.periodMonth).padStart(2, "0")}/${p.periodYear} · Net ${round2(p.netSalary)}`,
                status: p.deliveryStatus || p.status,
                href: `/hr/payroll/payslips?payslipId=${p.id}`,
            })),
            loans: loans.map((l) => ({
                id: l.id,
                title: `${l.loanType} Loan · ${l.employee?.firstName || ""} ${l.employee?.lastName || ""}`.trim(),
                subtitle: `Outstanding ${round2(l.outstandingBalance)} · EMI ${round2(l.monthlyEmi)}`,
                status: l.status,
                href: `/hr/payroll/reimbursements-loans?tab=loans`,
            })),
            expenses: expenses.map((ex) => ({
                id: ex.id,
                title: `${ex.claimCode} · ${ex.title}`,
                subtitle: `${ex.merchant} · ${round2(ex.amount)}`,
                status: ex.status,
                href: `/hr/payroll/reimbursements-loans?tab=reimbursements`,
            })),
            contractors: contractors.map((c) => ({
                id: c.id,
                title: c.name,
                subtitle: `${c.serviceCategory} · ${c.withholdingSection} (${c.withholdingRatePct}%)`,
                status: c.status,
                href: `/hr/payroll/contractors`,
            })),
            tasks: tasks.map((t) => ({
                id: t.id,
                title: t.title,
                subtitle: `${String(t.tag || "internal").toUpperCase()} · ${String(t.priority || "medium").toUpperCase()}${t.dueDate ? ` · Due ${new Date(t.dueDate).toISOString().slice(0, 10)}` : ""}`,
                status: t.completed ? "completed" : "open",
                tag: t.tag || "internal",
                dueDate: t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : null,
                href: `/me/todo?taskId=${t.id}`,
            })),
            actions,
            totalCount: employees.length +
                filteredRuns.length +
                payslips.length +
                loans.length +
                expenses.length +
                contractors.length +
                tasks.length +
                actions.length,
        };
    }
    // =========================================================================
    // 2. COMPANY SETUP CHECKLIST
    // =========================================================================
    static async getOnboardingChecklist(tenantId) {
        const [tenant, companyProfile, calendarCount, employeeCount, bankReadyEmployees, bankAccountCount, componentCount, approverRolesCount, savedSetting,] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, currency: true } }),
            db.companyProfile.findUnique({ where: { tenantId } }),
            db.payCalendar.count({ where: { tenantId } }),
            db.employee.count({ where: { tenantId, status: "active" } }),
            db.employee.count({ where: { tenantId, status: "active", bankAccount: { not: null } } }),
            db.companyBankAccount.count({ where: { tenantId, status: "connected" } }),
            db.salaryComponent.count({ where: { tenantId, isActive: true } }),
            db.userRole.count({ where: { tenantId, role: { in: [...PAYROLL_APPROVER_ROLES] } } }),
            db.setting.findFirst({
                where: { scope: "TENANT", scopeId: tenantId, key: "paydesk.onboarding_checklist" },
            }),
        ]);
        const overrides = savedSetting?.valueJson && typeof savedSetting.valueJson === "object"
            ? savedSetting.valueJson
            : {};
        const step1Done = Boolean(overrides.companyDetailsDone ??
            (companyProfile?.legalName && (companyProfile?.pan || companyProfile?.tan)));
        const step2Done = Boolean(overrides.payScheduleDone ?? calendarCount > 0);
        const step3Done = Boolean(overrides.employeesImportedDone ?? employeeCount > 0);
        const step4Done = Boolean(overrides.corporateBankDone ?? bankAccountCount > 0);
        const step5Done = Boolean(overrides.salaryComponentsDone ?? componentCount > 0);
        const step6Done = Boolean(overrides.approversInvitedDone ?? approverRolesCount >= 2);
        const steps = [
            {
                key: "company_details",
                title: "Company details & tax IDs",
                description: companyProfile?.legalName
                    ? `${companyProfile.legalName}${companyProfile.pan ? ` · PAN ${companyProfile.pan}` : ""}`
                    : "Add legal entity name, PAN, TAN, and PF/ESI registrations.",
                completed: step1Done,
                href: "/hr/payroll/settings",
            },
            {
                key: "pay_schedule",
                title: "Configure pay schedule",
                description: calendarCount > 0
                    ? `${calendarCount} pay calendar${calendarCount > 1 ? "s" : ""} configured`
                    : "Set monthly pay day, attendance cut-off, and holiday shift rule.",
                completed: step2Done,
                href: "/hr/payroll/calendar",
            },
            {
                key: "employees_imported",
                title: "Import employees & bank details",
                description: employeeCount > 0
                    ? `${employeeCount} active employees (${bankReadyEmployees} bank-verified)`
                    : "Add employees with CTC, tax regime, and bank accounts.",
                completed: step3Done,
                href: "/hr/payroll/employee-salaries",
            },
            {
                key: "corporate_bank",
                title: "Connect corporate payroll bank",
                description: bankAccountCount > 0
                    ? `${bankAccountCount} corporate account${bankAccountCount > 1 ? "s" : ""} connected`
                    : "Link funding account for bulk payouts and liquidity checks.",
                completed: step4Done,
                href: "/hr/payroll/bank-accounts",
            },
            {
                key: "salary_components",
                title: "Configure salary components & GL",
                description: componentCount > 0
                    ? `${componentCount} active earning & deduction components`
                    : "Verify Basic, HRA, PF, ESI, PT, and custom allowances.",
                completed: step5Done,
                href: "/hr/payroll/components",
            },
            {
                key: "approvers_invited",
                title: "Invite payroll approvers & guardrails",
                description: approverRolesCount >= 2
                    ? `${approverRolesCount} HR/Finance approvers configured`
                    : "Invite a Finance approver to enforce separation of duties.",
                completed: step6Done,
                href: "/hr/payroll/approvals",
            },
        ];
        const completedCount = steps.filter((s) => s.completed).length;
        return {
            tenantName: tenant?.name || companyProfile?.legalName || "Workspace",
            currency: tenant?.currency || "INR",
            completedCount,
            totalSteps: steps.length,
            progressPct: Math.round((completedCount / steps.length) * 100),
            dismissed: Boolean(overrides.dismissed),
            steps,
        };
    }
    static async updateOnboardingChecklist(tenantId, userId, patch) {
        const existing = await db.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: "paydesk.onboarding_checklist" },
        });
        const merged = {
            ...(existing?.valueJson && typeof existing.valueJson === "object" ? existing.valueJson : {}),
            ...patch,
            updatedAt: new Date().toISOString(),
        };
        if (existing) {
            await db.setting.update({
                where: { id: existing.id },
                data: { valueJson: merged, updatedBy: userId, version: { increment: 1 } },
            });
        }
        else {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "paydesk",
                    key: "paydesk.onboarding_checklist",
                    valueJson: merged,
                    valueType: "json",
                    updatedBy: userId,
                },
            });
        }
        return this.getOnboardingChecklist(tenantId);
    }
    // =========================================================================
    // 3. PAYDESK HOME (01 Home)
    // =========================================================================
    static async getPaydeskHome(tenantId, monthParam, yearParam) {
        const now = new Date();
        const targetMonth = monthParam || now.getUTCMonth() + 1;
        const targetYear = yearParam || now.getUTCFullYear();
        const periodStart = new Date(Date.UTC(targetYear, targetMonth - 1, 1));
        const periodEnd = new Date(Date.UTC(targetYear, targetMonth, 0, 23, 59, 59));
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400_000);
        const [tenant, activeRun, defaultCalendar, autopilotConfig, recentAutopilotLogs, activeEmployees, attendanceRows, overtimeRows, pendingVariables, pendingClaims, pendingProposals, recentJoiners, bankAccounts, deptBudgets, departments,] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId }, select: { name: true, currency: true, timezone: true } }),
            db.payrollRun.findFirst({
                where: { tenantId, periodMonth: targetMonth, periodYear: targetYear },
                include: { payslips: { select: { grossSalary: true, deductions: true, netSalary: true, breakdown: true, employeeId: true } } },
                orderBy: { createdAt: "desc" },
            }).then((r) => r ||
                db.payrollRun.findFirst({
                    where: { tenantId },
                    include: { payslips: { select: { grossSalary: true, deductions: true, netSalary: true, breakdown: true, employeeId: true } } },
                    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
                })),
            db.payCalendar.findFirst({ where: { tenantId, isDefault: true } }).then((c) => c || db.payCalendar.findFirst({ where: { tenantId }, orderBy: { createdAt: "asc" } })),
            db.payrollAutopilotConfig.findUnique({ where: { tenantId } }),
            db.payrollAutopilotRunLog.findMany({
                where: { tenantId },
                orderBy: { executedAt: "desc" },
                take: 6,
            }),
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    employeeCode: true,
                    salary: true,
                    bankAccount: true,
                    bankIfsc: true,
                    pan: true,
                    departmentId: true,
                    joinedAt: true,
                },
            }),
            db.attendance.findMany({
                where: { tenantId, date: { gte: periodStart, lte: periodEnd } },
                select: { date: true, overtimeMinutes: true, status: true },
            }),
            db.overtimeRequest.findMany({
                where: { tenantId, overtimeDate: { gte: periodStart, lte: periodEnd } },
                select: { overtimeDate: true, hoursRequested: true, status: true },
            }),
            db.payrollVariableInput.findMany({
                where: { tenantId, periodMonth: targetMonth, periodYear: targetYear },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            db.expenseClaim.findMany({
                where: { tenantId, status: { in: ["pending", "manager_approved", "finance_approved"] }, payrollRunId: null },
                select: { id: true, title: true, amount: true, status: true, employeeId: true },
                take: 20,
            }),
            db.compensationProposal.findMany({
                where: { tenantId, status: { in: ["submitted", "hr_approved", "pending"] } },
                select: { id: true, employeeId: true, proposedHikePct: true, lumpSumBonus: true, status: true },
                take: 20,
            }),
            db.employee.findMany({
                where: { tenantId, status: "active", joinedAt: { gte: thirtyDaysAgo } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, joinedAt: true, salary: true },
                take: 10,
            }),
            db.companyBankAccount.findMany({ where: { tenantId, status: "connected" } }),
            db.departmentCompBudget.findMany({ where: { tenantId }, take: 20 }),
            db.department.findMany({ where: { tenantId }, select: { id: true, name: true } }),
        ]);
        // Pay day countdown
        const payDay = defaultCalendar?.payDay || 28;
        const cutoffDay = defaultCalendar?.cutoffDay || 22;
        const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
        const payDate = new Date(Date.UTC(targetYear, targetMonth - 1, Math.min(payDay, maxDay)));
        if (payDate.getTime() < now.getTime() - 86400_000 && !monthParam) {
            const nextMax = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
            payDate.setUTCMonth(payDate.getUTCMonth() + 1);
            payDate.setUTCDate(Math.min(payDay, nextMax));
        }
        const daysUntilPayday = Math.max(0, Math.ceil((payDate.getTime() - now.getTime()) / 86400_000));
        // Overtime weekday heatmap (Mon..Sun)
        const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        const otByDay = weekdays.map((label) => ({ day: label, hours: 0, requests: 0 }));
        for (const a of attendanceRows) {
            const mins = Number(a.overtimeMinutes || 0);
            if (mins > 0) {
                const idx = (new Date(a.date).getUTCDay() + 6) % 7;
                otByDay[idx].hours = round2(otByDay[idx].hours + mins / 60);
                otByDay[idx].requests += 1;
            }
        }
        for (const ot of overtimeRows) {
            const hrs = Number(ot.hoursRequested || 0);
            if (hrs > 0) {
                const idx = (new Date(ot.overtimeDate).getUTCDay() + 6) % 7;
                otByDay[idx].hours = round2(otByDay[idx].hours + hrs);
                otByDay[idx].requests += 1;
            }
        }
        // Statutory due breakdown from active/latest run
        let epfDue = 0;
        let esiDue = 0;
        let ptDue = 0;
        let tdsDue = 0;
        let lwfDue = 0;
        for (const slip of activeRun?.payslips || []) {
            const st = extractPayslipStatutory(slip.breakdown);
            epfDue += st.eePf + st.empEpf;
            esiDue += st.eeEsi + st.empEsi;
            ptDue += st.eePt;
            tdsDue += st.eeTds;
            lwfDue += st.eeLwf + st.empLwf;
        }
        const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
        const nextMonthYear = targetMonth === 12 ? targetYear + 1 : targetYear;
        const statutoryDueBreakdown = [
            { code: "TDS", label: "Income Tax TDS (Sec 392)", amount: round2(tdsDue), dueDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 7)).toISOString().slice(0, 10), status: tdsDue > 0 ? "upcoming" : "clear" },
            { code: "EPF", label: "Provident Fund (EPF + EPS)", amount: round2(epfDue), dueDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 15)).toISOString().slice(0, 10), status: epfDue > 0 ? "upcoming" : "clear" },
            { code: "ESI", label: "ESIC Contribution", amount: round2(esiDue), dueDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 15)).toISOString().slice(0, 10), status: esiDue > 0 ? "upcoming" : "clear" },
            { code: "PT", label: "State Professional Tax", amount: round2(ptDue), dueDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 20)).toISOString().slice(0, 10), status: ptDue > 0 ? "upcoming" : "clear" },
            { code: "LWF", label: "Labour Welfare Fund", amount: round2(lwfDue), dueDate: new Date(Date.UTC(nextMonthYear, nextMonth - 1, 28)).toISOString().slice(0, 10), status: lwfDue > 0 ? "upcoming" : "clear" },
        ];
        // Readiness metrics
        const bankMissingCount = activeEmployees.filter((e) => !e.bankAccount || !e.bankIfsc).length;
        const panMissingCount = activeEmployees.filter((e) => !e.pan).length;
        const flaggedVariablesCount = pendingVariables.filter((v) => v.status === "flagged").length;
        const totalTreasuryBalance = round2(bankAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0));
        const estimatedMonthlyPayroll = activeRun
            ? round2(activeRun.totalNet)
            : round2(activeEmployees.reduce((sum, e) => sum + Number(e.salary || 0) * 0.82, 0));
        const readinessChecks = [
            { key: "employees", label: "Eligible headcount resolved", ok: activeEmployees.length > 0, detail: `${activeEmployees.length} active employees` },
            { key: "banks", label: "Employee bank details verified", ok: bankMissingCount === 0, detail: bankMissingCount === 0 ? "All accounts ready" : `${bankMissingCount} missing bank/IFSC` },
            { key: "variables", label: "Variable inputs validated", ok: flaggedVariablesCount === 0, detail: flaggedVariablesCount === 0 ? `${pendingVariables.length} items clean` : `${flaggedVariablesCount} flagged items` },
            { key: "funding", label: "Treasury funding available", ok: estimatedMonthlyPayroll <= 0 || (bankAccounts.length > 0 && totalTreasuryBalance >= estimatedMonthlyPayroll), detail: bankAccounts.length === 0 ? "No corporate funding account connected" : `Balance ${totalTreasuryBalance.toLocaleString("en-IN")}` },
        ];
        const readinessScore = Math.round((readinessChecks.filter((c) => c.ok).length / readinessChecks.length) * 100);
        // Department bonus budget utilization
        const deptNameMap = new Map(departments.map((d) => [d.id, d.name]));
        const empDeptMap = new Map(activeEmployees.map((e) => [e.id, e.departmentId || "unassigned"]));
        const bonusByDept = new Map();
        for (const v of pendingVariables) {
            if (v.inputType === "bonus" || v.inputType === "commission") {
                const dId = empDeptMap.get(v.employeeId) || "unassigned";
                bonusByDept.set(dId, round2((bonusByDept.get(dId) || 0) + Number(v.amount || 0)));
            }
        }
        const departmentBudgetUtilization = deptBudgets.length > 0
            ? deptBudgets.map((b) => {
                const allocated = round2(b.allocatedBudgetAmount);
                const utilized = round2(Number(b.utilizedAmount || 0) + (bonusByDept.get(b.departmentId || "") || 0));
                return {
                    departmentId: b.departmentId,
                    departmentName: b.departmentName || deptNameMap.get(b.departmentId) || "General",
                    allocated,
                    utilized,
                    utilizationPct: allocated > 0 ? round2((utilized / allocated) * 100) : 0,
                };
            })
            : departments.slice(0, 8).map((d) => {
                const deptPayroll = activeEmployees
                    .filter((e) => e.departmentId === d.id)
                    .reduce((s, e) => s + Number(e.salary || 0), 0);
                const allocated = round2(deptPayroll * 0.15);
                const utilized = bonusByDept.get(d.id) || 0;
                return {
                    departmentId: d.id,
                    departmentName: d.name,
                    allocated,
                    utilized,
                    utilizationPct: allocated > 0 ? round2((utilized / allocated) * 100) : 0,
                };
            });
        return {
            period: {
                month: targetMonth,
                year: targetYear,
                payDay,
                cutoffDay,
                payDate: payDate.toISOString().slice(0, 10),
                daysUntilPayday,
            },
            currency: tenant?.currency || defaultCalendar?.currencyCode || "INR",
            activeRun: activeRun
                ? {
                    id: activeRun.id,
                    periodMonth: activeRun.periodMonth,
                    periodYear: activeRun.periodYear,
                    runType: activeRun.runType || "regular",
                    status: activeRun.status,
                    approvalStatus: activeRun.approvalStatus,
                    employeeCount: activeRun.employeeCount,
                    totalGross: round2(activeRun.totalAmount),
                    totalDeductions: round2(activeRun.totalDeductions),
                    totalNet: round2(activeRun.totalNet),
                    isPublished: activeRun.isPublished,
                }
                : null,
            readiness: {
                score: readinessScore,
                bankMissingCount,
                panMissingCount,
                flaggedVariablesCount,
                checks: readinessChecks,
            },
            overtimeHeatmap: otByDay,
            statutoryDue: {
                totalDue: round2(epfDue + esiDue + ptDue + tdsDue + lwfDue),
                items: statutoryDueBreakdown,
            },
            pendingPayChanges: {
                bonusesAndVariables: pendingVariables.length,
                bonusesTotalAmount: round2(pendingVariables.reduce((s, v) => s + Number(v.amount || 0), 0)),
                salaryRevisions: pendingProposals.length,
                expenseClaims: pendingClaims.length,
                expenseClaimsAmount: round2(pendingClaims.reduce((s, c) => s + Number(c.amount || 0), 0)),
                newJoiners: recentJoiners.length,
                recentJoiners: recentJoiners.map((j) => ({
                    id: j.id,
                    name: `${j.firstName} ${j.lastName}`.trim(),
                    employeeCode: j.employeeCode,
                    joinedAt: j.joinedAt,
                    salary: round2(j.salary),
                })),
            },
            departmentBudgetUtilization,
            autopilot: {
                enabled: Boolean(autopilotConfig?.enabled),
                scheduleHour: autopilotConfig?.scheduleHour ?? 6,
                recentLogs: recentAutopilotLogs,
            },
            treasury: {
                connectedAccounts: bankAccounts.length,
                totalBalance: totalTreasuryBalance,
                estimatedMonthlyPayroll,
            },
        };
    }
    // =========================================================================
    // 4. PAY CALENDAR (01d)
    // =========================================================================
    static async getPayCalendars(tenantId, yearParam) {
        const year = yearParam || new Date().getUTCFullYear();
        let calendars = await db.payCalendar.findMany({
            where: { tenantId },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        });
        if (calendars.length === 0) {
            const tenant = await db.tenant.findUnique({ where: { id: tenantId }, select: { currency: true } });
            const created = await db.payCalendar.create({
                data: {
                    tenantId,
                    name: "Monthly Salaried Payroll",
                    frequency: "monthly",
                    payDay: 28,
                    cutoffDay: 22,
                    approvalDay: 25,
                    holidayShiftRule: "previous_business_day",
                    countryCode: "IN",
                    currencyCode: tenant?.currency || "INR",
                    isDefault: true,
                },
            });
            calendars = [created];
        }
        const activeCal = calendars[0];
        const [runs, holidays] = await Promise.all([
            db.payrollRun.findMany({
                where: { tenantId, periodYear: year },
                orderBy: [{ periodMonth: "asc" }, { createdAt: "asc" }],
            }),
            db.holiday.findMany({
                where: { tenantId, year, status: "active" },
                select: { id: true, name: true, date: true, type: true },
            }),
        ]);
        const holidayDates = new Set(holidays.map((h) => new Date(h.date).toISOString().slice(0, 10)));
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const schedule = Array.from({ length: 12 }, (_, i) => {
            const month = i + 1;
            const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
            const rawCutoff = new Date(Date.UTC(year, month - 1, Math.min(activeCal.cutoffDay, daysInMonth)));
            const rawApproval = new Date(Date.UTC(year, month - 1, Math.min(activeCal.approvalDay, daysInMonth)));
            const rawPay = new Date(Date.UTC(year, month - 1, Math.min(activeCal.payDay, daysInMonth)));
            const adjustedPay = adjustForWeekendAndHoliday(rawPay, holidayDates, activeCal.holidayShiftRule);
            const monthRuns = runs.filter((r) => r.periodMonth === month);
            const regularRun = monthRuns.find((r) => (r.runType || "regular") === "regular") || monthRuns[0] || null;
            const offCycleRuns = monthRuns.filter((r) => (r.runType || "regular") !== "regular");
            return {
                month,
                year,
                label: `${monthNames[i]} ${year}`,
                cutoffDate: rawCutoff.toISOString().slice(0, 10),
                approvalDate: rawApproval.toISOString().slice(0, 10),
                scheduledPayDate: rawPay.toISOString().slice(0, 10),
                adjustedPayDate: adjustedPay.toISOString().slice(0, 10),
                shiftedForHolidayOrWeekend: rawPay.toISOString().slice(0, 10) !== adjustedPay.toISOString().slice(0, 10),
                runStatus: regularRun ? regularRun.approvalStatus || regularRun.status : "scheduled",
                runId: regularRun?.id || null,
                totalNet: regularRun ? round2(regularRun.totalNet) : 0,
                employeeCount: regularRun?.employeeCount || 0,
                offCycleEvents: offCycleRuns.map((oc) => ({
                    id: oc.id,
                    runType: oc.runType,
                    status: oc.approvalStatus || oc.status,
                    totalNet: round2(oc.totalNet),
                    employeeCount: oc.employeeCount,
                    notes: oc.notes,
                })),
            };
        });
        return { year, activeCalendar: activeCal, calendars, holidays, schedule };
    }
    static async createPayCalendar(tenantId, body) {
        if (body.isDefault) {
            await db.payCalendar.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });
        }
        return db.payCalendar.create({
            data: {
                tenantId,
                name: String(body.name || "Monthly Payroll Calendar"),
                frequency: String(body.frequency || "monthly"),
                payDay: Number(body.payDay ?? 28),
                cutoffDay: Number(body.cutoffDay ?? 22),
                approvalDay: Number(body.approvalDay ?? 25),
                holidayShiftRule: String(body.holidayShiftRule || "previous_business_day"),
                countryCode: String(body.countryCode || "IN"),
                currencyCode: String(body.currencyCode || "INR"),
                isDefault: Boolean(body.isDefault),
                scheduleJson: body.scheduleJson ?? null,
            },
        });
    }
    static async updatePayCalendar(tenantId, id, body) {
        const existing = await db.payCalendar.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Pay calendar not found"), { status: 404 });
        if (body.isDefault) {
            await db.payCalendar.updateMany({
                where: { tenantId, isDefault: true, id: { not: id } },
                data: { isDefault: false },
            });
        }
        return db.payCalendar.update({
            where: { id },
            data: {
                name: body.name !== undefined ? String(body.name) : existing.name,
                frequency: body.frequency !== undefined ? String(body.frequency) : existing.frequency,
                payDay: body.payDay !== undefined ? Number(body.payDay) : existing.payDay,
                cutoffDay: body.cutoffDay !== undefined ? Number(body.cutoffDay) : existing.cutoffDay,
                approvalDay: body.approvalDay !== undefined ? Number(body.approvalDay) : existing.approvalDay,
                holidayShiftRule: body.holidayShiftRule !== undefined ? String(body.holidayShiftRule) : existing.holidayShiftRule,
                countryCode: body.countryCode !== undefined ? String(body.countryCode) : existing.countryCode,
                currencyCode: body.currencyCode !== undefined ? String(body.currencyCode) : existing.currencyCode,
                isDefault: body.isDefault !== undefined ? Boolean(body.isDefault) : existing.isDefault,
                scheduleJson: body.scheduleJson !== undefined ? body.scheduleJson : existing.scheduleJson,
            },
        });
    }
    // =========================================================================
    // 5. PAYROLL AUTOPILOT (01e)
    // =========================================================================
    static async getAutopilot(tenantId) {
        let config = await db.payrollAutopilotConfig.findUnique({ where: { tenantId } });
        if (!config) {
            config = await db.payrollAutopilotConfig.create({
                data: { tenantId, enabled: false },
            });
        }
        const logs = await db.payrollAutopilotRunLog.findMany({
            where: { tenantId },
            orderBy: { executedAt: "desc" },
            take: 30,
        });
        const totalSavedMinutes = logs.reduce((s, l) => s + Number(l.savedMinutes || 0), 0);
        return { config, logs, totalSavedMinutes };
    }
    static async updateAutopilot(tenantId, body) {
        const data = {};
        const boolFields = [
            "enabled",
            "autoSyncAttendance",
            "autoApplyTaxTables",
            "autoVerifyBanks",
            "autoPriceOvertime",
            "autoAttachReimbursements",
            "autoProrateJoinersLeavers",
            "autoDraftJournal",
        ];
        for (const f of boolFields) {
            if (body[f] !== undefined)
                data[f] = Boolean(body[f]);
        }
        if (body.variancePauseThresholdPct !== undefined) {
            data.variancePauseThresholdPct = Number(body.variancePauseThresholdPct);
        }
        if (body.scheduleHour !== undefined) {
            data.scheduleHour = Math.max(0, Math.min(23, Math.floor(Number(body.scheduleHour))));
        }
        const config = await db.payrollAutopilotConfig.upsert({
            where: { tenantId },
            create: { tenantId, ...data },
            update: data,
        });
        return { config };
    }
    static async runAutopilotNow(tenantId, payrollRunId) {
        const { config } = await this.getAutopilot(tenantId);
        const run = await this.resolveRun(tenantId, payrollRunId);
        const now = new Date();
        const month = run?.periodMonth || now.getUTCMonth() + 1;
        const year = run?.periodYear || now.getUTCFullYear();
        const periodStart = new Date(Date.UTC(year, month - 1, 1));
        const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
        const [attendanceCount, statutoryRulesCount, employees, overtimeRequests, approvedClaims, exitsInPeriod, glMappingsCount,] = await Promise.all([
            db.attendance.count({ where: { tenantId, date: { gte: periodStart, lte: periodEnd } } }),
            db.statutoryRule.count({ where: { OR: [{ tenantId }, { isGlobal: true }], isActive: true } }),
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: { id: true, bankAccount: true, bankIfsc: true, joinedAt: true, salary: true },
            }),
            db.overtimeRequest.findMany({
                where: { tenantId, status: "approved", overtimeDate: { gte: periodStart, lte: periodEnd } },
                select: { hoursRequested: true },
            }),
            db.expenseClaim.findMany({
                where: { tenantId, status: "finance_approved", reimbursementMethod: "payroll_addition", payrollRunId: null },
                select: { amount: true },
            }),
            db.employeeExit.count({
                where: { tenantId, lastWorkingDay: { gte: periodStart, lte: periodEnd } },
            }),
            db.payrollGlMapping.count({ where: { tenantId, isActive: true } }),
        ]);
        const missingBanks = employees.filter((e) => !e.bankAccount || !e.bankIfsc).length;
        const midMonthJoiners = employees.filter((e) => e.joinedAt && new Date(e.joinedAt) > periodStart && new Date(e.joinedAt) <= periodEnd).length;
        const otHoursTotal = round2(overtimeRequests.reduce((s, o) => s + Number(o.hoursRequested || 0), 0));
        const claimsTotal = round2(approvedClaims.reduce((s, c) => s + Number(c.amount || 0), 0));
        const stepsToLog = [];
        if (config.autoSyncAttendance) {
            stepsToLog.push({
                stepKey: "attendance_sync",
                title: "Sync Attendance & LOP",
                detail: `Scanned ${attendanceCount} attendance punches across ${employees.length} active employees for ${String(month).padStart(2, "0")}/${year}.`,
                status: attendanceCount > 0 ? "completed" : "warning",
                savedMinutes: 25,
            });
        }
        if (config.autoApplyTaxTables) {
            stepsToLog.push({
                stepKey: "tax_tables",
                title: "Verify Statutory Tax Tables",
                detail: `Validated ${statutoryRulesCount} published EPF, ESI, PT, LWF & TDS rules.`,
                status: statutoryRulesCount > 0 ? "completed" : "warning",
                savedMinutes: 15,
            });
        }
        if (config.autoVerifyBanks) {
            stepsToLog.push({
                stepKey: "bank_verify",
                title: "Verify Employee Bank Accounts",
                detail: missingBanks === 0
                    ? `All ${employees.length} active employee bank accounts and IFSC codes verified.`
                    : `${missingBanks} of ${employees.length} active employees are missing bank account or IFSC details.`,
                status: missingBanks === 0 ? "completed" : "warning",
                savedMinutes: 20,
            });
        }
        if (config.autoPriceOvertime) {
            stepsToLog.push({
                stepKey: "overtime_pricing",
                title: "Price Approved Overtime",
                detail: `Priced ${otHoursTotal} approved overtime hours across ${overtimeRequests.length} request(s).`,
                status: "completed",
                savedMinutes: 18,
            });
        }
        if (config.autoAttachReimbursements) {
            stepsToLog.push({
                stepKey: "reimbursements",
                title: "Attach Finance-Approved Reimbursements",
                detail: `Queued ${approvedClaims.length} approved expense claims totaling ${claimsTotal.toLocaleString("en-IN")} for payroll inclusion.`,
                status: "completed",
                savedMinutes: 15,
            });
        }
        if (config.autoProrateJoinersLeavers) {
            stepsToLog.push({
                stepKey: "joiners_leavers",
                title: "Prorate Mid-Month Joiners & Leavers",
                detail: `Identified ${midMonthJoiners} mid-month joiner(s) and ${exitsInPeriod} exit(s) requiring calendar proration.`,
                status: "completed",
                savedMinutes: 20,
            });
        }
        if (config.autoDraftJournal) {
            stepsToLog.push({
                stepKey: "journal_draft",
                title: "Prepare Balanced GL Journal Draft",
                detail: `Checked ${glMappingsCount || DEFAULT_GL_MAPPINGS.length} GL mapping rules for automatic double-entry posting.`,
                status: "completed",
                savedMinutes: 22,
            });
        }
        const createdLogs = await Promise.all(stepsToLog.map((s) => db.payrollAutopilotRunLog.create({
            data: {
                tenantId,
                payrollRunId: run?.id || null,
                stepKey: s.stepKey,
                title: s.title,
                detail: s.detail,
                status: s.status,
                savedMinutes: s.savedMinutes,
                executedAt: new Date(),
            },
        })));
        return {
            executedAt: new Date().toISOString(),
            payrollRunId: run?.id || null,
            periodMonth: month,
            periodYear: year,
            completedCount: createdLogs.filter((l) => l.status === "completed").length,
            warningCount: createdLogs.filter((l) => l.status === "warning").length,
            totalSavedMinutes: createdLogs.reduce((s, l) => s + Number(l.savedMinutes || 0), 0),
            logs: createdLogs,
        };
    }
    static async getAutopilotLogs(tenantId, payrollRunId, limit = 50) {
        return db.payrollAutopilotRunLog.findMany({
            where: {
                tenantId,
                ...(payrollRunId ? { payrollRunId } : {}),
            },
            orderBy: { executedAt: "desc" },
            take: Math.min(200, Math.max(1, limit)),
        });
    }
    static async runAutopilotTickForAllTenants() {
        const configs = await db.payrollAutopilotConfig.findMany({ where: { enabled: true } });
        const currentUtcHour = new Date().getUTCHours();
        let processed = 0;
        for (const cfg of configs) {
            if (cfg.scheduleHour === currentUtcHour || configs.length <= 20) {
                try {
                    await this.runAutopilotNow(cfg.tenantId);
                    processed += 1;
                }
                catch (err) {
                    console.error(`[PaydeskAutopilot] Failed for tenant ${cfg.tenantId}:`, err?.message || err);
                }
            }
        }
        return { enabledTenants: configs.length, processed };
    }
    // =========================================================================
    // 6. VARIABLE INPUTS (02)
    // =========================================================================
    static async listVariableInputs(tenantId, filters) {
        const now = new Date();
        const month = filters.month || now.getUTCMonth() + 1;
        const year = filters.year || now.getUTCFullYear();
        const prev = getPreviousPeriod(month, year);
        const [items, prevItems, employees] = await Promise.all([
            db.payrollVariableInput.findMany({
                where: {
                    tenantId,
                    ...(filters.payrollRunId ? { payrollRunId: filters.payrollRunId } : { periodMonth: month, periodYear: year }),
                    ...(filters.inputType ? { inputType: filters.inputType } : {}),
                    ...(filters.status ? { status: filters.status } : {}),
                },
                orderBy: { createdAt: "desc" },
            }),
            db.payrollVariableInput.findMany({
                where: { tenantId, periodMonth: prev.month, periodYear: prev.year },
                select: { amount: true, inputType: true },
            }),
            db.employee.findMany({
                where: { tenantId },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } },
            }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, e]));
        let enriched = items.map((item) => {
            const emp = empMap.get(item.employeeId);
            return {
                ...item,
                employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : item.employeeCode || "Unknown Employee",
                departmentName: emp?.department?.name || "General",
            };
        });
        if (filters.search) {
            const s = filters.search.toLowerCase();
            enriched = enriched.filter((i) => i.employeeName.toLowerCase().includes(s) ||
                String(i.employeeCode || "").toLowerCase().includes(s) ||
                String(i.label || "").toLowerCase().includes(s));
        }
        const deductionTypes = new Set(["deduction", "advance_recovery"]);
        const totalEarnings = round2(enriched.filter((i) => !deductionTypes.has(i.inputType)).reduce((s, i) => s + Number(i.amount || 0), 0));
        const totalDeductions = round2(enriched.filter((i) => deductionTypes.has(i.inputType)).reduce((s, i) => s + Number(i.amount || 0), 0));
        const prevNet = round2(prevItems.reduce((s, i) => s + (deductionTypes.has(i.inputType) ? -Number(i.amount || 0) : Number(i.amount || 0)), 0));
        const currentNet = round2(totalEarnings - totalDeductions);
        const momDelta = round2(currentNet - prevNet);
        const momDeltaPct = prevNet !== 0 ? round2((momDelta / Math.abs(prevNet)) * 100) : 0;
        return {
            periodMonth: month,
            periodYear: year,
            items: enriched,
            summary: {
                totalCount: enriched.length,
                validatedCount: enriched.filter((i) => i.status === "validated" || i.status === "locked").length,
                flaggedCount: enriched.filter((i) => i.status === "flagged").length,
                lockedCount: enriched.filter((i) => i.status === "locked").length,
                totalEarnings,
                totalDeductions,
                netImpact: currentNet,
                previousMonthNet: prevNet,
                momDelta,
                momDeltaPct,
            },
        };
    }
    static async createVariableInput(tenantId, body) {
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const amount = round2(body.amount);
        let emp = null;
        if (body.employeeId) {
            emp = await db.employee.findFirst({ where: { id: body.employeeId, tenantId } });
        }
        else if (body.employeeCode) {
            emp = await db.employee.findFirst({ where: { employeeCode: String(body.employeeCode), tenantId } });
        }
        let status = body.status || "validated";
        let warningMessage = body.warningMessage || null;
        if (!emp) {
            status = "flagged";
            warningMessage = `Employee ${body.employeeCode || body.employeeId || ""} not found in active roster`;
        }
        else {
            const monthlySalary = Number(emp.salary || 0);
            if (amount <= 0) {
                status = "flagged";
                warningMessage = "Amount must be greater than zero";
            }
            else if ((monthlySalary > 0 && amount > monthlySalary * 3) || amount > 500000) {
                status = "flagged";
                warningMessage = `High variable amount (${amount.toLocaleString("en-IN")}) exceeds guardrail threshold — confirm before locking`;
            }
        }
        return db.payrollVariableInput.create({
            data: {
                tenantId,
                payrollRunId: body.payrollRunId || null,
                periodMonth,
                periodYear,
                employeeId: emp?.id || String(body.employeeId || "UNMATCHED"),
                employeeCode: emp?.employeeCode || body.employeeCode || null,
                inputType: String(body.inputType || "bonus"),
                label: String(body.label || "Variable Pay Adjustment"),
                amount,
                currency: String(body.currency || "INR"),
                status,
                warningMessage,
                sourceFile: body.sourceFile || null,
                metadata: body.metadata ?? null,
            },
        });
    }
    static async updateVariableInput(tenantId, id, body) {
        const existing = await db.payrollVariableInput.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Variable input not found"), { status: 404 });
        if (existing.status === "locked" && body.status !== "validated") {
            throw Object.assign(new Error("Locked variable inputs cannot be edited directly"), { status: 409 });
        }
        return db.payrollVariableInput.update({
            where: { id },
            data: {
                inputType: body.inputType !== undefined ? String(body.inputType) : existing.inputType,
                label: body.label !== undefined ? String(body.label) : existing.label,
                amount: body.amount !== undefined ? round2(body.amount) : existing.amount,
                status: body.status !== undefined ? String(body.status) : existing.status,
                warningMessage: body.warningMessage !== undefined ? body.warningMessage : existing.warningMessage,
                metadata: body.metadata !== undefined ? body.metadata : existing.metadata,
            },
        });
    }
    static async deleteVariableInput(tenantId, id) {
        const existing = await db.payrollVariableInput.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Variable input not found"), { status: 404 });
        if (existing.status === "locked") {
            throw Object.assign(new Error("Cannot delete a locked variable input"), { status: 409 });
        }
        await db.payrollVariableInput.delete({ where: { id } });
        return { deleted: true, id };
    }
    static async importVariableInputs(tenantId, body) {
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const sourceFile = body.sourceFile || "bulk-import.csv";
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const employees = await db.employee.findMany({
            where: { tenantId },
            select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, email: true },
        });
        const byId = new Map(employees.map((e) => [e.id, e]));
        const byCode = new Map(employees.map((e) => [String(e.employeeCode || "").toUpperCase(), e]));
        const byEmail = new Map(employees.map((e) => [String(e.email || "").toLowerCase(), e]));
        const created = [];
        let validatedCount = 0;
        let flaggedCount = 0;
        for (const row of rows) {
            const emp = (row.employeeId && byId.get(String(row.employeeId))) ||
                (row.employeeCode && byCode.get(String(row.employeeCode).toUpperCase())) ||
                (row.email && byEmail.get(String(row.email).toLowerCase())) ||
                null;
            const amount = round2(row.amount);
            let status = "validated";
            let warningMessage = null;
            if (!emp) {
                status = "flagged";
                warningMessage = `Employee '${row.employeeCode || row.employeeId || row.email || "unknown"}' not found`;
            }
            else if (amount <= 0) {
                status = "flagged";
                warningMessage = "Amount must be positive";
            }
            else if ((Number(emp.salary || 0) > 0 && amount > Number(emp.salary) * 3) || amount > 500000) {
                status = "flagged";
                warningMessage = `Exceeds 3x monthly salary or 500,000 review limit`;
            }
            if (status === "flagged")
                flaggedCount += 1;
            else
                validatedCount += 1;
            const rec = await db.payrollVariableInput.create({
                data: {
                    tenantId,
                    payrollRunId: body.payrollRunId || row.payrollRunId || null,
                    periodMonth,
                    periodYear,
                    employeeId: emp?.id || `UNMATCHED:${row.employeeCode || row.email || "ROW"}`,
                    employeeCode: emp?.employeeCode || row.employeeCode || null,
                    inputType: String(row.inputType || "bonus"),
                    label: String(row.label || "Imported Variable Pay"),
                    amount,
                    currency: String(row.currency || "INR"),
                    status,
                    warningMessage,
                    sourceFile,
                    metadata: row.metadata ?? null,
                },
            });
            created.push(rec);
        }
        const summaryView = await this.listVariableInputs(tenantId, { month: periodMonth, year: periodYear });
        return {
            importedCount: created.length,
            validatedCount,
            flaggedCount,
            items: created,
            summary: summaryView.summary,
        };
    }
    static async lockVariableInputs(tenantId, body) {
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const where = {
            tenantId,
            status: { in: ["validated", "pending"] },
        };
        if (body.payrollRunId) {
            where.OR = [{ payrollRunId: body.payrollRunId }, { periodMonth, periodYear }];
        }
        else {
            where.periodMonth = periodMonth;
            where.periodYear = periodYear;
        }
        const updated = await db.payrollVariableInput.updateMany({
            where,
            data: {
                status: "locked",
                ...(body.payrollRunId ? { payrollRunId: body.payrollRunId } : {}),
            },
        });
        return { lockedCount: updated.count, periodMonth, periodYear };
    }
    // =========================================================================
    // 7. ATTENDANCE HEATMAP (02b)
    // =========================================================================
    static async getAttendanceHeatmap(tenantId, monthParam, yearParam, departmentId) {
        const now = new Date();
        const month = monthParam || now.getUTCMonth() + 1;
        const year = yearParam || now.getUTCFullYear();
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const periodStart = new Date(Date.UTC(year, month - 1, 1));
        const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
        const [employees, attendance, overtime, leaves] = await Promise.all([
            db.employee.findMany({
                where: { tenantId, status: "active", ...(departmentId ? { departmentId } : {}) },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    department: { select: { id: true, name: true } },
                },
                orderBy: { firstName: "asc" },
                take: 150,
            }),
            db.attendance.findMany({
                where: { tenantId, date: { gte: periodStart, lte: periodEnd } },
                select: { employeeId: true, date: true, status: true, hours: true, overtimeMinutes: true, lateMinutes: true },
            }),
            db.overtimeRequest.findMany({
                where: { tenantId, overtimeDate: { gte: periodStart, lte: periodEnd } },
                select: { employeeId: true, overtimeDate: true, hoursRequested: true, status: true },
            }),
            db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "approved",
                    startDate: { lte: periodEnd },
                    endDate: { gte: periodStart },
                },
                include: { leaveType: { select: { name: true, isPaid: true } } },
            }),
        ]);
        const attMap = new Map();
        for (const a of attendance) {
            const day = new Date(a.date).getUTCDate();
            attMap.set(`${a.employeeId}:${day}`, a);
        }
        const otMap = new Map();
        for (const o of overtime) {
            const day = new Date(o.overtimeDate).getUTCDate();
            const key = `${o.employeeId}:${day}`;
            otMap.set(key, round2((otMap.get(key) || 0) + Number(o.hoursRequested || 0)));
        }
        const leaveMap = new Map();
        for (const lr of leaves) {
            const s = new Date(lr.startDate);
            const e = new Date(lr.endDate);
            const cur = new Date(Math.max(s.getTime(), periodStart.getTime()));
            const end = new Date(Math.min(e.getTime(), periodEnd.getTime()));
            while (cur <= end) {
                leaveMap.set(`${lr.employeeId}:${cur.getUTCDate()}`, {
                    paid: lr.leaveType?.isPaid !== false,
                    label: lr.leaveType?.name || "Leave",
                });
                cur.setUTCDate(cur.getUTCDate() + 1);
            }
        }
        const dailyTotals = Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const dt = new Date(Date.UTC(year, month - 1, d));
            return {
                day: d,
                date: dt.toISOString().slice(0, 10),
                weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getUTCDay()],
                isWeekend: dt.getUTCDay() === 0 || dt.getUTCDay() === 6,
                present: 0,
                absent: 0,
                leave: 0,
                overtimeHours: 0,
            };
        });
        const rows = employees.map((emp) => {
            let presentDays = 0;
            let absentDays = 0;
            let leaveDays = 0;
            let overtimeHours = 0;
            const cells = [];
            for (let d = 1; d <= daysInMonth; d++) {
                const key = `${emp.id}:${d}`;
                const a = attMap.get(key);
                const otReq = otMap.get(key) || 0;
                const lv = leaveMap.get(key);
                const dt = new Date(Date.UTC(year, month - 1, d));
                const isWeekend = dt.getUTCDay() === 0 || dt.getUTCDay() === 6;
                const attOtHrs = a?.overtimeMinutes ? round2(Number(a.overtimeMinutes) / 60) : 0;
                const dayOt = round2(Math.max(otReq, attOtHrs));
                overtimeHours = round2(overtimeHours + dayOt);
                dailyTotals[d - 1].overtimeHours = round2(dailyTotals[d - 1].overtimeHours + dayOt);
                let code = isWeekend ? "WO" : "NA";
                if (a) {
                    if (a.status === "present" || a.status === "late") {
                        code = dayOt > 0 ? "OT" : "P";
                        presentDays += 1;
                        dailyTotals[d - 1].present += 1;
                    }
                    else if (a.status === "half_day") {
                        code = "HD";
                        presentDays += 0.5;
                        dailyTotals[d - 1].present += 1;
                    }
                    else if (a.status === "on_leave") {
                        code = lv?.paid === false ? "LOP" : "L";
                        leaveDays += 1;
                        dailyTotals[d - 1].leave += 1;
                    }
                    else if (a.status === "absent") {
                        code = "A";
                        absentDays += 1;
                        dailyTotals[d - 1].absent += 1;
                    }
                }
                else if (lv) {
                    code = lv.paid ? "L" : "LOP";
                    leaveDays += 1;
                    dailyTotals[d - 1].leave += 1;
                }
                cells.push({
                    day: d,
                    code,
                    hours: a?.hours ? round2(a.hours) : 0,
                    overtimeHours: dayOt,
                    lateMinutes: a?.lateMinutes || 0,
                });
            }
            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
                departmentName: emp.department?.name || "General",
                presentDays,
                absentDays,
                leaveDays,
                overtimeHours,
                cells,
            };
        });
        const peakOvertimeDay = dailyTotals.reduce((best, cur) => (cur.overtimeHours > best.overtimeHours ? cur : best), dailyTotals[0] || { day: 1, date: "", overtimeHours: 0, absent: 0 });
        const peakAbsenceDay = dailyTotals.reduce((best, cur) => (cur.absent > best.absent ? cur : best), dailyTotals[0] || { day: 1, date: "", overtimeHours: 0, absent: 0 });
        return {
            periodMonth: month,
            periodYear: year,
            daysInMonth,
            employeeCount: rows.length,
            peakOvertimeDay,
            peakAbsenceDay,
            dailyTotals,
            rows,
        };
    }
    // =========================================================================
    // 8. MONTH-ON-MONTH BRIDGE (03b)
    // =========================================================================
    static async getRunBridge(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run) {
            return {
                run: null,
                previousRun: null,
                waterfall: [],
                departmentDeltas: [],
                biggestMovers: [],
            };
        }
        const prevPeriod = getPreviousPeriod(run.periodMonth, run.periodYear);
        const [currentSlips, candidatePrevRuns] = await Promise.all([
            db.payslip.findMany({
                where: { tenantId, payrollRunId: run.id },
                include: {
                    employee: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            department: { select: { id: true, name: true } },
                        },
                    },
                },
            }),
            db.payrollRun.findMany({
                where: {
                    tenantId,
                    id: { not: run.id },
                    OR: [
                        { isPublished: true },
                        { status: { in: [...COMPLETED_DB_RUN_STATUSES] } },
                        { approvalStatus: { in: ["closed", "CLOSED", "disbursed", "DISBURSED", "paid", "PAID", "outputs_generated", "OUTPUTS_GENERATED", "finalized", "FINALIZED"] } },
                    ],
                },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
                take: 12,
                include: {
                    payslips: {
                        include: {
                            employee: {
                                select: {
                                    id: true,
                                    employeeCode: true,
                                    firstName: true,
                                    lastName: true,
                                    department: { select: { id: true, name: true } },
                                },
                            },
                        },
                    },
                },
            }),
        ]);
        // Compare strictly against the last published/completed payroll run from an earlier period (never an empty ₹0 draft!)
        const eligiblePrevRuns = (Array.isArray(candidatePrevRuns) ? candidatePrevRuns : []).filter((r) => {
            if (!r || r.id === run.id)
                return false;
            if (!isPublishedOrCompletedRun(r))
                return false;
            const hasPayrollData = Number(r.employeeCount || 0) > 0 ||
                Number(r.totalNet || 0) > 0 ||
                (Array.isArray(r.payslips) && r.payslips.length > 0);
            if (!hasPayrollData)
                return false;
            const isEarlierPeriod = Number(r.periodYear) < Number(run.periodYear) ||
                (Number(r.periodYear) === Number(run.periodYear) && Number(r.periodMonth) < Number(run.periodMonth));
            return isEarlierPeriod;
        });
        const prevRun = eligiblePrevRuns.find((r) => Number(r.periodYear) === prevPeriod.year && Number(r.periodMonth) === prevPeriod.month) ||
            eligiblePrevRuns[0] ||
            null;
        const prevMap = new Map();
        for (const s of prevRun?.payslips || [])
            prevMap.set(s.employeeId, s);
        const currMap = new Map();
        for (const s of currentSlips)
            currMap.set(s.employeeId, s);
        const prevTotalNet = round2(prevRun?.totalNet || 0);
        const currTotalNet = round2(run.totalNet || 0);
        let joinersDelta = 0;
        let leaversDelta = 0;
        let baseMeritDelta = 0;
        let overtimeDelta = 0;
        let shiftAllowanceDelta = 0;
        let variableBonusDelta = 0;
        let reimbursementDelta = 0;
        let loanAdvanceDelta = 0;
        let taxStatutoryDelta = 0;
        const deptAgg = new Map();
        const movers = [];
        const extractBucket = (slip) => {
            const bd = (slip?.breakdown || {});
            const earnings = bd.earnings || {};
            const itemized = Array.isArray(earnings)
                ? earnings
                : Array.isArray(earnings.itemized)
                    ? earnings.itemized
                    : [];
            const findAmt = (codes) => itemized
                .filter((i) => codes.includes(String(i.code || "").toUpperCase()))
                .reduce((s, i) => s + Number(i.amount || 0), 0);
            const ot = Number(bd.overtimeAmount ?? bd.overtimeEarnings ?? findAmt(["OT", "OVERTIME"]) ?? 0);
            const shift = Number(bd.shiftAllowanceAmount || findAmt(["SHIFT", "SHIFT_ALLOWANCE"]) || 0);
            const variable = Number(bd.variableEarnings || findAmt(["BONUS", "COMMISSION", "VARIABLE", "INCENTIVE"]) || 0);
            const reimb = Number(bd.reimbursements || (!Array.isArray(earnings) ? earnings.reimbursements : 0) || 0);
            const loanAdv = Number(bd.loanRecovery || 0) + Number(bd.ewaRecovery || 0) + Number(bd.variableDeductions || 0);
            const st = extractPayslipStatutory(bd);
            const statTax = round2(st.eePf + st.eeEsi + st.eePt + st.eeTds + st.eeLwf);
            const base = Math.max(0, Number(slip.grossSalary || 0) - ot - shift - variable - reimb);
            return { base, ot, shift, variable, reimb, loanAdv, statTax, net: Number(slip.netSalary || 0) };
        };
        const allEmpIds = new Set([...prevMap.keys(), ...currMap.keys()]);
        for (const empId of allEmpIds) {
            const pSlip = prevMap.get(empId);
            const cSlip = currMap.get(empId);
            const emp = cSlip?.employee || pSlip?.employee;
            const deptName = emp?.department?.name || "General";
            const deptEntry = deptAgg.get(deptName) || { name: deptName, previousNet: 0, currentNet: 0, headcountDelta: 0 };
            if (cSlip && !pSlip) {
                const net = Number(cSlip.netSalary || 0);
                joinersDelta += net;
                deptEntry.currentNet += net;
                deptEntry.headcountDelta += 1;
                movers.push({
                    employeeId: empId,
                    employeeCode: emp?.employeeCode || "",
                    employeeName: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
                    departmentName: deptName,
                    previousNet: 0,
                    currentNet: round2(net),
                    delta: round2(net),
                    deltaPct: 100,
                    reason: "New Joiner",
                });
            }
            else if (pSlip && !cSlip) {
                const net = Number(pSlip.netSalary || 0);
                leaversDelta -= net;
                deptEntry.previousNet += net;
                deptEntry.headcountDelta -= 1;
                movers.push({
                    employeeId: empId,
                    employeeCode: emp?.employeeCode || "",
                    employeeName: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
                    departmentName: deptName,
                    previousNet: round2(net),
                    currentNet: 0,
                    delta: round2(-net),
                    deltaPct: -100,
                    reason: "Leaver / Exited",
                });
            }
            else if (pSlip && cSlip) {
                const pb = extractBucket(pSlip);
                const cb = extractBucket(cSlip);
                baseMeritDelta += cb.base - pb.base;
                overtimeDelta += cb.ot - pb.ot;
                shiftAllowanceDelta += cb.shift - pb.shift;
                variableBonusDelta += cb.variable - pb.variable;
                reimbursementDelta += cb.reimb - pb.reimb;
                loanAdvanceDelta -= cb.loanAdv - pb.loanAdv;
                taxStatutoryDelta -= cb.statTax - pb.statTax;
                deptEntry.previousNet += pb.net;
                deptEntry.currentNet += cb.net;
                const delta = round2(cb.net - pb.net);
                if (Math.abs(delta) > 0.01) {
                    const drivers = [
                        { label: "Salary / Proration", val: Math.abs(cb.base - pb.base) },
                        { label: "Overtime", val: Math.abs(cb.ot - pb.ot) },
                        { label: "Shift Allowance", val: Math.abs(cb.shift - pb.shift) },
                        { label: "Variable / Bonus", val: Math.abs(cb.variable - pb.variable) },
                        { label: "Reimbursements", val: Math.abs(cb.reimb - pb.reimb) },
                        { label: "Loans / Advances", val: Math.abs(cb.loanAdv - pb.loanAdv) },
                        { label: "Tax & Statutory", val: Math.abs(cb.statTax - pb.statTax) },
                    ].sort((a, b) => b.val - a.val);
                    movers.push({
                        employeeId: empId,
                        employeeCode: emp?.employeeCode || "",
                        employeeName: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
                        departmentName: deptName,
                        previousNet: round2(pb.net),
                        currentNet: round2(cb.net),
                        delta,
                        deltaPct: pb.net > 0 ? round2((delta / pb.net) * 100) : 0,
                        reason: drivers[0]?.val > 0 ? drivers[0].label : "Net Adjustment",
                    });
                }
            }
            deptAgg.set(deptName, deptEntry);
        }
        const waterfall = [
            { key: "previous_net", label: "Previous Net Payroll", amount: prevTotalNet, type: "base" },
            { key: "joiners", label: "New Joiners", amount: round2(joinersDelta), type: "delta" },
            { key: "leavers", label: "Leavers & Exits", amount: round2(leaversDelta), type: "delta" },
            { key: "merit_base", label: "Merit / Base Changes", amount: round2(baseMeritDelta), type: "delta" },
            { key: "overtime", label: "Overtime", amount: round2(overtimeDelta), type: "delta" },
            { key: "shift_allowance", label: "Shift Allowance", amount: round2(shiftAllowanceDelta), type: "delta" },
            { key: "variable_bonus", label: "Variable & Bonuses", amount: round2(variableBonusDelta), type: "delta" },
            { key: "reimbursements", label: "Reimbursements", amount: round2(reimbursementDelta), type: "delta" },
            { key: "advances_loans", label: "Advances & Loans", amount: round2(loanAdvanceDelta), type: "delta" },
            { key: "tax_statutory", label: "Tax & Statutory", amount: round2(taxStatutoryDelta), type: "delta" },
            { key: "current_net", label: "Current Net Payroll", amount: currTotalNet, type: "total" },
        ];
        const departmentDeltas = Array.from(deptAgg.values())
            .map((d) => ({
            ...d,
            previousNet: round2(d.previousNet),
            currentNet: round2(d.currentNet),
            delta: round2(d.currentNet - d.previousNet),
            deltaPct: d.previousNet > 0 ? round2(((d.currentNet - d.previousNet) / d.previousNet) * 100) : 0,
        }))
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
        const biggestMovers = movers
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
            .slice(0, 15);
        return {
            run: {
                id: run.id,
                periodMonth: run.periodMonth,
                periodYear: run.periodYear,
                totalGross: round2(run.totalAmount),
                totalNet: currTotalNet,
                employeeCount: run.employeeCount,
            },
            previousRun: prevRun
                ? {
                    id: prevRun.id,
                    periodMonth: prevRun.periodMonth,
                    periodYear: prevRun.periodYear,
                    totalGross: round2(prevRun.totalAmount),
                    totalNet: prevTotalNet,
                    employeeCount: prevRun.employeeCount,
                }
                : null,
            netDelta: round2(currTotalNet - prevTotalNet),
            netDeltaPct: prevTotalNet > 0 ? round2(((currTotalNet - prevTotalNet) / prevTotalNet) * 100) : 0,
            waterfall,
            departmentDeltas,
            biggestMovers,
        };
    }
    // =========================================================================
    // 9. BATCH WHAT-IF SIMULATOR (03c) — Read-only!
    // =========================================================================
    static async simulateBatchWhatIf(tenantId, body) {
        const meritRaisePct = Number(body.meritRaisePct || 0);
        const newHiresCount = Math.max(0, Math.floor(Number(body.newHiresCount || 0)));
        const avgNewHireGross = Math.max(0, Number(body.avgNewHireGross || 60000));
        const allowanceDelta = Number(body.allowanceDelta || 0);
        const overtimeCapHours = Number(body.overtimeCapHours ?? 0);
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const [employees, statutoryRules] = await Promise.all([
            db.employee.findMany({
                where: {
                    tenantId,
                    status: "active",
                    ...(body.departmentId ? { departmentId: String(body.departmentId) } : {}),
                },
                select: statutory_builder_common_1.SAFE_EMPLOYEE_SELECT,
            }),
            db.statutoryRule
                .findMany({
                where: { OR: [{ tenantId, isActive: true }, { isGlobal: true, isActive: true }], publicationStatus: "published" },
            })
                .catch(() => []),
        ]);
        const attCtx = {
            totalWorkingDays: 30,
            payableDays: 30,
            presentDays: 30,
            halfDays: 0,
            approvedLeaveDays: 0,
            lossOfPayDays: 0,
            prorationFactor: 1,
        };
        const acc = () => ({ gross: 0, net: 0, employeeTaxStatutory: 0, employerStatutory: 0, totalEmployerCost: 0 });
        const base = acc();
        const scenario = acc();
        const deptImpact = new Map();
        for (const emp of employees) {
            const assignment = emp.salaryAssignments?.[0];
            const baseCtc = assignment?.ctcMonthly ? Number(assignment.ctcMonthly) : Number(emp.salary || 25000);
            const empCtxBase = {
                id: emp.id,
                employeeCode: emp.employeeCode,
                firstName: emp.firstName,
                lastName: emp.lastName || "",
                email: emp.email,
                baseMonthlyCtc: baseCtc,
                state: emp.workStateCode || emp.state || "MH",
                pfEligible: emp.pfEligible,
                esiEligible: emp.esiEligible,
                ptEligible: emp.ptEligible ?? true,
                tdsEligible: emp.tdsEligible ?? true,
                taxRegime: emp.taxRegime || "new",
            };
            const bRes = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)(empCtxBase, attCtx, {
                periodMonth,
                periodYear,
                statutoryRules: statutoryRules,
            });
            const scenarioCtc = Math.max(0, baseCtc * (1 + meritRaisePct / 100) + allowanceDelta);
            const otRate = (scenarioCtc * 0.5) / 26 / 8;
            const otAmt = overtimeCapHours > 0 ? round2(otRate * 2 * overtimeCapHours) : 0;
            const sRes = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({ ...empCtxBase, baseMonthlyCtc: scenarioCtc }, attCtx, {
                periodMonth,
                periodYear,
                statutoryRules: statutoryRules,
                overtimeAmount: otAmt,
            });
            base.gross += bRes.earnings.totalGross;
            base.net += bRes.netPay;
            base.employeeTaxStatutory += bRes.deductions.totalDeductions;
            base.employerStatutory += bRes.employerContributions.totalEmployerCost;
            base.totalEmployerCost += bRes.earnings.totalGross + bRes.employerContributions.totalEmployerCost;
            scenario.gross += sRes.earnings.totalGross;
            scenario.net += sRes.netPay;
            scenario.employeeTaxStatutory += sRes.deductions.totalDeductions;
            scenario.employerStatutory += sRes.employerContributions.totalEmployerCost;
            scenario.totalEmployerCost += sRes.earnings.totalGross + sRes.employerContributions.totalEmployerCost;
            const dName = emp.department?.name || "General";
            const dEntry = deptImpact.get(dName) || { departmentName: dName, baseCost: 0, scenarioCost: 0, headcount: 0 };
            dEntry.baseCost += bRes.earnings.totalGross + bRes.employerContributions.totalEmployerCost;
            dEntry.scenarioCost += sRes.earnings.totalGross + sRes.employerContributions.totalEmployerCost;
            dEntry.headcount += 1;
            deptImpact.set(dName, dEntry);
        }
        if (newHiresCount > 0 && avgNewHireGross > 0) {
            const sampleHire = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({
                id: "sim-hire",
                employeeCode: "NEW-HIRE",
                firstName: "New",
                lastName: "Hire",
                email: "newhire@company.com",
                baseMonthlyCtc: avgNewHireGross,
                state: "MH",
                pfEligible: true,
                esiEligible: avgNewHireGross <= 21000,
                ptEligible: true,
                tdsEligible: true,
                taxRegime: "new",
            }, attCtx, { periodMonth, periodYear, statutoryRules: statutoryRules });
            scenario.gross += sampleHire.earnings.totalGross * newHiresCount;
            scenario.net += sampleHire.netPay * newHiresCount;
            scenario.employeeTaxStatutory += sampleHire.deductions.totalDeductions * newHiresCount;
            scenario.employerStatutory += sampleHire.employerContributions.totalEmployerCost * newHiresCount;
            scenario.totalEmployerCost +=
                (sampleHire.earnings.totalGross + sampleHire.employerContributions.totalEmployerCost) * newHiresCount;
        }
        const clean = (x) => ({
            gross: round2(x.gross),
            net: round2(x.net),
            employeeTaxStatutory: round2(x.employeeTaxStatutory),
            employerStatutory: round2(x.employerStatutory),
            totalEmployerCost: round2(x.totalEmployerCost),
        });
        const baseClean = clean(base);
        const scenClean = clean(scenario);
        return {
            assumptions: { meritRaisePct, newHiresCount, avgNewHireGross, allowanceDelta, overtimeCapHours },
            headcount: { base: employees.length, scenario: employees.length + newHiresCount },
            base: baseClean,
            scenario: scenClean,
            delta: {
                gross: round2(scenClean.gross - baseClean.gross),
                net: round2(scenClean.net - baseClean.net),
                employeeTaxStatutory: round2(scenClean.employeeTaxStatutory - baseClean.employeeTaxStatutory),
                employerStatutory: round2(scenClean.employerStatutory - baseClean.employerStatutory),
                totalEmployerCost: round2(scenClean.totalEmployerCost - baseClean.totalEmployerCost),
                annualizedCostDelta: round2((scenClean.totalEmployerCost - baseClean.totalEmployerCost) * 12),
                pctChange: baseClean.totalEmployerCost > 0
                    ? round2(((scenClean.totalEmployerCost - baseClean.totalEmployerCost) / baseClean.totalEmployerCost) * 100)
                    : 0,
            },
            costComposition: [
                { label: "Net Take-Home", base: baseClean.net, scenario: scenClean.net },
                { label: "Employee Tax & Statutory", base: baseClean.employeeTaxStatutory, scenario: scenClean.employeeTaxStatutory },
                { label: "Employer Statutory", base: baseClean.employerStatutory, scenario: scenClean.employerStatutory },
            ],
            departmentImpact: Array.from(deptImpact.values()).map((d) => ({
                ...d,
                baseCost: round2(d.baseCost),
                scenarioCost: round2(d.scenarioCost),
                delta: round2(d.scenarioCost - d.baseCost),
            })),
        };
    }
    // =========================================================================
    // 10. APPROVALS, COMMENTS & OVERRIDES (03, 04, 04b)
    // =========================================================================
    static async getRunComments(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run)
            return [];
        return db.payrollRunComment.findMany({
            where: { tenantId, payrollRunId: run.id },
            orderBy: { createdAt: "asc" },
        });
    }
    static async addRunComment(tenantId, runId, actor, body) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run)
            throw Object.assign(new Error("Payroll run not found"), { status: 404 });
        if (!body.message || !String(body.message).trim()) {
            throw Object.assign(new Error("Comment message is required"), { status: 400 });
        }
        return db.payrollRunComment.create({
            data: {
                tenantId,
                payrollRunId: run.id,
                authorId: actor.id,
                authorName: actor.name,
                authorRole: actor.role || "HR / Finance",
                message: String(body.message).trim(),
                attachmentName: body.attachmentName || null,
                attachmentUrl: body.attachmentUrl || null,
            },
        });
    }
    static async getRunApprovalChain(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run)
            return { runId, steps: [], guardrails: null };
        const [guardrails, approvers, approvalReqs] = await Promise.all([
            this.getGuardrails(tenantId),
            db.userRole.findMany({
                where: { tenantId, role: { in: [...PAYROLL_APPROVER_ROLES] } },
                include: { user: { select: { id: true, email: true, profile: { select: { fullName: true } } } } },
                take: 10,
            }),
            db.approvalRequest.findMany({
                where: { tenantId, entityType: "payroll_run", entityId: run.id },
                include: { actions: { orderBy: { actedAt: "asc" } } },
            }),
        ]);
        const totalNet = round2(run.totalNet);
        const requiresDual = totalNet >= Number(guardrails.requireTwoApproversAbove || 1000000);
        const isOffCycle = (run.runType || "regular") !== "regular";
        const summary = (run.varianceSummary || {});
        const steps = [
            {
                step: 1,
                role: "Payroll Preparer (HR Ops)",
                status: ["UNDER_REVIEW", "APPROVED", "OUTPUTS_GENERATED", "CLOSED"].includes(run.approvalStatus)
                    ? "completed"
                    : "in_progress",
                actor: summary.submittedBy || "HR Operations",
                actedAt: summary.submittedAt || null,
            },
            {
                step: 2,
                role: "Finance Controller Review",
                status: ["APPROVED", "OUTPUTS_GENERATED", "CLOSED"].includes(run.approvalStatus)
                    ? "completed"
                    : run.approvalStatus === "UNDER_REVIEW"
                        ? "pending"
                        : "waiting",
                actor: run.approvedBy || approvers[0]?.user?.profile?.fullName || approvers[0]?.user?.email || "Finance Approver",
                actedAt: run.approvedAt || null,
            },
        ];
        if (requiresDual || (isOffCycle && guardrails.offCycleRequiresOutsideFinance)) {
            steps.push({
                step: 3,
                role: isOffCycle ? "Executive Co-Approver (Off-Cycle Policy)" : "CFO / Second Approver (High Value)",
                status: ["OUTPUTS_GENERATED", "CLOSED"].includes(run.approvalStatus)
                    ? "completed"
                    : run.approvalStatus === "APPROVED"
                        ? "pending"
                        : "waiting",
                actor: approvers[1]?.user?.profile?.fullName || approvers[1]?.user?.email || "Executive Approver",
                actedAt: run.publishedAt || null,
            });
        }
        return {
            runId: run.id,
            approvalStatus: run.approvalStatus,
            requiresDualApproval: requiresDual,
            offCyclePolicyTriggered: isOffCycle && Boolean(guardrails.offCycleRequiresOutsideFinance),
            guardrails,
            steps,
            workflowRequests: approvalReqs,
        };
    }
    static async applyEmployeeOverride(tenantId, runId, body) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run)
            throw Object.assign(new Error("Payroll run not found"), { status: 404 });
        if (["CLOSED", "OUTPUTS_GENERATED", "FINALIZING"].includes(run.approvalStatus)) {
            throw Object.assign(new Error("Finalized payroll runs are immutable"), { status: 409 });
        }
        const employeeId = String(body.employeeId || "");
        const slip = await db.payslip.findFirst({
            where: { tenantId, payrollRunId: run.id, employeeId },
        });
        if (!slip)
            throw Object.assign(new Error("Employee payslip not found in this run"), { status: 404 });
        const bonusDelta = round2(body.bonusDelta ?? body.earningAdjustment ?? 0);
        const deductionDelta = round2(body.deductionDelta ?? body.deductionAdjustment ?? 0);
        const holdPayout = body.holdPayout !== undefined ? Boolean(body.holdPayout) : undefined;
        const reason = String(body.reason || "Manual payroll override");
        const prevGross = round2(slip.grossSalary);
        const prevDed = round2(slip.deductions);
        const newGross = body.grossSalary !== undefined ? round2(body.grossSalary) : round2(prevGross + bonusDelta);
        const newDed = body.deductions !== undefined ? round2(body.deductions) : round2(prevDed + deductionDelta);
        const newNet = Math.max(0, round2(newGross - newDed));
        const prevBreakdown = (slip.breakdown && typeof slip.breakdown === "object" ? slip.breakdown : {});
        const overrides = Array.isArray(prevBreakdown.manualOverrides) ? prevBreakdown.manualOverrides : [];
        overrides.push({
            at: new Date().toISOString(),
            reason,
            bonusDelta,
            deductionDelta,
            holdPayout,
            previousNet: round2(slip.netSalary),
            newNet,
        });
        const updatedSlip = await db.payslip.update({
            where: { id: slip.id },
            data: {
                grossSalary: newGross,
                deductions: newDed,
                netSalary: newNet,
                status: holdPayout ? "on_hold" : slip.status === "on_hold" && holdPayout === false ? "draft" : slip.status,
                breakdown: {
                    ...prevBreakdown,
                    manualOverrides: overrides,
                    holdPayout: holdPayout ?? prevBreakdown.holdPayout ?? false,
                },
            },
        });
        const allSlips = await db.payslip.findMany({
            where: { tenantId, payrollRunId: run.id },
            select: { grossSalary: true, deductions: true, netSalary: true },
        });
        const runTotals = allSlips.reduce((acc, s) => ({
            g: round2(acc.g + Number(s.grossSalary || 0)),
            d: round2(acc.d + Number(s.deductions || 0)),
            n: round2(acc.n + Number(s.netSalary || 0)),
        }), { g: 0, d: 0, n: 0 });
        await db.payrollRun.update({
            where: { id: run.id },
            data: { totalAmount: runTotals.g, totalDeductions: runTotals.d, totalNet: runTotals.n },
        });
        return { payslip: updatedSlip, runTotals };
    }
    static async getPreApprovalSummary(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run) {
            return {
                run: null,
                funding: { requiredNet: 0, requiredStatutory: 0, totalRequired: 0, availableBalance: 0, sufficient: true, shortfall: 0 },
                blockedTransfers: { count: 0, items: [] },
                readyToApprove: false,
            };
        }
        const [payslips, accounts, guardrails] = await Promise.all([
            db.payslip.findMany({
                where: { tenantId, payrollRunId: run.id },
                include: {
                    employee: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            bankAccount: true,
                            bankIfsc: true,
                            updatedAt: true,
                        },
                    },
                },
            }),
            db.companyBankAccount.findMany({ where: { tenantId, status: "connected" } }),
            this.getGuardrails(tenantId),
        ]);
        let statutoryTotal = 0;
        const blocked = [];
        for (const s of payslips) {
            const bd = (s.breakdown || {});
            const st = extractPayslipStatutory(bd);
            statutoryTotal += st.totalStatutory;
            const reasons = [];
            if (!s.employee?.bankAccount)
                reasons.push("Missing bank account");
            if (!s.employee?.bankIfsc)
                reasons.push("Missing IFSC / routing code");
            if (Number(s.netSalary) <= 0)
                reasons.push("Zero or negative net salary");
            if (s.status === "on_hold" || bd?.holdPayout)
                reasons.push("Payout manually placed on hold");
            if (reasons.length > 0) {
                blocked.push({
                    payslipId: s.id,
                    employeeId: s.employeeId,
                    employeeCode: s.employee?.employeeCode,
                    employeeName: `${s.employee?.firstName || ""} ${s.employee?.lastName || ""}`.trim(),
                    netSalary: round2(s.netSalary),
                    reasons,
                });
            }
        }
        const requiredNet = round2(run.totalNet);
        const requiredStatutory = round2(statutoryTotal);
        const totalRequired = round2(requiredNet + requiredStatutory);
        const payrollAccounts = accounts.filter((a) => a.purpose === "payroll" || a.isPrimary);
        const fundingPool = payrollAccounts.length > 0 ? payrollAccounts : accounts;
        const availableBalance = round2(fundingPool.reduce((sum, a) => sum + Number(a.balance || 0), 0));
        const shortfall = Math.max(0, round2(totalRequired - availableBalance));
        const sufficient = availableBalance >= totalRequired;
        return {
            run: {
                id: run.id,
                periodMonth: run.periodMonth,
                periodYear: run.periodYear,
                approvalStatus: run.approvalStatus,
                employeeCount: run.employeeCount,
                totalGross: round2(run.totalAmount),
                totalNet: requiredNet,
            },
            funding: {
                requiredNet,
                requiredStatutory,
                totalRequired,
                requiredAmount: totalRequired,
                availableBalance,
                sufficient,
                shortfall,
                accountsCount: accounts.length,
            },
            blockedTransfers: {
                count: blocked.length,
                items: blocked,
            },
            requiresDualApproval: requiredNet >= Number(guardrails.requireTwoApproversAbove || 1000000),
            readyToApprove: blocked.length === 0 && payslips.length > 0,
        };
    }
    // =========================================================================
    // 11. BULK PAYMENT, LIVE TRACKING & SMART ROUTING (05, 05b, 05c)
    // =========================================================================
    static async getPayoutRoutingRules(tenantId) {
        let rule = await db.payoutRoutingRule.findUnique({ where: { tenantId } });
        if (!rule) {
            rule = await db.payoutRoutingRule.create({ data: { tenantId } });
        }
        return rule;
    }
    static async updatePayoutRoutingRules(tenantId, body) {
        const data = {};
        if (body.autoPickCheapest !== undefined)
            data.autoPickCheapest = Boolean(body.autoPickCheapest);
        if (body.instantRailLimit !== undefined)
            data.instantRailLimit = Number(body.instantRailLimit);
        if (body.instantFee !== undefined)
            data.instantFee = Number(body.instantFee);
        if (body.sameDayFee !== undefined)
            data.sameDayFee = Number(body.sameDayFee);
        if (body.nextDayFee !== undefined)
            data.nextDayFee = Number(body.nextDayFee);
        if (body.fallbackToSameDay !== undefined)
            data.fallbackToSameDay = Boolean(body.fallbackToSameDay);
        if (body.holdUntilTime !== undefined)
            data.holdUntilTime = String(body.holdUntilTime);
        if (body.rulesJson !== undefined)
            data.rulesJson = body.rulesJson;
        return db.payoutRoutingRule.upsert({
            where: { tenantId },
            create: { tenantId, ...data },
            update: data,
        });
    }
    static async previewPayoutRouting(tenantId, body) {
        const rule = await this.getPayoutRoutingRules(tenantId);
        let transferItems = [];
        if (Array.isArray(body.items) && body.items.length > 0) {
            transferItems = body.items.map((i) => ({
                employeeId: String(i.employeeId || ""),
                name: String(i.name || "Beneficiary"),
                bankName: String(i.bankName || "Bank"),
                amount: round2(i.amount),
            }));
        }
        else if (body.batchId) {
            const batch = await db.bankDisbursementBatch.findFirst({
                where: { id: body.batchId, tenantId },
                include: { items: true },
            });
            transferItems = (batch?.items || []).map((i) => ({
                employeeId: i.employeeId,
                name: i.beneficiaryName,
                bankName: i.ifscCode?.slice(0, 4) || "BANK",
                amount: round2(i.amount),
            }));
        }
        else {
            const run = await this.resolveRun(tenantId, body.payrollRunId);
            if (run) {
                const slips = await db.payslip.findMany({
                    where: { tenantId, payrollRunId: run.id },
                    include: { employee: { select: { firstName: true, lastName: true, bankName: true } } },
                });
                transferItems = slips.map((s) => ({
                    employeeId: s.employeeId,
                    name: `${s.employee?.firstName || ""} ${s.employee?.lastName || ""}`.trim(),
                    bankName: s.employee?.bankName || "Primary Bank",
                    amount: round2(s.netSalary),
                }));
            }
        }
        const railSummary = {
            IMPS: { rail: "IMPS", count: 0, amount: 0, fees: 0 },
            NEFT: { rail: "NEFT", count: 0, amount: 0, fees: 0 },
            RTGS: { rail: "RTGS", count: 0, amount: 0, fees: 0 },
        };
        const routed = transferItems.map((item) => {
            let rail = "NEFT";
            let fee = Number(rule.nextDayFee || 0);
            if (item.amount >= 200000 && !rule.autoPickCheapest) {
                rail = "RTGS";
                fee = Number(rule.sameDayFee || 2.5);
            }
            else if (item.amount <= Number(rule.instantRailLimit || 500000) && !rule.autoPickCheapest) {
                rail = "IMPS";
                fee = Number(rule.instantFee || 5);
            }
            else if (rule.autoPickCheapest) {
                rail = "NEFT";
                fee = Number(rule.nextDayFee || 0);
            }
            railSummary[rail].count += 1;
            railSummary[rail].amount = round2(railSummary[rail].amount + item.amount);
            railSummary[rail].fees = round2(railSummary[rail].fees + fee);
            return { ...item, rail, estimatedFee: round2(fee) };
        });
        const totalFees = round2(routed.reduce((s, r) => s + r.estimatedFee, 0));
        const allInstantFees = round2(routed.length * Number(rule.instantFee || 5));
        return {
            rule,
            totalBeneficiaries: routed.length,
            totalAmount: round2(routed.reduce((s, r) => s + r.amount, 0)),
            totalFees,
            estimatedSavings: Math.max(0, round2(allInstantFees - totalFees)),
            rails: Object.values(railSummary),
            items: routed,
        };
    }
    static async getBatchTracking(tenantId, batchId) {
        const batch = batchId === "latest"
            ? await db.bankDisbursementBatch.findFirst({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                include: { items: true, payrollRun: { select: { id: true, periodMonth: true, periodYear: true } } },
            })
            : await db.bankDisbursementBatch.findFirst({
                where: { id: batchId, tenantId },
                include: { items: true, payrollRun: { select: { id: true, periodMonth: true, periodYear: true } } },
            });
        if (!batch) {
            return { batch: null, stats: { total: 0, settled: 0, processing: 0, pending: 0, failed: 0, progressPct: 0 }, events: [], items: [] };
        }
        const events = await db.bankDisbursementEvent.findMany({
            where: { tenantId, batchId: batch.id },
            orderBy: { occurredAt: "desc" },
            take: 100,
        });
        const items = (batch.items || []).map((i) => ({
            id: i.id,
            employeeId: i.employeeId,
            beneficiaryName: i.beneficiaryName,
            accountNumberMasked: maskAccountNumber(i.accountNumber),
            ifscCode: i.ifscCode,
            amount: round2(i.amount),
            rail: i.rail || i.paymentMode || "NEFT",
            utrNumber: i.utrNumber || i.transactionReference,
            status: i.status,
            failureReason: i.failureReason,
            initiatedAt: i.initiatedAt,
            settledAt: i.settledAt,
            retryCount: i.retryCount || 0,
        }));
        const settled = items.filter((i) => ["settled", "paid", "completed", "success"].includes(i.status)).length;
        const failed = items.filter((i) => ["failed", "returned", "rejected"].includes(i.status)).length;
        const processing = items.filter((i) => ["processing", "initiated", "in_transit"].includes(i.status)).length;
        const pending = Math.max(0, items.length - settled - failed - processing);
        return {
            batch: {
                id: batch.id,
                batchReference: batch.batchReference,
                bankCode: batch.bankCode,
                status: batch.status,
                totalBeneficiaries: batch.totalBeneficiaries,
                totalDisbursementAmount: round2(batch.totalDisbursementAmount),
                currency: batch.currency,
                createdAt: batch.createdAt,
                payrollRun: batch.payrollRun,
            },
            stats: {
                total: items.length,
                settled,
                processing,
                pending,
                failed,
                progressPct: items.length > 0 ? Math.round((settled / items.length) * 100) : 0,
            },
            events,
            items,
        };
    }
    static async retryDisbursementItem(tenantId, batchId, itemId) {
        const batch = await db.bankDisbursementBatch.findFirst({ where: { id: batchId, tenantId } });
        if (!batch)
            throw Object.assign(new Error("Disbursement batch not found"), { status: 404 });
        const item = await db.bankDisbursementItem.findFirst({ where: { id: itemId, batchId: batch.id } });
        if (!item)
            throw Object.assign(new Error("Disbursement item not found"), { status: 404 });
        const rule = await this.getPayoutRoutingRules(tenantId);
        const nextRail = (item.rail || item.paymentMode) === "IMPS" && rule.fallbackToSameDay ? "NEFT" : item.rail || item.paymentMode || "NEFT";
        const utr = `UTR${Date.now().toString().slice(-10)}${Math.floor(100 + Math.random() * 900)}`;
        const updated = await db.bankDisbursementItem.update({
            where: { id: item.id },
            data: {
                status: "processing",
                rail: nextRail,
                utrNumber: utr,
                transactionReference: utr,
                failureReason: null,
                initiatedAt: new Date(),
                retryCount: { increment: 1 },
            },
        });
        const event = await db.bankDisbursementEvent.create({
            data: {
                tenantId,
                batchId: batch.id,
                itemId: item.id,
                status: "retry_initiated",
                message: `Retry #${updated.retryCount} dispatched via ${nextRail} rail for ${item.beneficiaryName}`,
                rail: nextRail,
                utrNumber: utr,
            },
        });
        return { item: updated, event };
    }
    static async getDisbursementOverview(tenantId) {
        const [accounts, batches, latestRun, routingRule] = await Promise.all([
            db.companyBankAccount.findMany({ where: { tenantId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] }),
            db.bankDisbursementBatch.findMany({
                where: { tenantId },
                include: { items: { select: { amount: true, status: true, paymentMode: true, rail: true, ifscCode: true } } },
                orderBy: { createdAt: "desc" },
                take: 12,
            }),
            this.resolveRun(tenantId, "latest"),
            this.getPayoutRoutingRules(tenantId),
        ]);
        const bankSplitsMap = new Map();
        const railSplitsMap = new Map();
        for (const b of batches.slice(0, 1)) {
            for (const item of b.items || []) {
                const bank = String(item.ifscCode || "OTHER").slice(0, 4).toUpperCase();
                const rail = item.rail || item.paymentMode || "NEFT";
                const bCur = bankSplitsMap.get(bank) || { bank, count: 0, amount: 0 };
                bCur.count += 1;
                bCur.amount = round2(bCur.amount + Number(item.amount || 0));
                bankSplitsMap.set(bank, bCur);
                const rCur = railSplitsMap.get(rail) || { rail, count: 0, amount: 0 };
                rCur.count += 1;
                rCur.amount = round2(rCur.amount + Number(item.amount || 0));
                railSplitsMap.set(rail, rCur);
            }
        }
        const totalNet = round2(latestRun?.totalNet || 0);
        const totalDeductions = round2(latestRun?.totalDeductions || 0);
        const sankey = {
            nodes: [
                { id: "treasury", label: accounts[0]?.bankName || "Corporate Payroll Account" },
                { id: "employees", label: "Employee Bank Transfers" },
                { id: "statutory", label: "Statutory & Tax Vault" },
                ...Array.from(railSplitsMap.keys()).map((r) => ({ id: `rail-${r}`, label: `${r} Rail` })),
            ],
            links: [
                { source: "treasury", target: "employees", value: totalNet },
                { source: "treasury", target: "statutory", value: totalDeductions },
                ...Array.from(railSplitsMap.values()).map((r) => ({
                    source: "employees",
                    target: `rail-${r.rail}`,
                    value: r.amount,
                })),
            ],
        };
        const scheduleTimeline = batches.slice(0, 6).map((b) => ({
            id: b.id,
            batchReference: b.batchReference,
            bankCode: b.bankCode,
            amount: round2(b.totalDisbursementAmount),
            beneficiaries: b.totalBeneficiaries,
            status: b.status,
            createdAt: b.createdAt,
        }));
        return {
            accounts,
            routingRule,
            bankSplits: Array.from(bankSplitsMap.values()),
            railSplits: Array.from(railSplitsMap.values()),
            sankey,
            scheduleTimeline,
        };
    }
    // =========================================================================
    // 12. CONTRACTOR PAYMENTS (05d)
    // =========================================================================
    static async listContractors(tenantId) {
        return db.contractorProfile.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
        });
    }
    static async createContractor(tenantId, body) {
        return db.contractorProfile.create({
            data: {
                tenantId,
                name: String(body.name || "Contractor"),
                serviceCategory: String(body.serviceCategory || "Professional Services"),
                email: body.email || null,
                phone: body.phone || null,
                taxId: body.taxId || null,
                bankName: body.bankName || null,
                bankAccountMasked: body.bankAccountMasked || (body.bankAccount ? maskAccountNumber(body.bankAccount) : null),
                ifscOrSwift: body.ifscOrSwift || null,
                withholdingSection: String(body.withholdingSection || "194J"),
                withholdingRatePct: Number(body.withholdingRatePct ?? 10),
                currency: String(body.currency || "INR"),
                status: String(body.status || "active"),
            },
        });
    }
    static async listContractorBatches(tenantId) {
        return db.contractorPaymentBatch.findMany({
            where: { tenantId },
            include: { items: true },
            orderBy: { payDate: "desc" },
        });
    }
    static async createContractorBatch(tenantId, body) {
        const payDate = body.payDate ? new Date(body.payDate) : new Date();
        const depositDueDate = body.depositDueDate
            ? new Date(body.depositDueDate)
            : new Date(Date.UTC(payDate.getUTCFullYear(), payDate.getUTCMonth() + 1, 7));
        const rawItems = Array.isArray(body.items) ? body.items : [];
        const contractorIds = rawItems.map((i) => i.contractorId).filter(Boolean);
        const profiles = contractorIds.length
            ? await db.contractorProfile.findMany({ where: { tenantId, id: { in: contractorIds } } })
            : [];
        const profileMap = new Map(profiles.map((p) => [p.id, p]));
        let totalGross = 0;
        let totalTaxWithheld = 0;
        let totalNet = 0;
        const preparedItems = rawItems.map((item) => {
            const prof = profileMap.get(item.contractorId);
            const gross = round2(item.grossAmount);
            const ratePct = Number(item.taxRatePct ?? prof?.withholdingRatePct ?? 10);
            const tax = item.taxWithheld !== undefined ? round2(item.taxWithheld) : round2((gross * ratePct) / 100);
            const net = round2(gross - tax);
            totalGross = round2(totalGross + gross);
            totalTaxWithheld = round2(totalTaxWithheld + tax);
            totalNet = round2(totalNet + net);
            return {
                tenantId,
                contractorId: item.contractorId || prof?.id || "ad-hoc",
                contractorName: String(item.contractorName || prof?.name || "Contractor"),
                serviceLabel: String(item.serviceLabel || prof?.serviceCategory || "Consulting"),
                grossAmount: gross,
                taxRatePct: ratePct,
                taxWithheld: tax,
                netAmount: net,
                invoiceRef: item.invoiceRef || null,
                status: "pending",
            };
        });
        return db.contractorPaymentBatch.create({
            data: {
                tenantId,
                title: String(body.title || `Contractor Payout ${payDate.toISOString().slice(0, 7)}`),
                payDate,
                depositDueDate,
                totalGross,
                totalTaxWithheld,
                totalNet,
                status: "draft",
                items: { create: preparedItems },
            },
            include: { items: true },
        });
    }
    static async approveContractorBatch(tenantId, batchId, actorEmail) {
        const existing = await db.contractorPaymentBatch.findFirst({ where: { id: batchId, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Contractor batch not found"), { status: 404 });
        await db.contractorPaymentItem.updateMany({ where: { batchId, tenantId }, data: { status: "approved" } });
        return db.contractorPaymentBatch.update({
            where: { id: batchId },
            data: { status: "approved", approvedBy: actorEmail, approvedAt: new Date() },
            include: { items: true },
        });
    }
    static async payContractorBatch(tenantId, batchId) {
        const existing = await db.contractorPaymentBatch.findFirst({ where: { id: batchId, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Contractor batch not found"), { status: 404 });
        await db.contractorPaymentItem.updateMany({ where: { batchId, tenantId }, data: { status: "paid" } });
        return db.contractorPaymentBatch.update({
            where: { id: batchId },
            data: { status: "paid" },
            include: { items: true },
        });
    }
    // =========================================================================
    // 13. PAYSLIPS, TEMPLATES & DELIVERY INSIGHTS (06 - 06d)
    // =========================================================================
    static async getPayslipTemplate(tenantId) {
        let tpl = await db.payslipTemplate.findUnique({ where: { tenantId } });
        if (!tpl) {
            const tenant = await db.tenant.findUnique({ where: { id: tenantId }, select: { name: true, logoUrl: true } });
            tpl = await db.payslipTemplate.create({
                data: {
                    tenantId,
                    name: "Master HRMS Standard Template",
                    logoUrl: tenant?.logoUrl || null,
                    accentColor: "#0D6EFD",
                    signatureName: "Authorized Payroll Signatory",
                    hrNoteText: `Thank you for your contributions at ${tenant?.name || "our organization"}.`,
                    emailSubject: "Your Payslip for {{period}} is Ready",
                    emailBody: "Hi {{employeeName}}, your payslip for {{period}} has been published and is available for download.",
                },
            });
        }
        return tpl;
    }
    static async updatePayslipTemplate(tenantId, body, actorName) {
        const allowed = [
            "name",
            "logoUrl",
            "accentColor",
            "showYtdTotals",
            "showOvertimeDetail",
            "showLeaveBalance",
            "showAuthorizedSignature",
            "signatureName",
            "showHrNote",
            "hrNoteText",
            "showEmployerStatutory",
            "showQrVerify",
            "showMaskedBank",
            "emailSubject",
            "emailBody",
        ];
        const data = {};
        for (const k of allowed) {
            if (body[k] !== undefined)
                data[k] = body[k];
        }
        if (actorName)
            data.updatedByName = actorName;
        return db.payslipTemplate.upsert({
            where: { tenantId },
            create: { tenantId, ...data },
            update: data,
        });
    }
    static async getPayslipDetail(tenantId, payslipId) {
        const slip = await db.payslip.findFirst({
            where: { id: payslipId, tenantId },
            include: {
                employee: {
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
                        bankName: true,
                        bankAccount: true,
                        bankIfsc: true,
                        joinedAt: true,
                        taxRegime: true,
                        department: { select: { name: true } },
                    },
                },
                payrollRun: { select: { id: true, periodMonth: true, periodYear: true, status: true, approvalStatus: true } },
            },
        });
        if (!slip)
            throw Object.assign(new Error("Payslip not found"), { status: 404 });
        const fy = (0, financial_year_1.getFinancialYearFromPeriod)(slip.periodMonth, slip.periodYear);
        const fyPeriods = getFyMonthsForYear(fy);
        const [template, deliveryLogs, fyPayslips, companyProfile] = await Promise.all([
            this.getPayslipTemplate(tenantId),
            db.payslipDeliveryLog.findMany({
                where: { tenantId, payslipId: slip.id },
                orderBy: { createdAt: "desc" },
            }),
            db.payslip.findMany({
                where: {
                    tenantId,
                    employeeId: slip.employeeId,
                    OR: fyPeriods.map((p) => ({ periodMonth: p.month, periodYear: p.year })),
                },
                select: { grossSalary: true, deductions: true, netSalary: true, breakdown: true, periodMonth: true, periodYear: true },
            }),
            db.companyProfile.findUnique({ where: { tenantId } }),
        ]);
        const ytd = fyPayslips.reduce((acc, p) => {
            const bd = (p.breakdown || {});
            return {
                gross: round2(acc.gross + Number(p.grossSalary || 0)),
                deductions: round2(acc.deductions + Number(p.deductions || 0)),
                net: round2(acc.net + Number(p.netSalary || 0)),
                tds: round2(acc.tds + Number(bd?.deductions?.tds || 0)),
                epf: round2(acc.epf + Number(bd?.deductions?.providentFund || 0)),
                employerCost: round2(acc.employerCost + Number(bd?.employerContributions?.totalEmployerCost || 0)),
            };
        }, { gross: 0, deductions: 0, net: 0, tds: 0, epf: 0, employerCost: 0 });
        const bd = (slip.breakdown || {});
        return {
            payslip: {
                ...slip,
                grossSalary: round2(slip.grossSalary),
                deductions: round2(slip.deductions),
                netSalary: round2(slip.netSalary),
            },
            employee: {
                ...slip.employee,
                bankAccountMasked: maskAccountNumber(slip.employee?.bankAccount),
            },
            company: companyProfile
                ? { legalName: companyProfile.legalName, pan: companyProfile.pan, tan: companyProfile.tan, address: companyProfile.registeredAddress }
                : null,
            employerStatutory: bd.employerContributions || { epf: 0, eps: 0, edli: 0, esiEmployer: 0, gratuityAccrual: 0, totalEmployerCost: 0 },
            financialYear: fy,
            ytd,
            template,
            deliveryAudit: deliveryLogs,
        };
    }
    static async getRunDeliveryInsights(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run) {
            return {
                run: null,
                summary: { total: 0, sent: 0, opened: 0, downloaded: 0, bounced: 0, openRatePct: 0, downloadRatePct: 0 },
                channels: [],
                recipients: [],
            };
        }
        const [slips, logs] = await Promise.all([
            db.payslip.findMany({
                where: { tenantId, payrollRunId: run.id },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true } },
                },
            }),
            db.payslipDeliveryLog.findMany({
                where: { tenantId, payrollRunId: run.id },
                orderBy: { createdAt: "desc" },
            }),
        ]);
        const total = slips.length;
        const sent = slips.filter((s) => s.emailSentAt || ["sent", "delivered", "opened", "downloaded"].includes(s.deliveryStatus || "")).length;
        const opened = slips.filter((s) => s.openedAt || ["opened", "downloaded"].includes(s.deliveryStatus || "")).length;
        const downloaded = slips.filter((s) => s.downloadedAt || Number(s.downloadCount || 0) > 0 || s.deliveryStatus === "downloaded").length;
        const bounced = slips.filter((s) => s.deliveryStatus === "bounced" || Boolean(s.bounceReason)).length;
        const channelMap = new Map();
        for (const l of logs) {
            channelMap.set(l.channel, (channelMap.get(l.channel) || 0) + 1);
        }
        return {
            run: { id: run.id, periodMonth: run.periodMonth, periodYear: run.periodYear },
            summary: {
                total,
                sent,
                opened,
                downloaded,
                bounced,
                openRatePct: total > 0 ? round2((opened / total) * 100) : 0,
                downloadRatePct: total > 0 ? round2((downloaded / total) * 100) : 0,
            },
            channels: Array.from(channelMap.entries()).map(([channel, count]) => ({ channel, count })),
            recipients: slips.map((s) => ({
                payslipId: s.id,
                employeeId: s.employeeId,
                employeeCode: s.employee?.employeeCode,
                employeeName: `${s.employee?.firstName || ""} ${s.employee?.lastName || ""}`.trim(),
                email: s.employee?.email,
                channel: s.deliveryChannel || "email",
                status: s.deliveryStatus || "ready",
                emailSentAt: s.emailSentAt,
                openedAt: s.openedAt,
                downloadedAt: s.downloadedAt,
                downloadCount: s.downloadCount || 0,
                bounceReason: s.bounceReason,
            })),
        };
    }
    static async trackPayslipOpen(tenantId, payslipId, action = "open") {
        const slip = await db.payslip.findFirst({ where: { id: payslipId, tenantId } });
        if (!slip)
            throw Object.assign(new Error("Payslip not found"), { status: 404 });
        const now = new Date();
        const isDownload = action === "download";
        const updated = await db.payslip.update({
            where: { id: slip.id },
            data: {
                openedAt: slip.openedAt || now,
                downloadedAt: isDownload ? now : slip.downloadedAt,
                downloadCount: isDownload ? { increment: 1 } : undefined,
                deliveryStatus: isDownload ? "downloaded" : slip.deliveryStatus === "downloaded" ? "downloaded" : "opened",
            },
        });
        await db.payslipDeliveryLog.create({
            data: {
                tenantId,
                payslipId: slip.id,
                payrollRunId: slip.payrollRunId,
                employeeId: slip.employeeId,
                channel: slip.deliveryChannel || "app_push",
                status: isDownload ? "downloaded" : "opened",
                openedAt: now,
                downloadedAt: isDownload ? now : null,
            },
        });
        return updated;
    }
    static async remindPayslip(tenantId, payslipId, channel = "email", options) {
        const slip = await db.payslip.findFirst({
            where: { id: payslipId, tenantId },
            include: { employee: { select: { firstName: true, lastName: true, email: true, phone: true } } },
        });
        if (!slip)
            throw Object.assign(new Error("Payslip not found"), { status: 404 });
        const employeeEmail = String(slip.employee?.email || "").trim();
        if (channel === "email" &&
            options?.recipientEmail &&
            options.recipientEmail.trim() &&
            employeeEmail &&
            options.recipientEmail.trim().toLowerCase() !== employeeEmail.toLowerCase()) {
            throw Object.assign(new Error("Confidential payslip emails can only be sent to the employee's registered email address."), { status: 403, code: "CONFIDENTIAL_PAYSLIP_RECIPIENT" });
        }
        const now = new Date();
        if (channel === "email" && !employeeEmail) {
            const updated = await db.payslip.update({
                where: { id: slip.id },
                data: {
                    deliveryChannel: channel,
                    deliveryStatus: "bounced",
                    bounceReason: "Recipient email address missing",
                },
            });
            const log = await db.payslipDeliveryLog.create({
                data: {
                    tenantId,
                    payslipId: slip.id,
                    payrollRunId: slip.payrollRunId,
                    employeeId: slip.employeeId,
                    channel,
                    status: "bounced",
                    sentAt: null,
                    errorMessage: "Recipient email address missing",
                },
            });
            return { payslip: updated, log, bounced: true };
        }
        let mailResult = null;
        let deliveryError = null;
        if (channel === "email") {
            try {
                const empName = `${slip.employee?.firstName || ""} ${slip.employee?.lastName || ""}`.trim() || "Employee";
                const periodLabel = `${String(slip.periodMonth || "").padStart(2, "0")}/${slip.periodYear || ""}`;
                const builtPdf = await (0, hr_payroll_routes_1.generatePayslipPdfBuffer)(tenantId, slip.id, { markDownloaded: false }).catch(() => null);
                const bodyText = String(options?.message || "").trim() ||
                    `Hello ${empName},\n\nYour confidential payslip for ${periodLabel} is ready and attached.`;
                const escaped = bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>");
                mailResult = await (0, mail_delivery_service_1.sendMail)({
                    tenantId,
                    userId: options?.userId ?? null,
                    actorEmail: options?.actorEmail ?? null,
                    roles: options?.roles || [],
                    isSuperAdmin: Boolean(options?.isSuperAdmin),
                    sourceModule: "payroll",
                    sourceResourceId: slip.id,
                    to: employeeEmail,
                    subject: String(options?.subject || `Confidential Payslip — ${periodLabel}`).trim(),
                    text: bodyText,
                    html: `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;line-height:1.6;"><p>${escaped}</p></div>`,
                    attachments: builtPdf?.buffer
                        ? [{ filename: builtPdf.fileName, content: builtPdf.buffer, contentType: "application/pdf" }]
                        : [],
                    requestedSenderId: options?.requestedSenderId || null,
                    classification: "business",
                });
            }
            catch (err) {
                deliveryError = err?.message || "Failed to dispatch payslip email";
            }
        }
        const finalStatus = deliveryError ? "failed" : "sent";
        const updated = await db.payslip.update({
            where: { id: slip.id },
            data: {
                deliveryChannel: channel,
                deliveryStatus: finalStatus,
                emailSentAt: deliveryError ? slip.emailSentAt : now,
                bounceReason: deliveryError,
            },
        });
        const log = await db.payslipDeliveryLog.create({
            data: {
                tenantId,
                payslipId: slip.id,
                payrollRunId: slip.payrollRunId,
                employeeId: slip.employeeId,
                channel,
                status: finalStatus,
                sentAt: deliveryError ? null : now,
                errorMessage: deliveryError,
            },
        });
        if (deliveryError) {
            throw Object.assign(new Error(deliveryError), { status: 502, payslip: updated, log });
        }
        return {
            payslip: updated,
            log,
            sender: mailResult?.sender || null,
            deliveryId: mailResult?.deliveryId || null,
            fallbackApplied: mailResult?.fallbackApplied || false,
            warning: mailResult?.warning || null,
        };
    }
    static async dispatchRunPayslips(tenantId, runId, body, actor) {
        const run = await this.resolveRun(tenantId, runId);
        if (!run)
            throw Object.assign(new Error("Payroll run not found"), { status: 404 });
        const channel = String(body.channel || "email");
        const template = await this.getPayslipTemplate(tenantId);
        const slips = await db.payslip.findMany({
            where: { tenantId, payrollRunId: run.id },
            include: { employee: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } },
        });
        const now = new Date();
        let sentCount = 0;
        let bouncedCount = 0;
        let failedCount = 0;
        for (const s of slips) {
            const employeeEmail = String(s.employee?.email || "").trim();
            if (channel === "email" && !employeeEmail) {
                bouncedCount += 1;
                await db.payslip.update({
                    where: { id: s.id },
                    data: {
                        templateId: template.id,
                        deliveryChannel: channel,
                        deliveryStatus: "bounced",
                        isPublished: true,
                        publishedAt: s.publishedAt || now,
                        bounceReason: "Missing recipient email address",
                    },
                });
                await db.payslipDeliveryLog.create({
                    data: {
                        tenantId,
                        payslipId: s.id,
                        payrollRunId: run.id,
                        employeeId: s.employeeId,
                        channel,
                        status: "bounced",
                        sentAt: null,
                        errorMessage: "Missing recipient email address",
                    },
                });
                continue;
            }
            let status = "sent";
            let errorMessage = null;
            if (channel === "email") {
                try {
                    const empName = `${s.employee?.firstName || ""} ${s.employee?.lastName || ""}`.trim() || "Employee";
                    const periodLabel = `${String(s.periodMonth || "").padStart(2, "0")}/${s.periodYear || ""}`;
                    const builtPdf = await (0, hr_payroll_routes_1.generatePayslipPdfBuffer)(tenantId, s.id, { markDownloaded: false }).catch(() => null);
                    await (0, mail_delivery_service_1.sendMail)({
                        tenantId,
                        userId: actor?.userId ?? null,
                        actorEmail: actor?.actorEmail ?? null,
                        roles: actor?.roles || [],
                        isSuperAdmin: Boolean(actor?.isSuperAdmin),
                        sourceModule: "payroll",
                        sourceResourceId: s.id,
                        to: employeeEmail,
                        subject: `Confidential Payslip — ${periodLabel}`,
                        text: `Hello ${empName},\n\nYour confidential payslip for ${periodLabel} is ready.`,
                        html: `<p>Hello ${empName},</p><p>Your confidential payslip for <strong>${periodLabel}</strong> is ready.</p>`,
                        attachments: builtPdf?.buffer
                            ? [{ filename: builtPdf.fileName, content: builtPdf.buffer, contentType: "application/pdf" }]
                            : [],
                        requestedSenderId: body?.requestedSenderId || null,
                        classification: "business",
                    });
                }
                catch (err) {
                    status = "failed";
                    errorMessage = err?.message || "Mail delivery failed";
                }
            }
            if (status === "sent")
                sentCount += 1;
            else
                failedCount += 1;
            await db.payslip.update({
                where: { id: s.id },
                data: {
                    templateId: template.id,
                    deliveryChannel: channel,
                    deliveryStatus: status,
                    isPublished: true,
                    publishedAt: s.publishedAt || now,
                    emailSentAt: status === "sent" ? now : s.emailSentAt,
                    bounceReason: errorMessage,
                },
            });
            await db.payslipDeliveryLog.create({
                data: {
                    tenantId,
                    payslipId: s.id,
                    payrollRunId: run.id,
                    employeeId: s.employeeId,
                    channel,
                    status,
                    sentAt: status === "sent" ? now : null,
                    errorMessage,
                },
            });
        }
        return {
            payrollRunId: run.id,
            channel,
            total: slips.length,
            sentCount,
            bouncedCount,
            failedCount,
            dispatchedAt: now.toISOString(),
        };
    }
    // =========================================================================
    // 14. PEOPLE PAYROLL EXTENSIONS (08 - 10b)
    // =========================================================================
    static async getPeopleSummaryMetrics(tenantId) {
        const [employees, latestRun] = await Promise.all([
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    salary: true,
                    employmentType: true,
                    bankAccount: true,
                    bankIfsc: true,
                    pan: true,
                    uan: true,
                    taxRegime: true,
                    department: { select: { id: true, name: true } },
                    salaryAssignments: { where: { isCurrent: true }, take: 1, select: { ctcMonthly: true, ctcAnnual: true } },
                },
            }),
            this.resolveRun(tenantId, "latest"),
        ]);
        const headcount = employees.length;
        let totalMonthlyCtc = 0;
        let bankVerified = 0;
        let panVerified = 0;
        let uanVerified = 0;
        const deptMap = new Map();
        const typeMap = new Map();
        for (const e of employees) {
            const ctc = Number(e.salaryAssignments?.[0]?.ctcMonthly || e.salary || 0);
            totalMonthlyCtc += ctc;
            if (e.bankAccount && e.bankIfsc)
                bankVerified += 1;
            if (e.pan)
                panVerified += 1;
            if (e.uan)
                uanVerified += 1;
            const dName = e.department?.name || "General";
            const d = deptMap.get(dName) || { departmentName: dName, headcount: 0, monthlyPayroll: 0 };
            d.headcount += 1;
            d.monthlyPayroll = round2(d.monthlyPayroll + ctc);
            deptMap.set(dName, d);
            const et = String(e.employmentType || "full_time");
            typeMap.set(et, (typeMap.get(et) || 0) + 1);
        }
        return {
            headcount,
            totalMonthlyCtc: round2(totalMonthlyCtc),
            averageMonthlyCtc: headcount > 0 ? round2(totalMonthlyCtc / headcount) : 0,
            latestRunNet: round2(latestRun?.totalNet || 0),
            compliance: {
                bankVerified,
                bankVerificationPct: headcount > 0 ? Math.round((bankVerified / headcount) * 100) : 100,
                panVerified,
                panVerificationPct: headcount > 0 ? Math.round((panVerified / headcount) * 100) : 100,
                uanVerified,
                uanVerificationPct: headcount > 0 ? Math.round((uanVerified / headcount) * 100) : 100,
            },
            departments: Array.from(deptMap.values()).sort((a, b) => b.monthlyPayroll - a.monthlyPayroll),
            employmentTypes: Array.from(typeMap.entries()).map(([type, count]) => ({ type, count })),
        };
    }
    static async getOrgChartMetrics(tenantId) {
        const employees = await db.employee.findMany({
            where: { tenantId, status: "active" },
            select: {
                id: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                position: true,
                managerId: true,
                salary: true,
                department: { select: { name: true } },
                salaryAssignments: { where: { isCurrent: true }, take: 1, select: { ctcMonthly: true } },
            },
        });
        const childrenByManager = new Map();
        for (const e of employees) {
            if (e.managerId) {
                const list = childrenByManager.get(e.managerId) || [];
                list.push(e);
                childrenByManager.set(e.managerId, list);
            }
        }
        const memo = new Map();
        const calcSubtree = (id, visited = new Set()) => {
            if (memo.has(id))
                return memo.get(id);
            if (visited.has(id))
                return { totalReports: 0, teamPayroll: 0 };
            visited.add(id);
            const directs = childrenByManager.get(id) || [];
            let totalReports = 0;
            let teamPayroll = 0;
            for (const child of directs) {
                const childCtc = Number(child.salaryAssignments?.[0]?.ctcMonthly || child.salary || 0);
                const sub = calcSubtree(child.id, visited);
                totalReports += 1 + sub.totalReports;
                teamPayroll += childCtc + sub.teamPayroll;
            }
            const res = { totalReports, teamPayroll: round2(teamPayroll) };
            memo.set(id, res);
            return res;
        };
        const nodes = employees.map((e) => {
            const ownSalary = round2(e.salaryAssignments?.[0]?.ctcMonthly || e.salary || 0);
            const sub = calcSubtree(e.id);
            return {
                id: e.id,
                employeeCode: e.employeeCode,
                name: `${e.firstName} ${e.lastName}`.trim(),
                position: e.position || "Team Member",
                departmentName: e.department?.name || "General",
                managerId: e.managerId,
                ownMonthlyCtc: ownSalary,
                directReports: (childrenByManager.get(e.id) || []).length,
                totalReports: sub.totalReports,
                rollupMonthlyPayroll: round2(ownSalary + sub.teamPayroll),
            };
        });
        return {
            totalEmployees: nodes.length,
            roots: nodes.filter((n) => !n.managerId).map((n) => n.id),
            nodes,
        };
    }
    static async getLeavePayrollImpact(tenantId, monthParam, yearParam) {
        const now = new Date();
        const month = monthParam || now.getUTCMonth() + 1;
        const year = yearParam || now.getUTCFullYear();
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const periodStart = new Date(Date.UTC(year, month - 1, 1));
        const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
        const [leaves, encashments] = await Promise.all([
            db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "approved",
                    startDate: { lte: periodEnd },
                    endDate: { gte: periodStart },
                },
                include: {
                    leaveType: { select: { name: true, isPaid: true } },
                    employee: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            salary: true,
                            department: { select: { name: true } },
                        },
                    },
                },
            }),
            db.leaveEncashmentRequest.findMany({
                where: { tenantId, payrollPeriodMonth: month, payrollPeriodYear: year },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
            }),
        ]);
        let totalPaidLeaveDays = 0;
        let totalLopDays = 0;
        let totalLopSalaryImpact = 0;
        const items = leaves.map((l) => {
            const days = Number(l.days || 0);
            const isPaid = l.leaveType?.isPaid !== false;
            const monthlySalary = Number(l.employee?.salary || 0);
            const lopImpact = isPaid ? 0 : round2((monthlySalary / daysInMonth) * days);
            if (isPaid)
                totalPaidLeaveDays += days;
            else {
                totalLopDays += days;
                totalLopSalaryImpact = round2(totalLopSalaryImpact + lopImpact);
            }
            return {
                leaveRequestId: l.id,
                employeeId: l.employeeId,
                employeeCode: l.employee?.employeeCode,
                employeeName: `${l.employee?.firstName || ""} ${l.employee?.lastName || ""}`.trim(),
                departmentName: l.employee?.department?.name || "General",
                leaveType: l.leaveType?.name || "Leave",
                isPaid,
                days,
                startDate: l.startDate,
                endDate: l.endDate,
                estimatedLopDeduction: lopImpact,
            };
        });
        const totalEncashmentLiability = round2(encashments.reduce((s, e) => s + Number(e.netPayableAmount ?? e.grossAmount ?? 0), 0));
        return {
            periodMonth: month,
            periodYear: year,
            summary: {
                totalLeaveRequests: items.length,
                totalPaidLeaveDays: round2(totalPaidLeaveDays),
                totalLopDays: round2(totalLopDays),
                totalLopSalaryImpact,
                encashmentCount: encashments.length,
                totalEncashmentLiability,
            },
            items,
            encashments: encashments.map((e) => ({
                id: e.id,
                employeeId: e.employeeId,
                employeeName: `${e.employee?.firstName || ""} ${e.employee?.lastName || ""}`.trim(),
                days: Number(e.approvedDays ?? e.days),
                amount: round2(e.netPayableAmount ?? e.grossAmount),
                status: e.status,
            })),
        };
    }
    static async getEmployeePayrollProfile(tenantId, employeeId) {
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: statutory_builder_common_1.SAFE_EMPLOYEE_SELECT,
        });
        if (!employee)
            throw Object.assign(new Error("Employee not found"), { status: 404 });
        const fy = (0, financial_year_1.getCurrentFinancialYear)();
        const [payslips, loans, ewaRequests, taxDeclaration, costAllocations] = await Promise.all([
            db.payslip.findMany({
                where: { tenantId, employeeId },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                take: 12,
            }),
            db.employeeLoan.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "desc" } }),
            db.ewaDrawdownRequest.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "desc" }, take: 12 }),
            db.employeeTaxDeclaration.findFirst({ where: { tenantId, employeeId, financialYear: fy } }),
            db.employeeCostAllocation.findMany({
                where: { tenantId, employeeId },
                include: { costCenter: true },
            }),
        ]);
        const ytd = payslips.reduce((acc, p) => ({
            gross: round2(acc.gross + Number(p.grossSalary || 0)),
            deductions: round2(acc.deductions + Number(p.deductions || 0)),
            net: round2(acc.net + Number(p.netSalary || 0)),
        }), { gross: 0, deductions: 0, net: 0 });
        return {
            employee: {
                ...employee,
                bankAccountMasked: maskAccountNumber(employee.bankAccount),
            },
            salaryAssignment: employee.salaryAssignments?.[0] || null,
            taxDeclaration,
            costAllocations,
            loans,
            ewaRequests,
            recentPayslips: payslips.map((p) => ({
                id: p.id,
                periodMonth: p.periodMonth,
                periodYear: p.periodYear,
                grossSalary: round2(p.grossSalary),
                deductions: round2(p.deductions),
                netSalary: round2(p.netSalary),
                status: p.status,
                deliveryStatus: p.deliveryStatus,
            })),
            ytd,
        };
    }
    static async getEmployeeCompensationHistory(tenantId, employeeId) {
        const [assignments, promotions, proposals, payslips] = await Promise.all([
            db.employeeSalaryAssignment.findMany({
                where: { tenantId, employeeId },
                include: { structure: { select: { name: true } } },
                orderBy: { effectiveFrom: "desc" },
            }),
            db.promotionRecord.findMany({
                where: { tenantId, employeeId },
                orderBy: { createdAt: "desc" },
            }),
            db.compensationProposal.findMany({
                where: { tenantId, employeeId },
                orderBy: { effectiveDate: "desc" },
            }),
            db.payslip.findMany({
                where: { tenantId, employeeId },
                select: { id: true, periodMonth: true, periodYear: true, grossSalary: true, netSalary: true },
                orderBy: [{ periodYear: "asc" }, { periodMonth: "asc" }],
                take: 24,
            }),
        ]);
        return {
            employeeId,
            assignments: assignments.map((a) => ({
                id: a.id,
                effectiveFrom: a.effectiveFrom,
                effectiveTo: a.effectiveTo,
                ctcMonthly: round2(a.ctcMonthly),
                ctcAnnual: round2(a.ctcAnnual),
                isCurrent: a.isCurrent,
                structureName: a.structure?.name || "Standard",
                remarks: a.remarks,
            })),
            promotions,
            proposals,
            payslipTrend: payslips.map((p) => ({
                id: p.id,
                period: `${String(p.periodMonth).padStart(2, "0")}/${p.periodYear}`,
                gross: round2(p.grossSalary),
                net: round2(p.netSalary),
            })),
        };
    }
    static async simulateEmployeeRaise(tenantId, employeeId, body) {
        const emp = await db.employee.findFirst({ where: { id: employeeId, tenantId }, select: statutory_builder_common_1.SAFE_EMPLOYEE_SELECT });
        if (!emp)
            throw Object.assign(new Error("Employee not found"), { status: 404 });
        const currentMonthlyCtc = Number(emp.salaryAssignments?.[0]?.ctcMonthly || emp.salary || 25000);
        let proposedMonthlyCtc = currentMonthlyCtc;
        if (body.newMonthlyCtc !== undefined)
            proposedMonthlyCtc = Number(body.newMonthlyCtc);
        else if (body.newAnnualCtc !== undefined)
            proposedMonthlyCtc = Number(body.newAnnualCtc) / 12;
        else if (body.raisePct !== undefined)
            proposedMonthlyCtc = currentMonthlyCtc * (1 + Number(body.raisePct) / 100);
        proposedMonthlyCtc = Math.max(0, round2(proposedMonthlyCtc));
        const attCtx = { totalWorkingDays: 30, payableDays: 30, presentDays: 30, halfDays: 0, approvedLeaveDays: 0, lossOfPayDays: 0, prorationFactor: 1 };
        const now = new Date();
        const baseCtx = {
            id: emp.id,
            employeeCode: emp.employeeCode,
            firstName: emp.firstName,
            lastName: emp.lastName || "",
            email: emp.email,
            state: emp.workStateCode || emp.state || "MH",
            pfEligible: emp.pfEligible,
            esiEligible: emp.esiEligible,
            ptEligible: emp.ptEligible ?? true,
            tdsEligible: emp.tdsEligible ?? true,
            taxRegime: (body.taxRegime || emp.taxRegime || "new"),
        };
        const before = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({ ...baseCtx, baseMonthlyCtc: currentMonthlyCtc }, attCtx, {
            periodMonth: now.getUTCMonth() + 1,
            periodYear: now.getUTCFullYear(),
        });
        const after = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({ ...baseCtx, baseMonthlyCtc: proposedMonthlyCtc }, attCtx, {
            periodMonth: now.getUTCMonth() + 1,
            periodYear: now.getUTCFullYear(),
        });
        return {
            employeeId,
            raisePct: currentMonthlyCtc > 0 ? round2(((proposedMonthlyCtc - currentMonthlyCtc) / currentMonthlyCtc) * 100) : 0,
            before,
            after,
            delta: {
                monthlyCtc: round2(proposedMonthlyCtc - currentMonthlyCtc),
                annualCtc: round2((proposedMonthlyCtc - currentMonthlyCtc) * 12),
                monthlyNet: round2(after.netPay - before.netPay),
                monthlyTax: round2(after.deductions.tds - before.deductions.tds),
                monthlyEmployerCost: round2(after.employerContributions.totalEmployerCost - before.employerContributions.totalEmployerCost),
            },
        };
    }
    static async previewFirstPayslip(tenantId, body) {
        const joinDate = body.joinDate ? new Date(body.joinDate) : new Date();
        const month = joinDate.getUTCMonth() + 1;
        const year = joinDate.getUTCFullYear();
        const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const payableDays = Math.max(1, totalDays - joinDate.getUTCDate() + 1);
        const prorationFactor = payableDays / totalDays;
        const monthlyCtc = body.monthlyCtc
            ? Number(body.monthlyCtc)
            : body.annualCtc
                ? Number(body.annualCtc) / 12
                : 50000;
        const breakdown = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({
            id: "preview-new-hire",
            employeeCode: "PREVIEW",
            firstName: String(body.firstName || "New"),
            lastName: String(body.lastName || "Joiner"),
            email: String(body.email || "preview@company.com"),
            baseMonthlyCtc: monthlyCtc,
            state: String(body.state || "MH"),
            pfEligible: body.pfEligible !== false,
            esiEligible: body.esiEligible !== false,
            ptEligible: body.ptEligible !== false,
            tdsEligible: body.tdsEligible !== false,
            taxRegime: (body.taxRegime || "new"),
        }, {
            totalWorkingDays: totalDays,
            payableDays,
            presentDays: payableDays,
            halfDays: 0,
            approvedLeaveDays: 0,
            lossOfPayDays: totalDays - payableDays,
            prorationFactor,
        }, { periodMonth: month, periodYear: year });
        return {
            joinDate: joinDate.toISOString().slice(0, 10),
            periodMonth: month,
            periodYear: year,
            totalDays,
            payableDays,
            prorationFactor: round2(prorationFactor),
            breakdown,
        };
    }
    static async listFinalPay(tenantId) {
        const [settlements, exits] = await Promise.all([
            db.fnfSettlement.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
            db.employeeExit.findMany({
                where: { tenantId },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, joinedAt: true } },
                    checklists: true,
                },
                orderBy: { lastWorkingDay: "desc" },
            }),
        ]);
        const settlementByExit = new Map();
        for (const s of settlements) {
            if (s.exitId)
                settlementByExit.set(s.exitId, s);
        }
        const pendingExits = exits
            .filter((ex) => !settlementByExit.has(ex.id))
            .map((ex) => ({
            exitId: ex.id,
            employeeId: ex.employeeId,
            employeeCode: ex.employee?.employeeCode,
            employeeName: `${ex.employee?.firstName || ""} ${ex.employee?.lastName || ""}`.trim(),
            lastWorkingDay: ex.lastWorkingDay,
            resignationReason: ex.reason,
            exitStatus: ex.status,
            fnfStatus: ex.fnfSettlementStatus || "pending",
        }));
        return { settlements, pendingExits };
    }
    static async createOrCalculateFinalPay(tenantId, exitOrEmployeeId, body) {
        let exitRecord = null;
        if (exitOrEmployeeId) {
            exitRecord = await db.employeeExit.findFirst({
                where: { tenantId, OR: [{ id: exitOrEmployeeId }, { employeeId: exitOrEmployeeId }] },
                include: { employee: { select: statutory_builder_common_1.SAFE_EMPLOYEE_SELECT }, checklists: true },
            });
        }
        const employeeId = exitRecord?.employeeId || body.employeeId;
        if (!employeeId)
            throw Object.assign(new Error("employeeId or exitId is required"), { status: 400 });
        const emp = exitRecord?.employee ||
            (await db.employee.findFirst({ where: { id: employeeId, tenantId }, select: statutory_builder_common_1.SAFE_EMPLOYEE_SELECT }));
        if (!emp)
            throw Object.assign(new Error("Employee not found"), { status: 404 });
        const lastWorkingDay = new Date(body.lastWorkingDay || exitRecord?.lastWorkingDay || new Date());
        const joinedAt = emp.joinedAt ? new Date(emp.joinedAt) : new Date(lastWorkingDay.getTime() - 365 * 86400_000);
        const serviceMonths = Math.max(0, (lastWorkingDay.getUTCFullYear() - joinedAt.getUTCFullYear()) * 12 +
            (lastWorkingDay.getUTCMonth() - joinedAt.getUTCMonth()));
        const completedYears = Math.floor(serviceMonths / 12);
        // FIX-032: Pull real active salary assignment + BASIC component, EL leave balance, Sec 10(10)/10(10AA) exemptions & slab TDS
        const activeAssignment = await db.employeeSalaryAssignment
            .findFirst({
            where: { tenantId, employeeId: emp.id, isCurrent: true },
            include: { items: { include: { component: true } } },
        })
            .catch(() => null);
        const monthlyCtc = Number(activeAssignment?.ctcMonthly || emp.salaryAssignments?.[0]?.ctcMonthly || emp.salary || 0);
        const basicItem = Array.isArray(activeAssignment?.items)
            ? activeAssignment.items.find((it) => {
                const code = String(it?.component?.code || "").toUpperCase();
                const name = String(it?.component?.name || "").toLowerCase();
                return code === "BASIC" || code === "BASIC_SALARY" || name === "basic" || name === "basic salary";
            })
            : null;
        const lastBasic = basicItem && Number(basicItem.monthlyAmount || 0) > 0
            ? round2(Number(basicItem.monthlyAmount))
            : round2(monthlyCtc * 0.5);
        const monthDays = new Date(Date.UTC(lastWorkingDay.getUTCFullYear(), lastWorkingDay.getUTCMonth() + 1, 0)).getUTCDate();
        const proratedDays = Math.min(monthDays, lastWorkingDay.getUTCDate());
        const proratedSalary = body.proratedSalary !== undefined ? round2(body.proratedSalary) : round2((monthlyCtc / monthDays) * proratedDays);
        let leaveEncashmentDays = body.leaveEncashmentDays !== undefined ? Number(body.leaveEncashmentDays) : 0;
        if (body.leaveEncashmentDays === undefined && db.leaveBalance?.findMany) {
            const bals = await db.leaveBalance
                .findMany({
                where: { tenantId, employeeId: emp.id, year: lastWorkingDay.getUTCFullYear() },
                include: { leaveType: { select: { name: true, code: true } } },
            })
                .catch(() => []);
            const elBal = bals.find((b) => {
                const nm = `${b?.leaveType?.code || ""} ${b?.leaveType?.name || ""}`.toLowerCase();
                return nm.includes("el") || nm.includes("earned") || nm.includes("privilege") || nm.includes("pl");
            });
            if (elBal) {
                leaveEncashmentDays = Math.max(0, Number(elBal.remaining ?? elBal.available ?? elBal.balance ?? 0));
            }
        }
        const leaveEncashment = body.leaveEncashment !== undefined
            ? round2(body.leaveEncashment)
            : round2((lastBasic / 26) * leaveEncashmentDays);
        // Payment of Gratuity Act, 1972: (15 * lastBasic * completedYears) / 26 if >= 4y 10m (58 months)
        const gratuityAmount = body.gratuityAmount !== undefined
            ? round2(body.gratuityAmount)
            : serviceMonths >= 58
                ? round2((15 * lastBasic * Math.max(5, completedYears)) / 26)
                : 0;
        const [activeLoans, unrecoveredEwa, approvedClaims] = await Promise.all([
            db.employeeLoan.findMany({ where: { tenantId, employeeId: emp.id, status: "active", outstandingBalance: { gt: 0 } } }),
            db.ewaDrawdownRequest.findMany({ where: { tenantId, employeeId: emp.id, status: "disbursed", recoveredAt: null } }),
            db.expenseClaim.findMany({ where: { tenantId, employeeId: emp.id, status: "finance_approved", payrollRunId: null } }),
        ]);
        const bonusOrReimbursement = body.bonusOrReimbursement !== undefined
            ? round2(body.bonusOrReimbursement)
            : round2(approvedClaims.reduce((s, c) => s + Number(c.amount || 0), 0));
        const loanRecovery = body.loanRecovery !== undefined
            ? round2(body.loanRecovery)
            : round2(activeLoans.reduce((s, l) => s + Number(l.outstandingBalance || 0), 0));
        const advanceRecovery = body.advanceRecovery !== undefined
            ? round2(body.advanceRecovery)
            : round2(unrecoveredEwa.reduce((s, e) => s + Number(e.requestedAmountInr || 0), 0));
        const noticeBuyoutAmount = round2(body.noticeBuyoutAmount ?? 0);
        const totalPaid = round2(proratedSalary + leaveEncashment + gratuityAmount + bonusOrReimbursement);
        // Sec 10(10) Gratuity exemption (cap ₹20,00,000) & Sec 10(10AA) Leave Encashment exemption (cap ₹25,00,000)
        const exemptGratuity = Math.min(gratuityAmount, 2000000);
        const exemptLeaveEncashment = Math.min(leaveEncashment, 2500000);
        const taxablePortion = Math.max(0, totalPaid - exemptGratuity - exemptLeaveEncashment);
        const regime = String(activeAssignment?.taxRegime || emp.taxRegime || "new").toLowerCase() === "old" ? "old" : "new";
        const tdsCalc = (0, payroll_engine_service_1.calculateAnnualTDS)(Math.max(monthlyCtc * 12, taxablePortion), regime);
        const effectiveRate = monthlyCtc * 12 > 0 ? tdsCalc.totalAnnualTds / (monthlyCtc * 12) : 0;
        const taxDeduction = body.taxDeduction !== undefined ? round2(body.taxDeduction) : round2(taxablePortion * effectiveRate);
        const totalDeducted = round2(noticeBuyoutAmount + loanRecovery + advanceRecovery + taxDeduction);
        const netPayable = round2(totalPaid - totalDeducted);
        const checklistJson = body.checklistJson ?? [
            { key: "it", label: "IT Asset Return", cleared: Boolean(exitRecord?.itClearance) },
            { key: "finance", label: "Finance & Expense Clearance", cleared: Boolean(exitRecord?.financeClearance) },
            { key: "hr", label: "HR Exit Interview", cleared: Boolean(exitRecord?.hrClearance) },
            { key: "admin", label: "ID Card & Access Revoked", cleared: Boolean(exitRecord?.adminClearance) },
        ];
        const documentsJson = body.documentsJson ?? [
            { key: "fnf_statement", label: "Full & Final Settlement Statement", ready: true },
            { key: "relieving_letter", label: "Relieving & Experience Letter", ready: Boolean(exitRecord?.relievingLetterCode) },
            { key: "form_16", label: "Provisional Form 16 / Tax Certificate", ready: true },
        ];
        const existing = exitRecord
            ? await db.fnfSettlement.findFirst({ where: { tenantId, exitId: exitRecord.id } })
            : await db.fnfSettlement.findFirst({ where: { tenantId, employeeId: emp.id, status: "draft" } });
        const payload = {
            tenantId,
            exitId: exitRecord?.id || body.exitId || null,
            employeeId: emp.id,
            employeeName: `${emp.firstName} ${emp.lastName || ""}`.trim(),
            lastWorkingDay,
            resignationReason: body.resignationReason || exitRecord?.reason || "Resignation",
            serviceMonths,
            proratedSalary,
            leaveEncashment,
            gratuityAmount,
            bonusOrReimbursement,
            noticeBuyoutAmount,
            loanRecovery,
            advanceRecovery,
            taxDeduction,
            totalPaid,
            totalDeducted,
            netPayable,
            checklistJson,
            documentsJson,
            payoutDate: body.payoutDate ? new Date(body.payoutDate) : null,
            status: existing?.status || "draft",
        };
        if (existing) {
            return db.fnfSettlement.update({ where: { id: existing.id }, data: payload });
        }
        return db.fnfSettlement.create({ data: payload });
    }
    static async approveFinalPay(tenantId, exitOrSettlementId, actorEmail) {
        let settlement = await db.fnfSettlement.findFirst({
            where: { tenantId, OR: [{ id: exitOrSettlementId }, { exitId: exitOrSettlementId }] },
        });
        if (!settlement) {
            settlement = await this.createOrCalculateFinalPay(tenantId, exitOrSettlementId, {});
        }
        const updated = await db.fnfSettlement.update({
            where: { id: settlement.id },
            data: { status: "approved", approvedBy: actorEmail, payoutDate: settlement.payoutDate || new Date() },
        });
        if (updated.exitId) {
            await db.employeeExit
                .update({
                where: { id: updated.exitId },
                data: { fnfSettlementAmount: updated.netPayable, fnfSettlementStatus: "approved" },
            })
                .catch(() => { });
        }
        return updated;
    }
    // =========================================================================
    // 15. PAY SETUP, SHIFT RULES, TAX TRUE-UP & TREASURY (11 - 13b)
    // =========================================================================
    static async reorderSalaryComponents(tenantId, body) {
        const items = Array.isArray(body.order)
            ? body.order
            : Array.isArray(body.ids)
                ? body.ids.map((id, idx) => ({ id, sortOrder: idx + 1 }))
                : [];
        await db.$transaction(items.map((item, idx) => db.salaryComponent.updateMany({
            where: { id: item.id, tenantId },
            data: {
                sortOrder: item.sortOrder ?? idx + 1,
                ...(item.glAccountCode !== undefined ? { glAccountCode: item.glAccountCode } : {}),
            },
        })));
        return db.salaryComponent.findMany({
            where: { tenantId },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });
    }
    static async listShiftRules(tenantId) {
        return db.shiftAllowanceRule.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
    }
    static async createShiftRule(tenantId, body) {
        return db.shiftAllowanceRule.create({
            data: {
                tenantId,
                name: String(body.name || "Night Shift Allowance"),
                version: 1,
                isActive: body.isActive !== false,
                departmentsJson: body.departmentsJson ?? body.departments ?? null,
                shiftWindow: String(body.shiftWindow || "night"),
                shiftStart: String(body.shiftStart || "22:00"),
                shiftEnd: String(body.shiftEnd || "06:00"),
                ratePerShift: round2(body.ratePerShift ?? 350),
                monthlyCap: body.monthlyCap !== undefined && body.monthlyCap !== null ? round2(body.monthlyCap) : null,
                minDaysWorked: Number(body.minDaysWorked ?? 0),
                excludeEmploymentTypes: body.excludeEmploymentTypes ?? null,
                taxable: body.taxable !== false,
                includeInPf: Boolean(body.includeInPf),
                includeInBonusBase: Boolean(body.includeInBonusBase),
                prorateByShifts: body.prorateByShifts !== false,
                historyJson: [{ version: 1, at: new Date().toISOString(), ratePerShift: round2(body.ratePerShift ?? 350) }],
            },
        });
    }
    static async updateShiftRule(tenantId, id, body) {
        const existing = await db.shiftAllowanceRule.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Shift allowance rule not found"), { status: 404 });
        const nextVersion = Number(existing.version || 1) + 1;
        const prevHistory = Array.isArray(existing.historyJson) ? existing.historyJson : [];
        const nextRate = body.ratePerShift !== undefined ? round2(body.ratePerShift) : existing.ratePerShift;
        return db.shiftAllowanceRule.update({
            where: { id },
            data: {
                name: body.name !== undefined ? String(body.name) : existing.name,
                version: nextVersion,
                isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
                departmentsJson: body.departmentsJson !== undefined ? body.departmentsJson : existing.departmentsJson,
                shiftWindow: body.shiftWindow !== undefined ? String(body.shiftWindow) : existing.shiftWindow,
                shiftStart: body.shiftStart !== undefined ? String(body.shiftStart) : existing.shiftStart,
                shiftEnd: body.shiftEnd !== undefined ? String(body.shiftEnd) : existing.shiftEnd,
                ratePerShift: nextRate,
                monthlyCap: body.monthlyCap !== undefined ? (body.monthlyCap === null ? null : round2(body.monthlyCap)) : existing.monthlyCap,
                minDaysWorked: body.minDaysWorked !== undefined ? Number(body.minDaysWorked) : existing.minDaysWorked,
                excludeEmploymentTypes: body.excludeEmploymentTypes !== undefined ? body.excludeEmploymentTypes : existing.excludeEmploymentTypes,
                taxable: body.taxable !== undefined ? Boolean(body.taxable) : existing.taxable,
                includeInPf: body.includeInPf !== undefined ? Boolean(body.includeInPf) : existing.includeInPf,
                includeInBonusBase: body.includeInBonusBase !== undefined ? Boolean(body.includeInBonusBase) : existing.includeInBonusBase,
                prorateByShifts: body.prorateByShifts !== undefined ? Boolean(body.prorateByShifts) : existing.prorateByShifts,
                historyJson: [...prevHistory, { version: nextVersion, at: new Date().toISOString(), ratePerShift: nextRate }],
            },
        });
    }
    static async deleteShiftRule(tenantId, id) {
        const existing = await db.shiftAllowanceRule.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Shift allowance rule not found"), { status: 404 });
        await db.shiftAllowanceRule.delete({ where: { id } });
        return { deleted: true, id };
    }
    static async previewShiftRule(tenantId, body) {
        const now = new Date();
        const month = Number(body.periodMonth || now.getUTCMonth() + 1);
        const year = Number(body.periodYear || now.getUTCFullYear());
        const periodStart = new Date(Date.UTC(year, month - 1, 1));
        const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
        const rule = body.ruleId
            ? await db.shiftAllowanceRule.findFirst({ where: { id: body.ruleId, tenantId } })
            : {
                name: body.name || "Draft Rule",
                shiftWindow: body.shiftWindow || "night",
                ratePerShift: round2(body.ratePerShift ?? 350),
                monthlyCap: body.monthlyCap ? round2(body.monthlyCap) : null,
                minDaysWorked: Number(body.minDaysWorked ?? 0),
                departmentsJson: body.departmentsJson ?? null,
                excludeEmploymentTypes: body.excludeEmploymentTypes ?? null,
            };
        if (!rule)
            throw Object.assign(new Error("Shift rule not found"), { status: 404 });
        const rosters = await db.shiftRoster.findMany({
            where: { tenantId, rosterDate: { gte: periodStart, lte: periodEnd } },
            include: {
                shift: true,
                employee: {
                    select: {
                        id: true,
                        employeeCode: true,
                        firstName: true,
                        lastName: true,
                        departmentId: true,
                        employmentType: true,
                        department: { select: { name: true } },
                    },
                },
            },
        });
        const allowedDepts = Array.isArray(rule.departmentsJson) && rule.departmentsJson.length > 0 ? new Set(rule.departmentsJson) : null;
        const excludedTypes = new Set(Array.isArray(rule.excludeEmploymentTypes) ? rule.excludeEmploymentTypes : []);
        const byEmp = new Map();
        for (const r of rosters) {
            if (!r.employee || !r.shift)
                continue;
            if (allowedDepts && !allowedDepts.has(r.employee.departmentId))
                continue;
            if (excludedTypes.has(String(r.employee.employmentType || "")))
                continue;
            if (!shiftMatchesWindow(r.shift.startTime, r.shift.endTime, rule.shiftWindow))
                continue;
            const cur = byEmp.get(r.employeeId) || { emp: r.employee, qualifyingShifts: 0 };
            cur.qualifyingShifts += 1;
            byEmp.set(r.employeeId, cur);
        }
        let totalPayout = 0;
        let cappedCount = 0;
        const employees = [];
        for (const { emp, qualifyingShifts } of byEmp.values()) {
            if (qualifyingShifts < Number(rule.minDaysWorked || 0))
                continue;
            const rawAmt = round2(qualifyingShifts * Number(rule.ratePerShift || 0));
            const capped = rule.monthlyCap !== null && rule.monthlyCap !== undefined && rawAmt > Number(rule.monthlyCap);
            const finalAmt = capped ? round2(rule.monthlyCap) : rawAmt;
            if (capped)
                cappedCount += 1;
            totalPayout = round2(totalPayout + finalAmt);
            employees.push({
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName || ""}`.trim(),
                departmentName: emp.department?.name || "General",
                qualifyingShifts,
                amount: finalAmt,
                capped,
            });
        }
        return {
            periodMonth: month,
            periodYear: year,
            eligibleEmployeesCount: employees.length,
            cappedCount,
            estimatedTotalPayout: totalPayout,
            employees,
        };
    }
    static async getYearEndTaxTrueUp(tenantId, fyParam) {
        const financialYear = fyParam || (0, financial_year_1.getCurrentFinancialYear)();
        const fyMonths = getFyMonthsForYear(financialYear);
        const now = new Date();
        const currentMonth = now.getUTCMonth() + 1;
        const remainingMonths = currentMonth >= 4 ? Math.max(1, 15 - currentMonth + 1) : Math.max(1, 4 - currentMonth);
        const [employees, declarations, fyPayslips] = await Promise.all([
            db.employee.findMany({
                where: { tenantId, status: "active" },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    salary: true,
                    taxRegime: true,
                    tdsEligible: true,
                    department: { select: { name: true } },
                    salaryAssignments: { where: { isCurrent: true }, take: 1, select: { ctcAnnual: true, ctcMonthly: true } },
                },
            }),
            db.employeeTaxDeclaration.findMany({ where: { tenantId, financialYear } }),
            db.payslip.findMany({
                where: {
                    tenantId,
                    isPublished: true,
                    OR: fyMonths.map((p) => ({ periodMonth: p.month, periodYear: p.year })),
                },
                select: { employeeId: true, grossSalary: true, breakdown: true, isPublished: true },
            }),
        ]);
        const declByEmp = new Map(declarations.map((d) => [d.employeeId, d]));
        const ytdByEmp = new Map();
        for (const p of fyPayslips) {
            const cur = ytdByEmp.get(p.employeeId) || { gross: 0, tds: 0, months: 0 };
            const st = extractPayslipStatutory(p.breakdown);
            cur.gross = round2(cur.gross + Number(p.grossSalary || 0));
            cur.tds = round2(cur.tds + st.eeTds);
            cur.months += 1;
            ytdByEmp.set(p.employeeId, cur);
        }
        let totalAnnualLiability = 0;
        let totalDeductedYtd = 0;
        let totalShortfall = 0;
        let totalExcess = 0;
        const rows = employees.map((emp) => {
            const ytd = ytdByEmp.get(emp.id) || { gross: 0, tds: 0, months: 0 };
            const monthlyCtc = Number(emp.salaryAssignments?.[0]?.ctcMonthly || emp.salary || 0);
            const projectedAnnualGross = ytd.months > 0 ? round2(ytd.gross + monthlyCtc * Math.max(0, 12 - ytd.months)) : round2(monthlyCtc * 12);
            const decl = declByEmp.get(emp.id);
            const regime = (decl?.taxRegime || emp.taxRegime || "new");
            const taxCalc = emp.tdsEligible !== false
                ? (0, payroll_engine_service_1.calculateAnnualTDS)(projectedAnnualGross, regime, decl || undefined, {
                    isResident: true,
                    tdsAlreadyDeducted: ytd.tds,
                    remainingPeriods: remainingMonths,
                    redistributeRemaining: true,
                })
                : { totalAnnualTds: 0, monthlyTdsDeduction: 0 };
            const annualLiability = round2(taxCalc.totalAnnualTds);
            const variance = round2(annualLiability - ytd.tds);
            totalAnnualLiability = round2(totalAnnualLiability + annualLiability);
            totalDeductedYtd = round2(totalDeductedYtd + ytd.tds);
            if (variance > 0)
                totalShortfall = round2(totalShortfall + variance);
            else
                totalExcess = round2(totalExcess + Math.abs(variance));
            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName || ""}`.trim(),
                departmentName: emp.department?.name || "General",
                taxRegime: regime,
                declarationStatus: decl?.status || "not_submitted",
                projectedAnnualGross,
                annualTaxLiability: annualLiability,
                tdsDeductedYtd: ytd.tds,
                remainingVariance: variance,
                recommendedMonthlyTds: round2(Math.max(0, variance) / remainingMonths),
                status: variance > 100 ? "shortfall" : variance < -100 ? "excess_refund" : "balanced",
            };
        });
        return {
            financialYear,
            remainingMonths,
            summary: {
                employeeCount: rows.length,
                totalAnnualLiability,
                totalDeductedYtd,
                totalShortfall,
                totalExcess,
            },
            employees: rows,
        };
    }
    static async applyYearEndTaxTrueUp(tenantId, body) {
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const report = await this.getYearEndTaxTrueUp(tenantId, body.financialYear);
        const selectedIds = Array.isArray(body.employeeIds) && body.employeeIds.length > 0 ? new Set(body.employeeIds) : null;
        const applied = [];
        for (const row of report.employees) {
            if (selectedIds && !selectedIds.has(row.employeeId))
                continue;
            if (Math.abs(row.remainingVariance) < 1)
                continue;
            const isShortfall = row.remainingVariance > 0;
            const amount = round2(isShortfall ? row.recommendedMonthlyTds : Math.abs(row.remainingVariance));
            const rec = await db.payrollVariableInput.create({
                data: {
                    tenantId,
                    payrollRunId: body.payrollRunId || null,
                    periodMonth,
                    periodYear,
                    employeeId: row.employeeId,
                    employeeCode: row.employeeCode,
                    inputType: isShortfall ? "deduction" : "allowance",
                    label: isShortfall ? `FY ${report.financialYear} Tax True-Up Deduction` : `FY ${report.financialYear} Tax True-Up Refund`,
                    amount,
                    currency: "INR",
                    status: "validated",
                    metadata: { source: "tax_true_up", financialYear: report.financialYear },
                },
            });
            applied.push(rec);
        }
        return {
            financialYear: report.financialYear,
            periodMonth,
            periodYear,
            appliedCount: applied.length,
            items: applied,
        };
    }
    static async getStatutoryProgramsSummary(tenantId) {
        const [rules, filings, latestRun] = await Promise.all([
            db.statutoryRule.findMany({
                where: { OR: [{ tenantId, isActive: true }, { isGlobal: true, isActive: true }] },
                orderBy: { effectiveFrom: "desc" },
            }),
            db.statutoryReturnFiling.findMany({
                where: { tenantId },
                orderBy: [{ wageYear: "desc" }, { wageMonth: "desc" }],
                take: 24,
            }),
            this.resolveRun(tenantId, "latest"),
        ]);
        const slips = latestRun
            ? await db.payslip.findMany({ where: { tenantId, payrollRunId: latestRun.id }, select: { breakdown: true } })
            : [];
        const totals = { EPF: 0, ESI: 0, PT: 0, TDS: 0, LWF: 0, GRATUITY: 0 };
        for (const s of slips) {
            const bd = (s.breakdown || {});
            totals.EPF += Number(bd?.deductions?.providentFund || 0) + Number(bd?.employerContributions?.epf || 0) + Number(bd?.employerContributions?.eps || 0);
            totals.ESI += Number(bd?.deductions?.esi || 0) + Number(bd?.employerContributions?.esiEmployer || 0);
            totals.PT += Number(bd?.deductions?.professionalTax || 0);
            totals.TDS += Number(bd?.deductions?.tds || 0);
            totals.LWF += Number(bd?.deductions?.lwf || 0) + Number(bd?.employerContributions?.lwfEmployer || 0);
            totals.GRATUITY += Number(bd?.employerContributions?.gratuityAccrual || 0);
        }
        const programs = [
            { code: "EPF", name: "Employees' Provident Fund (EPF & EPS)", monthlyLiability: round2(totals.EPF), dueDay: 15, authority: "EPFO" },
            { code: "ESI", name: "Employees' State Insurance (ESIC)", monthlyLiability: round2(totals.ESI), dueDay: 15, authority: "ESIC" },
            { code: "TDS", name: "Salary Withholding Tax (Sec 392)", monthlyLiability: round2(totals.TDS), dueDay: 7, authority: "Income Tax Dept" },
            { code: "PT", name: "State Professional Tax", monthlyLiability: round2(totals.PT), dueDay: 20, authority: "State Commercial Tax" },
            { code: "LWF", name: "Labour Welfare Fund", monthlyLiability: round2(totals.LWF), dueDay: 28, authority: "State Labour Board" },
            { code: "GRATUITY", name: "Gratuity Act Accrual (1972)", monthlyLiability: round2(totals.GRATUITY), dueDay: 30, authority: "Internal Reserve" },
        ].map((p) => {
            const matchingRule = rules.find((r) => String(r.ruleType || "").toUpperCase().includes(p.code));
            const latestFiling = filings.find((f) => String(f.returnType || "").toUpperCase().includes(p.code));
            return {
                ...p,
                activeRuleVersion: matchingRule?.version || 1,
                ruleVerified: matchingRule ? Boolean(matchingRule.isVerified) : true,
                latestFilingStatus: latestFiling?.status || "pending",
                latestChallanTrrn: latestFiling?.challanTrrn || null,
            };
        });
        return {
            latestPeriod: latestRun ? `${String(latestRun.periodMonth).padStart(2, "0")}/${latestRun.periodYear}` : null,
            totalMonthlyStatutory: round2(Object.values(totals).reduce((a, b) => a + b, 0)),
            programs,
            recentFilings: filings.slice(0, 10),
        };
    }
    static async listTreasuryAccounts(tenantId) {
        return db.companyBankAccount.findMany({
            where: { tenantId },
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        });
    }
    static async createTreasuryAccount(tenantId, body) {
        if (body.isPrimary) {
            await db.companyBankAccount.updateMany({ where: { tenantId, isPrimary: true }, data: { isPrimary: false } });
        }
        const rawNum = body.accountNumber ? String(body.accountNumber) : null;
        return db.companyBankAccount.create({
            data: {
                tenantId,
                bankName: String(body.bankName || "Corporate Bank"),
                accountLabel: String(body.accountLabel || "Payroll Operating Account"),
                accountNumberMasked: body.accountNumberMasked || maskAccountNumber(rawNum),
                accountNumberHash: rawNum ? crypto_1.default.createHash("sha256").update(rawNum).digest("hex") : null,
                ifscOrSwift: body.ifscOrSwift || null,
                purpose: String(body.purpose || "payroll"),
                currency: String(body.currency || "INR"),
                balance: round2(body.balance ?? 0),
                dailyLimit: round2(body.dailyLimit ?? 2500000),
                cutoffTime: String(body.cutoffTime || "15:00"),
                isPrimary: Boolean(body.isPrimary),
                status: String(body.status || "connected"),
            },
        });
    }
    static async updateTreasuryAccount(tenantId, id, body) {
        const existing = await db.companyBankAccount.findFirst({ where: { id, tenantId } });
        if (!existing)
            throw Object.assign(new Error("Bank account not found"), { status: 404 });
        if (body.isPrimary) {
            await db.companyBankAccount.updateMany({
                where: { tenantId, isPrimary: true, id: { not: id } },
                data: { isPrimary: false },
            });
        }
        return db.companyBankAccount.update({
            where: { id },
            data: {
                bankName: body.bankName !== undefined ? String(body.bankName) : existing.bankName,
                accountLabel: body.accountLabel !== undefined ? String(body.accountLabel) : existing.accountLabel,
                ifscOrSwift: body.ifscOrSwift !== undefined ? body.ifscOrSwift : existing.ifscOrSwift,
                purpose: body.purpose !== undefined ? String(body.purpose) : existing.purpose,
                balance: body.balance !== undefined ? round2(body.balance) : existing.balance,
                dailyLimit: body.dailyLimit !== undefined ? round2(body.dailyLimit) : existing.dailyLimit,
                cutoffTime: body.cutoffTime !== undefined ? String(body.cutoffTime) : existing.cutoffTime,
                isPrimary: body.isPrimary !== undefined ? Boolean(body.isPrimary) : existing.isPrimary,
                status: body.status !== undefined ? String(body.status) : existing.status,
                lastSyncedAt: new Date(),
            },
        });
    }
    static async getTreasuryLiquidity(tenantId) {
        const [accounts, latestRun, pendingContractorBatches, scheduledTopUps] = await Promise.all([
            this.listTreasuryAccounts(tenantId),
            this.resolveRun(tenantId, "latest"),
            db.contractorPaymentBatch.findMany({ where: { tenantId, status: { in: ["draft", "approved"] } } }),
            db.bankTopUpTransfer.findMany({ where: { tenantId, status: { in: ["scheduled", "pending_approval"] } }, orderBy: { scheduledFor: "asc" } }),
        ]);
        const totalCash = round2(accounts.reduce((s, a) => s + Number(a.balance || 0), 0));
        const payrollCash = round2(accounts.filter((a) => a.purpose === "payroll" || a.isPrimary).reduce((s, a) => s + Number(a.balance || 0), 0));
        const taxReserveCash = round2(accounts.filter((a) => a.purpose === "tax_reserve").reduce((s, a) => s + Number(a.balance || 0), 0));
        const upcomingPayrollNet = round2(latestRun?.totalNet || 0);
        const upcomingStatutory = round2(latestRun?.totalDeductions || 0);
        const upcomingContractors = round2(pendingContractorBatches.reduce((s, b) => s + Number(b.totalNet || 0), 0));
        const totalObligations = round2(upcomingPayrollNet + upcomingStatutory + upcomingContractors);
        const surplusOrShortfall = round2(totalCash - totalObligations);
        return {
            totalCash,
            payrollCash,
            taxReserveCash,
            upcomingObligations: {
                payrollNet: upcomingPayrollNet,
                statutory: upcomingStatutory,
                contractors: upcomingContractors,
                total: totalObligations,
            },
            surplusOrShortfall,
            coverageRatio: totalObligations > 0 ? round2(totalCash / totalObligations) : 1,
            status: surplusOrShortfall >= 0 ? "funded" : "shortfall",
            accounts,
            scheduledTopUps,
        };
    }
    static async listTopUpTransfers(tenantId) {
        return db.bankTopUpTransfer.findMany({ where: { tenantId }, orderBy: { scheduledFor: "desc" } });
    }
    static async createTopUpTransfer(tenantId, body) {
        const guardrails = await this.getGuardrails(tenantId);
        const amount = round2(body.amount);
        if (amount <= 0)
            throw Object.assign(new Error("Transfer amount must be positive"), { status: 400 });
        const requiresDualApproval = body.requiresDualApproval !== undefined
            ? Boolean(body.requiresDualApproval)
            : amount >= Number(guardrails.requireTwoApproversAbove || 1000000);
        return db.bankTopUpTransfer.create({
            data: {
                tenantId,
                fromAccountId: String(body.fromAccountId),
                toAccountId: String(body.toAccountId),
                amount,
                purpose: body.purpose || "Payroll account funding top-up",
                scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : new Date(),
                requiresDualApproval,
                status: requiresDualApproval ? "pending_approval" : "scheduled",
                referenceNumber: `TOPUP-${Date.now().toString().slice(-8)}`,
            },
        });
    }
    // =========================================================================
    // 16. HISTORY, OFF-CYCLE, REPORTS, COST ALLOCATION, GL SYNC & GUARDRAILS
    // =========================================================================
    static async getRunsYtdSummary(tenantId, yearParam) {
        const year = yearParam || new Date().getUTCFullYear();
        const runs = await db.payrollRun.findMany({
            where: { tenantId, periodYear: year },
            orderBy: [{ periodMonth: "asc" }, { createdAt: "asc" }],
        });
        const totals = runs.reduce((acc, r) => ({
            gross: round2(acc.gross + Number(r.totalAmount || 0)),
            deductions: round2(acc.deductions + Number(r.totalDeductions || 0)),
            net: round2(acc.net + Number(r.totalNet || 0)),
            regularCount: acc.regularCount + ((r.runType || "regular") === "regular" ? 1 : 0),
            offCycleCount: acc.offCycleCount + ((r.runType || "regular") !== "regular" ? 1 : 0),
        }), { gross: 0, deductions: 0, net: 0, regularCount: 0, offCycleCount: 0 });
        const monthlyTrend = Array.from({ length: 12 }, (_, idx) => {
            const m = idx + 1;
            const mRuns = runs.filter((r) => r.periodMonth === m);
            return {
                month: m,
                year,
                gross: round2(mRuns.reduce((s, r) => s + Number(r.totalAmount || 0), 0)),
                deductions: round2(mRuns.reduce((s, r) => s + Number(r.totalDeductions || 0), 0)),
                net: round2(mRuns.reduce((s, r) => s + Number(r.totalNet || 0), 0)),
                headcount: mRuns.reduce((max, r) => Math.max(max, Number(r.employeeCount || 0)), 0),
                runsCount: mRuns.length,
            };
        });
        return {
            year,
            totals,
            monthlyTrend,
            runs: runs.map((r) => ({
                id: r.id,
                periodMonth: r.periodMonth,
                periodYear: r.periodYear,
                runType: r.runType || "regular",
                status: r.status,
                approvalStatus: r.approvalStatus,
                employeeCount: r.employeeCount,
                totalGross: round2(r.totalAmount),
                totalDeductions: round2(r.totalDeductions),
                totalNet: round2(r.totalNet),
                notes: r.notes,
                createdAt: r.createdAt,
            })),
        };
    }
    static async createOffCycleRun(tenantId, body, actorEmail) {
        const now = new Date();
        const periodMonth = Number(body.periodMonth || now.getUTCMonth() + 1);
        const periodYear = Number(body.periodYear || now.getUTCFullYear());
        const runType = String(body.runType || "off_cycle");
        const items = Array.isArray(body.items) ? body.items : [];
        let totalGross = 0;
        let totalDeductions = 0;
        let totalNet = 0;
        const run = await db.payrollRun.create({
            data: {
                tenantId,
                periodMonth,
                periodYear,
                runType,
                notes: body.notes || `Off-cycle ${runType} run`,
                status: "draft",
                approvalStatus: "DRAFT",
                employeeCount: items.length,
                totalAmount: new decimal_js_1.default(0),
                totalDeductions: new decimal_js_1.default(0),
                totalNet: new decimal_js_1.default(0),
                varianceSummary: {
                    runType,
                    createdBy: actorEmail || null,
                    createdAt: now.toISOString(),
                },
            },
        });
        for (const item of items) {
            const gross = round2(item.grossAmount);
            const taxRate = item.deductTax === false ? 0 : Number(item.taxRatePct ?? 10);
            const tds = round2((gross * taxRate) / 100);
            const net = round2(gross - tds);
            totalGross = round2(totalGross + gross);
            totalDeductions = round2(totalDeductions + tds);
            totalNet = round2(totalNet + net);
            await db.payslip.create({
                data: {
                    tenantId,
                    payrollRunId: run.id,
                    employeeId: item.employeeId,
                    periodMonth,
                    periodYear,
                    grossSalary: gross,
                    deductions: tds,
                    netSalary: net,
                    status: "draft",
                    breakdown: {
                        runType,
                        earnings: {
                            totalGross: gross,
                            itemized: [{ code: runType.toUpperCase(), name: item.label || "Off-Cycle Payout", amount: gross, isTaxable: taxRate > 0 }],
                        },
                        deductions: {
                            tds,
                            totalDeductions: tds,
                            itemized: tds > 0 ? [{ code: "TDS", name: "Withholding Tax (TDS)", amount: tds, isStatutory: true }] : [],
                        },
                        netPay: net,
                    },
                },
            });
        }
        const updatedRun = await db.payrollRun.update({
            where: { id: run.id },
            data: {
                employeeCount: items.length,
                totalAmount: totalGross,
                totalDeductions,
                totalNet,
                approvalStatus: items.length > 0 ? "PREVIEW_READY" : "DRAFT",
            },
            include: { payslips: true },
        });
        return updatedRun;
    }
    static async getLaborCostReport(tenantId, yearParam) {
        const year = yearParam || new Date().getUTCFullYear();
        const [slips, employees, costCenters, allocations] = await Promise.all([
            db.payslip.findMany({
                where: { tenantId, periodYear: year },
                include: {
                    employee: {
                        select: {
                            id: true,
                            employmentType: true,
                            department: { select: { id: true, name: true } },
                            branch: { select: { id: true, name: true } },
                        },
                    },
                },
            }),
            db.employee.count({ where: { tenantId, status: "active" } }),
            db.costCenter.findMany({ where: { tenantId } }),
            db.employeeCostAllocation.findMany({ where: { tenantId } }),
        ]);
        const byDept = new Map();
        const byBranch = new Map();
        const byMonth = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, gross: 0, employerStatutory: 0, totalCost: 0 }));
        let totalGross = 0;
        let totalEmployerStatutory = 0;
        for (const s of slips) {
            const bd = (s.breakdown || {});
            const gross = Number(s.grossSalary || 0);
            const empStat = extractPayslipStatutory(bd).employerTotal;
            const cost = gross + empStat;
            totalGross = round2(totalGross + gross);
            totalEmployerStatutory = round2(totalEmployerStatutory + empStat);
            const dName = s.employee?.department?.name || "General";
            const d = byDept.get(dName) || { name: dName, gross: 0, employerStatutory: 0, totalCost: 0, payslips: 0 };
            d.gross = round2(d.gross + gross);
            d.employerStatutory = round2(d.employerStatutory + empStat);
            d.totalCost = round2(d.totalCost + cost);
            d.payslips += 1;
            byDept.set(dName, d);
            const bName = s.employee?.branch?.name || "Head Office";
            const b = byBranch.get(bName) || { name: bName, gross: 0, employerStatutory: 0, totalCost: 0 };
            b.gross = round2(b.gross + gross);
            b.employerStatutory = round2(b.employerStatutory + empStat);
            b.totalCost = round2(b.totalCost + cost);
            byBranch.set(bName, b);
            const mIdx = Math.max(0, Math.min(11, Number(s.periodMonth) - 1));
            byMonth[mIdx].gross = round2(byMonth[mIdx].gross + gross);
            byMonth[mIdx].employerStatutory = round2(byMonth[mIdx].employerStatutory + empStat);
            byMonth[mIdx].totalCost = round2(byMonth[mIdx].totalCost + cost);
        }
        const totalCost = round2(totalGross + totalEmployerStatutory);
        return {
            year,
            summary: {
                activeEmployees: employees,
                totalGross,
                totalEmployerStatutory,
                totalLaborCost: totalCost,
                avgCostPerEmployee: employees > 0 ? round2(totalCost / employees) : 0,
                costCentersCount: costCenters.length,
                allocationsCount: allocations.length,
            },
            byDepartment: Array.from(byDept.values()).sort((a, b) => b.totalCost - a.totalCost),
            byBranch: Array.from(byBranch.values()).sort((a, b) => b.totalCost - a.totalCost),
            monthlyTrend: byMonth,
        };
    }
    static async getRunCostAllocation(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        const [costCenters, allocations] = await Promise.all([
            db.costCenter.findMany({ where: { tenantId, isActive: true }, orderBy: { code: "asc" } }),
            db.employeeCostAllocation.findMany({ where: { tenantId }, include: { costCenter: true } }),
        ]);
        if (!run) {
            return { run: null, totalAllocatedCost: 0, costCenters, allocations: [] };
        }
        const slips = await db.payslip.findMany({
            where: { tenantId, payrollRunId: run.id },
            include: { employee: { select: { id: true, department: { select: { id: true, name: true } } } } },
        });
        const allocByEmp = new Map();
        for (const a of allocations) {
            const list = allocByEmp.get(a.employeeId) || [];
            list.push(a);
            allocByEmp.set(a.employeeId, list);
        }
        const buckets = new Map();
        for (const cc of costCenters) {
            buckets.set(cc.code, {
                code: cc.code,
                name: cc.name,
                budgetMonthly: round2(cc.budgetMonthly),
                gross: 0,
                employerStatutory: 0,
                totalCost: 0,
                headcountWeight: 0,
            });
        }
        for (const slip of slips) {
            const bd = (slip.breakdown || {});
            const gross = Number(slip.grossSalary || 0);
            const empStat = extractPayslipStatutory(bd).employerTotal;
            const empAllocs = allocByEmp.get(slip.employeeId) || [];
            if (empAllocs.length > 0) {
                for (const a of empAllocs) {
                    const pct = Number(a.percentage || 100) / 100;
                    const code = a.costCenter?.code || "UNASSIGNED";
                    const b = buckets.get(code) || {
                        code,
                        name: a.costCenter?.name || "Unassigned",
                        budgetMonthly: round2(a.costCenter?.budgetMonthly || 0),
                        gross: 0,
                        employerStatutory: 0,
                        totalCost: 0,
                        headcountWeight: 0,
                    };
                    b.gross = round2(b.gross + gross * pct);
                    b.employerStatutory = round2(b.employerStatutory + empStat * pct);
                    b.totalCost = round2(b.totalCost + (gross + empStat) * pct);
                    b.headcountWeight = round2(b.headcountWeight + pct);
                    buckets.set(code, b);
                }
            }
            else {
                const dName = slip.employee?.department?.name || "General";
                const code = `DEPT-${dName.slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, "") || "GEN"}`;
                const b = buckets.get(code) || { code, name: dName, budgetMonthly: 0, gross: 0, employerStatutory: 0, totalCost: 0, headcountWeight: 0 };
                b.gross = round2(b.gross + gross);
                b.employerStatutory = round2(b.employerStatutory + empStat);
                b.totalCost = round2(b.totalCost + gross + empStat);
                b.headcountWeight = round2(b.headcountWeight + 1);
                buckets.set(code, b);
            }
        }
        const rows = Array.from(buckets.values())
            .filter((b) => b.totalCost > 0 || b.budgetMonthly > 0)
            .map((b) => ({
            ...b,
            budgetVariance: b.budgetMonthly > 0 ? round2(b.budgetMonthly - b.totalCost) : 0,
            utilizationPct: b.budgetMonthly > 0 ? round2((b.totalCost / b.budgetMonthly) * 100) : 0,
        }))
            .sort((a, b) => b.totalCost - a.totalCost);
        return {
            run: { id: run.id, periodMonth: run.periodMonth, periodYear: run.periodYear },
            totalAllocatedCost: round2(rows.reduce((s, r) => s + r.totalCost, 0)),
            costCenters,
            allocations: rows,
        };
    }
    static async getGlMappings(tenantId) {
        let rows = await db.payrollGlMapping.findMany({ where: { tenantId }, orderBy: [{ entryType: "desc" }, { glAccountCode: "asc" }] });
        if (rows.length === 0) {
            await db.payrollGlMapping.createMany({
                data: DEFAULT_GL_MAPPINGS.map((m) => ({ tenantId, ...m, isActive: true })),
                skipDuplicates: true,
            });
            rows = await db.payrollGlMapping.findMany({ where: { tenantId }, orderBy: [{ entryType: "desc" }, { glAccountCode: "asc" }] });
        }
        return rows;
    }
    static async updateGlMappings(tenantId, body) {
        const items = Array.isArray(body.mappings) ? body.mappings : Array.isArray(body) ? body : [body];
        for (const m of items) {
            if (!m.componentKey)
                continue;
            await db.payrollGlMapping.upsert({
                where: { tenantId_componentKey: { tenantId, componentKey: String(m.componentKey) } },
                create: {
                    tenantId,
                    componentKey: String(m.componentKey),
                    componentLabel: String(m.componentLabel || m.componentKey),
                    glAccountCode: String(m.glAccountCode || "5010"),
                    glAccountName: String(m.glAccountName || m.componentLabel || "Payroll Account"),
                    entryType: String(m.entryType || "debit"),
                    splitByCostCenter: m.splitByCostCenter !== false,
                    isActive: m.isActive !== false,
                },
                update: {
                    componentLabel: m.componentLabel !== undefined ? String(m.componentLabel) : undefined,
                    glAccountCode: m.glAccountCode !== undefined ? String(m.glAccountCode) : undefined,
                    glAccountName: m.glAccountName !== undefined ? String(m.glAccountName) : undefined,
                    entryType: m.entryType !== undefined ? String(m.entryType) : undefined,
                    splitByCostCenter: m.splitByCostCenter !== undefined ? Boolean(m.splitByCostCenter) : undefined,
                    isActive: m.isActive !== undefined ? Boolean(m.isActive) : undefined,
                },
            });
        }
        return this.getGlMappings(tenantId);
    }
    static async previewRunGl(tenantId, runId) {
        const run = await this.resolveRun(tenantId, runId);
        const mappings = await this.getGlMappings(tenantId);
        if (!run) {
            return { run: null, lines: [], totalDebit: 0, totalCredit: 0, balanced: true, postingLog: null };
        }
        const [slips, postingLog] = await Promise.all([
            db.payslip.findMany({ where: { tenantId, payrollRunId: run.id } }),
            db.accountingPostingLog.findUnique({
                where: { tenantId_sourceType_sourceId: { tenantId, sourceType: "payroll", sourceId: run.id } },
            }),
        ]);
        const byKey = new Map(mappings.map((m) => [m.componentKey, m]));
        let grossBase = 0;
        let otExp = 0;
        let shiftExp = 0;
        let reimbExp = 0;
        let employerStat = 0;
        let netPayable = 0;
        let epfPayable = 0;
        let esiPayable = 0;
        let tdsPayable = 0;
        let ptLwfPayable = 0;
        let loanAdvRec = 0;
        let otherDed = 0;
        for (const s of slips) {
            const bd = (s.breakdown || {});
            const g = Number(s.grossSalary || 0);
            const ot = Number(bd.overtimeAmount ?? bd.overtimeEarnings ?? 0);
            const sh = Number(bd.shiftAllowanceAmount || 0);
            const rb = Number(bd.reimbursements || 0);
            const base = Math.max(0, g - ot - sh - rb);
            const st = extractPayslipStatutory(bd);
            const empEpf = st.empEpf;
            const empEsi = st.empEsi;
            const empLwf = st.empLwf;
            const eePf = st.eePf;
            const eeEsi = st.eeEsi;
            const eeTds = st.eeTds;
            const eePt = st.eePt;
            const eeLwf = st.eeLwf;
            const ln = Number(bd?.loanRecovery || 0) + Number(bd?.ewaRecovery || 0);
            const totalD = Number(s.deductions || 0);
            const remOther = Math.max(0, round2(totalD - eePf - eeEsi - eeTds - eePt - eeLwf - ln));
            grossBase += base;
            otExp += ot;
            shiftExp += sh;
            reimbExp += rb;
            employerStat += empEpf + empEsi + empLwf;
            netPayable += Number(s.netSalary || 0);
            epfPayable += eePf + empEpf;
            esiPayable += eeEsi + empEsi;
            tdsPayable += eeTds;
            ptLwfPayable += eePt + eeLwf + empLwf;
            loanAdvRec += ln;
            otherDed += remOther;
        }
        const lines = [];
        const periodLabel = `${String(run.periodMonth).padStart(2, "0")}/${run.periodYear}`;
        const pushLine = (key, fallbackCode, fallbackName, type, amount) => {
            const amt = round2(amount);
            if (amt <= 0)
                return;
            const m = byKey.get(key);
            lines.push({
                componentKey: key,
                glAccountCode: m?.glAccountCode || fallbackCode,
                glAccountName: m?.glAccountName || fallbackName,
                type,
                debit: type === "debit" ? amt : 0,
                credit: type === "credit" ? amt : 0,
                notes: `${m?.componentLabel || fallbackName} (${periodLabel})`,
            });
        };
        pushLine("GROSS_SALARY", "5010", "Employee Salaries & Wages", "debit", grossBase);
        pushLine("OVERTIME", "5015", "Overtime Expense", "debit", otExp);
        pushLine("SHIFT_ALLOWANCE", "5020", "Shift Allowance Expense", "debit", shiftExp);
        pushLine("REIMBURSEMENTS", "5040", "Staff Reimbursements", "debit", reimbExp);
        pushLine("EMPLOYER_STATUTORY", "5030", "Employer Payroll Taxes & Statutory", "debit", employerStat);
        pushLine("NET_SALARIES_PAYABLE", "2010", "Net Salaries Payable", "credit", netPayable);
        pushLine("EPF_PAYABLE", "2031", "EPF Statutory Payable", "credit", epfPayable);
        pushLine("ESI_PAYABLE", "2032", "ESI Statutory Payable", "credit", esiPayable);
        pushLine("TDS_PAYABLE", "2033", "Salary TDS Payable", "credit", tdsPayable);
        pushLine("PT_LWF_PAYABLE", "2034", "Professional Tax & LWF Payable", "credit", ptLwfPayable);
        pushLine("LOAN_ADVANCE_RECOVERY", "1120", "Employee Loans & Advances", "credit", loanAdvRec);
        pushLine("OTHER_DEDUCTIONS", "2039", "Other Payroll Deductions Payable", "credit", otherDed);
        let totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
        let totalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
        const diff = round2(totalDebit - totalCredit);
        if (Math.abs(diff) > 0 && Math.abs(diff) <= 5) {
            // Absorb minor rounding difference cleanly so double-entry is strictly balanced
            if (diff > 0) {
                pushLine("OTHER_DEDUCTIONS", "2039", "Payroll Rounding Adjustment", "credit", diff);
            }
            else {
                pushLine("GROSS_SALARY", "5010", "Payroll Rounding Adjustment", "debit", Math.abs(diff));
            }
            totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
            totalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
        }
        return {
            run: { id: run.id, periodMonth: run.periodMonth, periodYear: run.periodYear },
            lines,
            totalDebit,
            totalCredit,
            balanced: Math.abs(totalDebit - totalCredit) < 0.01,
            postingLog,
        };
    }
    static async postRunGl(tenantId, runId, actorId) {
        const preview = await this.previewRunGl(tenantId, runId);
        if (!preview.run)
            throw Object.assign(new Error("Payroll run not found"), { status: 404 });
        if (preview.lines.length === 0)
            throw Object.assign(new Error("No journal lines to post for this payroll run"), { status: 400 });
        if (!preview.balanced) {
            throw Object.assign(new Error(`Journal is unbalanced (Debit ${preview.totalDebit} vs Credit ${preview.totalCredit})`), { status: 400 });
        }
        const existingLog = await db.accountingPostingLog.findUnique({
            where: { tenantId_sourceType_sourceId: { tenantId, sourceType: "payroll", sourceId: preview.run.id } },
        });
        if (existingLog?.status === "synced" && existingLog.journalEntryId) {
            const existingEntry = await db.journalEntry.findUnique({
                where: { id: existingLog.journalEntryId },
                include: { items: true },
            });
            return { alreadyPosted: true, journalEntry: existingEntry, postingLog: existingLog };
        }
        const periodLabel = `${String(preview.run.periodMonth).padStart(2, "0")}/${preview.run.periodYear}`;
        const entryNumber = `PAY-GL-${preview.run.periodYear}${String(preview.run.periodMonth).padStart(2, "0")}-${Date.now().toString().slice(-4)}`;
        const result = await db.$transaction(async (tx) => {
            await (0, fiscal_period_service_1.assertOpenPeriodForPosting)(tx, tenantId, new Date());
            const journalEntry = await tx.journalEntry.create({
                data: {
                    tenantId,
                    entryNumber,
                    entryDate: new Date(),
                    reference: preview.run.id,
                    referenceType: "payroll_suite",
                    description: `Payroll Suite Multi-Line GL Posting (${periodLabel})`,
                    totalAmount: preview.totalDebit,
                    status: "posted",
                    createdById: actorId || null,
                },
            });
            const createdItems = [];
            for (const line of preview.lines) {
                let acc = await tx.chartOfAccount.findFirst({
                    where: { tenantId, accountCode: line.glAccountCode },
                });
                if (!acc) {
                    const isExpense = line.glAccountCode.startsWith("5");
                    const isAsset = line.glAccountCode.startsWith("1");
                    acc = await tx.chartOfAccount.create({
                        data: {
                            tenantId,
                            accountCode: line.glAccountCode,
                            accountName: line.glAccountName,
                            accountType: isExpense ? "expense" : isAsset ? "asset" : "liability",
                            category: isExpense ? "direct_expense" : isAsset ? "current_asset" : "current_liability",
                            isSystem: true,
                            balance: 0,
                        },
                    });
                }
                const ji = await tx.journalItem.create({
                    data: {
                        journalEntryId: journalEntry.id,
                        accountId: acc.id,
                        type: line.type,
                        debit: line.debit,
                        credit: line.credit,
                        notes: line.notes,
                    },
                });
                createdItems.push(ji);
                const delta = acc.accountType === "asset" || acc.accountType === "expense"
                    ? line.debit - line.credit
                    : line.credit - line.debit;
                await tx.chartOfAccount.update({
                    where: { id: acc.id },
                    data: { balance: { increment: delta } },
                });
            }
            const postingLog = await tx.accountingPostingLog.upsert({
                where: { tenantId_sourceType_sourceId: { tenantId, sourceType: "payroll", sourceId: preview.run.id } },
                create: {
                    tenantId,
                    sourceType: "payroll",
                    sourceId: preview.run.id,
                    sourceReference: entryNumber,
                    amount: preview.totalDebit,
                    journalEntryId: journalEntry.id,
                    status: "synced",
                    lastAttemptAt: new Date(),
                },
                update: {
                    sourceReference: entryNumber,
                    amount: preview.totalDebit,
                    journalEntryId: journalEntry.id,
                    status: "synced",
                    errorMessage: null,
                    lastAttemptAt: new Date(),
                },
            });
            return { alreadyPosted: false, journalEntry: { ...journalEntry, items: createdItems }, postingLog };
        });
        return result;
    }
    static async getGuardrails(tenantId) {
        let g = await db.payrollApprovalGuardrail.findUnique({ where: { tenantId } });
        if (!g) {
            g = await db.payrollApprovalGuardrail.create({ data: { tenantId } });
        }
        return g;
    }
    static async updateGuardrails(tenantId, body) {
        const data = {};
        if (body.requireTwoApproversAbove !== undefined)
            data.requireTwoApproversAbove = Number(body.requireTwoApproversAbove);
        if (body.bankChangeHoldHours !== undefined)
            data.bankChangeHoldHours = Number(body.bankChangeHoldHours);
        if (body.offCycleRequiresOutsideFinance !== undefined)
            data.offCycleRequiresOutsideFinance = Boolean(body.offCycleRequiresOutsideFinance);
        if (body.require2faSignIn !== undefined)
            data.require2faSignIn = Boolean(body.require2faSignIn);
        if (body.allowApiKeys !== undefined)
            data.allowApiKeys = Boolean(body.allowApiKeys);
        if (body.allowGoogleSso !== undefined)
            data.allowGoogleSso = Boolean(body.allowGoogleSso);
        if (body.idleLogoutMinutes !== undefined)
            data.idleLogoutMinutes = Number(body.idleLogoutMinutes);
        if (body.emailOwnerOnNewDevice !== undefined)
            data.emailOwnerOnNewDevice = Boolean(body.emailOwnerOnNewDevice);
        if (body.hideSalariesInScreenShare !== undefined)
            data.hideSalariesInScreenShare = Boolean(body.hideSalariesInScreenShare);
        if (body.rulesJson !== undefined)
            data.rulesJson = body.rulesJson;
        return db.payrollApprovalGuardrail.upsert({
            where: { tenantId },
            create: { tenantId, ...data },
            update: data,
        });
    }
    static async getNotificationPreferences(tenantId, userId) {
        const key = `notif_prefs:${userId}`;
        const saved = await db.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key },
        });
        const defaults = {
            payrollCutoffReminder: true,
            payrollApprovalNeeded: true,
            disbursementSettled: true,
            disbursementFailureAlert: true,
            statutoryDueReminder: true,
            dailyEmailSummary: true,
            emailDailySummary: true,
            autopilotDailyDigest: true,
            payslipBounceAlert: true,
            channels: {
                email: true,
                inApp: true,
                whatsapp: false,
                push: true,
            },
            quietHoursStart: "21:00",
            quietHoursEnd: "08:00",
        };
        const savedObj = saved?.valueJson && typeof saved.valueJson === "object"
            ? saved.valueJson
            : {};
        const resolvedDigest = typeof savedObj.dailyEmailSummary === "boolean"
            ? savedObj.dailyEmailSummary
            : typeof savedObj.emailDailySummary === "boolean"
                ? savedObj.emailDailySummary
                : typeof savedObj.autopilotDailyDigest === "boolean"
                    ? savedObj.autopilotDailyDigest
                    : true;
        return {
            ...defaults,
            ...savedObj,
            dailyEmailSummary: resolvedDigest,
            emailDailySummary: resolvedDigest,
            autopilotDailyDigest: resolvedDigest,
        };
    }
    static async updateNotificationPreferences(tenantId, userId, body) {
        const key = `notif_prefs:${userId}`;
        const current = await this.getNotificationPreferences(tenantId, userId);
        const hasDigestPatch = typeof body?.dailyEmailSummary === "boolean" ||
            typeof body?.emailDailySummary === "boolean" ||
            typeof body?.autopilotDailyDigest === "boolean";
        const resolvedDigest = typeof body?.dailyEmailSummary === "boolean"
            ? body.dailyEmailSummary
            : typeof body?.emailDailySummary === "boolean"
                ? body.emailDailySummary
                : typeof body?.autopilotDailyDigest === "boolean"
                    ? body.autopilotDailyDigest
                    : current.dailyEmailSummary;
        const merged = {
            ...current,
            ...body,
            ...(hasDigestPatch
                ? {
                    dailyEmailSummary: resolvedDigest,
                    emailDailySummary: resolvedDigest,
                    autopilotDailyDigest: resolvedDigest,
                }
                : {}),
            channels: {
                ...(current.channels || {}),
                ...(body.channels || {}),
            },
            updatedAt: new Date().toISOString(),
        };
        const existing = await db.setting.findFirst({ where: { scope: "TENANT", scopeId: tenantId, key } });
        if (existing) {
            await db.setting.update({
                where: { id: existing.id },
                data: { valueJson: merged, updatedBy: userId, version: { increment: 1 } },
            });
        }
        else {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "user_notifications",
                    key,
                    valueJson: merged,
                    valueType: "json",
                    updatedBy: userId,
                },
            });
        }
        return merged;
    }
    // Cost centers helper CRUD so UI can configure cost centers cleanly
    static async listCostCenters(tenantId) {
        return db.costCenter.findMany({
            where: { tenantId },
            include: { _count: { select: { allocations: true } } },
            orderBy: { code: "asc" },
        });
    }
    static async createCostCenter(tenantId, body) {
        return db.costCenter.create({
            data: {
                tenantId,
                code: String(body.code || `CC-${Date.now().toString().slice(-4)}`).toUpperCase(),
                name: String(body.name || "Cost Center"),
                departmentId: body.departmentId || null,
                glPrefix: body.glPrefix || null,
                budgetMonthly: round2(body.budgetMonthly ?? 0),
                isActive: body.isActive !== false,
            },
        });
    }
}
exports.PaydeskPayrollService = PaydeskPayrollService;
