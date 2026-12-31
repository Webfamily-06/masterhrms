import { Router, Response } from "express";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import {
  requireAuth,
  AuthRequest,
  invalidateAuthCache,
  isDeviceUidRevoked,
  markDeviceUidRevokedInCache,
} from "../middleware/auth";
import { revokeAllSessions } from "../services/device-session.service";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { broadcastToTenant } from "../socket";
import { PusherService } from "../services/pusher.service";
import { NotificationService } from "../services/notification.service";
import {
  isManagerOrAboveActor,
  requireFinanceOrOpsGuard,
  requireManagerOrAboveGuard,
} from "../middleware/domain-rbac.middleware";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

const requireFieldManager = requireManagerOrAboveGuard({
  allowedPermissions: ["operations.manage", "hrm.field_ops.manage", "sales.targets.manage"],
  deniedMessage: "Forbidden: Manager, Operations, or Administrator privileges are required for field operations telemetry & management.",
});

const requireCollectionVerifier = requireFinanceOrOpsGuard({
  allowedPermissions: ["finance.payments.verify", "operations.manage"],
  deniedMessage: "Forbidden: Finance, Operations, or Administrator privileges are required to verify field collections.",
});

const db = proxiedPrisma;
export const fieldOperationsRouter = Router();

fieldOperationsRouter.use(requireAuth as any, resolveTenantContext as any);

function getTenantId(req: AuthRequest, res: Response): string | null {
  const tid = req.tenantId || req.user?.tenantId;
  if (!tid) {
    res.status(400).json({ error: "Tenant context is required" });
    return null;
  }
  return tid;
}

async function resolveCallerEmployeeId(tenantId: string, req: AuthRequest): Promise<string | null> {
  if (!req.user?.userId) return null;
  const emp = await db.employee.findFirst({
    where: {
      tenantId,
      OR: [
        { userId: req.user.userId },
        ...(req.user.email ? [{ email: req.user.email.toLowerCase() }] : []),
      ],
    },
    select: { id: true },
  });
  return emp?.id || null;
}

/**
 * GAP-M006: Verifies that a caller-supplied employeeId belongs strictly to the authenticated tenant.
 * Prevents cross-tenant employeeId injection on tasks, journey plans, sales targets, telemetry, devices, SOS, and collections.
 */
async function assertTenantEmployeeExists(
  tenantId: string,
  employeeId: string,
  res: Response
): Promise<boolean> {
  const emp = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { id: true },
  });
  if (!emp) {
    res.status(404).json({
      error: "Employee not found in this organization.",
      code: "TENANT_EMPLOYEE_NOT_FOUND",
    });
    return false;
  }
  return true;
}

// ─── 1. Live Field Monitoring (Live Location + Card View + Route Timeline) ───

fieldOperationsRouter.get("/monitoring/live", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const [employees, logs, devices, visits, openSos] = await Promise.all([
      db.employee.findMany({
        where: { tenantId, status: "active" },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true, department: { select: { name: true } } },
        take: 200,
      }),
      db.fieldTelemetryLog.findMany({
        where: { tenantId },
        orderBy: { capturedAt: "desc" },
        take: 500,
      }),
      db.employeeDeviceBinding.findMany({ where: { tenantId } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) }),
      db.fieldVisitLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }).catch(() => [] as any[]),
      db.sosAlert.count({ where: { tenantId, status: "open" } }),
    ]);

    const latestByEmp = new Map<string, any>();
    for (const l of logs) {
      if (!latestByEmp.has(l.employeeId)) latestByEmp.set(l.employeeId, l);
    }
    const deviceByEmp = new Map(devices.map((d) => [d.employeeId, d]));

    const nowMs = Date.now();
    const cards = employees.map((e) => {
      const tel = latestByEmp.get(e.id);
      const dev = deviceByEmp.get(e.id);
      const lastSeen = tel?.capturedAt || dev?.lastSeenAt || null;
      const isOnline = lastSeen ? nowMs - new Date(lastSeen).getTime() < 15 * 60 * 1000 : false;
      return {
        employeeId: e.id,
        employeeCode: e.employeeCode || e.id.slice(0, 6).toUpperCase(),
        name: `${e.firstName} ${e.lastName}`.trim(),
        position: e.position || "Field Executive",
        department: e.department?.name || "Operations",
        isOnline,
        latitude: tel?.latitude ?? null,
        longitude: tel?.longitude ?? null,
        address: tel?.address || null,
        batteryLevel: tel?.batteryLevel ?? dev?.batteryLevel ?? null,
        isGpsOn: tel?.isGpsOn ?? dev?.isGpsOn ?? true,
        isWifiOn: tel?.isWifiOn ?? dev?.isWifiOn ?? true,
        activityState: tel?.activityState || "STILL",
        speedKmh: tel?.speedKmh ?? 0,
        lastSeenAt: lastSeen,
        deviceName: dev?.deviceName || null,
        platform: dev?.platform || null,
      };
    });

    return res.json({
      success: true,
      summary: {
        totalTracked: cards.filter((c) => c.latitude !== null).length,
        onlineNow: cards.filter((c) => c.isOnline).length,
        visitsLogged: visits.length,
        openSosAlerts: openSos,
        registeredDevices: devices.filter((d) => d.status === "active").length,
      },
      cards,
      visits,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load field monitoring telemetry" });
  }
});

