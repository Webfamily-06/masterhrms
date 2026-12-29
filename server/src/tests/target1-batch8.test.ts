import { describe, it, expect, vi } from "vitest";
import fs from "fs";
import path from "path";
import { scanBoundedFindManyCoverage } from "../lib/security-ci-scanners";
import { markDeprecatedRoute } from "../middleware/deprecation-headers.middleware";

describe("Target 1 — Batch 8 (FIX-069, FIX-070, FIX-071)", () => {
  it("FIX-069: confirms high-volume HRMS routes are bounded and /me/leave UI implements pagination", () => {
    const coverage = scanBoundedFindManyCoverage();
    expect(coverage.boundedFindMany).toBeGreaterThanOrEqual(500);

    // Every one of the 8 prioritized high-volume HRMS routes must have 0 unbounded findMany calls
    const prioritized = [
      "me-leave.routes.ts",
      "employee-self-service.routes.ts",
      "hr-attendance.routes.ts",
      "hr-documents.routes.ts",
      "hr-lifecycle.routes.ts",
      "hr-recruitment.routes.ts",
      "hr-training.routes.ts",
      "hr-assets.routes.ts",
    ];
    const unboundedMap = new Map(coverage.unboundedFiles.map((f) => [f.file, f.count]));
    for (const file of prioritized) {
      expect(unboundedMap.get(file) || 0).toBe(0);
    }

    const meLeaveUi = fs.readFileSync(
      path.resolve("CMS/src/app/(workspace)/me/leave/applications/page.tsx"),
      "utf8"
    );
    expect(meLeaveUi).toContain("currentPage");
    expect(meLeaveUi).toContain("pageSize");
  });

  it("FIX-070: confirms confirmation DialogContent modals migrated to variant='modal'", () => {
    const meLeaveUi = fs.readFileSync(
      path.resolve("CMS/src/app/(workspace)/me/leave/applications/page.tsx"),
      "utf8"
    );
    expect(meLeaveUi).toContain('<DialogContent variant="modal" className="sm:max-w-md">');

    const ticketsUi = fs.readFileSync(
      path.resolve("CMS/src/app/(workspace)/me/helpdesk/_tabs/tickets-tab.tsx"),
      "utf8"
    );
    expect(ticketsUi).toContain('<DialogContent variant="modal"');
  });

  it("FIX-071: verifies RFC-8594 deprecation middleware headers and consolidation audit document", () => {
    const headers: Record<string, string> = {};
    const res: any = { setHeader: (k: string, v: string) => { headers[k] = v; } };
    const next = vi.fn();

    markDeprecatedRoute("/api/v1/hr/payroll")({} as any, res, next);
    expect(headers["Deprecation"]).toBe("true");
    expect(headers["X-Canonical-Endpoint"]).toBe("/api/v1/hr/payroll");
    expect(headers["Link"]).toContain('rel="successor-version"');
    expect(next).toHaveBeenCalledTimes(1);

    const indexSrc = fs.readFileSync(path.resolve("server/src/index.ts"), "utf8");
    expect(indexSrc).toContain('markDeprecatedRoute("/api/v1/hr/payroll")');
    expect(indexSrc).toContain('markDeprecatedRoute("/api/v1/hr/assets")');
    expect(indexSrc).toContain('markDeprecatedRoute("/api/v1/hr/benefits")');

    expect(
      fs.existsSync(path.resolve("docs/runbooks/FIX-071_DEPENDENCY_AND_DEAD_PAGE_AUDIT.md"))
    ).toBe(true);
  });
});
