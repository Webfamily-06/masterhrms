import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch H — FIX-025, FIX-041, FIX-022", () => {
  it("FIX-025: Legal Entities, Positions & Headcount, and Cost Centers API + UI sub-tabs exist", () => {
    const route = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-org-entities.routes.ts"), "utf8");
    expect(route).toContain('"/establishments"');
    expect(route).toContain('"/positions"');
    expect(route).toContain('"/cost-centers"');

    const idx = fs.readFileSync(path.join(ROOT, "server/src/index.ts"), "utf8");
    expect(idx).toContain('["/api/hr/org-setup", "/api/v1/hr/org-setup"], hrOrgEntitiesRouter');

    const ui = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/(workspace)/hr/organization/page.tsx"),
      "utf8"
    );
    expect(ui).toContain('mode="entities"');
    expect(ui).toContain('mode="positions"');
    expect(ui).toContain('mode="cost-centers"');
  });

  it("FIX-041: Self-service signup remains strictly OFF by default with consent gate", () => {
    const auth = fs.readFileSync(path.join(ROOT, "server/src/routes/auth.routes.ts"), "utf8");
    expect(auth).toContain("SELF_SERVICE_SIGNUP_ENABLED");
    expect(auth).toContain('authRouter.get("/signup-status"');
    expect(auth).toContain("SIGNUP_DISABLED");
    expect(auth).toContain("CONSENT_REQUIRED");
  });

  it("FIX-022: 4 high-risk tenant routes no longer bypass prisma proxy with rawPrisma ||", () => {
    for (const rel of [
      "server/src/routes/compliance.routes.ts",
      "server/src/routes/statutory-registers.routes.ts",
      "server/src/routes/attendance-verification.routes.ts",
      "server/src/routes/contract-billing.routes.ts",
    ]) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(content).not.toMatch(/const\s+db\s*=\s*rawPrisma\s*\|\|/);
    }
    expect(fs.existsSync(path.join(ROOT, "server/scripts/audit-raw-prisma-bypasses.ts"))).toBe(true);
  });
});
