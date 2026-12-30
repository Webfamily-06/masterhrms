"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fieldOperationsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const socket_1 = require("../socket");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const pagination_1 = require("../lib/pagination");
const requireFieldManager = (0, domain_rbac_middleware_1.requireManagerOrAboveGuard)({
    allowedPermissions: ["operations.manage", "hrm.field_ops.manage", "sales.targets.manage"],
    deniedMessage: "Forbidden: Manager, Operations, or Administrator privileges are required for field operations telemetry & management.",
});
const requireCollectionVerifier = (0, domain_rbac_middleware_1.requireFinanceOrOpsGuard)({
    allowedPermissions: ["finance.payments.verify", "operations.manage"],
    deniedMessage: "Forbidden: Finance, Operations, or Administrator privileges are required to verify field collections.",
});
const db = prisma_1.prisma;
exports.fieldOperationsRouter = (0, express_1.Router)();
exports.fieldOperationsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function getTenantId(req, res) {
    const tid = req.tenantId || req.user?.tenantId;
    if (!tid) {
        res.status(400).json({ error: "Tenant context is required" });
        return null;
    }
    return tid;
}
async function resolveCallerEmployeeId(tenantId, req) {
    if (!req.user?.userId)
        return null;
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
// ─── 1. Live Field Monitoring (Live Location + Card View + Route Timeline) ───
exports.fieldOperationsRouter.get("/monitoring/live", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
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
            db.employeeDeviceBinding.findMany({ where: { tenantId }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
            db.fieldVisitLog.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                take: 100,
            }).catch(() => []),
            db.sosAlert.count({ where: { tenantId, status: "open" } }),
        ]);
        const latestByEmp = new Map();
        for (const l of logs) {
            if (!latestByEmp.has(l.employeeId))
                latestByEmp.set(l.employeeId, l);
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
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load field monitoring telemetry" });
    }
});
exports.fieldOperationsRouter.get("/monitoring/timeline", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canViewTeam = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage", "hrm.field_ops.manage"]);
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
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load route timeline" });
    }
});
// Single & Offline Batch Telemetry Ingestion (MasterHRMS Offline GPS Sync)
exports.fieldOperationsRouter.post("/telemetry", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canSubmitForOthers = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage"]);
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        const employeeId = canSubmitForOthers && req.body?.employeeId
            ? String(req.body.employeeId)
            : String(callerEmpId || "");
        if (!employeeId || req.body?.latitude === undefined || req.body?.longitude === undefined) {
            return res.status(400).json({ error: "employeeId, latitude, and longitude are required" });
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to log telemetry" });
    }
});
exports.fieldOperationsRouter.post("/telemetry/batch", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canSubmitForOthers = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage"]);
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        const items = Array.isArray(req.body?.events) ? req.body.events : [];
        let ingested = 0;
        for (const ev of items.slice(0, 200)) {
            const empId = canSubmitForOthers && ev.employeeId ? String(ev.employeeId) : String(callerEmpId || "");
            if (!empId || ev.latitude === undefined || ev.longitude === undefined)
                continue;
            if (ev.clientEventId) {
                const dup = await db.fieldTelemetryLog.findFirst({ where: { tenantId, clientEventId: String(ev.clientEventId) } });
                if (dup)
                    continue;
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to ingest offline telemetry batch" });
    }
});
// ─── 2. Registered Devices & UID Binding (MasterHRMS Device UID Binding) ───────────────────
exports.fieldOperationsRouter.get("/devices", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [devices, employees] = await Promise.all([
            db.employeeDeviceBinding.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true, employeeCode: true }, take: (0, pagination_1.resolveSafeTake)(req) }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
        return res.json({
            success: true,
            devices: devices.map((d) => ({ ...d, employeeName: empMap.get(d.employeeId) || "Employee" })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load registered devices" });
    }
});
exports.fieldOperationsRouter.post("/devices/register", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canManageDevices = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage"]);
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        const employeeId = canManageDevices && req.body?.employeeId
            ? String(req.body.employeeId)
            : String(callerEmpId || "");
        const deviceUid = String(req.body?.deviceUid || "").trim();
        if (!employeeId || !deviceUid)
            return res.status(400).json({ error: "employeeId and deviceUid are required" });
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
        return res.status(201).json({ success: true, device });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to register device" });
    }
});
exports.fieldOperationsRouter.patch("/devices/:id/revoke", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const existing = await db.employeeDeviceBinding.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Device binding not found" });
        const nextStatus = existing.status === "revoked" ? "active" : "revoked";
        const updated = await db.employeeDeviceBinding.update({ where: { id: existing.id }, data: { status: nextStatus } });
        return res.json({ success: true, device: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to update device status" });
    }
});
// ─── 3. SOS Emergency Alerts (MasterHRMS SOS Alerts) ──────────────────────────────
exports.fieldOperationsRouter.get("/sos", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [alerts, employees] = await Promise.all([
            db.sosAlert.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 100 }),
            db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true, phone: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, { name: `${e.firstName} ${e.lastName}`.trim(), phone: e.phone }]));
        return res.json({
            success: true,
            alerts: alerts.map((a) => ({
                ...a,
                employeeName: empMap.get(a.employeeId)?.name || "Employee",
                employeePhone: empMap.get(a.employeeId)?.phone || null,
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load SOS alerts" });
    }
});
exports.fieldOperationsRouter.post("/sos", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canActOnBehalf = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage"]);
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        const employeeId = canActOnBehalf && req.body?.employeeId
            ? String(req.body.employeeId)
            : String(callerEmpId || "");
        if (!employeeId)
            return res.status(400).json({ error: "Employee profile required to trigger SOS" });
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
        try {
            (0, socket_1.broadcastToTenant)(tenantId, "field:sos:triggered", { alert });
        }
        catch { }
        return res.status(201).json({ success: true, alert });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to trigger SOS alert" });
    }
});
exports.fieldOperationsRouter.patch("/sos/:id/resolve", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const existing = await db.sosAlert.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "SOS alert not found" });
        const nextStatus = req.body?.status === "acknowledged" ? "acknowledged" : "resolved";
        const updated = await db.sosAlert.update({
            where: { id: existing.id },
            data: {
                status: nextStatus,
                resolvedById: req.user?.userId || null,
                resolutionNotes: req.body?.resolutionNotes ? String(req.body.resolutionNotes) : null,
                resolvedAt: nextStatus === "resolved" ? new Date() : null,
            },
        });
        return res.json({ success: true, alert: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to resolve SOS alert" });
    }
});
// ─── 4. Field Tasks (MasterHRMS Field Tasks) ───────────────────────────────────────
exports.fieldOperationsRouter.get("/tasks", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [tasks, employees] = await Promise.all([
            db.fieldTask.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 150 }),
            db.employee.findMany({ where: { tenantId, status: "active" }, select: { id: true, firstName: true, lastName: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
        return res.json({
            success: true,
            tasks: tasks.map((t) => ({ ...t, assignedEmployeeName: t.assignedEmployeeId ? empMap.get(t.assignedEmployeeId) || "Assigned" : "Unassigned" })),
            employees: employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`.trim() })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load field tasks" });
    }
});
exports.fieldOperationsRouter.post("/tasks", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { title, description, assignedEmployeeId, clientName, address, latitude, longitude, priority, dueDate } = req.body || {};
        if (!title?.trim())
            return res.status(400).json({ error: "Task title is required" });
        const task = await db.fieldTask.create({
            data: {
                tenantId,
                title: String(title).trim(),
                description: description ? String(description).trim() : null,
                assignedEmployeeId: assignedEmployeeId || null,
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create field task" });
    }
});
exports.fieldOperationsRouter.patch("/tasks/:id/status", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const existing = await db.fieldTask.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Field task not found" });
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to update task status" });
    }
});
exports.fieldOperationsRouter.delete("/tasks/:id", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.fieldTask.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete field task" });
    }
});
// ─── 5. Journey Plans / Beat Routes (MasterHRMS Journey Plans) ────────────────────
exports.fieldOperationsRouter.get("/journey-plans", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [plans, employees] = await Promise.all([
            db.journeyPlan.findMany({ where: { tenantId }, orderBy: { planDate: "desc" }, take: 100 }),
            db.employee.findMany({ where: { tenantId, status: "active" }, select: { id: true, firstName: true, lastName: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
        return res.json({
            success: true,
            journeyPlans: plans.map((p) => ({ ...p, employeeName: empMap.get(p.employeeId) || "Field Rep" })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load journey plans" });
    }
});
exports.fieldOperationsRouter.post("/journey-plans", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { title, employeeId, planDate, stops, totalDistanceKm, notes } = req.body || {};
        if (!title?.trim() || !employeeId || !planDate) {
            return res.status(400).json({ error: "title, employeeId, and planDate are required" });
        }
        const plan = await db.journeyPlan.create({
            data: {
                tenantId,
                title: String(title).trim(),
                employeeId: String(employeeId),
                planDate: new Date(`${String(planDate).slice(0, 10)}T00:00:00.000Z`),
                stopsJson: (Array.isArray(stops) ? stops : []),
                totalDistanceKm: Number(totalDistanceKm || 0),
                notes: notes ? String(notes) : null,
                createdBy: req.user?.userId || null,
            },
        });
        return res.status(201).json({ success: true, journeyPlan: plan });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create journey plan" });
    }
});
exports.fieldOperationsRouter.delete("/journey-plans/:id", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.journeyPlan.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete journey plan" });
    }
});
// ─── 6. Field Payment Collections (MasterHRMS Payment Collections -> Accounting Sync) ─
exports.fieldOperationsRouter.get("/collections", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [collections, employees] = await Promise.all([
            db.fieldPaymentCollection.findMany({ where: { tenantId }, orderBy: { collectedAt: "desc" }, take: 150 }),
            db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
        return res.json({
            success: true,
            collections: collections.map((c) => ({ ...c, employeeName: empMap.get(c.employeeId) || "Collector" })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load payment collections" });
    }
});
exports.fieldOperationsRouter.post("/collections", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canActOnBehalf = (0, domain_rbac_middleware_1.isManagerOrAboveActor)(req, ["operations.manage"]);
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        const employeeId = canActOnBehalf && req.body?.employeeId
            ? String(req.body.employeeId)
            : String(callerEmpId || "");
        const { clientName, amount, paymentMode, referenceNo, receiptUrl, remarks } = req.body || {};
        if (!employeeId || !clientName?.trim() || !(Number(amount) > 0)) {
            return res.status(400).json({ error: "employeeId, clientName, and positive amount are required" });
        }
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to record payment collection" });
    }
});
exports.fieldOperationsRouter.patch("/collections/:id/verify", requireCollectionVerifier, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const existing = await db.fieldPaymentCollection.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Collection record not found" });
        const status = req.body?.status === "rejected" ? "rejected" : "verified";
        const updated = await db.fieldPaymentCollection.update({
            where: { id: existing.id },
            data: {
                status,
                verifiedById: req.user?.userId || null,
                verifiedAt: new Date(),
            },
        });
        if (status === "verified") {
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
            }).catch(() => { });
        }
        return res.json({ success: true, collection: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to verify collection" });
    }
});
// ─── 7. Sales Targets & Achievement (MasterHRMS Sales Targets) ─────────────────────
exports.fieldOperationsRouter.get("/sales-targets", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const [targets, employees] = await Promise.all([
            db.salesTarget.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 150 }),
            db.employee.findMany({ where: { tenantId }, select: { id: true, firstName: true, lastName: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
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
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load sales targets" });
    }
});
exports.fieldOperationsRouter.post("/sales-targets", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { employeeId, departmentId, periodType, periodLabel, targetType, targetValue, achievedValue, notes } = req.body || {};
        if (!periodLabel || !(Number(targetValue) > 0)) {
            return res.status(400).json({ error: "periodLabel and positive targetValue are required" });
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
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create sales target" });
    }
});
exports.fieldOperationsRouter.patch("/sales-targets/:id", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const existing = await db.salesTarget.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Sales target not found" });
        const achievedValue = req.body?.achievedValue !== undefined ? Number(req.body.achievedValue) : existing.achievedValue;
        const status = achievedValue >= existing.targetValue ? "achieved" : req.body?.status || existing.status;
        const updated = await db.salesTarget.update({
            where: { id: existing.id },
            data: { achievedValue, status },
        });
        return res.json({ success: true, salesTarget: updated });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to update sales target" });
    }
});
exports.fieldOperationsRouter.delete("/sales-targets/:id", requireFieldManager, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.salesTarget.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete sales target" });
    }
});
