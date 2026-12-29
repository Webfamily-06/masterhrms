import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { scanUnallowlistedRawPrismaFallback } from "../lib/security-ci-scanners";
import {
  createEmployeeSchema,
  bulkEmployeeImportRowSchema,
} from "../schemas/employee.schema";

describe("Target 1 — Batch 7 (FIX-022, FIX-042, FIX-043, FIX-046, FIX-047)", () => {
  it("FIX-022: CI scanner confirms zero unallowlisted rawPrisma || proxiedPrisma tenant bypasses", () => {
    const violations = scanUnallowlistedRawPrismaFallback();
    expect(violations).toEqual([]);
  });

  it("FIX-046: validates confirmBankAccount match (with backward compatibility) and enforces strict bulk CSV import schema", () => {
    // 1. Mismatched confirmBankAccount rejected
    const mismatch = createEmployeeSchema.safeParse({
      firstName: "Karthik",
      lastName: "Subramanian",
      email: "karthik@corp.in",
      bankAccount: "5010023456789",
      confirmBankAccount: "5010023456780",
    });
    expect(mismatch.success).toBe(false);

    // 2. Matching confirmBankAccount accepted
    const matched = createEmployeeSchema.safeParse({
      firstName: "Karthik",
      lastName: "Subramanian",
      email: "karthik@corp.in",
      bankAccount: "5010023456789",
      confirmBankAccount: "5010023456789",
    });
    expect(matched.success).toBe(true);

    // 3. Backward-compatible client omitting confirmBankAccount still passes
    const legacyClient = createEmployeeSchema.safeParse({
      firstName: "Karthik",
      lastName: "Subramanian",
      email: "karthik@corp.in",
      bankAccount: "5010023456789",
    });
    expect(legacyClient.success).toBe(true);

    // 4. Bulk CSV import strict schema rejects unknown mass-assignment fields
    const strictReject = bulkEmployeeImportRowSchema.safeParse({
      firstName: "Anitha",
      lastName: "R",
      email: "anitha@corp.in",
      employeeCode: "EMP-77",
      isSuperAdmin: true,
    });
    expect(strictReject.success).toBe(false);

    const strictPass = bulkEmployeeImportRowSchema.safeParse({
      firstName: "Anitha",
      lastName: "R",
      email: "anitha@corp.in",
      employeeCode: "EMP-77",
      department: "Engineering",
    });
    expect(strictPass.success).toBe(true);
  });

  it("FIX-042, FIX-043, FIX-047: verifies EmployeeCombobox/FormField adoption, TenantSuiteSwitcher, and EN/TA/HI localization", () => {
    const editEmpSrc = fs.readFileSync(
      path.resolve("CMS/src/app/(workspace)/hr/employees/[id]/edit/page.tsx"),
      "utf8"
    );
    expect(editEmpSrc).toContain("EmployeeCombobox");
    expect(editEmpSrc).toContain("FormField");
    expect(editEmpSrc).toContain("confirmBankAccount");

    const shellSrc = fs.readFileSync(
      path.resolve("CMS/src/components/layout/WorkspaceShell.tsx"),
      "utf8"
    );
    expect(shellSrc).toContain("TenantSuiteSwitcher");
    expect(shellSrc).toContain("IndianLocaleSwitcher");

    const sidebarSrc = fs.readFileSync(
      path.resolve("CMS/src/components/dreams-sidebar.tsx"),
      "utf8"
    );
    expect(sidebarSrc).toContain("useTenantSuitePreference");
    expect(sidebarSrc).toContain("useIndianLocale");

    const taLocaleSrc = fs.readFileSync(
      path.resolve("CMS/src/lib/i18n/locales/ta.ts"),
      "utf8"
    );
    const hiLocaleSrc = fs.readFileSync(
      path.resolve("CMS/src/lib/i18n/locales/hi.ts"),
      "utf8"
    );
    expect(taLocaleSrc).toContain("எனது முகப்பு");
    expect(hiLocaleSrc).toContain("मेरा डैशबोर्ड");

    const mobileTaI18n = fs.readFileSync(
      path.resolve("mobile-app/utils/locales/ta.ts"),
      "utf8"
    );
    const mobileHiI18n = fs.readFileSync(
      path.resolve("mobile-app/utils/locales/hi.ts"),
      "utf8"
    );
    expect(mobileTaI18n).toContain("முகப்பு");
    expect(mobileHiI18n).toContain("होम");
  });
});
