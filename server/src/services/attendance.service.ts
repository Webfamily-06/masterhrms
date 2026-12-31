import { AttendanceStatus } from "@prisma/client";
import { rawPrisma, prisma } from "../prisma";
import { AuditService } from "./audit.service";
import { OutboxService } from "./outbox.service";
import { NotificationService } from "./notification.service";
import { broadcastToTenant } from "../socket";
import { buildDataScopeFilter, DataScope, UserContext } from "../lib/data-scope";
import { evaluateAttendancePolicyEnforcement, type ActiveQrCodeGroup } from "../lib/attendance-policy-enforcement";

export class MonthLockedError extends Error {
  code = "PERIOD_LOCKED";
  status = 423;
  constructor(message = "This attendance period is locked and cannot be modified.") {
    super(message);
    this.name = "MonthLockedError";
  }
}

export interface PunchOptions {
  type: "check_in" | "check_out";
  timestamp?: Date | string;
  latitude?: number;
  longitude?: number;
  notes?: string;
  source?: string;
  ipAddress?: string;
  deviceId?: string;
  verificationToken?: string | null;
  selfiePhotoUrl?: string | null;
  /** FIX-054: Optional signed live QR attendance token when policy.qrRequired is active */
  qrToken?: string | null;
}

export interface PunchLocationInfo {
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
}

export type PunctualityStatus = "on_time" | "grace_period" | "late";
export type TimerColor = "green" | "yellow" | "red";

export interface PunctualityEvaluation {
  punctualityStatus: PunctualityStatus;
  timerColor: TimerColor;
  status: AttendanceStatus;
  lateMinutes: number;
  graceUsedMinutes: number;
  graceMinutes: number;
  effectiveShiftStartTime: string;
  effectiveShiftStartIso: string;
  approvedLeaveToday: {
    id: string;
    halfDay: boolean;
    halfDaySession: string | null;
    days: number;
  } | null;
}

export class AttendanceService {
  /**
   * Formats Google Maps URL & coordinates string stored in Attendance notes.
   */
  static buildLocationLogNote(prefix: "IN" | "OUT", lat: number, lng: number): string {
    const latFixed = Number(lat).toFixed(6);
    const lngFixed = Number(lng).toFixed(6);
    return `Loc-${prefix}: ${latFixed},${lngFixed} | Map-${prefix}: https://www.google.com/maps?q=${latFixed},${lngFixed}`;
  }

  /**
   * Parses stored IN / OUT Google Maps coordinates from Attendance notes.
   */
  static extractPunchLocations(notes?: string | null): {
    checkInLocation: PunchLocationInfo | null;
    checkOutLocation: PunchLocationInfo | null;
  } {
    const raw = String(notes || "");
    const parseCoords = (tag: "IN" | "OUT"): PunchLocationInfo | null => {
      const tagged = raw.match(new RegExp(`Loc-${tag}:\\s*(-?\\d+(?:\\.\\d+)?),\\s*(-?\\d+(?:\\.\\d+)?)`, "i"));
      if (tagged) {
        const latitude = Number(tagged[1]);
        const longitude = Number(tagged[2]);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          return {
            latitude,
            longitude,
            googleMapsUrl: `https://www.google.com/maps?q=${latitude.toFixed(6)},${longitude.toFixed(6)}`,
          };
        }
      }
      return null;
    };

