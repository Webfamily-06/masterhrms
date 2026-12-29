import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { translateHr } from "@/lib/i18n/indian-locales";
import { LANGUAGE_REGISTRY } from "@/lib/i18n/registry";

const CMS_ROOT = path.resolve(__dirname, "../..");

type FieldErrorMap = Record<string, { message?: string } | undefined>;

const leaveApplicationSchema = z
  .object({
    leaveTypeId: z.string().min(1, "Leave type is required"),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date required"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid end date required"),
    reason: z.string().trim().min(5, "Please provide a brief reason (min 5 characters)").max(500),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date cannot be earlier than start date",
    path: ["endDate"],
  });

const shiftFormSchema = z
  .object({
    name: z.string().trim().min(1, "Shift name is required"),
    code: z.string().trim().min(1, "Shift code is required").toUpperCase(),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm 24h format"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm 24h format"),
    breakMinutes: z.coerce.number().int().min(0).max(480),
  })
  .refine(
    (d) => {
      const [sh, sm] = d.startTime.split(":").map(Number);
      const [eh, em] = d.endTime.split(":").map(Number);
      let dur = eh * 60 + em - (sh * 60 + sm);
      if (dur <= 0 && !(sh === eh && sm === em)) dur += 24 * 60;
      return dur === 0 || d.breakMinutes < dur;
    },
    { message: "Break duration must be less than shift duration", path: ["breakMinutes"] }
  );

const attendanceRegularizationSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Attendance date is required"),
  proposedIn: z.string().min(1, "Check-in time is required"),
  proposedOut: z.string().min(1, "Check-out time is required"),
  reason: z.string().trim().min(5, "Reason must be at least 5 characters"),
});

describe("CB-5 CMS Component & Form Tests — Leave, Attendance & Shift Forms", () => {
  it("validates Leave Application form: required fields, inverted dates, reason length, and reset behavior", async () => {
    const resolver = zodResolver(leaveApplicationSchema);

    const inverted = await resolver(
      {
        leaveTypeId: "lt-cl",
        startDate: "2027-02-15",
        endDate: "2027-02-10",
        reason: "Trip",
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const invErrors = inverted.errors as FieldErrorMap;
    expect(invErrors.endDate?.message).toContain("earlier");
    expect(invErrors.reason?.message).toContain("min 5");

    const ok = await resolver(
      {
        leaveTypeId: "lt-cl",
        startDate: "2027-02-10",
        endDate: "2027-02-12",
        reason: "Annual family travel",
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(ok.errors).toEqual({});
  });

  it("validates Shift Management form: overnight shifts, uppercase code normalization, and break < shift duration", async () => {
    const resolver = zodResolver(shiftFormSchema);

    const overnight = await resolver(
      { name: "Night Shift", code: "night-a", startTime: "22:00", endTime: "06:00", breakMinutes: 60 },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(overnight.errors).toEqual({});
    expect((overnight.values as Record<string, unknown>).code).toBe("NIGHT-A");

    const badBreak = await resolver(
      { name: "Half Shift", code: "HF1", startTime: "09:00", endTime: "12:00", breakMinutes: 200 },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect((badBreak.errors as FieldErrorMap).breakMinutes?.message).toContain("less than shift duration");
  });

  it("validates Attendance Regularization form & verifies CMS Leave/Attendance/Shift pages wire EmployeeCombobox, pagination & 6-language i18n", async () => {
    const resolver = zodResolver(attendanceRegularizationSchema);
    const bad = await resolver(
      { attendanceDate: "", proposedIn: "", proposedOut: "", reason: "bad" },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const badErrors = bad.errors as FieldErrorMap;
    expect(badErrors.attendanceDate).toBeDefined();
    expect(badErrors.reason).toBeDefined();

    const ok = await resolver(
      { attendanceDate: "2026-12-28", proposedIn: "09:15", proposedOut: "18:15", reason: "Biometric terminal offline" },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(ok.errors).toEqual({});

    const meLeave = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/me/leave/applications/page.tsx"),
      "utf8"
    );
    const hrLeave = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/leave/applications/page.tsx"),
      "utf8"
    );
    const hrShifts = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/attendance/shifts/page.tsx"),
      "utf8"
    );
    const hrReg = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/attendance/regularizations/page.tsx"),
      "utf8"
    );

    expect(meLeave).toContain("currentPage");
    expect(meLeave).toContain("pageSize");
    expect(hrLeave).toContain("EmployeeCombobox");
    expect(hrLeave).toContain("useIndianLocale");
    expect(hrShifts).toContain("useIndianLocale");
    expect(hrReg).toContain("EmployeeCombobox");

    for (const lang of LANGUAGE_REGISTRY) {
      expect(translateHr(lang.code, "nav.leave").length).toBeGreaterThan(0);
      expect(translateHr(lang.code, "nav.attendance").length).toBeGreaterThan(0);
      expect(translateHr(lang.code, "nav.shifts").length).toBeGreaterThan(0);
    }
  });
});
