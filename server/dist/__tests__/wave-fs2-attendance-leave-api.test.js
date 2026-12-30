"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const attendance_request_helpers_1 = require("../lib/attendance-request-helpers");
(0, vitest_1.describe)("Wave FS-2: Attendance Monthly Summary, Overtime Auto-Duration & Regularization Validation", () => {
    (0, vitest_1.it)("computes accurate overtime hours from HH:MM start/end windows and rejects reversed ranges", () => {
        (0, vitest_1.expect)((0, attendance_request_helpers_1.computeOvertimeHoursFromWindow)("18:30", "21:00")).toBe(2.5);
        (0, vitest_1.expect)((0, attendance_request_helpers_1.computeOvertimeHoursFromWindow)("19:00", "19:45")).toBe(0.75);
        (0, vitest_1.expect)((0, attendance_request_helpers_1.computeOvertimeHoursFromWindow)("20:00", "19:00")).toBeNull();
        (0, vitest_1.expect)((0, attendance_request_helpers_1.computeOvertimeHoursFromWindow)("18:00", "18:00")).toBeNull();
        (0, vitest_1.expect)((0, attendance_request_helpers_1.computeOvertimeHoursFromWindow)("25:00", "26:00")).toBeNull();
    });
    (0, vitest_1.it)("validates regularization check-in/check-out chronological ordering", () => {
        const inDt = new Date("2026-12-30T04:00:00.000Z");
        const outDt = new Date("2026-12-30T13:00:00.000Z");
        (0, vitest_1.expect)((0, attendance_request_helpers_1.validateRegularizationWindow)(inDt, outDt)).toEqual({ ok: true });
        (0, vitest_1.expect)((0, attendance_request_helpers_1.validateRegularizationWindow)(outDt, inDt).ok).toBe(false);
        (0, vitest_1.expect)((0, attendance_request_helpers_1.validateRegularizationWindow)(inDt, null)).toEqual({ ok: true });
    });
    (0, vitest_1.it)("derives real monthly attendance KPIs and rate percentages from records", () => {
        const summary = (0, attendance_request_helpers_1.computeMonthlyAttendanceSummary)([
            { status: "present", workHours: 8.5 },
            { status: "present", workHours: 8.0 },
            { status: "late", workHours: 7.5 },
            { status: "half_day", workHours: 4.0 },
            { status: "on_leave", workHours: 0 },
            { status: "absent", workHours: 0 },
        ]);
        (0, vitest_1.expect)(summary.totalRecords).toBe(6);
        (0, vitest_1.expect)(summary.present).toBe(2);
        (0, vitest_1.expect)(summary.late).toBe(1);
        (0, vitest_1.expect)(summary.halfDay).toBe(1);
        (0, vitest_1.expect)(summary.leave).toBe(1);
        (0, vitest_1.expect)(summary.absent).toBe(1);
        (0, vitest_1.expect)(summary.totalWorkHours).toBe(28);
        (0, vitest_1.expect)(summary.avgWorkHours).toBe(7);
        (0, vitest_1.expect)(summary.attendanceRatePct).toBe(58);
        (0, vitest_1.expect)(summary.onTimeRatePct).toBe(50);
        const empty = (0, attendance_request_helpers_1.computeMonthlyAttendanceSummary)([]);
        (0, vitest_1.expect)(empty.attendanceRatePct).toBe(0);
        (0, vitest_1.expect)(empty.avgWorkHours).toBe(0);
    });
    (0, vitest_1.it)("wires withdraw regularization and validated overtime/regularization endpoints on me-attendance.routes.ts", () => {
        const src = node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, "../routes/me-attendance.routes.ts"), "utf8");
        (0, vitest_1.expect)(src).toContain('"/regularizations/:id/withdraw"');
        (0, vitest_1.expect)(src).toContain("computeOvertimeHoursFromWindow");
        (0, vitest_1.expect)(src).toContain("validateRegularizationWindow");
        (0, vitest_1.expect)(src).toContain("computeMonthlyAttendanceSummary");
    });
});
