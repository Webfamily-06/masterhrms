"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verticalsHealthcareRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const credential_vault_service_1 = require("../services/security/credential-vault.service");
const healthcare_vertical_service_1 = require("../services/verticals/healthcare-vertical.service");
exports.verticalsHealthcareRouter = (0, express_1.Router)();
// Enforce authenticated JWT session and strict tenant context isolation on every clinical endpoint
exports.verticalsHealthcareRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function extractCallerContext(req) {
    const tenantId = req.user?.tenantId || req.tenantId || null;
    const actorId = req.user?.userId || req.user?.id || null;
    return { tenantId, actorId };
}
function requireTenantAndActor(req, res) {
    const { tenantId, actorId } = extractCallerContext(req);
    if (!tenantId || !actorId) {
        res.status(403).json({
            error: "Forbidden: Valid authenticated tenant and user context required.",
            code: "MISSING_CONTEXT",
        });
        return null;
    }
    return { tenantId, actorId };
}
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof healthcare_vertical_service_1.HealthcareVerticalError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    if (err instanceof credential_vault_service_1.CredentialVaultError) {
        return res.status(400).json({
            error: err.message,
            code: err.code,
        });
    }
    console.error("[VerticalsHealthcareRoutes Error]:", err);
    return res.status(500).json({
        error: fallbackMessage,
        code: "INTERNAL_ERROR",
    });
}
// ─── 1. Overview KPIs ────────────────────────────────────────────────────────
/**
 * GET /api/verticals/healthcare/overview
 * Clinical KPIs: doctors, patients, availableBeds, occupiedBeds, activeLabs, pharmacyBatches, bloodUnits.
 */
exports.verticalsHealthcareRouter.get("/overview", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const referenceDate = typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
        const overview = await healthcare_vertical_service_1.HealthcareVerticalService.getOverview(ctx.tenantId, referenceDate);
        return res.status(200).json(overview);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load healthcare overview KPIs.");
    }
});
// ─── 2. Doctors (HRMS-Bound) ─────────────────────────────────────────────────
/**
 * GET /api/verticals/healthcare/doctors
 */
exports.verticalsHealthcareRouter.get("/doctors", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const referenceDate = typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
        const doctors = await healthcare_vertical_service_1.HealthcareVerticalService.listDoctors(ctx.tenantId, referenceDate);
        return res.status(200).json({ doctors, total: doctors.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list registered doctors.");
    }
});
/**
 * POST /api/verticals/healthcare/doctors
 */
exports.verticalsHealthcareRouter.post("/doctors", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const doctor = await healthcare_vertical_service_1.HealthcareVerticalService.registerDoctor(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(doctor);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register doctor profile.");
    }
});
// ─── 3. Patients, Encrypted PHI Vault & HIPAA Audit Log ──────────────────────
/**
 * GET /api/verticals/healthcare/patients
 * Returns safe patient metadata (never returns encrypted envelope or plaintext PHI notes).
 */
exports.verticalsHealthcareRouter.get("/patients", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const patients = await healthcare_vertical_service_1.HealthcareVerticalService.listPatients(ctx.tenantId);
        return res.status(200).json({ patients, total: patients.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list patients.");
    }
});
/**
 * POST /api/verticals/healthcare/patients
 * Registers a patient, encrypts PHI via CredentialVaultService (tenant AAD), and records PHI_CREATE audit.
 */
exports.verticalsHealthcareRouter.post("/patients", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(patient);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register patient.");
    }
});
/**
 * GET /api/verticals/healthcare/patients/:id/phi
 * Decrypts clinical PHI notes using tenant+patient AAD and appends immutable PHI_READ audit log entry.
 */
exports.verticalsHealthcareRouter.get("/patients/:id/phi", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const reason = typeof req.query.reason === "string" ? req.query.reason : undefined;
        const phi = await healthcare_vertical_service_1.HealthcareVerticalService.getPatientPhi(ctx.tenantId, String(req.params.id || ""), ctx.actorId, reason);
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.status(200).json(phi);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to access patient PHI record.");
    }
});
/**
 * GET /api/verticals/healthcare/patients/:id/encounter-bill
 * Aggregates unbilled appointments, discharged bed charges, completed lab/radiology orders,
 * and pharmacy dispensations using exact Decimal.js precision.
 */
