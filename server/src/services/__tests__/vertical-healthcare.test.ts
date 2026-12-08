import crypto from "crypto";
import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultError, CredentialVaultService } from "../security/credential-vault.service";

// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────

const mockState = vi.hoisted(() => ({
  settings: new Map<string, any>(),
}));

function settingCompositeKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => ({
  setting: {
    findFirst: vi.fn(async (args: any) => {
      const w = args?.where || {};
      const entry = mockState.settings.get(
        settingCompositeKey(w.scope || "TENANT", w.scopeId, w.key)
      );
      if (!entry) return null;
      if (w.group && entry.group !== w.group) return null;
      return entry;
    }),
    create: vi.fn(async (args: any) => {
      const data = args?.data || {};
      const k = settingCompositeKey(data.scope || "TENANT", data.scopeId, data.key);
      const now = new Date();
      const record = {
        id: `set_${mockState.settings.size + 1}_${crypto.randomBytes(4).toString("hex")}`,
        version: 1,
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      mockState.settings.set(k, record);
      return record;
    }),
    update: vi.fn(async (args: any) => {
      const targetId = args?.where?.id;
      for (const [k, entry] of mockState.settings.entries()) {
        if (entry.id === targetId) {
          const updated = {
            ...entry,
            ...(args?.data || {}),
            version: (entry.version || 1) + 1,
            updatedAt: new Date(),
          };
          mockState.settings.set(k, updated);
          return updated;
        }
      }
      throw new Error(`Setting '${targetId}' not found`);
    }),
    upsert: vi.fn(async (args: any) => {
      const uniq = args?.where?.scope_scopeId_key;
      const k = settingCompositeKey(uniq.scope, uniq.scopeId, uniq.key);
      const existing = mockState.settings.get(k);
      const now = new Date();
      const record = existing
        ? { ...existing, ...args.update, version: (existing.version || 1) + 1, updatedAt: now }
        : {
            id: `set_${mockState.settings.size + 1}_${crypto.randomBytes(4).toString("hex")}`,
            version: 1,
            ...args.create,
            createdAt: now,
            updatedAt: now,
          };
      mockState.settings.set(k, record);
      return record;
    }),
  },
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
    }
    return next();
  },
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    if (!req.user?.tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    req.tenantId = req.user.tenantId;
    return next();
  },
}));

import {
  BLOOD_COMPATIBILITY_MATRIX,
  HEALTHCARE_SETTING_GROUP,
  HealthcareVerticalError,
  HealthcareVerticalService,
  InMemoryHealthcareStore,
  PrismaHealthcareStore,
  isBloodTypeCompatible,
} from "../verticals/healthcare-vertical.service";
import { verticalsHealthcareRouter } from "../../routes/verticals-healthcare.routes";

// ─── In-Process HTTP Invocation Helper ───────────────────────────────────────

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; json: any; text: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const headers: Record<string, string | number> = { ...(extraHeaders || {}) };
      if (payload !== undefined) {
        headers["content-type"] = "application/json";
        headers["content-length"] = Buffer.byteLength(payload);
      }
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = text ? JSON.parse(text) : null;
            } catch {
              json = null;
            }
            server.close(() =>
              resolve({ status: res.statusCode || 0, json, text, headers: res.headers })
            );
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  });
}

// ─── Unit Tests: HealthcareVerticalService ───────────────────────────────────

