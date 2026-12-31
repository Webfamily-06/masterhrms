import { lockWorkspaceCapacity } from "../services/workspace-policy.service";
import { Router, Request, Response } from "express";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { requireEntitlement } from "../middleware/entitlements";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrAdminGuard } from "../middleware/domain-rbac.middleware";
import { broadcastToTenant } from "../socket";
import crypto from "crypto";
import net from "net";
import { pullAttendanceLogsFromZkDevice } from "../services/zk-protocol";
import { provisionEmployeeUser } from "../lib/auth-helpers";
import {
  normalizeCosecEvent,
  normalizeCosecBatch,
  type CosecPunchEvent,
} from "../services/matrix-cosec.adapter";
import { getBaseDomain } from "../lib/workspace-host";
import { timingSafeEqualHex, timingSafeEqualString } from "../lib/crypto-config";
import {
  evaluateSingleDayBiometricAttendance,
  syncEmployeeBiometricAttendanceAndPolicies,
} from "../services/biometric-attendance-evaluator.service";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { SsrfGuardService, SsrfGuardError } from "../services/security/ssrf-guard.service";
import { AuditService } from "../services/audit.service";

const RFC1918_PRIVATE_IPV4_RE = /^(?:10\.(?:\d{1,3}\.){2}\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})$/;

function isValidRfc1918DottedIpv4(host: string): boolean {
  if (!RFC1918_PRIVATE_IPV4_RE.test(host)) return false;
  return host.split(".").every((octet) => {
    const n = Number(octet);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

/**
 * Validates biometric hardware target host/IP via SsrfGuardService.
 * Strictly blocks loopback (127.0.0.0/8, ::1), unspecified (0.0.0.0/8, ::), link-local/IMDS (169.254.0.0/16),
 * metadata/internal hostnames, and private IPs unless RFC1918 LAN is explicitly opted in for local hardware.
 */
async function assertSafeBiometricHost(
  rawHost: string,
  options?: { allowPrivateLan?: boolean }
): Promise<string> {
  const host = String(rawHost || "").trim();
  if (!host || /[\s/\\@:?#[\x00-\x1f\x7f]/.test(host.replace(/^\[|\]$/g, ""))) {
    throw new SsrfGuardError("INVALID_URL", "Invalid biometric device host or IP address.");
  }

  const allowPrivateLan =
    Boolean(options?.allowPrivateLan) || process.env.BIOMETRIC_ALLOW_PRIVATE_LAN === "true";

  // Allow explicitly opted-in RFC1918 LAN IPv4 addresses (NEVER loopback/0.0.0.0/169.254.x.x/metadata)
  if (allowPrivateLan && isValidRfc1918DottedIpv4(host)) {
    return host;
  }

  const isIpLiteral = net.isIP(host.replace(/^\[|\]$/g, "")) !== 0;
  if (isIpLiteral) {
    const check = SsrfGuardService.isBlockedIpAddress(host);
    if (check.blocked) {
      throw new SsrfGuardError(
        "PRIVATE_IP_BLOCKED",
        check.reason || `Biometric target IP '${host}' is blocked by SSRF policy.`
      );
    }
    return check.normalizedIp || host;
  }

  // Hostname or non-standard IP notation -> validate through full SsrfGuardService (DNS + metadata checks)
  const safe = await SsrfGuardService.assertSafeOutboundUrl(`https://${host}`, {
    allowHttpInDev: false,
  });
  return safe.hostname;
}

function maskBiometricApiKey(key?: string | null): string | null {
  if (!key) return null;
  const str = String(key);
  if (str.length <= 8) return "••••••••";
  return `${str.slice(0, 8)}••••••••${str.slice(-4)}`;
}

function sanitizeBiometricDevice<T extends Record<string, any>>(device: T): Omit<T, "apiKey"> & {
  hasApiKey: boolean;
  apiKeyMasked: string | null;
} {
  if (!device || typeof device !== "object") return device as any;
  const { apiKey, ...rest } = device;
  return {
    ...rest,
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskBiometricApiKey(apiKey),
  };
}

function normalizeCallerIp(req: Request): string {
  const forwarded = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim();
  const raw = forwarded || req.ip || req.socket?.remoteAddress || "";
  return String(raw).trim().replace(/^::ffff:/i, "");
}

function isAdmsRequestAuthorized(req: Request, device: { apiKey?: string | null; ipAddress?: string | null }): boolean {
  const authHeader = String(req.headers.authorization || "");
  const bearerKey = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const providedKey = String(
    req.headers["x-biometric-key"] ||
      req.headers["x-device-api-key"] ||
      bearerKey ||
      req.query.apiKey ||
      req.query.key ||
      req.query.token ||
      (req.body && typeof req.body === "object" ? req.body.apiKey || req.body.key || req.body.token : "") ||
      ""
  ).trim();

  if (providedKey) {
    return Boolean(device.apiKey && timingSafeEqualString(providedKey, String(device.apiKey)));
  }

  // No API key supplied: only allow when request originates from the device's explicitly registered static IP
  const registeredIp = String(device.ipAddress || "").trim().replace(/^::ffff:/i, "");
  if (!registeredIp || registeredIp === "0.0.0.0") {
    return false;
  }
  const callerIp = normalizeCallerIp(req);
  return Boolean(callerIp && timingSafeEqualString(callerIp, registeredIp));
}

export const biometricRouter = Router();
export const publicBiometricRouter = Router();
export const iclockRouter = Router();

// Device ADMS Command Queue for real historical memory flush
export const deviceCommandQueue = new Map<string, string>();

// Snapshot cache of enrolled hardware users + auth modes (Fingerprint, Face, RFID Card, PIN)
// pushed by MasterHRMS-Device-Manager.exe or pulled over LAN TCP.
export type HardwareUserSnapshot = {
  biometricId: string;
  name: string;
  cardNumber?: string;
  fingerprintCount: number;
  hasFace: boolean;
  hasCard: boolean;
  hasPassword: boolean;
  authModes: string[];
  privilege: string;
  enabled: boolean;
};

export const hardwareUsersCache = new Map<string, { syncedAt: string; users: HardwareUserSnapshot[] }>();

// Core helper: Process Biometric Punch & Atomic Attendance Record Synchronization
// ─────────────────────────────────────────────────────────────────────────────
// RULES (First-In / Last-Out model):
//   • FIRST punch of the day  → sets checkIn (creates attendance record)
//   • MIDDLE punches          → recorded in punch log only; they do NOT change
//                               checkIn or checkOut unless they are the new min/max
//   • LAST punch of the day   → updates checkOut to the latest timestamp seen
//
// Device purpose override:
//   • purpose = "check_in_only"  → every punch from this device forces checkIn
//   • purpose = "check_out_only" → every punch from this device forces checkOut
//   • purpose = "both" (default) → auto first-in / last-out logic applies
//
// Explicit punchType override (from ZKTeco status byte or API caller):
//   • punchType = "check_in"  → always set / update checkIn
//   • punchType = "check_out" → always set / update checkOut
//   • punchType = "auto"      → first-in / last-out based on timestamps
/**
 * Resolves the calendar date (YYYY-MM-DD at 00:00:00.000Z) for a punch timestamp
 * in the tenant's explicit configured timezone (default: Asia/Kolkata).
 */
export function getTenantAttendanceDateUtc(punchTime: Date, timezone?: string | null): Date {
  const tz = (timezone && timezone.trim()) || "Asia/Kolkata";
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const dateStr = formatter.format(punchTime); // "YYYY-MM-DD"
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return new Date(`${dateStr}T00:00:00.000Z`);
    }
  } catch {
    // Invalid IANA timezone string — fall back to UTC date
  }
  return new Date(Date.UTC(
    punchTime.getUTCFullYear(),
    punchTime.getUTCMonth(),
    punchTime.getUTCDate(),
  ));
}

export async function processBiometricPunch({
  tenantId,
  deviceId,
  employeeCode,
  punchTime,
  punchType = "auto",
  verificationMode = "fingerprint",
  rawPayload,
}: {
  tenantId: string;
  deviceId?: string;
  employeeCode: string;
  punchTime: Date;
  punchType?: string;
  verificationMode?: string;
  rawPayload?: string;
}) {
  // Use rawPrisma throughout: this function is called from both authenticated
  // routes and public device webhook endpoints. It strictly enforces multi-tenant
  // isolation by filtering EVERY query on tenantId.
  const db = rawPrisma;

  if (!tenantId || typeof tenantId !== "string") {
    const err: any = new Error("Valid tenantId is required for biometric punch processing.");
    err.status = 400;
    throw err;
  }

  if (!(punchTime instanceof Date) || Number.isNaN(punchTime.getTime())) {
    const err: any = new Error("Invalid punchTime timestamp.");
    err.status = 400;
    throw err;
  }

  // ── 1. Resolve Employee (Explicit BiometricEmployeeMapping first, then auto-match EmployeeCode) & Tenant Timezone ──
  const strippedCode = employeeCode.replace(/^0+/, "") || employeeCode;
  const [explicitMapping, codeMatchedEmployee, tenantRecord] = await Promise.all([
    db.biometricEmployeeMapping.findFirst({
      where: {
        tenantId,
        isActive: true,
        ...(deviceId ? { deviceId } : {}),
        OR: [{ devicePin: employeeCode }, { devicePin: strippedCode }],
      },
      include: { employee: true },
    }),
    db.employee.findFirst({
      where: {
        tenantId,
        OR: [
          { employeeCode },
          { employeeCode: strippedCode },
          { employeeCode: `0${strippedCode}` },
          { employeeCode: `00${strippedCode}` },
          { employeeCode: `EMP-${employeeCode}` },
          { employeeCode: `EMP-${strippedCode}` },
          { employeeCode: `EMP-0${strippedCode}` },
          { employeeCode: `EMP-00${strippedCode}` },
          { employeeCode: `EMP-10${strippedCode}` },
          { employeeCode: `EMP-100${strippedCode}` },
        ],
      },
    }),
    db.tenant.findUnique({
      where: { id: tenantId },
      select: { timezone: true },
    }),
  ]);
  const employee = explicitMapping?.employee || codeMatchedEmployee;

  const employeeId = employee ? employee.id : null;
  const syncStatus = employee ? "processed" : "unmatched_employee";

  // ── 2. Resolve Device (Strictly tenant-scoped — prevents cross-tenant device access) ──
  let deviceRecord: { id: string; deviceName: string; purpose: string; tenantId: string } | null = null;
  if (deviceId) {
    deviceRecord = await db.biometricDevice.findFirst({
      where: { id: deviceId, tenantId },
      select: { id: true, deviceName: true, purpose: true, location: true, tenantId: true },
    }) as any;
    if (!deviceRecord) {
      const err: any = new Error("Biometric device not found or does not belong to this organization.");
      err.status = 403;
      err.code = "CROSS_TENANT_DEVICE_FORBIDDEN";
      throw err;
    }
  } else {
    deviceRecord = await db.biometricDevice.findFirst({
      where: { tenantId },
      select: { id: true, deviceName: true, purpose: true, location: true, tenantId: true },
    }) as any;
  }

  if (!deviceRecord) {
    const err: any = new Error("No registered biometric device found for this organization.");
    err.status = 404;
    throw err;
  }

  // ── 3. Deduplicate — skip exact same timestamp already recorded ───────────
  const existingLog = await db.biometricPunchLog.findFirst({
    where: { tenantId, employeeCode, punchTime },
  });

  if (existingLog) {
    // Backfill employeeId if it was previously unmatched
    if (employee && existingLog.syncStatus !== "processed") {
      await db.biometricPunchLog.update({
        where: { id: existingLog.id },
        data: { employeeId: employee.id, syncStatus: "processed" },
      });
    }
    return Object.assign(existingLog, { isDuplicate: true });
  }

  // ── 4. Apply device purpose → override punchType if device is dedicated ──
  let resolvedPunchType = punchType;
  if (deviceRecord.purpose === "check_in_only") {
    resolvedPunchType = "check_in";
  } else if (deviceRecord.purpose === "check_out_only") {
    resolvedPunchType = "check_out";
  }

  // ── 5. Save Raw BiometricPunchLog (idempotent under concurrent submissions) ──
  let punchLog: any;
  try {
    punchLog = await db.biometricPunchLog.create({
      data: {
        tenantId,
        deviceId: deviceRecord.id,
        employeeCode,
        employeeId,
        punchTime,
        punchType: resolvedPunchType,
        verificationMode,
        syncStatus,
        rawPayload: rawPayload || JSON.stringify({ employeeCode, punchTime, verificationMode }),
      },
      include: {
        device: true,
        employee: { include: { department: true } },
      },
    });
  } catch (createErr: any) {
    if (createErr?.code === "P2002") {
      const racedLog = await db.biometricPunchLog.findFirst({
        where: { tenantId, employeeCode, punchTime },
      });
      if (racedLog) {
        return Object.assign(racedLog, { isDuplicate: true });
      }
    }
    throw createErr;
  }

  // Update device heartbeat counter
  await db.biometricDevice.update({
    where: { id: deviceRecord.id },
    data: {
      totalPunchLogs: { increment: 1 },
      lastSyncAt: new Date(),
      status: "online",
    },
  });

  // ── 6. Sync Attendance — First-In / Last-Out logic in Tenant Timezone ────
  if (employee) {
    // Calculate attendance calendar date using explicit tenant timezone
    const punchDateOnly = getTenantAttendanceDateUtc(punchTime, tenantRecord?.timezone);

    // FIX-009: Enforce attendance month lock — never mutate Attendance inside a locked payroll month
    const monthLocked = await AttendanceService.isMonthLocked(tenantId, punchDateOnly).catch(() => false);
    if (monthLocked) {
      await db.biometricPunchLog.updateMany({
        where: { tenantId, deviceId: deviceRecord.id, employeeId: employee.id, punchTime },
        data: { syncStatus: "month_locked_pending_review" },
      }).catch(() => {});
      return {
        synced: true,
        monthLocked: true,
        message: "Punch logged for review; attendance month is locked.",
      };
    }

    let existing = await db.attendance.findUnique({
      where: {
        tenantId_employeeId_date: {
          tenantId,
          employeeId: employee.id,
          date: punchDateOnly,
        },
      },
    });

    // FIX-034: Cross-midnight night-shift OUT-punch pairing — attach morning OUT to yesterday's open shift
    if (!existing) {
      const yesterdayUtc = new Date(punchDateOnly.getTime() - 24 * 60 * 60 * 1000);
      const openYesterday = await db.attendance.findUnique({
        where: {
          tenantId_employeeId_date: {
            tenantId,
            employeeId: employee.id,
            date: yesterdayUtc,
          },
        },
      });
      if (openYesterday?.checkIn && !openYesterday.checkOut) {
        const hoursSinceIn = (punchTime.getTime() - new Date(openYesterday.checkIn).getTime()) / (1000 * 60 * 60);
        if (hoursSinceIn > 0 && hoursSinceIn <= 16) {
          const prevMonthLocked = await AttendanceService.isMonthLocked(tenantId, yesterdayUtc).catch(() => false);
          if (prevMonthLocked) {
            await db.biometricPunchLog.updateMany({
              where: { tenantId, deviceId: deviceRecord.id, employeeId: employee.id, punchTime },
              data: { syncStatus: "month_locked_pending_review" },
            }).catch(() => {});
            return {
              synced: true,
              monthLocked: true,
              message: "Cross-midnight punch logged for review; previous shift month is locked.",
            };
          }
          existing = openYesterday;
        }
      }
    }

    if (!existing) {
      const initialMetrics = await evaluateSingleDayBiometricAttendance({
        tenantId,
        employee,
        dateUtc: punchDateOnly,
        checkIn: punchTime,
        checkOut: null,
        deviceLabel: `[${deviceRecord.deviceName}] (${verificationMode})`,
      });
      try {
        await db.attendance.create({
          data: {
            tenantId,
            employeeId: employee.id,
            date: punchDateOnly,
            checkIn: punchTime,
            hours: initialMetrics.hours,
            status: initialMetrics.status,
            lateMinutes: initialMetrics.lateMinutes,
            earlyOutMinutes: initialMetrics.earlyOutMinutes,
            overtimeMinutes: initialMetrics.overtimeMinutes,
            policyId: initialMetrics.policyId,
            shiftId: initialMetrics.shiftId,
            source: "BIOMETRIC",
            notes: initialMetrics.notes,
          },
        });
      } catch (attCreateErr: any) {
        if (attCreateErr?.code === "P2002") {
          // Concurrent punch created the attendance row first — re-fetch and fall through to update
          existing = await db.attendance.findUnique({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId: employee.id,
                date: punchDateOnly,
              },
            },
          });
        } else {
          throw attCreateErr;
        }
      }
    }

    if (existing) {
      // ── Existing record: apply first-in / last-out rules ─────────────────
      const currentCheckIn = existing.checkIn ? new Date(existing.checkIn) : null;
      const currentCheckOut = existing.checkOut ? new Date(existing.checkOut) : null;

      let newCheckIn = currentCheckIn;
      let newCheckOut = currentCheckOut;

      if (resolvedPunchType === "check_in") {
        // Explicit check-in: always update checkIn
        newCheckIn = currentCheckIn
          ? (punchTime < currentCheckIn ? punchTime : currentCheckIn)
          : punchTime;

      } else if (resolvedPunchType === "check_out") {
        // Explicit check-out: always update checkOut to the latest
        newCheckOut = currentCheckOut
          ? (punchTime > currentCheckOut ? punchTime : currentCheckOut)
          : punchTime;

      } else {
        // Auto mode — strict First-In / Last-Out:
        //   • checkIn  = earliest timestamp ever seen for this employee+day
        //   • checkOut = latest  timestamp ever seen for this employee+day
        //   • Middle punches that fall between existing checkIn and checkOut
        //     are silently recorded in the punch log but do NOT update either
        //     boundary (they are "interior" punches).

        if (currentCheckIn) {
          // Update checkIn only if this punch is EARLIER than the current min
          if (punchTime < currentCheckIn) {
            newCheckIn = punchTime;
          }
          // Update checkOut only if this punch is LATER than the current max
          if (currentCheckOut) {
            if (punchTime > currentCheckOut) {
              newCheckOut = punchTime;
            }
            // else: interior punch — ignore for attendance boundaries
          } else {
            // No checkOut yet: set it only if punch is after checkIn
            if (punchTime > currentCheckIn) {
              newCheckOut = punchTime;
            }
          }
        } else {
          // No checkIn at all (edge case — record was created without one)
          newCheckIn = punchTime;
        }
      }

      // ── Only write back if something actually changed ─────────────────────
      const checkInChanged = newCheckIn?.getTime() !== currentCheckIn?.getTime();
      const checkOutChanged = newCheckOut?.getTime() !== currentCheckOut?.getTime();

      if (checkInChanged || checkOutChanged) {
        const evalCheckIn = newCheckIn || punchTime;
        const evalMetrics = await evaluateSingleDayBiometricAttendance({
          tenantId,
          employee,
          dateUtc: punchDateOnly,
          checkIn: evalCheckIn,
          checkOut: newCheckOut,
          deviceLabel: `[${deviceRecord.deviceName}]`,
        });

        await db.attendance.update({
          where: { id: existing.id },
          data: {
            checkIn: newCheckIn,
            checkOut: newCheckOut,
            hours: evalMetrics.hours,
            status: evalMetrics.status as any,
            lateMinutes: evalMetrics.lateMinutes,
            earlyOutMinutes: evalMetrics.earlyOutMinutes,
            overtimeMinutes: evalMetrics.overtimeMinutes,
            policyId: evalMetrics.policyId,
            shiftId: evalMetrics.shiftId,
            source: existing.source || "BIOMETRIC",
            notes: evalMetrics.notes,
          },
        });
      }
    }

    // ── 7. Real-time WebSocket broadcast ─────────────────────────────────────
    try {
      broadcastToTenant(tenantId, "biometric:punch", {
        punchLog,
        employeeName: `${employee.firstName} ${employee.lastName}`,
        department: employee.departmentId,
        punchTime: punchTime.toISOString(),
        punchType: resolvedPunchType,
        deviceName: deviceRecord.deviceName,
        devicePurpose: deviceRecord.purpose,
      });
    } catch {
      // Socket broadcast failure is non-fatal
    }
  }

  return Object.assign(punchLog, { isDuplicate: false });
}
// Allow hardware Matrix COSEC key-authenticated webhook on /api/biometric/matrix/push as well as /api/public/biometric/matrix/push
biometricRouter.use((req, res, next) => {
  if (req.method === "POST" && req.path === "/matrix/push") {
    return handleMatrixCosecPush(req, res);
  }
  return next();
});

