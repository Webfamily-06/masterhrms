import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 4 Batch B — FIX-078, FIX-075, FIX-069, FIX-059", () => {
  it("FIX-078: Employee Create Wizard includes global (branchId=null) departments", () => {
    const wiz = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/(workspace)/hr/employees/new/page.tsx"),
      "utf8"
    );
    expect(wiz).toContain("!d.branchId && !d.branch?.id");
  });

  it("FIX-075: EmployeeService.updateEmployee revokes DeviceSessions on termination", () => {
    const svc = fs.readFileSync(
      path.join(ROOT, "server/src/services/employee.service.ts"),
      "utf8"
    );
    expect(svc).toContain('updateData.status === "terminated" && existing.status !== "terminated"');
    expect(svc).toMatch(/tx\.deviceSession\.updateMany|revokeAllSessions\([^)]*dbClient:\s*tx/);
  });

  it("FIX-069: hr-attendance list endpoints enforce bounded take caps", () => {
    const route = fs.readFileSync(
      path.join(ROOT, "server/src/routes/hr-attendance.routes.ts"),
      "utf8"
    );
    expect(route).toContain("take: regLimit");
    expect(route).toContain("take: swapLimit");
    expect(route).toContain("take: tsLimit");
  });

  it("FIX-059: learning-analytics computes chart series from live enrollments (no mock arrays)", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/(workspace)/learning-analytics/page.tsx"),
      "utf8"
    );
    expect(page).not.toContain("[50, 70, 60, 180, 120, 90, 140, 80, 130, 100, 90, 75]");
    expect(page).toContain("for (const en of list as any[])");
  });
});
