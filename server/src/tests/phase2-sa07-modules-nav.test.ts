import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-07: Core Modules API Governance & Bounds", () => {
  const superRoutesPath = path.resolve(__dirname, "../routes/super.routes.ts");

  it("P2-SA07-002: GET /core-modules uses bounded prisma.tenantModule.groupBy instead of unbounded findMany", () => {
    const src = fs.readFileSync(superRoutesPath, "utf8");
    const blockStart = src.indexOf('superRouter.get("/core-modules"');
    const blockEnd = src.indexOf('superRouter.put("/core-modules"');
    expect(blockStart).toBeGreaterThan(-1);
    expect(blockEnd).toBeGreaterThan(blockStart);
    const getBlock = src.slice(blockStart, blockEnd);
    expect(getBlock).toContain("prisma.tenantModule.groupBy(");
    expect(getBlock).not.toContain("prisma.tenantModule.findMany(");
  });

  it("P2-SA07-002: PUT /core-modules validates schema via Zod, rejects unknown module keys, invalidates caches, and writes audit log", () => {
    const src = fs.readFileSync(superRoutesPath, "utf8");
    const blockStart = src.indexOf("putCoreModulesBodySchema");
    const blockEnd = src.indexOf('superRouter.get("/tenants/:id/core-modules"');
    expect(blockStart).toBeGreaterThan(-1);
    expect(blockEnd).toBeGreaterThan(blockStart);
    const putBlock = src.slice(blockStart, blockEnd);
    expect(putBlock).toContain("putCoreModulesBodySchema.safeParse");
    expect(putBlock).toContain("Unknown Core Module key(s)");
    expect(putBlock).toContain("invalidateAuthCache()");
    expect(putBlock).toContain("invalidateWorkspacePolicyCache()");
    expect(putBlock).toContain('action: "core_modules.policy_update"');
  });
});
