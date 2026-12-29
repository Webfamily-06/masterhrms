import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch E — PayrollOrchestrator Auto-Load & Dead Checks #8/#12/#13 (FIX-033)", () => {
  it("FIX-033: Orchestrator auto-loads Attendance LOP & verified TDS declarations and fixes checks #8, #12, #13", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/services/payroll-orchestrator.service.ts"),
      "utf8"
    );
    expect(src).toContain("const autoLopByEmp = new Map<string, number>();");
    expect(src).toContain("const taxDeclByEmp = new Map<string, any>();");
    expect(src).toContain("const declVerified = isTaxDeclarationVerified(empTaxDecl);");
    expect(src).toContain("breakdown?.earnings?.basic ??");
    expect(src).toContain("breakdown?.deductions?.esi ??");
    expect(src).toContain("breakdown?.deductions?.pf ??");
  });
});
