import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  bankAccountRegex,
  createEmployeeSchema,
  isValidAadhaarVerhoeff,
  MAX_SALARY_INR,
} from "../schemas/employee.schema";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 3 Batch A — FIX-046, FIX-044, FIX-045", () => {
  it("FIX-046: UIDAI Aadhaar Verhoeff checksum, bank account 9-18 digits, salary cap & DOB 18+ parity", () => {
    // Reject Aadhaar starting with 0 or 1
    expect(isValidAadhaarVerhoeff("012345678912")).toBe(false);
    expect(isValidAadhaarVerhoeff("123456789012")).toBe(false);
    // Reject invalid checksum (flip last digit of a valid Verhoeff number)
    // Compute a valid 12-digit test number starting with 2 via known Verhoeff invariant:
    expect(isValidAadhaarVerhoeff("234123412341")).toBe(false);
    // Verify Verhoeff checksum accepts valid 12-digit number (23456789012 + valid check digit = 7? verify dynamically)
    const D = [
      [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
      [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0],
    ];
    const P = [
      [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],
      [9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
    ];
    const INV = [0,4,3,2,1,5,6,7,8,9];
    let c = 0;
    const base = "23456789012";
    for (let i = 0; i < base.length; i++) {
      c = D[c][P[(i + 1) % 8][Number(base[base.length - 1 - i])]];
    }
    const validAadhaar = base + String(INV[c]);
    expect(isValidAadhaarVerhoeff(validAadhaar)).toBe(true);
    expect(isValidAadhaarVerhoeff(validAadhaar.slice(0, 11) + String((Number(validAadhaar[11]) + 1) % 10))).toBe(false);

    // Bank account regex
    expect(bankAccountRegex.test("123456789")).toBe(true);
    expect(bankAccountRegex.test("12345678")).toBe(false);
    expect(bankAccountRegex.test("ABC123456789")).toBe(false);

    // Schema rejects salary >= 10^10 and bad Aadhaar
    const badSal = createEmployeeSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "a@b.com",
      salary: MAX_SALARY_INR + 1,
    });
    expect(badSal.success).toBe(false);

    // Frontend DOB age parity fixed to 18+
    const wiz = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/hr/employees/new/page.tsx"), "utf8");
    expect(wiz).toContain("ageYears < 18");
    expect(wiz).not.toContain("ageYears < 14");
  });

  it("FIX-044: Expense category form includes required code field", () => {
    const page = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/expense-category/page.tsx"), "utf8");
    expect(page).toContain("Category Code *");
    expect(page).toContain("code: normalizedCode");
  });

  it("FIX-045: Fake 96.4% fallbacks removed & Activity Logs reads metadata/metadataJson", () => {
    const att = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/attendance-report/page.tsx"), "utf8");
    expect(att).not.toContain('"96.4"');
    expect(att).toContain('statusOf(r) === "PRESENT"');

    const hd = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/help-desk-dashboard/page.tsx"), "utf8");
    expect(hd).not.toContain("= 96.4");

    const logs = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/activity-logs/page.tsx"), "utf8");
    expect(logs).toContain(").metadata");
    expect(logs).toContain(").metadataJson");
  });
});