fieldOperationsRouter.get("/monitoring/timeline", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canViewTeam = isManagerOrAboveActor(req, ["operations.manage", "hrm.field_ops.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canViewTeam
      ? (req.query.employeeId ? String(req.query.employeeId) : undefined)
      : (callerEmpId || "__unassigned__");
    const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);

    const points = await db.fieldTelemetryLog.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
        capturedAt: { gte: start, lte: end },
      },
      orderBy: { capturedAt: "asc" },
      take: 500,
    });

    return res.json({ success: true, date: dateStr, points });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load route timeline" });
  }
});

// Single & Offline Batch Telemetry Ingestion (MasterHRMS Offline GPS Sync)
fieldOperationsRouter.post("/telemetry", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canSubmitForOthers = isManagerOrAboveActor(req, ["operations.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canSubmitForOthers && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    if (!employeeId || req.body?.latitude === undefined || req.body?.longitude === undefined) {
      return res.status(400).json({ error: "employeeId, latitude, and longitude are required" });
    }
    if (!(await assertTenantEmployeeExists(tenantId, employeeId, res))) return;

    // P1-SESS-004: Reject telemetry from revoked EmployeeDeviceBinding
    const rawHeaderUid = req.headers["x-device-uid"];
    const deviceUid = String(
      (Array.isArray(rawHeaderUid) ? rawHeaderUid[0] : rawHeaderUid) || req.body?.deviceUid || ""
    ).trim();
    if (deviceUid) {
      const revoked = await isDeviceUidRevoked(tenantId, req.user?.userId, deviceUid, employeeId);
      if (revoked) {
        return res.status(403).json({
          error: "Telemetry rejected: this device has been revoked by an administrator.",
          code: "DEVICE_REVOKED",
        });
      }
    }

    const point = await db.fieldTelemetryLog.create({
      data: {
        tenantId,
        employeeId,
        latitude: Number(req.body.latitude),
        longitude: Number(req.body.longitude),
        accuracyM: req.body.accuracyM !== undefined ? Number(req.body.accuracyM) : null,
        speedKmh: req.body.speedKmh !== undefined ? Number(req.body.speedKmh) : null,
        batteryLevel: req.body.batteryLevel !== undefined ? Number(req.body.batteryLevel) : null,
        isGpsOn: req.body.isGpsOn !== false,
        isWifiOn: req.body.isWifiOn !== false,
        activityState: String(req.body.activityState || "STILL"),
        address: req.body.address ? String(req.body.address) : null,
        clientEventId: req.body.clientEventId ? String(req.body.clientEventId) : null,
        capturedAt: req.body.capturedAt ? new Date(req.body.capturedAt) : new Date(),
      },
    });
    return res.status(201).json({ success: true, point });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to log telemetry" });
  }
});

