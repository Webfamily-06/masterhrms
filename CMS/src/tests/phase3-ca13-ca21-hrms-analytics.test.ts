import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

describe("Phase 3 — Cluster D (CA-13 to CA-21): HRMS Modules, Payroll, Assets, AI & Analytics CMS Fixes", () => {
  // =========================================================================
  // CA-13: Certificate Studio pages — cookie credentials + getAuthHeaders()
  // =========================================================================
  describe("CA-13: Certificate Studio pages use credentials: 'include' and getAuthHeaders()", () => {
    const certPages = [
      "app/(workspace)/hr/organization/certificate-branding/page.tsx",
      "app/(workspace)/hr/organization/certificate-templates/page.tsx",
      "app/(workspace)/hr/organization/certificate-designer/[templateId]/page.tsx",
    ];

    for (const pagePath of certPages) {
      it(`${path.basename(path.dirname(pagePath))}/${path.basename(pagePath)} never sends Bearer null from localStorage and includes credentials`, () => {
        const src = readCms(pagePath);
        expect(src).toContain('credentials: "include"');
        expect(src).toMatch(/getAuthHeaders|getMultipartAuthHeaders/);
        expect(src).not.toMatch(/localStorage\.getItem\(\s*["'](?:token|accessToken|auth_token)["']\s*\)/);
        expect(src).not.toMatch(/Authorization:\s*`Bearer \$\{.*token/);
      });
    }
  });

  // =========================================================================
  // CA-14: Employee Detail page — Award Certificate PDF & real Payslip PDF
  // =========================================================================
  describe("CA-14: Employee Detail page downloads real Award Certificate & Payslip PDFs", () => {
    it("unwraps genRes?.data?.id || genRes?.id, uses apiRequestBlob, and downloads real payslip PDF instead of toast.info stub", () => {
      const src = readCms("app/(workspace)/hr/employees/[id]/page.tsx");
      // Award PDF download unwraps nested data.id and uses authenticated blob helper
      expect(src).toContain("apiRequestBlob");
      expect(src).toMatch(/genRes\?\.data\?\.id\s*\|\|\s*genRes\?\.id/);
      // Payslip PDF button downloads real endpoint instead of a fake toast.info stub
      expect(src).toMatch(/\/hr\/payroll\/payslips\/\$\{[^}]+\}\/download\/pdf/);
      expect(src).not.toMatch(/toast\.info\([^)]*payslip[^)]*coming soon|toast\.info\([^)]*downloading payslip/i);
    });
  });

  // =========================================================================
  // CA-16: Leave Encashment & Comp-Off export includes credentials
  // =========================================================================
  describe("CA-16: Leave encashment & comp-off export sends session cookies", () => {
    it("encashment-compoff/page.tsx sets credentials: 'include' on export fetch", () => {
      const src = readCms("app/(workspace)/hr/leave/encashment-compoff/page.tsx");
      expect(src).toContain('credentials: "include"');
    });
  });

  // =========================================================================
  // CA-17: Expense Category raw array unwrap + clear code; Billing PDF cookie
  // =========================================================================
  describe("CA-17: Expense Category page & Payroll Billing PDF fetch", () => {
    it("expense-category/page.tsx unwraps raw array responses and clears code state when opening Add dialog", () => {
      const src = readCms("app/(workspace)/expense-category/page.tsx");
      expect(src).toMatch(/Array\.isArray\(res\)\s*\?\s*res/);
      expect(src).toContain("setCode(");
      // Opening Add dialog must reset code to empty string
      expect(src).toMatch(/setCode\(\s*["']{2}\s*\)/);
    });

    it("hr/payroll/billing/page.tsx includes credentials: 'include' when downloading Tax Invoice PDF", () => {
      const src = readCms("app/(workspace)/hr/payroll/billing/page.tsx");
      expect(src).toContain('credentials: "include"');
    });
  });

  // =========================================================================
  // CA-19: OKR page admin role check fixes "superadmin" typo & unlocks tenant/company/hr admins
  // =========================================================================
  describe("CA-19: OKR page fixes super_admin role check and recognizes workspace/company/HR admins", () => {
    it("okr/page.tsx uses 'super_admin' (not 'superadmin') and includes tenant_admin, workspace_admin, company_admin, owner, hr_admin, hr_manager", () => {
      const src = readCms("app/(workspace)/okr/page.tsx");
      expect(src).not.toContain('"superadmin"');
      expect(src).not.toContain("'superadmin'");
      for (const role of [
        "super_admin",
        "tenant_admin",
        "workspace_admin",
        "company_admin",
        "owner",
        "hr_admin",
        "hr_manager",
      ]) {
        expect(src, `Expected role '${role}' in okr/page.tsx`).toContain(role);
      }
    });
  });

  // =========================================================================
  // CA-21: AI Settings secure gateway + verify keys + /tenant/settings links
  // =========================================================================
  describe("CA-21: AI Settings page routes through AI Gateway, verifies keys live, and fixes /tenant/settings links", () => {
    it("ai-settings/page.tsx removes raw /cms/pages writes, uses /ai/gateway/config & /ai/gateway/test, and links to /tenant/settings", () => {
      const src = readCms("app/(workspace)/ai-settings/page.tsx");
      expect(src).not.toContain("/cms/pages/tenant-");
      expect(src).toContain('"/ai/gateway/config"');
      expect(src).toContain('"/ai/gateway/test"');
      expect(src).not.toContain('toast.info("Testing vendor endpoints...")');
      expect(src).toContain('to="/tenant/settings"');
      expect(src).not.toContain('to="/settings"');
    });
  });

  // =========================================================================
  // CA-21: Smart Reports page fixes /hr/reports blank Outlet & removes || true bypass
  // =========================================================================
  describe("CA-21: Smart Reports page fixes embedded /hr/reports rendering and entitlement check", () => {
    it("smart-reports/page.tsx removes hardcoded || true on hasEntitlement and only delegates /smart-reports/* subroutes to Outlet", () => {
      const src = readCms("app/(workspace)/smart-reports/page.tsx");
      expect(src).not.toMatch(/hasEntitlement\s*=.*\|\|\s*true/);
      expect(src).toContain('isEntitled("smart-reports") || isEntitled("commerce")');
      expect(src).toContain('pathname.startsWith("/smart-reports/")');
      expect(src).not.toMatch(/if\s*\(\s*pathname\s*!==\s*"\/smart-reports"\s*&&\s*pathname\s*!==\s*"\/smart-reports\/"\s*\)/);
    });
  });
});
