"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.attendanceVerificationRouter = void 0;
const crypto_1 = __importDefault(require("crypto"));
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const pagination_1 = require("../lib/pagination");
const requireAttendanceAdmin = (0, domain_rbac_middleware_1.requireHrAdminGuard)({
    allowedPermissions: ["hrm.attendance.manage"],
    deniedMessage: "Forbidden: HR or Attendance Administrator privileges are required to manage verification settings.",
});
const db = prisma_1.prisma;
exports.attendanceVerificationRouter = (0, express_1.Router)();
exports.attendanceVerificationRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function getTenantId(req, res) {
    const tid = req.tenantId || req.user?.tenantId;
    if (!tid) {
        res.status(400).json({ error: "Tenant context is required" });
        return null;
    }
    return tid;
}
function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function computeDynamicQrToken(seed, code, intervalSec, offsetSteps = 0) {
    const step = Math.floor(Date.now() / 1000 / Math.max(15, intervalSec)) + offsetSteps;
    const hmac = crypto_1.default.createHmac("sha256", seed).update(`${code}:${step}`).digest("hex").slice(0, 12).toUpperCase();
    return `MHRMS-QR:${code}:${step}:${hmac}`;
}
function ipMatchesRule(clientIp, rule) {
    const cleanIp = clientIp.replace(/^::ffff:/, "").trim();
    const cleanRule = rule.trim();
    if (!cleanRule)
        return false;
    if (cleanRule === "*" || cleanRule === cleanIp)
        return true;
    if (cleanRule.includes("/")) {
        const [base, maskStr] = cleanRule.split("/");
        const maskBits = parseInt(maskStr, 10);
        const ipParts = cleanIp.split(".").map(Number);
        const baseParts = base.split(".").map(Number);
        if (ipParts.length === 4 && baseParts.length === 4 && !Number.isNaN(maskBits)) {
            const ipInt = ((ipParts[0] << 24) | (ipParts[1] << 16) | (ipParts[2] << 8) | ipParts[3]) >>> 0;
            const baseInt = ((baseParts[0] << 24) | (baseParts[1] << 16) | (baseParts[2] << 8) | baseParts[3]) >>> 0;
            const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
            return (ipInt & mask) === (baseInt & mask);
        }
    }
    return false;
}
// ─── 1. Geofence Groups (MasterHRMS Geofence Verification) ──────────────────────────────
exports.attendanceVerificationRouter.get("/geofences", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const groups = await db.geofenceGroup.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        return res.json({ success: true, geofences: groups });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load geofence groups" });
    }
});
exports.attendanceVerificationRouter.post("/geofences", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { name, code, description, latitude, longitude, radiusMeters, maxAccuracyMeters, maxLocationAgeSec, blockMockLocations, assignedEmployeeIds } = req.body || {};
        if (!name || latitude === undefined || longitude === undefined) {
            return res.status(400).json({ error: "name, latitude, and longitude are required" });
        }
        const radius = Math.max(20, Math.min(10000, Number(radiusMeters || 150)));
        const geofence = await db.geofenceGroup.create({
            data: {
                tenantId,
                name: String(name).trim(),
                code: code ? String(code).trim() : null,
                description: description ? String(description).trim() : null,
                latitude: Number(latitude),
                longitude: Number(longitude),
                radiusMeters: radius,
                maxAccuracyMeters: Number(maxAccuracyMeters || 100),
                maxLocationAgeSec: Number(maxLocationAgeSec || 60),
                blockMockLocations: blockMockLocations !== false,
                assignedEmployeeIds: Array.isArray(assignedEmployeeIds) ? assignedEmployeeIds : [],
                createdBy: req.user?.userId || null,
            },
        });
        return res.status(201).json({ success: true, geofence });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create geofence group" });
    }
});
exports.attendanceVerificationRouter.delete("/geofences/:id", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.geofenceGroup.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete geofence group" });
    }
});
exports.attendanceVerificationRouter.post("/geofences/validate", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { latitude, longitude, accuracyMeters, isMockLocation } = req.body || {};
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /geofences/validate (geofenceGroup) requires complete scoped set for transactional/business integrity
        const groups = await db.geofenceGroup.findMany({ where: { tenantId, isActive: true } });
        if (groups.length === 0)
            return res.json({ valid: true, matchedGeofence: null, distanceMeters: 0 });
        if (isMockLocation && groups.some((g) => g.blockMockLocations)) {
            return res.json({ valid: false, reason: "Mock / simulated GPS location detected and blocked by policy." });
        }
        let best = null;
        for (const g of groups) {
            const dist = Math.round(haversineMeters(Number(latitude), Number(longitude), g.latitude, g.longitude));
            if (!best || dist < best.distance)
                best = { group: g, distance: dist };
        }
        const inside = best ? best.distance <= best.group.radiusMeters : false;
        const accuracyOk = !accuracyMeters || !best || Number(accuracyMeters) <= best.group.maxAccuracyMeters;
        return res.json({
            valid: inside && accuracyOk,
            distanceMeters: best?.distance ?? null,
            matchedGeofence: inside ? best?.group : null,
            nearestGeofence: best?.group?.name || null,
            reason: !inside ? `Outside geofence (${best?.distance}m away, max ${best?.group?.radiusMeters}m)` : !accuracyOk ? "GPS accuracy too low" : null,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to validate geofence" });
    }
});
// ─── 2. IP Groups (MasterHRMS IP Verification) ───────────────────────────────
exports.attendanceVerificationRouter.get("/ip-groups", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        const detectedIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        const groups = await db.attendanceIpGroup.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        return res.json({ success: true, detectedIp, ipGroups: groups });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load IP groups" });
    }
});
exports.attendanceVerificationRouter.post("/ip-groups", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { name, description, ipRanges } = req.body || {};
        const ranges = Array.isArray(ipRanges)
            ? ipRanges.map((r) => String(r).trim()).filter(Boolean)
            : String(ipRanges || "")
                .split(/[\n,]/)
                .map((r) => r.trim())
                .filter(Boolean);
        if (!name || ranges.length === 0) {
            return res.status(400).json({ error: "name and at least one IP address or CIDR range are required" });
        }
        const group = await db.attendanceIpGroup.create({
            data: {
                tenantId,
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                ipRangesJson: ranges,
                createdBy: req.user?.userId || null,
            },
        });
        return res.status(201).json({ success: true, ipGroup: group });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create IP group" });
    }
});
exports.attendanceVerificationRouter.delete("/ip-groups/:id", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.attendanceIpGroup.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete IP group" });
    }
});
exports.attendanceVerificationRouter.post("/ip-groups/validate", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /ip-groups/validate (attendanceIpGroup) requires complete scoped set for transactional/business integrity
        const groups = await db.attendanceIpGroup.findMany({ where: { tenantId, isActive: true } });
        if (groups.length === 0)
            return res.json({ valid: true, clientIp, matchedGroup: null });
        const matched = groups.find((g) => {
            const list = Array.isArray(g.ipRangesJson) ? g.ipRangesJson : [];
            return list.some((rule) => ipMatchesRule(clientIp, rule));
        });
        return res.json({ valid: Boolean(matched), clientIp, matchedGroup: matched?.name || null });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to validate IP" });
    }
});
// ─── 3. QR & Dynamic QR Checkpoints (MasterHRMS Static & Dynamic QR) ─────
exports.attendanceVerificationRouter.get("/qr-groups", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const canViewLiveSeedToken = (0, domain_rbac_middleware_1.isHrAdminActor)(req, ["hrm.attendance.manage", "hrm.attendance.kiosk"]);
        const groups = await db.qrCodeGroup.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        const enriched = groups.map((g) => ({
            id: g.id,
            name: g.name,
            code: g.code,
            mode: g.mode,
            rotationIntervalSec: g.rotationIntervalSec,
            locationName: g.locationName,
            isActive: g.isActive,
            currentToken: canViewLiveSeedToken
                ? g.mode === "dynamic"
                    ? computeDynamicQrToken(g.secretSeed, g.code, g.rotationIntervalSec)
                    : `MHRMS-QR:${g.code}:STATIC`
                : null,
            createdAt: g.createdAt,
        }));
        return res.json({ success: true, qrGroups: enriched });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load QR groups" });
    }
});
exports.attendanceVerificationRouter.post("/qr-groups", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { name, code, mode, rotationIntervalSec, locationName } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "QR checkpoint name is required" });
        const cleanCode = (code ? String(code) : `QR-${crypto_1.default.randomBytes(3).toString("hex")}`).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
        const group = await db.qrCodeGroup.create({
            data: {
                tenantId,
                name: String(name).trim(),
                code: cleanCode,
                mode: mode === "dynamic" ? "dynamic" : "static",
                rotationIntervalSec: Math.max(15, Math.min(300, Number(rotationIntervalSec || 60))),
                secretSeed: crypto_1.default.randomBytes(24).toString("hex"),
                locationName: locationName ? String(locationName).trim() : null,
                createdBy: req.user?.userId || null,
            },
        });
        return res.status(201).json({ success: true, qrGroup: group });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create QR checkpoint" });
    }
});
exports.attendanceVerificationRouter.delete("/qr-groups/:id", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.qrCodeGroup.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete QR checkpoint" });
    }
});
exports.attendanceVerificationRouter.post("/qr-groups/verify", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const token = String(req.body?.token || "").trim();
        const parts = token.split(":");
        if (parts.length < 3 || parts[0] !== "MHRMS-QR") {
            return res.status(400).json({ valid: false, error: "Invalid MasterHRMS QR token format" });
        }
        const code = parts[1];
        const group = await db.qrCodeGroup.findFirst({ where: { tenantId, code, isActive: true } });
        if (!group)
            return res.status(404).json({ valid: false, error: "QR checkpoint not found or inactive" });
        if (group.mode === "static") {
            return res.json({ valid: token === `MHRMS-QR:${group.code}:STATIC`, checkpoint: group.name, mode: "static" });
        }
        // Accept current window or previous window (grace for clock/scan lag)
        const curr = computeDynamicQrToken(group.secretSeed, group.code, group.rotationIntervalSec, 0);
        const prev = computeDynamicQrToken(group.secretSeed, group.code, group.rotationIntervalSec, -1);
        const valid = token === curr || token === prev;
        return res.json({ valid, checkpoint: group.name, mode: "dynamic" });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to verify QR token" });
    }
});
// ─── 4. Work Sites (MasterHRMS Work Sites) ─────────────
exports.attendanceVerificationRouter.get("/sites", async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const sites = await db.workSite.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        return res.json({ success: true, sites });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load work sites" });
    }
});
exports.attendanceVerificationRouter.post("/sites", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        const { name, code, clientName, address, latitude, longitude, radiusMeters, geofenceGroupId, qrCodeGroupId } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "Site name is required" });
        const site = await db.workSite.create({
            data: {
                tenantId,
                name: String(name).trim(),
                code: code ? String(code).trim() : null,
                clientName: clientName ? String(clientName).trim() : null,
                address: address ? String(address).trim() : null,
                latitude: latitude !== undefined && latitude !== "" ? Number(latitude) : null,
                longitude: longitude !== undefined && longitude !== "" ? Number(longitude) : null,
                radiusMeters: Number(radiusMeters || 200),
                geofenceGroupId: geofenceGroupId || null,
                qrCodeGroupId: qrCodeGroupId || null,
            },
        });
        return res.status(201).json({ success: true, site });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to create work site" });
    }
});
exports.attendanceVerificationRouter.delete("/sites/:id", requireAttendanceAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    try {
        await db.workSite.deleteMany({ where: { id: req.params.id, tenantId } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to delete work site" });
    }
});
