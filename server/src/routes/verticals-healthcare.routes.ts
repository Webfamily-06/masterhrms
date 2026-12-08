import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { CredentialVaultError } from "../services/security/credential-vault.service";
import {
  HealthcareVerticalError,
  HealthcareVerticalService,
  LabModality,
  LabTestStatus,
} from "../services/verticals/healthcare-vertical.service";

export const verticalsHealthcareRouter = Router();

// Enforce authenticated JWT session and strict tenant context isolation on every clinical endpoint
verticalsHealthcareRouter.use(requireAuth, resolveTenantContext);

function extractCallerContext(req: AuthRequest): {
  tenantId: string | null;
  actorId: string | null;
} {
  const tenantId = req.user?.tenantId || req.tenantId || null;
  const actorId = req.user?.userId || req.user?.id || null;
  return { tenantId, actorId };
}

function requireTenantAndActor(
  req: AuthRequest,
  res: Response
): { tenantId: string; actorId: string } | null {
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

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof HealthcareVerticalError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (err instanceof CredentialVaultError) {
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
verticalsHealthcareRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const referenceDate =
      typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
    const overview = await HealthcareVerticalService.getOverview(ctx.tenantId, referenceDate);
    return res.status(200).json(overview);
  } catch (err) {
    return handleRouteError(res, err, "Failed to load healthcare overview KPIs.");
  }
});

// ─── 2. Doctors (HRMS-Bound) ─────────────────────────────────────────────────

/**
 * GET /api/verticals/healthcare/doctors
 */
verticalsHealthcareRouter.get("/doctors", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const referenceDate =
      typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
    const doctors = await HealthcareVerticalService.listDoctors(ctx.tenantId, referenceDate);
    return res.status(200).json({ doctors, total: doctors.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list registered doctors.");
  }
});

/**
 * POST /api/verticals/healthcare/doctors
 */
verticalsHealthcareRouter.post("/doctors", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const doctor = await HealthcareVerticalService.registerDoctor(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(doctor);
  } catch (err) {
    return handleRouteError(res, err, "Failed to register doctor profile.");
  }
});

// ─── 3. Patients, Encrypted PHI Vault & HIPAA Audit Log ──────────────────────

/**
 * GET /api/verticals/healthcare/patients
 * Returns safe patient metadata (never returns encrypted envelope or plaintext PHI notes).
 */
verticalsHealthcareRouter.get("/patients", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const patients = await HealthcareVerticalService.listPatients(ctx.tenantId);
    return res.status(200).json({ patients, total: patients.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list patients.");
  }
});

/**
 * POST /api/verticals/healthcare/patients
 * Registers a patient, encrypts PHI via CredentialVaultService (tenant AAD), and records PHI_CREATE audit.
 */
verticalsHealthcareRouter.post("/patients", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const patient = await HealthcareVerticalService.registerPatient(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(patient);
  } catch (err) {
    return handleRouteError(res, err, "Failed to register patient.");
  }
});

/**
 * GET /api/verticals/healthcare/patients/:id/phi
 * Decrypts clinical PHI notes using tenant+patient AAD and appends immutable PHI_READ audit log entry.
 */
verticalsHealthcareRouter.get("/patients/:id/phi", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const reason = typeof req.query.reason === "string" ? req.query.reason : undefined;
    const phi = await HealthcareVerticalService.getPatientPhi(
      ctx.tenantId,
      String(req.params.id || ""),
      ctx.actorId,
      reason
    );

    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.status(200).json(phi);
  } catch (err) {
    return handleRouteError(res, err, "Failed to access patient PHI record.");
  }
});

/**
 * GET /api/verticals/healthcare/patients/:id/encounter-bill
 * Aggregates unbilled appointments, discharged bed charges, completed lab/radiology orders,
 * and pharmacy dispensations using exact Decimal.js precision.
 */
verticalsHealthcareRouter.get(
  "/patients/:id/encounter-bill",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = requireTenantAndActor(req, res);
      if (!ctx) return;

      const taxRatePercent =
        typeof req.query.taxRatePercent === "string" && req.query.taxRatePercent.trim() !== ""
          ? req.query.taxRatePercent
          : undefined;
      const currency =
        typeof req.query.currency === "string" && req.query.currency.trim() !== ""
          ? req.query.currency
          : undefined;

      const bill = await HealthcareVerticalService.generateEncounterBill(
        ctx.tenantId,
        String(req.params.id || ""),
        {
          taxRatePercent,
          currency,
          actorId: ctx.actorId,
        }
      );
      return res.status(200).json(bill);
    } catch (err) {
      return handleRouteError(res, err, "Failed to generate unified encounter bill.");
    }
  }
);