describe("HealthcareVerticalService — Phase 7A Clinical Engine", () => {
  let store: InMemoryHealthcareStore;

  beforeEach(() => {
    vi.clearAllMocks();
    mockState.settings.clear();
    store = new InMemoryHealthcareStore();
    HealthcareVerticalService.setStore(store);
  });

  afterEach(() => {
    HealthcareVerticalService.resetStore();
  });

  // ── 1. Doctor License Expiry & Outpatient Scheduling ──────────────────────

  describe("HRMS-Bound Doctors & License Expiry Scheduling Guard", () => {
    it("blocks appointment scheduling with HTTP 422 LICENSE_EXPIRED for an expired doctor license and allows valid doctors", async () => {
      const expiredDoc = await HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
        employeeId: "EMP-DOC-001",
        name: "Dr. Vikram Rao",
        specialization: "Cardiology",
        licenseNumber: "MED-IND-1001",
        licenseExpiresAt: "2024-05-01T00:00:00.000Z",
        consultationFee: 175.5,
      });

      const validDoc = await HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
        employeeId: "EMP-DOC-002",
        name: "Dr. Elena Vance",
        specialization: "Internal Medicine",
        licenseNumber: "MED-IND-2002",
        licenseExpiresAt: "2030-12-31T23:59:59.000Z",
        consultationFee: 125.25,
      });

      expect(expiredDoc.licenseStatus).toBe("expired");
      expect(validDoc.licenseStatus).toBe("active");
      expect(validDoc.employeeId).toBe("EMP-DOC-002");

      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        {
          name: "Ananya Sharma",
          bloodGroup: "A+",
          primaryDoctorId: validDoc.id,
        },
        "user-frontdesk-1"
      );

      // Expired doctor must be rejected with HTTP 422 LICENSE_EXPIRED
      await expect(
        HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
          patientId: patient.id,
          doctorId: expiredDoc.id,
          scheduledAt: "2026-12-15T10:00:00.000Z",
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(HealthcareVerticalError);
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("LICENSE_EXPIRED");
        return true;
      });

      // Appointment scheduled AFTER a currently-valid doctor's expiry date also rejects 422 LICENSE_EXPIRED
      await expect(
        HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
          patientId: patient.id,
          doctorId: validDoc.id,
          scheduledAt: "2031-02-01T10:00:00.000Z",
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("LICENSE_EXPIRED");
        return true;
      });

      // Valid doctor appointment succeeds (auto-resolving primary doctor & fee)
      const apt = await HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
        patientId: patient.id,
        scheduledAt: "2026-12-15T10:00:00.000Z",
        notes: "Routine cardiac checkup",
        referenceDate: "2026-12-08T12:00:00.000Z",
      });

      expect(apt.appointmentNumber).toMatch(/^APT-\d{4}-0001$/);
      expect(apt.doctorId).toBe(validDoc.id);
      expect(apt.doctorEmployeeId).toBe("EMP-DOC-002");
      expect(apt.consultationFee).toBe(125.25);
      expect(apt.status).toBe("scheduled");
    });
  });

  // ── 2. PHI Vault Encryption, Tenant AAD Isolation & HIPAA Audit Logs ──────

  describe("Patients, PHI Vault Encryption (Tenant AAD) & HIPAA Access Audit Logs", () => {
    it("encrypts clinical notes at rest with tenant+patient AAD, strips XSS, blocks cross-tenant decryption, and appends immutable audit logs", async () => {
      const secretNote = "Hypertension stage 2; HbA1c 7.4%; penicillin anaphylaxis history";
      const xssPayload = `${secretNote} <script>alert("steal-phi")</script>`;

      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        {
          name: "Rohan Verma",
          bloodGroup: "O+",
          phone: "+1-555-0101",
          allergies: ["Penicillin", "Sulfa"],
          clinicalNotes: xssPayload,
          diagnosis: "Essential Hypertension (I10)",
        },
        "nurse-alice"
      );

      expect(patient.patientNumber).toMatch(/^PAT-\d{4}-0001$/);
      expect(patient.hasEncryptedPhi).toBe(true);
      // Safe patient summary must never expose clinical notes or raw ciphertext envelope
      expect((patient as any).clinicalNotes).toBeUndefined();
      expect((patient as any).encryptedPhiEnvelope).toBeUndefined();

      // Inspect raw stored persistence: ciphertext only, ZERO plaintext leak
      const rawState = store.getRawState("tenant-hosp-a")!;
      const serializedRaw = JSON.stringify(rawState);
      expect(serializedRaw).not.toContain("Hypertension stage 2");
      expect(serializedRaw).not.toContain("HbA1c 7.4%");
      expect(serializedRaw).not.toContain("penicillin anaphylaxis");
      expect(serializedRaw).not.toContain("Essential Hypertension");

      const storedPatient = rawState.patients[0];
      expect(CredentialVaultService.isEncryptedEnvelope(storedPatient.encryptedPhiEnvelope)).toBe(true);

      // Verify strict tenant AAD binding: wrong tenantId or wrong patientId MUST fail decryption
      expect(() =>
        CredentialVaultService.decryptJson(
          "tenant-hosp-b",
          `healthcare_phi:${storedPatient.id}`,
          storedPatient.encryptedPhiEnvelope
        )
      ).toThrow(CredentialVaultError);

      expect(() =>
        CredentialVaultService.decryptJson(
          "tenant-hosp-a",
          "healthcare_phi:pat_forged_id",
          storedPatient.encryptedPhiEnvelope
        )
      ).toThrow(CredentialVaultError);

      // Authorized decryption returns sanitized clinical notes (XSS stripped) and appends PHI_READ audit
      const decrypted = await HealthcareVerticalService.getPatientPhi(
        "tenant-hosp-a",
        patient.id,
        "dr-elena",
        "Pre-op clinical review"
      );

      expect(decrypted.clinicalNotes).toBe(secretNote);
      expect(decrypted.clinicalNotes).not.toContain("<script>");
      expect(decrypted.diagnosis).toBe("Essential Hypertension (I10)");
      expect(decrypted.allergies).toEqual(["Penicillin", "Sulfa"]);

      const auditLogs = await HealthcareVerticalService.listPhiAuditLogs("tenant-hosp-a", patient.id);
      expect(auditLogs).toHaveLength(2);
      expect(auditLogs[0].action).toBe("PHI_CREATE");
      expect(auditLogs[0].actorId).toBe("nurse-alice");
      expect(auditLogs[0].aadNamespace).toBe(`healthcare_phi:${patient.id}`);
      expect(auditLogs[1].action).toBe("PHI_READ");
      expect(auditLogs[1].actorId).toBe("dr-elena");
      expect(auditLogs[1].reason).toBe("Pre-op clinical review");
      expect(auditLogs[1].id).toBe(decrypted.auditLogId);
    });
  });

  // ── 3. Inpatient Bed State Machine & Decimal.js Multi-Day Discharge ───────

  describe("Inpatient Bed State Machine & Multi-Day Decimal.js Billing", () => {
    it("prevents double-occupancy (409 BED_ALREADY_OCCUPIED), computes exact Decimal.js multi-day bed charges, and enforces cleaning -> available lifecycle", async () => {
      const p1 = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Patient One", bloodGroup: "B+" },
        "clerk-1"
      );
      const p2 = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Patient Two", bloodGroup: "O-" },
        "clerk-1"
      );

      const bed = await HealthcareVerticalService.registerBed("tenant-hosp-a", {
        bedCode: "ICU-101",
        wardName: "Cardiac ICU",
        bedType: "ICU Ventilator",
        dailyRate: 199.99,
        isIsolation: true,
      });
      expect(bed.status).toBe("available");

      // Admit Patient 1
      const { bed: occupiedBed, assignment } = await HealthcareVerticalService.admitPatientToBed(
        "tenant-hosp-a",
        {
          bedId: bed.id,
          patientId: p1.id,
          admittedAt: "2026-12-01T08:00:00.000Z",
        }
      );
      expect(occupiedBed.status).toBe("occupied");
      expect(occupiedBed.currentPatientId).toBe(p1.id);

      // Double-occupancy attempt -> HTTP 409 BED_ALREADY_OCCUPIED
      await expect(
        HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
          bedId: bed.id,
          patientId: p2.id,
          admittedAt: "2026-12-02T09:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(409);
        expect(hErr.code).toBe("BED_ALREADY_OCCUPIED");
        return true;
      });

      // Discharge Patient 1 after 3 exact days -> 3 * 199.99 = 599.97 exact Decimal.js & bed -> cleaning
      const { bed: cleaningBed, assignment: discharged } =
        await HealthcareVerticalService.dischargeBed("tenant-hosp-a", assignment.id, {
          dischargedAt: "2026-12-04T08:00:00.000Z",
          dischargeNotes: "Stable vitals, discharged home",
        });

      expect(discharged.status).toBe("discharged");
      expect(discharged.billableDays).toBe(3);
      expect(discharged.totalBedCharge).toBe(599.97);
      expect(cleaningBed.status).toBe("cleaning");
      expect(cleaningBed.currentPatientId).toBeNull();

      // Cannot admit Patient 2 while bed is still in 'cleaning'
      await expect(
        HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
          bedId: bed.id,
          patientId: p2.id,
          admittedAt: "2026-12-04T09:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(409);
        expect(hErr.code).toBe("BED_ALREADY_OCCUPIED");
        return true;
      });

      // Mark bed cleaned -> 'available', then admit Patient 2 succeeds
      const availableBed = await HealthcareVerticalService.markBedCleaned("tenant-hosp-a", bed.id);
      expect(availableBed.status).toBe("available");

      const secondAdmission = await HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
        bedId: bed.id,
        patientId: p2.id,
        admittedAt: "2026-12-04T11:00:00.000Z",
      });
      expect(secondAdmission.bed.status).toBe("occupied");
      expect(secondAdmission.bed.currentPatientId).toBe(p2.id);
    });
  });

  // ── 4. Pharmacy FEFO Dispensing & Expired Batch Block ─────────────────────

  describe("Pharmacy FEFO Dispensing & Expired Stock Guard", () => {
    it("dispenses across earliest non-expired batches (FEFO) with exact Decimal.js totals and blocks expired-only stock with 422 EXPIRED_BATCH_BLOCKED", async () => {
      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Meera Nair", bloodGroup: "AB+" },
        "pharm-1"
      );

      // Seed 3 batches of AMOX-500: one expired, one expiring soon, one expiring later
      await HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
        medicineName: "Amoxicillin 500mg",
        sku: "AMOX-500",
        batchNumber: "AMX-EXPIRED",
        expiresAt: "2025-11-01T00:00:00.000Z",
        quantity: 25,
        unitPrice: 4.1,
        requiresPrescription: true,
      });

      await HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
        medicineName: "Amoxicillin 500mg",
        sku: "AMOX-500",
        batchNumber: "AMX-LATER",
        expiresAt: "2028-09-01T00:00:00.000Z",
        quantity: 10,
        unitPrice: 5.25,
        requiresPrescription: true,
      });

      await HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
        medicineName: "Amoxicillin 500mg",
        sku: "AMOX-500",
        batchNumber: "AMX-SOON",
        expiresAt: "2027-02-01T00:00:00.000Z",
        quantity: 5,
        unitPrice: 5.15,
        requiresPrescription: true,
      });

      // Dispense 8 units: FEFO must ignore AMX-EXPIRED, drain 5 from AMX-SOON, then 3 from AMX-LATER
      const disp = await HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
        patientId: patient.id,
        sku: "AMOX-500",
        quantity: 8,
        referenceDate: "2026-12-08T12:00:00.000Z",
      });

      expect(disp.dispensedBatchNumbers).toEqual(["AMX-SOON", "AMX-LATER"]);
      expect(disp.allocations).toHaveLength(2);
      expect(disp.allocations[0]).toMatchObject({
        batchNumber: "AMX-SOON",
        quantityDispensed: 5,
        lineTotal: 25.75,
      });
      expect(disp.allocations[1]).toMatchObject({
        batchNumber: "AMX-LATER",
        quantityDispensed: 3,
        lineTotal: 15.75,
      });
      expect(disp.totalCharge).toBe(41.5);

      const batchesAfter = await HealthcareVerticalService.listMedicineBatches(
        "tenant-hosp-a",
        "2026-12-08T12:00:00.000Z"
      );
      const expiredBatch = batchesAfter.find((b) => b.batchNumber === "AMX-EXPIRED")!;
      const soonBatch = batchesAfter.find((b) => b.batchNumber === "AMX-SOON")!;
      const laterBatch = batchesAfter.find((b) => b.batchNumber === "AMX-LATER")!;
      expect(expiredBatch.quantityRemaining).toBe(25);
      expect(expiredBatch.isExpired).toBe(true);
      expect(soonBatch.quantityRemaining).toBe(0);
      expect(laterBatch.quantityRemaining).toBe(7);

      // Requesting more than non-expired remaining (7) -> HTTP 422 INSUFFICIENT_STOCK
      await expect(
        HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
          patientId: patient.id,
          sku: "AMOX-500",
          quantity: 10,
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("INSUFFICIENT_STOCK");
        return true;
      });

      // SKU with ONLY expired stock -> HTTP 422 EXPIRED_BATCH_BLOCKED
      await HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
        medicineName: "Insulin Glargine",
        sku: "INS-100",
        batchNumber: "INS-OLD-01",
        expiresAt: "2026-01-15T00:00:00.000Z",
        quantity: 12,
        unitPrice: 32.0,
        requiresPrescription: true,
      });

      await expect(
        HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
          patientId: patient.id,
          sku: "INS-100",
          quantity: 1,
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("EXPIRED_BATCH_BLOCKED");
        return true;
      });
    });
  });

  // ── 5. Blood Bank ABO/Rh Compatibility Matrix & Lab Lifecycle ─────────────

  describe("Blood Bank ABO/Rh Compatibility Matrix & Lab/Radiology Lifecycle", () => {
    it("enforces exact ABO/Rh transfusion compatibility (O- -> AB+ ok, B+ -> A- blocked 422, expired unit blocked 422)", async () => {
      // Pure matrix assertions
      expect(BLOOD_COMPATIBILITY_MATRIX["O-"]).toHaveLength(8);
      expect(isBloodTypeCompatible("O-", "AB+")).toBe(true);
      expect(isBloodTypeCompatible("A+", "A+")).toBe(true);
      expect(isBloodTypeCompatible("A+", "AB+")).toBe(true);
      expect(isBloodTypeCompatible("A+", "A-")).toBe(false);
      expect(isBloodTypeCompatible("A+", "O+")).toBe(false);
      expect(isBloodTypeCompatible("B+", "A-")).toBe(false);
      expect(isBloodTypeCompatible("AB+", "O-")).toBe(false);

      const abPosPatient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Universal Recipient", bloodGroup: "AB+" },
        "bb-tech"
      );
      const aNegPatient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "A-Negative Patient", bloodGroup: "A-" },
        "bb-tech"
      );

      const oNegUnit = await HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
        bloodGroup: "O-",
        bagNumber: "BAG-ONEG-01",
        expiresAt: "2027-03-01T00:00:00.000Z",
        volumeMl: 450,
      });
      const bPosUnit = await HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
        bloodGroup: "B+",
        bagNumber: "BAG-BPOS-02",
        expiresAt: "2027-03-01T00:00:00.000Z",
        volumeMl: 450,
      });
      const expiredUnit = await HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
        bloodGroup: "O-",
        bagNumber: "BAG-EXP-03",
        expiresAt: "2025-06-01T00:00:00.000Z",
        volumeMl: 450,
      });

      // Compatible: O- -> AB+ succeeds
      const ok = await HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
        patientId: abPosPatient.id,
        unitId: oNegUnit.id,
        referenceDate: "2026-12-08T12:00:00.000Z",
      });
      expect(ok.compatible).toBe(true);
      expect(ok.unit.status).toBe("transfused");
      expect(ok.unit.transfusedToPatientId).toBe(abPosPatient.id);

      // Incompatible: B+ -> A- throws 422 BLOOD_TYPE_INCOMPATIBLE
      await expect(
        HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
          patientId: aNegPatient.id,
          unitId: bPosUnit.id,
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("BLOOD_TYPE_INCOMPATIBLE");
        return true;
      });

      // Expired blood unit throws 422 BLOOD_UNIT_EXPIRED
      await expect(
        HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
          patientId: aNegPatient.id,
          unitId: expiredUnit.id,
          referenceDate: "2026-12-08T12:00:00.000Z",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("BLOOD_UNIT_EXPIRED");
        return true;
      });
    });

    it("enforces strict lab/radiology progression requested -> sample_collected -> in_progress -> completed", async () => {
      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Lab Patient", bloodGroup: "O+" },
        "lab-1"
      );

      const order = await HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
        patientId: patient.id,
        testName: "Complete Blood Count (CBC)",
        modality: "lab",
        cost: 45.75,
      });
      expect(order.status).toBe("requested");
      expect(order.orderNumber).toMatch(/^LAB-\d{4}-0001$/);

      // Skipping directly from requested -> completed must fail 422
      await expect(
        HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
          status: "completed",
        })
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(422);
        expect(hErr.code).toBe("INVALID_STATUS_TRANSITION");
        return true;
      });

      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
        status: "sample_collected",
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
        status: "in_progress",
      });
      const completed = await HealthcareVerticalService.updateLabTestStatus(
        "tenant-hosp-a",
        order.id,
        {
          status: "completed",
          resultSummary: "WBC 6.8, RBC 4.9, HGB 14.2 — Normal",
        }
      );

      expect(completed.status).toBe("completed");
      expect(completed.completedAt).toBeTruthy();
      expect(completed.resultSummary).toContain("Normal");
    });
  });

  // ── 6. Unified Encounter Billing (Decimal.js) & Cross-Tenant Isolation ────

  describe("Unified Encounter Billing (Decimal.js) & Cross-Tenant Isolation", () => {
    it("aggregates consultation + discharged bed + completed lab/radiology + pharmacy via Decimal.js and enforces tenant isolation", async () => {
      const doc = await HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
        employeeId: "EMP-DOC-10",
        name: "Dr. Priya Menon",
        specialization: "Orthopedics",
        licenseNumber: "MED-ORTHO-99",
        licenseExpiresAt: "2030-01-01T00:00:00.000Z",
        consultationFee: 125.1,
      });

      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-hosp-a",
        { name: "Karan Mehta", bloodGroup: "A+", primaryDoctorId: doc.id },
        "admin-a"
      );

      // 1. Consultation: 125.10
      await HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
        patientId: patient.id,
        doctorId: doc.id,
        scheduledAt: "2026-12-09T09:00:00.000Z",
        referenceDate: "2026-12-08T12:00:00.000Z",
      });

      // 2. Discharged Bed: 3 days * 199.99 = 599.97
      const bed = await HealthcareVerticalService.registerBed("tenant-hosp-a", {
        bedCode: "WARD-204",
        wardName: "Surgical Ward",
        bedType: "Semi-Private",
        dailyRate: 199.99,
      });
      const { assignment } = await HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
        bedId: bed.id,
        patientId: patient.id,
        admittedAt: "2026-12-01T10:00:00.000Z",
      });
      await HealthcareVerticalService.dischargeBed("tenant-hosp-a", assignment.id, {
        dischargedAt: "2026-12-04T10:00:00.000Z",
      });

      // 3. Completed Lab (89.95) + Completed Radiology (145.50) + Pending Lab (excluded: 60.00)
      const lab1 = await HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
        patientId: patient.id,
        testName: "Lipid Panel",
        modality: "lab",
        cost: 89.95,
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
        status: "sample_collected",
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
        status: "in_progress",
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
        status: "completed",
        resultSummary: "Cholesterol 178 mg/dL",
      });

      const rad1 = await HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
        patientId: patient.id,
        testName: "Chest X-Ray PA View",
        modality: "radiology",
        cost: 145.5,
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
        status: "sample_collected",
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
        status: "in_progress",
      });
      await HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
        status: "completed",
        resultSummary: "Clear lung fields",
      });

      await HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
        patientId: patient.id,
        testName: "Pending Thyroid Panel",
        modality: "lab",
        cost: 60.0,
      });

      // 4. Pharmacy FEFO dispensation: 3 * 13.83 = 41.49 (classic float hazard if using JS math)
      await HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
        medicineName: "Paracetamol IV 1g",
        sku: "PARA-IV",
        batchNumber: "PIV-001",
        expiresAt: "2028-01-01T00:00:00.000Z",
        quantity: 20,
        unitPrice: 13.83,
      });
      await HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
        patientId: patient.id,
        sku: "PARA-IV",
        quantity: 3,
        referenceDate: "2026-12-08T12:00:00.000Z",
      });

      // Exact Decimal.js rollup: 125.10 + 599.97 + 89.95 + 145.50 + 41.49 = 1002.01
      // 5% tax: 1002.01 * 0.05 = 50.1005 -> ROUND_HALF_UP = 50.10 -> Total = 1052.11
      const bill = await HealthcareVerticalService.generateEncounterBill(
        "tenant-hosp-a",
        patient.id,
        { taxRatePercent: 5 }
      );

      expect(bill.billNumber).toMatch(/^ENC-\d{4}-0001$/);
      expect(bill.lineItems).toHaveLength(5);
      expect(bill.breakdown).toEqual({
        consultation: 125.1,
        inpatientBed: 599.97,
        labAndRadiology: 235.45,
        pharmacy: 41.49,
      });
      expect(bill.subtotal).toBe(1002.01);
      expect(bill.taxAmount).toBe(50.1);
      expect(bill.totalAmount).toBe(1052.11);

      // Cross-tenant isolation: tenant-hosp-b sees 0 records and gets 404 for tenant-hosp-a patient
      expect(await HealthcareVerticalService.listDoctors("tenant-hosp-b")).toEqual([]);
      expect(await HealthcareVerticalService.listPatients("tenant-hosp-b")).toEqual([]);
      await expect(
        HealthcareVerticalService.generateEncounterBill("tenant-hosp-b", patient.id)
      ).rejects.toSatisfy((err: unknown) => {
        const hErr = err as HealthcareVerticalError;
        expect(hErr.statusCode).toBe(404);
        expect(hErr.code).toBe("PATIENT_NOT_FOUND");
        return true;
      });
    });

    it("persists tenant healthcare state via PrismaHealthcareStore under group 'vertical_healthcare' with zero plaintext PHI", async () => {
      HealthcareVerticalService.setStore(new PrismaHealthcareStore());

      const patient = await HealthcareVerticalService.registerPatient(
        "tenant-prisma-1",
        {
          name: "Prisma Stored Patient",
          bloodGroup: "O-",
          clinicalNotes: "Confidential oncology biopsy pending",
        },
        "dr-prisma"
      );

      expect(mockPrisma.setting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            scope: "TENANT",
            scopeId: "tenant-prisma-1",
            group: HEALTHCARE_SETTING_GROUP,
          }),
        })
      );

      // Stored Setting JSON must NOT contain plaintext PHI
      const rawSetting = Array.from(mockState.settings.values())[0];
      expect(JSON.stringify(rawSetting)).not.toContain("Confidential oncology biopsy pending");

      const phi = await HealthcareVerticalService.getPatientPhi(
        "tenant-prisma-1",
        patient.id,
        "dr-prisma"
      );
      expect(phi.clinicalNotes).toBe("Confidential oncology biopsy pending");
    });
  });
});

