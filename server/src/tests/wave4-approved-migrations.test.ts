import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 4 Approved Additive Migrations — FIX-054, 056, 061, 063, 065", () => {
  it("Duplicate route handlers removed from hr-attendance and smart-reports", () => {
    const att = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-attendance.routes.ts"), "utf8");
    expect((att.match(/hrAttendanceRouter\.put\("\/policies\/:id"/g) || []).length).toBe(1);
    expect((att.match(/hrAttendanceRouter\.delete\("\/policies\/:id"/g) || []).length).toBe(1);

    const sr = fs.readFileSync(path.join(ROOT, "server/src/routes/smart-reports.routes.ts"), "utf8");
    expect((sr.match(/smartReportsRouter\.get\("\/:reportId"/g) || []).length).toBe(1);
    // Ensure static /export/:reportId appears before dynamic /:reportId
    expect(sr.indexOf('"/export/:reportId"')).toBeLessThan(sr.indexOf('smartReportsRouter.get("/:reportId"'));
  });

  it("Additive SQL migration, Prisma schema models, and APIs exist without destructive SQL", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "server/prisma/migrations/staged_wave4_batch_approved.sql"),
      "utf8"
    );
    expect(sql.toUpperCase()).not.toContain("DROP TABLE");
    expect(sql.toUpperCase()).not.toContain("DROP COLUMN");
    expect(sql.toUpperCase()).not.toContain("TRUNCATE");

    const schema = fs.readFileSync(path.join(ROOT, "server/prisma/schema.prisma"), "utf8");
    for (const model of [
      "model JobGrade",
      "model HelpdeskEscalationRule",
      "model ReportDefinition",
      "model RoleTemplate",
    ]) {
      expect(schema).toContain(model);
    }

    const routes = fs.readFileSync(path.join(ROOT, "server/src/routes/wave4-approved-apis.routes.ts"), "utf8");
    expect(routes).toContain('"/job-grades"');
    expect(routes).toContain('"/helpdesk-escalation-rules"');
    expect(routes).toContain('"/helpdesk-tickets/:id/csat"');
    expect(routes).toContain('"/report-definitions"');
    expect(routes).toContain('"/role-templates"');

    const idx = fs.readFileSync(path.join(ROOT, "server/src/index.ts"), "utf8");
    expect(idx).toContain('["/api/hr/wave4", "/api/v1/hr/wave4"], wave4ApprovedRouter');
  });
});
