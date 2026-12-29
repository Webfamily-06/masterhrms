import crypto from "crypto";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildIndianOfferCtcBreakup,
  normalizeAtsStage,
  parseResumePlainText,
} from "../services/recruitment/ats-helpers.service";
import {
  createSecurityCacheStore,
  verifyExternalCronSecret,
} from "../lib/security-cache";
import {
  dispatchRazorpayXPayout,
  verifyRazorpayXWebhookSignature,
} from "../services/banking/direct-bank-payout.service";
import { normalizeCanonicalPermissionCode } from "../lib/permission-matcher";
import { calculateProfessionalTax } from "../services/payroll-engine.service";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

describe("Wave 4 Remaining & Wave 5 Complete Regression Suite (FIX-057, 068, 070-072, 079-090)", () => {
  it("FIX-057: normalizes ATS stages, parses resume text, and computes balanced Indian CTC breakup", () => {
    expect(normalizeAtsStage("offered")).toBe("offer");
    expect(normalizeAtsStage("new")).toBe("applied");
    expect(normalizeAtsStage("converted")).toBe("hired");

    const parsed = parseResumePlainText(
      "Priya Nair | priya.nair@example.com | +91 9876543210 | 6 years of experience in TypeScript, React, Node.js, Payroll"
    );
    expect(parsed.email).toBe("priya.nair@example.com");
    expect(parsed.phone).toBe("+919876543210");
    expect(parsed.yearsOfExperience).toBe(6);
    expect(parsed.skills).toEqual(expect.arrayContaining(["TypeScript", "React", "Node.js", "Payroll"]));

    const ctc = buildIndianOfferCtcBreakup(1_200_000, { metroHra: true, pfCapped: true });
    expect(ctc.monthlyCtcInr).toBe(100_000);
    expect(ctc.grossMonthlyInr + ctc.employerStatutoryMonthlyInr).toBe(100_000);
  });

  it("FIX-068: provides bounded security counter store & constant-time cron secret verification", async () => {
    const store = createSecurityCacheStore();
    const first = await store.increment("test:ratelimit:k1", 60);
    const second = await store.increment("test:ratelimit:k1", 60);
    expect(first.count).toBe(1);
    expect(second.count).toBe(2);

    const secret = "super-strong-cron-secret-value-2026";
    expect(verifyExternalCronSecret(`Bearer ${secret}`, secret)).toBe(true);
    expect(verifyExternalCronSecret("Bearer wrong-secret-value-2026", secret)).toBe(false);
    expect(verifyExternalCronSecret("Bearer short", "short")).toBe(false);
  });

  it("FIX-070 & FIX-071: dialog supports modal variant and consolidation runbook verifies unmounted legacy route", () => {
    const dialogSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/dialog.tsx"), "utf8");
    const planDoc = fs.readFileSync(
      path.join(REPO_ROOT, "docs/runbooks/FIX-071_ARCHITECTURE_CONSOLIDATION_PLAN.md"),
      "utf8"
    );
    const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");

    expect(dialogSrc).toContain('variant?: "drawer" | "modal"');
    expect(planDoc).toContain("FIX-071");
    expect(indexSrc).not.toContain("google-leads.routes");
  });

  it("FIX-072: enforces Maker-Checker SoD, fail-closed creds, and HMAC webhook verification for direct bank payouts", async () => {
    const sodFail = await dispatchRazorpayXPayout({
      idempotencyKey: "pay-1",
      payrollRunId: "run-1",
      employeeId: "emp-1",
      beneficiaryName: "Arun Kumar",
      accountNumber: "1234567890",
      ifsc: "HDFC0000123",
      amountInr: 75000,
      mode: "NEFT",
      narration: "Salary June 2026",
      createdBy: "user-1",
      approvedBy: "user-1",
    });
    expect(sodFail.ok).toBe(false);
    expect(sodFail.status).toBe("rejected_sod");

    const uncfg = await dispatchRazorpayXPayout({
      idempotencyKey: "pay-2",
      payrollRunId: "run-1",
      employeeId: "emp-1",
      beneficiaryName: "Arun Kumar",
      accountNumber: "1234567890",
      ifsc: "HDFC0000123",
      amountInr: 75000,
      mode: "NEFT",
      narration: "Salary June 2026",
      createdBy: "user-1",
      approvedBy: "user-2",
    });
    expect(uncfg.ok).toBe(false);
    expect(uncfg.status).toBe("unconfigured");

    const payload = JSON.stringify({ event: "payout.processed", payload: { payout: { entity: { utr: "UTR123" } } } });
    const whSecret = "rzpx_webhook_test_secret";
    const sig = crypto.createHmac("sha256", whSecret).update(payload, "utf8").digest("hex");
    expect(verifyRazorpayXWebhookSignature(payload, sig, whSecret)).toBe(true);
    expect(verifyRazorpayXWebhookSignature(payload + "x", sig, whSecret)).toBe(false);
  });

  it("FIX-079 & FIX-080: eliminates 700ms button lag, adds DatePickerInput, aligns 25MB multer & dynamic registry badge", () => {
    const buttonSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/button.tsx"), "utf8");
    const datePickerSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/date-picker-input.tsx"), "utf8");
    const mediaSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/media.routes.ts"), "utf8");
    const statTabSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/payroll/settings/_tabs/statutory-registry-tab.tsx"),
      "utf8"
    );

    expect(buttonSrc).toContain("duration-150");
    expect(buttonSrc).not.toContain("duration-700");
    expect(datePickerSrc).toContain("DatePickerInput");
    expect(mediaSrc).toContain("25 * 1024 * 1024");
    expect(mediaSrc).not.toContain("30 * 1024 * 1024");
    expect(statTabSrc).not.toContain("RELEASE GATE: BLOCKED");
  });

  it("FIX-081, FIX-082 & FIX-083: exposes LeaveType switches, removes auth typo hack & removes fake mock data", () => {
    const leaveTypesSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/leave/types/page.tsx"),
      "utf8"
    );
    const authSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"), "utf8");
    const dashSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/dashboard.routes.ts"), "utf8");
    const alertsSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/alerts.routes.ts"), "utf8");

    expect(leaveTypesSrc).toContain("form.halfDayAllowed");
    expect(leaveTypesSrc).toContain("form.sandwichRule");
    expect(authSrc).not.toContain("tenentadmin@masterhrms.com");
    expect(dashSrc).not.toContain("98 - idx * 2");
    expect(alertsSrc).not.toContain("18 Annual Leave days and 12 Casual Leave days");
  });

  it("FIX-084, FIX-085, FIX-086 & FIX-087: fixes shift-swap leak, mobile ticket categories, allowDuplicate, CSV filters & LMS verify", () => {
    const swapsSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/app/(workspace)/me/attendance/shift-swaps/page.tsx"),
      "utf8"
    );
    const ticketSrc = fs.readFileSync(path.join(REPO_ROOT, "mobile-app/app/sheets/create-ticket.tsx"), "utf8");
    const candidatesSrc = fs.readFileSync(
      path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/recruitment/candidates/page.tsx"),
      "utf8"
    );
    const actLogsSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/app/(workspace)/activity-logs/page.tsx"), "utf8");
    const awardsSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/awards.routes.ts"), "utf8");

    expect(swapsSrc).toContain("const displayIncoming = incomingRequests;");
    expect(swapsSrc).toContain("const displayOutgoing = outgoingRequests;");
    expect(ticketSrc).toContain("'IT & Hardware'");
    expect(ticketSrc).toContain("'Payroll & Salary'");
    expect(candidatesSrc).toContain("allowDuplicate: false");
    expect(actLogsSrc).toContain('params.set("entityType"');
    expect(awardsSrc).toContain("prisma.courseEnrollment.findFirst");
  });

  it("FIX-088, FIX-089 & FIX-090: normalizes legacy permissions, eliminates TN PT 4-paise drift, uses unified working days & seeds HQ Branch", () => {
    expect(normalizeCanonicalPermissionCode("hr:employee:sensitive:read")).toBe("hrm.employees.view_sensitive");
    expect(normalizeCanonicalPermissionCode("meetings.view")).toBe("hrm.meetings.view");

    // Verify Tamil Nadu PT sums to EXACT ₹1,250.00 per half-year and ₹2,500.00 annually (zero 4-paise drift)
    let annualTnPt = 0;
    for (let m = 1; m <= 12; m++) {
      annualTnPt += calculateProfessionalTax(100_000, "TN", m);
    }
    expect(Math.round(annualTnPt * 100) / 100).toBe(2500);

    const matrixSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/routes/masterhrms-suite-bridges.routes.ts"),
      "utf8"
    );
    const onboardSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/services/tenant-onboarding.service.ts"),
      "utf8"
    );
    expect(matrixSrc).toContain("isWorkingDay(cellDate, workingDaysConfig, saturdayPolicy)");
    expect(onboardSrc).toContain("db.branch.create");
  });
});
