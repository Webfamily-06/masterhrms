import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

describe("Phase 4 — Cluster D (HR-06 Document Vault & HR-08 HR Reports & Analytics CMS Fixes)", () => {
  // =========================================================================
  // P4-HR06-005: Document Vault statuses & safe URL open guards
  // =========================================================================
  describe("P4-HR06-005: Document Vault preserves statuses and blocks unsafe URL schemes on open", () => {
    it("vault-tab.tsx renders pending_verification/rejected/superseded/verified/signed and guards window.open", () => {
      const src = readCms("app/(workspace)/hr/documents/_tabs/vault-tab.tsx");
      for (const status of ["pending_verification", "rejected", "superseded", "verified", "signed"]) {
        expect(src, `Expected status '${status}' in vault-tab.tsx`).toContain(status);
      }
      expect(src).toContain("isSafeDocumentOpenUrl");
      // Every window.open call must be gated by isSafeDocumentOpenUrl
      expect(src.match(/isSafeDocumentOpenUrl\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    });

    it("acknowledgements/page.tsx validates URL scheme before calling window.open", () => {
      const src = readCms("app/(workspace)/hr/documents/acknowledgements/page.tsx");
      expect(src).toContain("isSafeDocumentOpenUrl");
      expect(src).toContain('parsed.protocol === "https:" || parsed.protocol === "http:"');
    });
  });

  // =========================================================================
  // P4-HR08-001 (P0): Smart Reports & Custom Report Builder export auth
  // =========================================================================
  describe("P4-HR08-001: Smart Reports & Custom Report Builder include session credentials and auth headers", () => {
    it("report-view.tsx sends credentials: 'include' and auth headers on export fetch, and supports UTC ymd calendar keys", () => {
      const src = readCms("components/smart-reports/report-view.tsx");
      expect(src).toContain('credentials: "include"');
      expect(src).toContain("getAuthHeaders");
      expect(src).toContain("emp.days?.[d.ymd] ?? emp.days?.[d.day]");
    });

    it("CustomReportBuilderPanel.tsx sends credentials: 'include' and getAuthHeaders on export fetch", () => {
      const src = readCms("components/reports/CustomReportBuilderPanel.tsx");
      expect(src).toContain('credentials: "include"');
      expect(src).toContain("getAuthHeaders(");
    });
  });

  // =========================================================================
  // P4-HR08-002 (P1): Attendance Report removes fake KPIs & fixes filters/hours/pagination
  // =========================================================================
  describe("P4-HR08-002: attendance-report/page.tsx eliminates fake KPIs/hours, uses lowercase filters & paginates", () => {
    it("removes hardcoded '25 Days', '+20.01%', and '8.0 hrs', uses lowercase status values & pagination", () => {
      const src = readCms("app/(workspace)/attendance-report/page.tsx");
      expect(src).not.toContain('value="25 Days"');
      expect(src).not.toContain("+20.01%");
      expect(src).not.toContain('"8.0 hrs"');
      expect(src).not.toContain('r.workHours || "8.0"');
      // Lowercase Prisma enum values for status select
      expect(src).toContain('<SelectItem value="present">');
      expect(src).toContain('<SelectItem value="late">');
      expect(src).toContain('<SelectItem value="half_day">');
      expect(src).toContain('<SelectItem value="absent">');
      // Reads real Prisma r.hours
      expect(src).toContain("record?.hours ?? record?.workHours");
      // Paginates server-side
      expect(src).toContain('params.append("page"');
      expect(src).toContain("totalPages");
    });
  });

  // =========================================================================
  // P4-HR08-003 (P1): Headcount / Employee Report fixes route, intern enum & pagination
  // =========================================================================
  describe("P4-HR08-003: employee-report/page.tsx uses canonical /hr/employees/:id, 'intern' filter & pagination", () => {
    it("eliminates dead /employee-details link and 'internship' filter, paginating past 200 rows", () => {
      const src = readCms("app/(workspace)/employee-report/page.tsx");
      expect(src).not.toContain("/employee-details");
      expect(src).toContain("/hr/employees/${e.id}");
      expect(src).not.toContain('value="internship"');
      expect(src).toContain('<SelectItem value="intern">');
      expect(src).toContain("/employees?page=1&limit=100");
      expect(src).toContain("totalTablePages");
    });
  });

  // =========================================================================
  // P4-HR08-004 (P1): Payslip Report removes fabricated caps/splits & parses real breakdown JSON
  // =========================================================================
  describe("P4-HR08-004: payslip-report/page.tsx removes fabricated cap/splits and parses real Payslip.breakdown JSON", () => {
    it("eliminates totalLaborCost * 1.08 and 62%/4%/58% synthetic splits and extracts breakdown JSON in Passport modal", () => {
      const src = readCms("app/(workspace)/payslip-report/page.tsx");
      expect(src).not.toContain("totalLaborCost * 1.08");
      expect(src).not.toContain("gross * 0.62");
      expect(src).not.toContain("gross * 0.04");
      expect(src).not.toContain("gross * 0.58");
      expect(src).toContain("extractPayslipBreakdown");
      expect(src).toContain("parsedSlip.basic");
      expect(src).toContain("parsedSlip.pf");
      expect(src).toContain("parsedSlip.esi");
      expect(src).toContain("parsedSlip.tds");
    });
  });

  // =========================================================================
  // P4-HR08-007 (P2): Leave cancelled KPI, Attrition pagination & Universal CSV Formula Neutralization
  // =========================================================================
  describe("P4-HR08-007: Leave cancelled KPI, Attrition pagination & CSV formula injection neutralization", () => {
    it("hr/reports/leave/page.tsx includes cancelled in Rejected/Cancelled KPI and paginates beyond 100", () => {
      const src = readCms("app/(workspace)/hr/reports/leave/page.tsx");
      expect(src).toContain('["rejected", "cancelled"]');
      expect(src).toContain('<SelectItem value="cancelled">');
      expect(src).toContain('params.append("page"');
      expect(src).toContain("totalTablePages");
    });

    it("hr/reports/attrition/page.tsx paginates employee roster instead of clamped limit=500", () => {
      const src = readCms("app/(workspace)/hr/reports/attrition/page.tsx");
      expect(src).not.toContain("/hr/employees?limit=500");
      expect(src).toContain("page=1&limit=100");
    });

    const csvReportPages = [
      "app/(workspace)/hr/reports/leave/page.tsx",
      "app/(workspace)/hr/reports/attrition/page.tsx",
      "app/(workspace)/hr/reports/training/page.tsx",
      "app/(workspace)/hr/reports/statutory/page.tsx",
      "app/(workspace)/payslip-report/page.tsx",
      "app/(workspace)/attendance-report/page.tsx",
      "app/(workspace)/employee-report/page.tsx",
    ];

    for (const relPath of csvReportPages) {
      it(`${relPath} neutralizes CSV formula injection (^[=+\\-@\\t\\r]) and escapes double quotes`, () => {
        const src = readCms(relPath);
        expect(src).toContain("/^[=+\\-@\\t\\r]/");
        expect(src).toContain('.replace(/"/g, \'""\')');
      });
    }
  });
});
