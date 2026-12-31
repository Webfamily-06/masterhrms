import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_ROOT = path.resolve(__dirname, "../..");

function readCmsFile(relPath: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, relPath), "utf8");
}

describe("Phase 1 — Module 6: CMS Audit Logs & Security Export Hardening", () => {
  it("P1-AUDIT-006: super/audit-logs/page.tsx neutralizes CSV formula injection prefixes (=, +, -, @, tab, CR)", () => {
    const src = readCmsFile("src/app/super/audit-logs/page.tsx");
    expect(src).toContain("handleExportCsv");
    expect(src).toMatch(/\/\^\[=\+\\-@\\t\\r\]\/\.test\(raw\)\s*\?\s*`'\$\{raw\}`\s*:\s*raw/);

    // Verify neutralization behavior directly with equivalent formula guard
    const escapeCell = (val: unknown) => {
      const raw = String(val ?? "");
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    expect(escapeCell("=SUM(A1:A5)")).toBe("\"'=SUM(A1:A5)\"");
    expect(escapeCell("+1+1")).toBe("\"'+1+1\"");
    expect(escapeCell("-cmd")).toBe("\"'-cmd\"");
    expect(escapeCell("@evil")).toBe("\"'@evil\"");
    expect(escapeCell("\t=1")).toBe("\"'\t=1\"");
    expect(escapeCell("NORMAL_ACTION")).toBe("\"NORMAL_ACTION\"");
  });

  it("P1-AUDIT-008: activity-logs/page.tsx aligns search param and uses authenticated api.get blob export (no window.open)", () => {
    const src = readCmsFile("src/app/(workspace)/activity-logs/page.tsx");
    expect(src).toContain('params.append("search", search.trim())');
    expect(src).not.toContain('params.append("action", search.trim())');
    expect(src).not.toContain("window.open(");
    expect(src).toContain('api.get<Blob>("/activity-logs/export/csv"');
    expect(src).toContain('responseType: "blob"');
    expect(src).toContain("URL.createObjectURL(blob)");

    const apiSrc = readCmsFile("src/lib/api.ts");
    expect(apiSrc).toContain('responseType?: "json" | "blob"');
    expect(apiSrc).toContain("apiRequestBlob");
  });

  it("P1-AUDIT-008: audit-logs-console-tab.tsx uses server-side pagination, dateFrom/dateTo, search, outcome, and formula-safe CSV export", () => {
    const src = readCmsFile(
      "src/app/(workspace)/tenant/audit-logs/_tabs/audit-logs-console-tab.tsx"
    );
    expect(src).not.toContain('"/workspace/audit-logs?limit=500"');
    expect(src).toContain('api.get("/workspace/audit-logs", { params })');
    expect(src).toContain("page: auditPage");
    expect(src).toContain("limit: auditPerPage");
    expect(src).toContain("params.dateFrom");
    expect(src).toContain("params.dateTo");
    expect(src).toContain("params.search");
    expect(src).toContain("params.outcome");
    expect(src).toContain("auditDateFrom");
    expect(src).toContain("auditDateTo");
    expect(src).toMatch(/\/\^\[=\+\\-@\\t\\r\]\/\.test\(raw\)/);
  });
});