exports.verticalsHealthcareRouter.get("/patients/:id/encounter-bill", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const taxRatePercent = typeof req.query.taxRatePercent === "string" && req.query.taxRatePercent.trim() !== ""
            ? req.query.taxRatePercent
            : undefined;
        const currency = typeof req.query.currency === "string" && req.query.currency.trim() !== ""
            ? req.query.currency
            : undefined;
        const bill = await healthcare_vertical_service_1.HealthcareVerticalService.generateEncounterBill(ctx.tenantId, String(req.params.id || ""), {
            taxRatePercent,
            currency,
            actorId: ctx.actorId,
        });
        return res.status(200).json(bill);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to generate unified encounter bill.");
    }
});
/**
 * GET /api/verticals/healthcare/phi-audit
 * Returns immutable HIPAA-style PHI access audit log entries for the tenant.
 */
exports.verticalsHealthcareRouter.get("/phi-audit", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const patientId = typeof req.query.patientId === "string" ? req.query.patientId : undefined;
        const logs = await healthcare_vertical_service_1.HealthcareVerticalService.listPhiAuditLogs(ctx.tenantId, patientId);
        return res.status(200).json({ logs, total: logs.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load PHI access audit logs.");
    }
});
// ─── 4. Outpatient Appointments ──────────────────────────────────────────────
/**
 * GET /api/verticals/healthcare/appointments
 */
exports.verticalsHealthcareRouter.get("/appointments", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const patientId = typeof req.query.patientId === "string" ? req.query.patientId : undefined;
        const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId : undefined;
        const appointments = await healthcare_vertical_service_1.HealthcareVerticalService.listAppointments(ctx.tenantId, {
            patientId,
            doctorId,
        });
        return res.status(200).json({ appointments, total: appointments.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list outpatient appointments.");
    }
});
/**
 * POST /api/verticals/healthcare/appointments
 * Enforces doctor license expiry compliance (HTTP 422 LICENSE_EXPIRED).
 */
exports.verticalsHealthcareRouter.post("/appointments", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const appointment = await healthcare_vertical_service_1.HealthcareVerticalService.scheduleAppointment(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(appointment);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to schedule appointment.");
    }
});
// ─── 5. Ward Beds & Inpatient Admissions ─────────────────────────────────────
/**
 * GET /api/verticals/healthcare/beds
 */
exports.verticalsHealthcareRouter.get("/beds", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const [beds, assignments] = await Promise.all([
            healthcare_vertical_service_1.HealthcareVerticalService.listBeds(ctx.tenantId),
            healthcare_vertical_service_1.HealthcareVerticalService.listBedAssignments(ctx.tenantId),
        ]);
        return res.status(200).json({ beds, assignments, total: beds.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list ward beds.");
    }
});
/**
 * POST /api/verticals/healthcare/beds
 */
exports.verticalsHealthcareRouter.post("/beds", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const bed = await healthcare_vertical_service_1.HealthcareVerticalService.registerBed(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(bed);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register ward bed.");
    }
});
/**
 * POST /api/verticals/healthcare/beds/admit
 * Admits a patient to an available bed (HTTP 409 BED_ALREADY_OCCUPIED if not available).
 */
exports.verticalsHealthcareRouter.post("/beds/admit", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const result = await healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to admit patient to bed.");
    }
});
/**
 * POST /api/verticals/healthcare/beds/assignments/:id/discharge
 * Discharges patient, calculates Decimal.js bed charges, and transitions bed to 'cleaning'.
 */
exports.verticalsHealthcareRouter.post("/beds/assignments/:id/discharge", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const result = await healthcare_vertical_service_1.HealthcareVerticalService.dischargeBed(ctx.tenantId, String(req.params.id || ""), req.body || {}, ctx.actorId);
        return res.status(200).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to discharge patient from bed.");
    }
});
/**
 * POST /api/verticals/healthcare/beds/:id/clean
 * Marks a cleaned bed back to 'available'.
 */
exports.verticalsHealthcareRouter.post("/beds/:id/clean", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const bed = await healthcare_vertical_service_1.HealthcareVerticalService.markBedCleaned(ctx.tenantId, String(req.params.id || ""), ctx.actorId);
        return res.status(200).json(bed);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to mark ward bed as cleaned.");
    }
});
// ─── 6. Pharmacy FEFO Batches & Dispensing ───────────────────────────────────
/**
 * GET /api/verticals/healthcare/pharmacy/batches
 */
