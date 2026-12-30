"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.meSmartAttendanceRouter = exports.hrSmartAttendanceRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const attendance_service_1 = require("../services/attendance.service");
const smart_attendance_engine_service_1 = require("../services/smart-attendance-engine.service");
const biometric_consent_service_1 = require("../services/privacy/biometric-consent.service");
const HR_ATTENDANCE_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "manager",
];
function requireAttendanceAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_ATTENDANCE_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Manager role required." });
}
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    const email = req.user?.email;
    const emp = await db.employee.findFirst({
        where: {
            tenantId,
            OR: [
                ...(userId ? [{ userId }] : []),
                ...(email ? [{ email }] : []),
            ],
        },
        include: {
            branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } },
            department: { select: { id: true, name: true } },
            faceProfile: true,
        },
    });
    return emp;
}
async function executeSmartPunch(params) {
    const { db, tenantId, employee } = params;
    // Idempotency guard for offline batch sync
    if (params.offlineClientUuid) {
        const existing = await db.smartAttendancePunch.findFirst({
            where: { tenantId, offlineClientUuid: params.offlineClientUuid },
        });
        if (existing) {
            return { punch: existing, duplicate: true, syncedToCoreAttendance: Boolean(existing.attendanceId) };
        }
    }
    const branch = params.kiosk?.branch || employee.branch || null;
    const geo = (0, smart_attendance_engine_service_1.evaluateBranchGeofence)({
        punchLat: params.latitude,
        punchLng: params.longitude,
        branchLat: branch?.latitude ?? null,
        branchLng: branch?.longitude ?? null,
        radiusMeters: branch?.geofenceRadius ?? 500,
        captureMode: params.captureMode,
    });
    const faceProfile = employee.faceProfile ||
        (await db.employeeFaceProfile.findFirst({
            where: { tenantId, employeeId: employee.id, status: "active" },
        }));
    const faceEval = (0, smart_attendance_engine_service_1.compareFaceSignatures)({
        enrolledSignature: faceProfile?.faceSignatureHash || null,
        enrolledPhotoUrl: faceProfile?.enrolledPhotoUrl || null,
        liveSelfieUrl: params.selfiePhotoUrl || null,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
    });
    const risk = (0, smart_attendance_engine_service_1.evaluateSmartPunchRisk)({
        geofenceStatus: geo.geofenceStatus,
        distanceMeters: geo.distanceMeters,
        allowedRadiusMeters: geo.allowedRadiusMeters,
        faceMatchStatus: faceEval.faceMatchStatus,
        faceMatchScore: faceEval.faceMatchScore,
        livenessPassed: faceEval.livenessPassed,
        requireSelfie: params.kiosk ? params.kiosk.requireSelfie : true,
    });
    const parsedPunchDate = params.punchTime ? new Date(params.punchTime) : new Date();
    const punchDate = Number.isNaN(parsedPunchDate.getTime()) ? new Date() : parsedPunchDate;
    let attendanceId = null;
    let coreSyncNote = null;
    // Sync verified punches straight into authoritative core Attendance table
    if (risk.verificationStatus === "verified") {
        try {
            const attRes = await attendance_service_1.AttendanceService.recordPunch(tenantId, employee.id, {
                type: params.punchType,
                timestamp: punchDate,
                latitude: params.latitude ?? undefined,
                longitude: params.longitude ?? undefined,
                source: params.captureMode.toUpperCase(),
                ipAddress: params.ipAddress,
                deviceId: params.kiosk?.kioskCode,
                notes: `[Smart:${params.captureMode}] Face:${faceEval.faceMatchStatus}(${faceEval.faceMatchScore}%) Geo:${geo.geofenceStatus}`,
            });
            attendanceId = attRes?.record?.id || attRes?.id || attRes?.attendance?.id || null;
        }
        catch (syncErr) {
            // Do not fail smart punch audit log if employee already checked in/out today
            coreSyncNote = syncErr?.message || "Core attendance already recorded for this period.";
        }
    }
    const punch = await db.smartAttendancePunch.create({
        data: {
            tenantId,
            employeeId: employee.id,
            attendanceId,
            branchId: branch?.id || employee.branchId || null,
            kioskId: params.kiosk?.id || null,
            punchType: params.punchType,
            captureMode: params.captureMode,
            punchTime: punchDate,
            latitude: params.latitude ?? null,
            longitude: params.longitude ?? null,
            accuracyMeters: params.accuracyMeters ?? null,
            distanceFromBranchMeters: geo.distanceMeters,
            geofenceStatus: geo.geofenceStatus,
            selfiePhotoUrl: params.selfiePhotoUrl ? String(params.selfiePhotoUrl).slice(0, 150000) : null,
            faceMatchScore: faceEval.faceMatchScore,
            faceMatchStatus: faceEval.faceMatchStatus,
            livenessPassed: faceEval.livenessPassed,
            offlineClientUuid: params.offlineClientUuid || null,
            syncedAt: params.captureMode === "offline_sync" ? new Date() : null,
            verificationStatus: risk.verificationStatus,
            flagReason: risk.flagReasons.join(" ") || coreSyncNote || null,
            deviceInfo: params.deviceInfo || null,
        },
        include: {
            employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
            branch: { select: { id: true, name: true } },
            kiosk: { select: { id: true, name: true, kioskCode: true } },
        },
    });
    if (params.kiosk?.id) {
        await db.attendanceKioskDevice
            .update({
            where: { id: params.kiosk.id },
            data: { lastHeartbeatAt: new Date() },
        })
            .catch(() => { });
    }
    return { punch, duplicate: false, syncedToCoreAttendance: Boolean(attendanceId), geo, faceEval, risk };
}
// =========================================================================
// HR & OPERATIONS SMART ATTENDANCE ADMIN API (/api/hr/smart-attendance)
// =========================================================================
exports.hrSmartAttendanceRouter = (0, express_1.Router)();
exports.hrSmartAttendanceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("smart-attendance"), requireAttendanceAdmin);
exports.hrSmartAttendanceRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const [punches, kiosks, fieldVisits, faceProfiles, branches, employees] = await Promise.all([
            db.smartAttendancePunch.findMany({
                where: { tenantId },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
                    branch: { select: { id: true, name: true } },
                    kiosk: { select: { id: true, name: true, kioskCode: true } },
                },
                orderBy: { punchTime: "desc" },
                take: 100,
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (attendanceKioskDevice) totals
            db.attendanceKioskDevice.findMany({
                where: { tenantId },
                include: { branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } } },
                orderBy: { createdAt: "desc" },
            }),
            db.fieldVisitLog.findMany({
                where: { tenantId },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
                },
                orderBy: { checkInAt: "desc" },
                take: 60,
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (employeeFaceProfile) totals
            db.employeeFaceProfile.findMany({
                where: { tenantId },
                include: {
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
                },
                orderBy: { enrolledAt: "desc" },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (branch) totals
            db.branch.findMany({
                where: { tenantId },
                select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true },
                orderBy: { name: "asc" },
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true, branchId: true },
                orderBy: { firstName: "asc" },
                take: 250,
            }),
        ]);
        const todayPunches = punches.filter((p) => new Date(p.punchTime) >= startOfDay);
        const flaggedCount = punches.filter((p) => p.verificationStatus === "flagged").length;
        const faceMatchedCount = punches.filter((p) => p.faceMatchStatus === "matched").length;
        const activeFieldVisits = fieldVisits.filter((v) => v.status === "checked_in").length;
        return res.json({
            stats: {
                todayPunches: todayPunches.length,
                totalPunches: punches.length,
                flaggedCount,
                faceMatchRatePct: punches.length > 0 ? Math.round((faceMatchedCount / punches.length) * 100) : 100,
                enrolledFaces: faceProfiles.length,
                activeKiosks: kiosks.filter((k) => k.status === "active").length,
                activeFieldVisits,
                totalFieldDistanceKm: Math.round(fieldVisits.reduce((sum, v) => sum + Number(v.distanceKm || 0), 0) * 10) / 10,
            },
            punches,
            kiosks: kiosks.map((k) => ({
                ...k,
                pinHash: undefined,
            })),
            fieldVisits,
            faceProfiles,
            branches,
            employees,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load smart attendance overview." });
    }
});
exports.hrSmartAttendanceRouter.post("/punches/:id/review", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { decision, remarks } = req.body;
        if (!["approved", "rejected"].includes(decision)) {
            return res.status(400).json({ error: "Decision must be approved or rejected." });
        }
        const existing = await db.smartAttendancePunch.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Smart punch not found." });
        if (["approved", "rejected"].includes(existing.verificationStatus)) {
            return res.status(400).json({ error: `This punch has already been ${existing.verificationStatus}.` });
        }
        let attendanceId = existing.attendanceId;
        let syncWarning = null;
        if (decision === "approved" && !attendanceId) {
            try {
                const attRes = await attendance_service_1.AttendanceService.recordPunch(tenantId, existing.employeeId, {
                    type: existing.punchType === "check_out" ? "check_out" : "check_in",
                    timestamp: existing.punchTime,
                    latitude: existing.latitude ?? undefined,
                    longitude: existing.longitude ?? undefined,
                    source: "SMART_APPROVED",
                    notes: `[HR Approved Flagged Smart Punch by ${actor}] ${remarks || ""}`.trim(),
                });
                attendanceId = attRes?.record?.id || attRes?.id || attRes?.attendance?.id || null;
            }
            catch (syncErr) {
                syncWarning = syncErr?.message || "Core attendance could not be updated automatically.";
            }
        }
        const updated = await db.smartAttendancePunch.update({
            where: { id: existing.id },
            data: {
                verificationStatus: decision,
                attendanceId,
                reviewedBy: actor,
                reviewedAt: new Date(),
                flagReason: remarks ? `${existing.flagReason || ""} | HR: ${remarks}`.trim() : existing.flagReason,
            },
        });
        return res.json({ ...updated, syncedToCoreAttendance: Boolean(attendanceId), syncWarning });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to review smart punch." });
    }
});
exports.hrSmartAttendanceRouter.post("/kiosks", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, kioskCode, pin, branchId, locationLabel, requireSelfie = true, allowOfflineQueue = true } = req.body;
        const cleanName = String(name || "").trim();
        const cleanCode = String(kioskCode || "").trim().toUpperCase();
        const cleanPin = String(pin ?? "1234").trim();
        if (!cleanName || !cleanCode) {
            return res.status(400).json({ error: "Kiosk name and unique kiosk code are required." });
        }
        if (!/^\d{4,6}$/.test(cleanPin)) {
            return res.status(400).json({ error: "Kiosk unlock PIN must be 4 to 6 numeric digits." });
        }
        const created = await db.attendanceKioskDevice.create({
            data: {
                tenantId,
                branchId: branchId || null,
                name: cleanName,
                kioskCode: cleanCode,
                pinHash: (0, smart_attendance_engine_service_1.hashKioskPin)(cleanPin),
                locationLabel: locationLabel ? String(locationLabel).trim() : null,
                requireSelfie: Boolean(requireSelfie),
                allowOfflineQueue: Boolean(allowOfflineQueue),
                status: "active",
                lastHeartbeatAt: new Date(),
            },
            include: { branch: { select: { id: true, name: true } } },
        });
        return res.status(201).json({ ...created, pinHash: undefined });
    }
    catch (err) {
        if (err?.code === "P2002") {
            return res.status(409).json({ error: "A kiosk terminal with this code already exists." });
        }
        return res.status(500).json({ error: err.message || "Failed to register kiosk device." });
    }
});
exports.hrSmartAttendanceRouter.patch("/kiosks/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.attendanceKioskDevice.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "Kiosk device not found." });
        const data = {};
        if (req.body.status && ["active", "inactive"].includes(req.body.status))
            data.status = req.body.status;
        if (req.body.requireSelfie !== undefined)
            data.requireSelfie = Boolean(req.body.requireSelfie);
        if (req.body.allowOfflineQueue !== undefined)
            data.allowOfflineQueue = Boolean(req.body.allowOfflineQueue);
        if (req.body.pin !== undefined && req.body.pin !== "") {
            const cleanPin = String(req.body.pin).trim();
            if (!/^\d{4,6}$/.test(cleanPin)) {
                return res.status(400).json({ error: "Kiosk unlock PIN must be 4 to 6 numeric digits." });
            }
            data.pinHash = (0, smart_attendance_engine_service_1.hashKioskPin)(cleanPin);
        }
        const updated = await db.attendanceKioskDevice.update({ where: { id: existing.id }, data });
        return res.json({ ...updated, pinHash: undefined });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update kiosk device." });
    }
});
exports.hrSmartAttendanceRouter.post("/kiosks/:id/punch", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const kiosk = await db.attendanceKioskDevice.findFirst({
            where: { id: req.params.id, tenantId, status: "active" },
            include: { branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } } },
        });
        if (!kiosk)
            return res.status(404).json({ error: "Active kiosk terminal not found." });
        const { employeeCode, employeeId, punchType = "check_in", selfiePhotoUrl, kioskPin, offlineClientUuid, punchTime } = req.body;
        const cleanPin = String(kioskPin ?? "").trim();
        if (kiosk.pinHash) {
            if (!cleanPin) {
                return res.status(403).json({ error: "Kiosk unlock PIN is required to submit a punch." });
            }
            if ((0, smart_attendance_engine_service_1.hashKioskPin)(cleanPin) !== kiosk.pinHash) {
                return res.status(403).json({ error: "Invalid kiosk unlock PIN." });
            }
        }
        if (offlineClientUuid && !kiosk.allowOfflineQueue) {
            return res.status(403).json({ error: "Offline queue sync is disabled for this kiosk terminal." });
        }
        if (kiosk.requireSelfie && !String(selfiePhotoUrl || "").trim()) {
            return res.status(400).json({ error: "Live selfie capture is required on this kiosk terminal." });
        }
        if (punchTime && Number.isNaN(new Date(punchTime).getTime())) {
            return res.status(400).json({ error: "Invalid punch timestamp." });
        }
        const cleanCode = String(employeeCode || "").trim();
        if (!employeeId && !cleanCode) {
            return res.status(400).json({ error: "Employee code or employee selection is required." });
        }
        const employee = await db.employee.findFirst({
            where: {
                tenantId,
                ...(employeeId
                    ? { id: String(employeeId) }
                    : { employeeCode: { equals: cleanCode, mode: "insensitive" } }),
            },
            include: {
                branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } },
                faceProfile: true,
            },
        });
        if (!employee)
            return res.status(404).json({ error: "Employee code not recognized in this organization." });
        const result = await executeSmartPunch({
            db,
            tenantId,
            employee,
            kiosk,
            punchType: punchType === "check_out" ? "check_out" : "check_in",
            captureMode: offlineClientUuid ? "offline_sync" : "kiosk_shared",
            punchTime: punchTime || new Date(),
            latitude: kiosk.branch?.latitude ?? null,
            longitude: kiosk.branch?.longitude ?? null,
            selfiePhotoUrl: selfiePhotoUrl || null,
            offlineClientUuid: offlineClientUuid || null,
            deviceInfo: `Kiosk:${kiosk.kioskCode}`,
        });
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to record kiosk punch." });
    }
});
exports.hrSmartAttendanceRouter.get("/biometric-consents", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const limit = Number(req.query?.limit || 250);
        const statuses = await (0, biometric_consent_service_1.listTenantBiometricConsentStatuses)(db, tenantId, limit);
        return res.json({ data: statuses });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load tenant biometric consent statuses." });
    }
});
exports.hrSmartAttendanceRouter.post("/employees/:employeeId/enroll-face", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { selfiePhotoUrl } = req.body;
        if (!selfiePhotoUrl)
            return res.status(400).json({ error: "Reference selfie image is required." });
        const emp = await db.employee.findFirst({ where: { id: req.params.employeeId, tenantId } });
        if (!emp)
            return res.status(404).json({ error: "Employee not found." });
        const sig = (0, smart_attendance_engine_service_1.computeDeterministicFaceSignature)(selfiePhotoUrl);
        const profile = await db.employeeFaceProfile.upsert({
            where: { employeeId: emp.id },
            create: {
                tenantId,
                employeeId: emp.id,
                enrolledPhotoUrl: String(selfiePhotoUrl).slice(0, 150000),
                faceSignatureHash: sig,
                provider: "sandbox_face_v1",
                status: "active",
                enrolledBy: actor,
            },
            update: {
                enrolledPhotoUrl: String(selfiePhotoUrl).slice(0, 150000),
                faceSignatureHash: sig,
                status: "active",
                enrolledBy: actor,
                enrolledAt: new Date(),
            },
        });
        return res.status(201).json(profile);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to enroll face profile." });
    }
});
// =========================================================================
// EMPLOYEE SELF-SERVICE SMART ATTENDANCE & FIELD FORCE (/api/me/smart-attendance)
// =========================================================================
exports.meSmartAttendanceRouter = (0, express_1.Router)();
exports.meSmartAttendanceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("smart-attendance"));
exports.meSmartAttendanceRouter.get("/my-status", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp) {
            return res.json({ employee: null, faceProfile: null, recentPunches: [], fieldVisits: [] });
        }
        const [recentPunches, fieldVisits, consentState] = await Promise.all([
            db.smartAttendancePunch.findMany({
                where: { tenantId, employeeId: emp.id },
                include: { branch: { select: { name: true } } },
                orderBy: { punchTime: "desc" },
                take: 25,
            }),
            db.fieldVisitLog.findMany({
                where: { tenantId, employeeId: emp.id },
                orderBy: { checkInAt: "desc" },
                take: 25,
            }),
            (0, biometric_consent_service_1.getEmployeeBiometricConsent)(db, {
                tenantId,
                employeeId: emp.id,
                enforceSelf: false,
            }),
        ]);
        return res.json({
            employee: {
                id: emp.id,
                employeeCode: emp.employeeCode,
                firstName: emp.firstName,
                lastName: emp.lastName,
                branch: emp.branch,
            },
            faceProfile: emp.faceProfile ? { id: emp.faceProfile.id, status: emp.faceProfile.status, enrolledAt: emp.faceProfile.enrolledAt } : null,
            biometricConsent: consentState.consent,
            biometricConsentNotice: consentState.notice,
            recentPunches,
            fieldVisits,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load smart attendance status." });
    }
});
exports.meSmartAttendanceRouter.post("/enroll-face", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found for this account." });
        const { selfiePhotoUrl } = req.body;
        if (!selfiePhotoUrl)
            return res.status(400).json({ error: "Selfie image payload is required." });
        // FIX-035: Enforce explicit DPDP biometric consent before any biometric enrollment
        const consentGranted = await (0, biometric_consent_service_1.hasActiveBiometricConsent)(db, tenantId, emp.id);
        if (!consentGranted) {
            return res.status(403).json({
                error: "Explicit DPDP biometric consent is required before enrolling a facial profile. You may decline and use standard non-biometric attendance instead.",
                code: "BIOMETRIC_CONSENT_REQUIRED",
            });
        }
        // M-P0-11: Reject synthetic face-baseline:* tokens
        attendance_service_1.AttendanceService.assertValidBiometricToken(selfiePhotoUrl);
        const sig = (0, smart_attendance_engine_service_1.computeDeterministicFaceSignature)(selfiePhotoUrl);
        const profile = await db.employeeFaceProfile.upsert({
            where: { employeeId: emp.id },
            create: {
                tenantId,
                employeeId: emp.id,
                enrolledPhotoUrl: String(selfiePhotoUrl).slice(0, 150000),
                faceSignatureHash: sig,
                provider: "sandbox_face_v1",
                status: "active",
                enrolledBy: req.user?.email || "self",
            },
            update: {
                enrolledPhotoUrl: String(selfiePhotoUrl).slice(0, 150000),
                faceSignatureHash: sig,
                status: "active",
                enrolledBy: req.user?.email || "self",
                enrolledAt: new Date(),
            },
        });
        return res.status(201).json(profile);
    }
    catch (err) {
        const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
        return res.status(status).json({ error: err.message || "Failed to enroll face baseline.", ...(err?.code ? { code: err.code } : {}) });
    }
});
exports.meSmartAttendanceRouter.post("/punch", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found for this account." });
        const { punchType = "check_in", captureMode = "selfie_mobile", latitude, longitude, accuracyMeters, selfiePhotoUrl, verificationToken, offlineClientUuid, deviceInfo, } = req.body;
        // M-P0-11: Reject synthetic face-baseline:* verification tokens
        attendance_service_1.AttendanceService.assertValidBiometricToken(selfiePhotoUrl);
        attendance_service_1.AttendanceService.assertValidBiometricToken(verificationToken);
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
            req.socket?.remoteAddress;
        const result = await executeSmartPunch({
            db,
            tenantId,
            employee: emp,
            punchType: punchType === "check_out" ? "check_out" : "check_in",
            captureMode: ["selfie_mobile", "field_gps", "offline_sync"].includes(captureMode)
                ? captureMode
                : "selfie_mobile",
            latitude: latitude !== undefined && latitude !== null ? Number(latitude) : null,
            longitude: longitude !== undefined && longitude !== null ? Number(longitude) : null,
            accuracyMeters: accuracyMeters !== undefined && accuracyMeters !== null ? Number(accuracyMeters) : null,
            selfiePhotoUrl: selfiePhotoUrl || null,
            offlineClientUuid: offlineClientUuid || null,
            deviceInfo: deviceInfo || req.headers["user-agent"]?.slice(0, 200) || null,
            ipAddress,
        });
        return res.status(201).json(result);
    }
    catch (err) {
        const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
        return res.status(status).json({ error: err.message || "Failed to record smart punch.", ...(err?.code ? { code: err.code } : {}) });
    }
});
exports.meSmartAttendanceRouter.post("/offline-sync", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found for this account." });
        const queued = Array.isArray(req.body.punches) ? req.body.punches : [];
        if (queued.length === 0)
            return res.status(400).json({ error: "No offline punches supplied." });
        const results = [];
        for (const item of queued) {
            // M-P0-11: Reject synthetic face-baseline:* verification tokens in offline sync too
            attendance_service_1.AttendanceService.assertValidBiometricToken(item?.selfiePhotoUrl);
            attendance_service_1.AttendanceService.assertValidBiometricToken(item?.verificationToken);
            const r = await executeSmartPunch({
                db,
                tenantId,
                employee: emp,
                punchType: item.punchType === "check_out" ? "check_out" : "check_in",
                captureMode: "offline_sync",
                punchTime: item.punchTime || new Date(),
                latitude: item.latitude != null ? Number(item.latitude) : null,
                longitude: item.longitude != null ? Number(item.longitude) : null,
                selfiePhotoUrl: item.selfiePhotoUrl || null,
                offlineClientUuid: item.offlineClientUuid || null,
                deviceInfo: "OfflineSyncQueue",
            });
            // Also mirror into BiometricOfflineBuffer for unified audit traceability
            if (!r.duplicate) {
                await db.biometricOfflineBuffer
                    .create({
                    data: {
                        tenantId,
                        vendorType: "smart_mobile_offline",
                        rawPayload: JSON.stringify({
                            offlineClientUuid: item.offlineClientUuid,
                            punchType: item.punchType,
                            latitude: item.latitude,
                            longitude: item.longitude,
                        }),
                        employeeCode: emp.employeeCode,
                        punchTime: new Date(item.punchTime || Date.now()),
                        punchType: item.punchType === "check_out" ? "out" : "in",
                        verificationMode: "face",
                        status: "processed",
                        processedAt: new Date(),
                    },
                })
                    .catch(() => { });
            }
            results.push({ offlineClientUuid: item.offlineClientUuid, duplicate: r.duplicate, punchId: r.punch.id });
        }
        return res.status(201).json({
            syncedCount: results.filter((r) => !r.duplicate).length,
            skippedDuplicates: results.filter((r) => r.duplicate).length,
            results,
        });
    }
    catch (err) {
        const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
        return res.status(status).json({ error: err.message || "Failed to sync offline punches.", ...(err?.code ? { code: err.code } : {}) });
    }
});
exports.meSmartAttendanceRouter.post("/field-visits/check-in", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found for this account." });
        const { clientName, siteAddress, purpose, latitude, longitude, selfiePhotoUrl } = req.body;
        if (!clientName?.trim())
            return res.status(400).json({ error: "Client or site name is required." });
        const visit = await db.fieldVisitLog.create({
            data: {
                tenantId,
                employeeId: emp.id,
                clientName: String(clientName).trim(),
                siteAddress: siteAddress || null,
                purpose: purpose || null,
                status: "checked_in",
                checkInAt: new Date(),
                checkInLat: latitude != null ? Number(latitude) : null,
                checkInLng: longitude != null ? Number(longitude) : null,
                checkInSelfieUrl: selfiePhotoUrl ? String(selfiePhotoUrl).slice(0, 150000) : null,
            },
        });
        return res.status(201).json(visit);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to check in to field visit." });
    }
});
exports.meSmartAttendanceRouter.post("/field-visits/:id/check-out", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const visit = await db.fieldVisitLog.findFirst({
            where: { id: req.params.id, tenantId, employeeId: emp.id },
        });
        if (!visit)
            return res.status(404).json({ error: "Field visit record not found." });
        const outLat = req.body.latitude != null ? Number(req.body.latitude) : visit.checkInLat;
        const outLng = req.body.longitude != null ? Number(req.body.longitude) : visit.checkInLng;
        const distKm = req.body.distanceKm != null
            ? Number(req.body.distanceKm)
            : (0, smart_attendance_engine_service_1.computeFieldRouteDistanceKm)([
                { lat: visit.checkInLat, lng: visit.checkInLng },
                { lat: outLat, lng: outLng },
            ]);
        const updated = await db.fieldVisitLog.update({
            where: { id: visit.id },
            data: {
                status: "checked_out",
                checkOutAt: new Date(),
                checkOutLat: outLat ?? null,
                checkOutLng: outLng ?? null,
                distanceKm: distKm,
                outcomeNotes: req.body.outcomeNotes || null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to check out of field visit." });
    }
});
