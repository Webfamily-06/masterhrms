"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const wave3_enterprise_engine_service_1 = require("../wave3-enterprise-engine.service");
(0, node_test_1.describe)("Wave 3 (A12–A17) Enterprise Engines", () => {
    // ── A12: Succession Planning & Skills Matrix ────────────────────────────
    (0, node_test_1.it)("A12: computes bench strength, pipeline coverage, and high-risk uncovered roles", () => {
        const metrics = (0, wave3_enterprise_engine_service_1.computeBenchStrengthMetrics)([
            {
                id: "r1",
                criticality: "mission_critical",
                riskOfLoss: "high",
                nominations: [
                    { readinessHorizon: "ready_now", status: "active" },
                    { readinessHorizon: "ready_1_2y", status: "active" },
                ],
            },
            {
                id: "r2",
                criticality: "critical",
                riskOfLoss: "high",
                nominations: [{ readinessHorizon: "ready_1_2y", status: "active" }],
            },
            {
                id: "r3",
                criticality: "important",
                riskOfLoss: "low",
                nominations: [{ readinessHorizon: "ready_now", status: "withdrawn" }],
            },
            {
                id: "r4",
                criticality: "critical",
                riskOfLoss: "high",
                nominations: [],
            },
        ]);
        strict_1.default.equal(metrics.totalRoles, 4);
        strict_1.default.equal(metrics.readyNowCovered, 1);
        strict_1.default.equal(metrics.anySuccessorCovered, 2);
        strict_1.default.equal(metrics.highRiskUncovered, 2);
        strict_1.default.equal(metrics.benchStrengthPct, 25);
        strict_1.default.equal(metrics.pipelineCoveragePct, 50);
        const empty = (0, wave3_enterprise_engine_service_1.computeBenchStrengthMetrics)([]);
        strict_1.default.equal(empty.benchStrengthPct, 0);
        strict_1.default.equal(empty.pipelineCoveragePct, 0);
    });
    (0, node_test_1.it)("A12: classifies skill gap status across proficient, developing, and critical_gap", () => {
        const prof = (0, wave3_enterprise_engine_service_1.computeSkillGap)(4, 4);
        strict_1.default.equal(prof.gap, 0);
        strict_1.default.equal(prof.status, "proficient");
        const dev = (0, wave3_enterprise_engine_service_1.computeSkillGap)(3, 4);
        strict_1.default.equal(dev.gap, 1);
        strict_1.default.equal(dev.status, "developing");
        const crit = (0, wave3_enterprise_engine_service_1.computeSkillGap)(1, 5);
        strict_1.default.equal(crit.gap, 4);
        strict_1.default.equal(crit.status, "critical_gap");
    });
    // ── A13: Earned Wage Access (EWA) ───────────────────────────────────────
    (0, node_test_1.it)("A13: calculates accrued wages, 50% drawdown cap, prior drawdowns, and min-days guard", () => {
        const eligible = (0, wave3_enterprise_engine_service_1.calculateEarnedWageEligibility)({
            monthlyNetBaseInr: 60000,
            daysWorkedSoFar: 15,
            maxDrawdownPctOfEarned: 50,
            alreadyDrawnThisMonthInr: 2000,
            flatConvenienceFeeInr: 49,
            minDaysWorkedRequired: 5,
        });
        strict_1.default.equal(eligible.earnedWageAccruedInr, 30000);
        strict_1.default.equal(eligible.maxEligibleInr, 13000);
        strict_1.default.equal(eligible.eligible, true);
        strict_1.default.equal(eligible.flatConvenienceFeeInr, 49);
        const tooEarly = (0, wave3_enterprise_engine_service_1.calculateEarnedWageEligibility)({
            monthlyNetBaseInr: 60000,
            daysWorkedSoFar: 3,
            maxDrawdownPctOfEarned: 50,
            minDaysWorkedRequired: 5,
        });
        strict_1.default.equal(tooEarly.maxEligibleInr, 0);
        strict_1.default.equal(tooEarly.eligible, false);
        const exhausted = (0, wave3_enterprise_engine_service_1.calculateEarnedWageEligibility)({
            monthlyNetBaseInr: 30000,
            daysWorkedSoFar: 10,
            maxDrawdownPctOfEarned: 50,
            alreadyDrawnThisMonthInr: 5000,
        });
        strict_1.default.equal(exhausted.maxEligibleInr, 0);
        strict_1.default.equal(exhausted.eligible, false);
    });
    // ── A14: People Analytics & Predictive AI Copilot ───────────────────────
    (0, node_test_1.it)("A14: scores employee flight risk across low and high attrition bands", () => {
        const low = (0, wave3_enterprise_engine_service_1.scoreEmployeeFlightRisk)({
            tenureMonths: 8,
            lastAppraisalRating: 4.1,
            monthsSinceLastRevision: 6,
            absentDaysLast60d: 1,
        });
        strict_1.default.equal(low.band, "low");
        strict_1.default.equal(low.riskScore, 15);
        strict_1.default.equal(low.factors.length, 0);
        const high = (0, wave3_enterprise_engine_service_1.scoreEmployeeFlightRisk)({
            tenureMonths: 24,
            lastAppraisalRating: 2.3,
            monthsSinceLastRevision: 18,
            absentDaysLast60d: 6,
        });
        strict_1.default.equal(high.band, "high");
        strict_1.default.ok(high.riskScore >= 80);
        strict_1.default.equal(high.factors.length, 4);
        const starWaiting = (0, wave3_enterprise_engine_service_1.scoreEmployeeFlightRisk)({
            tenureMonths: 22,
            lastAppraisalRating: 4.8,
            monthsSinceLastRevision: 15,
            absentDaysLast60d: 0,
        });
        strict_1.default.equal(starWaiting.band, "high");
        strict_1.default.ok(starWaiting.factors.some((f) => f.includes("High performer")));
    });
    (0, node_test_1.it)("A14: answers natural-language HR queries deterministically for core intents", () => {
        const snapshot = {
            activeHeadcount: 120,
            femalePct: 42,
            malePct: 58,
            monthlyPayrollBurnInr: 9600000,
            highFlightRiskCount: 7,
            attritionCount: 4,
            avgEnps: 38,
            presentTodayCount: 108,
        };
        const qRisk = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("Who is at flight risk right now?", snapshot);
        strict_1.default.equal(qRisk.intent, "flight_risk");
        strict_1.default.ok(qRisk.answer.includes("7 active employee(s)"));
        const qDei = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("Show gender diversity DEI metrics", snapshot);
        strict_1.default.equal(qDei.intent, "dei");
        strict_1.default.ok(qDei.answer.includes("42% Female"));
        const qPayroll = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("What is our monthly payroll CTC burn?", snapshot);
        strict_1.default.equal(qPayroll.intent, "payroll_cost");
        strict_1.default.ok(qPayroll.answer.includes("INR"));
        const qEnps = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("How is our eNPS employee sentiment?", snapshot);
        strict_1.default.equal(qEnps.intent, "engagement");
        strict_1.default.ok(qEnps.answer.includes("+38"));
        const qAtt = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("How many employees are present today?", snapshot);
        strict_1.default.equal(qAtt.intent, "attendance");
        strict_1.default.ok(qAtt.answer.includes("108 of 120"));
        const qFallback = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)("Give me an overall summary", snapshot);
        strict_1.default.equal(qFallback.intent, "headcount_summary");
        strict_1.default.ok(qFallback.answer.includes("120 active employees"));
    });
    // ── A15: 6-Language Indian Vernacular Mode ──────────────────────────────
    (0, node_test_1.it)("A15: provides complete non-empty vernacular translations across all 6 Indian locales", () => {
        const locales = ["en", "hi", "ta", "te", "kn", "mr"];
        const requiredKeys = [
            "languageName",
            "greeting",
            "subtitle",
            "attendance",
            "applyLeave",
            "payslip",
            "myShift",
            "helpdesk",
            "ewaAdvance",
            "clockInNow",
            "presentDays",
            "latestNetPay",
        ];
        for (const loc of locales) {
            const pack = wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY[loc];
            strict_1.default.ok(pack, `Missing locale pack for ${loc}`);
            for (const key of requiredKeys) {
                strict_1.default.equal(typeof pack[key], "string");
                strict_1.default.ok(pack[key].trim().length > 0, `Empty key ${key} in ${loc}`);
            }
        }
        strict_1.default.notEqual(wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY.ta.greeting, wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY.en.greeting);
        strict_1.default.notEqual(wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY.hi.greeting, wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY.en.greeting);
    });
    // ── A16: Enterprise Integrations (Bank H2H, TallyPrime XML, Zoho CSV) ──
    (0, node_test_1.it)("A16: generates valid Bank H2H NEFT CSV, balanced TallyPrime XML, and Zoho Books CSV", () => {
        const neftCsv = (0, wave3_enterprise_engine_service_1.buildBankH2hNeftCsv)([
            {
                employeeCode: "EMP001",
                beneficiaryName: 'Arjun "Kumar"',
                bankAccount: "50100234567890",
                bankIfsc: "HDFC0001234",
                netSalary: 84500.5,
                periodLabel: "2026-11",
            },
            {
                employeeCode: "EMP002",
                beneficiaryName: "Meera Nair",
                bankAccount: "",
                bankIfsc: "",
                netSalary: 62000,
                periodLabel: "2026-11",
            },
        ]);
        const neftLines = neftCsv.split("\n");
        strict_1.default.equal(neftLines.length, 3);
        strict_1.default.ok(neftLines[0].startsWith("PaymentType,BeneficiaryCode"));
        strict_1.default.ok(neftLines[1].includes("HDFC0001234,84500.50"));
        strict_1.default.ok(neftLines[2].includes("MISSING_ACCT,MISSING_IFSC,62000.00"));
        const tallyXml = (0, wave3_enterprise_engine_service_1.buildTallyPayrollJournalXml)({
            companyName: "MasterHRMS Pvt Ltd",
            periodLabel: "2026-11",
            voucherDateYyyymmdd: "20261130",
            totalGrossInr: 1000000,
            totalDeductionsInr: 185000,
            totalNetPayableInr: 815000,
        });
        strict_1.default.ok(tallyXml.includes("<ENVELOPE>"));
        strict_1.default.ok(tallyXml.includes('<VOUCHER VCHTYPE="Journal" ACTION="Create">'));
        strict_1.default.ok(tallyXml.includes("<AMOUNT>-1000000.00</AMOUNT>"));
        strict_1.default.ok(tallyXml.includes("<AMOUNT>185000.00</AMOUNT>"));
        strict_1.default.ok(tallyXml.includes("<AMOUNT>815000.00</AMOUNT>"));
        const zohoCsv = (0, wave3_enterprise_engine_service_1.buildZohoBooksPayrollCsv)({
            periodLabel: "2026-11",
            journalDate: "2026-11-30",
            totalGrossInr: 500000,
            totalDeductionsInr: 95000,
            totalNetPayableInr: 405000,
        });
        const zohoLines = zohoCsv.split("\n");
        strict_1.default.equal(zohoLines.length, 4);
        strict_1.default.ok(zohoLines[1].endsWith(",500000.00,0.00"));
        strict_1.default.ok(zohoLines[2].endsWith(",0.00,95000.00"));
        strict_1.default.ok(zohoLines[3].endsWith(",0.00,405000.00"));
    });
    // ── A17: Plant Operations (Canteen Subsidy & PPE Renewal Audit) ─────────
    (0, node_test_1.it)("A17: aggregates canteen payroll deductions and evaluates PPE renewal statuses", () => {
        const canteen = (0, wave3_enterprise_engine_service_1.aggregateCanteenDeductions)([
            { employeeId: "e1", fullPriceInr: 80, subsidyInr: 50, employeeDeductionInr: 30 },
            { employeeId: "e1", fullPriceInr: 80, subsidyInr: 50, employeeDeductionInr: 30 },
            { employeeId: "e2", fullPriceInr: 100, subsidyInr: 65, employeeDeductionInr: 35 },
        ]);
        strict_1.default.equal(canteen.totalMeals, 3);
        strict_1.default.equal(canteen.totalSubsidyInr, 165);
        strict_1.default.equal(canteen.totalEmployeeDeductionInr, 95);
        strict_1.default.equal(canteen.uniqueEmployees, 2);
        const asOf = new Date("2026-11-29T00:00:00Z");
        const valid = (0, wave3_enterprise_engine_service_1.evaluatePpeRenewalStatus)("2027-03-01T00:00:00Z", asOf);
        strict_1.default.equal(valid.status, "valid");
        strict_1.default.ok(valid.daysUntilDue > 30);
        const dueSoon = (0, wave3_enterprise_engine_service_1.evaluatePpeRenewalStatus)("2026-12-15T00:00:00Z", asOf);
        strict_1.default.equal(dueSoon.status, "due_soon");
        strict_1.default.ok(dueSoon.daysUntilDue >= 0 && dueSoon.daysUntilDue <= 30);
        const overdue = (0, wave3_enterprise_engine_service_1.evaluatePpeRenewalStatus)("2026-11-20T00:00:00Z", asOf);
        strict_1.default.equal(overdue.status, "overdue");
        strict_1.default.ok(overdue.daysUntilDue < 0);
    });
});
