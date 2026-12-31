import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

describe("Phase 4 — Cluster C (HR-03 & HR-05): Holidays Page & Leave CMS Regression Guards", () => {
  describe("P4-HR05-003: Holidays page passes server-side fromDate/toDate & renders server branch names on /me", () => {
    it("forwards fromDate and toDate in extraParams to the backend query and resets pagination to page 1 on range change", () => {
      const src = readCms("app/(workspace)/hr/organization/holidays/page.tsx");
      expect(src).toContain("if (fromDate) params.fromDate = fromDate;");
      expect(src).toContain("if (toDate) params.toDate = toDate;");
      expect(src).toMatch(/setFromDate\(e\.target\.value\);\s*setPage\(1\);/);
      expect(src).toMatch(/setToDate\(e\.target\.value\);\s*setPage\(1\);/);
    });

    it("resolves server-returned holiday.branchNames / holiday.branchName instead of literal 'Branch' fallback on /me", () => {
      const src = readCms("app/(workspace)/hr/organization/holidays/page.tsx");
      expect(src).toContain("resolveHolidayBranchDisplay");
      expect(src).toContain("holiday.branchNames");
      expect(src).toContain("holiday.branchName");
      // Must NOT regress to hardcoded "Branch" string fallback when branchNameMap is empty on /me
      expect(src).not.toMatch(/branchNameMap\.get\(bIds\[0\]\)\s*\|\|\s*["']Branch["']/);
    });
  });

  describe("P3-CA16-001 regression guard: Leave Encashment & Comp-Off page retains credentials: 'include'", () => {
    it("preserves credentials: 'include' on encashment-compoff export fetch", () => {
      const src = readCms("app/(workspace)/hr/leave/encashment-compoff/page.tsx");
      expect(src).toContain('credentials: "include"');
    });
  });
});
