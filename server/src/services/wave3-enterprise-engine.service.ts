/**
 * Wave 3 (P2) Complete Enterprise Calculation & Export Engine (A12 – A17)
 * Pure deterministic logic for:
 * - A12 Succession Bench Strength & Skill Gap Analysis
 * - A13 Earned Wage Access (Accrued Daily Wages & Payroll Recovery)
 * - A14 People Analytics, Flight-Risk Scoring & Natural-Language HR Query Copilot
 * - A15 6-Language Indian Vernacular Dictionary (EN, HI, TA, TE, KN, MR)
 * - A16 Bank H2H CSV, TallyPrime XML, Zoho Books Journal & Slack/Teams Approval Cards
 * - A17 Plant Canteen Subsidy Aggregator & PPE Renewal Alerts
 */

// ---------------------------------------------------------------------------
// A12: SUCCESSION BENCH STRENGTH & SKILLS GAP
// ---------------------------------------------------------------------------

export function computeBenchStrengthMetrics(
  roles: Array<{
    id: string;
    criticality: string;
    riskOfLoss: string;
    nominations: Array<{ readinessHorizon: string; status: string }>;
  }>
) {
  const totalRoles = roles.length;
  let readyNowCovered = 0;
  let anySuccessorCovered = 0;
  let highRiskUncovered = 0;

  for (const r of roles) {
    const activeNoms = (r.nominations || []).filter((n) => n.status === "active");
    const hasReadyNow = activeNoms.some((n) => n.readinessHorizon === "ready_now");
    if (hasReadyNow) readyNowCovered++;
    if (activeNoms.length > 0) anySuccessorCovered++;
    if (r.riskOfLoss === "high" && !hasReadyNow) highRiskUncovered++;
  }

  return {
    totalRoles,
    readyNowCovered,
    anySuccessorCovered,
    highRiskUncovered,
    benchStrengthPct: totalRoles > 0 ? Math.round((readyNowCovered / totalRoles) * 100) : 0,
    pipelineCoveragePct: totalRoles > 0 ? Math.round((anySuccessorCovered / totalRoles) * 100) : 0,
  };
}

export function computeSkillGap(currentLevel: number, targetLevel: number) {
  const cur = Math.min(5, Math.max(1, Number(currentLevel || 1)));
  const tgt = Math.min(5, Math.max(1, Number(targetLevel || 4)));
  const gap = Math.max(0, tgt - cur);
  return {
    currentLevel: cur,
    targetLevel: tgt,
    gap,
    status: gap === 0 ? "proficient" : gap === 1 ? "developing" : "critical_gap",
  };
}

// ---------------------------------------------------------------------------
// A13: EARNED WAGE ACCESS (EWA) ACCRUED DRAWDOWN ENGINE
// ---------------------------------------------------------------------------

export function calculateEarnedWageEligibility(input: {
  monthlyNetBaseInr: number;
  daysWorkedSoFar: number;
  maxDrawdownPctOfEarned: number;
  alreadyDrawnThisMonthInr?: number;
  flatConvenienceFeeInr?: number;
  minDaysWorkedRequired?: number;
}) {
  const monthly = Math.max(0, Number(input.monthlyNetBaseInr || 0));
  const days = Math.min(30, Math.max(0, Number(input.daysWorkedSoFar || 0)));
  const maxPct = Math.min(80, Math.max(10, Number(input.maxDrawdownPctOfEarned ?? 50)));
  const drawn = Math.max(0, Number(input.alreadyDrawnThisMonthInr || 0));
  const fee = Math.max(0, Number(input.flatConvenienceFeeInr ?? 49));
  const minDays = Math.max(1, Number(input.minDaysWorkedRequired ?? 5));

  const earnedWageAccruedInr = Math.round(((monthly / 30) * days) * 100) / 100;
  const grossCapInr = Math.round((earnedWageAccruedInr * (maxPct / 100)) * 100) / 100;
  const maxEligibleInr = days < minDays ? 0 : Math.max(0, Math.round((grossCapInr - drawn) * 100) / 100);

  return {
    eligible: maxEligibleInr > fee,
    daysWorkedSoFar: days,
    minDaysWorkedRequired: minDays,
    earnedWageAccruedInr,
    alreadyDrawnThisMonthInr: drawn,
    maxEligibleInr,
    flatConvenienceFeeInr: fee,
  };
}

// ---------------------------------------------------------------------------
// A14: PEOPLE ANALYTICS & PREDICTIVE FLIGHT-RISK SCORING
// ---------------------------------------------------------------------------