/**
 * GET /api/verticals/healthcare/phi-audit
 * Returns immutable HIPAA-style PHI access audit log entries for the tenant.
 */
verticalsHealthcareRouter.get("/phi-audit", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const patientId =
      typeof req.query.patientId === "string" ? req.query.patientId : undefined;
    const logs = await HealthcareVerticalService.listPhiAuditLogs(ctx.tenantId, patientId);
    return res.status(200).json({ logs, total: logs.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load PHI access audit logs.");
  }
});

// ─── 4. Outpatient Appointments ──────────────────────────────────────────────

/**
 * GET /api/verticals/healthcare/appointments
 */
verticalsHealthcareRouter.get("/appointments", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const patientId =
      typeof req.query.patientId === "string" ? req.query.patientId : undefined;
    const doctorId =
      typeof req.query.doctorId === "string" ? req.query.doctorId : undefined;
    const appointments = await HealthcareVerticalService.listAppointments(ctx.tenantId, {
      patientId,
      doctorId,
    });
    return res.status(200).json({ appointments, total: appointments.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list outpatient appointments.");
  }
});

/**
 * POST /api/verticals/healthcare/appointments
 * Enforces doctor license expiry compliance (HTTP 422 LICENSE_EXPIRED).
 */
verticalsHealthcareRouter.post("/appointments", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const appointment = await HealthcareVerticalService.scheduleAppointment(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(appointment);
  } catch (err) {
    return handleRouteError(res, err, "Failed to schedule appointment.");
  }
});

// ─── 5. Ward Beds & Inpatient Admissions ─────────────────────────────────────

/**
 * GET /api/verticals/healthcare/beds
 */
verticalsHealthcareRouter.get("/beds", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const [beds, assignments] = await Promise.all([
      HealthcareVerticalService.listBeds(ctx.tenantId),
      HealthcareVerticalService.listBedAssignments(ctx.tenantId),
    ]);
    return res.status(200).json({ beds, assignments, total: beds.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list ward beds.");
  }
});

/**
 * POST /api/verticals/healthcare/beds
 */
verticalsHealthcareRouter.post("/beds", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const bed = await HealthcareVerticalService.registerBed(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(bed);
  } catch (err) {
    return handleRouteError(res, err, "Failed to register ward bed.");
  }
});

/**
 * POST /api/verticals/healthcare/beds/admit
 * Admits a patient to an available bed (HTTP 409 BED_ALREADY_OCCUPIED if not available).
 */
verticalsHealthcareRouter.post("/beds/admit", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const result = await HealthcareVerticalService.admitPatientToBed(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(result);
  } catch (err) {
    return handleRouteError(res, err, "Failed to admit patient to bed.");
  }
});

/**
 * POST /api/verticals/healthcare/beds/assignments/:id/discharge
 * Discharges patient, calculates Decimal.js bed charges, and transitions bed to 'cleaning'.
 */
verticalsHealthcareRouter.post(
  "/beds/assignments/:id/discharge",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = requireTenantAndActor(req, res);
      if (!ctx) return;

      const result = await HealthcareVerticalService.dischargeBed(
        ctx.tenantId,
        String(req.params.id || ""),
        req.body || {},
        ctx.actorId
      );
      return res.status(200).json(result);
    } catch (err) {
      return handleRouteError(res, err, "Failed to discharge patient from bed.");
    }
  }
);

/**
 * POST /api/verticals/healthcare/beds/:id/clean
 * Marks a cleaned bed back to 'available'.
 */
verticalsHealthcareRouter.post("/beds/:id/clean", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const bed = await HealthcareVerticalService.markBedCleaned(
      ctx.tenantId,
      String(req.params.id || ""),
      ctx.actorId
    );
    return res.status(200).json(bed);
  } catch (err) {
    return handleRouteError(res, err, "Failed to mark ward bed as cleaned.");
  }
});

// ─── 6. Pharmacy FEFO Batches & Dispensing ───────────────────────────────────

/**
 * GET /api/verticals/healthcare/pharmacy/batches
 */
