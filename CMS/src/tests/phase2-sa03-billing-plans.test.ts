import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Phase 2 — Module SA-03: Billing, Transactions, Plans, Coupons & Referrals UI Guards", () => {
  it("P2-SA03-001 & P2-SA03-004: transactions/page.tsx uses credentials:'include' on PDF fetch, sandboxes proof iframe, uses noopener, fixes pagination window & CSV filter", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/super/transactions/page.tsx"),
      "utf8"
    );
    expect(src).toContain('credentials: "include"');
    expect(src).toContain('sandbox="allow-same-origin"');
    expect(src).toContain('"noopener,noreferrer"');
    expect(src).toContain('exportParams.append("verificationMode", verificationModeFilter)');
    expect(src).toContain("const startPg = Math.max(1, Math.min(pagination.page - 3");
  });

  it("P2-SA03-006: plans, coupons & referrals remove hidden hardcoded 549/999 pricing, add error states, confirmation toggle & threshold validation", () => {
    const plansSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/plans/page.tsx"),
      "utf8"
    );
    const couponsSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/coupons/page.tsx"),
      "utf8"
    );
    const refSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/referrals/page.tsx"),
      "utf8"
    );
    expect(plansSrc).not.toContain("priceQuarterly: 549");
    expect(plansSrc).not.toContain("priceSemiAnnual: 999");
    expect(plansSrc).toContain("isError: isPlansError");
    expect(couponsSrc).toContain("isError: isCouponsError");
    expect(couponsSrc).toContain("confirmAction(`${newStatus ===");
    expect(refSrc).toContain("Auto-approve threshold must be greater than or equal to the minimum payout");
  });
});