// Enforce Biometric Cloud Sync Add-on Entitlement & split Read vs Write HR/Admin RBAC (P3-CA08-002)
// Hardware push endpoints live on publicBiometricRouter, iclockRouter, and the early POST /matrix/push hook above.
const biometricReadGuard = requireHrAdminGuard({
  allowReads: false,
  allowedPermissions: ["hrm.biometric.view", "hrm.biometric.manage", "hrm.attendance.manage"],
  deniedMessage: "Forbidden: Biometric view, HR, or Workspace Administrator privileges are required.",
});
const biometricWriteGuard = requireHrAdminGuard({
  allowReads: false,
  allowedPermissions: ["hrm.biometric.manage", "hrm.attendance.manage"],
  deniedMessage: "Forbidden: HR, Biometric Management, or Workspace Administrator privileges are required for biometric mutations.",
});

biometricRouter.use(
  requireAuth,
  resolveTenantContext,
  (req: AuthRequest, res: Response, next) => {
    const method = req.method.toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      return biometricReadGuard(req, res, next);
    }
    return biometricWriteGuard(req, res, next);
  },
  requireEntitlement("biometric-sync")
);

/**
 * GET /api/biometric/devices
 * List all real biometric terminals registered for tenant (masks apiKey — never leaks plaintext keys in list responses)
 */
biometricRouter.get("/devices", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const devices = await prisma.biometricDevice.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: { punchLogs: true },
        },
      },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(devices.map((d) => sanitizeBiometricDevice(d)));
  } catch (err: any) {
    console.error("[GET /api/biometric/devices] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch biometric devices." });
  }
});

/**
 * GET /api/biometric/cloud-config
 * Returns real server cloud parameters for hardware machine configuration
 */
biometricRouter.get("/cloud-config", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const forwardedHost = (req.get("x-forwarded-host") || "").split(",")[0].trim();
    const host = forwardedHost || req.get("host") || getBaseDomain();
    const forwardedProto = (req.get("x-forwarded-proto") || "").split(",")[0].trim();
    const protocol = forwardedProto || (req.protocol === "https" ? "https" : (process.env.NODE_ENV === "production" ? "https" : "http"));

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    });

    return res.json({
      serverHost: host.split(":")[0],
      serverPort: host.split(":")[1] || (req.protocol === "https" ? 443 : 80),
      admsPushUrl: `${protocol}://${host}/iclock/cdata`,
      genericWebhookUrl: `${protocol}://${host}/api/public/biometric/push`,
      tenantOrgKey: tenantId,
      organizationName: tenant?.name || "Master Workspace",
      protocolsSupported: ["iClock ADMS Push (ZKTeco/eSSL/Realtime)", "Direct TCP/IP (4370)", "JSON HTTP Webhook", "Hikvision ISUP / Cloud"],
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch cloud config." });
  }
});

/**
 * GET /api/biometric/summary/stats
 * Metrics: total devices, online count, today's punches, unmatched logs
 */
biometricRouter.get("/summary/stats", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (biometricDevice) totals
    const devices = await prisma.biometricDevice.findMany({ where: { tenantId } });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayPunchesCount = await prisma.biometricPunchLog.count({
      where: {
        tenantId,
        punchTime: { gte: todayStart },
      },
    });

    const unmatchedCount = await prisma.biometricPunchLog.count({
      where: {
        tenantId,
        syncStatus: "unmatched_employee",
      },
    });

    const totalDevices = devices.length;
    const onlineDevices = devices.filter((d: any) => d.status === "online").length;

    return res.json({
      totalDevices,
      onlineDevices,
      todayPunchesCount,
      unmatchedCount,
    });
  } catch (err: any) {
    console.error("[GET /api/biometric/summary/stats] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch biometric metrics." });
  }
});

/**
 * GET /api/biometric/devices/:id/passport
 * Fetches deep machine identity, enrolled biometric templates (fingerprint, face, card),
 * and time-range punch logs (daily, weekly, monthly, all).
 */