fieldOperationsRouter.post("/telemetry/batch", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canSubmitForOthers = isManagerOrAboveActor(req, ["operations.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);

    // P1-SESS-004: Reject batch telemetry if X-Device-Uid header or payload deviceUid is revoked
    const rawHeaderUid = req.headers["x-device-uid"];
    const requestDeviceUid = String(
      (Array.isArray(rawHeaderUid) ? rawHeaderUid[0] : rawHeaderUid) || req.body?.deviceUid || ""
    ).trim();
    if (requestDeviceUid && (await isDeviceUidRevoked(tenantId, req.user?.userId, requestDeviceUid))) {
      return res.status(403).json({
        error: "Batch telemetry rejected: this device has been revoked by an administrator.",
        code: "DEVICE_REVOKED",
      });
    }

    const items = Array.isArray(req.body?.events) ? req.body.events : [];
    const verifiedEmployeeCache = new Map<string, boolean>();
    let ingested = 0;
    for (const ev of items.slice(0, 200)) {
      const empId = canSubmitForOthers && ev.employeeId ? String(ev.employeeId) : String(callerEmpId || "");
      if (!empId || ev.latitude === undefined || ev.longitude === undefined) continue;
      if (ev.deviceUid && (await isDeviceUidRevoked(tenantId, req.user?.userId, String(ev.deviceUid).trim(), empId))) {
        return res.status(403).json({
          error: "Batch telemetry rejected: this device has been revoked by an administrator.",
          code: "DEVICE_REVOKED",
        });
      }
      if (!verifiedEmployeeCache.has(empId)) {
        const emp = await db.employee.findFirst({ where: { id: empId, tenantId }, select: { id: true } });
        verifiedEmployeeCache.set(empId, Boolean(emp));
      }
      if (!verifiedEmployeeCache.get(empId)) continue;
      if (ev.clientEventId) {
        const dup = await db.fieldTelemetryLog.findFirst({ where: { tenantId, clientEventId: String(ev.clientEventId) } });
        if (dup) continue;
      }
      await db.fieldTelemetryLog.create({
        data: {
          tenantId,
          employeeId: empId,
          latitude: Number(ev.latitude),
          longitude: Number(ev.longitude),
          batteryLevel: ev.batteryLevel !== undefined ? Number(ev.batteryLevel) : null,
          activityState: String(ev.activityState || "WALKING"),
          clientEventId: ev.clientEventId ? String(ev.clientEventId) : null,
          capturedAt: ev.capturedAt ? new Date(ev.capturedAt) : new Date(),
        },
      });
      ingested++;
    }
    return res.json({ success: true, ingested });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to ingest offline telemetry batch" });
  }
});

// ─── 2. Registered Devices & UID Binding (MasterHRMS Device UID Binding) ───────────────────

fieldOperationsRouter.get("/devices", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const [devices, employees] = await Promise.all([
      db.employeeDeviceBinding.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" } , take: resolveSafeTake(req) }),
      db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true, employeeCode: true } , take: resolveSafeTake(req) }),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    return res.json({
      success: true,
      devices: devices.map((d) => ({ ...d, employeeName: empMap.get(d.employeeId) || "Employee" })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load registered devices" });
  }
});

fieldOperationsRouter.post("/devices/register", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canManageDevices = isManagerOrAboveActor(req, ["operations.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canManageDevices && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    const deviceUid = String(req.body?.deviceUid || "").trim();
    if (!employeeId || !deviceUid) return res.status(400).json({ error: "employeeId and deviceUid are required" });
    if (!(await assertTenantEmployeeExists(tenantId, employeeId, res))) return;

    // P1-SESS-004: Block self-reactivation of revoked devices by non-manager employees
    const existingBinding = await db.employeeDeviceBinding.findUnique({
      where: { tenantId_employeeId_deviceUid: { tenantId, employeeId, deviceUid } },
    });
    if (existingBinding?.status === "revoked" && !canManageDevices) {
      return res.status(403).json({
        error: "This device has been revoked by an administrator and cannot be self-reactivated.",
        code: "DEVICE_REVOKED",
      });
    }

    const device = await db.employeeDeviceBinding.upsert({
      where: { tenantId_employeeId_deviceUid: { tenantId, employeeId, deviceUid } },
      update: {
        deviceName: req.body?.deviceName ? String(req.body.deviceName) : undefined,
        platform: req.body?.platform ? String(req.body.platform) : undefined,
        osVersion: req.body?.osVersion ? String(req.body.osVersion) : undefined,
        appVersion: req.body?.appVersion ? String(req.body.appVersion) : undefined,
        batteryLevel: req.body?.batteryLevel !== undefined ? Number(req.body.batteryLevel) : undefined,
        status: "active",
        lastSeenAt: new Date(),
      },
      create: {
        tenantId,
        employeeId,
        deviceUid,
        deviceName: req.body?.deviceName ? String(req.body.deviceName) : "Mobile Device",
        platform: String(req.body?.platform || "android"),
        osVersion: req.body?.osVersion ? String(req.body.osVersion) : null,
        appVersion: req.body?.appVersion ? String(req.body.appVersion) : null,
        batteryLevel: req.body?.batteryLevel !== undefined ? Number(req.body.batteryLevel) : null,
        lastSeenAt: new Date(),
      },
    });
    if (existingBinding?.status === "revoked" && canManageDevices) {
      await markDeviceUidRevokedInCache(tenantId, deviceUid, false);
    }
    return res.status(201).json({ success: true, device });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to register device" });
  }
});

