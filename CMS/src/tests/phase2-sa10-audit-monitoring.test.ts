import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-10: CMS Audit Logs UI Contracts", () => {
  it("P2-SA10-002: Audit logs page debounces search, handles tenants query errors, labels Export Page CSV, and fixes JSX spacing", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/audit-logs/page.tsx"), "utf8");
    expect(src).toContain("debouncedSearch");
    expect(src).toContain("tenantsError");
    expect(src).toContain("Export Page CSV");
    expect(src).not.toContain('variant="outline"className=');
  });
});