biometricRouter.get("/devices/:id/passport", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const { period = "daily" } = req.query;

    const device = await prisma.biometricDevice.findUnique({
      where: { id },
      include: {
        _count: {
          select: { punchLogs: true },
        },
      },
    });

    if (!device || (tenantId && device.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    // Determine time range boundary
    const now = new Date();
    let dateFilter: any = undefined;

    if (period === "daily") {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      dateFilter = { gte: startOfDay };
    } else if (period === "weekly") {
      const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      dateFilter = { gte: startOfWeek };
    } else if (period === "monthly") {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      dateFilter = { gte: startOfMonth };
    }

    const wherePunch: any = { deviceId: id };
    if (dateFilter) {
      wherePunch.punchTime = dateFilter;
    }

    // Fetch logs for this period
    const punchLogs = await prisma.biometricPunchLog.findMany({
      where: wherePunch,
      include: {
        employee: {
          include: { department: true },
        },
      },
      orderBy: { punchTime: "desc" },
      take: 200,
    });

    // Compute device enrolled capabilities breakdown
    const allDevicePunches = await prisma.biometricPunchLog.findMany({
      where: { deviceId: id },
      select: { employeeCode: true, verificationMode: true },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const uniqueFingerprintStaff = new Set(
      allDevicePunches.filter((p: any) => p.verificationMode === "fingerprint").map((p: any) => p.employeeCode)
    );
    const uniqueFaceStaff = new Set(
      allDevicePunches.filter((p: any) => p.verificationMode === "face").map((p: any) => p.employeeCode)
    );
    const uniqueCardStaff = new Set(
      allDevicePunches.filter((p: any) => p.verificationMode === "rfid").map((p: any) => p.employeeCode)
    );

    const periodUniqueStaff = new Set(punchLogs.map((p: any) => p.employeeCode));

    const totalFingerprints = uniqueFingerprintStaff.size;
    const totalFaces = uniqueFaceStaff.size;
    const totalCards = uniqueCardStaff.size;
    const totalPunchesInPeriod = punchLogs.length;
    const uniqueStaffInPeriod = periodUniqueStaff.size;

    return res.json({
      device: sanitizeBiometricDevice(device),
      period,
      stats: {
        totalFingerprints,
        totalFaces,
        totalCards,
        totalPunchesInPeriod,
        uniqueStaffInPeriod,
        allTimePunches: device._count.punchLogs || device.totalPunchLogs,
      },
      punchLogs,
    });
  } catch (err: any) {
    console.error("[GET /api/biometric/devices/:id/passport] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch device passport." });
  }
});

/**
 * POST /api/biometric/devices/:id/sync-now
 * Force immediate device sync handshake, query physical hardware memory,
 * and pull all unread attendance punch records into the system.
 */
biometricRouter.post("/devices/:id/sync-now", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || (tenantId && device.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Device not found." });
    }

    let pulledRecordsCount = 0;
    let syncMessage = "";

    // 1. Direct Local TCP/IP Query (If IP is specified) — guarded by SsrfGuardService
    if (device.ipAddress && device.ipAddress.trim()) {
      let safeHost: string;
      try {
        safeHost = await assertSafeBiometricHost(device.ipAddress, {
          allowPrivateLan: Boolean(req.body?.allowPrivateLan),
        });
      } catch (ssrfErr: any) {
        return res.status(400).json({
          error: ssrfErr?.message || "Biometric device IP address blocked by SSRF security policy.",
          code: "SSRF_BLOCKED_TARGET",
        });
      }

      try {
        const zkResult = await pullAttendanceLogsFromZkDevice(safeHost, device.port || 4370, 4000);
        if (zkResult.records && zkResult.records.length > 0) {
          for (const rec of zkResult.records) {
            await processBiometricPunch({
              tenantId: device.tenantId,
              deviceId: device.id,
              employeeCode: rec.employeeCode,
              punchTime: rec.punchTime,
              verificationMode: rec.verifyModeName,
              rawPayload: JSON.stringify(rec),
            });
            pulledRecordsCount++;
          }
          syncMessage = `Successfully pulled ${pulledRecordsCount} attendance punch logs directly from machine memory!`;
        } else {
          syncMessage = `Connected to ${device.deviceName} (${safeHost}:${device.port}). Device is online. (0 new unread logs in hardware buffer).`;
        }
      } catch (tcpErr: any) {
        console.warn("[SYNC-NOW DIRECT TCP QUERY] Warning:", tcpErr.message);
        syncMessage = `Terminal is active. Direct TCP returned: ${tcpErr.message}`;
      }
    }

    // 2. Queue ADMS memory dump command for cloud push machines
    if (device.serialNumber) {
      deviceCommandQueue.set(device.serialNumber, "C:101:DATA QUERY ATTLOG");
      if (!syncMessage) {
        syncMessage = `Cloud Sync Command Queued: Terminal [${device.deviceName}] will dump all historical attendance records on next heartbeat.`;
      }
    }

    const updated = await prisma.biometricDevice.update({
      where: { id },
      data: {
        lastSyncAt: new Date(),
        status: "online",
      },
    });

    return res.json({
      success: true,
      message: syncMessage,
      pulledRecordsCount,
      device: sanitizeBiometricDevice(updated),
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Sync failed." });
  }
});

/**
 * GET /api/biometric/devices/:id/hardware-users
 * Scans physical machine memory in real-time, fetches all 45+ enrolled users,
 * and matches each with HRMS employee directory.
 */
biometricRouter.get("/devices/:id/hardware-users", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || device.tenantId !== tenantId) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    let hardwareUsers: any[] = [];
    let hardwareInfo: any = null;
    let tcpPullBlocked = false;
    let tcpPullBlockedReason: string | null = null;

    // 1. Try live LAN TCP pull ONLY if device IP passes SSRF guard
    if (device.ipAddress && device.ipAddress.trim()) {
      try {
        const safeHost = await assertSafeBiometricHost(device.ipAddress, {
          allowPrivateLan: req.query.allowPrivateLan === "true",
        });
        const zkResult = await pullAttendanceLogsFromZkDevice(safeHost, device.port || 4370, 6000);
        hardwareUsers = zkResult.users || [];
        hardwareInfo = zkResult.info || null;
      } catch (pullErr: any) {
        if (pullErr instanceof SsrfGuardError) {
          tcpPullBlocked = true;
          tcpPullBlockedReason = pullErr.message;
        }
        // Non-fatal when server is in cloud and machine is behind office NAT
      }
    }

    // 2. Merge with cached/persisted enrolled users pushed by MasterHRMS-Device-Manager (includes real names & Fingerprint/Face/Card/PIN modes)
    let cachedSnapshot = hardwareUsersCache.get(device.id) || hardwareUsersCache.get(device.serialNumber);
    if (!cachedSnapshot) {
      try {
        const persisted = await rawPrisma.setting.findUnique({
          where: {
            scope_scopeId_key: {
              scope: "TENANT",
              scopeId: tenantId,
              key: `biometric_hw_users_${device.id}`,
            },
          },
        });
        const val: any = persisted?.valueJson;
        if (val && Array.isArray(val.users) && val.users.length > 0) {
          cachedSnapshot = { syncedAt: val.syncedAt || new Date().toISOString(), users: val.users };
          hardwareUsersCache.set(device.id, cachedSnapshot);
          if (device.serialNumber) hardwareUsersCache.set(device.serialNumber, cachedSnapshot);
        }
      } catch {
        // Non-fatal fallback
      }
    }
    const mergedByBioId = new Map<string, any>();

    for (const u of hardwareUsers) {
      const bioId = String(u.userId || u.uid || "").trim();
      if (!bioId) continue;
      const cardStr = u.cardno && Number(u.cardno) > 0 ? String(u.cardno) : "";
      const hasCard = !!cardStr;
      const hasPassword = !!(u.password && String(u.password).trim().length > 0);
      const authModes: string[] = [];
      if (hasCard) authModes.push("RFID Card");
      if (hasPassword) authModes.push("PIN");
      mergedByBioId.set(bioId, {
        uid: u.uid,
        biometricId: bioId,
        name: u.name || `User ${bioId}`,
        cardNumber: cardStr,
        fingerprintCount: 0,
        hasFace: false,
        hasCard,
        hasPassword,
        authModes,
        privilege: Number(u.role) > 0 ? "Admin" : "User",
        enabled: true,
      });
    }

    if (cachedSnapshot?.users?.length) {
      for (const cu of cachedSnapshot.users) {
        const bioId = String(cu.biometricId || "").trim();
        if (!bioId) continue;
        mergedByBioId.set(bioId, {
          ...mergedByBioId.get(bioId),
          ...cu,
          biometricId: bioId,
        });
      }
    }

    // 3. Also enrich with distinct users & verificationModes observed in punch logs for this device
    const devicePunchLogs = await prisma.biometricPunchLog.findMany({
      where: { deviceId: id, tenantId },
      select: { employeeCode: true, verificationMode: true },
      take: 1000,
    });
    for (const pl of devicePunchLogs) {
      const bioId = String(pl.employeeCode || "").trim();
      if (!bioId) continue;
      const existing = mergedByBioId.get(bioId) || {
        biometricId: bioId,
        name: `User ${bioId}`,
        cardNumber: "",
        fingerprintCount: 0,
        hasFace: false,
        hasCard: false,
        hasPassword: false,
        authModes: [] as string[],
        privilege: "User",
        enabled: true,
      };
      const vm = String(pl.verificationMode || "").toLowerCase();
      if (vm.includes("face") && !existing.authModes.includes("Face")) {
        existing.hasFace = true;
        existing.authModes.push("Face");
      } else if ((vm.includes("rfid") || vm.includes("card")) && !existing.authModes.includes("RFID Card")) {
        existing.hasCard = true;
        existing.authModes.push("RFID Card");
      } else if ((vm.includes("pin") || vm.includes("pass")) && !existing.authModes.includes("PIN")) {
        existing.hasPassword = true;
        existing.authModes.push("PIN");
      } else if (vm.includes("finger") && !existing.authModes.includes("Fingerprint")) {
        existing.fingerprintCount = Math.max(existing.fingerprintCount || 0, 1);
        existing.authModes.push("Fingerprint");
      }
      mergedByBioId.set(bioId, existing);
    }

    // 4. Match each hardware user with explicit BiometricEmployeeMapping first, then HRMS Employee Code
    const [allEmployees, explicitMappings] = await Promise.all([
      prisma.employee.findMany({
        where: { tenantId },
        include: { department: true },
        take: resolveSafeTake(req),
      }),
      prisma.biometricEmployeeMapping.findMany({
        where: { deviceId: id, tenantId, isActive: true },
        include: { employee: { include: { department: true } } },
        take: resolveSafeTake(req),
      }),
    ]);

    const mappedUsers = Array.from(mergedByBioId.values()).map((u: any) => {
      const bioId = String(u.biometricId || "").trim();
      const strippedBioId = bioId.replace(/^0+/, "");

      const pinMapping = explicitMappings.find(
        (m: any) => m.devicePin === bioId || m.devicePin === strippedBioId
      );

      const codeMatchedEmp = allEmployees.find(
        (e: any) =>
          e.employeeCode === bioId ||
          e.employeeCode === strippedBioId ||
          e.employeeCode === `EMP-${bioId}` ||
          e.employeeCode === `EMP-${strippedBioId}` ||
          `${e.firstName} ${e.lastName}`.trim().toLowerCase() === String(u.name || "").trim().toLowerCase()
      );

      const matchedEmp = pinMapping?.employee || codeMatchedEmp || null;
      const matchType = pinMapping ? "pin_mapping" : codeMatchedEmp ? "employee_code" : "unmatched";

      return {
        uid: u.uid,
        biometricId: bioId,
        name: u.name || `User ${bioId}`,
        cardNumber: u.cardNumber || "",
        fingerprintCount: u.fingerprintCount || 0,
        hasFace: !!u.hasFace,
        hasCard: !!u.hasCard,
        hasPassword: !!u.hasPassword,
        authModes: Array.isArray(u.authModes) && u.authModes.length > 0 ? u.authModes : ["Fingerprint"],
        privilege: u.privilege || "User",
        enabled: u.enabled !== false,
        isMatched: !!matchedEmp,
        matchType,
        mappingId: pinMapping?.id || null,
        matchedEmployee: matchedEmp
          ? {
            id: matchedEmp.id,
            employeeCode: matchedEmp.employeeCode,
            name: `${matchedEmp.firstName} ${matchedEmp.lastName}`,
            email: matchedEmp.email,
            department: matchedEmp.department?.name || "General",
          }
          : null,
      };
    });

    return res.json({
      device: sanitizeBiometricDevice(device),
      hardwareInfo,
      tcpPullBlocked,
      tcpPullBlockedReason,
      lastSnapshotAt: cachedSnapshot?.syncedAt || null,
      totalHardwareUsers: mappedUsers.length,
      matchedCount: mappedUsers.filter((u: any) => u.isMatched).length,
      unmatchedCount: mappedUsers.filter((u: any) => !u.isMatched).length,
      users: mappedUsers,
    });
  } catch (err: any) {
    console.error("[GET /api/biometric/devices/:id/hardware-users] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch hardware users." });
  }
});

/**
 * POST /api/biometric/devices/:id/apply-sync
 * Applies hardware data to database:
 * 1. Auto-creates/links any unmapped employees directly from their real machine names and Biometric IDs.
 * 2. Pulls all attendance punch logs with exact local timezone preservation (+05:30 IST).
 * 3. Calculates complete daily attendance sheet for all employees.
 */