fieldOperationsRouter.patch("/devices/:id/revoke", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const existing = await db.employeeDeviceBinding.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Device binding not found" });
    const nextStatus = existing.status === "revoked" ? "active" : "revoked";
    const updated = await db.employeeDeviceBinding.update({ where: { id: existing.id }, data: { status: nextStatus } });

    // P1-SESS-004: Immediately update distributed device revocation cache and kill active sessions when revoked
    await markDeviceUidRevokedInCache(tenantId, existing.deviceUid, nextStatus === "revoked");
    if (nextStatus === "revoked") {
      const emp = await db.employee
        .findFirst({ where: { id: existing.employeeId, tenantId }, select: { userId: true } })
        .catch(() => null);
      if (emp?.userId) {
        await revokeAllSessions(emp.userId, tenantId).catch(() => {});
        invalidateAuthCache(emp.userId, tenantId);
      }
    }

    return res.json({ success: true, device: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to update device status" });
  }
});

// ─── 3. SOS Emergency Alerts (MasterHRMS SOS Alerts) ──────────────────────────────

fieldOperationsRouter.get("/sos", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    // GAP-M024: Fetch employees specifically matching alert employeeIds so page-1 pagination never drops employeeName/phone!
    const alerts = await db.sosAlert.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 100 });
    const alertEmployeeIds = Array.from(new Set(alerts.map((a) => a.employeeId).filter(Boolean)));
    const employees =
      alertEmployeeIds.length > 0
        ? await db.employee.findMany({
            where: { tenantId, id: { in: alertEmployeeIds } },
            select: { id: true, firstName: true, lastName: true, phone: true },
          })
        : [];
    const empMap = new Map(employees.map((e) => [e.id, { name: `${e.firstName} ${e.lastName}`.trim(), phone: e.phone }]));
    return res.json({
      success: true,
      alerts: alerts.map((a) => ({
        ...a,
        employeeName: empMap.get(a.employeeId)?.name || "Employee",
        employeePhone: empMap.get(a.employeeId)?.phone || null,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load SOS alerts" });
  }
});

fieldOperationsRouter.post("/sos", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canActOnBehalf = isManagerOrAboveActor(req, ["operations.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canActOnBehalf && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    if (!employeeId) return res.status(400).json({ error: "Employee profile required to trigger SOS" });
    if (!(await assertTenantEmployeeExists(tenantId, employeeId, res))) return;

    const empProfile = await db.employee
      .findFirst({
        where: { id: employeeId, tenantId },
        select: { firstName: true, lastName: true, phone: true },
      })
      .catch(() => null);
    const employeeName = empProfile
      ? `${empProfile.firstName || ""} ${empProfile.lastName || ""}`.trim() || "Employee"
      : "Employee";

    const alert = await db.sosAlert.create({
      data: {
        tenantId,
        employeeId,
        latitude: req.body?.latitude !== undefined ? Number(req.body.latitude) : null,
        longitude: req.body?.longitude !== undefined ? Number(req.body.longitude) : null,
        address: req.body?.address ? String(req.body.address) : null,
        message: req.body?.message ? String(req.body.message) : "Emergency SOS triggered from field",
        photoUrl: req.body?.photoUrl ? String(req.body.photoUrl) : null,
        status: "open",
      },
    });
    const enrichedAlert = {
      ...alert,
      employeeName,
      employeePhone: empProfile?.phone || null,
    };

    try {
      broadcastToTenant(tenantId, "field:sos:triggered", { alert: enrichedAlert });
    } catch {}
    // GAP-M024: Trigger Pusher alongside Socket.IO for serverless realtime delivery
    void PusherService.triggerTenantEvent(tenantId, "field:sos:triggered", {
      alert: enrichedAlert,
    }).catch(() => {});

    // GAP-M024: Fan out critical SOS notifications to HR, Admin & Field Managers in this tenant
    try {
      const managerRoles = await (rawPrisma || db).userRole.findMany({
        where: {
          tenantId,
          role: { in: ["admin", "hr", "manager"] as any },
        },
        select: { userId: true },
        take: 100,
      });
      const targetUserIds = Array.from(
        new Set(managerRoles.map((r: any) => r.userId).filter(Boolean))
      );
      await Promise.allSettled(
        targetUserIds.map((uid) =>
          NotificationService.createNotification({
            tenantId,
            userId: uid,
            title: `Emergency SOS: ${employeeName}`,
            message: `${enrichedAlert.message}${enrichedAlert.address ? ` (${enrichedAlert.address})` : ""}`,
            type: "SECURITY",
            actionUrl: "/hr/field/monitoring",
            idempotencyKey: `sos:${alert.id}:${uid}`,
            metadata: {
              category: "sos",
              priority: "critical",
              severity: "critical",
              highPriority: true,
              sosAlertId: alert.id,
              employeeId,
              employeeName,
              latitude: alert.latitude,
              longitude: alert.longitude,
            },
          })
        )
      );
    } catch (notifyErr: any) {
      console.warn("[FieldOps] SOS manager notification fan-out warning:", notifyErr?.message || notifyErr);
    }

    return res.status(201).json({ success: true, alert: enrichedAlert });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to trigger SOS alert" });
  }
});

fieldOperationsRouter.patch("/sos/:id/resolve", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const existing = await db.sosAlert.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "SOS alert not found" });
    const rawStatus = String(req.body?.status || "resolved").toLowerCase().trim();
    const nextStatus =
      rawStatus === "acknowledged"
        ? "acknowledged"
        : rawStatus === "open"
          ? "open"
          : "resolved";
    const updated = await db.sosAlert.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        resolvedById: nextStatus === "open" ? null : req.user?.userId || null,
        resolutionNotes:
          req.body?.resolutionNotes !== undefined
            ? req.body.resolutionNotes
              ? String(req.body.resolutionNotes)
              : null
            : nextStatus === "open"
              ? null
              : existing.resolutionNotes,
        resolvedAt: nextStatus === "resolved" ? new Date() : null,
      },
    });
    try {
      broadcastToTenant(tenantId, "field:sos:updated", { alert: updated });
    } catch {}
    void PusherService.triggerTenantEvent(tenantId, "field:sos:updated", {
      alert: updated,
    }).catch(() => {});
    return res.json({ success: true, alert: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to resolve SOS alert" });
  }
});

