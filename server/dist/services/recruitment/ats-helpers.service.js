"use strict";
/**
 * FIX-057 (GAP-049): Recruitment ATS Stage Normalization, Resume Text Parser & Offer CTC Breakup Builder.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANONICAL_ATS_STAGES = void 0;
exports.normalizeAtsStage = normalizeAtsStage;
exports.parseResumePlainText = parseResumePlainText;
exports.buildIndianOfferCtcBreakup = buildIndianOfferCtcBreakup;
exports.CANONICAL_ATS_STAGES = [
    "applied",
    "screening",
    "shortlisted",
    "interview",
    "offer",
    "hired",
    "rejected",
    "withdrawn",
];
/** Normalizes legacy/mobile ATS stage aliases (e.g. 'offered' -> 'offer', 'new' -> 'applied') */
function normalizeAtsStage(raw) {
    const s = String(raw || "applied").trim().toLowerCase();
    if (s === "offered" || s === "offer_released" || s === "offer_sent")
        return "offer";
    if (s === "new" || s === "submitted")
        return "applied";
    if (s === "screen" || s === "review")
        return "screening";
    if (s === "interviewing" || s === "scheduled")
        return "interview";
    if (s === "selected" || s === "converted")
        return "hired";
    if (s === "declined" || s === "disqualified")
        return "rejected";
    if (s === "canceled" || s === "cancelled")
        return "withdrawn";
    return exports.CANONICAL_ATS_STAGES.includes(s) ? s : "applied";
}
const KNOWN_SKILLS = [
    "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Python", "Java", "SQL",
    "PostgreSQL", "Docker", "Kubernetes", "AWS", "Azure", "HRMS", "Payroll", "SAP",
    "Tally", "Excel", "GST", "TDS", "EPF", "ESIC", "Recruitment", "Salesforce",
];
/** Extracts contact details, skills & experience years from plain resume text (PDF/DOCX extracted text) */
function parseResumePlainText(text) {
    const clean = String(text || "");
    const emailMatch = clean.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const phoneMatch = clean.match(/(?:\+91[\s-]?)?[6-9]\d{9}\b/);
    const expMatch = clean.match(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)?/i);
    const lower = clean.toLowerCase();
    const skills = KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
    return {
        email: emailMatch ? emailMatch[0].toLowerCase() : null,
        phone: phoneMatch ? phoneMatch[0].replace(/[\s-]/g, "") : null,
        skills,
        yearsOfExperience: expMatch ? Number(expMatch[1]) : null,
    };
}
/** Standard Indian Offer Letter Annual & Monthly CTC Breakup Generator */
function buildIndianOfferCtcBreakup(annualCtcInr, opts) {
    const annual = Math.max(0, Math.round(Number(annualCtcInr || 0)));
    const monthlyCtc = Math.round((annual / 12) * 100) / 100;
    const basicMonthly = Math.round(monthlyCtc * 0.4 * 100) / 100;
    const hraPct = opts?.metroHra === false ? 0.4 : 0.5;
    const hraMonthly = Math.round(basicMonthly * hraPct * 100) / 100;
    const employerPfBase = opts?.pfCapped !== false ? Math.min(15_000, basicMonthly) : basicMonthly;
    const employerPfMonthly = Math.round(employerPfBase * 0.12);
    const employerEsiMonthly = monthlyCtc <= 21_000 ? Math.ceil(monthlyCtc * 0.0325) : 0;
    const specialAllowanceMonthly = Math.max(0, Math.round((monthlyCtc - basicMonthly - hraMonthly - employerPfMonthly - employerEsiMonthly) * 100) / 100);
    const grossMonthly = Math.round((basicMonthly + hraMonthly + specialAllowanceMonthly) * 100) / 100;
    return {
        annualCtcInr: annual,
        monthlyCtcInr: monthlyCtc,
        components: [
            { code: "BASIC", name: "Basic Salary", monthlyInr: basicMonthly, annualInr: Math.round(basicMonthly * 12) },
            { code: "HRA", name: "House Rent Allowance", monthlyInr: hraMonthly, annualInr: Math.round(hraMonthly * 12) },
            { code: "SPECIAL", name: "Special Allowance", monthlyInr: specialAllowanceMonthly, annualInr: Math.round(specialAllowanceMonthly * 12) },
            { code: "EPF_ER", name: "Employer PF Contribution", monthlyInr: employerPfMonthly, annualInr: employerPfMonthly * 12 },
            ...(employerEsiMonthly > 0
                ? [{ code: "ESI_ER", name: "Employer ESI Contribution", monthlyInr: employerEsiMonthly, annualInr: employerEsiMonthly * 12 }]
                : []),
        ],
        grossMonthlyInr: grossMonthly,
        employerStatutoryMonthlyInr: employerPfMonthly + employerEsiMonthly,
    };
}
