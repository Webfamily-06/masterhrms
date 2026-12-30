import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  computeMonthlyAttendanceSummary,
  computeOvertimeHoursFromWindow,
  validateRegularizationWindow,
} from "../lib/attendance-request-helpers";

describe("Wave FS-2: Attendance Monthly Summary, Overtime Auto-Duration & Regularization Validation", () => {
  it("computes accurate overtime hours from HH:MM start/end windows and rejects reversed ranges", () => {
    expect(computeOvertimeHoursFromWindow("18:30", "21:00")).toBe(2.5);
    expect(computeOvertimeHoursFromWindow("19:00", "19:45")).toBe(0.75);
    expect(computeOvertimeHoursFromWindow("20:00", "19:00")).toBeNull();
    expect(computeOvertimeHoursFromWindow("18:00", "18:00")).toBeNull();
    expect(computeOvertimeHoursFromWindow("25:00", "26:00")).toBeNull();
  });

  it("validates regularization check-in/check-out chronological ordering", () => {
    const inDt = new Date("2026-12-30T04:00:00.000Z");
    const outDt = new Date("2026-12-30T13:00:00.000Z");
    expect(validateRegularizationWindow(inDt, outDt)).toEqual({ ok: true });
    expect(validateRegularizationWindow(outDt, inDt).ok).toBe(false);
    expect(validateRegularizationWindow(inDt, null)).toEqual({ ok: true });
  });

  it("derives real monthly attendance KPIs and rate percentages from records", () => {
    const summary = computeMonthlyAttendanceSummary([
      { status: "present", workHours: 8.5 },
      { status: "present", workHours: 8.0 },
      { status: "late", workHours: 7.5 },
      { status: "half_day", workHours: 4.0 },
      { status: "on_leave", workHours: 0 },
      { status: "absent", workHours: 0 },
    ]);
    expect(summary.totalRecords).toBe(6);
    expect(summary.present).toBe(2);
    expect(summary.late).toBe(1);
    expect(summary.halfDay).toBe(1);
    expect(summary.leave).toBe(1);
    expect(summary.absent).toBe(1);
    expect(summary.totalWorkHours).toBe(28);
    expect(summary.avgWorkHours).toBe(7);
    expect(summary.attendanceRatePct).toBe(58);
    expect(summary.onTimeRatePct).toBe(50);

    const empty = computeMonthlyAttendanceSummary([]);
    expect(empty.attendanceRatePct).toBe(0);
    expect(empty.avgWorkHours).toBe(0);
  });

  it("wires withdraw regularization and validated overtime/regularization endpoints on me-attendance.routes.ts", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../routes/me-attendance.routes.ts"),
      "utf8"
    );
    expect(src).toContain('"/regularizations/:id/withdraw"');
    expect(src).toContain("computeOvertimeHoursFromWindow");
    expect(src).toContain("validateRegularizationWindow");
    expect(src).toContain("computeMonthlyAttendanceSummary");
  });
});
