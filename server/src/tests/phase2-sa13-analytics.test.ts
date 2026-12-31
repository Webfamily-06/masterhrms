import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-13: Platform Reports & Tenant Usage Metrics Scalability", () => {
  it("P2-SA13-001: TenantUsageMetricsService bounds tenants, mediaFile, and loginHistory queries to prevent OOM; route supports pagination", () => {
    const svc = fs.readFileSync(
      path.resolve(__dirname, "../services/tenant-usage-metrics.service.ts"),
      "utf8"
    );
    expect(svc).toContain("take: 500");
    expect(svc).toContain("take: 5000");
    expect(svc).toContain("take: 10000");
    expect(svc).toContain("90 * 24 * 60 * 60 * 1000");

    const routes = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    expect(routes).toContain("totalPages: Math.max(1, Math.ceil(allTenants.length / limitNum))");
  });
});