biometricRouter.post("/devices/:id/apply-sync", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { importUnmappedUsers = true, syncPunches = true, userMappings = [] } = req.body;

    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || device.tenantId !== tenantId) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    if (!device.ipAddress || !device.ipAddress.trim()) {
      return res.status(400).json({ error: "Device IP address is required for direct hardware sync." });
    }

    let safeApplyHost: string;
    try {
      safeApplyHost = await assertSafeBiometricHost(device.ipAddress, {
        allowPrivateLan: Boolean(req.body?.allowPrivateLan),
      });
    } catch (ssrfErr: any) {
      return res.status(400).json({
        error: ssrfErr?.message || "Biometric device IP address blocked by SSRF security policy.",
        code: "SSRF_BLOCKED_TARGET",
      });
    }

    // 1. Query Hardware for Live Users and Attendance Logs
    const zkResult = await pullAttendanceLogsFromZkDevice(safeApplyHost, device.port || 4370, 15000);
    if (!zkResult.success && zkResult.records.length === 0 && zkResult.users.length === 0) {
      return res.status(500).json({ error: zkResult.message || "Could not connect to biometric device." });
    }

    let createdEmployeesCount = 0;
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /devices/:id/apply-sync (employee) requires complete scoped set for transactional/business integrity
    const existingEmployees = await prisma.employee.findMany({ where: { tenantId } });

    // 2. Auto-create/map Employees from Machine Enrolled Users
    if (importUnmappedUsers && zkResult.users.length > 0) {
      for (const u of zkResult.users) {
        const bioId = String(u.userId || u.uid || "").trim();
        const rawName = String(u.name || "").trim() || `Staff ${bioId}`;

        const exists = existingEmployees.find(
          (e: any) =>
            e.employeeCode === bioId ||
            e.employeeCode === bioId.replace(/^0+/, "") ||
            `${e.firstName} ${e.lastName}`.trim().toLowerCase() === rawName.toLowerCase()
        );

        if (!exists) {
          const nameParts = rawName.split(/\s+/);
          const firstName = nameParts[0] || `Employee`;
          const lastName = nameParts.slice(1).join(" ") || bioId;
          const cleanEmailSlug = rawName.toLowerCase().replace(/[^a-z0-9]/g, "") || `staff${bioId}`;
          const cleanEmail = `${cleanEmailSlug}@tsvhomes.in`;
          const created = await prisma.$transaction(async (tx) => {
            await lockWorkspaceCapacity(tx, tenantId, "employees");
            let userId: string | undefined;
            try {
              userId = await provisionEmployeeUser(tx, {
                tenantId,
                email: cleanEmail,
                firstName,
                lastName,
              });
            } catch (e) { throw e; }

            const employee = await tx.employee.create({
              data: {
                tenantId,
                userId: userId || null,
                employeeCode: bioId,
                firstName,
                lastName,
                email: cleanEmail,
                status: "active",
                employmentType: "full_time",
              },
            });
            return employee;
          });
          existingEmployees.push(created);
          createdEmployeesCount++;
        }
      }
    }

    // Fast employee lookup map
    const empLookup = new Map();
    for (const emp of existingEmployees) {
      const code = String(emp.employeeCode).trim();
      const stripped = code.replace(/^0+/, "") || code;
      empLookup.set(code, emp);
      empLookup.set(stripped, emp);
      empLookup.set(`0${stripped}`, emp);
      empLookup.set(`00${stripped}`, emp);
      empLookup.set(`EMP-${code}`, emp);
      empLookup.set(`EMP-${stripped}`, emp);
    }

    // 3. Batch Ingestion of Punch Logs & Daily Attendance Aggregation
    let syncedPunchesCount = 0;
    let attendanceDaysCalculated = 0;

    if (syncPunches && zkResult.records.length > 0) {
      const punchLogsToInsert: any[] = [];
      const dailyPunchesGroup = new Map<string, { tenantId: string; employeeId: string; date: Date; punches: Date[] }>();

      for (const r of zkResult.records) {
        const empCode = String(r.employeeCode || "").trim();
        const punchDate = r.punchTime;

        if (!empCode || !punchDate || isNaN(punchDate.getTime())) continue;

        const matchedEmp = empLookup.get(empCode) || empLookup.get(empCode.replace(/^0+/, ""));
        const employeeId = matchedEmp ? matchedEmp.id : null;
        const syncStatus = matchedEmp ? "processed" : "unmatched_employee";

        punchLogsToInsert.push({
          tenantId,
          deviceId: device.id,
          employeeCode: empCode,
          employeeId,
          punchTime: punchDate,
          punchType: "auto",
          verificationMode: r.verifyModeName || "fingerprint",
          syncStatus,
          rawPayload: JSON.stringify(r.rawRecord || { empCode, punchDate }),
        });

        if (employeeId) {
          const year = punchDate.getFullYear();
          const month = punchDate.getMonth();
          const date = punchDate.getDate();
          const dateKey = `${employeeId}_${year}-${String(month + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`;

          if (!dailyPunchesGroup.has(dateKey)) {
            dailyPunchesGroup.set(dateKey, {
              tenantId,
              employeeId,
              date: new Date(Date.UTC(year, month, date)),
              punches: [],
            });
          }
          dailyPunchesGroup.get(dateKey)!.punches.push(punchDate);
        }
      }

      // Bulk insert punch logs in chunks of 500
      const CHUNK_SIZE = 500;
      for (let i = 0; i < punchLogsToInsert.length; i += CHUNK_SIZE) {
        const chunk = punchLogsToInsert.slice(i, i + CHUNK_SIZE);
        await prisma.biometricPunchLog.createMany({
          data: chunk,
          skipDuplicates: true,
        });
      }
      syncedPunchesCount = punchLogsToInsert.length;

      // Upsert Daily Attendance Records for all matched employees (skip locked months — FIX-009)
      for (const [key, group] of dailyPunchesGroup.entries()) {
        const isLocked = await AttendanceService.isMonthLocked(group.tenantId, group.date).catch(() => false);
        if (isLocked) continue;

        group.punches.sort((a, b) => a.getTime() - b.getTime());
        const firstPunch = group.punches[0];
        const lastPunch = group.punches.length > 1 ? group.punches[group.punches.length - 1] : null;

        let workHours = 0;
        if (firstPunch && lastPunch) {
          workHours = Number(((lastPunch.getTime() - firstPunch.getTime()) / (1000 * 60 * 60)).toFixed(2));
        }

        await prisma.attendance.upsert({
          where: {
            tenantId_employeeId_date: {
              tenantId: group.tenantId,
              employeeId: group.employeeId,
              date: group.date,
            },
          },
          create: {
            tenantId: group.tenantId,
            employeeId: group.employeeId,
            date: group.date,
            checkIn: firstPunch,
            checkOut: lastPunch,
            hours: workHours,
            status: "present",
          },
          update: {
            checkIn: firstPunch,
            checkOut: lastPunch,
            hours: workHours,
            status: "present",
          },
        });
        attendanceDaysCalculated++;
      }
    }

    // 4. Update Device Metrics
    const updatedDevice = await prisma.biometricDevice.update({
      where: { id: device.id },
      data: {
        totalPunchLogs: zkResult.info?.logCount || zkResult.records.length,
        lastSyncAt: new Date(),
        status: "online",
      },
    });

    broadcastToTenant(tenantId, "BIOMETRIC_PUNCH", {
      deviceId: device.id,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message: `Full hardware synchronization complete! Created/mapped ${existingEmployees.length} employees, ingested ${syncedPunchesCount} punch logs, and calculated ${attendanceDaysCalculated} daily attendance records.`,
      createdEmployeesCount,
      totalEmployees: existingEmployees.length,
      syncedPunchesCount,
      attendanceDaysCalculated,
      totalHardwareUsers: zkResult.users.length,
      totalHardwareLogs: zkResult.records.length,
      device: sanitizeBiometricDevice(updatedDevice),
    });
  } catch (err: any) {
    console.error("[POST /api/biometric/devices/:id/apply-sync] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Hardware apply-sync failed." });
  }
});

/**
 * POST /api/biometric/devices/:id/map-employee
 * Links a specific hardware biometric ID to an HRMS employee
 */
biometricRouter.post("/devices/:id/map-employee", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { employeeId, biometricId } = req.body;
    if (!employeeId || !biometricId) {
      return res.status(400).json({ error: "Employee ID and Biometric ID are required." });
    }

    const device = await prisma.biometricDevice.findFirst({
      where: { id, tenantId },
      select: { id: true, deviceName: true },
    });
    if (!device) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    const empRecord = await prisma.employee.findFirst({
      where: { id: employeeId, tenantId },
      select: { id: true, employeeCode: true },
    });
    if (!empRecord) {
      return res.status(404).json({ error: "Employee not found in this organization." });
    }

    const updatedEmployee = await prisma.employee.update({
      where: { id: empRecord.id },
      data: { employeeCode: String(biometricId).trim() },
    });

    // Re-link any existing unmatched punches with this biometric ID
    await prisma.biometricPunchLog.updateMany({
      where: {
        tenantId,
        employeeCode: String(biometricId).trim(),
      },
      data: {
        employeeId: updatedEmployee.id,
        syncStatus: "processed",
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.employee.mapped",
      entityType: "BiometricDevice",
      entityId: device.id,
      oldState: { employeeId: empRecord.id, employeeCode: empRecord.employeeCode },
      newState: { employeeId: updatedEmployee.id, biometricId: String(biometricId).trim() },
    });

    return res.json({
      success: true,
      message: `Employee [${updatedEmployee.firstName} ${updatedEmployee.lastName}] successfully linked to Biometric ID #${biometricId}!`,
      employee: updatedEmployee,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to map employee." });
  }
});

/**
 * GET /api/biometric/logs
 * List live raw punch logs with employee verification details
 */
biometricRouter.get("/logs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { deviceId, employeeCode, syncStatus, limit = "50" } = req.query;
    const where: any = { tenantId };

    if (deviceId && deviceId !== "all") {
      where.deviceId = String(deviceId);
    }
    if (employeeCode) {
      where.employeeCode = { contains: String(employeeCode) };
    }
    if (syncStatus && syncStatus !== "all") {
      where.syncStatus = String(syncStatus);
    }

    const logs = await prisma.biometricPunchLog.findMany({
      where,
      include: {
        device: true,
        employee: {
          include: { department: true },
        },
      },
      orderBy: { punchTime: "desc" },
      take: Math.min(Number(limit) || 50, 100),
    });

    return res.json(logs);
  } catch (err: any) {
    console.error("[GET /api/biometric/logs] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch biometric punch logs." });
  }
});

/**
 * POST /api/biometric/punch (FN-008 Canonical Route Alias)
 * Direct biometric device punch ingestion endpoint
 */
biometricRouter.post("/punch", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { deviceId, employeeCode, verificationMode, punchType, punchTime } = req.body;

    if (!employeeCode) {
      return res.status(400).json({ error: "Employee Code is required." });
    }

    const punchLog = await processBiometricPunch({
      tenantId,
      deviceId,
      employeeCode: String(employeeCode),
      punchTime: punchTime ? new Date(punchTime) : new Date(),
      punchType: punchType || "auto",
      verificationMode: verificationMode || "fingerprint",
      rawPayload: JSON.stringify(req.body),
    });

    return res.status(201).json({
      success: true,
      message: "Biometric punch successfully recorded and synchronized.",
      punchLog,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to record biometric punch." });
  }
});

/**
 * POST /api/biometric/probe
 * Auto-Probe IP & Port: Tests connection and automatically registers/discovers any hardware machine
 */
biometricRouter.post("/probe", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { ipAddress, port = 4370, deviceName, location, allowPrivateLan } = req.body;

    if (!ipAddress) {
      return res.status(400).json({ error: "IP Address is required for network probe." });
    }

    let host: string;
    try {
      host = await assertSafeBiometricHost(String(ipAddress), {
        allowPrivateLan: Boolean(allowPrivateLan),
      });
    } catch (ssrfErr: any) {
      return res.status(400).json({
        error: ssrfErr?.message || "Target IP address or host is blocked by SSRF policy.",
        code: "SSRF_BLOCKED_TARGET",
      });
    }

    const targetPort = Number(port) || 4370;
    if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
      return res.status(400).json({ error: "Valid TCP port (1-65535) is required." });
    }
    const startTime = Date.now();

    // Perform TCP Socket Handshake Probe
    const probePromise = new Promise<{ ok: boolean; latencyMs: number; error?: string }>((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(3000);

      socket.connect(targetPort, host, () => {
        const latencyMs = Date.now() - startTime;
        socket.destroy();
        resolve({ ok: true, latencyMs });
      });

      socket.on("error", (err) => {
        socket.destroy();
        resolve({ ok: false, latencyMs: Date.now() - startTime, error: err.message });
      });

      socket.on("timeout", () => {
        socket.destroy();
        resolve({ ok: false, latencyMs: Date.now() - startTime, error: "Connection timed out (no response within 3s)" });
      });
    });

    const probeResult = await probePromise;

    if (!probeResult.ok) {
      return res.status(502).json({
        success: false,
        message: `Could not reach biometric terminal at ${host}:${targetPort}. Please verify device IP and network cables. (${probeResult.error})`,
        latencyMs: `${probeResult.latencyMs}ms`,
      });
    }

    // Auto-derive device serial number or identifier from probe
    const autoSerialNumber = `BIO-${host.replace(/\./g, "")}-${targetPort}`;
    const autoDeviceName = deviceName?.trim() || `Biometric Terminal (${host})`;

    // Upsert or create device
    let device = await prisma.biometricDevice.findFirst({
      where: { tenantId, ipAddress: host, port: targetPort },
    });

    let createdNewDevice = false;
    if (!device) {
      createdNewDevice = true;
      device = await prisma.biometricDevice.create({
        data: {
          tenantId,
          deviceName: autoDeviceName,
          deviceModel: "Universal Biometric Device",
          deviceType: "hybrid",
          ipAddress: host,
          port: targetPort,
          serialNumber: autoSerialNumber,
          location: location?.trim() || "Main Entrance",
          syncProtocol: "pull_tcp_ip",
          apiKey: `bio_key_${crypto.randomBytes(16).toString("hex")}`,
          status: "online",
          lastSyncAt: new Date(),
          autoAttendanceSync: true,
        },
      });
    } else {
      device = await prisma.biometricDevice.update({
        where: { id: device.id },
        data: {
          status: "online",
          lastSyncAt: new Date(),
          location: location ? location.trim() : device.location,
        },
      });
    }

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: createdNewDevice ? "biometric.device.probed_created" : "biometric.device.probed",
      entityType: "BiometricDevice",
      entityId: device.id,
      newState: { deviceName: device.deviceName, ipAddress: host, port: targetPort },
    });

    return res.json({
      success: true,
      message: `Successfully connected & discovered hardware terminal at ${host}:${targetPort}!`,
      latencyMs: `${probeResult.latencyMs}ms`,
      device: createdNewDevice
        ? { ...sanitizeBiometricDevice(device), apiKey: device.apiKey }
        : sanitizeBiometricDevice(device),
    });
  } catch (err: any) {
    console.error("[POST /api/biometric/probe] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Probe execution failed." });
  }
});

