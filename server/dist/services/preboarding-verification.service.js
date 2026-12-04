"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PREBOARDING_DOCS = void 0;
exports.verifyVerhoeffChecksum = verifyVerhoeffChecksum;
exports.validateIndianAadhaar = validateIndianAadhaar;
exports.validateIndianPan = validateIndianPan;
exports.validateIndianIfsc = validateIndianIfsc;
exports.validateIndianUan = validateIndianUan;
exports.runSandboxKycAdapter = runSandboxKycAdapter;
exports.runSandboxBgvOrderAdapter = runSandboxBgvOrderAdapter;
exports.buildAppointmentLetterHtml = buildAppointmentLetterHtml;
exports.computePreboardingProgress = computePreboardingProgress;
const crypto_1 = __importDefault(require("crypto"));
/**
 * Wave 1 (A3): Enterprise Pre-boarding & India KYC / BGV Verification Engine
 * Provider-agnostic deterministic sandbox adapters (sandbox_kyc_v1 / sandbox_bgv_v1)
 * designed so live DigiLocker, Surepass, Setu, SpringVerify, IDfy, or AuthBridge
 * credentials can plug in without changing HR or Candidate workflows.
 */
// Verhoeff algorithm tables used by UIDAI Aadhaar checksum validation
const VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
function verifyVerhoeffChecksum(digits) {
    let c = 0;
    const reversed = digits.split("").reverse();
    for (let i = 0; i < reversed.length; i++) {
        const num = Number(reversed[i]);
        if (!Number.isInteger(num) || num < 0 || num > 9)
            return false;
        c = VERHOEFF_D[c][VERHOEFF_P[i % 8][num]];
    }
    return c === 0;
}
function validateIndianAadhaar(raw) {
    const digits = String(raw || "").replace(/[\s-]/g, "");
    if (!/^[2-9][0-9]{11}$/.test(digits)) {
        return {
            valid: false,
            masked: "",
            reason: "Aadhaar must be a 12-digit number starting with digits 2–9.",
        };
    }
    if (!verifyVerhoeffChecksum(digits)) {
        return {
            valid: false,
            masked: `XXXX-XXXX-${digits.slice(-4)}`,
            reason: "Aadhaar failed UIDAI Verhoeff checksum validation.",
        };
    }
    return {
        valid: true,
        masked: `XXXX-XXXX-${digits.slice(-4)}`,
    };
}
function validateIndianPan(raw) {
    const normalized = String(raw || "").trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalized)) {
        return {
            valid: false,
            normalized,
            reason: "PAN must match 10-character Indian format (e.g., ABCDE1234F).",
        };
    }
    const holderMap = {
        P: "Individual",
        C: "Company",
        H: "HUF",
        F: "Firm",
        A: "AOP",
        T: "Trust",
    };
    return {
        valid: true,
        normalized,
        holderCategory: holderMap[normalized[3]] || "Other",
    };
}
function validateIndianIfsc(raw) {
    const normalized = String(raw || "").trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalized)) {
        return {
            valid: false,
            normalized,
            reason: "IFSC must be 11 characters with '0' as the 5th character (e.g., HDFC0001234).",
        };
    }
    return {
        valid: true,
        normalized,
        bankCode: normalized.slice(0, 4),
    };
}
function validateIndianUan(raw) {
    const normalized = String(raw || "").replace(/[\s-]/g, "");
    if (!/^[0-9]{12}$/.test(normalized)) {
        return {
            valid: false,
            normalized,
            reason: "EPFO UAN must be a 12-digit number.",
        };
    }
    return { valid: true, normalized };
}
function runSandboxKycAdapter(input) {
    const refPrefix = input.checkType.toUpperCase().replace(/_/g, "-");
    const refSuffix = crypto_1.default.randomBytes(4).toString("hex").toUpperCase();
    const externalRefId = `SBX-${refPrefix}-${refSuffix}`;
    const provider = process.env.KYC_PROVIDER_ADAPTER || "sandbox_kyc_v1";
    if (input.checkType === "aadhaar_ekyc") {
        const check = validateIndianAadhaar(input.payload.aadhaarNumber || "");
        if (!check.valid) {
            return {
                status: "failed",
                provider,
                externalRefId,
                inputSummary: check.masked || "Invalid Aadhaar",
                confidenceScore: 0,
                remarks: check.reason || "Aadhaar validation failed.",
                resultJson: { valid: false, reason: check.reason, digilockerConsent: false },
            };
        }
        return {
            status: "verified",
            provider,
            externalRefId,
            inputSummary: check.masked,
            confidenceScore: 99.2,
            remarks: "Aadhaar e-KYC (Verhoeff + Sandbox DigiLocker XML) verified.",
            resultJson: {
                valid: true,
                maskedAadhaar: check.masked,
                nameMatched: input.candidateName,
                source: "DigiLocker / UIDAI Sandbox",
                verifiedAt: new Date().toISOString(),
            },
        };
    }
    if (input.checkType === "pan_verify") {
        const check = validateIndianPan(input.payload.panNumber || "");
        if (!check.valid) {
            return {
                status: "failed",
                provider,
                externalRefId,
                inputSummary: check.normalized || "Invalid PAN",
                confidenceScore: 0,
                remarks: check.reason || "PAN validation failed.",
                resultJson: { valid: false, reason: check.reason },
            };
        }
        return {
            status: "verified",
            provider,
            externalRefId,
            inputSummary: check.normalized,
            confidenceScore: 98.5,
            remarks: `PAN verified (${check.holderCategory}) & Aadhaar-PAN seeding active (Sandbox ITD).`,
            resultJson: {
                valid: true,
                pan: check.normalized,
                holderCategory: check.holderCategory,
                aadhaarSeedingStatus: "LINKED",
                nameOnPan: input.candidateName.toUpperCase(),
            },
        };
    }
    if (input.checkType === "bank_penny_drop") {
        const accountNumber = String(input.payload.bankAccount || "").replace(/\s/g, "");
        const ifscCheck = validateIndianIfsc(input.payload.bankIfsc || "");
        const acctValid = /^[0-9]{9,18}$/.test(accountNumber);
        if (!acctValid || !ifscCheck.valid) {
            return {
                status: "failed",
                provider,
                externalRefId,
                inputSummary: `${ifscCheck.normalized || "IFSC"} / ****${accountNumber.slice(-4)}`,
                confidenceScore: 0,
                remarks: !acctValid
                    ? "Bank account number must be 9–18 numeric digits."
                    : ifscCheck.reason || "Invalid IFSC.",
                resultJson: { valid: false, acctValid, ifscValid: ifscCheck.valid },
            };
        }
        const maskedAcct = `XXXX${accountNumber.slice(-4)}`;
        return {
            status: "verified",
            provider,
            externalRefId,
            inputSummary: `${ifscCheck.normalized} • ${maskedAcct}`,
            confidenceScore: 97.8,
            remarks: "IMPS INR 1.00 Penny-Drop succeeded; beneficiary account active & name matched.",
            resultJson: {
                valid: true,
                ifsc: ifscCheck.normalized,
                bankCode: ifscCheck.bankCode,
                bankName: input.payload.bankName || `${ifscCheck.bankCode} Bank`,
                maskedAccount: maskedAcct,
                pennyDropAmountInr: 1,
                beneficiaryName: input.candidateName.toUpperCase(),
                utr: `UTR${Date.now().toString().slice(-10)}`,
            },
        };
    }
    // uan_epfo
    const uanCheck = validateIndianUan(input.payload.uanNumber || "");
    if (!uanCheck.valid) {
        return {
            status: "failed",
            provider,
            externalRefId,
            inputSummary: uanCheck.normalized || "Invalid UAN",
            confidenceScore: 0,
            remarks: uanCheck.reason || "UAN validation failed.",
            resultJson: { valid: false, reason: uanCheck.reason },
        };
    }
    return {
        status: "verified",
        provider,
        externalRefId,
        inputSummary: `UAN ${uanCheck.normalized}`,
        confidenceScore: 96.4,
        remarks: "EPFO UAN active & prior PF service history accessible (Sandbox EPFO).",
        resultJson: {
            valid: true,
            uan: uanCheck.normalized,
            kycSeeded: true,
            memberName: input.candidateName.toUpperCase(),
        },
    };
}
function runSandboxBgvOrderAdapter(input) {
    const vendor = input.vendor || process.env.BGV_PROVIDER_ADAPTER || "sandbox_bgv_v1";
    const orderRef = `BGV-${Date.now().toString(36).toUpperCase()}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
    const selected = Array.isArray(input.packageChecks) && input.packageChecks.length > 0
        ? input.packageChecks
        : ["bgv_employment", "bgv_education", "bgv_address", "bgv_court_criminal"];
    const checks = selected.map((checkType) => ({
        checkType,
        provider: vendor,
        status: "verified",
        externalRefId: `${orderRef}-${checkType.replace("bgv_", "").toUpperCase()}`,
        confidenceScore: checkType === "bgv_court_criminal" ? 100 : 96.5,
        inputSummary: checkType === "bgv_employment"
            ? input.currentCompany || "Prior Employer Verification"
            : checkType === "bgv_education"
                ? "Highest Degree & University Registry"
                : checkType === "bgv_address"
                    ? "Digital Geo-Tagged Address Check"
                    : "e-Courts & District Crime Registry",
        remarks: `Clear (Green) via ${vendor} sandbox orchestration.`,
        resultJson: {
            orderRef,
            vendor,
            candidateName: input.candidateName,
            verdict: "GREEN_CLEAR",
            completedAt: new Date().toISOString(),
        },
    }));
    return { vendor, orderRef, checks };
}
exports.DEFAULT_PREBOARDING_DOCS = [
    { docType: "aadhaar_card", title: "Aadhaar Card / DigiLocker e-Aadhaar", isMandatory: true },
    { docType: "pan_card", title: "PAN Card Copy", isMandatory: true },
    { docType: "cancelled_cheque", title: "Cancelled Cheque / Bank Passbook", isMandatory: true },
    { docType: "education_cert", title: "Highest Education Degree / Marksheet", isMandatory: true },
    { docType: "passport_photo", title: "Passport-Size Photograph", isMandatory: true },
    { docType: "relieving_letter", title: "Previous Employer Relieving / Experience Letter", isMandatory: false },
    { docType: "payslips_3m", title: "Last 3 Months Payslips", isMandatory: false },
];
function buildAppointmentLetterHtml(input) {
    const isFte = input.employmentType === "fixed_term";
    return `
    <div style="font-family: Arial, sans-serif; line-height: 1.65; color: #0f172a;">
      <div style="border-bottom: 2px solid #0d6efd; padding-bottom: 12px; margin-bottom: 16px;">
        <h2 style="margin: 0; color: #0f172a;">${input.companyName}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #475569;">
          Mandatory Statutory Appointment Letter (India Four Labour Codes Compliant) &bull; Ref: <strong>${input.letterNumber}</strong>
        </p>
      </div>
      <p>Dear <strong>${input.candidateName}</strong>,</p>
      <p>
        We are pleased to appoint you to the position of <strong>${input.designationTitle}</strong>
        with <strong>${input.companyName}</strong> effective <strong>${input.joiningDate}</strong>.
      </p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Employment Category</strong></td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${isFte ? "Fixed-Term Employment (Code on Social Security 1-Year Pro-Rata Gratuity Eligible)" : "Permanent Full-Time Employment"}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Annual Cost to Company (CTC)</strong></td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;"><strong>INR ${Number(input.annualCtc || 0).toLocaleString("en-IN")}</strong></td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Statutory Wage Structure</strong></td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">Basic + DA &ge; 50% of Remuneration (Code on Wages, 2019 s.2(y) compliant); EPF, ESIC, PT &amp; Income-tax Act 2025 Section 392 TDS as applicable.</td>
        </tr>
      </table>
      <p>
        This appointment is subject to completion of pre-boarding KYC &amp; Background Verification (BGV).
        Please digitally acknowledge and e-sign this letter prior to your joining date.
      </p>
      <p style="margin-top: 24px;">For <strong>${input.companyName}</strong>,<br/>People Operations &amp; Human Resources</p>
    </div>
  `.trim();
}
function computePreboardingProgress(input) {
    let score = 0;
    const blockers = [];
    // 1. Personal Details (20%)
    const pd = input.personalDetailsJson || {};
    if (pd.dateOfBirth && pd.presentAddress && pd.emergencyContactPhone) {
        score += 20;
    }
    else {
        blockers.push("Personal details & emergency contact incomplete.");
    }
    // 2. Mandatory Documents Uploaded/Verified (30%)
    const mandatoryDocs = input.documents.filter((d) => d.isMandatory);
    const completedDocs = mandatoryDocs.filter((d) => ["uploaded", "verified"].includes(d.status));
    if (mandatoryDocs.length > 0) {
        const ratio = completedDocs.length / mandatoryDocs.length;
        score += Math.round(ratio * 30);
        if (completedDocs.length < mandatoryDocs.length) {
            blockers.push(`${mandatoryDocs.length - completedDocs.length} mandatory document(s) pending upload.`);
        }
    }
    else {
        score += 30;
    }
    // 3. Core India KYC Verified: PAN + Aadhaar/Bank (30%)
    const kycTypes = ["aadhaar_ekyc", "pan_verify", "bank_penny_drop"];
    const verifiedKycCount = kycTypes.filter((t) => input.checks.some((c) => c.checkType === t && c.status === "verified")).length;
    score += Math.round((verifiedKycCount / kycTypes.length) * 30);
    if (verifiedKycCount < 2) {
        blockers.push("At least PAN and Aadhaar/Bank KYC checks must be verified.");
    }
    // 4. Appointment Letter e-Signed (20%)
    if (input.esignStatus === "sandbox_signed" || input.esignStatus === "signed") {
        score += 20;
    }
    else {
        blockers.push("Mandatory Appointment Letter not yet e-signed.");
    }
    const progressPct = Math.min(100, Math.max(0, score));
    const readyToJoin = blockers.length === 0 && progressPct >= 90;
    return { progressPct, readyToJoin, blockers };
}
