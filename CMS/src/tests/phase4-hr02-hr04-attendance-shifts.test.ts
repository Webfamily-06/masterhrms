import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

describe("Phase 4 — Cluster B (HR-02 Attendance & HR-04 Shifts): CMS Security, Correctness & UX Guards", () => {
  describe("P4-HR02-003: Smart Attendance removes synthetic face-baseline enrollment", () => {
    it("does not construct or submit synthetic face-baseline tokens and requires real reference image upload with DPDP consent guidance", () => {
      const src = readCms("app/(workspace)/hr/attendance/smart/page.tsx");
      expect(src).not.toContain("face-baseline:");
      expect(src).toMatch(/image\/jpeg,image\/png,image\/webp/);
      expect(src).toMatch(/DPDP|biometric consent/i);
      expect(src).toContain("FileReader");
    });
  });

  describe("P4-HR04-001: Shift Swaps page guards mutations, KPIs, fallback employee ID, and error states", () => {
    it("disables authorize/reject buttons during mutation, removes fake EMP-001 fallback, computes KPIs from unfiltered data, and renders API error UI", () => {
      const src = readCms("app/(workspace)/hr/attendance/shift-swaps/page.tsx");
      expect(src).not.toContain('"EMP-001"');
      expect(src).not.toContain("'EMP-001'");
      expect(src).toContain("managerActionMut.isPending");
      expect(src).toContain("isError");
      expect(src).toContain("refetch");
    });
  });

  describe("P4-HR04-002: Attendance Policies & Rosters Tab expose full policy controls, tenant currency, and Weekly Off rendering", () => {
    it("replaces hardcoded INR symbol with useWorkspaceSettings and exposes core enforcement/working-day/threshold policy fields", () => {
      const src = readCms("app/(workspace)/hr/attendance/policies/page.tsx");
      expect(src).toContain("useWorkspaceSettings");
      expect(src).not.toMatch(/₹\s*\$\{/);
      for (const field of [
        "workingDays",
        "saturdayPolicy",
        "halfDayHours",
        "fullDayHours",
        "enforcementMode",
        "geofenceRequired",
        "ipRestrictionRequired",
        "qrRequired",
        "isDefault",
        "branchId",
        "departmentId",
      ]) {
        expect(src).toContain(field);
      }
    });

    it("renders persisted weekly_off / OFF roster cells distinctly from unassigned cells in rosters-tab.tsx", () => {
      const src = readCms("app/(workspace)/hr/attendance/setup/_tabs/rosters-tab.tsx");
      expect(src).toContain("weekly_off");
      expect(src).toContain("Weekly Off");
      expect(src).toContain('setSelectedShiftId(isWeeklyOff ? "off"');
    });
  });

  describe("P4-HR02-014: Attendance & Field Operations CMS bug fixes", () => {
    it("records/page.tsx supports matrix pagination, branchId filter, and overnight next-day checkOut adjustment", () => {
      const src = readCms("app/(workspace)/hr/attendance/records/page.tsx");
      expect(src).toContain("branchId");
      expect(src).toMatch(/matrixPage|setMatrixPage/);
      expect(src).toContain("localOut.setDate(localOut.getDate() + 1)");
    });

    it("regularizations/page.tsx hides approval actions on decided rows, separates WITHDRAWN, and captures rejection comments", () => {
      const src = readCms("app/(workspace)/hr/attendance/regularizations/page.tsx");
      expect(src).toContain("WITHDRAWN");
      expect(src).toMatch(/rejectDialog|rejectTarget|rejectionComment/i);
      expect(src).toContain('action: "reject"');
      expect(src).toContain("comments");
    });

    it("timesheets/page.tsx passes week startDate/endDate bounds, supports locked tab/badge, and guards actions on locked/approved entries", () => {
      const src = readCms("app/(workspace)/hr/attendance/timesheets/page.tsx");
      expect(src).toContain("startDate");
      expect(src).toContain("endDate");
      expect(src).toContain('"locked"');
      expect(src).toContain("counts.locked");
      expect(src).toMatch(/label:\s*"Locked"/);
    });

    it("wfh/page.tsx validates toDate >= fromDate, removes fake EMP-001 fallback, and renders error state", () => {
      const src = readCms("app/(workspace)/hr/attendance/wfh/page.tsx");
      expect(src).not.toContain('"EMP-001"');
      expect(src).not.toContain("'EMP-001'");
      expect(src).toMatch(/form\.toDate\s*<\s*form\.fromDate/);
      expect(src).toContain("isError");
    });

    it("kiosk/page.tsx NEVER stores plaintext kioskPin in localStorage and strips legacy stored PINs", () => {
      const src = readCms("app/(workspace)/hr/attendance/kiosk/page.tsx");
      expect(src).not.toMatch(/kioskPin\s*:\s*pin/);
      expect(src).not.toMatch(/kioskPin\s*:\s*kioskPin/);
      expect(src).toContain("const sanitized: QueuedKioskPunch[]");
      expect(src).toContain("localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(sanitized))");
      expect(src).not.toMatch(/interface QueuedKioskPunch\s*\{[^}]*kioskPin/);
    });

    it("daily-reports/page.tsx uses dynamic year options, error UI, and CSV escaping + formula neutralization", () => {
      const src = readCms("app/(workspace)/hr/attendance/daily-reports/page.tsx");
      expect(src).not.toMatch(/\[\s*2024\s*,\s*2025\s*,\s*2026\s*\]/);
      expect(src).toContain("getFullYear()");
      expect(src).toContain("isError");
      expect(src).toContain("sanitizeCsvCell");
      expect(src).toContain("/^[=+\\-@\\t\\r]/");
      expect(src).toContain("new Blob");
    });

    it("field/sales-ops/page.tsx fixes verify/reject feedback, exposes taskPriority selector, uses workspace currency, and handles loading/errors", () => {
      const src = readCms("app/(workspace)/hr/field/sales-ops/page.tsx");
      expect(src).toContain("useWorkspaceSettings");
      expect(src).toContain("formatCurrency");
      expect(src).toContain("taskPriority");
      expect(src).toContain("isError");
      expect(src).toContain("onError");
      expect(src).toMatch(/Collection rejected/i);
    });

    it("field/monitoring/page.tsx renders loading and error alerts instead of false 'All clear' on API failure", () => {
      const src = readCms("app/(workspace)/hr/field/monitoring/page.tsx");
      expect(src).toContain("sosQuery.isError");
      expect(src).toContain("liveQuery.isError");
      expect(src).toContain("timelineQuery.isError");
      expect(src).toContain("devicesQuery.isError");
      expect(src).toContain("Do not assume all clear");
      expect(src).toContain("refetch");
    });
  });

  describe("P4-HR04-003: HumaniZen Shift Planner removes 15-employee truncation, separates unassigned cells, and adds pagination", () => {
    it("removes employees.slice(0, 15) cap, distinguishes unassigned vs Weekly Off vs persisted DB rosters, and provides search + pagination", () => {
      const src = readCms("components/humanizen/hz-shift-planner.tsx");
      expect(src).not.toContain("employees.slice(0, 15)");
      expect(src).toContain("pagedEmployees");
      expect(src).toContain("totalPlannerPages");
      expect(src).toContain("getCellMeta");
      expect(src).toContain("Unassigned");
      expect(src).toContain("Weekly Off");
      expect(src).toContain("weekly_off");
    });
  });
});