export function scoreEmployeeFlightRisk(input: {
  tenureMonths: number;
  lastAppraisalRating?: number | null;
  monthsSinceLastRevision?: number;
  absentDaysLast60d?: number;
}) {
  let riskScore = 15; // baseline
  const factors: string[] = [];

  if (input.tenureMonths >= 18 && input.tenureMonths <= 36) {
    riskScore += 18;
    factors.push("18–36 month mid-tenure mobility window");
  }
  if ((input.monthsSinceLastRevision ?? 0) >= 14) {
    riskScore += 25;
    factors.push("No salary revision in 14+ months");
  }
  if (input.lastAppraisalRating != null && input.lastAppraisalRating <= 2.5) {
    riskScore += 22;
    factors.push("Low recent appraisal rating (≤ 2.5)");
  } else if (input.lastAppraisalRating != null && input.lastAppraisalRating >= 4.5 && (input.monthsSinceLastRevision ?? 0) >= 12) {
    riskScore += 20;
    factors.push("High performer awaiting compensation recognition");
  }
  if ((input.absentDaysLast60d ?? 0) >= 5) {
    riskScore += 18;
    factors.push("Elevated recent unplanned absences");
  }

  riskScore = Math.min(98, Math.max(5, riskScore));
  const band: "high" | "medium" | "low" = riskScore >= 60 ? "high" : riskScore >= 35 ? "medium" : "low";
  return { riskScore, band, factors };
}

export function answerNaturalLanguageHrQuery(
  query: string,
  metrics: {
    activeHeadcount: number;
    femalePct: number;
    malePct: number;
    monthlyPayrollBurnInr: number;
    highFlightRiskCount: number;
    attritionCount: number;
    avgEnps: number | null;
    presentTodayCount: number;
    topHighRiskNames?: string[];
  }
): { intent: string; answer: string } {
  const q = String(query || "").toLowerCase();
  if (/flight|risk|retain|attrition|leave company|quit/.test(q)) {
    const names =
      Array.isArray(metrics.topHighRiskNames) && metrics.topHighRiskNames.length > 0
        ? ` Top watchlist: ${metrics.topHighRiskNames.join(", ")}.`
        : "";
    return {
      intent: "flight_risk",
      answer: `${metrics.highFlightRiskCount} active employee(s) are currently flagged as High Flight Risk based on tenure, compensation stagnation, absences, and appraisal signals.${names} Recorded exits in tracking: ${metrics.attritionCount}.`,
    };
  }
  if (/dei|gender|divers|women|female/.test(q)) {
    return {
      intent: "dei",
      answer: `Workforce gender diversity across ${metrics.activeHeadcount} active employees: ${metrics.femalePct}% Female, ${metrics.malePct}% Male.`,
    };
  }
  if (/payroll|cost|ctc|salary|burn|spend/.test(q)) {
    return {
      intent: "payroll_cost",
      answer: `Estimated monthly payroll CTC burn across ${metrics.activeHeadcount} active employees is INR ${Math.round(metrics.monthlyPayrollBurnInr).toLocaleString("en-IN")} (~INR ${(metrics.monthlyPayrollBurnInr * 12 / 10000000).toFixed(2)} Cr annualized).`,
    };
  }
  if (/enps|engagement|mood|sentiment/.test(q)) {
    return {
      intent: "engagement",
      answer:
        metrics.avgEnps != null
          ? `Current organization eNPS score is ${metrics.avgEnps >= 0 ? `+${metrics.avgEnps}` : metrics.avgEnps} across pulse responses.`
          : "No eNPS survey responses have been submitted yet. Launch a pulse survey in the Engagement Suite.",
    };
  }
  if (/attend|present|today/.test(q)) {
    return {
      intent: "attendance",
      answer: `${metrics.presentTodayCount} of ${metrics.activeHeadcount} active employees have recorded attendance today.`,
    };
  }
  return {
    intent: "headcount_summary",
    answer: `MasterHRMS Live Snapshot: ${metrics.activeHeadcount} active employees (${metrics.femalePct}% Female), INR ${Math.round(metrics.monthlyPayrollBurnInr).toLocaleString("en-IN")}/mo payroll burn, ${metrics.highFlightRiskCount} high flight-risk alert(s), and ${metrics.presentTodayCount} present today.`,
  };
}

// ---------------------------------------------------------------------------
// A15: 6-LANGUAGE INDIAN VERNACULAR DICTIONARY (EN, HI, TA, TE, KN, MR)
// ---------------------------------------------------------------------------

export type VernacularLocale = "en" | "hi" | "ta" | "te" | "kn" | "mr";

export const VERNACULAR_DICTIONARY: Record<
  VernacularLocale,
  {
    languageName: string;
    greeting: string;
    subtitle: string;
    attendance: string;
    applyLeave: string;
    payslip: string;
    myShift: string;
    helpdesk: string;
    ewaAdvance: string;
    clockInNow: string;
    presentDays: string;
    latestNetPay: string;
  }
