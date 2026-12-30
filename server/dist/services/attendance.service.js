"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceService = exports.MonthLockedError = void 0;
const prisma_1 = require("../prisma");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const notification_service_1 = require("./notification.service");
const socket_1 = require("../socket");
const attendance_policy_enforcement_1 = require("../lib/attendance-policy-enforcement");
class MonthLockedError extends Error {
    code = "PERIOD_LOCKED";
    status = 423;
    constructor(message = "This attendance period is locked and cannot be modified.") {
        super(message);
        this.name = "MonthLockedError";
    }
}
exports.MonthLockedError = MonthLockedError;
class AttendanceService {
    /**
     * Formats Google Maps URL & coordinates string stored in Attendance notes.
     */
    static buildLocationLogNote(prefix, lat, lng) {
        const latFixed = Number(lat).toFixed(6);
        const lngFixed = Number(lng).toFixed(6);
        return `Loc-${prefix}: ${latFixed},${lngFixed} | Map-${prefix}: https://www.google.com/maps?q=${latFixed},${lngFixed}`;
    }
    /**
     * Parses stored IN / OUT Google Maps coordinates from Attendance notes.
     */
    static extractPunchLocations(notes) {
        const raw = String(notes || "");
        const parseCoords = (tag) => {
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
    static evaluateCheckInPunctuality(params) {
        const { checkIn, shiftDate, shiftInfo, graceMinutes, timeZone, approvedLeave } = params;
        const tYear = shiftDate.getUTCFullYear();
        const tMonth = shiftDate.getUTCMonth() + 1;
        const tDay = shiftDate.getUTCDate();
        const [shH, shM] = (shiftInfo.startTime || "09:30").split(":").map((v) => parseInt(v, 10) || 0);
        const [endH, endM] = (shiftInfo.endTime || "18:30").split(":").map((v) => parseInt(v, 10) || 0);
        const shiftStartUtc = this.zonedTimeToUtc(tYear, tMonth, tDay, shH, shM, 0, timeZone);
        let shiftEndUtc;
        if (shiftInfo.isOvernight) {
            const nextDay = new Date(Date.UTC(tYear, tMonth - 1, tDay + 1));
            shiftEndUtc = this.zonedTimeToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), endH, endM, 0, timeZone);
        }
        else {
            shiftEndUtc = this.zonedTimeToUtc(tYear, tMonth, tDay, endH, endM, 0, timeZone);
        }
        const totalShiftMs = Math.max(2 * 3600 * 1000, shiftEndUtc.getTime() - shiftStartUtc.getTime());
        const midpointUtc = new Date(shiftStartUtc.getTime() + Math.round(totalShiftMs / 2));
        let effectiveShiftStartUtc = shiftStartUtc;
        const isApproved = String(approvedLeave?.status || "").toLowerCase() === "approved";
        const isHalfDay = Boolean(isApproved && (approvedLeave?.halfDay || Number(approvedLeave?.days || 0) === 0.5));
        const sess = String(approvedLeave?.halfDaySession || "").toLowerCase();
        if (isApproved && isHalfDay) {
            if (sess.includes("first") || sess.includes("morning") || sess === "1") {
                // 1st half leave approved by HR -> worker joins 2nd half at shift midpoint
                effectiveShiftStartUtc = midpointUtc;
            }
            else if (sess.includes("second") || sess.includes("afternoon") || sess === "2") {
                // 2nd half leave approved by HR -> worker joins 1st half at shift start
                effectiveShiftStartUtc = shiftStartUtc;
            }
            else if (checkIn.getTime() >= shiftStartUtc.getTime() + graceMinutes * 60 * 1000 && checkIn.getTime() <= midpointUtc.getTime()) {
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
    static async isMonthLocked(tenantId, date) {
        const year = date.getUTCFullYear();
        const month = date.getUTCMonth() + 1;
        const lock = await prisma_1.rawPrisma.attendanceMonthLock.findUnique({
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
    static async assertMonthUnlocked(tenantId, date) {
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
    static async setMonthLock(tenantId, year, month, isLocked, userId, notes) {
        const now = new Date();
        const result = await prisma_1.rawPrisma.$transaction(async (tx) => {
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
            await audit_service_1.AuditService.logAudit({
                tenantId,
                userId,
                action: isLocked ? "ATTENDANCE_MONTH_LOCKED" : "ATTENDANCE_MONTH_UNLOCKED",
                entityType: "AttendanceMonthLock",
                entityId: lock.id,
                afterState: { year, month, isLocked, notes },
            }, tx);
            await outbox_service_1.OutboxService.createEvent({
                tenantId,
                eventType: isLocked ? "attendance.month_locked" : "attendance.month_unlocked",
                entityType: "AttendanceMonthLock",
                entityId: lock.id,
                actorId: userId,
                payload: { year, month, isLocked, notes },
            }, tx);
            return lock;
        });
        (0, socket_1.broadcastToTenant)(tenantId, isLocked ? "attendance.month_locked" : "attendance.month_unlocked", {
            year,
            month,
            isLocked,
        });
        return result;
    }
    /**
     * Helper to calculate distance in meters between two lat/lng points.
     */
    static calculateDistanceMeters(lat1, lon1, lat2, lon2) {
        const R = 6371e3;
        const phi1 = (lat1 * Math.PI) / 180;
        const phi2 = (lat2 * Math.PI) / 180;
        const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
        const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
        const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
    /**
     * Resolves the configured timezone for a tenant (fallback to Asia/Kolkata).
     */
    static async resolveTenantTimezone(tenantId) {
        try {
            const tenant = await prisma_1.rawPrisma.tenant.findUnique({
                where: { id: tenantId },
                select: { timezone: true },
            });
            if (tenant?.timezone && this.isValidTimezone(tenant.timezone)) {
                return tenant.timezone;
            }
        }
        catch {
            // Fallback on error
        }
        return "Asia/Kolkata";
    }
    /**
     * Validates if a timezone string is recognized by Intl.DateTimeFormat.
     */
    static isValidTimezone(tz) {
        try {
            new Intl.DateTimeFormat("en-US", { timeZone: tz });
            return true;
        }
        catch {
            return false;
        }
    }
    /**
     * Decomposes a Date into calendar parts in the given timezone.
     */
    static getZonedParts(date, timeZone) {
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
        const getPart = (type) => parts.find((p) => p.type === type)?.value || "0";
        const year = parseInt(getPart("year"), 10);
        const month = parseInt(getPart("month"), 10);
        const day = parseInt(getPart("day"), 10);
        let hour = parseInt(getPart("hour"), 10);
        if (hour === 24)
            hour = 0;
        const minute = parseInt(getPart("minute"), 10);
        const second = parseInt(getPart("second"), 10);
        const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        return { year, month, day, hour, minute, second, dateStr };
    }
    /**
     * Converts local calendar date and time in a specified timezone to a UTC Date.
     */
    static zonedTimeToUtc(year, month, day, hour, minute, second = 0, timeZone) {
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
        const getP = (t) => parts.find((p) => p.type === t)?.value || "0";
        let zHour = parseInt(getP("hour"), 10);
        if (zHour === 24)
            zHour = 0;
        const zDate = new Date(Date.UTC(parseInt(getP("year"), 10), parseInt(getP("month"), 10) - 1, parseInt(getP("day"), 10), zHour, parseInt(getP("minute"), 10), parseInt(getP("second"), 10)));
        const diff = guess.getTime() - zDate.getTime();
        return new Date(guess.getTime() + diff);
    }
    /**
     * Produces a normalized UTC Date representing the calendar date (@db.Date in Prisma).
     */
    static toPrismaDate(year, month, day) {
        return new Date(Date.UTC(year, month - 1, day));
    }
    /**
     * Helper to parse shift definition times and identify overnight status.
     */
    static parseShift(shift) {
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
    static isSyntheticBiometricToken(token) {
        if (!token || typeof token !== "string")
            return false;
        return /(^|\s)face-baseline:/i.test(token.trim());
    }
    static assertValidBiometricToken(token, envOverride) {
        if (!this.isSyntheticBiometricToken(token))
            return;
        const effectiveEnv = (envOverride ?? process.env.NODE_ENV ?? "production").toLowerCase();
        const allowSandbox = effectiveEnv !== "production" && process.env.ALLOW_SYNTHETIC_BIOMETRIC === "true";
        if (!allowSandbox) {
            const err = new Error("Synthetic face verification tokens (face-baseline:*) are rejected. Please capture a live camera image.");
            err.statusCode = 400;
            err.code = "SYNTHETIC_BIOMETRIC_TOKEN_REJECTED";
            throw err;
        }
    }
    /**
     * M-P0-20: Unified single-source-of-truth helper for today's attendance & punch status
     * shared across `/api/me/dashboard` and `/api/v1/me/attendance/status`.
     */
    static async getTodayStatus(tenantId, employeeId, options) {
        const now = options?.now ? new Date(options.now) : new Date();
        const timeZone = await this.resolveTenantTimezone(tenantId).catch(() => "Asia/Kolkata");
        const zoned = this.getZonedParts(now, timeZone);
        const today = this.toPrismaDate(zoned.year, zoned.month, zoned.day);
        const policyConditions = [{ isDefault: true }];
        if (options?.departmentId)
            policyConditions.push({ departmentId: options.departmentId });
        if (options?.branchId)
            policyConditions.push({ branchId: options.branchId });
        let [attendance, roster, fallbackShift, policy, approvedLeave] = await Promise.all([
            prisma_1.rawPrisma.attendance.findUnique({
                where: {
                    tenantId_employeeId_date: {
                        tenantId,
                        employeeId,
                        date: today,
                    },
                },
            }),
            prisma_1.rawPrisma.shiftRoster.findUnique({
                where: {
                    tenantId_employeeId_rosterDate: {
                        tenantId,
                        employeeId,
                        rosterDate: today,
                    },
                },
                include: { shift: true },
            }),
            prisma_1.rawPrisma.shiftDefinition.findFirst({
                where: { tenantId },
                orderBy: { createdAt: "asc" },
            }),
            prisma_1.rawPrisma.attendancePolicy.findFirst({
                where: {
                    tenantId,
                    OR: policyConditions,
                },
                orderBy: { isDefault: "asc" },
            }),
            prisma_1.rawPrisma.leaveRequest.findFirst({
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
            const openYesterday = await prisma_1.rawPrisma.attendance.findUnique({
                where: {
                    tenantId_employeeId_date: {
                        tenantId,
                        employeeId,
                        date: yesterday,
                    },
                },
            });
            const MAX_OVERNIGHT_MS = 18 * 60 * 60 * 1000;
            if (openYesterday &&
                openYesterday.checkIn &&
                !openYesterday.checkOut &&
                now.getTime() - new Date(openYesterday.checkIn).getTime() <= MAX_OVERNIGHT_MS) {
                attendance = openYesterday;
                const yesterdayRoster = await prisma_1.rawPrisma.shiftRoster.findUnique({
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
        const graceMinutes = policy?.graceMinutes ?? 15;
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
        }
        else if (attendance?.hours) {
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
            approvedLeaveToday: punctuality?.approvedLeaveToday ??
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
     * Authoritative server punch (check-in / check-out).
     */
    static async recordPunch(tenantId, employeeId, options) {
        // M-P0-11: Reject synthetic face-baseline:* verification tokens
        this.assertValidBiometricToken(options.verificationToken);
        this.assertValidBiometricToken(options.selfiePhotoUrl);
        this.assertValidBiometricToken(options.notes);
        const now = options.timestamp ? new Date(options.timestamp) : new Date();
        // 1. Resolve Tenant Timezone and local calendar date
        const timeZone = await this.resolveTenantTimezone(tenantId);
        const zoned = this.getZonedParts(now, timeZone);
        const today = this.toPrismaDate(zoned.year, zoned.month, zoned.day);
        // 2. Assert month is not locked
        await this.assertMonthUnlocked(tenantId, today);
        // 3. Fetch Employee with Branch & Department for policy resolution
        const employee = await prisma_1.rawPrisma.employee.findUnique({
            where: { id: employeeId },
            select: {
                id: true,
                tenantId: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
                branchId: true,
                departmentId: true,
                branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } },
            },
        });
        if (!employee || employee.tenantId !== tenantId) {
            throw new Error("Employee not found in tenant");
        }
        // 4. Resolve applicable attendance policy
        const policyConditions = [{ isDefault: true }];
        if (employee.departmentId)
            policyConditions.push({ departmentId: employee.departmentId });
        if (employee.branchId)
            policyConditions.push({ branchId: employee.branchId });
        const policy = await prisma_1.rawPrisma.attendancePolicy.findFirst({
            where: {
                tenantId,
                OR: policyConditions,
            },
            orderBy: { isDefault: "asc" }, // prefer departmental/branch specific over default
        });
        const graceMinutes = policy?.graceMinutes ?? 15;
        const halfDayHours = Number(policy?.halfDayHours ?? 4.0);
        const fullDayHours = Number(policy?.fullDayHours ?? 8.0);
        const isOvertimeAllowed = policy?.isOvertimeAllowed ?? true;
        const minOvertimeMinutes = policy?.minOvertimeMinutes ?? 60;
        // 5. Evaluate Geo-Fence & Build Google Maps log note if coordinates provided (GAP-DB-API-003)
        let geoFenceNote = "";
        let locationLogNote = "";
        let isGeoValid = true;
        let computedGeoDist = null;
        let computedAllowedRadius = null;
        const branchHasGeofence = employee.branch?.latitude != null && employee.branch?.longitude != null;
        const hasCoords = options.latitude !== undefined &&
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
                const officeLat = Number(employee.branch.latitude);
                const officeLng = Number(employee.branch.longitude);
                const allowedRadiusMeters = employee.branch?.geofenceRadius ?? 500;
                const dist = this.calculateDistanceMeters(lat, lng, officeLat, officeLng);
                computedGeoDist = dist;
                computedAllowedRadius = allowedRadiusMeters;
                const branchLabel = employee.branch?.name ? ` (${employee.branch.name})` : "";
                if (dist > allowedRadiusMeters) {
                    isGeoValid = false;
                    geoFenceNote = `[Geo-Warning: ${Math.round(dist)}m from perimeter (${allowedRadiusMeters}m allowed)${branchLabel}]`;
                }
                else {
                    geoFenceNote = `[Geo-Verified: ${Math.round(dist)}m${branchLabel}]`;
                }
            }
        }
        // FIX-054: Policy-driven runtime Geofence / IP / QR enforcement (WARN records violation; BLOCK rejects 403)
        const policyFlags = policy;
        const needsPolicyEval = Boolean(policyFlags &&
            (policyFlags.geofenceRequired || policyFlags.ipRestrictionRequired || policyFlags.qrRequired));
        if (needsPolicyEval) {
            let allowedIps = [];
            let expectedQrSecret = null;
            if (policyFlags.ipRestrictionRequired) {
                const ipRows = await prisma_1.rawPrisma.ipGroup
                    ?.findMany?.({ where: { tenantId, status: "active" }, select: { ipAddresses: true } })
                    .catch(() => []);
                for (const r of ipRows || []) {
                    if (Array.isArray(r.ipAddresses))
                        allowedIps.push(...r.ipAddresses.map(String));
                    else if (typeof r.ipAddresses === "string")
                        allowedIps.push(...r.ipAddresses.split(/[\s,;]+/));
                }
            }
            if (policyFlags.qrRequired) {
                const qrRow = await prisma_1.rawPrisma.qrCodeGroup
                    ?.findFirst?.({ where: { tenantId, status: "active" }, select: { secretKey: true, code: true } })
                    .catch(() => null);
                expectedQrSecret = qrRow?.secretKey || qrRow?.code || null;
            }
            const enforcement = (0, attendance_policy_enforcement_1.evaluateAttendancePolicyEnforcement)({
                policy: policyFlags,
                isGeoValid,
                hasCoords,
                branchHasGeofence,
                geoDistanceMeters: computedGeoDist,
                allowedRadiusMeters: computedAllowedRadius,
                clientIp: options.ipAddress || null,
                allowedIps,
                qrToken: options.qrToken || null,
                expectedQrSecret,
            });
            if (enforcement.violations.length > 0) {
                geoFenceNote = `${geoFenceNote}${enforcement.noteSuffix}`.trim();
                await audit_service_1.AuditService.logMutation({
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
                }).catch(() => { });
                if (!enforcement.allowed) {
                    const primary = enforcement.violations[0];
                    const err = new Error(primary.message);
                    err.statusCode = 403;
                    err.code = primary.code;
                    err.violations = enforcement.violations;
                    throw err;
                }
            }
        }
        if (options.type === "check_out") {
            let existing = await prisma_1.rawPrisma.attendance.findUnique({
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
                const err = new Error("Already checked out for today.");
                err.statusCode = 400;
                err.code = "ALREADY_CHECKED_OUT";
                throw err;
            }
            // Midnight Rollover Support (TASK-P2-05): Only check yesterday for open check-in if today has no check-in yet
            if (!existing || !existing.checkIn) {
                const yesterday = new Date(today.getTime() - 86400000);
                const openYesterday = await prisma_1.rawPrisma.attendance.findUnique({
                    where: {
                        tenantId_employeeId_date: {
                            tenantId,
                            employeeId,
                            date: yesterday,
                        },
                    },
                });
                if (openYesterday && openYesterday.checkIn && !openYesterday.checkOut) {
                    existing = openYesterday;
                }
            }
            if (!existing || !existing.checkIn) {
                const err = new Error("No check-in recorded for today to check out from.");
                err.statusCode = 400;
                err.code = "NOT_CHECKED_IN";
                throw err;
            }
            if (existing.checkOut) {
                const err = new Error("Already checked out for today.");
                err.statusCode = 400;
                err.code = "ALREADY_CHECKED_OUT";
                throw err;
            }
            // Resolve shift for the shift date
            const shiftDate = existing.date;
            const sYear = shiftDate.getUTCFullYear();
            const sMonth = shiftDate.getUTCMonth() + 1;
            const sDay = shiftDate.getUTCDate();
            const roster = await prisma_1.rawPrisma.shiftRoster.findUnique({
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
                shiftDef = await prisma_1.rawPrisma.shiftDefinition.findUnique({
                    where: { id: existing.shiftId },
                });
            }
            if (!shiftDef) {
                shiftDef = await prisma_1.rawPrisma.shiftDefinition.findFirst({
                    where: { tenantId },
                    orderBy: { createdAt: "asc" },
                });
            }
            const shiftInfo = this.parseShift(shiftDef);
            const diffMs = now.getTime() - existing.checkIn.getTime();
            const totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;
            const approvedLeave = await prisma_1.rawPrisma.leaveRequest.findFirst({
                where: {
                    tenantId,
                    employeeId,
                    status: "approved",
                    startDate: { lte: shiftDate },
                    endDate: { gte: shiftDate },
                },
                select: { id: true, halfDay: true, halfDaySession: true, days: true, status: true },
            });
            const isHalfDayApproved = Boolean(approvedLeave && (approvedLeave.halfDay || Number(approvedLeave.days || 0) === 0.5));
            const sessOut = String(approvedLeave?.halfDaySession || "").toLowerCase();
            const isSecondHalfOff = isHalfDayApproved && (sessOut.includes("second") || sessOut.includes("afternoon") || sessOut === "2");
            let newStatus = existing.status;
            if (totalHours < halfDayHours && existing.status !== "late" && !isHalfDayApproved) {
                newStatus = "half_day";
            }
            else if (isHalfDayApproved && existing.status === "present" && totalHours >= halfDayHours / 2) {
                newStatus = "present";
            }
            let overtimeMinutes = 0;
            if (isOvertimeAllowed && totalHours > fullDayHours) {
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
                let shiftEndUtc;
                if (shiftInfo.isOvernight) {
                    const nextDay = new Date(Date.UTC(sYear, sMonth - 1, sDay + 1));
                    shiftEndUtc = this.zonedTimeToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), endH, endM, 0, timeZone);
                }
                else {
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
            const updated = await prisma_1.rawPrisma.$transaction(async (tx) => {
                const record = await tx.attendance.update({
                    where: { id: existing.id },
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
                await outbox_service_1.OutboxService.createEvent({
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
                }, tx);
                return record;
            });
            (0, socket_1.broadcastToTenant)(tenantId, "attendance.checked_out", {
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
        let roster = await prisma_1.rawPrisma.shiftRoster.findUnique({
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
            const yesterdayRoster = await prisma_1.rawPrisma.shiftRoster.findUnique({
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
                    const existingYesterday = await prisma_1.rawPrisma.attendance.findUnique({
                        where: {
                            tenantId_employeeId_date: {
                                tenantId,
                                employeeId,
                                date: yesterday,
                            },
                        },
                    });
                    const existingToday = await prisma_1.rawPrisma.attendance.findUnique({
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
        const existing = await prisma_1.rawPrisma.attendance.findUnique({
            where: {
                tenantId_employeeId_date: {
                    tenantId,
                    employeeId,
                    date: targetDate,
                },
            },
        });
        if (existing && existing.checkIn) {
            throw new Error("Already checked in for today.");
        }
        // Resolve shift definition
        let shiftDef = roster?.shift;
        if (!shiftDef) {
            shiftDef = await prisma_1.rawPrisma.shiftDefinition.findFirst({
                where: { tenantId },
                orderBy: { createdAt: "asc" },
            });
        }
        const approvedLeave = await prisma_1.rawPrisma.leaveRequest.findFirst({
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
        const punctuality = this.evaluateCheckInPunctuality({
            checkIn: now,
            shiftDate: targetDate,
            shiftInfo,
            graceMinutes,
            timeZone,
            approvedLeave,
        });
        const status = punctuality.status;
        const lateMinutes = punctuality.lateMinutes;
        const fmtHm = (mins) => {
            const m = Math.max(0, Math.round(mins || 0));
            return `${String(Math.floor(m / 60)).padStart(2, "0")}h : ${String(m % 60).padStart(2, "0")}m`;
        };
        let punctualityNote = "";
        if (punctuality.punctualityStatus === "late") {
            punctualityNote = `Late by ${fmtHm(lateMinutes)}`;
        }
        else if (punctuality.punctualityStatus === "grace_period") {
            punctualityNote = `Grace Period (${fmtHm(punctuality.graceUsedMinutes)} / ${fmtHm(graceMinutes)})`;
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
        const created = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const record = await tx.attendance.upsert({
                where: {
                    tenantId_employeeId_date: {
                        tenantId,
                        employeeId,
                        date: targetDate,
                    },
                },
                create: {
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
                update: {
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
            await outbox_service_1.OutboxService.createEvent({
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
            }, tx);
            return record;
        });
        (0, socket_1.broadcastToTenant)(tenantId, "attendance.checked_in", {
            employeeId,
            employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
            status,
            checkIn: now.toISOString(),
        });
        return {
            record: created,
            action: "check_in",
            isGeoValid,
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
     * Manual record creation / adjustment with required reason and MonthLock enforcement.
     */
    static async adjustAttendance(tenantId, data, actorId) {
        const targetDate = new Date(data.date);
        targetDate.setUTCHours(0, 0, 0, 0);
        await this.assertMonthUnlocked(tenantId, targetDate);
        const record = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const existing = await tx.attendance.findUnique({
                where: {
                    tenantId_employeeId_date: {
                        tenantId,
                        employeeId: data.employeeId,
                        date: targetDate,
                    },
                },
            });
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
                    checkIn: data.checkIn ? new Date(data.checkIn) : null,
                    checkOut: data.checkOut ? new Date(data.checkOut) : null,
                    status: data.status || "present",
                    hours: data.hours ?? null,
                    notes: data.notes,
                    source: "MANUAL",
                },
                update: {
                    checkIn: data.checkIn ? new Date(data.checkIn) : undefined,
                    checkOut: data.checkOut ? new Date(data.checkOut) : undefined,
                    status: data.status || undefined,
                    hours: data.hours ?? undefined,
                    notes: data.notes,
                    source: "MANUAL",
                },
            });
            await audit_service_1.AuditService.logAudit({
                tenantId,
                userId: actorId,
                action: "ATTENDANCE_MANUAL_ADJUSTMENT",
                entityType: "Attendance",
                entityId: updated.id,
                beforeState: existing,
                afterState: updated,
            }, tx);
            await outbox_service_1.OutboxService.createEvent({
                tenantId,
                eventType: "attendance.updated",
                entityType: "Attendance",
                entityId: updated.id,
                actorId,
                payload: { employeeId: data.employeeId, date: targetDate.toISOString() },
            }, tx);
            return updated;
        });
        (0, socket_1.broadcastToTenant)(tenantId, "attendance.updated", {
            employeeId: data.employeeId,
            date: targetDate.toISOString(),
        });
        return record;
    }
    /**
     * Authoritative Attendance Regularization Decision with Month-Lock and Segregation of Duties.
     */
    static async decideRegularization(tenantId, requestId, action, reviewerEmployeeId, reviewerUserId, reviewerRoles = [], comments, options) {
        const db = options?.tx || prisma_1.rawPrisma || prisma_1.prisma;
        const reg = await db.attendanceRegularization.findUnique({
            where: { id: requestId },
            include: { employee: true },
        });
        if (!reg || reg.tenantId !== tenantId) {
            throw new Error("Regularization request not found.");
        }
        if (reg.status !== "PENDING") {
            throw new Error(`Regularization request has already been ${reg.status.toLowerCase()}.`);
        }
        // Segregation of duties: Employee cannot approve their own regularization
        if (reg.employeeId === reviewerEmployeeId || (reg.employee?.userId && reg.employee.userId === reviewerUserId)) {
            throw new Error("Segregation of duties violation: You cannot approve your own regularization request.");
        }
        const elevatedRoles = new Set([
            "hr_admin",
            "hr_manager",
            "hr",
            "super_admin",
            "tenant_admin",
            "workspace_admin",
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
            if (delegation)
                isDelegate = true;
        }
        if (!isReportingManager && !isHrAdmin && !isDelegate) {
            throw new Error("Forbidden: You are not authorized to approve this regularization request.");
        }
        if (action === "reject" && (!comments || !comments.trim())) {
            throw new Error("A clear rejection reason is required when rejecting a regularization request.");
        }
        const newStatus = action === "approve" ? "APPROVED" : "REJECTED";
        // Enforce Month Lock Verification on manager regularization approvals
        if (newStatus === "APPROVED") {
            await this.assertMonthUnlocked(reg.tenantId, reg.attendanceDate);
        }
        const executeDecision = async (tx) => {
            // Concurrency claim
            const claimed = await tx.attendanceRegularization.updateMany({
                where: { id: requestId, tenantId, status: "PENDING" },
                data: {
                    status: newStatus,
                    approverId: reviewerEmployeeId,
                    reviewedAt: new Date(),
                    reviewComments: comments?.trim() || undefined,
                },
            });
            if (claimed.count === 0) {
                throw new Error("Regularization request was already processed by another reviewer.");
            }
            // If approved, update or insert into attendance table
            if (newStatus === "APPROVED" && (reg.proposedIn || reg.proposedOut)) {
                await tx.attendance.upsert({
                    where: {
                        tenantId_employeeId_date: {
                            tenantId: reg.tenantId,
                            employeeId: reg.employeeId,
                            date: reg.attendanceDate,
                        },
                    },
                    update: {
                        checkIn: reg.proposedIn || undefined,
                        checkOut: reg.proposedOut || undefined,
                        status: "present",
                    },
                    create: {
                        tenantId: reg.tenantId,
                        employeeId: reg.employeeId,
                        date: reg.attendanceDate,
                        checkIn: reg.proposedIn,
                        checkOut: reg.proposedOut,
                        status: "present",
                    },
                });
            }
            const updated = await tx.attendanceRegularization.findUnique({
                where: { id: requestId },
                include: { employee: true },
            });
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: reviewerUserId,
                action: newStatus === "APPROVED" ? "REGULARIZATION_APPROVED" : "REGULARIZATION_REJECTED",
                entityType: "AttendanceRegularization",
                entityId: requestId,
                metadata: {
                    employeeId: reg.employeeId,
                    attendanceDate: reg.attendanceDate,
                    comments,
                },
            });
            await outbox_service_1.OutboxService.createEvent({
                tenantId,
                eventType: newStatus === "APPROVED" ? "attendance.regularized" : "attendance.regularization_rejected",
                entityType: "AttendanceRegularization",
                entityId: requestId,
                actorId: reviewerUserId,
                payload: { employeeId: reg.employeeId, status: newStatus },
            }, tx);
            return updated;
        };
        const updated = options?.tx
            ? await executeDecision(options.tx)
            : await prisma_1.rawPrisma.$transaction(executeDecision);
        if (!options?.suppressNotifications && reg.employee?.userId) {
            notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: reg.employee.userId,
                title: newStatus === "APPROVED" ? "Attendance Regularization Approved" : "Attendance Regularization Rejected",
                message: newStatus === "APPROVED"
                    ? "Your attendance regularization request was approved."
                    : `Your attendance regularization request was rejected: "${comments?.trim()}"`,
                type: "ATTENDANCE_REGULARIZATION",
                actionUrl: "/me/attendance",
            }).catch(() => { });
        }
        return updated;
    }
}
exports.AttendanceService = AttendanceService;
