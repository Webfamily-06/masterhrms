import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CMS_ROOT = path.resolve(__dirname, "..", "..");

function readCms(rel: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
}

describe("Phase 8 — Website CMS API Consistency & Contract Parity", () => {
  it("P8-API-002: /me/approvals calls canonical PUT /api/wfh/:id/review and PUT /api/overtime/:id/review", () => {
    const src = readCms("src/app/(workspace)/me/approvals/page.tsx");
    expect(src).toContain("api.put(`/api/wfh/${id}/review`");
    expect(src).toContain("api.put(`/api/overtime/${id}/review`");
    expect(src).not.toContain("/api/v1/hr/attendance/wfh-requests/");
    expect(src).not.toContain("/api/v1/hr/attendance/overtime-requests/");
  });

  it("P8-API-003: attendance policies and records pages call canonical /api/hr/organization/branches", () => {
    for (const rel of [
      "src/app/(workspace)/hr/attendance/policies/page.tsx",
      "src/app/(workspace)/hr/attendance/records/page.tsx",
    ]) {
      const src = readCms(rel);
      expect(src).toContain('"/api/hr/organization/branches"');
      expect(src).not.toContain('"/api/branches"');
    }
  });

  it("P8-API-006: CMS apiRequestBlob checks X-Permission-Version and handles HTTP 429 Retry-After", () => {
    const src = readCms("src/lib/api.ts");
    const blobIdx = src.indexOf("export async function apiRequestBlob");
    expect(blobIdx).toBeGreaterThan(-1);
    const blobFn = src.slice(blobIdx, src.indexOf("export const api ="));
    expect(blobFn).toContain("X-Permission-Version");
    expect(blobFn).toContain("response.status === 429");
    expect(blobFn).toContain("Retry-After");
    expect(blobFn).toContain("retryAfterSeconds");
  });
});