// ─── 4. Field Tasks (MasterHRMS Field Tasks) ───────────────────────────────────────

fieldOperationsRouter.get("/tasks", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canViewTeam = isManagerOrAboveActor(req, ["operations.manage", "hrm.field_ops.manage"]);
    const callerEmpId = canViewTeam ? null : await resolveCallerEmployeeId(tenantId, req);

    const taskWhere: any = {
      tenantId,
      ...(canViewTeam ? {} : { assignedEmployeeId: callerEmpId || "__unassigned__" }),
    };

    const [tasks, employees] = await Promise.all([
      db.fieldTask.findMany({ where: taskWhere, orderBy: { createdAt: "desc" }, take: 150 }),
      canViewTeam
        ? db.employee.findMany({
            where: { tenantId, status: "active" },
            select: { id: true, firstName: true, lastName: true },
            take: resolveSafeTake(req),
            skip: resolveSafeSkip(req, resolveSafeTake(req)),
          })
        : callerEmpId
          ? db.employee.findMany({
              where: { tenantId, id: callerEmpId },
              select: { id: true, firstName: true, lastName: true },
              take: 1,
            })
          : Promise.resolve([]),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    const payload: Record<string, any> = {
      success: true,
      tasks: tasks.map((t) => ({
        ...t,
        assignedEmployeeName: t.assignedEmployeeId ? empMap.get(t.assignedEmployeeId) || "Assigned" : "Unassigned",
      })),
    };
    if (canViewTeam) {
      payload.employees = employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`.trim() }));
    }
    return res.json(payload);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load field tasks" });
  }
});

fieldOperationsRouter.post("/tasks", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const { title, description, assignedEmployeeId, clientName, address, latitude, longitude, priority, dueDate } = req.body || {};
    if (!title?.trim()) return res.status(400).json({ error: "Task title is required" });
    if (assignedEmployeeId) {
      if (!(await assertTenantEmployeeExists(tenantId, String(assignedEmployeeId), res))) return;
    }
    const task = await db.fieldTask.create({
      data: {
        tenantId,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        assignedEmployeeId: assignedEmployeeId ? String(assignedEmployeeId) : null,
        clientName: clientName ? String(clientName).trim() : null,
        address: address ? String(address).trim() : null,
        latitude: latitude !== undefined && latitude !== "" ? Number(latitude) : null,
        longitude: longitude !== undefined && longitude !== "" ? Number(longitude) : null,
        priority: ["low", "medium", "high", "urgent"].includes(String(priority)) ? String(priority) : "medium",
        dueDate: dueDate ? new Date(dueDate) : null,
        createdBy: req.user?.userId || null,
      },
    });
    return res.status(201).json({ success: true, task });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to create field task" });
  }
});

fieldOperationsRouter.patch("/tasks/:id/status", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const existing = await db.fieldTask.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Field task not found" });

    // GAP-M006: Prevent horizontal IDOR — non-managers may only update tasks assigned to themselves
    const canManageTasks = isManagerOrAboveActor(req, ["operations.manage", "hrm.field_ops.manage"]);
    if (!canManageTasks) {
      const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
      if (!callerEmpId || existing.assignedEmployeeId !== callerEmpId) {
        return res.status(403).json({
          error: "Forbidden: You can only update the status of tasks assigned to you.",
          code: "FIELD_TASK_FORBIDDEN",
        });
      }
    }

    const status = ["new", "in_progress", "completed", "cancelled"].includes(String(req.body?.status))
      ? String(req.body.status)
      : existing.status;
    const updated = await db.fieldTask.update({
      where: { id: existing.id },
      data: {
        status,
        checkInAt: status === "in_progress" && !existing.checkInAt ? new Date() : existing.checkInAt,
        checkOutAt: status === "completed" ? new Date() : existing.checkOutAt,
        remarks: req.body?.remarks ? String(req.body.remarks) : existing.remarks,
      },
    });
    return res.json({ success: true, task: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to update task status" });
  }
});

fieldOperationsRouter.delete("/tasks/:id", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    await db.fieldTask.deleteMany({ where: { id: req.params.id, tenantId } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to delete field task" });
  }
});

// ─── 5. Journey Plans / Beat Routes (MasterHRMS Journey Plans) ────────────────────

fieldOperationsRouter.get("/journey-plans", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canViewTeam = isManagerOrAboveActor(req, ["operations.manage", "hrm.field_ops.manage"]);
    const callerEmpId = canViewTeam ? null : await resolveCallerEmployeeId(tenantId, req);
    const planWhere: any = {
      tenantId,
      ...(canViewTeam ? {} : { employeeId: callerEmpId || "__unassigned__" }),
    };

    const [plans, employees] = await Promise.all([
      db.journeyPlan.findMany({ where: planWhere, orderBy: { planDate: "desc" }, take: 100 }),
      canViewTeam
        ? db.employee.findMany({
            where: { tenantId, status: "active" },
            select: { id: true, firstName: true, lastName: true },
            take: resolveSafeTake(req),
            skip: resolveSafeSkip(req, resolveSafeTake(req)),
          })
        : callerEmpId
          ? db.employee.findMany({
              where: { tenantId, id: callerEmpId },
              select: { id: true, firstName: true, lastName: true },
              take: 1,
            })
          : Promise.resolve([]),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    return res.json({
      success: true,
      journeyPlans: plans.map((p) => ({ ...p, employeeName: empMap.get(p.employeeId) || "Field Rep" })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load journey plans" });
  }
});

fieldOperationsRouter.post("/journey-plans", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const { title, employeeId, planDate, stops, totalDistanceKm, notes } = req.body || {};
    if (!title?.trim() || !employeeId || !planDate) {
      return res.status(400).json({ error: "title, employeeId, and planDate are required" });
    }
    if (!(await assertTenantEmployeeExists(tenantId, String(employeeId), res))) return;
    const plan = await db.journeyPlan.create({
      data: {
        tenantId,
        title: String(title).trim(),
        employeeId: String(employeeId),
        planDate: new Date(`${String(planDate).slice(0, 10)}T00:00:00.000Z`),
        stopsJson: (Array.isArray(stops) ? stops : []) as any,
        totalDistanceKm: Number(totalDistanceKm || 0),
        notes: notes ? String(notes) : null,
        createdBy: req.user?.userId || null,
      },
    });
    return res.status(201).json({ success: true, journeyPlan: plan });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to create journey plan" });
  }
});

fieldOperationsRouter.delete("/journey-plans/:id", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    await db.journeyPlan.deleteMany({ where: { id: req.params.id, tenantId } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to delete journey plan" });
  }
});

// ─── 6. Field Payment Collections (MasterHRMS Payment Collections -> Accounting Sync) ─

fieldOperationsRouter.get("/collections", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canViewTeam = isManagerOrAboveActor(req, [
      "operations.manage",
      "hrm.field_ops.manage",
      "finance.payments.verify",
    ]);
    const callerEmpId = canViewTeam ? null : await resolveCallerEmployeeId(tenantId, req);
    const colWhere: any = {
      tenantId,
      ...(canViewTeam ? {} : { employeeId: callerEmpId || "__unassigned__" }),
    };

    const [collections, employees] = await Promise.all([
      db.fieldPaymentCollection.findMany({ where: colWhere, orderBy: { collectedAt: "desc" }, take: 150 }),
      canViewTeam
        ? db.employee.findMany({
            where: { tenantId },
            select: { id: true, firstName: true, lastName: true },
            take: resolveSafeTake(req),
            skip: resolveSafeSkip(req, resolveSafeTake(req)),
          })
        : callerEmpId
          ? db.employee.findMany({
              where: { tenantId, id: callerEmpId },
              select: { id: true, firstName: true, lastName: true },
              take: 1,
            })
          : Promise.resolve([]),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    return res.json({
      success: true,
      collections: collections.map((c) => ({ ...c, employeeName: empMap.get(c.employeeId) || "Collector" })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load payment collections" });
  }
});

fieldOperationsRouter.post("/collections", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canActOnBehalf = isManagerOrAboveActor(req, ["operations.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canActOnBehalf && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    const { clientName, amount, paymentMode, referenceNo, receiptUrl, remarks } = req.body || {};
    if (!employeeId || !clientName?.trim() || !(Number(amount) > 0)) {
      return res.status(400).json({ error: "employeeId, clientName, and positive amount are required" });
    }
    if (!(await assertTenantEmployeeExists(tenantId, employeeId, res))) return;
    const col = await db.fieldPaymentCollection.create({
      data: {
        tenantId,
        employeeId,
        clientName: String(clientName).trim(),
        amount: Number(amount),
        paymentMode: ["cash", "cheque", "upi", "bank_transfer"].includes(String(paymentMode)) ? String(paymentMode) : "cash",
        referenceNo: referenceNo ? String(referenceNo).trim() : null,
        receiptUrl: receiptUrl ? String(receiptUrl).trim() : null,
        remarks: remarks ? String(remarks).trim() : null,
      },
    });
    return res.status(201).json({ success: true, collection: col });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to record payment collection" });
  }
});

fieldOperationsRouter.patch("/collections/:id/verify", requireCollectionVerifier, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const existing = await db.fieldPaymentCollection.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Collection record not found" });

    // P4-HR02-014: Status guard prevents double-verification or flipping verified -> rejected
    if (existing.status !== "pending") {
      return res.status(409).json({
        error: `Collection has already been ${existing.status} and cannot be re-verified.`,
        code: "COLLECTION_ALREADY_PROCESSED",
      });
    }

    // P4-HR02-014: Segregation of duties — collector cannot verify their own payment collection
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    if (callerEmpId && existing.employeeId === callerEmpId) {
      return res.status(403).json({
        error: "Forbidden: You cannot verify your own payment collection.",
        code: "SELF_VERIFICATION_FORBIDDEN",
      });
    }

    const status = req.body?.status === "rejected" ? "rejected" : "verified";
    const claimed = await db.fieldPaymentCollection.updateMany({
      where: { id: existing.id, tenantId, status: "pending" },
      data: {
        status,
        verifiedById: req.user?.userId || null,
        verifiedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      return res.status(409).json({
        error: "Collection was already processed by another reviewer.",
        code: "COLLECTION_ALREADY_PROCESSED",
      });
    }

    const updated = await db.fieldPaymentCollection.findUnique({ where: { id: existing.id } });
    if (status === "verified" && updated) {
      await db.accountingPostingLog.upsert({
        where: { tenantId_sourceType_sourceId: { tenantId, sourceType: "field_collection", sourceId: updated.id } },
        update: { status: "synced", amount: updated.amount, lastAttemptAt: new Date() },
        create: {
          tenantId,
          sourceType: "field_collection",
          sourceId: updated.id,
          sourceReference: updated.referenceNo || `COL-${updated.id.slice(0, 6)}`,
          amount: updated.amount,
          status: "synced",
        },
      }).catch(() => {});
    }
    return res.json({ success: true, collection: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to verify collection" });
  }
});

// ─── 7. Sales Targets & Achievement (MasterHRMS Sales Targets) ─────────────────────

fieldOperationsRouter.get("/sales-targets", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const canViewTeam = isManagerOrAboveActor(req, [
      "operations.manage",
      "hrm.field_ops.manage",
      "sales.targets.manage",
    ]);
    const callerEmpId = canViewTeam ? null : await resolveCallerEmployeeId(tenantId, req);
    const targetWhere: any = {
      tenantId,
      ...(canViewTeam
        ? {}
        : {
            OR: [
              ...(callerEmpId ? [{ employeeId: callerEmpId }] : []),
              { employeeId: null },
            ],
          }),
    };

    const [targets, employees] = await Promise.all([
      db.salesTarget.findMany({ where: targetWhere, orderBy: { createdAt: "desc" }, take: 150 }),
      canViewTeam
        ? db.employee.findMany({
            where: { tenantId },
            select: { id: true, firstName: true, lastName: true },
            take: resolveSafeTake(req),
            skip: resolveSafeSkip(req, resolveSafeTake(req)),
          })
        : callerEmpId
          ? db.employee.findMany({
              where: { tenantId, id: callerEmpId },
              select: { id: true, firstName: true, lastName: true },
              take: 1,
            })
          : Promise.resolve([]),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    return res.json({
      success: true,
      salesTargets: targets.map((t) => ({
        ...t,
        employeeName: t.employeeId ? empMap.get(t.employeeId) || "Employee" : "Team / Company",
        achievementPct: t.targetValue > 0 ? Math.min(200, Math.round((t.achievedValue / t.targetValue) * 100)) : 0,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load sales targets" });
  }
});

fieldOperationsRouter.post("/sales-targets", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const { employeeId, departmentId, periodType, periodLabel, targetType, targetValue, achievedValue, notes } = req.body || {};
    if (!periodLabel || !(Number(targetValue) > 0)) {
      return res.status(400).json({ error: "periodLabel and positive targetValue are required" });
    }
    if (employeeId) {
      if (!(await assertTenantEmployeeExists(tenantId, String(employeeId), res))) return;
    }
    const achieved = Number(achievedValue || 0);
    const target = await db.salesTarget.create({
      data: {
        tenantId,
        employeeId: employeeId || null,
        departmentId: departmentId || null,
        periodType: ["monthly", "quarterly", "yearly"].includes(String(periodType)) ? String(periodType) : "monthly",
        periodLabel: String(periodLabel).trim(),
        targetType: ["revenue", "orders", "visits", "collections"].includes(String(targetType)) ? String(targetType) : "revenue",
        targetValue: Number(targetValue),
        achievedValue: achieved,
        status: achieved >= Number(targetValue) ? "achieved" : "active",
        notes: notes ? String(notes) : null,
        createdBy: req.user?.userId || null,
      },
    });
    return res.status(201).json({ success: true, salesTarget: target });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to create sales target" });
  }
});

fieldOperationsRouter.patch("/sales-targets/:id", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    const existing = await db.salesTarget.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Sales target not found" });
    const achievedValue = req.body?.achievedValue !== undefined ? Number(req.body.achievedValue) : existing.achievedValue;
    const status = achievedValue >= existing.targetValue ? "achieved" : req.body?.status || existing.status;
    const updated = await db.salesTarget.update({
      where: { id: existing.id },
      data: { achievedValue, status },
    });
    return res.json({ success: true, salesTarget: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to update sales target" });
  }
});

fieldOperationsRouter.delete("/sales-targets/:id", requireFieldManager, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  try {
    await db.salesTarget.deleteMany({ where: { id: req.params.id, tenantId } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to delete sales target" });
  }
});
