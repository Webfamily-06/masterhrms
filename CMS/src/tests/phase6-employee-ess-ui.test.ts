import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const cmsRoot = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(cmsRoot, rel), "utf8");

const HARDENED_ME_FILES = [
  "src/app/(workspace)/me/attendance/_tabs/overview-tab.tsx",
  "src/app/(workspace)/me/attendance/shifts/page.tsx",
  "src/app/(workspace)/me/attendance/shift-swaps/page.tsx",
  "src/app/(workspace)/me/attendance/policies/page.tsx",
  "src/app/(workspace)/me/attendance/wfh/page.tsx",
  "src/app/(workspace)/me/attendance/timesheet/page.tsx",
  "src/app/(workspace)/me/leave/_tabs/overview-tab.tsx",
  "src/app/(workspace)/me/leave/encashment-compoff/page.tsx",
  "src/app/(workspace)/me/payroll/_tabs/overview-tab.tsx",
  "src/app/(workspace)/me/payroll/payslips/page.tsx",
  "src/app/(workspace)/me/payroll/tax/page.tsx",
  "src/app/(workspace)/me/payroll/_tabs/fbp-bank-split-tab.tsx",
  "src/app/(workspace)/me/benefits/page.tsx",
  "src/app/(workspace)/hr/documents/_tabs/vault-tab.tsx",
  "src/app/(workspace)/me/performance/reviews/page.tsx",
  "src/app/(workspace)/me/training/certifications/page.tsx",
  "src/app/(workspace)/me/awards/page.tsx",
  "src/app/(workspace)/me/feedback/page.tsx",
  "src/app/(workspace)/me/notifications/reminders/page.tsx",
  "src/app/(workspace)/me/helpdesk/_tabs/tickets-tab.tsx",
  "src/app/(workspace)/me/assets/requests/page.tsx",
  "src/app/(workspace)/me/settings/page.tsx",
];

describe("Phase 6 — Employee Self-Service (ESS) CMS UI & Error-Handling", () => {
  it("P6-ESS01-002: MeHubTabBar, MeSubTabBar, and MeQueryErrorBanner meet 44px tap targets and ARIA standards", () => {
    const src = read("src/app/(workspace)/me/_shared/use-me-hub-tab.tsx");
    expect(src).toContain("min-h-11");
    expect(src).not.toContain("sm:min-h-[36px]");
    expect(src).not.toContain("sm:min-h-[32px]");
    expect(src).toContain('role="tablist"');
    expect(src).toContain('role="tab"');
    expect(src).toContain("aria-selected={active}");
    expect(src).toContain("export function MeQueryErrorBanner");
    expect(src).toContain('role="alert"');
  });

  it("P6-ESS09-002: /me/approvals keeps Tabs visible on mobile viewports via sidebarMenu={false}", () => {
    const src = read("src/app/(workspace)/me/approvals/page.tsx");
    expect(src).toContain("sidebarMenu={false}");
  });

  it("P6-ESS03..ESS12: Zero swallowed catch-return-empty blocks remain across all 22 hardened ESS files and all render MeQueryErrorBanner", () => {
    const swallowedPattern =
      /catch(?:\s*\([^)]*\))?\s*\{\s*return\s*(?:\[\]|\{\}|null)\s*;?\s*\}/;
    for (const rel of HARDENED_ME_FILES) {
      const src = read(rel);
      expect(
        swallowedPattern.test(src),
        `${rel} still contains a swallowed catch returning []/{}/null`
      ).toBe(false);
      expect(
        src.includes("MeQueryErrorBanner"),
        `${rel} is missing MeQueryErrorBanner`
      ).toBe(true);
    }
  });
});