exports.verticalsHealthcareRouter.get("/pharmacy/batches", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const referenceDate = typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
        const [batches, dispensations] = await Promise.all([
            healthcare_vertical_service_1.HealthcareVerticalService.listMedicineBatches(ctx.tenantId, referenceDate),
            healthcare_vertical_service_1.HealthcareVerticalService.listDispensations(ctx.tenantId),
        ]);
        return res.status(200).json({ batches, dispensations, total: batches.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list pharmacy medicine batches.");
    }
});
/**
 * POST /api/verticals/healthcare/pharmacy/batches
 */
exports.verticalsHealthcareRouter.post("/pharmacy/batches", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const batch = await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(batch);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to add pharmacy medicine batch.");
    }
});
/**
 * POST /api/verticals/healthcare/pharmacy/dispense
 * Dispenses medicines strictly via FEFO, blocking expired batches (HTTP 422 EXPIRED_BATCH_BLOCKED).
 */
exports.verticalsHealthcareRouter.post("/pharmacy/dispense", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const dispensation = await healthcare_vertical_service_1.HealthcareVerticalService.dispenseMedicine(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(dispensation);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to dispense pharmacy medicine.");
    }
});
// ─── 7. Lab & Radiology Orders ───────────────────────────────────────────────
/**
 * GET /api/verticals/healthcare/labs
 */
exports.verticalsHealthcareRouter.get("/labs", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const patientId = typeof req.query.patientId === "string" ? req.query.patientId : undefined;
        const modality = req.query.modality === "lab" || req.query.modality === "radiology"
            ? req.query.modality
            : undefined;
        const status = typeof req.query.status === "string" &&
            ["requested", "sample_collected", "in_progress", "completed"].includes(req.query.status)
            ? req.query.status
            : undefined;
        const orders = await healthcare_vertical_service_1.HealthcareVerticalService.listLabTests(ctx.tenantId, {
            patientId,
            modality,
            status,
        });
        return res.status(200).json({ labs: orders, orders, total: orders.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list lab and radiology orders.");
    }
});
/**
 * POST /api/verticals/healthcare/labs
 */
exports.verticalsHealthcareRouter.post("/labs", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const order = await healthcare_vertical_service_1.HealthcareVerticalService.orderLabTest(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(order);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create lab/radiology order.");
    }
});
/**
 * PATCH /api/verticals/healthcare/labs/:id
 */
exports.verticalsHealthcareRouter.patch("/labs/:id", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const updated = await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus(ctx.tenantId, String(req.params.id || ""), req.body || {}, ctx.actorId);
        return res.status(200).json(updated);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to update lab/radiology order status.");
    }
});
// ─── 8. Blood Bank & ABO/Rh Compatibility ────────────────────────────────────
/**
 * GET /api/verticals/healthcare/blood-bank
 */
exports.verticalsHealthcareRouter.get("/blood-bank", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const referenceDate = typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
        const units = await healthcare_vertical_service_1.HealthcareVerticalService.listBloodUnits(ctx.tenantId, referenceDate);
        return res.status(200).json({ units, total: units.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list blood bank inventory.");
    }
});
/**
 * POST /api/verticals/healthcare/blood-bank/units
 */
exports.verticalsHealthcareRouter.post("/blood-bank/units", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const unit = await healthcare_vertical_service_1.HealthcareVerticalService.addBloodUnit(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(201).json(unit);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register blood bank unit.");
    }
});
/**
 * POST /api/verticals/healthcare/blood-bank/transfuse
 * Enforces ABO/Rh compatibility (HTTP 422 BLOOD_TYPE_INCOMPATIBLE) & expiry (HTTP 422 BLOOD_UNIT_EXPIRED).
 */
exports.verticalsHealthcareRouter.post("/blood-bank/transfuse", async (req, res) => {
    try {
        const ctx = requireTenantAndActor(req, res);
        if (!ctx)
            return;
        const result = await healthcare_vertical_service_1.HealthcareVerticalService.transfuseBloodUnit(ctx.tenantId, req.body || {}, ctx.actorId);
        return res.status(200).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to execute blood transfusion.");
    }
});
