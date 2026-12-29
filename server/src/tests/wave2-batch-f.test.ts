import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  runLeaveYearEndRolloverCron,
  runReportsScheduledDispatchCron,
} from "../cron/wave2-core-automations.cron";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch F — FIX-040, FIX-029, FIX-031", () => {
  it("FIX-040: PIP frontend & backend DTO contracts are aligned", () => {
    const ui = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/(workspace)/hr/performance/pip/page.tsx"),
      "utf8"
    );
    expect(ui).toContain("expectedOutcomes: data.expectedOutcomes");
    expect(ui).toContain("supervisorId: data.supervisorId || undefined");
    expect(ui).toContain("status, finalRemarks");
    expect(ui).toContain('p.status === "successful"');

    const route = fs.readFileSync(
      path.join(ROOT, "server/src/routes/hr-performance.routes.ts"),
      "utf8"
    );
    expect(route).toContain("body.expectedOutcomes ?? body.actionPlan");
    expect(route).toContain("body.status ?? body.outcome");
    expect(route).toContain("body.finalRemarks ?? body.notes");
    expect(route).toContain('rawStatus === "completed" || rawStatus === "successful"');
  });

  it("FIX-029: CLRA router implements all 7 statutory forms with CSV formula-injection guard", () => {
    const clra = fs.readFileSync(
      path.join(ROOT, "server/src/routes/clra-management.routes.ts"),
      "utf8"
    );
    for (const code of ["XII", "XIII", "XIV", "XVI", "XVII", "XXIV", "XXV"]) {
      expect(clra).toContain(`formCode: "${code}"`);
    }
    expect(clra).toContain('hrClraRouter.get("/registers"');
    expect(clra).toContain('hrClraRouter.get("/registers/:formCode"');
    expect(clra).toContain("/^[=+\\-@\\t\\r]/");
    expect(clra).toContain("text/csv; charset=utf-8");
  });

  it("FIX-031: All 6 core Wave 2 cron jobs are registered in ManagedSchedulerService", async () => {
    const idx = fs.readFileSync(path.join(ROOT, "server/src/index.ts"), "utf8");
    for (const key of [
      "leave.periodic_accrual",
      "leave.year_end_rollover",
      "attendance.missing_punch_alert",
      "lms.cert_expiry",
      "helpdesk.sla_escalation",
      "reports.scheduled_dispatch",
    ]) {
      expect(idx).toContain(`jobKey: "${key}"`);
    }

    // Honest no-op verification for scheduled reports slot
    const repRes = await runReportsScheduledDispatchCron();
    expect(repRes.dispatched).toBe(0);
    expect(repRes.status).toBe("no_schedules_pending");

    // Year-end rollover guard skips cleanly outside Jan 1-3 UTC
    const now = new Date();
    if (!(now.getUTCMonth() === 0 && now.getUTCDate() <= 3)) {
      const rollRes = await runLeaveYearEndRolloverCron();
      expect(rollRes.skipped).toBe(true);
    }
  });
});