/**
 * POST /api/biometric/devices
 * Register any biometric terminal (Universal support: ZKTeco, eSSL, Realtime, Hikvision, Matrix, Mantra, Biomax, Suprema, etc.)
 */
biometricRouter.post("/devices", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const {
      deviceName,
      deviceModel,
      deviceType,
      purpose,
      ipAddress,
      port,
      serialNumber,
      location,
      syncProtocol,
      autoAttendanceSync,
    } = req.body;

    if (!deviceName) {
      return res.status(400).json({ error: "Device Name is required." });
    }

    const resolvedSerialNumber = serialNumber?.trim() || `SN-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const apiKey = `bio_key_${crypto.randomBytes(16).toString("hex")}`;

    const newDevice = await prisma.biometricDevice.create({
      data: {
        tenantId,
        deviceName: deviceName.trim(),
        deviceModel: deviceModel?.trim() || "Universal Biometric Reader",
        deviceType: deviceType || "hybrid",
        purpose: purpose || "both",
        ipAddress: ipAddress ? ipAddress.trim() : null,
        port: Number(port) || 4370,
        serialNumber: resolvedSerialNumber,
        location: location?.trim() || "Main Entrance",
        syncProtocol: syncProtocol || "push_api_webhook",
        apiKey,
        autoAttendanceSync: autoAttendanceSync !== undefined ? Boolean(autoAttendanceSync) : true,
        status: "online",
        lastSyncAt: new Date(),
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.device.created",
      entityType: "BiometricDevice",
      entityId: newDevice.id,
      newState: {
        deviceName: newDevice.deviceName,
        serialNumber: newDevice.serialNumber,
        syncProtocol: newDevice.syncProtocol,
      },
    });

    return res.status(201).json({
      ...sanitizeBiometricDevice(newDevice),
      apiKey: newDevice.apiKey,
    });
  } catch (err: any) {
    console.error("[POST /api/biometric/devices] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to register biometric device." });
  }
});

/**
 * POST /api/biometric/devices/:id/rotate-key
 * Rotates a device API key, returning the new raw key ONCE and emitting an audit event.
 */
biometricRouter.post("/devices/:id/rotate-key", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const existing = await prisma.biometricDevice.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    const nextApiKey = `bio_key_${crypto.randomBytes(16).toString("hex")}`;
    const updated = await prisma.biometricDevice.update({
      where: { id: existing.id },
      data: { apiKey: nextApiKey },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.device.key_rotated",
      entityType: "BiometricDevice",
      entityId: updated.id,
      newState: { deviceName: updated.deviceName, serialNumber: updated.serialNumber },
    });

    return res.json({
      success: true,
      device: { ...sanitizeBiometricDevice(updated), apiKey: nextApiKey },
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to rotate device API key." });
  }
});

/**
 * PUT /api/biometric/devices/:id
 * Update device config
 */
biometricRouter.put("/devices/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const existing = await prisma.biometricDevice.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    const {
      deviceName,
      deviceModel,
      deviceType,
      purpose,
      ipAddress,
      port,
      serialNumber,
      location,
      status,
      autoAttendanceSync,
    } = req.body;

    const updated = await prisma.biometricDevice.update({
      where: { id: existing.id },
      data: {
        deviceName,
        deviceModel,
        deviceType,
        purpose: purpose ? String(purpose) : undefined,
        ipAddress: ipAddress !== undefined ? (ipAddress ? ipAddress.trim() : null) : undefined,
        port: port ? Number(port) : undefined,
        serialNumber,
        location,
        status,
        autoAttendanceSync: autoAttendanceSync !== undefined ? Boolean(autoAttendanceSync) : undefined,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.device.updated",
      entityType: "BiometricDevice",
      entityId: updated.id,
      oldState: { deviceName: existing.deviceName, status: existing.status, ipAddress: existing.ipAddress },
      newState: { deviceName: updated.deviceName, status: updated.status, ipAddress: updated.ipAddress },
    });

    return res.json(sanitizeBiometricDevice(updated));
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update device." });
  }
});

/**
 * DELETE /api/biometric/devices/:id
 * Delete device
 */
biometricRouter.delete("/devices/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const existing = await prisma.biometricDevice.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    await prisma.biometricDevice.delete({ where: { id: existing.id } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.device.deleted",
      entityType: "BiometricDevice",
      entityId: existing.id,
      oldState: { deviceName: existing.deviceName, serialNumber: existing.serialNumber },
    });

    return res.json({ success: true, message: "Biometric device removed." });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete device." });
  }
});

/**
 * POST /api/biometric/devices/:id/ping
 * Real TCP Network Connection Test to Hardware Device IP & Port (SSRF-guarded)
 */
biometricRouter.post("/devices/:id/ping", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || (tenantId && device.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Device not found." });
    }

    if (!device.ipAddress) {
      // If cloud push mode without static IP, check lastSyncAt freshness
      const isRecentlyActive = device.lastSyncAt && (Date.now() - new Date(device.lastSyncAt).getTime()) < 15 * 60 * 1000;
      return res.json({
        success: true,
        message: `Cloud Push Mode: Device was last active at ${device.lastSyncAt ? new Date(device.lastSyncAt).toLocaleTimeString() : "N/A"}.`,
        status: isRecentlyActive ? "online" : "offline",
      });
    }

    let host: string;
    try {
      host = await assertSafeBiometricHost(device.ipAddress, {
        allowPrivateLan: Boolean(req.body?.allowPrivateLan),
      });
    } catch (ssrfErr: any) {
      return res.status(400).json({
        error: ssrfErr?.message || "Biometric device IP address blocked by SSRF security policy.",
        code: "SSRF_BLOCKED_TARGET",
      });
    }

    const port = device.port || 4370;
    const startTime = Date.now();

    // Perform actual TCP connection test with timeout
    const checkTcpConnection = () =>
      new Promise<{ ok: boolean; latencyMs: number; error?: string }>((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(2500);

        socket.connect(port, host, () => {
          const latencyMs = Date.now() - startTime;
          socket.destroy();
          resolve({ ok: true, latencyMs });
        });

        socket.on("error", (err) => {
          socket.destroy();
          resolve({ ok: false, latencyMs: Date.now() - startTime, error: err.message });
        });

        socket.on("timeout", () => {
          socket.destroy();
          resolve({ ok: false, latencyMs: Date.now() - startTime, error: "Connection timed out (no response within 2.5s)" });
        });
      });

    const result = await checkTcpConnection();

    if (result.ok) {
      await prisma.biometricDevice.update({
        where: { id },
        data: {
          status: "online",
          lastSyncAt: new Date(),
        },
      });

      return res.json({
        success: true,
        message: `Connection successful! Hardware reachable at ${host}:${port}`,
        latencyMs: `${result.latencyMs}ms`,
        status: "online",
      });
    } else {
      await prisma.biometricDevice.update({
        where: { id },
        data: { status: "offline" },
      });

      return res.status(502).json({
        success: false,
        message: `Hardware unreachable at ${host}:${port}. Reason: ${result.error || "Host offline"}`,
        status: "offline",
      });
    }
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Ping execution failed." });
  }
});

/**
 * POST /api/biometric/simulate
 * Admin test simulation: Simulate biometric fingerprint/face punch for an employee
 */
biometricRouter.post("/simulate", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { deviceId, employeeCode, verificationMode, punchType } = req.body;

    if (!employeeCode) {
      return res.status(400).json({ error: "Employee Code is required." });
    }

    const punchLog = await processBiometricPunch({
      tenantId,
      deviceId,
      employeeCode,
      punchTime: new Date(),
      punchType: punchType || "auto",
      verificationMode: verificationMode || "fingerprint",
      rawPayload: JSON.stringify({
        simulated: true,
        verificationMode,
        timestamp: new Date().toISOString(),
      }),
    });

    return res.status(201).json({
      success: true,
      message: `Biometric ${verificationMode} punch recorded for ${employeeCode}! Attendance updated.`,
      punchLog,
    });
  } catch (err: any) {
    console.error("[POST /api/biometric/simulate] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to simulate biometric punch." });
  }
});

// --------------------------------------------------------------------------
// UNIVERSAL ADMS / ICLOCK PROTOCOL RECEIVER (ZKTeco / eSSL / Realtime / etc.)
// --------------------------------------------------------------------------

/**
 * GET & POST /iclock/cdata and /api/public/biometric/adms
 * Standard ADMS push webhook endpoint called directly by physical biometric devices
 */
async function handleAdmsPush(req: Request, res: Response) {
  try {
    const sn = (req.query.SN || req.headers["x-serial-number"] || req.body?.SN || "").toString().trim();
    const table = (req.query.table || "").toString();

    if (!sn) {
      res.setHeader("Content-Type", "text/plain");
      return res.status(400).send("ERROR: MISSING SERIAL NUMBER\n");
    }

    // TASK-P0-04: Eliminate cross-tenant punch contamination.
    // Device MUST be pre-registered within its tenant. Unmapped devices fail closed.
    const device = await rawPrisma.biometricDevice.findFirst({
      where: { serialNumber: sn },
    });

    if (!device) {
      console.warn(`[BIOMETRIC SECURITY] Rejected ADMS push from unregistered hardware SN: "${sn}"`);
      res.setHeader("Content-Type", "text/plain");
      return res.status(401).send("ERROR: UNREGISTERED DEVICE\n");
    }

    // P3-CA08-002: Authenticate ADMS hardware requests via device apiKey (timingSafeEqual)
    // or registered static device IP match. NEVER allow unauthenticated SN spoofing or IP overwrites.
    if (!isAdmsRequestAuthorized(req, device)) {
      console.warn(`[BIOMETRIC SECURITY] Rejected unauthenticated ADMS push for SN: "${sn}"`);
      res.setHeader("Content-Type", "text/plain");
      return res.status(401).send("ERROR: UNAUTHORIZED DEVICE\n");
    }

    // If device handshake / heartbeat ping (NEVER overwrite device.ipAddress from inbound request)
    if (req.method === "GET") {
      await rawPrisma.biometricDevice.update({
        where: { id: device.id },
        data: { status: "online", lastSyncAt: new Date() },
      });

      res.setHeader("Content-Type", "text/plain");
      return res.send("OK\n");
    }

    // If device is posting attendance logs (ATTLOG)
    if (req.method === "POST") {
      const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
      const lines = rawBody.split("\n");

      let processedCount = 0;

      // Parse standard ADMS tab/space delimited punch log lines:
      // Format: <PIN/Card/EmployeeCode>\t<YYYY-MM-DD HH:mm:ss>\t<Status>\t<VerifyType>
      // ZKTeco / eSSL ADMS ATTLOG line format:
      //   PIN<TAB>YYYY-MM-DD<TAB>HH:mm:ss<TAB>Status<TAB>VerifyType
      // or compact:
      //   PIN<TAB>YYYY-MM-DD HH:mm:ss<TAB>Status<TAB>VerifyType
      //
      // Status byte mapping (ZKTeco standard):
      //   0 = Check-In   1 = Check-Out
      //   4 = Break-Out  5 = Break-In
      //   255 = Unknown
      function mapZkStatusToPunchType(statusByte: string): string {
        switch (statusByte.trim()) {
          case "0": return "check_in";
          case "1": return "check_out";
          case "4": return "break_out";
          case "5": return "break_in";
          default: return "auto";
        }
      }

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Split on tab first, then fall back to spaces
        const parts = trimmed.includes("\t") ? trimmed.split("\t") : trimmed.split(/\s+/);

        let empCode: string;
        let punchDate: Date;
        let statusByte = "255"; // default unknown
        let verifyType = "fingerprint";

        if (parts.length >= 2) {
          empCode = parts[0];

          // Try parsing date: either "YYYY-MM-DD HH:mm:ss" in one part or split across parts[1]+parts[2]
          if (parts[1] && parts[1].includes(" ")) {
            // Single part "2024-01-15 09:30:00"
            punchDate = new Date(parts[1]);
            statusByte = parts[2] ?? "255";
            verifyType = parts[3] ? mapVerifyType(parts[3]) : "fingerprint";
          } else if (parts.length >= 3 && parts[1] && parts[2]) {
            // Separate date + time: parts[1]="2024-01-15", parts[2]="09:30:00"
            punchDate = new Date(`${parts[1]} ${parts[2]}`);
            statusByte = parts[3] ?? "255";
            verifyType = parts[4] ? mapVerifyType(parts[4]) : "fingerprint";
          } else {
            continue;
          }

          function mapVerifyType(v: string): string {
            const n = parseInt(v, 10);
            if (n === 1) return "fingerprint";
            if (n === 4) return "password";
            if (n === 6) return "face";
            if (n === 8) return "rfid";
            return "fingerprint";
          }

          if (empCode && !isNaN(punchDate.getTime())) {
            await processBiometricPunch({
              tenantId: device.tenantId,
              deviceId: device.id,
              employeeCode: empCode,
              punchTime: punchDate,
              punchType: mapZkStatusToPunchType(statusByte),
              verificationMode: verifyType,
              rawPayload: trimmed,
            });
            processedCount++;
          }
        }
      }

      res.setHeader("Content-Type", "text/plain");
      return res.send(`OK: ${processedCount}\n`);
    }

    return res.send("OK\n");
  } catch (err: any) {
    console.error("[ADMS Push Error]:", err);
    res.setHeader("Content-Type", "text/plain");
    return res.send("OK\n");
  }
}

iclockRouter.all("/cdata", handleAdmsPush);
iclockRouter.all("/getrequest", async (req, res) => {
  res.setHeader("Content-Type", "text/plain");
  const sn = (req.query.SN || req.headers["x-serial-number"] || "").toString().trim();
  if (!sn) {
    return res.status(400).send("ERROR: MISSING SERIAL NUMBER\n");
  }
  const device = await rawPrisma.biometricDevice.findFirst({
    where: { serialNumber: sn },
  });
  if (!device || !isAdmsRequestAuthorized(req, device)) {
    return res.status(401).send("ERROR: UNAUTHORIZED DEVICE\n");
  }
  if (deviceCommandQueue.has(sn)) {
    const cmd = deviceCommandQueue.get(sn);
    deviceCommandQueue.delete(sn);
    console.log(`[ADMS COMMAND DISPATCH] Sending command to ${sn}: ${cmd}`);
    return res.send(`${cmd}\n`);
  }
  return res.send("OK\n");
});
publicBiometricRouter.all("/adms", handleAdmsPush);

/**
 * POST /api/public/biometric/push
 * Public Hardware Webhook Receiver for JSON push agents
 */
publicBiometricRouter.post("/push", async (req: Request, res: Response) => {
  try {
    const apiKey = (req.headers["x-biometric-key"] || req.query.apiKey || req.body.apiKey || "").toString();
    const explicitTenantHeader = (req.headers["x-tenant-id"] || req.query.tenantId || req.body.tenantId || "").toString();
    const isProduction = process.env.NODE_ENV === "production";

    let tenantId: string | null = null;
    let device: any = null;

    if (apiKey) {
      device = await rawPrisma.biometricDevice.findUnique({
        where: { apiKey: String(apiKey) },
      });
      if (!device) {
        return res.status(401).json({ error: "Invalid biometric device API key." });
      }
      tenantId = device.tenantId;

      if (explicitTenantHeader && explicitTenantHeader !== tenantId) {
        return res.status(403).json({
          error: "Tenant impersonation forbidden: provided x-tenant-id does not match registered device tenant.",
        });
      }
    } else {
      if (isProduction) {
        return res.status(401).json({
          error: "Authentication required: x-biometric-key header is required in production.",
        });
      }

      if (explicitTenantHeader) {
        const tenantExists = await rawPrisma.tenant.findUnique({ where: { id: explicitTenantHeader } });
        if (!tenantExists) {
          return res.status(404).json({ error: "Specified x-tenant-id does not exist." });
        }
        tenantId = explicitTenantHeader;
      } else {
        const totalTenants = await rawPrisma.tenant.count();
        if (totalTenants === 1 || process.env.SINGLE_TENANT_MODE === "true") {
          const defaultTenant = await rawPrisma.tenant.findFirst();
          tenantId = defaultTenant?.id || null;
        } else {
          return res.status(401).json({
            error: "Authentication required: Multiple tenants exist. Provide x-biometric-key to identify tenant.",
          });
        }
      }
    }

    if (!tenantId) {
      return res.status(401).json({ error: "Unauthorized: Invalid or missing tenant identifier." });
    }

    const { employeeCode, punchTime, verificationMode, punchType, serialNumber } = req.body;

    if (!employeeCode) {
      return res.status(400).json({ error: "Payload missing employeeCode." });
    }

    // Auto-discover device if serialNumber provided and not registered (strictly tenant-scoped)
    if (!device && serialNumber) {
      device = await rawPrisma.biometricDevice.findFirst({
        where: { serialNumber: String(serialNumber), tenantId: String(tenantId) },
      });

      if (!device) {
        device = await rawPrisma.biometricDevice.create({
          data: {
            tenantId: String(tenantId),
            deviceName: req.body.deviceName || `Device [${serialNumber}]`,
            deviceModel: req.body.deviceModel || "Universal Biometric Device",
            deviceType: req.body.deviceType || "hybrid",
            ipAddress: req.ip || null,
            serialNumber: String(serialNumber),
            location: req.body.location || "Main Entrance",
            syncProtocol: "push_api_webhook",
            apiKey: `bio_key_${crypto.randomBytes(16).toString("hex")}`,
            status: "online",
            lastSyncAt: new Date(),
          },
        });
      }
    }

    const punchLog = await processBiometricPunch({
      tenantId: String(tenantId),
      deviceId: device?.id,
      employeeCode: String(employeeCode),
      punchTime: punchTime ? new Date(punchTime) : new Date(),
      punchType: punchType || "auto",
      verificationMode: verificationMode || "fingerprint",
      rawPayload: JSON.stringify(req.body),
    });

    const isDuplicate = (punchLog as any)?.isDuplicate;

    return res.status(200).json({
      status: "SUCCESS",
      accepted: isDuplicate ? 0 : 1,
      duplicate: isDuplicate ? 1 : 0,
      message: isDuplicate
        ? "Duplicate punch recognized; existing record retained with zero duplicate impact."
        : "Punch accepted and processed.",
      logId: punchLog.id,
    });
  } catch (err: any) {
    console.error("[POST /api/public/biometric/push] error:", err);
    return res.status(err.status || 500).json({ error: err.message || "Hardware push processing failed." });
  }
});

/**
 * GET & POST /api/public/biometric/server-time
 * Public connectivity, firewall check, and authoritative server clock endpoint
 * used by Master HRMS Device Manager (Windows Desktop utility).
 */
const handleServerTimeRequest = (req: Request, res: Response) => {
  const now = new Date();
  const istFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const forwardedHost = (req.get("x-forwarded-host") || "").split(",")[0].trim();
  const host = forwardedHost || req.get("host") || getBaseDomain();
  const forwardedProto = (req.get("x-forwarded-proto") || "").split(",")[0].trim();
  const protocol = forwardedProto || (req.protocol === "https" ? "https" : "https");

  return res.status(200).json({
    ok: true,
    service: "Master HRMS Biometric Cloud",
    serverTimeUtc: now.toISOString(),
    serverTimeIst: istFormatter.format(now) + " IST",
    epochMs: now.getTime(),
    admsUrl: `${protocol}://${host}/iclock/cdata`,
  });
};