    let checkInLocation = parseCoords("IN");
    const checkOutLocation = parseCoords("OUT");
    if (!checkInLocation) {
      const legacyMap = raw.match(/https:\/\/www\.google\.com\/maps\?q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
      if (legacyMap) {
        const latitude = Number(legacyMap[1]);
        const longitude = Number(legacyMap[2]);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          checkInLocation = {
            latitude,
            longitude,
            googleMapsUrl: legacyMap[0],
          };
        }
      }
    }
    return { checkInLocation, checkOutLocation };
  }

  /**
   * Evaluates On-Time (green), Grace Period (yellow), or Late (red) check-in punctuality,
   * accounting for HR-approved Half-Day / Off-Day leave on the shift date.
   */
  static evaluateCheckInPunctuality(params: {
    checkIn: Date;
    shiftDate: Date;
    shiftInfo: { startTime: string; endTime: string; isOvernight?: boolean };
    graceMinutes: number;
    timeZone: string;
    approvedLeave?: {
      id: string;
      halfDay: boolean;
      halfDaySession?: string | null;
      days?: any;
      status: string;
    } | null;
  }): PunctualityEvaluation {
    const { checkIn, shiftDate, shiftInfo, graceMinutes, timeZone, approvedLeave } = params;
    const tYear = shiftDate.getUTCFullYear();
    const tMonth = shiftDate.getUTCMonth() + 1;
    const tDay = shiftDate.getUTCDate();

    const [shH, shM] = (shiftInfo.startTime || "09:30").split(":").map((v) => parseInt(v, 10) || 0);
    const [endH, endM] = (shiftInfo.endTime || "18:30").split(":").map((v) => parseInt(v, 10) || 0);

    const shiftStartUtc = this.zonedTimeToUtc(tYear, tMonth, tDay, shH, shM, 0, timeZone);
    let shiftEndUtc: Date;
    if (shiftInfo.isOvernight) {
      const nextDay = new Date(Date.UTC(tYear, tMonth - 1, tDay + 1));
      shiftEndUtc = this.zonedTimeToUtc(
        nextDay.getUTCFullYear(),
        nextDay.getUTCMonth() + 1,
        nextDay.getUTCDate(),
        endH,
        endM,
        0,
        timeZone
      );
    } else {
      shiftEndUtc = this.zonedTimeToUtc(tYear, tMonth, tDay, endH, endM, 0, timeZone);
    }

    const totalShiftMs = Math.max(2 * 3600 * 1000, shiftEndUtc.getTime() - shiftStartUtc.getTime());
    const midpointUtc = new Date(shiftStartUtc.getTime() + Math.round(totalShiftMs / 2));

    let effectiveShiftStartUtc = shiftStartUtc;
    const isApproved = String(approvedLeave?.status || "").toLowerCase() === "approved";
    const isHalfDay = Boolean(
      isApproved && (approvedLeave?.halfDay || Number(approvedLeave?.days || 0) === 0.5)
    );
    const sess = String(approvedLeave?.halfDaySession || "").toLowerCase();

    if (isApproved && isHalfDay) {
      if (sess.includes("first") || sess.includes("morning") || sess === "1") {
        // 1st half leave approved by HR -> worker joins 2nd half at shift midpoint
        effectiveShiftStartUtc = midpointUtc;
      } else if (sess.includes("second") || sess.includes("afternoon") || sess === "2") {
        // 2nd half leave approved by HR -> worker joins 1st half at shift start
        effectiveShiftStartUtc = shiftStartUtc;
      } else if (checkIn.getTime() >= shiftStartUtc.getTime() + graceMinutes * 60 * 1000 && checkIn.getTime() <= midpointUtc.getTime()) {
        // Generic approved half-day without session label -> afternoon shift window counts on-time if <= midpoint
        effectiveShiftStartUtc = midpointUtc;
      }
    }

    const effParts = this.getZonedParts(effectiveShiftStartUtc, timeZone);
    const effectiveShiftStartTime = `${String(effParts.hour).padStart(2, "0")}:${String(effParts.minute).padStart(2, "0")}`;
    const graceThresholdUtc = new Date(effectiveShiftStartUtc.getTime() + graceMinutes * 60 * 1000);

    const checkMs = checkIn.getTime();
    const startMs = effectiveShiftStartUtc.getTime();
    const graceMs = graceThresholdUtc.getTime();

    const approvedLeaveToday = isApproved && approvedLeave
      ? {
          id: approvedLeave.id,
          halfDay: Boolean(approvedLeave.halfDay),
          halfDaySession: approvedLeave.halfDaySession ?? null,
          days: Number(approvedLeave.days || 0),
        }
      : null;

    if (checkMs <= startMs) {
      return {
        punctualityStatus: "on_time",
        timerColor: "green",
        status: "present",
        lateMinutes: 0,
        graceUsedMinutes: 0,
        graceMinutes,
        effectiveShiftStartTime,
        effectiveShiftStartIso: effectiveShiftStartUtc.toISOString(),
        approvedLeaveToday,
      };
    }

    if (checkMs <= graceMs) {
      return {
        punctualityStatus: "grace_period",
        timerColor: "yellow",
        status: "present",
        lateMinutes: 0,
        graceUsedMinutes: Math.max(1, Math.ceil((checkMs - startMs) / 60000)),
        graceMinutes,
        effectiveShiftStartTime,
        effectiveShiftStartIso: effectiveShiftStartUtc.toISOString(),
        approvedLeaveToday,
      };
    }

    return {
      punctualityStatus: "late",
      timerColor: "red",
      status: "late",
      lateMinutes: Math.max(1, Math.round((checkMs - startMs) / 60000)),
      graceUsedMinutes: graceMinutes,
      graceMinutes,
      effectiveShiftStartTime,
      effectiveShiftStartIso: effectiveShiftStartUtc.toISOString(),
      approvedLeaveToday,
    };
  }

  /**
   * Check if a given month is locked for attendance mutations.
   */
  static async isMonthLocked(tenantId: string, date: Date): Promise<boolean> {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;

    const lock = await rawPrisma.attendanceMonthLock.findUnique({
      where: {
        tenantId_year_month: {
          tenantId,
          year,
          month,
        },
      },
    });

    return !!lock?.isLocked;
  }

  /**
   * Throw MonthLockedError if date falls in a locked month.
   */
  static async assertMonthUnlocked(tenantId: string, date: Date): Promise<void> {
    const locked = await this.isMonthLocked(tenantId, date);
    if (locked) {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth() + 1;
      throw new MonthLockedError(`Attendance for ${month}/${year} is locked. Modifications are prohibited.`);
    }
  }

  /**
   * Lock or unlock an attendance month.
   */
  static async setMonthLock(
    tenantId: string,
    year: number,
    month: number,
    isLocked: boolean,
    userId: string,
    notes?: string
  ) {
    const now = new Date();
    const result = await rawPrisma.$transaction(async (tx) => {
      const lock = await tx.attendanceMonthLock.upsert({
        where: {
          tenantId_year_month: {
            tenantId,
            year,
            month,
          },
        },
        create: {
          tenantId,
          year,
          month,
          isLocked,
          lockedAt: isLocked ? now : now,
          lockedById: userId,
          unlockedAt: isLocked ? null : now,
          unlockedById: isLocked ? null : userId,
          notes,
        },
        update: {
          isLocked,
          lockedAt: isLocked ? now : undefined,
          lockedById: isLocked ? userId : undefined,
          unlockedAt: isLocked ? null : now,
          unlockedById: isLocked ? null : userId,
          notes,
        },
      });

      await AuditService.logAudit(
        {
          tenantId,
          userId,
          action: isLocked ? "ATTENDANCE_MONTH_LOCKED" : "ATTENDANCE_MONTH_UNLOCKED",
          entityType: "AttendanceMonthLock",
          entityId: lock.id,
          afterState: { year, month, isLocked, notes },
        },
        tx
      );

      await OutboxService.createEvent(
        {
          tenantId,
          eventType: isLocked ? "attendance.month_locked" : "attendance.month_unlocked",
          entityType: "AttendanceMonthLock",
          entityId: lock.id,
          actorId: userId,
          payload: { year, month, isLocked, notes },
        },
        tx
      );

      return lock;
    });

    broadcastToTenant(tenantId, isLocked ? "attendance.month_locked" : "attendance.month_unlocked", {
      year,
      month,
      isLocked,
    });

    return result;
  }

  /**
   * Helper to calculate distance in meters between two lat/lng points.
   */
  static calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Resolves the configured timezone for a tenant (fallback to Asia/Kolkata).
   */
  static async resolveTenantTimezone(tenantId: string): Promise<string> {
    try {
      const tenant = await rawPrisma.tenant.findUnique({
        where: { id: tenantId },
        select: { timezone: true },
      });
      if (tenant?.timezone && this.isValidTimezone(tenant.timezone)) {
        return tenant.timezone;
      }
    } catch {
      // Fallback on error
    }
    return "Asia/Kolkata";
  }

  /**
   * Validates if a timezone string is recognized by Intl.DateTimeFormat.
   */
  static isValidTimezone(tz: string): boolean {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Decomposes a Date into calendar parts in the given timezone.
   */
  static getZonedParts(date: Date, timeZone: string) {
    const safeTz = this.isValidTimezone(timeZone) ? timeZone : "Asia/Kolkata";
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value || "0";
    const year = parseInt(getPart("year"), 10);
    const month = parseInt(getPart("month"), 10);
    const day = parseInt(getPart("day"), 10);
    let hour = parseInt(getPart("hour"), 10);
    if (hour === 24) hour = 0;
    const minute = parseInt(getPart("minute"), 10);
    const second = parseInt(getPart("second"), 10);
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { year, month, day, hour, minute, second, dateStr };
  }

  /**
   * Converts local calendar date and time in a specified timezone to a UTC Date.
   */
  static zonedTimeToUtc(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number = 0,
    timeZone: string
  ): Date {
    const safeTz = this.isValidTimezone(timeZone) ? timeZone : "Asia/Kolkata";
    const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(guess);

    const getP = (t: string) => parts.find((p) => p.type === t)?.value || "0";
    let zHour = parseInt(getP("hour"), 10);
    if (zHour === 24) zHour = 0;
    const zDate = new Date(
      Date.UTC(
        parseInt(getP("year"), 10),
        parseInt(getP("month"), 10) - 1,
        parseInt(getP("day"), 10),
        zHour,
        parseInt(getP("minute"), 10),
        parseInt(getP("second"), 10)
      )
    );

    const diff = guess.getTime() - zDate.getTime();
    return new Date(guess.getTime() + diff);
  }

  /**
   * Produces a normalized UTC Date representing the calendar date (@db.Date in Prisma).
   */
  static toPrismaDate(year: number, month: number, day: number): Date {
    return new Date(Date.UTC(year, month - 1, day));
  }

  /**
   * Helper to parse shift definition times and identify overnight status.
   */
  static parseShift(shift?: { id?: string; name?: string; startTime?: string; endTime?: string } | null) {
    const startTime = shift?.startTime || "09:30";
    const endTime = shift?.endTime || "18:30";
    const [shH, shM] = startTime.split(":").map((v) => parseInt(v, 10) || 0);
    const [endH, endM] = endTime.split(":").map((v) => parseInt(v, 10) || 0);
    const startMinutes = shH * 60 + shM;
    const endMinutes = endH * 60 + endM;
    const isOvernight = endMinutes <= startMinutes;

    return {
      id: shift?.id,
      name: shift?.name || "General Shift",
      startTime,
      endTime,
      startMinutes,
      endMinutes,
      isOvernight,
    };
  }

  /**
   * M-P0-11: Detects synthetic dev/sandbox biometric tokens (e.g. `face-baseline:<id>|live`)
   * that must never be accepted as real face verification in production.
   */
  static isSyntheticBiometricToken(token?: string | null): boolean {
    if (!token || typeof token !== "string") return false;
    return /(^|\s)face-baseline:/i.test(token.trim());
  }

  static assertValidBiometricToken(token?: string | null, envOverride?: string): void {
    if (!this.isSyntheticBiometricToken(token)) return;
    const effectiveEnv = (envOverride ?? process.env.NODE_ENV ?? "production").toLowerCase();
    const allowSandbox = effectiveEnv !== "production" && process.env.ALLOW_SYNTHETIC_BIOMETRIC === "true";
    if (!allowSandbox) {
      const err: any = new Error(
        "Synthetic face verification tokens (face-baseline:*) are rejected. Please capture a live camera image."
      );
      err.statusCode = 400;
      err.code = "SYNTHETIC_BIOMETRIC_TOKEN_REJECTED";
      throw err;
    }
  }

  /**
   * M-P0-20: Unified single-source-of-truth helper for today's attendance & punch status
   * shared across `/api/me/dashboard` and `/api/v1/me/attendance/status`.
   */
  static async getTodayStatus(
    tenantId: string,
    employeeId: string,
    options?: { departmentId?: string | null; branchId?: string | null; now?: Date }
  ) {
    const now = options?.now ? new Date(options.now) : new Date();
    const timeZone = await this.resolveTenantTimezone(tenantId).catch(() => "Asia/Kolkata");
    const zoned = this.getZonedParts(now, timeZone);
    const today = this.toPrismaDate(zoned.year, zoned.month, zoned.day);

    const policyConditions: any[] = [{ isDefault: true }];
    if (options?.departmentId) policyConditions.push({ departmentId: options.departmentId });
    if (options?.branchId) policyConditions.push({ branchId: options.branchId });

    let [attendance, roster, fallbackShift, policy, approvedLeave] = await Promise.all([
      rawPrisma.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId,
            date: today,
          },
        },
      }),
      rawPrisma.shiftRoster.findUnique({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId,
            rosterDate: today,
          },
        },
        include: { shift: true },
      }),
      rawPrisma.shiftDefinition.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      rawPrisma.attendancePolicy.findFirst({
        where: {
          tenantId,
          OR: policyConditions,
        },
        orderBy: { isDefault: "asc" },
      }),
      rawPrisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId,
          status: "approved",
          startDate: { lte: today },
          endDate: { gte: today },
        },
        select: { id: true, halfDay: true, halfDaySession: true, days: true, status: true },
      }),
    ]);

    // Overnight shift support: only roll over yesterday's open punch if today is NOT on_leave,
    // has no check-in yet, AND yesterday's check-in is within 18 hours (never revive 26h stale punches!).
    const isTodayOnLeave = String(attendance?.status || "").toLowerCase() === "on_leave";
    if ((!attendance || !attendance.checkIn) && !isTodayOnLeave) {
      const yesterday = new Date(today.getTime() - 86400000);
      const openYesterday = await rawPrisma.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId,
            date: yesterday,
          },
        },
      });
      const MAX_OVERNIGHT_MS = 18 * 60 * 60 * 1000;
      if (
        openYesterday &&
        openYesterday.checkIn &&
        !openYesterday.checkOut &&
        now.getTime() - new Date(openYesterday.checkIn).getTime() <= MAX_OVERNIGHT_MS
      ) {
        attendance = openYesterday;
        const yesterdayRoster = await rawPrisma.shiftRoster.findUnique({
          where: {
            tenantId_employeeId_rosterDate: {
              tenantId,
              employeeId,
              rosterDate: yesterday,
            },
          },
          include: { shift: true },
        });
        if (yesterdayRoster?.shift) {
          roster = yesterdayRoster;
        }
      }
    }

    const activeShiftDef = roster?.shift || fallbackShift || { name: "General Shift", startTime: "09:30", endTime: "18:30" };
    const resolvedActivePolicy = await this.resolveActiveAttendancePolicy(
      tenantId,
      options?.branchId,
      options?.departmentId
    ).catch(() => policy);
    const effectivePolicy = resolvedActivePolicy || policy;
    const graceMinutes = await this.resolveShiftGraceMinutes(
      tenantId,
      (activeShiftDef as any)?.id,
      effectivePolicy?.graceMinutes ?? 15
    );
    const punctuality = attendance?.checkIn
      ? this.evaluateCheckInPunctuality({
          checkIn: new Date(attendance.checkIn),
          shiftDate: attendance.date || today,
          shiftInfo: this.parseShift(activeShiftDef),
          graceMinutes,
          timeZone,
          approvedLeave,
        })
      : null;
    const locations = this.extractPunchLocations(attendance?.notes);

    let elapsedSeconds = 0;
    if (attendance?.checkIn && !attendance?.checkOut) {
      elapsedSeconds = Math.max(0, Math.round((now.getTime() - new Date(attendance.checkIn).getTime()) / 1000));
    } else if (attendance?.hours) {
      elapsedSeconds = Math.round(Number(attendance.hours) * 3600);
    }

    return {
      today,
      timeZone,
      zoned,
      attendance,
      roster,
      activeShiftDef,
      policy,
      approvedLeave,
      punctuality,
      locations,
      isCheckedIn: Boolean(attendance?.checkIn && !attendance?.checkOut),
      checkInTime: attendance?.checkIn || null,
      checkOutTime: attendance?.checkOut || null,
      elapsedSeconds,
      status: attendance?.status || "not_marked",
      punctualityStatus: punctuality?.punctualityStatus ?? "not_checked_in",
      timerColor: punctuality?.timerColor ?? "neutral",
      graceMinutes,
      graceUsedMinutes: punctuality?.graceUsedMinutes ?? 0,
      effectiveShiftStartTime: punctuality?.effectiveShiftStartTime ?? activeShiftDef.startTime ?? "09:30",
      approvedLeaveToday:
        punctuality?.approvedLeaveToday ??
        (approvedLeave
          ? {
              id: approvedLeave.id,
              halfDay: Boolean(approvedLeave.halfDay),
              halfDaySession: approvedLeave.halfDaySession ?? null,
              days: Number(approvedLeave.days || 0),
            }
          : null),
      checkInLocation: locations.checkInLocation,
      checkOutLocation: locations.checkOutLocation,
      shift: roster?.shift || fallbackShift || { name: "General Shift", startTime: "09:30", endTime: "18:30" },
    };
  }

  /**
   * P4-HR04-002: Resolve active attendance policy for an employee, skipping policies marked
   * `status: "inactive"` in `policy_meta` settings.
   */
  static async resolveActiveAttendancePolicy(
    tenantId: string,
    branchId?: string | null,
    departmentId?: string | null
  ) {
    const policyConditions: any[] = [{ isDefault: true }];
    if (departmentId) policyConditions.push({ departmentId });
    if (branchId) policyConditions.push({ branchId });

    const [candidates, metaRows] = await Promise.all([
      typeof (rawPrisma.attendancePolicy as any)?.findMany === "function"
        ? rawPrisma.attendancePolicy.findMany({
            where: { tenantId, OR: policyConditions },
            orderBy: { isDefault: "asc" },
          })
        : typeof (rawPrisma.attendancePolicy as any)?.findFirst === "function"
        ? rawPrisma.attendancePolicy
            .findFirst({ where: { tenantId, isDefault: true } })
            .then((p: any) => (p ? [p] : []))
        : Promise.resolve([]),
      rawPrisma.setting
        ?.findMany?.({
          where: { scope: "TENANT", scopeId: tenantId, group: "policy_meta" },
          select: { key: true, valueJson: true },
        })
        .catch(() => []) ?? Promise.resolve([]),
    ]);

    const inactiveIds = new Set<string>();
    for (const m of metaRows || []) {
      const v = m.valueJson as any;
      if (v && String(v.status || "").toLowerCase() === "inactive") {
        inactiveIds.add(String(m.key || "").replace(/^policy_meta:/, ""));
      }
    }

    const active = candidates.filter((p) => !inactiveIds.has(p.id));
    if (active.length === 0) return null;

    return (
      active.find((p) => branchId && departmentId && p.branchId === branchId && p.departmentId === departmentId) ||
      active.find((p) => branchId && p.branchId === branchId && !p.departmentId) ||
      active.find((p) => departmentId && p.departmentId === departmentId && !p.branchId) ||
      active.find((p) => p.isDefault) ||
      active[0]
    );
  }

  /**
   * P4-HR04-002: Resolve shift-specific gracePeriodMinutes from `shift_meta`, falling back to policy grace.
   */
  static async resolveShiftGraceMinutes(
    tenantId: string,
    shiftId: string | null | undefined,
    fallbackGraceMinutes: number
  ): Promise<number> {
    if (!shiftId) return fallbackGraceMinutes;
    try {
      const meta = await rawPrisma.setting?.findFirst?.({
        where: { scope: "TENANT", scopeId: tenantId, group: "shift_meta", key: `shift_meta:${shiftId}` },
        select: { valueJson: true },
      });
      const rawGrace = (meta?.valueJson as any)?.gracePeriodMinutes;
      if (rawGrace !== undefined && rawGrace !== null && rawGrace !== "") {
        const num = Number(rawGrace);
        if (Number.isFinite(num) && num >= 0) return num;
      }
    } catch {
      // Fallback to policy grace
    }
    return fallbackGraceMinutes;
  }

  /**
   * Authoritative server punch (check-in / check-out).
   */
  static async recordPunch(tenantId: string, employeeId: string, options: PunchOptions) {
    // M-P0-11: Reject synthetic face-baseline:* verification tokens
    this.assertValidBiometricToken(options.verificationToken);
    this.assertValidBiometricToken(options.selfiePhotoUrl);
    this.assertValidBiometricToken(options.notes);

    const now = options.timestamp ? new Date(options.timestamp) : new Date();
    if (Number.isNaN(now.getTime())) {
      const err: any = new Error("Invalid punch timestamp.");
      err.statusCode = 400;
      err.code = "INVALID_TIMESTAMP";
      throw err;
    }

    // 1. Resolve Tenant Timezone and local calendar date
    const timeZone = await this.resolveTenantTimezone(tenantId);
    const zoned = this.getZonedParts(now, timeZone);
    const today = this.toPrismaDate(zoned.year, zoned.month, zoned.day);

    // 2. Assert month is not locked for today
    await this.assertMonthUnlocked(tenantId, today);

    // 3. Fetch Employee with Status, Branch & Department for policy resolution
    const employee = await rawPrisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        tenantId: true,
        status: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        branchId: true,
        departmentId: true,
        branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } },
      },
    });

    if (!employee || employee.tenantId !== tenantId) {
      const err: any = new Error("Employee not found in tenant");
      err.statusCode = 404;
      err.code = "EMPLOYEE_NOT_FOUND";
      throw err;
    }

    // P4-HR02-007: Block terminated / inactive / resigned employees from punching
    const empStatus = String(employee.status || "active").toLowerCase().trim();
    if (empStatus !== "active") {
      const err: any = new Error(
        `Forbidden: Employee status is '${empStatus}'. Inactive, resigned, or terminated employees cannot record attendance punches.`
      );
      err.statusCode = 403;
      err.code = "EMPLOYEE_INACTIVE";
      throw err;
    }

    // 4. Resolve applicable ACTIVE attendance policy (skips inactive policies)
    const policy = await this.resolveActiveAttendancePolicy(
      tenantId,
      employee.branchId,
      employee.departmentId
    );

    const graceMinutes = policy?.graceMinutes ?? 15;
    const halfDayHours = Number(policy?.halfDayHours ?? 4.0);
    const fullDayHours = Number(policy?.fullDayHours ?? 8.0);
    const isOvertimeAllowed = policy?.isOvertimeAllowed ?? true;
    const minOvertimeMinutes = policy?.minOvertimeMinutes ?? 60;

    // 5. Evaluate Geo-Fence & Build Google Maps log note if coordinates provided (GAP-DB-API-003)
    let geoFenceNote = "";
    let locationLogNote = "";
    let isGeoValid = true;
    let computedGeoDist: number | null = null;
    let computedAllowedRadius: number | null = null;
    const branchHasGeofence = employee.branch?.latitude != null && employee.branch?.longitude != null;
    const hasCoords =
      options.latitude !== undefined &&
      options.longitude !== undefined &&
      Number.isFinite(Number(options.latitude)) &&
      Number.isFinite(Number(options.longitude));
    if (hasCoords) {
      const lat = Number(options.latitude);
      const lng = Number(options.longitude);
      locationLogNote = this.buildLocationLogNote(options.type === "check_out" ? "OUT" : "IN", lat, lng);
      // Dynamic branch geofencing: only evaluate perimeter when branch coordinates are explicitly configured
      // (M-P0-11: never silently fall back to hardcoded Mumbai coordinates)
      if (branchHasGeofence) {
        const officeLat = Number(employee.branch!.latitude);
        const officeLng = Number(employee.branch!.longitude);
        const allowedRadiusMeters = employee.branch?.geofenceRadius ?? 500;
        const dist = this.calculateDistanceMeters(lat, lng, officeLat, officeLng);
        computedGeoDist = dist;
        computedAllowedRadius = allowedRadiusMeters;
        const branchLabel = employee.branch?.name ? ` (${employee.branch.name})` : "";
        if (dist > allowedRadiusMeters) {
          isGeoValid = false;
          geoFenceNote = `[Geo-Warning: ${Math.round(dist)}m from perimeter (${allowedRadiusMeters}m allowed)${branchLabel}]`;
        } else {
          geoFenceNote = `[Geo-Verified: ${Math.round(dist)}m${branchLabel}]`;
        }
      }
    }

    // P4-HR02-002 / FIX-054: Policy-driven runtime Geofence / IP / QR enforcement using real Prisma models
    const policyFlags = policy as any;
    const needsPolicyEval = Boolean(
      policyFlags &&
        (policyFlags.geofenceRequired || policyFlags.ipRestrictionRequired || policyFlags.qrRequired)
    );
    if (needsPolicyEval) {
      const allowedIps: string[] = [];
      let activeQrGroups: ActiveQrCodeGroup[] = [];
      if (policyFlags.ipRestrictionRequired) {
        const ipRows = await rawPrisma.attendanceIpGroup
          .findMany({
            where: { tenantId, isActive: true },
            select: { ipRangesJson: true },
          })
          .catch(() => []);
        for (const r of ipRows || []) {
          const ranges = r.ipRangesJson as any;
          if (Array.isArray(ranges)) {
            allowedIps.push(...ranges.map((v) => String(v).trim()).filter(Boolean));
          } else if (typeof ranges === "string") {
            allowedIps.push(
              ...ranges
                .split(/[\s,;]+/)
                .map((v) => v.trim())
                .filter(Boolean)
            );
          }
        }
      }
      if (policyFlags.qrRequired) {
        const qrRows = await rawPrisma.qrCodeGroup
          .findMany({
            where: { tenantId, isActive: true },
            select: { code: true, mode: true, secretSeed: true, rotationIntervalSec: true },
          })
          .catch(() => []);
        activeQrGroups = (qrRows || []).map((q) => ({
          code: q.code,
          mode: q.mode,
          secretSeed: q.secretSeed,
          rotationIntervalSec: q.rotationIntervalSec,
        }));
      }

      const enforcement = evaluateAttendancePolicyEnforcement({
        policy: policyFlags,
        isGeoValid,
        hasCoords,
        branchHasGeofence,
        geoDistanceMeters: computedGeoDist,
        allowedRadiusMeters: computedAllowedRadius,
        clientIp: options.ipAddress || null,
        allowedIps,
        qrToken: options.qrToken || null,
        qrGroups: activeQrGroups,
        expectedQrSecret: activeQrGroups[0]?.secretSeed || null,
        nowMs: now.getTime(),
      });

      if (enforcement.violations.length > 0) {
        geoFenceNote = `${geoFenceNote}${enforcement.noteSuffix}`.trim();
        await AuditService.logMutation({
          tenantId,
          actorId: employeeId,
          action: enforcement.allowed ? "ATTENDANCE_POLICY_WARN" : "ATTENDANCE_POLICY_BLOCKED",
          entityType: "Attendance",
          entityId: employeeId,
          newState: {
            punchType: options.type,
            mode: enforcement.mode,
            violations: enforcement.violations,
          },
        }).catch(() => {});

        if (!enforcement.allowed) {
          const primary = enforcement.violations[0];
          const err: any = new Error(primary.message);
          err.statusCode = 403;
          err.code = primary.code;
          err.violations = enforcement.violations;
          throw err;
        }
      }
    }

    if (options.type === "check_out") {
      let existing = await rawPrisma.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId,
            date: today,
          },
        },
      });

      // M-P0-20: Reject duplicate check-out when today's shift is already checked out
      if (existing && existing.checkIn && existing.checkOut) {
        const err: any = new Error("Already checked out for today.");
        err.statusCode = 400;
        err.code = "ALREADY_CHECKED_OUT";
        throw err;
      }

      // P4-HR02-008: Midnight Rollover Support with strict 18h cap (matching getTodayStatus)
      const MAX_OVERNIGHT_MS = 18 * 60 * 60 * 1000;
      if (!existing || !existing.checkIn) {
        const yesterday = new Date(today.getTime() - 86400000);
        const openYesterday = await rawPrisma.attendance.findUnique({
          where: {
            tenantId_employeeId_date: {
              tenantId,
              employeeId,
              date: yesterday,
            },
          },
        });
        if (openYesterday && openYesterday.checkIn && !openYesterday.checkOut) {
          const overnightElapsedMs = now.getTime() - new Date(openYesterday.checkIn).getTime();
          if (overnightElapsedMs > 0 && overnightElapsedMs <= MAX_OVERNIGHT_MS) {
            existing = openYesterday;
          }
        }
      }

      if (!existing || !existing.checkIn) {
        const err: any = new Error("No check-in recorded for today to check out from.");
        err.statusCode = 400;
        err.code = "NOT_CHECKED_IN";
        throw err;
      }
      if (existing.checkOut) {
        const err: any = new Error("Already checked out for today.");
        err.statusCode = 400;
        err.code = "ALREADY_CHECKED_OUT";
        throw err;
      }

      // Resolve shift for the shift date and enforce month lock on effective shiftDate (month-boundary rollover guard)
      const shiftDate = existing.date;
      if (shiftDate.getTime() !== today.getTime()) {
        await this.assertMonthUnlocked(tenantId, shiftDate);
      }
      const sYear = shiftDate.getUTCFullYear();
      const sMonth = shiftDate.getUTCMonth() + 1;
      const sDay = shiftDate.getUTCDate();

      const roster = await rawPrisma.shiftRoster.findUnique({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId,
            rosterDate: shiftDate,
          },
        },
        include: { shift: true },
      });

      let shiftDef = roster?.shift;
      if (!shiftDef && existing.shiftId) {
        shiftDef = await rawPrisma.shiftDefinition.findUnique({
          where: { id: existing.shiftId },
        });
      }
      if (!shiftDef && typeof (rawPrisma.shiftRoster as any)?.findFirst === "function") {
        const recentRoster = await rawPrisma.shiftRoster.findFirst({
          where: { tenantId, employeeId },
          orderBy: { rosterDate: "desc" },
          include: { shift: true },
        });
        if (recentRoster?.shift) {
          shiftDef = recentRoster.shift;
        }
      }
      if (!shiftDef) {
        shiftDef = await rawPrisma.shiftDefinition.findFirst({
          where: { tenantId },
          orderBy: { createdAt: "asc" },
        });
      }

      const shiftInfo = this.parseShift(shiftDef);
      const effectiveGraceMinutes = await this.resolveShiftGraceMinutes(
        tenantId,
        shiftDef?.id,
        graceMinutes
      );

      // P4-HR02-008: Reject negative or zero work duration
      const diffMs = now.getTime() - existing.checkIn.getTime();
      if (diffMs <= 0) {
        const err: any = new Error("Check-out time must be strictly after check-in time.");
        err.statusCode = 400;
        err.code = "INVALID_CHECKOUT_TIME";
        throw err;
      }
      const totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

      const approvedLeave = await rawPrisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId,
          status: "approved",
          startDate: { lte: shiftDate },
          endDate: { gte: shiftDate },
        },
        select: { id: true, halfDay: true, halfDaySession: true, days: true, status: true },
      });

      const isHalfDayApproved = Boolean(
        approvedLeave && (approvedLeave.halfDay || Number(approvedLeave.days || 0) === 0.5)
      );
      const sessOut = String(approvedLeave?.halfDaySession || "").toLowerCase();
      const isSecondHalfOff = isHalfDayApproved && (sessOut.includes("second") || sessOut.includes("afternoon") || sessOut === "2");

      // P4-HR02-008: Align fullDay/halfDay/absent thresholds with processDailyAttendance
      const wasLate =
        existing.status === "late" ||
        Boolean(existing.lateMinutes && existing.lateMinutes > effectiveGraceMinutes);
      let newStatus: AttendanceStatus;
      if (isHalfDayApproved) {
        if (totalHours >= halfDayHours) {
          newStatus = wasLate ? "late" : "present";
        } else if (totalHours >= halfDayHours / 2) {
          newStatus = "half_day";
        } else {
          newStatus = "absent";
        }
      } else {
        if (totalHours >= fullDayHours) {
          newStatus = wasLate ? "late" : "present";
        } else if (totalHours >= halfDayHours) {
          newStatus = "half_day";
        } else {
          newStatus = "absent";
        }
      }

      // P4-HR02-008: Respect both AttendancePolicy.isOvertimeAllowed AND ShiftDefinition.isOvertimeEligible
      let overtimeMinutes = 0;
      const shiftAllowsOvertime = shiftDef ? shiftDef.isOvertimeEligible !== false : true;
      if (isOvertimeAllowed && shiftAllowsOvertime && totalHours > fullDayHours) {
        const extraHours = totalHours - fullDayHours;
        const extraMinutes = Math.round(extraHours * 60);
        if (extraMinutes >= minOvertimeMinutes) {
          overtimeMinutes = extraMinutes;
        }
      }

      let earlyOutMinutes = 0;
      if (shiftInfo.endTime) {
        const [endH, endM] = shiftInfo.endTime.split(":").map(Number);
        const [stH, stM] = (shiftInfo.startTime || "09:30").split(":").map(Number);
        const shiftStartUtc = this.zonedTimeToUtc(sYear, sMonth, sDay, stH, stM, 0, timeZone);
        let shiftEndUtc: Date;
        if (shiftInfo.isOvernight) {
          const nextDay = new Date(Date.UTC(sYear, sMonth - 1, sDay + 1));
          shiftEndUtc = this.zonedTimeToUtc(
            nextDay.getUTCFullYear(),
            nextDay.getUTCMonth() + 1,
            nextDay.getUTCDate(),
            endH,
            endM,
            0,
            timeZone
          );
        } else {
          shiftEndUtc = this.zonedTimeToUtc(sYear, sMonth, sDay, endH, endM, 0, timeZone);
        }

        const expectedEndUtc = isSecondHalfOff
          ? new Date(shiftStartUtc.getTime() + Math.round(Math.max(2 * 3600 * 1000, shiftEndUtc.getTime() - shiftStartUtc.getTime()) / 2))
          : shiftEndUtc;

        if (now.getTime() < expectedEndUtc.getTime()) {
          earlyOutMinutes = Math.round((expectedEndUtc.getTime() - now.getTime()) / (60 * 1000));
        }
      }

      const combinedNotes = [existing.notes, locationLogNote, geoFenceNote, options.notes].filter(Boolean).join(" | ");

      // P4-HR02-008: Atomic checkOut: null claim inside transaction prevents concurrent double check-out race
      const updated = await rawPrisma.$transaction(async (tx) => {
        const claimed = await tx.attendance.updateMany({
          where: { id: existing!.id, tenantId, checkOut: null },
          data: {
            checkOut: now,
            hours: totalHours,
            status: newStatus,
            earlyOutMinutes: earlyOutMinutes || null,
            overtimeMinutes: overtimeMinutes || null,
            notes: combinedNotes || null,
            checkOutIp: options.ipAddress || null,
          },
        });

        if (claimed.count === 0) {
          const err: any = new Error("Already checked out for today.");
          err.statusCode = 400;
          err.code = "ALREADY_CHECKED_OUT";
          throw err;
        }

        const record = await tx.attendance.findUniqueOrThrow({
          where: { id: existing!.id },
        });

        await OutboxService.createEvent(
          {
            tenantId,
            eventType: "attendance.checked_out",
            entityType: "Attendance",
            entityId: record.id,
            actorId: employeeId,
            payload: {
              employeeId,
              date: shiftDate.toISOString(),
              checkOut: now.toISOString(),
              hours: totalHours,
              status: newStatus,
            },
          },
          tx
        );

        return record;
      });

      broadcastToTenant(tenantId, "attendance.checked_out", {
        employeeId,
        employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
        hours: totalHours,
        status: newStatus,
        checkOut: now.toISOString(),
      });

      return {
        record: updated,
        action: "check_out",
        isGeoValid,
        geoDistanceMeters: computedGeoDist,
        checkOutLocation: hasCoords
          ? {
              latitude: Number(options.latitude),
              longitude: Number(options.longitude),
              googleMapsUrl: `https://www.google.com/maps?q=${Number(options.latitude).toFixed(6)},${Number(options.longitude).toFixed(6)}`,
            }
          : null,
      };
    }

    // CHECK-IN
    // Determine target shift date: support late arrivals on overnight shifts
    const yesterday = new Date(today.getTime() - 86400000);
    let targetDate = today;

    let roster = await rawPrisma.shiftRoster.findUnique({
      where: {
        tenantId_employeeId_rosterDate: {
          tenantId,
          employeeId,
          rosterDate: today,
        },
      },
      include: { shift: true },
    });

    // Overnight shift rollover detection for late clock-ins:
    // If the local hour is in early morning (e.g. before 12:00 PM),
    // and yesterday had an overnight shift assigned with NO check-in,
    // and today doesn't already have an assigned morning shift starting now,
    // this punch belongs to yesterday's overnight shift!
    if (zoned.hour < 12) {
      const yesterdayRoster = await rawPrisma.shiftRoster.findUnique({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId,
            rosterDate: yesterday,
          },
        },
        include: { shift: true },
      });
      if (yesterdayRoster?.shift) {
        const yShift = this.parseShift(yesterdayRoster.shift);
        if (yShift.isOvernight) {
          const existingYesterday = await rawPrisma.attendance.findUnique({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId,
                date: yesterday,
              },
            },
          });
          const existingToday = await rawPrisma.attendance.findUnique({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId,
                date: today,
              },
            },
          });

          if ((!existingYesterday || !existingYesterday.checkIn) && (!existingToday || !existingToday.checkIn)) {
            const todayShift = roster?.shift ? this.parseShift(roster.shift) : null;
            if (!todayShift || todayShift.startMinutes > (zoned.hour * 60 + zoned.minute)) {
              targetDate = yesterday;
              roster = yesterdayRoster;
            }
          }
        }
      }
    }

    // P4-HR02-008: Enforce month-lock on effective targetDate when overnight rollover shifts date to yesterday
    if (targetDate.getTime() !== today.getTime()) {
      await this.assertMonthUnlocked(tenantId, targetDate);
    }

    const existing = await rawPrisma.attendance.findUnique({
      where: {
        tenantId_employeeId_date: {
          tenantId,
          employeeId,
          date: targetDate,
        },
      },
    });

    if (existing && existing.checkIn) {
      const err: any = new Error("Already checked in for today.");
      err.statusCode = 400;
      err.code = "ALREADY_CHECKED_IN";
      throw err;
    }

    // Resolve shift definition
    let shiftDef = roster?.shift;
    if (!shiftDef) {
      shiftDef = await rawPrisma.shiftDefinition.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      });
    }

    const approvedLeave = await rawPrisma.leaveRequest.findFirst({
      where: {
        tenantId,
        employeeId,
        status: "approved",
        startDate: { lte: targetDate },
        endDate: { gte: targetDate },
      },
      select: { id: true, halfDay: true, halfDaySession: true, days: true, status: true },
    });

    const shiftInfo = this.parseShift(shiftDef);
    const effectiveGraceMinutes = await this.resolveShiftGraceMinutes(
      tenantId,
      shiftDef?.id,
      graceMinutes
    );

    const punctuality = this.evaluateCheckInPunctuality({
      checkIn: now,
      shiftDate: targetDate,
      shiftInfo,
      graceMinutes: effectiveGraceMinutes,
      timeZone,
      approvedLeave,
    });

    const status: AttendanceStatus = punctuality.status;
    const lateMinutes = punctuality.lateMinutes;
    const fmtHm = (mins: number) => {
      const m = Math.max(0, Math.round(mins || 0));
      return `${String(Math.floor(m / 60)).padStart(2, "0")}h : ${String(m % 60).padStart(2, "0")}m`;
    };
    let punctualityNote = "";
    if (punctuality.punctualityStatus === "late") {
      punctualityNote = `Late by ${fmtHm(lateMinutes)}`;
    } else if (punctuality.punctualityStatus === "grace_period") {
      punctualityNote = `Grace Period (${fmtHm(punctuality.graceUsedMinutes)} / ${fmtHm(effectiveGraceMinutes)})`;
    }
    if (approvedLeave?.halfDay) {
      punctualityNote = [punctualityNote, "Approved Half-Day Leave"].filter(Boolean).join(" | ");
    }

    const combinedNotes = [
      punctualityNote,
      locationLogNote,
      geoFenceNote,
      options.notes,
      options.deviceId ? `Device: ${options.deviceId}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    // P4-HR02-008: Atomic duplicate check-in guard inside transaction
    const created = await rawPrisma.$transaction(async (tx) => {
      const current = await tx.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId,
            date: targetDate,
          },
        },
      });
      if (current?.checkIn) {
        const err: any = new Error("Already checked in for today.");
        err.statusCode = 400;
        err.code = "ALREADY_CHECKED_IN";
        throw err;
      }

      let record: any;
      if (!current) {
        record = await tx.attendance.create({
          data: {
            tenantId,
            employeeId,
            date: targetDate,
            checkIn: now,
            status,
            lateMinutes: lateMinutes || null,
            shiftId: shiftInfo.id || null,
            policyId: policy?.id || null,
            source: options.source || "WEB",
            notes: combinedNotes || null,
            checkInIp: options.ipAddress || null,
          },
        });
      } else {
        const claimed = await tx.attendance.updateMany({
          where: { id: current.id, tenantId, checkIn: null },
          data: {
            checkIn: now,
            status,
            lateMinutes: lateMinutes || null,
            shiftId: shiftInfo.id || undefined,
            policyId: policy?.id || undefined,
            source: options.source || undefined,
            notes: combinedNotes || undefined,
            checkInIp: options.ipAddress || undefined,
          },
        });
        if (claimed.count === 0) {
          const err: any = new Error("Already checked in for today.");
          err.statusCode = 400;
          err.code = "ALREADY_CHECKED_IN";
          throw err;
        }
        record = await tx.attendance.findUniqueOrThrow({ where: { id: current.id } });
      }

      await OutboxService.createEvent(
        {
          tenantId,
          eventType: "attendance.checked_in",
          entityType: "Attendance",
          entityId: record.id,
          actorId: employeeId,
          payload: {
            employeeId,
            date: targetDate.toISOString(),
            checkIn: now.toISOString(),
            status,
            lateMinutes,
          },
        },
        tx
      );

      return record;
    });

    broadcastToTenant(tenantId, "attendance.checked_in", {
      employeeId,
      employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
      status,
      checkIn: now.toISOString(),
    });

    return {
      record: created,
      action: "check_in",
      isGeoValid,
      geoDistanceMeters: computedGeoDist,
      punctuality,
      checkInLocation: hasCoords
        ? {
            latitude: Number(options.latitude),
            longitude: Number(options.longitude),
            googleMapsUrl: `https://www.google.com/maps?q=${Number(options.latitude).toFixed(6)},${Number(options.longitude).toFixed(6)}`,
          }
        : null,
    };
  }

  /**
   * Manual record creation / adjustment with required reason, leave-conflict guard,
   * time/hours validation, and MonthLock enforcement.
   */
  static async adjustAttendance(
    tenantId: string,
    data: {
      employeeId: string;
      date: string | Date;
      checkIn?: string | Date | null;
      checkOut?: string | Date | null;
      status?: AttendanceStatus;
      hours?: number | null;
      notes: string;
      allowLeaveOverride?: boolean;
    },
    actorId: string
  ) {
    const targetDate = new Date(data.date);
    if (Number.isNaN(targetDate.getTime())) {
      const err: any = new Error("Invalid attendance date.");
      err.statusCode = 400;
      err.code = "INVALID_DATE";
      throw err;
    }
    targetDate.setUTCHours(0, 0, 0, 0);

    await this.assertMonthUnlocked(tenantId, targetDate);

    // Validate employee belongs to tenant
    const emp = await rawPrisma.employee.findFirst({
      where: { id: data.employeeId, tenantId },
      select: { id: true },
    });
    if (!emp) {
      const err: any = new Error("Employee not found in this workspace.");
      err.statusCode = 404;
      err.code = "EMPLOYEE_NOT_FOUND";
      throw err;
    }

    const parsedIn = data.checkIn ? new Date(data.checkIn) : null;
    const parsedOut = data.checkOut ? new Date(data.checkOut) : null;
    if (parsedIn && Number.isNaN(parsedIn.getTime())) {
      const err: any = new Error("Invalid checkIn timestamp.");
      err.statusCode = 400;
      throw err;
    }
    if (parsedOut && Number.isNaN(parsedOut.getTime())) {
      const err: any = new Error("Invalid checkOut timestamp.");
      err.statusCode = 400;
      throw err;
    }
    if (parsedIn && parsedOut && parsedOut.getTime() <= parsedIn.getTime()) {
      const err: any = new Error("checkOut time must be strictly after checkIn time.");
      err.statusCode = 400;
      err.code = "INVALID_TIME_RANGE";
      throw err;
    }

    let safeHours: number | null | undefined = undefined;
    if (data.hours !== undefined && data.hours !== null) {
      const h = Number(data.hours);
      if (!Number.isFinite(h) || h < 0 || h > 24) {
        const err: any = new Error("hours must be a valid number between 0 and 24.");
        err.statusCode = 400;
        err.code = "INVALID_HOURS";
        throw err;
      }
      safeHours = Math.round(h * 100) / 100;
    } else if (parsedIn && parsedOut) {
      safeHours = Math.round(((parsedOut.getTime() - parsedIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;
    }

    const record = await rawPrisma.$transaction(async (tx) => {
      const existing = await tx.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId: data.employeeId,
            date: targetDate,
          },
        },
      });

      const requestedStatus = data.status || existing?.status || "present";

      // P4-HR02-010: Block silently overwriting approved full-day on_leave records
      if (!data.allowLeaveOverride && requestedStatus !== "on_leave") {
        const approvedFullLeave = await tx.leaveRequest.findFirst({
          where: {
            tenantId,
            employeeId: data.employeeId,
            status: "approved",
            halfDay: false,
            startDate: { lte: targetDate },
            endDate: { gte: targetDate },
          },
          select: { id: true },
        });
        if (existing?.status === "on_leave" || approvedFullLeave) {
          const err: any = new Error(
            "Cannot overwrite an approved leave day. Cancel or reverse the approved leave request first, or pass explicit override."
          );
          err.statusCode = 409;
          err.code = "APPROVED_LEAVE_CONFLICT";
          throw err;
        }
      }

      const updated = await tx.attendance.upsert({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId: data.employeeId,
            date: targetDate,
          },
        },
        create: {
          tenantId,
          employeeId: data.employeeId,
          date: targetDate,
          checkIn: parsedIn,
          checkOut: parsedOut,
          status: requestedStatus,
          hours: safeHours ?? null,
          notes: data.notes,
          source: "MANUAL",
        },
        update: {
          checkIn: parsedIn ?? undefined,
          checkOut: parsedOut ?? undefined,
          status: data.status || undefined,
          hours: safeHours !== undefined ? safeHours : undefined,
          notes: data.notes,
          source: "MANUAL",
        },
      });

      await AuditService.logAudit(
        {
          tenantId,
          userId: actorId,
          action: "ATTENDANCE_MANUAL_ADJUSTMENT",
          entityType: "Attendance",
          entityId: updated.id,
          beforeState: existing,
          afterState: updated,
        },
        tx
      );

      await OutboxService.createEvent(
        {
          tenantId,
          eventType: "attendance.updated",
          entityType: "Attendance",
          entityId: updated.id,
          actorId,
          payload: { employeeId: data.employeeId, date: targetDate.toISOString() },
        },
        tx
      );

      return updated;
    });

    broadcastToTenant(tenantId, "attendance.updated", {
      employeeId: data.employeeId,
      date: targetDate.toISOString(),
    });

    return record;
  }

  /**
   * P4-HR02-010: Enforce AttendancePolicy.regularizationDays (max lookback days)
   * and AttendancePolicy.regularizationLimit (max requests per calendar month).
   */
  static async assertRegularizationPolicyLimits(
    tenantId: string,
    employeeId: string,
    attendanceDate: Date,
    options?: { skipForHrAdmin?: boolean }
  ): Promise<void> {
    if (options?.skipForHrAdmin) return;
    const emp = await rawPrisma.employee.findFirst({
      where: { id: employeeId, tenantId },
      select: { branchId: true, departmentId: true },
    });
    const policy = await this.resolveActiveAttendancePolicy(tenantId, emp?.branchId, emp?.departmentId).catch(() => null);
    if (!policy) return;

    const maxDays = Number((policy as any).regularizationDays ?? 0);
    if (maxDays > 0) {
      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const targetUtc = new Date(
        Date.UTC(attendanceDate.getUTCFullYear(), attendanceDate.getUTCMonth(), attendanceDate.getUTCDate())
      );
      const diffDays = Math.floor((todayUtc.getTime() - targetUtc.getTime()) / 86_400_000);
      if (diffDays > maxDays) {
        const err: any = new Error(
          `Regularization window expired: requests must be submitted within ${maxDays} day(s) of the attendance date.`
        );
        err.statusCode = 400;
        err.code = "REGULARIZATION_WINDOW_EXCEEDED";
        throw err;
      }
    }

    const monthlyLimit = Number((policy as any).regularizationLimit ?? 0);
    if (monthlyLimit > 0) {
      const y = attendanceDate.getUTCFullYear();
      const m = attendanceDate.getUTCMonth();
      const monthStart = new Date(Date.UTC(y, m, 1));
      const monthEnd = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      const usedCount = await rawPrisma.attendanceRegularization.count({
        where: {
          tenantId,
          employeeId,
          attendanceDate: { gte: monthStart, lte: monthEnd },
          status: { in: ["PENDING", "APPROVED"] },
        },
      });
      if (usedCount >= monthlyLimit) {
        const err: any = new Error(
          `Monthly regularization limit reached (${usedCount}/${monthlyLimit} requests for this month).`
        );
        err.statusCode = 400;
        err.code = "REGULARIZATION_LIMIT_EXCEEDED";
        throw err;
      }
    }
  }

  /**
   * Authoritative Attendance Regularization Decision with Month-Lock, Leave-Conflict Guard,
   * Real Hours Recalculation, Stale Metric Clearing, and Segregation of Duties.
   */
  static async decideRegularization(
    tenantId: string,
    requestId: string,
    action: "approve" | "reject",
    reviewerEmployeeId: string,
    reviewerUserId: string,
    reviewerRoles: string[] = [],
    comments?: string,
    options?: { tx?: any; suppressNotifications?: boolean; allowLeaveOverride?: boolean }
  ) {
    const db = options?.tx || rawPrisma || prisma;

    const reg = await db.attendanceRegularization.findUnique({
      where: { id: requestId },
      include: { employee: true },
    });

    if (!reg || reg.tenantId !== tenantId) {
      const err: any = new Error("Regularization request not found.");
      err.statusCode = 404;
      err.code = "NOT_FOUND";
      throw err;
    }

    if (reg.status !== "PENDING") {
      const err: any = new Error(`Regularization request has already been ${reg.status.toLowerCase()}.`);
      err.statusCode = 409;
      err.code = "ALREADY_DECIDED";
      throw err;
    }

    // Segregation of duties: Employee cannot approve their own regularization
    if (
      (reviewerEmployeeId && reg.employeeId === reviewerEmployeeId) ||
      (reg.employee?.userId && reg.employee.userId === reviewerUserId)
    ) {
      const err: any = new Error("Segregation of duties violation: You cannot approve your own regularization request.");
      err.statusCode = 403;
      err.code = "SELF_APPROVAL_FORBIDDEN";
      throw err;
    }

    const elevatedRoles = new Set([
      "hr_admin",
      "hr_manager",
      "hr",
      "super_admin",
      "tenant_admin",
      "workspace_admin",
      "company_admin",
      "admin",
      "owner",
    ]);
    const isHrAdmin = reviewerRoles.some((r) => elevatedRoles.has(String(r || "").toLowerCase().trim()));
    const isReportingManager = Boolean(reviewerEmployeeId && reg.employee?.managerId === reviewerEmployeeId);

    // Check delegation
    let isDelegate = false;
    if (reg.employee?.managerId && reviewerEmployeeId) {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const delegation = await db.approvalDelegation.findFirst({
        where: {
          tenantId,
          managerId: reg.employee.managerId,
          delegateId: reviewerEmployeeId,
          status: "ACTIVE",
          startDate: { lte: today },
          endDate: { gte: today },
        },
      });
      if (delegation) isDelegate = true;
    }

    if (!isReportingManager && !isHrAdmin && !isDelegate) {
      const err: any = new Error("Forbidden: You are not authorized to approve this regularization request.");
      err.statusCode = 403;
      err.code = "FORBIDDEN";
      throw err;
    }

    if (action === "reject" && (!comments || !comments.trim())) {
      const err: any = new Error("A clear rejection reason is required when rejecting a regularization request.");
      err.statusCode = 400;
      err.code = "REJECTION_REASON_REQUIRED";
      throw err;
    }

    const newStatus = action === "approve" ? "APPROVED" : "REJECTED";

    // Validate proposed times when approving
    if (newStatus === "APPROVED" && reg.proposedIn && reg.proposedOut) {
      if (new Date(reg.proposedOut).getTime() <= new Date(reg.proposedIn).getTime()) {
        const err: any = new Error("Regularization proposedOut must be strictly after proposedIn.");
        err.statusCode = 400;
        err.code = "INVALID_TIME_RANGE";
        throw err;
      }
    }

    // Enforce Month Lock Verification on manager regularization approvals
    if (newStatus === "APPROVED") {
      await this.assertMonthUnlocked(reg.tenantId, reg.attendanceDate);
    }

    const executeDecision = async (tx: any) => {
      // P4-HR02-010: Guard against overwriting approved full-day leaves before claiming regularization
      const existingAtt = await tx.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId: reg.tenantId,
            employeeId: reg.employeeId,
            date: reg.attendanceDate,
          },
        },
      });

      if (newStatus === "APPROVED" && !options?.allowLeaveOverride) {
        const approvedFullLeave = await tx.leaveRequest.findFirst({
          where: {
            tenantId: reg.tenantId,
            employeeId: reg.employeeId,
            status: "approved",
            halfDay: false,
            startDate: { lte: reg.attendanceDate },
            endDate: { gte: reg.attendanceDate },
          },
          select: { id: true },
        });
        if (existingAtt?.status === "on_leave" || approvedFullLeave) {
          const err: any = new Error(
            "Cannot approve regularization on an approved full-day leave without reversing the leave first."
          );
          err.statusCode = 409;
          err.code = "APPROVED_LEAVE_CONFLICT";
          throw err;
        }
      }

      // Concurrency claim
      const claimed = await tx.attendanceRegularization.updateMany({
        where: { id: requestId, tenantId, status: "PENDING" },
        data: {
          status: newStatus,
          approverId: reviewerEmployeeId || reviewerUserId,
          reviewedAt: new Date(),
          reviewComments: comments?.trim() || undefined,
        },
      });

      if (claimed.count === 0) {
        const err: any = new Error("Regularization request was already processed by another reviewer.");
        err.statusCode = 409;
        err.code = "ALREADY_DECIDED";
        throw err;
      }

      // If approved, calculate real hours and clear stale late/earlyOut/overtime metrics
      if (newStatus === "APPROVED") {
        const effectiveIn = reg.proposedIn || existingAtt?.checkIn || null;
        const effectiveOut = reg.proposedOut || existingAtt?.checkOut || null;
        if (effectiveIn && effectiveOut && new Date(effectiveOut).getTime() <= new Date(effectiveIn).getTime()) {
          const err: any = new Error("Effective checkOut must be strictly after checkIn.");
          err.statusCode = 400;
          err.code = "INVALID_TIME_RANGE";
          throw err;
        }
        const computedHours =
          effectiveIn && effectiveOut
            ? Math.round(((new Date(effectiveOut).getTime() - new Date(effectiveIn).getTime()) / (1000 * 60 * 60)) * 100) / 100
            : existingAtt?.hours != null
            ? Number(existingAtt.hours)
            : null;

        await tx.attendance.upsert({
          where: {
            tenantId_employeeId_date: {
              tenantId: reg.tenantId,
              employeeId: reg.employeeId,
              date: reg.attendanceDate,
            },
          },
          update: {
            checkIn: effectiveIn,
            checkOut: effectiveOut,
            hours: computedHours,
            status: "present",
            lateMinutes: 0,
            earlyOutMinutes: 0,
            overtimeMinutes: 0,
            notes: `Regularized: ${reg.reason}`,
            source: "REGULARIZATION",
          },
          create: {
            tenantId: reg.tenantId,
            employeeId: reg.employeeId,
            date: reg.attendanceDate,
            checkIn: effectiveIn,
            checkOut: effectiveOut,
            hours: computedHours,
            status: "present",
            lateMinutes: 0,
            earlyOutMinutes: 0,
            overtimeMinutes: 0,
            notes: `Regularized: ${reg.reason}`,
            source: "REGULARIZATION",
          },
        });
      }

      const updated = await tx.attendanceRegularization.findUnique({
        where: { id: requestId },
        include: { employee: true },
      });

      await AuditService.logAudit(
        {
          tenantId,
          userId: reviewerUserId,
          action: newStatus === "APPROVED" ? "REGULARIZATION_APPROVED" : "REGULARIZATION_REJECTED",
          entityType: "AttendanceRegularization",
          entityId: requestId,
          afterState: {
            employeeId: reg.employeeId,
            attendanceDate: reg.attendanceDate,
            status: newStatus,
            comments: comments?.trim() || null,
          },
        },
        tx
      );

      await OutboxService.createEvent(
        {
          tenantId,
          eventType: newStatus === "APPROVED" ? "attendance.regularized" : "attendance.regularization_rejected",
          entityType: "AttendanceRegularization",
          entityId: requestId,
          actorId: reviewerUserId,
          payload: { employeeId: reg.employeeId, status: newStatus },
        },
        tx
      );

      return updated!;
    };

    const updated = options?.tx
      ? await executeDecision(options.tx)
      : await rawPrisma.$transaction(executeDecision);

    if (!options?.suppressNotifications && reg.employee?.userId) {
      NotificationService.createNotification({
        tenantId,
        userId: reg.employee.userId,
        title: newStatus === "APPROVED" ? "Attendance Regularization Approved" : "Attendance Regularization Rejected",
        message: newStatus === "APPROVED"
          ? "Your attendance regularization request was approved."
          : `Your attendance regularization request was rejected: "${comments?.trim()}"`,
        type: "ATTENDANCE_REGULARIZATION",
        actionUrl: "/me/attendance",
      }).catch(() => {});
    }

    return updated;
  }
}
