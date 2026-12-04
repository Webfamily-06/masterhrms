import { describe, it, expect } from "vitest";
import { AttendanceService } from "../services/attendance.service";

describe("AttendanceService punctuality, grace period, half-day leave & Google Maps log", () => {
  const shiftDate = new Date(Date.UTC(2026, 11, 4)); // 2026-12-04
  const shiftInfo = AttendanceService.parseShift({
    name: "General Shift",
    startTime: "09:30",
    endTime: "18:30",
  });
  const timeZone = "Asia/Kolkata";

  it("marks check-in at or before shift start as on_time (green)", () => {
    const checkIn = AttendanceService.zonedTimeToUtc(2026, 12, 4, 9, 28, 0, timeZone);
    const res = AttendanceService.evaluateCheckInPunctuality({
      checkIn,
      shiftDate,
      shiftInfo,
      graceMinutes: 15,
      timeZone,
    });
    expect(res.punctualityStatus).toBe("on_time");
    expect(res.timerColor).toBe("green");
    expect(res.status).toBe("present");
    expect(res.lateMinutes).toBe(0);
  });

  it("marks check-in inside allocated grace period as grace_period (yellow)", () => {
    const checkIn = AttendanceService.zonedTimeToUtc(2026, 12, 4, 9, 40, 0, timeZone);
    const res = AttendanceService.evaluateCheckInPunctuality({
      checkIn,
      shiftDate,
      shiftInfo,
      graceMinutes: 15,
      timeZone,
    });
    expect(res.punctualityStatus).toBe("grace_period");
    expect(res.timerColor).toBe("yellow");
    expect(res.status).toBe("present");
    expect(res.graceUsedMinutes).toBe(10);
    expect(res.lateMinutes).toBe(0);
  });

  it("marks check-in after grace threshold as late (red)", () => {
    const checkIn = AttendanceService.zonedTimeToUtc(2026, 12, 4, 9, 50, 0, timeZone);
    const res = AttendanceService.evaluateCheckInPunctuality({
      checkIn,
      shiftDate,
      shiftInfo,
      graceMinutes: 15,
      timeZone,
    });
    expect(res.punctualityStatus).toBe("late");
    expect(res.timerColor).toBe("red");
    expect(res.status).toBe("late");
    expect(res.lateMinutes).toBe(20);
  });

  it("treats on-time arrival for second half with HR-approved FIRST_HALF leave as on_time (green)", () => {
    const checkIn = AttendanceService.zonedTimeToUtc(2026, 12, 4, 13, 55, 0, timeZone);
    const res = AttendanceService.evaluateCheckInPunctuality({
      checkIn,
      shiftDate,
      shiftInfo,
      graceMinutes: 15,
      timeZone,
      approvedLeave: {
        id: "lr-1",
        halfDay: true,
        halfDaySession: "FIRST_HALF",
        days: 0.5,
        status: "approved",
      },
    });
    expect(res.effectiveShiftStartTime).toBe("14:00");
    expect(res.punctualityStatus).toBe("on_time");
    expect(res.timerColor).toBe("green");
    expect(res.status).toBe("present");
    expect(res.lateMinutes).toBe(0);
  });

  it("treats arrival inside grace window after approved SECOND_HALF morning start as grace_period (yellow)", () => {
    const checkIn = AttendanceService.zonedTimeToUtc(2026, 12, 4, 9, 42, 0, timeZone);
    const res = AttendanceService.evaluateCheckInPunctuality({
      checkIn,
      shiftDate,
      shiftInfo,
      graceMinutes: 15,
      timeZone,
      approvedLeave: {
        id: "lr-2",
        halfDay: true,
        halfDaySession: "SECOND_HALF",
        days: 0.5,
        status: "approved",
      },
    });
    expect(res.effectiveShiftStartTime).toBe("09:30");
    expect(res.punctualityStatus).toBe("grace_period");
    expect(res.timerColor).toBe("yellow");
  });

  it("formats and parses check-in and check-out Google Maps location logs", () => {
    const inNote = AttendanceService.buildLocationLogNote("IN", 13.08268, 80.270718);
    const outNote = AttendanceService.buildLocationLogNote("OUT", 13.08411, 80.272901);
    const combined = `${inNote} | [Geo-Verified: 45m] | ${outNote}`;

    const parsed = AttendanceService.extractPunchLocations(combined);
    expect(parsed.checkInLocation?.latitude).toBe(13.08268);
    expect(parsed.checkInLocation?.longitude).toBe(80.270718);
    expect(parsed.checkInLocation?.googleMapsUrl).toBe("https://www.google.com/maps?q=13.082680,80.270718");

    expect(parsed.checkOutLocation?.latitude).toBe(13.08411);
    expect(parsed.checkOutLocation?.longitude).toBe(80.272901);
    expect(parsed.checkOutLocation?.googleMapsUrl).toBe("https://www.google.com/maps?q=13.084110,80.272901");
  });
});