publicBiometricRouter.get("/server-time", handleServerTimeRequest);
publicBiometricRouter.post("/server-time", handleServerTimeRequest);

/**
 * POST /api/public/biometric/device-sync-bundle
 * Accepts enrolled hardware users (with Fingerprint/Face/Card/PIN auth modes)
 * and attendance logs pulled directly from a ZKTeco/eSSL terminal by
 * MasterHRMS-Device-Manager.exe.
 */
publicBiometricRouter.post("/device-sync-bundle", async (req: Request, res: Response) => {
  try {
    const { serialNumber, users = [], logs = [] } = req.body || {};
    const sn = String(serialNumber || "").trim();
    if (!sn) {
      return res.status(400).json({ error: "Device serialNumber is required." });
    }

    const authHeader = String(req.headers.authorization || "");
    const bearerKey = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
    const providedApiKey = String(
      req.headers["x-biometric-key"] ||
      req.headers["x-device-api-key"] ||
      bearerKey ||
      req.body?.apiKey ||
      ""
    ).trim();
    const providedSignature = String(req.headers["x-biometric-signature"] || "").trim();

    if (!providedApiKey && !providedSignature) {
      return res.status(401).json({
        error: "Biometric device authentication required (x-biometric-key or x-biometric-signature).",
        code: "DEVICE_AUTH_REQUIRED",
      });
    }

    const device = await rawPrisma.biometricDevice.findFirst({
      where: { serialNumber: sn },
    });

    if (!device || !device.apiKey) {
      return res.status(401).json({
        error: `Biometric device with Serial Number "${sn}" is not registered or lacks credentials.`,
      });
    }

    let authenticated = false;
    if (providedApiKey && timingSafeEqualString(providedApiKey, String(device.apiKey))) {
      authenticated = true;
    } else if (providedSignature) {
      const rawPayload = Buffer.isBuffer((req as any).rawBody)
        ? (req as any).rawBody
        : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");
      const expectedHex = crypto
        .createHmac("sha256", String(device.apiKey))
        .update(rawPayload)
        .digest("hex");
      const normalizedSig = providedSignature.replace(/^sha256=/i, "");
      if (timingSafeEqualHex(normalizedSig, expectedHex)) {
        authenticated = true;
      }
    }

    if (!authenticated) {
      return res.status(401).json({
        error: "Invalid biometric device credentials.",
        code: "INVALID_DEVICE_CREDENTIALS",
      });
    }

    // 1. Store enrolled hardware users & auth modes snapshot for this device
    const normalizedUsers: HardwareUserSnapshot[] = Array.isArray(users)
      ? users
        .filter((u: any) => u && (u.biometricId || u.userId))
        .map((u: any) => {
          const fpCount = Number(u.fingerprintCount) || 0;
          const hasFace = Boolean(u.hasFace);
          const hasCard = Boolean(u.hasCard) || Boolean(u.cardNumber && String(u.cardNumber).trim() && String(u.cardNumber) !== "0");
          const hasPassword = Boolean(u.hasPassword);
          const modes: string[] = [];
          if (fpCount > 0) modes.push("Fingerprint");
          if (hasFace) modes.push("Face");
          if (hasCard) modes.push("RFID Card");
          if (hasPassword) modes.push("PIN");
          if (Array.isArray(u.authModes)) {
            for (const m of u.authModes) {
              if (m && !modes.includes(String(m))) modes.push(String(m));
            }
          }
          return {
            biometricId: String(u.biometricId || u.userId).trim(),
            name: String(u.name || `User ${u.biometricId || u.userId}`).trim(),
            cardNumber: u.cardNumber ? String(u.cardNumber).trim() : "",
            fingerprintCount: fpCount,
            hasFace,
            hasCard,
            hasPassword,
            authModes: modes.length > 0 ? modes : ["Fingerprint"],
            privilege: String(u.privilege || "User"),
            enabled: u.enabled !== false,
          };
        })
      : [];

    if (normalizedUsers.length > 0) {
      const snapshot = { syncedAt: new Date().toISOString(), users: normalizedUsers };
      hardwareUsersCache.set(device.id, snapshot);
      hardwareUsersCache.set(device.serialNumber, snapshot);
      // Persist in PostgreSQL so enrolled machine names & auth modes survive server restarts
      try {
        await rawPrisma.setting.upsert({
          where: {
            scope_scopeId_key: {
              scope: "TENANT",
              scopeId: device.tenantId,
              key: `biometric_hw_users_${device.id}`,
            },
          },
          create: {
            scope: "TENANT",
            scopeId: device.tenantId,
            group: "biometric",
            key: `biometric_hw_users_${device.id}`,
            valueJson: snapshot as any,
            valueType: "json",
            isSecret: false,
          },
          update: {
            valueJson: snapshot as any,
            version: { increment: 1 },
          },
        });
      } catch (persistErr) {
        console.warn("[device-sync-bundle] Failed to persist hardware users snapshot:", persistErr);
      }
    }

    // 2. High-Speed Bulk Ingestion of attendance punch logs (supports 2+ years / 50,000+ historical logs without timeouts)
    let accepted = 0;
    let duplicates = 0;
    let failed = 0;
    let attendanceDaysSynced = 0;
    let lateDaysDetected = 0;
    let absentDaysMarked = 0;
    let sandwichDaysMarked = 0;

    const finalizeFullSync = Boolean(req.body?.finalizeFullSync);
    const incomingLogs = Array.isArray(logs) ? logs : [];

    // Preload PIN mappings & employees once per batch
    const [mappings, employees] = await Promise.all([
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /device-sync-bundle (biometricEmployeeMapping) requires complete scoped set for transactional/business integrity
      rawPrisma.biometricEmployeeMapping.findMany({
        where: { tenantId: device.tenantId, isActive: true },
        select: { devicePin: true, employeeId: true, deviceId: true },
      }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /device-sync-bundle (employee) requires complete scoped set for transactional/business integrity
      rawPrisma.employee.findMany({
        where: { tenantId: device.tenantId },
        select: { id: true, employeeCode: true },
      }),
    ]);

    const pinToEmployeeId = new Map<string, string>();
    for (const emp of employees) {
      if (!emp.employeeCode) continue;
      const code = String(emp.employeeCode).trim();
      const stripped = code.replace(/^0+/, "") || code;
      pinToEmployeeId.set(code, emp.id);
      pinToEmployeeId.set(stripped, emp.id);
      const numMatch = code.match(/(\d+)$/);
      if (numMatch) {
        pinToEmployeeId.set(numMatch[1], emp.id);
        pinToEmployeeId.set(numMatch[1].replace(/^0+/, "") || numMatch[1], emp.id);
      }
    }
    // Explicit device mappings override code-based matching
    for (const m of mappings) {
      if (m.deviceId && m.deviceId !== device.id) continue;
      const pin = String(m.devicePin).trim();
      const stripped = pin.replace(/^0+/, "") || pin;
      pinToEmployeeId.set(pin, m.employeeId);
      pinToEmployeeId.set(stripped, m.employeeId);
    }

    const parsedLogs: Array<{
      employeeCode: string;
      employeeId: string | null;
      punchTime: Date;
      punchType: string;
      verificationMode: string;
      rawPayload: string;
    }> = [];

    let minTimeMs = Infinity;
    let maxTimeMs = -Infinity;

    for (const l of incomingLogs) {
      const empCode = String(l.employeeCode || l.userId || "").trim();
      if (!empCode) continue;
      const punchTime = l.punchTime ? new Date(l.punchTime) : new Date();
      if (Number.isNaN(punchTime.getTime())) {
        failed++;
        continue;
      }
      const stripped = empCode.replace(/^0+/, "") || empCode;
      const employeeId = pinToEmployeeId.get(empCode) || pinToEmployeeId.get(stripped) || null;
      let resolvedPunchType = l.punchType || "auto";
      if (device.purpose === "check_in_only") resolvedPunchType = "check_in";
      else if (device.purpose === "check_out_only") resolvedPunchType = "check_out";

      const ms = punchTime.getTime();
      if (ms < minTimeMs) minTimeMs = ms;
      if (ms > maxTimeMs) maxTimeMs = ms;

      parsedLogs.push({
        employeeCode: empCode,
        employeeId,
        punchTime,
        punchType: resolvedPunchType,
        verificationMode: l.verificationMode || "fingerprint",
        rawPayload: JSON.stringify(l),
      });
    }

    const affectedEmployeePins = new Map<string, Set<string>>();

    if (parsedLogs.length > 0) {
      // Single query to find already-stored punches in this batch's time window
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /device-sync-bundle (biometricPunchLog) requires complete scoped set for transactional/business integrity
      const existingInWindow = await rawPrisma.biometricPunchLog.findMany({
        where: {
          tenantId: device.tenantId,
          punchTime: {
            gte: new Date(minTimeMs - 1000),
            lte: new Date(maxTimeMs + 1000),
          },
        },
        select: { employeeCode: true, punchTime: true },
      });

      const existingKeys = new Set(
        existingInWindow.map((e) => `${e.employeeCode}::${e.punchTime.getTime()}`)
      );
      const seenInBatch = new Set<string>();
      const rowsToInsert: Array<{
        tenantId: string;
        deviceId: string;
        employeeCode: string;
        employeeId: string | null;
        punchTime: Date;
        punchType: string;
        verificationMode: string;
        syncStatus: string;
        rawPayload: string;
      }> = [];

      for (const item of parsedLogs) {
        const key = `${item.employeeCode}::${item.punchTime.getTime()}`;
        if (existingKeys.has(key) || seenInBatch.has(key)) {
          duplicates++;
          continue;
        }
        seenInBatch.add(key);
        rowsToInsert.push({
          tenantId: device.tenantId,
          deviceId: device.id,
          employeeCode: item.employeeCode,
          employeeId: item.employeeId,
          punchTime: item.punchTime,
          punchType: item.punchType,
          verificationMode: item.verificationMode,
          syncStatus: item.employeeId ? "processed" : "unmatched_employee",
          rawPayload: item.rawPayload,
        });
        if (item.employeeId) {
          if (!affectedEmployeePins.has(item.employeeId)) {
            affectedEmployeePins.set(item.employeeId, new Set());
          }
          affectedEmployeePins.get(item.employeeId)!.add(item.employeeCode);
        }
      }

      if (rowsToInsert.length > 0) {
        const created = await rawPrisma.biometricPunchLog.createMany({
          data: rowsToInsert,
          skipDuplicates: true,
        });
        accepted = created.count;
      }
    }

    // 3. Reconcile company-time attendance (late, early-out, half-day, absent, sandwich)
    // On final full-sync batch, reconcile ALL mapped/matched employees across the full history!
    if (finalizeFullSync) {
      const empToPins = new Map<string, Set<string>>();
      for (const m of mappings) {
        if (!empToPins.has(m.employeeId)) empToPins.set(m.employeeId, new Set());
        empToPins.get(m.employeeId)!.add(String(m.devicePin).trim());
      }
      for (const emp of employees) {
        if (!emp.employeeCode) continue;
        if (!empToPins.has(emp.id)) empToPins.set(emp.id, new Set());
        empToPins.get(emp.id)!.add(String(emp.employeeCode).trim());
      }
      for (const [empId, pins] of empToPins.entries()) {
        const r = await syncEmployeeBiometricAttendanceAndPolicies({
          tenantId: device.tenantId,
          employeeId: empId,
          biometricPins: Array.from(pins),
          deviceName: device.deviceName,
          reconcileAbsentAndSandwich: true,
        }).catch(() => ({ logsLinked: 0, daysSynced: 0, lateDays: 0, absentDays: 0, sandwichDays: 0 }));
        attendanceDaysSynced += r.daysSynced;
        lateDaysDetected += r.lateDays;
        absentDaysMarked += r.absentDays;
        sandwichDaysMarked += r.sandwichDays;
      }
    } else if (affectedEmployeePins.size > 0 && accepted > 0) {
      // Incremental sync (e.g. background 5-min sync): update affected employees' attendance with company shift timing
      for (const [empId, pins] of affectedEmployeePins.entries()) {
        const r = await syncEmployeeBiometricAttendanceAndPolicies({
          tenantId: device.tenantId,
          employeeId: empId,
          biometricPins: Array.from(pins),
          deviceName: device.deviceName,
          reconcileAbsentAndSandwich: false,
        }).catch(() => ({ logsLinked: 0, daysSynced: 0, lateDays: 0, absentDays: 0, sandwichDays: 0 }));
        attendanceDaysSynced += r.daysSynced;
        lateDaysDetected += r.lateDays;
      }
    }

    const totalDeviceLogs = await rawPrisma.biometricPunchLog.count({
      where: { deviceId: device.id },
    });

    await rawPrisma.biometricDevice.update({
      where: { id: device.id },
      data: { status: "online", lastSyncAt: new Date(), totalPunchLogs: totalDeviceLogs },
    });

    return res.status(200).json({
      ok: true,
      deviceId: device.id,
      serialNumber: device.serialNumber,
      usersSynced: normalizedUsers.length,
      logsAccepted: accepted,
      logsDuplicate: duplicates,
      logsFailed: failed,
      attendanceDaysSynced,
      lateDaysDetected,
      absentDaysMarked,
      sandwichDaysMarked,
      message: finalizeFullSync
        ? `Full sync complete: ${accepted} new logs, ${attendanceDaysSynced} attendance days (${lateDaysDetected} late, ${absentDaysMarked} absent, ${sandwichDaysMarked} sandwich).`
        : `Synced ${normalizedUsers.length} hardware users and ${accepted} new punch logs (${duplicates} duplicates skipped).`,
    });
  } catch (err: any) {
    console.error("[POST /api/public/biometric/device-sync-bundle] error:", err);
    return res.status(500).json({ error: err.message || "Device sync bundle failed." });
  }
});


// ═══════════════════════════════════════════════════════════════════════════
// WAVE 2.3 — Matrix COSEC Webhook Adapter
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/biometric/matrix/push
 * Receives attendance events directly pushed by Matrix COSEC devices.
 *
 * Authentication: x-biometric-key header (device API key) OR x-tenant-id.
 * Body: single CosecPunchEvent object OR array of CosecPunchEvent objects.
 *
 * The endpoint:
 *   1. Resolves the tenant from the API key.
 *   2. Looks up BiometricEmployeeMapping for the UserCode on this device
 *      to get the canonical employeeCode.
 *   3. Stores unresolvable punches in BiometricOfflineBuffer (status=pending)
 *      for nightly reconciliation.
 *   4. Deduplicates by (tenantId, employeeCode, punchTime) at the punch-log level.
 */
const handleMatrixCosecPush = async (req: Request, res: Response) => {
  try {
    const apiKey = (req.headers["x-biometric-key"] || req.query.apiKey || "").toString();
    const explicitTenantHeader = (req.headers["x-tenant-id"] || req.query.tenantId || "").toString();
    const isProduction = process.env.NODE_ENV === "production";

    let tenantId: string | null = null;
    let device: any = null;

    // 1. Resolve tenant via device API key if provided
    if (apiKey) {
      device = await rawPrisma.biometricDevice.findUnique({ where: { apiKey } });
      if (!device) {
        return res.status(401).json({ error: "Invalid biometric device API key." });
      }
      tenantId = device.tenantId;

      // Security check: Prevent tenant impersonation
      if (explicitTenantHeader && explicitTenantHeader !== tenantId) {
        return res.status(403).json({
          error: "Tenant impersonation forbidden: provided x-tenant-id does not match registered device tenant.",
        });
      }
    } else {
      // In production, an API key is mandatory for hardware webhooks
      if (isProduction) {
        return res.status(401).json({
          error: "Authentication required: x-biometric-key header is required in production.",
        });
      }

      // Non-production fallback with strict safeguards:
      if (explicitTenantHeader) {
        const tenantExists = await rawPrisma.tenant.findUnique({ where: { id: explicitTenantHeader } });
        if (!tenantExists) {
          return res.status(404).json({ error: "Specified x-tenant-id does not exist." });
        }
        tenantId = explicitTenantHeader;
      } else {
        // Only allow first-tenant fallback if there is strictly 1 tenant in the entire system or explicit single-tenant mode
        const totalTenants = await rawPrisma.tenant.count();
        if (totalTenants === 1 || process.env.SINGLE_TENANT_MODE === "true") {
          const first = await rawPrisma.tenant.findFirst({ select: { id: true } });
          if (first) tenantId = first.id;
        } else {
          return res.status(401).json({
            error: "Authentication required: Multiple tenants exist. Provide x-biometric-key to identify tenant.",
          });
        }
      }
    }

    if (!tenantId) {
      return res.status(401).json({ error: "Unable to resolve tenant. Provide valid x-biometric-key." });
    }

    // Normalise body: support both single-event and batch-event payloads
    const rawBody = req.body;
    const events: CosecPunchEvent[] = Array.isArray(rawBody) ? rawBody : [rawBody];

    if (!events.length || !events[0]?.UserCode) {
      return res.status(400).json({ error: "No valid COSEC events in payload. UserCode is required." });
    }

    const records = normalizeCosecBatch(events);
    let accepted = 0;
    let buffered = 0;
    let duplicate = 0;

    for (const record of records) {
      // Resolve employee via PIN mapping table (device-scoped)
      let resolvedEmployeeCode = record.employeeCode;
      if (device) {
        const mapping = await rawPrisma.biometricEmployeeMapping.findFirst({
          where: { deviceId: device.id, devicePin: record.employeeCode, isActive: true },
          include: { employee: { select: { employeeCode: true } } },
        });
        if (mapping?.employee?.employeeCode) {
          resolvedEmployeeCode = mapping.employee.employeeCode;
        }
      }

      try {
        const punchResult = await processBiometricPunch({
          tenantId,
          deviceId: device?.id,
          employeeCode: resolvedEmployeeCode,
          punchTime: record.punchTime,
          punchType: record.punchType,
          verificationMode: record.verificationMode,
          rawPayload: record.rawPayload,
        });

        // Accurately distinguish duplicate punches from accepted new events
        if ((punchResult as any)?.isDuplicate) {
          duplicate++;
          continue;
        }

        // Update device heartbeat
        if (device) {
          await rawPrisma.biometricDevice.update({
            where: { id: device.id },
            data: { lastSyncAt: new Date(), status: "online" },
          }).catch(() => { }); // non-fatal
        }

        accepted++;
      } catch (punchErr: any) {
        // Deduplicate punches (exact same timestamp already recorded)
        if (punchErr?.code === "P2002" || String(punchErr?.message).toLowerCase().includes("duplicate")) {
          duplicate++;
          continue;
        }

        // Store in offline buffer for nightly reconciliation
        await rawPrisma.biometricOfflineBuffer.create({
          data: {
            tenantId,
            deviceId: device?.id ?? null,
            serialNumber: events[0]?.DeviceCode ?? null,
            vendorType: "matrix_cosec",
            rawPayload: record.rawPayload,
            employeeCode: resolvedEmployeeCode,
            punchTime: record.punchTime,
            punchType: record.punchType,
            verificationMode: record.verificationMode,
            status: "pending",
            failureReason: String(punchErr?.message || "").slice(0, 500),
          },
        }).catch((bufErr) => console.error("[MATRIX PUSH] Failed to buffer punch:", bufErr));

        buffered++;
      }
    }

    return res.status(200).json({
      status: "SUCCESS",
      accepted,
      buffered,
      duplicate,
      total: records.length,
      message: `COSEC push processed: ${accepted} accepted, ${buffered} buffered, ${duplicate} duplicate.`,
    });
  } catch (err: any) {
    console.error("[POST /api/biometric/matrix/push] error:", err);
    return res.status(500).json({ error: err.message || "Matrix COSEC push failed." });
  }
};
publicBiometricRouter.post("/matrix/push", handleMatrixCosecPush);


// ═══════════════════════════════════════════════════════════════════════════
// Historical Machine Punch Log → Attendance Backfill Helper
// ═══════════════════════════════════════════════════════════════════════════
export async function backfillAttendanceForBiometricPin(
  tenantId: string,
  devicePin: string,
  employeeId: string,
  deviceName = "Biometric Terminal"
): Promise<{ logsLinked: number; daysSynced: number; lateDays: number; absentDays: number; sandwichDays: number }> {
  const db = rawPrisma;
  const trimmedPin = String(devicePin || "").trim();
  const strippedPin = trimmedPin.replace(/^0+/, "") || trimmedPin;
  if (!trimmedPin) return { logsLinked: 0, daysSynced: 0, lateDays: 0, absentDays: 0, sandwichDays: 0 };

  return await syncEmployeeBiometricAttendanceAndPolicies({
    tenantId,
    employeeId,
    biometricPins: [trimmedPin, strippedPin],
    deviceName,
    reconcileAbsentAndSandwich: true,
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// WAVE 2.3 — BiometricEmployeeMapping CRUD
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/biometric/devices/:id/mappings
 * List all PIN → Employee mappings for a device
 */
biometricRouter.get("/devices/:id/mappings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || device.tenantId !== tenantId) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    const mappings = await prisma.biometricEmployeeMapping.findMany({
      where: { deviceId: id, tenantId },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(mappings);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch mappings." });
  }
});

/**
 * POST /api/biometric/devices/:id/mappings
 * Create or upsert a PIN → Employee mapping for a device
 */
biometricRouter.post("/devices/:id/mappings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { employeeId, devicePin, vendorType, notes } = req.body;
    if (!employeeId || !devicePin) {
      return res.status(400).json({ error: "employeeId and devicePin are required." });
    }

    const device = await prisma.biometricDevice.findUnique({ where: { id } });
    if (!device || device.tenantId !== tenantId) {
      return res.status(404).json({ error: "Biometric device not found." });
    }

    // Check if this PIN is already assigned to a different employee on this device
    const trimmedPin = String(devicePin).trim();
    const pinConflict = await prisma.biometricEmployeeMapping.findFirst({
      where: { deviceId: id, devicePin: trimmedPin, employeeId: { not: employeeId } },
    });
    if (pinConflict) {
      return res.status(409).json({ error: `PIN "${trimmedPin}" is already mapped to another employee on this terminal.` });
    }

    // Upsert: update if mapping for this device+employee already exists
    const existing = await prisma.biometricEmployeeMapping.findFirst({
      where: { deviceId: id, employeeId },
    });

    let mapping;
    if (existing) {
      mapping = await prisma.biometricEmployeeMapping.update({
        where: { id: existing.id },
        data: { devicePin: trimmedPin, vendorType: vendorType || "matrix_cosec", notes: notes ?? undefined, isActive: true },
      });
    } else {
      mapping = await prisma.biometricEmployeeMapping.create({
        data: {
          tenantId,
          deviceId: id,
          employeeId,
          devicePin: trimmedPin,
          vendorType: vendorType || "matrix_cosec",
          notes: notes ?? undefined,
        },
      });
    }

    // Retroactively link ALL historical machine punch logs for this PIN and create/update Attendance records
    const backfill = await backfillAttendanceForBiometricPin(
      tenantId,
      trimmedPin,
      employeeId,
      device.deviceName
    );

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: existing ? "biometric.mapping.updated" : "biometric.mapping.created",
      entityType: "BiometricEmployeeMapping",
      entityId: mapping.id,
      newState: { deviceId: id, employeeId, devicePin: trimmedPin },
    });

    return res.status(201).json({
      success: true,
      message: `PIN ${devicePin} mapped! Synced ${backfill.logsLinked} machine punches across ${backfill.daysSynced} attendance days.`,
      mapping,
      backfill,
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "This PIN is already mapped to another employee on this device." });
    }
    return res.status(500).json({ error: err.message || "Failed to create mapping." });
  }
});

