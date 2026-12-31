import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const CMS_ROOT = path.resolve(__dirname, "../..");

function readCms(rel: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
}

describe("Phase 5 — Manager Portal Web UI & UX Compliance", () => {
  it("Manager Command Hub surfaces honest errors, all queues, masked PII, bulk actions, CSV export & 5 tabs", () => {
    const src = readCms("src/app/(workspace)/me/team/hub/page.tsx");
    expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\]/);
    expect(src).toContain("/api/v1/me/team/dashboard");
    expect(src).toContain("/api/v1/me/team/attendance");
    expect(src).toContain("/api/v1/me/team/shifts");
    expect(src).toContain("/api/v1/me/team/approvals/bulk-action");
    expect(src).toContain("/api/v1/me/team/reports/summary?format=csv");
    expect(src).toContain('credentials: "include"');
    expect(src).toContain("fieldLabel");
    expect(src).toContain("newValueSummary");
    expect(src).toContain("Masked PII");
    expect(src).toContain("shiftSwaps");
    expect(src).toContain("wfhRequests");
    expect(src).toContain("overtimeRequests");
    expect(src).toContain("expenseClaims");
    expect(src).toContain("encashmentCompOff");
    expect(src).toContain("min-h-11");
    expect(src).toContain("text-base");
    expect(src).toContain("Retry");
  });

  it("My Team page removes swallowed errors, adds status filter, attendance badge & Team Calendar link", () => {
    const src = readCms("src/app/(workspace)/me/team/page.tsx");
    expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\]/);
    expect(src).toContain("isError");
    expect(src).toContain("Retry");
    expect(src).toContain("statusFilter");
    expect(src).toContain("todayAttendance");
    expect(src).toContain("/me/leave/team-calendar");
    expect(src).toContain("min-h-11");
  });

  it("Team Approvals console surfaces error banners, masked PII summary & extended request type filters", () => {
    const src = readCms("src/app/(workspace)/me/approvals/page.tsx");
    expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\]/);
    expect(src).toContain("isTeamError");
    expect(src).toContain("isPlatformError");
    expect(src).toContain("Masked PII");
    expect(src).toContain('value="shift_swap"');
    expect(src).toContain('value="wfh"');
    expect(src).toContain('value="overtime"');
    expect(src).toContain('value="expense"');
    expect(src).toContain("min-h-11");
    expect(src).toContain("text-base");
  });

  it("Team Absence Calendar adds Direct Reports vs Full Team scope toggle & error retry", () => {
    const src = readCms("src/app/(workspace)/me/leave/team-calendar/page.tsx");
    expect(src).toContain("direct_reports");
    expect(src).toContain("Direct Reports");
    expect(src).toContain("Full Team");
    expect(src).toContain("isError");
    expect(src).toContain("Retry");
    expect(src).toContain("min-h-11");
  });

  it("Sidebar highlights Manager Command Hub on /me/team/hub and links Team Absence Calendar", () => {
    const src = readCms("src/components/dreams-sidebar.tsx");
    expect(src).toContain('currentPath === "/me/team/hub"');
    expect(src).toContain('currentPath === "/me/team" && "active"');
    expect(src).toContain("/me/leave/team-calendar");
  });
});
