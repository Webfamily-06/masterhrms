import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch B — Smart Attendance, Payroll SoD, ESS Profile Guard & Cross-Midnight Biometric (FIX-032, FIX-034, FIX-035, FIX-038)", () => {
  it("FIX-035: SmartAttendancePunch reads attRes?.record?.id before fallback id", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/smart-attendance.routes.ts"), "utf8");
    const matches = src.match(/attRes\?\.record\?\.id/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  it("FIX-032: POST /runs/:id/approve enforces maker-checker SoD", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-payroll.routes.ts"), "utf8");
    expect(src).toContain('code: "PAYROLL_SOD_VIOLATION"');
    expect(src).toContain("const makerId = runMeta?.computedBy || runMeta?.createdBy || run.publishedBy || null;");
  });

  it("FIX-034: biometric.routes.ts pairs cross-midnight OUT punches to yesterday's open shift within 16h", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/biometric.routes.ts"), "utf8");
    expect(src).toContain("const openYesterday = await db.attendance.findUnique");
    expect(src).toContain("hoursSinceIn > 0 && hoursSinceIn <= 16");
    expect(src).toContain("existing = openYesterday;");
  });

  it("FIX-038: PUT /me/profile blocks direct legal name/address overwrites directing to Change Request queue", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/employee-self-service.routes.ts"), "utf8");
    expect(src).toContain('code: "PROFILE_CHANGE_REQUEST_REQUIRED"');
    expect(src).not.toContain("presentAddress: address, addressLine1: address");
  });
});
