import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CMS_ROOT = path.resolve(__dirname, "..", "..");

function readCms(rel: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
}

describe("Phase 7 — Extended Enterprise CMS Hardening", () => {
  const tabbedPages: Array<{ file: string; finding: string; testId: string }> = [
    { file: "src/app/(workspace)/workflows/page.tsx", finding: "P7-EXT09-001", testId: "workflows-error-banner" },
    { file: "src/app/(workspace)/okr/page.tsx", finding: "P7-EXT04-002", testId: "okr-error-banner" },
    { file: "src/app/(workspace)/analytics/page.tsx", finding: "P7-EXT10-002", testId: "analytics-error-banner" },
    { file: "src/app/(workspace)/training/page.tsx", finding: "P7-EXT03-004", testId: "training-error-banner" },
  ];

  for (const page of tabbedPages) {
    it(`${page.finding}: ${page.file} sets sidebarMenu={false} and renders retryable error banner`, () => {
      const src = readCms(page.file);
      expect(src).toMatch(/<Tabs\s+sidebarMenu=\{false\}/);
      expect(src).toContain(`data-testid="${page.testId}"`);
      expect(src).toContain('role="alert"');
      expect(src).toMatch(/Retry/);
    });
  }

  it("P7-EXT03-004: certifications page renders retryable error banner without swallowing query errors", () => {
    const src = readCms("src/app/(workspace)/hr/training/certifications/page.tsx");
    expect(src).toContain('data-testid="certifications-error-banner"');
    expect(src).toContain("isCertsError");
    expect(src).toContain("refetchCerts");
  });

  it("P7-EXT10-002: analytics page removes silent .catch(() => []) on core datasets", () => {
    const src = readCms("src/app/(workspace)/analytics/page.tsx");
    expect(src).not.toMatch(/api\.get\("\/api\/v1\/hr\/payroll\/runs"\)\.catch\(\(\) => \[\]\)/);
    expect(src).not.toMatch(/api\.get\("\/api\/projects"\)\.catch\(\(\) => \[\]\)/);
    expect(src).not.toMatch(/api\.get\("\/api\/invoices"\)\.catch\(\(\) => \[\]\)/);
    expect(src).not.toMatch(/api\.get\("\/api\/expenses\/claims"\)\.catch\(\(\) => \[\]\)/);
  });

  const recruitmentFiles = [
    "src/app/(workspace)/hr/recruitment/offers/page.tsx",
    "src/app/(workspace)/hr/recruitment/interviews/page.tsx",
    "src/app/(workspace)/hr/recruitment/candidate-onboarding/page.tsx",
    "src/app/(workspace)/hr/recruitment/offer-templates/page.tsx",
    "src/app/(workspace)/hr/recruitment/assessments/page.tsx",
    "src/app/(workspace)/hr/recruitment/candidates/page.tsx",
    "src/app/(workspace)/hr/recruitment/job-postings/_components/job-posting-wizard.tsx",
    "src/app/(workspace)/hr/recruitment/check-items/page.tsx",
    "src/app/(workspace)/hr/recruitment/interview-rounds/page.tsx",
    "src/app/(workspace)/hr/recruitment/job-locations/page.tsx",
    "src/app/(workspace)/hr/recruitment/offers/[id]/page.tsx",
  ];

  it("P7-EXT01-002: all 11 recruitment CMS modules have zero swallowed .catch(() => [] | null) query calls", () => {
    for (const rel of recruitmentFiles) {
      const src = readCms(rel);
      const silentCatches = src.match(/\.catch\(\(\) => (\[\]|null)\);/g) || [];
      expect(silentCatches, `${rel} still contains silent catches`).toHaveLength(0);
    }
  });
});
