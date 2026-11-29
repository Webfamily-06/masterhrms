import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeBenchStrengthMetrics,
  computeSkillGap,
  calculateEarnedWageEligibility,
  scoreEmployeeFlightRisk,
  answerNaturalLanguageHrQuery,
  VERNACULAR_DICTIONARY,
  buildBankH2hNeftCsv,
  buildTallyPayrollJournalXml,
  buildZohoBooksPayrollCsv,
  aggregateCanteenDeductions,
  evaluatePpeRenewalStatus,
  type VernacularLocale,
} from "../wave3-enterprise-engine.service";

describe("Wave 3 (A12–A17) Enterprise Engines", () => {
  // ── A12: Succession Planning & Skills Matrix ────────────────────────────
  it("A12: computes bench strength, pipeline coverage, and high-risk uncovered roles", () => {
    const metrics = computeBenchStrengthMetrics([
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

    assert.equal(metrics.totalRoles, 4);
    assert.equal(metrics.readyNowCovered, 1);
    assert.equal(metrics.anySuccessorCovered, 2);
    assert.equal(metrics.highRiskUncovered, 2);
    assert.equal(metrics.benchStrengthPct, 25);
    assert.equal(metrics.pipelineCoveragePct, 50);

    const empty = computeBenchStrengthMetrics([]);
    assert.equal(empty.benchStrengthPct, 0);
    assert.equal(empty.pipelineCoveragePct, 0);
  });

  it("A12: classifies skill gap status across proficient, developing, and critical_gap", () => {
    const prof = computeSkillGap(4, 4);
    assert.equal(prof.gap, 0);
    assert.equal(prof.status, "proficient");

    const dev = computeSkillGap(3, 4);
    assert.equal(dev.gap, 1);
    assert.equal(dev.status, "developing");

    const crit = computeSkillGap(1, 5);
    assert.equal(crit.gap, 4);
    assert.equal(crit.status, "critical_gap");
  });

  // ── A13: Earned Wage Access (EWA) ───────────────────────────────────────
  it("A13: calculates accrued wages, 50% drawdown cap, prior drawdowns, and min-days guard", () => {
    const eligible = calculateEarnedWageEligibility({
      monthlyNetBaseInr: 60000,
      daysWorkedSoFar: 15,
      maxDrawdownPctOfEarned: 50,
      alreadyDrawnThisMonthInr: 2000,
      flatConvenienceFeeInr: 49,
      minDaysWorkedRequired: 5,
    });

    assert.equal(eligible.earnedWageAccruedInr, 30000);
    assert.equal(eligible.maxEligibleInr, 13000);
    assert.equal(eligible.eligible, true);
    assert.equal(eligible.flatConvenienceFeeInr, 49);

    const tooEarly = calculateEarnedWageEligibility({
      monthlyNetBaseInr: 60000,
      daysWorkedSoFar: 3,
      maxDrawdownPctOfEarned: 50,
      minDaysWorkedRequired: 5,
    });
    assert.equal(tooEarly.maxEligibleInr, 0);
    assert.equal(tooEarly.eligible, false);

    const exhausted = calculateEarnedWageEligibility({
      monthlyNetBaseInr: 30000,
      daysWorkedSoFar: 10,
      maxDrawdownPctOfEarned: 50,
      alreadyDrawnThisMonthInr: 5000,
    });
    assert.equal(exhausted.maxEligibleInr, 0);
    assert.equal(exhausted.eligible, false);
  });

  // ── A14: People Analytics & Predictive AI Copilot ───────────────────────
  it("A14: scores employee flight risk across low and high attrition bands", () => {
    const low = scoreEmployeeFlightRisk({
      tenureMonths: 8,
      lastAppraisalRating: 4.1,
      monthsSinceLastRevision: 6,
      absentDaysLast60d: 1,
    });
    assert.equal(low.band, "low");
    assert.equal(low.riskScore, 15);
    assert.equal(low.factors.length, 0);

    const high = scoreEmployeeFlightRisk({
      tenureMonths: 24,
      lastAppraisalRating: 2.3,
      monthsSinceLastRevision: 18,
      absentDaysLast60d: 6,
    });
    assert.equal(high.band, "high");
    assert.ok(high.riskScore >= 80);
    assert.equal(high.factors.length, 4);

    const starWaiting = scoreEmployeeFlightRisk({
      tenureMonths: 22,
      lastAppraisalRating: 4.8,
      monthsSinceLastRevision: 15,
      absentDaysLast60d: 0,
    });
    assert.equal(starWaiting.band, "high");
    assert.ok(starWaiting.factors.some((f) => f.includes("High performer")));
  });

  it("A14: answers natural-language HR queries deterministically for core intents", () => {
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

    const qRisk = answerNaturalLanguageHrQuery("Who is at flight risk right now?", snapshot);
    assert.equal(qRisk.intent, "flight_risk");
    assert.ok(qRisk.answer.includes("7 active employee(s)"));

    const qDei = answerNaturalLanguageHrQuery("Show gender diversity DEI metrics", snapshot);
    assert.equal(qDei.intent, "dei");
    assert.ok(qDei.answer.includes("42% Female"));

    const qPayroll = answerNaturalLanguageHrQuery("What is our monthly payroll CTC burn?", snapshot);
    assert.equal(qPayroll.intent, "payroll_cost");
    assert.ok(qPayroll.answer.includes("INR"));

    const qEnps = answerNaturalLanguageHrQuery("How is our eNPS employee sentiment?", snapshot);
    assert.equal(qEnps.intent, "engagement");
    assert.ok(qEnps.answer.includes("+38"));

    const qAtt = answerNaturalLanguageHrQuery("How many employees are present today?", snapshot);
    assert.equal(qAtt.intent, "attendance");
    assert.ok(qAtt.answer.includes("108 of 120"));

    const qFallback = answerNaturalLanguageHrQuery("Give me an overall summary", snapshot);
    assert.equal(qFallback.intent, "headcount_summary");
    assert.ok(qFallback.answer.includes("120 active employees"));
  });

  // ── A15: 6-Language Indian Vernacular Mode ──────────────────────────────
  it("A15: provides complete non-empty vernacular translations across all 6 Indian locales", () => {
    const locales: VernacularLocale[] = ["en", "hi", "ta", "te", "kn", "mr"];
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
    ] as const;

    for (const loc of locales) {
      const pack = VERNACULAR_DICTIONARY[loc];
      assert.ok(pack, `Missing locale pack for ${loc}`);
      for (const key of requiredKeys) {
        assert.equal(typeof pack[key], "string");
        assert.ok(pack[key].trim().length > 0, `Empty key ${key} in ${loc}`);
      }
    }
    assert.notEqual(VERNACULAR_DICTIONARY.ta.greeting, VERNACULAR_DICTIONARY.en.greeting);
    assert.notEqual(VERNACULAR_DICTIONARY.hi.greeting, VERNACULAR_DICTIONARY.en.greeting);
  });

  // ── A16: Enterprise Integrations (Bank H2H, TallyPrime XML, Zoho CSV) ──
  it("A16: generates valid Bank H2H NEFT CSV, balanced TallyPrime XML, and Zoho Books CSV", () => {
    const neftCsv = buildBankH2hNeftCsv([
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
    assert.equal(neftLines.length, 3);
    assert.ok(neftLines[0].startsWith("PaymentType,BeneficiaryCode"));
    assert.ok(neftLines[1].includes("HDFC0001234,84500.50"));
    assert.ok(neftLines[2].includes("MISSING_ACCT,MISSING_IFSC,62000.00"));

    const tallyXml = buildTallyPayrollJournalXml({
      companyName: "MasterHRMS Pvt Ltd",
      periodLabel: "2026-11",
      voucherDateYyyymmdd: "20261130",
      totalGrossInr: 1000000,
      totalDeductionsInr: 185000,
      totalNetPayableInr: 815000,
    });
    assert.ok(tallyXml.includes("<ENVELOPE>"));
    assert.ok(tallyXml.includes('<VOUCHER VCHTYPE="Journal" ACTION="Create">'));
    assert.ok(tallyXml.includes("<AMOUNT>-1000000.00</AMOUNT>"));
    assert.ok(tallyXml.includes("<AMOUNT>185000.00</AMOUNT>"));
    assert.ok(tallyXml.includes("<AMOUNT>815000.00</AMOUNT>"));

    const zohoCsv = buildZohoBooksPayrollCsv({
      periodLabel: "2026-11",
      journalDate: "2026-11-30",
      totalGrossInr: 500000,
      totalDeductionsInr: 95000,
      totalNetPayableInr: 405000,
    });
    const zohoLines = zohoCsv.split("\n");
    assert.equal(zohoLines.length, 4);
    assert.ok(zohoLines[1].endsWith(",500000.00,0.00"));
    assert.ok(zohoLines[2].endsWith(",0.00,95000.00"));
    assert.ok(zohoLines[3].endsWith(",0.00,405000.00"));
  });

  // ── A17: Plant Operations (Canteen Subsidy & PPE Renewal Audit) ─────────
  it("A17: aggregates canteen payroll deductions and evaluates PPE renewal statuses", () => {
    const canteen = aggregateCanteenDeductions([
      { employeeId: "e1", fullPriceInr: 80, subsidyInr: 50, employeeDeductionInr: 30 },
      { employeeId: "e1", fullPriceInr: 80, subsidyInr: 50, employeeDeductionInr: 30 },
      { employeeId: "e2", fullPriceInr: 100, subsidyInr: 65, employeeDeductionInr: 35 },
    ]);

    assert.equal(canteen.totalMeals, 3);
    assert.equal(canteen.totalSubsidyInr, 165);
    assert.equal(canteen.totalEmployeeDeductionInr, 95);
    assert.equal(canteen.uniqueEmployees, 2);

    const asOf = new Date("2026-11-29T00:00:00Z");
    const valid = evaluatePpeRenewalStatus("2027-03-01T00:00:00Z", asOf);
    assert.equal(valid.status, "valid");
    assert.ok(valid.daysUntilDue > 30);

    const dueSoon = evaluatePpeRenewalStatus("2026-12-15T00:00:00Z", asOf);
    assert.equal(dueSoon.status, "due_soon");
    assert.ok(dueSoon.daysUntilDue >= 0 && dueSoon.daysUntilDue <= 30);

    const overdue = evaluatePpeRenewalStatus("2026-11-20T00:00:00Z", asOf);
    assert.equal(overdue.status, "overdue");
    assert.ok(overdue.daysUntilDue < 0);
  });
});