/**
 * POST /api/biometric/reprocess-attendance
 * Backfills ALL historical BiometricPunchLogs for every mapped or code-matched
 * employee into the Attendance table (First-In / Last-Out per tenant calendar day).
 */
biometricRouter.post("/reprocess-attendance", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const [mappings, employees] = await Promise.all([
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /reprocess-attendance (biometricEmployeeMapping) requires complete scoped set for transactional/business integrity
      rawPrisma.biometricEmployeeMapping.findMany({
        where: { tenantId, isActive: true },
        include: { device: { select: { deviceName: true } } },
      }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /reprocess-attendance (employee) requires complete scoped set for transactional/business integrity
      rawPrisma.employee.findMany({
        where: { tenantId },
        select: { id: true, employeeCode: true },
      }),
    ]);

    let totalLogs = 0;
    let totalDays = 0;
    let totalLate = 0;
    let totalAbsent = 0;
    let totalSandwich = 0;
    const empPins = new Map<string, { pins: Set<string>; deviceName: string }>();

    for (const m of mappings) {
      if (!empPins.has(m.employeeId)) {
        empPins.set(m.employeeId, { pins: new Set(), deviceName: m.device?.deviceName || "Biometric Terminal" });
      }
      empPins.get(m.employeeId)!.pins.add(String(m.devicePin).trim());
    }

    for (const emp of employees) {
      if (!emp.employeeCode) continue;
      if (!empPins.has(emp.id)) {
        empPins.set(emp.id, { pins: new Set(), deviceName: "Biometric Terminal" });
      }
      empPins.get(emp.id)!.pins.add(String(emp.employeeCode).trim());
    }

    for (const [empId, { pins, deviceName }] of empPins.entries()) {
      const r = await syncEmployeeBiometricAttendanceAndPolicies({
        tenantId,
        employeeId: empId,
        biometricPins: Array.from(pins),
        deviceName,
        reconcileAbsentAndSandwich: true,
      });
      totalLogs += r.logsLinked;
      totalDays += r.daysSynced;
      totalLate += r.lateDays;
      totalAbsent += r.absentDays;
      totalSandwich += r.sandwichDays;
    }

    return res.json({
      success: true,
      logsLinked: totalLogs,
      daysSynced: totalDays,
      lateDays: totalLate,
      absentDays: totalAbsent,
      sandwichDays: totalSandwich,
      message: `Synced ${totalLogs} punches into ${totalDays} attendance days (${totalLate} late, ${totalAbsent} absent, ${totalSandwich} sandwich leave).`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reprocess biometric attendance." });
  }
});

/**
 * PUT /api/biometric/devices/:id/mappings/:mappingId
 * Update or activate/deactivate an existing PIN mapping
 */
biometricRouter.put("/devices/:id/mappings/:mappingId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id, mappingId } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const mapping = await prisma.biometricEmployeeMapping.findUnique({ where: { id: mappingId } });
    if (!mapping || mapping.tenantId !== tenantId || mapping.deviceId !== id) {
      return res.status(404).json({ error: "Mapping not found." });
    }

    const { devicePin, isActive, vendorType, notes } = req.body;
    const data: any = {};
    if (devicePin !== undefined) {
      const trimmedPin = String(devicePin).trim();
      const conflict = await prisma.biometricEmployeeMapping.findFirst({
        where: { deviceId: id, devicePin: trimmedPin, id: { not: mappingId } },
      });
      if (conflict) {
        return res.status(409).json({ error: `PIN "${trimmedPin}" is already mapped to another employee on this terminal.` });
      }
      data.devicePin = trimmedPin;
    }
    if (isActive !== undefined) data.isActive = Boolean(isActive);
    if (vendorType !== undefined) data.vendorType = String(vendorType);
    if (notes !== undefined) data.notes = notes;

    const updated = await prisma.biometricEmployeeMapping.update({
      where: { id: mappingId },
      data,
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.mapping.updated",
      entityType: "BiometricEmployeeMapping",
      entityId: mappingId,
      oldState: { devicePin: mapping.devicePin, isActive: mapping.isActive },
      newState: { devicePin: updated.devicePin, isActive: updated.isActive },
    });

    return res.json({ success: true, message: "PIN mapping updated successfully.", mapping: updated });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "This PIN is already mapped to another employee on this device." });
    }
    return res.status(500).json({ error: err.message || "Failed to update mapping." });
  }
});

