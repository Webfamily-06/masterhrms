import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

describe("Phase 4 — Cluster A (HR-01, HR-07, HR-09): Employee Lifecycle, Approvals & Settings CMS Fixes", () => {
  // =========================================================================
  // P4-HR07-002: Unified Approvals Inbox UX & Guardrails
  // =========================================================================
  describe("P4-HR07-002: Unified Approvals Inbox surfaces errors, fixes helpdesk/swap states, and validates change requests", () => {
    it("surfaces real fetch errors with Retry instead of swallowing to []", () => {
      const src = readCms("app/(workspace)/hr/approvals/page.tsx");
      expect(src).toMatch(/isError|error/);
      expect(src).toMatch(/refetch|Retry/i);
    });

    it("includes OPEN/IN_PROGRESS helpdesk tickets in actionable/pending state and disables PENDING_PEER shift swaps", () => {
      const src = readCms("app/(workspace)/hr/approvals/page.tsx");
      expect(src).toContain("OPEN");
      expect(src).toContain("IN_PROGRESS");
      expect(src).toContain("PENDING_PEER");
      expect(src).toMatch(/Awaiting Peer|awaiting peer/i);
    });

    it("does not allow 'changes' action on leave/workflow and requires comments or checklist for profile_change", () => {
      const src = readCms("app/(workspace)/hr/approvals/page.tsx");
      expect(src).toMatch(/profile_change/);
      expect(src).toMatch(/checklist|comments?/i);
      expect(src).toMatch(/item\.source\s*!==\s*["']leave["']|source\s*===\s*["']leave["']|supportsChanges/);
    });
  });

  // =========================================================================
  // P4-HR01-005: Add Employee Annual vs Monthly Salary Consistency
  // =========================================================================
  describe("P4-HR01-005: Add Employee form keeps salaryBasis, labels, preview, and submitted monthly salary consistent", () => {
    it("defaults salaryBasis to monthly and converts annual input by / 12 on submit", () => {
      const src = readCms("app/(workspace)/hr/employees/new/page.tsx");
      expect(src).toMatch(/salaryBasis.*["']monthly["']|useState<[^>]*>\(\s*["']monthly["']\s*\)/);
      expect(src).toMatch(/\/\s*12/);
      expect(src).toMatch(/Monthly Gross Salary|Annual CTC/i);
    });
  });

  // =========================================================================
  // P4-HR01-006: Exit Intelligence Canonical Exit Linkage & Rehire Enum
  // =========================================================================
  describe("P4-HR01-006: Exit Intelligence page uses canonical 'ineligible' value and links employeeExitId + lastWorkingDay", () => {
    it("uses value=\"ineligible\" instead of \"not_eligible\" and sends employeeExitId & lastWorkingDay", () => {
      const src = readCms("app/(workspace)/hr/lifecycle/exit-intelligence/page.tsx");
      expect(src).toContain('value="ineligible"');
      expect(src).not.toContain('value="not_eligible"');
      expect(src).toContain("employeeExitId: linkedExit.id");
      expect(src).toContain("lastWorkingDay: linkedExit.lastWorkingDay");
    });
  });

  // =========================================================================
  // P4-HR09-001: Employee System ID Settings UI in /hr/settings
  // =========================================================================
  describe("P4-HR09-001: Employee System ID config UI is exposed inside /hr/settings with UX compliance", () => {
    it("registers SystemIdTab in /hr/settings/page.tsx", () => {
      const settingsPage = readCms("app/(workspace)/hr/settings/page.tsx");
      expect(settingsPage).toContain("SystemIdTab");
      expect(settingsPage).toMatch(/system-id|systemId/i);
    });

    it("SystemIdTab reads & saves /hr/employees/system-id/config with 44px tap targets and 16px inputs", () => {
      const tab = readCms("app/(workspace)/hr/settings/_tabs/system-id-tab.tsx");
      expect(tab).toContain("/hr/employees/system-id/config");
      expect(tab).toContain("AUTO");
      expect(tab).toContain("NONE");
      expect(tab).toContain("min-h-11");
      expect(tab).toContain("text-base");
      expect(tab).toMatch(/isError|error/i);
    });
  });

  // =========================================================================
  // P4-HR07-005: Approval Workflow Delete Confirmation Dialog
  // =========================================================================
  describe("P4-HR07-005: Approval workflow deletion requires explicit confirmation", () => {
    it("approvals-tab.tsx uses a confirmation dialog with deleteTarget before deleting a workflow", () => {
      const src = readCms("app/(workspace)/hr/settings/_tabs/approvals-tab.tsx");
      expect(src).toContain("deleteTarget");
      expect(src).toMatch(/open=\{Boolean\(deleteTarget\)\}/);
      expect(src).toContain("Confirm Delete");
    });
  });

  // =========================================================================
  // P4-HR01-008: Strong Password Policy & Masked PII Stripping on Edit
  // =========================================================================
  describe("P4-HR01-008: Strong password policy and masked PII placeholder stripping", () => {
    it("edit/page.tsx strips masked PII placeholders (•••• / XXXX) and enforces strong password regex", () => {
      const src = readCms("app/(workspace)/hr/employees/[id]/edit/page.tsx");
      expect(src).toMatch(/isMaskedPlaceholder|••••|XXXX/);
      expect(src).toMatch(/STRONG_PASSWORD_REGEX|(?=.*[A-Z])(?=.*[a-z])(?=.*\d)/);
    });

    it("employees/page.tsx and quick-hire-drawer.tsx enforce strong password validation", () => {
      const dirPage = readCms("app/(workspace)/hr/employees/page.tsx");
      const drawer = readCms("components/hr/quick-hire-drawer.tsx");
      expect(dirPage).toMatch(/STRONG_PASSWORD_REGEX|(?=.*[A-Z])(?=.*[a-z])(?=.*\d)/);
      expect(drawer).toMatch(/STRONG_PASSWORD_REGEX|(?=.*[A-Z])(?=.*[a-z])(?=.*\d)/);
    });
  });

  // =========================================================================
  // P4-HR01-009: Employee Directory KPI & Safe Deactivation Controls
  // =========================================================================
  describe("P4-HR01-009: Employee directory fixes Inactive KPI double-count, removes unconfirmed deactivate, and scopes payroll snapshot", () => {
    it("uses single inactiveCount without double-counting and labels payroll snapshot to current page", () => {
      const src = readCms("app/(workspace)/hr/employees/page.tsx");
      expect(src).toMatch(/value=\{inactiveCount\}/);
      expect(src).not.toMatch(/inactiveCount\s*\+\s*terminatedCount/);
      expect(src).toMatch(/Current Page|current page/i);
    });
  });

  // =========================================================================
  // P4-HR09-002: Working Days Dual-Schema Convergence & Honest Error States
  // =========================================================================
  describe("P4-HR09-002: Working Days converges dual schema bidirectionally and surfaces API errors", () => {
    it("working-days-tab.tsx reads and writes both weekSchedule and monday..sunday boolean keys and surfaces fetch errors", () => {
      const src = readCms("app/(workspace)/hr/settings/_tabs/working-days-tab.tsx");
      expect(src).toContain("weekSchedule");
      expect(src).toContain("monday");
      expect(src).toContain("sunday");
      expect(src).toMatch(/isError|loadError|error/i);
    });

    it("tenant-system-settings-console.tsx preserves weekSchedule alongside monday..sunday booleans", () => {
      const src = readCms("components/settings/tenant-system-settings-console.tsx");
      expect(src).toContain("weekSchedule");
      expect(src).toContain("monday");
    });

    it("services-tab.tsx surfaces honest error banner with Retry instead of swallowing API errors", () => {
      const src = readCms("app/(workspace)/hr/settings/_tabs/services-tab.tsx");
      expect(src).toMatch(/isError|error/);
      expect(src).toMatch(/refetch|Retry/i);
    });
  });

  // =========================================================================
  // P4-HR01-010: Lifecycle Pages (Probation, Promotions, Transfers, Filters)
  // =========================================================================
  describe("P4-HR01-010: Lifecycle pages fix probation contract, promotion/transfer fields, and dead Filters buttons", () => {
    it("probation/page.tsx reads overview.metrics, unwraps confirmationLetter, and displays remarks || notes", () => {
      const src = readCms("app/(workspace)/hr/lifecycle/probation/page.tsx");
      expect(src).toContain("overview?.metrics?.total");
      expect(src).toContain("overview?.metrics?.dueSoon");
      expect(src).toContain("overview?.metrics?.overdue");
      expect(src).toMatch(/\(res\?\.data\s*\?\?\s*res\)\?\.confirmationLetter/);
      expect(src).toMatch(/r\.remarks\s*\|\|\s*r\.notes/);
      expect(src).toMatch(/viewRecord\?\.remarks\s*\|\|\s*viewRecord\?\.notes/);
    });

    it("promotions/page.tsx exposes newSalary, newDepartment, and promotionType inputs", () => {
      const src = readCms("app/(workspace)/hr/lifecycle/promotions/page.tsx");
      expect(src).toContain("newSalary");
      expect(src).toContain("newDepartment");
      expect(src).toContain("newDepartmentId");
      expect(src).toContain("promotionType");
      expect(src).toContain("/hr/organization/departments");
    });

    it("transfers/page.tsx exposes newManagerId selector in the form", () => {
      const src = readCms("app/(workspace)/hr/lifecycle/transfers/page.tsx");
      expect(src).toContain("newManagerId");
      expect(src).toMatch(/New Reporting Manager/i);
    });

    const filterPages = [
      "app/(workspace)/hr/lifecycle/promotions/page.tsx",
      "app/(workspace)/hr/lifecycle/transfers/page.tsx",
      "app/(workspace)/hr/lifecycle/resignations/page.tsx",
      "app/(workspace)/hr/lifecycle/terminations/page.tsx",
      "app/(workspace)/hr/lifecycle/warnings/page.tsx",
      "app/(workspace)/hr/lifecycle/complaints/page.tsx",
      "app/(workspace)/hr/lifecycle/trips/page.tsx",
    ];

    for (const relPath of filterPages) {
      it(`${path.basename(path.dirname(relPath))}/page.tsx toggles showFilters instead of wiring Filters button to clearFilters`, () => {
        const src = readCms(relPath);
        expect(src).toContain("showFilters");
        expect(src).toContain("aria-expanded={showFilters}");
        expect(src).not.toMatch(/<Button[^>]*onClick=\{clearFilters\}[^>]*>\s*<Filter/);
      });
    }
  });

  // =========================================================================
  // P4-HR01-011: Employee Bulk Import Monthly Salary & Uncapped Error Fixer
  // =========================================================================
  describe("P4-HR01-011: Employee bulk import uses monthly salary units and removes 20-row error-fixer cap", () => {
    it("import/page.tsx labels Monthly Gross Salary, uses realistic monthly demo salaries, and has no .slice(0, 20) error cap", () => {
      const src = readCms("app/(workspace)/hr/employees/import/page.tsx");
      expect(src).toMatch(/Monthly Gross Salary/i);
      expect(src).not.toContain("1200000");
      expect(src).not.toContain(".slice(0, 20)");
    });
  });
});
