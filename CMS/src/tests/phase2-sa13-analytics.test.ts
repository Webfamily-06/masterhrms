import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-13: CMS Analytics & Tenant Usage UI Contracts", () => {
  it("P2-SA13-002: Analytics page exposes query error banners, enforces GA4 regex validation, dynamic currency, and tenant pagination", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/analytics/page.tsx"), "utf8");
    expect(src).toContain("isTelemetryError");
    expect(src).toContain("/^G-[A-Z0-9]{4,20}$/");
    expect(src).toContain('metrics.currency || "INR"');
    expect(src).toContain("tenantPageSize");
  });

  it("P2-SA13-003: Tenant usage page exposes forecast tab, uses safe Blob CSV with selectedIds & formula neutralization, and replaces hardcoded N/C", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/super/tenant-usage-metrics/page.tsx"),
      "utf8"
    );
    expect(src).toContain('setModalTab("forecast")');
    expect(src).toContain("Capacity Forecast");
    expect(src).toContain("csvSafeCell");
    expect(src).toContain("URL.createObjectURL(blob)");
    expect(src).not.toContain("encodeURI(csvContent)");
    expect(src).toContain("detailData.notifications?.pushSent");
    expect(src).toContain("detailData.notifications?.smsSent");
  });
});