verticalsHealthcareRouter.get("/pharmacy/batches", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const referenceDate =
      typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
    const [batches, dispensations] = await Promise.all([
      HealthcareVerticalService.listMedicineBatches(ctx.tenantId, referenceDate),
      HealthcareVerticalService.listDispensations(ctx.tenantId),
    ]);
    return res.status(200).json({ batches, dispensations, total: batches.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list pharmacy medicine batches.");
  }
});

/**
 * POST /api/verticals/healthcare/pharmacy/batches
 */
verticalsHealthcareRouter.post("/pharmacy/batches", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const batch = await HealthcareVerticalService.addMedicineBatch(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(batch);
  } catch (err) {
    return handleRouteError(res, err, "Failed to add pharmacy medicine batch.");
  }
});

/**
 * POST /api/verticals/healthcare/pharmacy/dispense
 * Dispenses medicines strictly via FEFO, blocking expired batches (HTTP 422 EXPIRED_BATCH_BLOCKED).
 */
verticalsHealthcareRouter.post("/pharmacy/dispense", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const dispensation = await HealthcareVerticalService.dispenseMedicine(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(dispensation);
  } catch (err) {
    return handleRouteError(res, err, "Failed to dispense pharmacy medicine.");
  }
});

// ─── 7. Lab & Radiology Orders ───────────────────────────────────────────────

/**
 * GET /api/verticals/healthcare/labs
 */
verticalsHealthcareRouter.get("/labs", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const patientId =
      typeof req.query.patientId === "string" ? req.query.patientId : undefined;
    const modality =
      req.query.modality === "lab" || req.query.modality === "radiology"
        ? (req.query.modality as LabModality)
        : undefined;
    const status =
      typeof req.query.status === "string" &&
      ["requested", "sample_collected", "in_progress", "completed"].includes(req.query.status)
        ? (req.query.status as LabTestStatus)
        : undefined;

    const orders = await HealthcareVerticalService.listLabTests(ctx.tenantId, {
      patientId,
      modality,
      status,
    });
    return res.status(200).json({ labs: orders, orders, total: orders.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list lab and radiology orders.");
  }
});

/**
 * POST /api/verticals/healthcare/labs
 */
verticalsHealthcareRouter.post("/labs", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const order = await HealthcareVerticalService.orderLabTest(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(order);
  } catch (err) {
    return handleRouteError(res, err, "Failed to create lab/radiology order.");
  }
});

/**
 * PATCH /api/verticals/healthcare/labs/:id
 */
verticalsHealthcareRouter.patch("/labs/:id", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const updated = await HealthcareVerticalService.updateLabTestStatus(
      ctx.tenantId,
      String(req.params.id || ""),
      req.body || {},
      ctx.actorId
    );
    return res.status(200).json(updated);
  } catch (err) {
    return handleRouteError(res, err, "Failed to update lab/radiology order status.");
  }
});

// ─── 8. Blood Bank & ABO/Rh Compatibility ────────────────────────────────────

/**
 * GET /api/verticals/healthcare/blood-bank
 */
verticalsHealthcareRouter.get("/blood-bank", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const referenceDate =
      typeof req.query.referenceDate === "string" ? req.query.referenceDate : undefined;
    const units = await HealthcareVerticalService.listBloodUnits(ctx.tenantId, referenceDate);
    return res.status(200).json({ units, total: units.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list blood bank inventory.");
  }
});

/**
 * POST /api/verticals/healthcare/blood-bank/units
 */
verticalsHealthcareRouter.post("/blood-bank/units", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const unit = await HealthcareVerticalService.addBloodUnit(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(201).json(unit);
  } catch (err) {
    return handleRouteError(res, err, "Failed to register blood bank unit.");
  }
});

/**
 * POST /api/verticals/healthcare/blood-bank/transfuse
 * Enforces ABO/Rh compatibility (HTTP 422 BLOOD_TYPE_INCOMPATIBLE) & expiry (HTTP 422 BLOOD_UNIT_EXPIRED).
 */
verticalsHealthcareRouter.post("/blood-bank/transfuse", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = requireTenantAndActor(req, res);
    if (!ctx) return;

    const result = await HealthcareVerticalService.transfuseBloodUnit(
      ctx.tenantId,
      req.body || {},
      ctx.actorId
    );
    return res.status(200).json(result);
  } catch (err) {
    return handleRouteError(res, err, "Failed to execute blood transfusion.");
  }
});
