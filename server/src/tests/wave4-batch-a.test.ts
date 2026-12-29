import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { countWorkingDaysInMonth, isWorkingDay } from "../lib/working-days";
import { calculateRetroactiveArrears } from "../services/payroll/retro-arrears-calculator.service";
import {
  filterHolidaysForEmployeeState,
  validateLeaveClubbing,
  validateOptionalHolidayQuota,
} from "../lib/leave-policy-guards";
import { validateKraWeightageTotal } from "../lib/kra-weightage";
import { checkCandidateRehireWarning } from "../lib/rehire-check";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 4 — Implemented Security Fixes & Domain Engines", () => {
  it("FIX-067: safeJsonLd neutralizes </script> breakout across all 10 CMS JSON-LD pages", () => {
    const helper = fs.readFileSync(path.join(ROOT, "CMS/src/lib/safe-json-ld.ts"), "utf8");
    expect(helper).toContain("\\u003c");
    for (const rel of [
      "CMS/src/app/blog/[slug]/page.tsx",
      "CMS/src/app/careers/[id]/layout.tsx",
      "CMS/src/app/compare/[slug]/page.tsx",
      "CMS/src/app/faq/page.tsx",
      "CMS/src/app/industries/[slug]/page.tsx",
      "CMS/src/app/modules/[slug]/page.tsx",
      "CMS/src/app/pricing/page.tsx",
      "CMS/src/app/services/[slug]/page.tsx",
      "CMS/src/app/solutions/[slug]/page.tsx",
      "CMS/src/app/layout.tsx",
    ]) {
      expect(fs.readFileSync(path.join(ROOT, rel), "utf8")).toContain("safeJsonLd(");
    }
  });

  it("FIX-066, FIX-074, FIX-060, FIX-076, FIX-077 verified in source", () => {
    const ws = fs.readFileSync(path.join(ROOT, "server/src/routes/workspace.routes.ts"), "utf8");
    expect(ws).toContain("ROLE_ESCALATION_FORBIDDEN");
    expect(ws).toContain("WEAK_PASSWORD");
    expect(ws).toContain("templateKey:");

    const apps = fs.readFileSync(path.join(ROOT, "CMS/src/nav/common-apps.ts"), "utf8");
    expect(apps).toContain('tenant: "/tenant/todo?scope=team"');
    expect(apps).toContain('hr: "/hr/todo?scope=team"');

    const assetPage = fs.readFileSync(path.join(ROOT, "CMS/src/app/a/[tag]/page.tsx"), "utf8");
    expect(assetPage).toContain("QRCode.toDataURL");
    expect(assetPage).not.toContain("[ QR CODE ]");

    const emailMw = fs.readFileSync(
      path.join(ROOT, "server/src/middleware/hr-email-auto-trigger.middleware.ts"),
      "utf8"
    );
    expect(emailMw).toContain('offerStatus !== "sent"');

    const pb = fs.readFileSync(path.join(ROOT, "server/src/routes/preboarding-bgv.routes.ts"), "utf8");
    expect(pb).toContain("PREBOARDING_GATES_INCOMPLETE");
    expect(pb).toContain("PREBOARDING_FORCE_CONVERSION_OVERRIDE");
  });

  it("FIX-053: Working-days helper enforces 2nd & 4th Saturday off", () => {
    // August 2026: Saturdays are 1, 8 (2nd), 15 (3rd), 22 (4th), 29 (5th)
    expect(isWorkingDay(new Date("2026-08-01T00:00:00Z"), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(true);
    expect(isWorkingDay(new Date("2026-08-08T00:00:00Z"), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(false);
    expect(isWorkingDay(new Date("2026-08-15T00:00:00Z"), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(true);
    expect(isWorkingDay(new Date("2026-08-22T00:00:00Z"), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(false);
    expect(countWorkingDaysInMonth(2026, 8, "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(24);
  });

  it("FIX-064: Retroactive salary revision arrears calculator computes earning + EPF + ESI deltas", () => {
    const res = calculateRetroactiveArrears([
      {
        month: 4,
        year: 2026,
        paidDaysRatio: 1,
        oldBasicMonthly: 10_000,
        oldGrossMonthly: 18_000,
        newBasicMonthly: 12_000,
        newGrossMonthly: 20_000,
        epfApplicable: true,
        esiApplicable: true,
      },
    ]);
    expect(res.totalGrossArrear).toBe(2_000);
    expect(res.totalEmployeeEpfDelta).toBe(240);
    expect(res.totalEmployeeEsiDelta).toBe(15);
    expect(res.totalNetPayableArrear).toBe(1_745);
  });

  it("FIX-055, FIX-058, FIX-062: Leave guards, KRA 100% check, and rehire warning", () => {
    expect(
      validateLeaveClubbing("CL", ["EL"], [{ leaveTypeA: "CL", leaveTypeB: "EL", allowed: false }]).ok
    ).toBe(false);
    expect(validateOptionalHolidayQuota(2, 2).ok).toBe(false);
    expect(
      filterHolidaysForEmployeeState(
        [
          { name: "Pongal", stateCodes: ["TN"] },
          { name: "Republic Day", stateCodes: ["ALL"] },
          { name: "Gudi Padwa", stateCodes: ["MH"] },
        ],
        "TN"
      ).length
    ).toBe(2);

    expect(validateKraWeightageTotal([{ title: "A", weightagePct: 60 }, { title: "B", weightagePct: 40 }]).ok).toBe(true);
    expect(validateKraWeightageTotal([{ title: "A", weightagePct: 60 }]).ok).toBe(false);

    const warn = checkCandidateRehireWarning(
      { email: "ex@co.com" },
      [{ employeeCode: "EMP-9", email: "ex@co.com", rehireEligible: false, exitReason: "Misconduct" }]
    );
    expect(warn.matched).toBe(true);
    expect(warn.rehireEligible).toBe(false);
  });
});