// ─── Express HTTP Integration Tests: verticalsHealthcareRouter ───────────────

describe("verticalsHealthcareRouter — Express HTTP Integration Tests", () => {
  let store: InMemoryHealthcareStore;

  function buildTestApp(user?: { tenantId?: string; userId?: string; roles?: string[] }) {
    const app = express();
    app.use(express.json());
    if (user) {
      app.use((req: any, _res, next) => {
        req.user = user;
        next();
      });
    }
    app.use("/api/verticals/healthcare", verticalsHealthcareRouter);
    return app;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    store = new InMemoryHealthcareStore();
    HealthcareVerticalService.setStore(store);
  });

  afterEach(() => {
    HealthcareVerticalService.resetStore();
  });

  it("blocks unauthenticated requests with HTTP 401 across clinical endpoints", async () => {
    const unauthApp = buildTestApp(undefined);

    const overviewRes = await invokeApp(unauthApp, "GET", "/api/verticals/healthcare/overview");
    expect(overviewRes.status).toBe(401);

    const phiRes = await invokeApp(
      unauthApp,
      "GET",
      "/api/verticals/healthcare/patients/pat-1/phi"
    );
    expect(phiRes.status).toBe(401);
  });

  it("enforces 422 expired doctor license, 409 bed conflict, 422 blood incompatibility, and returns 200 unified encounter bill", async () => {
    const app = buildTestApp({
      tenantId: "tenant-http-clinic",
      userId: "clinician-http-1",
      roles: ["admin"],
    });

    // 1. Register expired and valid doctors
    const expiredDocRes = await invokeApp(app, "POST", "/api/verticals/healthcare/doctors", {
      employeeId: "EMP-H-01",
      name: "Dr. Expired",
      specialization: "Dermatology",
      licenseNumber: "LIC-EXP-01",
      licenseExpiresAt: "2023-01-01T00:00:00.000Z",
      consultationFee: 90,
    });
    expect(expiredDocRes.status).toBe(201);

    const activeDocRes = await invokeApp(app, "POST", "/api/verticals/healthcare/doctors", {
      employeeId: "EMP-H-02",
      name: "Dr. Active",
      specialization: "Surgery",
      licenseNumber: "LIC-ACT-02",
      licenseExpiresAt: "2030-01-01T00:00:00.000Z",
      consultationFee: 200.5,
    });
    expect(activeDocRes.status).toBe(201);

    // 2. Register patients & decrypt PHI with no-store header + HIPAA audit verification
    const pat1Res = await invokeApp(app, "POST", "/api/verticals/healthcare/patients", {
      name: "HTTP Patient One",
      bloodGroup: "A-",
      primaryDoctorId: activeDocRes.json.id,
      clinicalNotes: "Post-operative appendectomy follow-up",
    });
    expect(pat1Res.status).toBe(201);
    expect(pat1Res.json.clinicalNotes).toBeUndefined();

    const pat2Res = await invokeApp(app, "POST", "/api/verticals/healthcare/patients", {
      name: "HTTP Patient Two",
      bloodGroup: "AB+",
    });
    expect(pat2Res.status).toBe(201);

    const phiRes = await invokeApp(
      app,
      "GET",
      `/api/verticals/healthcare/patients/${pat1Res.json.id}/phi?reason=Ward+Rounds`
    );
    expect(phiRes.status).toBe(200);
    expect(phiRes.json.clinicalNotes).toBe("Post-operative appendectomy follow-up");
    expect(phiRes.headers["cache-control"]).toContain("no-store");

    const auditRes = await invokeApp(app, "GET", "/api/verticals/healthcare/phi-audit");
    expect(auditRes.status).toBe(200);
    expect(auditRes.json.total).toBe(3); // 2 creates + 1 read

    // 3. Appointment with expired license -> 422 LICENSE_EXPIRED
    const expiredAptRes = await invokeApp(app, "POST", "/api/verticals/healthcare/appointments", {
      patientId: pat1Res.json.id,
      doctorId: expiredDocRes.json.id,
      scheduledAt: "2026-12-12T10:00:00.000Z",
      referenceDate: "2026-12-08T12:00:00.000Z",
    });
    expect(expiredAptRes.status).toBe(422);
    expect(expiredAptRes.json.code).toBe("LICENSE_EXPIRED");

    // Valid appointment -> 201
    const validAptRes = await invokeApp(app, "POST", "/api/verticals/healthcare/appointments", {
      patientId: pat1Res.json.id,
      doctorId: activeDocRes.json.id,
      scheduledAt: "2026-12-12T10:00:00.000Z",
      referenceDate: "2026-12-08T12:00:00.000Z",
    });
    expect(validAptRes.status).toBe(201);

    // 4. Beds: register, admit, double-occupancy -> 409 BED_ALREADY_OCCUPIED, discharge, clean
    const bedRes = await invokeApp(app, "POST", "/api/verticals/healthcare/beds", {
      bedCode: "SURG-01",
      wardName: "Surgery Ward",
      bedType: "Private",
      dailyRate: 150.25,
    });
    expect(bedRes.status).toBe(201);

    const admit1Res = await invokeApp(app, "POST", "/api/verticals/healthcare/beds/admit", {
      bedId: bedRes.json.id,
      patientId: pat1Res.json.id,
      admittedAt: "2026-12-05T10:00:00.000Z",
    });
    expect(admit1Res.status).toBe(201);

    const admitConflictRes = await invokeApp(app, "POST", "/api/verticals/healthcare/beds/admit", {
      bedId: bedRes.json.id,
      patientId: pat2Res.json.id,
      admittedAt: "2026-12-06T10:00:00.000Z",
    });
    expect(admitConflictRes.status).toBe(409);
    expect(admitConflictRes.json.code).toBe("BED_ALREADY_OCCUPIED");

    const dischargeRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/healthcare/beds/assignments/${admit1Res.json.assignment.id}/discharge`,
      { dischargedAt: "2026-12-07T10:00:00.000Z" }
    );
    expect(dischargeRes.status).toBe(200);
    expect(dischargeRes.json.bed.status).toBe("cleaning");
    expect(dischargeRes.json.assignment.totalBedCharge).toBe(300.5); // 2 * 150.25

    const cleanRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/healthcare/beds/${bedRes.json.id}/clean`
    );
    expect(cleanRes.status).toBe(200);
    expect(cleanRes.json.status).toBe("available");

    // 5. Pharmacy FEFO & Expired Block via HTTP
    const expBatchRes = await invokeApp(app, "POST", "/api/verticals/healthcare/pharmacy/batches", {
      medicineName: "Expired Drug",
      sku: "EXP-ONLY",
      batchNumber: "B-OLD",
      expiresAt: "2024-01-01T00:00:00.000Z",
      quantity: 5,
      unitPrice: 10,
    });
    expect(expBatchRes.status).toBe(201);

    const blockedDispRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/healthcare/pharmacy/dispense",
      {
        patientId: pat1Res.json.id,
        sku: "EXP-ONLY",
        quantity: 1,
        referenceDate: "2026-12-08T12:00:00.000Z",
      }
    );
    expect(blockedDispRes.status).toBe(422);
    expect(blockedDispRes.json.code).toBe("EXPIRED_BATCH_BLOCKED");

    await invokeApp(app, "POST", "/api/verticals/healthcare/pharmacy/batches", {
      medicineName: "Cefazolin 1g",
      sku: "CEFA-1G",
      batchNumber: "CF-01",
      expiresAt: "2027-06-01T00:00:00.000Z",
      quantity: 10,
      unitPrice: 24.5,
    });
    const okDispRes = await invokeApp(app, "POST", "/api/verticals/healthcare/pharmacy/dispense", {
      patientId: pat1Res.json.id,
      sku: "CEFA-1G",
      quantity: 2,
      referenceDate: "2026-12-08T12:00:00.000Z",
    });
    expect(okDispRes.status).toBe(201);
    expect(okDispRes.json.totalCharge).toBe(49);

    // 6. Lab order completed
    const labRes = await invokeApp(app, "POST", "/api/verticals/healthcare/labs", {
      patientId: pat1Res.json.id,
      testName: "CRP Quantitative",
      modality: "lab",
      cost: 35.0,
    });
    expect(labRes.status).toBe(201);
    await invokeApp(app, "PATCH", `/api/verticals/healthcare/labs/${labRes.json.id}`, {
      status: "sample_collected",
    });
    await invokeApp(app, "PATCH", `/api/verticals/healthcare/labs/${labRes.json.id}`, {
      status: "in_progress",
    });
    const labDoneRes = await invokeApp(
      app,
      "PATCH",
      `/api/verticals/healthcare/labs/${labRes.json.id}`,
      { status: "completed", resultSummary: "CRP 2.1 mg/L" }
    );
    expect(labDoneRes.status).toBe(200);

    // 7. Blood Bank: incompatible B+ -> A- rejected 422 BLOOD_TYPE_INCOMPATIBLE; O- -> AB+ succeeds 200
    const bPosUnitRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/units", {
      bloodGroup: "B+",
      bagNumber: "HTTP-BPOS-1",
      expiresAt: "2027-05-01T00:00:00.000Z",
      volumeMl: 450,
    });
    expect(bPosUnitRes.status).toBe(201);

    const incompatRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/healthcare/blood-bank/transfuse",
      {
        patientId: pat1Res.json.id, // A-
        unitId: bPosUnitRes.json.id, // B+
        referenceDate: "2026-12-08T12:00:00.000Z",
      }
    );
    expect(incompatRes.status).toBe(422);
    expect(incompatRes.json.code).toBe("BLOOD_TYPE_INCOMPATIBLE");

    const oNegUnitRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/units", {
      bloodGroup: "O-",
      bagNumber: "HTTP-ONEG-2",
      expiresAt: "2027-05-01T00:00:00.000Z",
      volumeMl: 450,
    });
    const okTransfuseRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/healthcare/blood-bank/transfuse",
      {
        patientId: pat2Res.json.id, // AB+
        unitId: oNegUnitRes.json.id, // O-
        referenceDate: "2026-12-08T12:00:00.000Z",
      }
    );
    expect(okTransfuseRes.status).toBe(200);
    expect(okTransfuseRes.json.compatible).toBe(true);

    // 8. Unified Encounter Bill -> 200 (200.50 + 300.50 + 35.00 + 49.00 = 585.00)
    const billRes = await invokeApp(
      app,
      "GET",
      `/api/verticals/healthcare/patients/${pat1Res.json.id}/encounter-bill`
    );
    expect(billRes.status).toBe(200);
    expect(billRes.json.subtotal).toBe(585);
    expect(billRes.json.taxAmount).toBe(0);
    expect(billRes.json.totalAmount).toBe(585);
    expect(billRes.json.lineItems).toHaveLength(4);

    // 9. Overview KPIs -> 200
    const overviewRes = await invokeApp(app, "GET", "/api/verticals/healthcare/overview");
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.json).toMatchObject({
      doctors: 2,
      patients: 2,
      availableBeds: 1,
      occupiedBeds: 0,
      activeLabs: 0,
      pharmacyBatches: 2,
      bloodUnits: 1, // B+ still available; O- was transfused
    });
  });
});