> = {
  en: {
    languageName: "English",
    greeting: "Welcome, Worker Portal",
    subtitle: "Simple icon-first access for attendance, leave, payslips & shifts",
    attendance: "Smart Punch / Attendance",
    applyLeave: "Apply Leave",
    payslip: "My Payslips",
    myShift: "My Shift & Roster",
    helpdesk: "HR Helpdesk",
    ewaAdvance: "Earned Wage Access",
    clockInNow: "Punch In / Out",
    presentDays: "Days Present (This Month)",
    latestNetPay: "Latest Net Salary",
  },
  hi: {
    languageName: "हिन्दी (Hindi)",
    greeting: "स्वागत है — कर्मचारी पोर्टल",
    subtitle: "हाज़िरी, छुट्टी, सैलरी स्लिप और शिफ्ट की आसान जानकारी",
    attendance: "हाज़िरी / पंच करें",
    applyLeave: "छुट्टी के लिए आवेदन",
    payslip: "मेरी सैलरी स्लिप",
    myShift: "मेरी शिफ्ट",
    helpdesk: "सहायता केंद्र (HR)",
    ewaAdvance: "अग्रिम वेतन (EWA)",
    clockInNow: "इन / आउट पंच",
    presentDays: "इस महीने उपस्थिति",
    latestNetPay: "अंतिम शुद्ध वेतन",
  },
  ta: {
    languageName: "தமிழ் (Tamil)",
    greeting: "வணக்கம் — பணியாளர் தளம்",
    subtitle: "வருகைப்பதிவு, விடுப்பு, சம்பள சீட்டு மற்றும் ஷிப்ட் விவரங்கள்",
    attendance: "வருகைப்பதிவு (Punch)",
    applyLeave: "விடுப்பு விண்ணப்பம்",
    payslip: "என் சம்பள சீட்டு",
    myShift: "என் ஷிப்ட் நேரம்",
    helpdesk: "உதவி மையம் (HR)",
    ewaAdvance: "முன்பண சம்பளம் (EWA)",
    clockInNow: "உள் / வெளி பதிவு",
    presentDays: "இந்த மாத வருகை நாட்கள்",
    latestNetPay: "கடைசி நிகர சம்பளம்",
  },
  te: {
    languageName: "తెలుగు (Telugu)",
    greeting: "స్వాగతం — ఉద్యోగి పోర్టల్",
    subtitle: "హాజరు, సెలవు, జీతం స్లిప్ మరియు షిఫ్ట్ వివరాలు",
    attendance: "హాజరు / పంచ్",
    applyLeave: "సెలవు దరఖాస్తు",
    payslip: "నా పేస్లిప్స్",
    myShift: "నా షిఫ్ట్",
    helpdesk: "HR సహాయ కేంద్రం",
    ewaAdvance: "ముందస్తు జీతం (EWA)",
    clockInNow: "పంచ్ ఇన్ / అవుట్",
    presentDays: "ఈ నెల హాజరు రోజులు",
    latestNetPay: "చివరి నికర జీతం",
  },
  kn: {
    languageName: "ಕನ್ನಡ (Kannada)",
    greeting: "ಸ್ವಾಗತ — ಉದ್ಯೋಗಿ ಪೋರ್ಟಲ್",
    subtitle: "ಹಾಜರಾತಿ, ರಜೆ, ವೇತನ ಚೀಟಿ ಮತ್ತು ಶಿಫ್ಟ್ ಮಾಹಿತಿ",
    attendance: "ಹಾಜರಾತಿ / ಪಂಚ್",
    applyLeave: "ರಜೆ ಅರ್ಜಿ",
    payslip: "ನನ್ನ ವೇತನ ಚೀಟಿ",
    myShift: "ನನ್ನ ಶಿಫ್ಟ್",
    helpdesk: "HR ಸಹಾಯವಾಣಿ",
    ewaAdvance: "ಮುಂಗಡ ವೇತನ (EWA)",
    clockInNow: "ಪಂಚ್ ಇನ್ / ಔಟ್",
    presentDays: "ಈ ತಿಂಗಳ ಹಾಜರಾತಿ",
    latestNetPay: "ಕೊನೆಯ ನಿವ್ವಳ ವೇತನ",
  },
  mr: {
    languageName: "मराठी (Marathi)",
    greeting: "स्वागत आहे — कर्मचारी पोर्टल",
    subtitle: "हजेरी, रजा, पगार स्लिप आणि शिफ्टची सोपी माहिती",
    attendance: "हजेरी / पंच करा",
    applyLeave: "रजेसाठी अर्ज",
    payslip: "माझी पगार स्लिप",
    myShift: "माझी शिफ्ट",
    helpdesk: "HR मदत केंद्र",
    ewaAdvance: "आगाऊ पगार (EWA)",
    clockInNow: "इन / आउट पंच",
    presentDays: "या महिन्याची हजेरी",
    latestNetPay: "शेवटचा निव्वळ पगार",
  },
};

