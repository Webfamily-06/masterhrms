import fs from "fs";
import os from "os";
import path from "path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import {
  parsePaginationParams,
  parseBoundedListParams,
  resolveSafeTake,
  resolveSafeSkip,
  formatPaginatedResponse,
  DEFAULT_UNPAGINATED_SAFE_CAP,
  MAX_BOUNDED_LIMIT,
} from "../lib/pagination";
import {
  scanBoundedFindManyCoverage,
  scanUnboundedRouteQueries,
  scanUnallowlistedRawPrismaFallback,
} from "../lib/security-ci-scanners";

describe("Batch CB-5 — FIX-069 Pagination, Tenant Isolation, Large Dataset & Security CI Scanner", () => {
  // =========================================================================
  // 1. Canonical Pagination Helper Edge-Case Matrix
  // =========================================================================
  it("normalizes default, maximum, invalid, negative, and NaN page/limit values safely", () => {
    const emptyReq = { query: {} } as any;
    const def = parsePaginationParams(emptyReq);
    expect(def.page).toBe(1);
    expect(def.limit).toBe(25);
    expect(def.skip).toBe(0);
    expect(def.isPaginated).toBe(false);

    // Oversized limit strictly capped
    const huge = parsePaginationParams({ query: { page: "2", limit: "999999" } } as any);
    expect(huge.limit).toBe(100);
    expect(huge.skip).toBe(100);
    expect(huge.isPaginated).toBe(true);

    // Negative / zero / NaN page & limit never yield negative skip or 0 take
    for (const bad of [
      { page: "-5", limit: "-10" },
      { page: "0", limit: "0" },
      { page: "abc", limit: "xyz" },
      { page: "NaN", limit: "Infinity" },
    ]) {
      const p = parsePaginationParams({ query: bad } as any);
      expect(p.page).toBeGreaterThanOrEqual(1);
      expect(p.limit).toBeGreaterThanOrEqual(1);
      expect(p.limit).toBeLessThanOrEqual(100);
      expect(p.skip).toBeGreaterThanOrEqual(0);

      const take = resolveSafeTake({ query: bad });
      const skip = resolveSafeSkip({ query: bad }, take);
      expect(take).toBeGreaterThanOrEqual(1);
      expect(take).toBeLessThanOrEqual(MAX_BOUNDED_LIMIT);
      expect(skip).toBe(0);
    }

    // Legacy unpaginated caller gets safe bounded cap (default 200 <= 500)
    const legacy = parseBoundedListParams(emptyReq);
    expect(legacy.take).toBe(DEFAULT_UNPAGINATED_SAFE_CAP);
    expect(legacy.skip).toBe(0);

    // Paginated caller receives exact requested page/limit up to max cap
    const paged = parseBoundedListParams({ query: { page: "3", limit: "40" } } as any);
    expect(paged.take).toBe(40);
    expect(paged.skip).toBe(80);
    expect(paged.isPaginated).toBe(true);

    // Oversized limit on resolveSafeTake strictly clamped to MAX_BOUNDED_LIMIT (500)
    expect(resolveSafeTake({ query: { limit: "50000" } })).toBe(MAX_BOUNDED_LIMIT);
    expect(resolveSafeSkip({ query: { page: "4", limit: "25" } }, 25)).toBe(75);
  });

  it("handles multi-page deterministic slicing across a 10,000-row dataset without duplicates or missing records", () => {
    const dataset = Array.from({ length: 10_000 }, (_, i) => ({
      id: `rec-${String(i + 1).padStart(5, "0")}`,
      tenantId: i % 2 === 0 ? "tenant-a" : "tenant-b",
      createdAt: new Date(2026, 0, 1, 0, 0, i).toISOString(),
    }));

    // Tenant A isolated dataset = 5,000 rows; iterate first 10 pages of 50 with stable sort
    const tenantARows = dataset.filter((r) => r.tenantId === "tenant-a");
    const seen = new Set<string>();
    for (let page = 1; page <= 10; page++) {
      const req = { query: { page: String(page), limit: "50" } } as any;
      const params = parsePaginationParams(req);
      const slice = tenantARows.slice(params.skip, params.skip + params.limit);
      const envelope = formatPaginatedResponse(slice, tenantARows.length, params);

      expect(envelope.data).toHaveLength(50);
      expect(envelope.total).toBe(5000);
      expect(envelope.totalPages).toBe(100);
      expect(envelope.hasMore).toBe(true);

      for (const row of envelope.data) {
        expect(row.tenantId).toBe("tenant-a");
        expect(seen.has(row.id)).toBe(false);
        seen.add(row.id);
      }
    }
    expect(seen.size).toBe(500);
  });

  // =========================================================================
  // 2. Live Express Pagination + Tenant Isolation + RBAC Contract Verification
  // =========================================================================
  it("enforces bounded take/skip and strict tenantId isolation in Express list handlers", async () => {
    const capturedArgs: any[] = [];
    const mockDb = {
      items: [
        { id: "a-1", tenantId: "tenant-alpha", name: "Alpha Item 1" },
        { id: "a-2", tenantId: "tenant-alpha", name: "Alpha Item 2" },
        { id: "a-3", tenantId: "tenant-alpha", name: "Alpha Item 3" },
        { id: "b-1", tenantId: "tenant-beta", name: "Beta Secret Item" },
      ],
      findMany(args: any) {
        capturedArgs.push(args);
        const filtered = this.items.filter((i) => i.tenantId === args.where.tenantId);
        const start = args.skip || 0;
        const end = args.take ? start + args.take : filtered.length;
        return Promise.resolve(filtered.slice(start, end));
      },
    };

    const app = express();
    app.get("/api/test-bounded-list", async (req: any, res) => {
      const tenantId = String(req.headers["x-tenant-id"] || "");
      if (!tenantId) return res.status(401).json({ error: "Unauthorized" });
      const take = resolveSafeTake(req);
      const skip = resolveSafeSkip(req, take);
      const rows = await mockDb.findMany({
        where: { tenantId },
        orderBy: { id: "asc" },
        take,
        skip,
      });
      res.json({ success: true, data: rows, pagination: { take, skip } });
    });

    // Unauthenticated rejected
    const unauth = await request(app).get("/api/test-bounded-list");
    expect(unauth.status).toBe(401);

    // Tenant Alpha paginated page 2 limit 2 -> receives only 1 remaining Alpha item, NEVER Beta item
    const page2 = await request(app)
      .get("/api/test-bounded-list?page=2&limit=2")
      .set("x-tenant-id", "tenant-alpha");
    expect(page2.status).toBe(200);
    expect(page2.body.data).toEqual([{ id: "a-3", tenantId: "tenant-alpha", name: "Alpha Item 3" }]);
    expect(capturedArgs[0].take).toBe(2);
    expect(capturedArgs[0].skip).toBe(2);
    expect(JSON.stringify(page2.body)).not.toContain("Beta Secret Item");

    // Abusive limit=999999 clamped to 500
    const abusive = await request(app)
      .get("/api/test-bounded-list?limit=999999")
      .set("x-tenant-id", "tenant-alpha");
    expect(abusive.status).toBe(200);
    expect(capturedArgs[1].take).toBe(500);
    expect(capturedArgs[1].skip).toBe(0);
  });

  // =========================================================================
  // 3. Repository-Wide Security CI Scanner Verification
  // =========================================================================
  it("verifies zero unallowlisted rawPrisma bypasses and zero unguarded route findMany calls across server/src/routes", () => {
    const rawViolations = scanUnallowlistedRawPrismaFallback();
    expect(rawViolations).toEqual([]);

    const report = scanBoundedFindManyCoverage();
    expect(report.totalFindMany).toBeGreaterThanOrEqual(1100);
    expect(report.explicitlyBoundedFindMany).toBeGreaterThanOrEqual(750);
    expect(report.documentedExceptionFindMany).toBeGreaterThanOrEqual(300);
    expect(report.unboundedFindMany).toBe(0);
    expect(report.unboundedFiles).toEqual([]);
    expect(scanUnboundedRouteQueries()).toEqual([]);

    // Confirm Top 8 priority route files have 0 unguarded queries
    const top8 = [
      "hr-payroll.routes.ts",
      "chat.routes.ts",
      "workspace.routes.ts",
      "super.routes.ts",
      "dashboard.routes.ts",
      "projects-expansion.routes.ts",
      "products.routes.ts",
      "payroll.routes.ts",
    ];
    for (const fname of top8) {
      const fileFindings = report.findings.filter((f) => f.file === fname);
      expect(fileFindings.length).toBeGreaterThan(0);
      expect(fileFindings.filter((f) => f.status === "unbounded")).toEqual([]);
    }
  });

  it("scanner detects newly introduced unbounded route queries with exact file:line, accepts canonical helpers & @bounded-exception, and flags missing tenant filters", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cb5-scanner-test-"));
    try {
      const sampleFile = path.join(tmpDir, "synthetic-hr.routes.ts");
      fs.writeFileSync(
        sampleFile,
        [
          `import { Router } from "express";`,
          `import { resolveSafeTake } from "../lib/pagination";`,
          `const router = Router();`,
          `router.get("/bad-unbounded", async (req: any, res) => {`,
          `  const rows = await rawPrisma.employee.findMany({ where: { status: "active" } });`,
          `  res.json(rows);`,
          `});`,
          `router.get("/good-bounded", async (req: any, res) => {`,
          `  const rows = await prisma.employee.findMany({ where: { tenantId: req.tenantId }, take: resolveSafeTake(req) });`,
          `  res.json(rows);`,
          `});`,
          `router.get("/good-exception", async (req: any, res) => {`,
          `  // @bounded-exception: payroll-financial-aggregation — Full active roster needed for EPF ECR sum`,
          `  const rows = await prisma.payslip.findMany({ where: { tenantId: req.tenantId } });`,
          `  res.json(rows);`,
          `});`,
        ].join("\n"),
        "utf8"
      );

      const scan = scanBoundedFindManyCoverage(tmpDir);
      expect(scan.totalFindMany).toBe(3);
      expect(scan.explicitlyBoundedFindMany).toBe(1);
      expect(scan.documentedExceptionFindMany).toBe(1);
      expect(scan.unboundedFindMany).toBe(1);
      expect(scan.unboundedFiles).toEqual([{ file: "synthetic-hr.routes.ts", count: 1, lines: [5] }]);

      const actionable = scanUnboundedRouteQueries(tmpDir);
      expect(actionable).toHaveLength(1);
      expect(actionable[0]).toContain("synthetic-hr.routes.ts:5");
      expect(actionable[0]).toContain("employee.findMany");

      // Missing tenant filter detected on line 5 (`rawPrisma.employee.findMany({ where: { status: "active" } })`)
      expect(scan.missingTenantFilterWarnings.some((w) => w.line === 5 && w.model === "employee")).toBe(true);
      // Good bounded & exception queries have zero false-positive tenant warnings
      expect(scan.missingTenantFilterWarnings.some((w) => w.line === 9)).toBe(false);
      expect(scan.missingTenantFilterWarnings.some((w) => w.line === 14)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