/**
 * DELETE /api/biometric/devices/:id/mappings/:mappingId
 * Remove (deactivate) a PIN → Employee mapping
 */
biometricRouter.delete("/devices/:id/mappings/:mappingId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id, mappingId } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const mapping = await prisma.biometricEmployeeMapping.findUnique({ where: { id: mappingId } });
    if (!mapping || mapping.tenantId !== tenantId || mapping.deviceId !== id) {
      return res.status(404).json({ error: "Mapping not found." });
    }

    await prisma.biometricEmployeeMapping.delete({ where: { id: mappingId } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "biometric.mapping.deleted",
      entityType: "BiometricEmployeeMapping",
      entityId: mappingId,
      oldState: { deviceId: id, employeeId: mapping.employeeId, devicePin: mapping.devicePin },
    });

    return res.json({ success: true, message: "PIN mapping removed." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to remove mapping." });
  }
});


// ═══════════════════════════════════════════════════════════════════════════
// WAVE 2.3 — Offline Buffer Status & Manual Replay
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/biometric/offline-buffer
 * List offline buffer entries for the tenant (filtered by status)
 */
biometricRouter.get("/offline-buffer", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { status = "pending", limit = "50" } = req.query;
    const where: any = { tenantId };
    if (status !== "all") where.status = String(status);

    const entries = await prisma.biometricOfflineBuffer.findMany({
      where,
      orderBy: { punchTime: "desc" },
      take: Math.min(Number(limit) || 50, 200),
    });

    const stats = await prisma.biometricOfflineBuffer.groupBy({
      by: ["status"],
      where: { tenantId },
      _count: true,
    });

    return res.json({ entries, stats });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch offline buffer." });
  }
});

/**
 * POST /api/biometric/offline-buffer/replay
 * Manually trigger a replay of pending offline buffer entries (HR Admin only).
 * The nightly cron runs this automatically, but admins can trigger it on-demand.
 */
biometricRouter.post("/offline-buffer/replay", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const pending = await prisma.biometricOfflineBuffer.findMany({
      where: { tenantId, status: "pending" },
      orderBy: { punchTime: "asc" },
      take: 500,
    });

    let processed = 0;
    let failed = 0;
    let duplicate = 0;

    for (const entry of pending) {
      try {
        const punchResult = await processBiometricPunch({
          tenantId: entry.tenantId,
          deviceId: entry.deviceId ?? undefined,
          employeeCode: entry.employeeCode,
          punchTime: entry.punchTime,
          punchType: entry.punchType,
          verificationMode: entry.verificationMode,
          rawPayload: entry.rawPayload,
        });

        const isDup = (punchResult as any)?.isDuplicate;
        await prisma.biometricOfflineBuffer.update({
          where: { id: entry.id },
          data: { status: isDup ? "duplicate" : "processed", processedAt: new Date() },
        });
        if (isDup) duplicate++; else processed++;
      } catch (err: any) {
        const isDup = err?.code === "P2002" || String(err?.message).toLowerCase().includes("duplicate");
        await prisma.biometricOfflineBuffer.update({
          where: { id: entry.id },
          data: { status: isDup ? "duplicate" : "failed", failureReason: String(err?.message || "").slice(0, 500), processedAt: new Date() },
        });
        if (isDup) duplicate++; else failed++;
      }
    }

    return res.json({
      success: true,
      message: `Replay complete: ${processed} processed, ${failed} failed, ${duplicate} duplicates.`,
      processed,
      failed,
      duplicate,
      total: pending.length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Offline buffer replay failed." });
  }
});