// ---------------------------------------------------------------------------
// A16: BANK H2H CSV, TALLYPRIME XML & ZOHO BOOKS PAYROLL JOURNAL GENERATORS
// ---------------------------------------------------------------------------

export function buildBankH2hNeftCsv(
  rows: Array<{
    employeeCode: string;
    beneficiaryName: string;
    bankAccount: string;
    bankIfsc: string;
    netSalary: number;
    periodLabel: string;
  }>
): string {
  const header = "PaymentType,BeneficiaryCode,BeneficiaryName,AccountNumber,IFSC,AmountINR,Narration";
  const lines = rows.map((r) =>
    [
      "NEFT",
      r.employeeCode,
      `"${String(r.beneficiaryName).replace(/"/g, "")}"`,
      r.bankAccount || "MISSING_ACCT",
      r.bankIfsc || "MISSING_IFSC",
      Number(r.netSalary || 0).toFixed(2),
      `"Salary ${r.periodLabel}"`,
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

export function buildTallyPayrollJournalXml(input: {
  companyName: string;
  periodLabel: string;
  voucherDateYyyymmdd: string;
  totalGrossInr: number;
  totalDeductionsInr: number;
  totalNetPayableInr: number;
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Journal" ACTION="Create">
            <DATE>${input.voucherDateYyyymmdd}</DATE>
            <NARRATION>Monthly Payroll Journal - ${input.periodLabel} (${input.companyName})</NARRATION>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Salary &amp; Wages Expense</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-${input.totalGrossInr.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Statutory Deductions Payable (PF/ESIC/TDS/PT)</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${input.totalDeductionsInr.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Net Salary Payable</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${input.totalNetPayableInr.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export function buildZohoBooksPayrollCsv(input: {
  periodLabel: string;
  journalDate: string;
  totalGrossInr: number;
  totalDeductionsInr: number;
  totalNetPayableInr: number;
}): string {
  return [
    "Journal Date,Reference Number,Account,Description,Debit,Credit",
    `${input.journalDate},PAY-${input.periodLabel},Salaries and Employee Wages,Monthly Gross Payroll (${input.periodLabel}),${input.totalGrossInr.toFixed(2)},0.00`,
    `${input.journalDate},PAY-${input.periodLabel},Statutory Liabilities Payable,EPF ESIC PT & TDS Withheld (${input.periodLabel}),0.00,${input.totalDeductionsInr.toFixed(2)}`,
    `${input.journalDate},PAY-${input.periodLabel},Payroll Clearing / Net Salaries Payable,Net Salary Disbursement (${input.periodLabel}),0.00,${input.totalNetPayableInr.toFixed(2)}`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// A17: PLANT OPERATIONS (CANTEEN DEDUCTIONS & PPE RENEWAL AUDIT)
// ---------------------------------------------------------------------------

export function aggregateCanteenDeductions(
  logs: Array<{ employeeId: string; fullPriceInr: number; subsidyInr: number; employeeDeductionInr: number }>
) {
  let totalMeals = 0;
  let totalSubsidyInr = 0;
  let totalEmployeeDeductionInr = 0;
  const perEmployee = new Map<string, { meals: number; deductionInr: number; subsidyInr: number }>();

  for (const l of logs) {
    totalMeals += 1;
    const sub = Number(l.subsidyInr || 0);
    const ded = Number(l.employeeDeductionInr || 0);
    totalSubsidyInr += sub;
    totalEmployeeDeductionInr += ded;
    const cur = perEmployee.get(l.employeeId) || { meals: 0, deductionInr: 0, subsidyInr: 0 };
    cur.meals += 1;
    cur.deductionInr += ded;
    cur.subsidyInr += sub;
    perEmployee.set(l.employeeId, cur);
  }

  return {
    totalMeals,
    totalSubsidyInr: Math.round(totalSubsidyInr * 100) / 100,
    totalEmployeeDeductionInr: Math.round(totalEmployeeDeductionInr * 100) / 100,
    uniqueEmployees: perEmployee.size,
  };
}

export function evaluatePpeRenewalStatus(renewalDueAt: Date | string, asOfDate: Date | string = new Date()) {
  const daysUntilDue = Math.ceil(
    (new Date(renewalDueAt).getTime() - new Date(asOfDate).getTime()) / 86400000
  );
  return {
    daysUntilDue,
    status: daysUntilDue < 0 ? "overdue" : daysUntilDue <= 30 ? "due_soon" : "valid",
  };
}
