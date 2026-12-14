"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = __importDefault(require("crypto"));
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────
const mockState = vitest_1.vi.hoisted(() => ({
    settings: new Map(),
}));
function settingCompositeKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const entry = mockState.settings.get(settingCompositeKey(w.scope || "TENANT", w.scopeId, w.key));
            if (!entry)
                return null;
            if (w.group && entry.group !== w.group)
                return null;
            return entry;
        }),
        create: vitest_1.vi.fn(async (args) => {
            const data = args?.data || {};
            const k = settingCompositeKey(data.scope || "TENANT", data.scopeId, data.key);
            const now = new Date();
            const record = {
                id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
                version: 1,
                ...data,
                createdAt: now,
                updatedAt: now,
            };
            mockState.settings.set(k, record);
            return record;
        }),
        update: vitest_1.vi.fn(async (args) => {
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
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.scope_scopeId_key;
            const k = settingCompositeKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = mockState.settings.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, version: (existing.version || 1) + 1, updatedAt: now }
                : {
                    id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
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
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, res, next) => {
        if (!req.user?.tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        req.tenantId = req.user.tenantId;
        return next();
    },
}));
const healthcare_vertical_service_1 = require("../verticals/healthcare-vertical.service");
const verticals_healthcare_routes_1 = require("../../routes/verticals-healthcare.routes");
// ─── In-Process HTTP Invocation Helper ───────────────────────────────────────
async function invokeApp(app, method, path, body, extraHeaders) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const headers = { ...(extraHeaders || {}) };
            if (payload !== undefined) {
                headers["content-type"] = "application/json";
                headers["content-length"] = Buffer.byteLength(payload);
            }
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers,
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = text ? JSON.parse(text) : null;
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 0, json, text, headers: res.headers }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
// ─── Unit Tests: HealthcareVerticalService ───────────────────────────────────
(0, vitest_1.describe)("HealthcareVerticalService — Phase 7A Clinical Engine", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new healthcare_vertical_service_1.InMemoryHealthcareStore();
        healthcare_vertical_service_1.HealthcareVerticalService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        healthcare_vertical_service_1.HealthcareVerticalService.resetStore();
    });
    // ── 1. Doctor License Expiry & Outpatient Scheduling ──────────────────────
    (0, vitest_1.describe)("HRMS-Bound Doctors & License Expiry Scheduling Guard", () => {
        (0, vitest_1.it)("blocks appointment scheduling with HTTP 422 LICENSE_EXPIRED for an expired doctor license and allows valid doctors", async () => {
            const expiredDoc = await healthcare_vertical_service_1.HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
                employeeId: "EMP-DOC-001",
                name: "Dr. Vikram Rao",
                specialization: "Cardiology",
                licenseNumber: "MED-IND-1001",
                licenseExpiresAt: "2024-05-01T00:00:00.000Z",
                consultationFee: 175.5,
            });
            const validDoc = await healthcare_vertical_service_1.HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
                employeeId: "EMP-DOC-002",
                name: "Dr. Elena Vance",
                specialization: "Internal Medicine",
                licenseNumber: "MED-IND-2002",
                licenseExpiresAt: "2030-12-31T23:59:59.000Z",
                consultationFee: 125.25,
            });
            (0, vitest_1.expect)(expiredDoc.licenseStatus).toBe("expired");
            (0, vitest_1.expect)(validDoc.licenseStatus).toBe("active");
            (0, vitest_1.expect)(validDoc.employeeId).toBe("EMP-DOC-002");
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", {
                name: "Ananya Sharma",
                bloodGroup: "A+",
                primaryDoctorId: validDoc.id,
            }, "user-frontdesk-1");
            // Expired doctor must be rejected with HTTP 422 LICENSE_EXPIRED
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
                patientId: patient.id,
                doctorId: expiredDoc.id,
                scheduledAt: "2026-12-15T10:00:00.000Z",
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                (0, vitest_1.expect)(err).toBeInstanceOf(healthcare_vertical_service_1.HealthcareVerticalError);
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("LICENSE_EXPIRED");
                return true;
            });
            // Appointment scheduled AFTER a currently-valid doctor's expiry date also rejects 422 LICENSE_EXPIRED
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
                patientId: patient.id,
                doctorId: validDoc.id,
                scheduledAt: "2031-02-01T10:00:00.000Z",
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("LICENSE_EXPIRED");
                return true;
            });
            // Valid doctor appointment succeeds (auto-resolving primary doctor & fee)
            const apt = await healthcare_vertical_service_1.HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
                patientId: patient.id,
                scheduledAt: "2026-12-15T10:00:00.000Z",
                notes: "Routine cardiac checkup",
                referenceDate: "2026-12-08T12:00:00.000Z",
            });
            (0, vitest_1.expect)(apt.appointmentNumber).toMatch(/^APT-\d{4}-0001$/);
            (0, vitest_1.expect)(apt.doctorId).toBe(validDoc.id);
            (0, vitest_1.expect)(apt.doctorEmployeeId).toBe("EMP-DOC-002");
            (0, vitest_1.expect)(apt.consultationFee).toBe(125.25);
            (0, vitest_1.expect)(apt.status).toBe("scheduled");
        });
    });
    // ── 2. PHI Vault Encryption, Tenant AAD Isolation & HIPAA Audit Logs ──────
    (0, vitest_1.describe)("Patients, PHI Vault Encryption (Tenant AAD) & HIPAA Access Audit Logs", () => {
        (0, vitest_1.it)("encrypts clinical notes at rest with tenant+patient AAD, strips XSS, blocks cross-tenant decryption, and appends immutable audit logs", async () => {
            const secretNote = "Hypertension stage 2; HbA1c 7.4%; penicillin anaphylaxis history";
            const xssPayload = `${secretNote} <script>alert("steal-phi")</script>`;
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", {
                name: "Rohan Verma",
                bloodGroup: "O+",
                phone: "+1-555-0101",
                allergies: ["Penicillin", "Sulfa"],
                clinicalNotes: xssPayload,
                diagnosis: "Essential Hypertension (I10)",
            }, "nurse-alice");
            (0, vitest_1.expect)(patient.patientNumber).toMatch(/^PAT-\d{4}-0001$/);
            (0, vitest_1.expect)(patient.hasEncryptedPhi).toBe(true);
            // Safe patient summary must never expose clinical notes or raw ciphertext envelope
            (0, vitest_1.expect)(patient.clinicalNotes).toBeUndefined();
            (0, vitest_1.expect)(patient.encryptedPhiEnvelope).toBeUndefined();
            // Inspect raw stored persistence: ciphertext only, ZERO plaintext leak
            const rawState = store.getRawState("tenant-hosp-a");
            const serializedRaw = JSON.stringify(rawState);
            (0, vitest_1.expect)(serializedRaw).not.toContain("Hypertension stage 2");
            (0, vitest_1.expect)(serializedRaw).not.toContain("HbA1c 7.4%");
            (0, vitest_1.expect)(serializedRaw).not.toContain("penicillin anaphylaxis");
            (0, vitest_1.expect)(serializedRaw).not.toContain("Essential Hypertension");
            const storedPatient = rawState.patients[0];
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(storedPatient.encryptedPhiEnvelope)).toBe(true);
            // Verify strict tenant AAD binding: wrong tenantId or wrong patientId MUST fail decryption
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-hosp-b", `healthcare_phi:${storedPatient.id}`, storedPatient.encryptedPhiEnvelope)).toThrow(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-hosp-a", "healthcare_phi:pat_forged_id", storedPatient.encryptedPhiEnvelope)).toThrow(credential_vault_service_1.CredentialVaultError);
            // Authorized decryption returns sanitized clinical notes (XSS stripped) and appends PHI_READ audit
            const decrypted = await healthcare_vertical_service_1.HealthcareVerticalService.getPatientPhi("tenant-hosp-a", patient.id, "dr-elena", "Pre-op clinical review");
            (0, vitest_1.expect)(decrypted.clinicalNotes).toBe(secretNote);
            (0, vitest_1.expect)(decrypted.clinicalNotes).not.toContain("<script>");
            (0, vitest_1.expect)(decrypted.diagnosis).toBe("Essential Hypertension (I10)");
            (0, vitest_1.expect)(decrypted.allergies).toEqual(["Penicillin", "Sulfa"]);
            const auditLogs = await healthcare_vertical_service_1.HealthcareVerticalService.listPhiAuditLogs("tenant-hosp-a", patient.id);
            (0, vitest_1.expect)(auditLogs).toHaveLength(2);
            (0, vitest_1.expect)(auditLogs[0].action).toBe("PHI_CREATE");
            (0, vitest_1.expect)(auditLogs[0].actorId).toBe("nurse-alice");
            (0, vitest_1.expect)(auditLogs[0].aadNamespace).toBe(`healthcare_phi:${patient.id}`);
            (0, vitest_1.expect)(auditLogs[1].action).toBe("PHI_READ");
            (0, vitest_1.expect)(auditLogs[1].actorId).toBe("dr-elena");
            (0, vitest_1.expect)(auditLogs[1].reason).toBe("Pre-op clinical review");
            (0, vitest_1.expect)(auditLogs[1].id).toBe(decrypted.auditLogId);
        });
    });
    // ── 3. Inpatient Bed State Machine & Decimal.js Multi-Day Discharge ───────
    (0, vitest_1.describe)("Inpatient Bed State Machine & Multi-Day Decimal.js Billing", () => {
        (0, vitest_1.it)("prevents double-occupancy (409 BED_ALREADY_OCCUPIED), computes exact Decimal.js multi-day bed charges, and enforces cleaning -> available lifecycle", async () => {
            const p1 = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Patient One", bloodGroup: "B+" }, "clerk-1");
            const p2 = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Patient Two", bloodGroup: "O-" }, "clerk-1");
            const bed = await healthcare_vertical_service_1.HealthcareVerticalService.registerBed("tenant-hosp-a", {
                bedCode: "ICU-101",
                wardName: "Cardiac ICU",
                bedType: "ICU Ventilator",
                dailyRate: 199.99,
                isIsolation: true,
            });
            (0, vitest_1.expect)(bed.status).toBe("available");
            // Admit Patient 1
            const { bed: occupiedBed, assignment } = await healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
                bedId: bed.id,
                patientId: p1.id,
                admittedAt: "2026-12-01T08:00:00.000Z",
            });
            (0, vitest_1.expect)(occupiedBed.status).toBe("occupied");
            (0, vitest_1.expect)(occupiedBed.currentPatientId).toBe(p1.id);
            // Double-occupancy attempt -> HTTP 409 BED_ALREADY_OCCUPIED
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
                bedId: bed.id,
                patientId: p2.id,
                admittedAt: "2026-12-02T09:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(409);
                (0, vitest_1.expect)(hErr.code).toBe("BED_ALREADY_OCCUPIED");
                return true;
            });
            // Discharge Patient 1 after 3 exact days -> 3 * 199.99 = 599.97 exact Decimal.js & bed -> cleaning
            const { bed: cleaningBed, assignment: discharged } = await healthcare_vertical_service_1.HealthcareVerticalService.dischargeBed("tenant-hosp-a", assignment.id, {
                dischargedAt: "2026-12-04T08:00:00.000Z",
                dischargeNotes: "Stable vitals, discharged home",
            });
            (0, vitest_1.expect)(discharged.status).toBe("discharged");
            (0, vitest_1.expect)(discharged.billableDays).toBe(3);
            (0, vitest_1.expect)(discharged.totalBedCharge).toBe(599.97);
            (0, vitest_1.expect)(cleaningBed.status).toBe("cleaning");
            (0, vitest_1.expect)(cleaningBed.currentPatientId).toBeNull();
            // Cannot admit Patient 2 while bed is still in 'cleaning'
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
                bedId: bed.id,
                patientId: p2.id,
                admittedAt: "2026-12-04T09:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(409);
                (0, vitest_1.expect)(hErr.code).toBe("BED_ALREADY_OCCUPIED");
                return true;
            });
            // Mark bed cleaned -> 'available', then admit Patient 2 succeeds
            const availableBed = await healthcare_vertical_service_1.HealthcareVerticalService.markBedCleaned("tenant-hosp-a", bed.id);
            (0, vitest_1.expect)(availableBed.status).toBe("available");
            const secondAdmission = await healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
                bedId: bed.id,
                patientId: p2.id,
                admittedAt: "2026-12-04T11:00:00.000Z",
            });
            (0, vitest_1.expect)(secondAdmission.bed.status).toBe("occupied");
            (0, vitest_1.expect)(secondAdmission.bed.currentPatientId).toBe(p2.id);
        });
    });
    // ── 4. Pharmacy FEFO Dispensing & Expired Batch Block ─────────────────────
    (0, vitest_1.describe)("Pharmacy FEFO Dispensing & Expired Stock Guard", () => {
        (0, vitest_1.it)("dispenses across earliest non-expired batches (FEFO) with exact Decimal.js totals and blocks expired-only stock with 422 EXPIRED_BATCH_BLOCKED", async () => {
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Meera Nair", bloodGroup: "AB+" }, "pharm-1");
            // Seed 3 batches of AMOX-500: one expired, one expiring soon, one expiring later
            await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
                medicineName: "Amoxicillin 500mg",
                sku: "AMOX-500",
                batchNumber: "AMX-EXPIRED",
                expiresAt: "2025-11-01T00:00:00.000Z",
                quantity: 25,
                unitPrice: 4.1,
                requiresPrescription: true,
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
                medicineName: "Amoxicillin 500mg",
                sku: "AMOX-500",
                batchNumber: "AMX-LATER",
                expiresAt: "2028-09-01T00:00:00.000Z",
                quantity: 10,
                unitPrice: 5.25,
                requiresPrescription: true,
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
                medicineName: "Amoxicillin 500mg",
                sku: "AMOX-500",
                batchNumber: "AMX-SOON",
                expiresAt: "2027-02-01T00:00:00.000Z",
                quantity: 5,
                unitPrice: 5.15,
                requiresPrescription: true,
            });
            // Dispense 8 units: FEFO must ignore AMX-EXPIRED, drain 5 from AMX-SOON, then 3 from AMX-LATER
            const disp = await healthcare_vertical_service_1.HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
                patientId: patient.id,
                sku: "AMOX-500",
                quantity: 8,
                referenceDate: "2026-12-08T12:00:00.000Z",
            });
            (0, vitest_1.expect)(disp.dispensedBatchNumbers).toEqual(["AMX-SOON", "AMX-LATER"]);
            (0, vitest_1.expect)(disp.allocations).toHaveLength(2);
            (0, vitest_1.expect)(disp.allocations[0]).toMatchObject({
                batchNumber: "AMX-SOON",
                quantityDispensed: 5,
                lineTotal: 25.75,
            });
            (0, vitest_1.expect)(disp.allocations[1]).toMatchObject({
                batchNumber: "AMX-LATER",
                quantityDispensed: 3,
                lineTotal: 15.75,
            });
            (0, vitest_1.expect)(disp.totalCharge).toBe(41.5);
            const batchesAfter = await healthcare_vertical_service_1.HealthcareVerticalService.listMedicineBatches("tenant-hosp-a", "2026-12-08T12:00:00.000Z");
            const expiredBatch = batchesAfter.find((b) => b.batchNumber === "AMX-EXPIRED");
            const soonBatch = batchesAfter.find((b) => b.batchNumber === "AMX-SOON");
            const laterBatch = batchesAfter.find((b) => b.batchNumber === "AMX-LATER");
            (0, vitest_1.expect)(expiredBatch.quantityRemaining).toBe(25);
            (0, vitest_1.expect)(expiredBatch.isExpired).toBe(true);
            (0, vitest_1.expect)(soonBatch.quantityRemaining).toBe(0);
            (0, vitest_1.expect)(laterBatch.quantityRemaining).toBe(7);
            // Requesting more than non-expired remaining (7) -> HTTP 422 INSUFFICIENT_STOCK
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
                patientId: patient.id,
                sku: "AMOX-500",
                quantity: 10,
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("INSUFFICIENT_STOCK");
                return true;
            });
            // SKU with ONLY expired stock -> HTTP 422 EXPIRED_BATCH_BLOCKED
            await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
                medicineName: "Insulin Glargine",
                sku: "INS-100",
                batchNumber: "INS-OLD-01",
                expiresAt: "2026-01-15T00:00:00.000Z",
                quantity: 12,
                unitPrice: 32.0,
                requiresPrescription: true,
            });
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
                patientId: patient.id,
                sku: "INS-100",
                quantity: 1,
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("EXPIRED_BATCH_BLOCKED");
                return true;
            });
        });
    });
    // ── 5. Blood Bank ABO/Rh Compatibility Matrix & Lab Lifecycle ─────────────
    (0, vitest_1.describe)("Blood Bank ABO/Rh Compatibility Matrix & Lab/Radiology Lifecycle", () => {
        (0, vitest_1.it)("enforces exact ABO/Rh transfusion compatibility (O- -> AB+ ok, B+ -> A- blocked 422, expired unit blocked 422)", async () => {
            // Pure matrix assertions
            (0, vitest_1.expect)(healthcare_vertical_service_1.BLOOD_COMPATIBILITY_MATRIX["O-"]).toHaveLength(8);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("O-", "AB+")).toBe(true);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("A+", "A+")).toBe(true);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("A+", "AB+")).toBe(true);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("A+", "A-")).toBe(false);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("A+", "O+")).toBe(false);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("B+", "A-")).toBe(false);
            (0, vitest_1.expect)((0, healthcare_vertical_service_1.isBloodTypeCompatible)("AB+", "O-")).toBe(false);
            const abPosPatient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Universal Recipient", bloodGroup: "AB+" }, "bb-tech");
            const aNegPatient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "A-Negative Patient", bloodGroup: "A-" }, "bb-tech");
            const oNegUnit = await healthcare_vertical_service_1.HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
                bloodGroup: "O-",
                bagNumber: "BAG-ONEG-01",
                expiresAt: "2027-03-01T00:00:00.000Z",
                volumeMl: 450,
            });
            const bPosUnit = await healthcare_vertical_service_1.HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
                bloodGroup: "B+",
                bagNumber: "BAG-BPOS-02",
                expiresAt: "2027-03-01T00:00:00.000Z",
                volumeMl: 450,
            });
            const expiredUnit = await healthcare_vertical_service_1.HealthcareVerticalService.addBloodUnit("tenant-hosp-a", {
                bloodGroup: "O-",
                bagNumber: "BAG-EXP-03",
                expiresAt: "2025-06-01T00:00:00.000Z",
                volumeMl: 450,
            });
            // Compatible: O- -> AB+ succeeds
            const ok = await healthcare_vertical_service_1.HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
                patientId: abPosPatient.id,
                unitId: oNegUnit.id,
                referenceDate: "2026-12-08T12:00:00.000Z",
            });
            (0, vitest_1.expect)(ok.compatible).toBe(true);
            (0, vitest_1.expect)(ok.unit.status).toBe("transfused");
            (0, vitest_1.expect)(ok.unit.transfusedToPatientId).toBe(abPosPatient.id);
            // Incompatible: B+ -> A- throws 422 BLOOD_TYPE_INCOMPATIBLE
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
                patientId: aNegPatient.id,
                unitId: bPosUnit.id,
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("BLOOD_TYPE_INCOMPATIBLE");
                return true;
            });
            // Expired blood unit throws 422 BLOOD_UNIT_EXPIRED
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.transfuseBloodUnit("tenant-hosp-a", {
                patientId: aNegPatient.id,
                unitId: expiredUnit.id,
                referenceDate: "2026-12-08T12:00:00.000Z",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("BLOOD_UNIT_EXPIRED");
                return true;
            });
        });
        (0, vitest_1.it)("enforces strict lab/radiology progression requested -> sample_collected -> in_progress -> completed", async () => {
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Lab Patient", bloodGroup: "O+" }, "lab-1");
            const order = await healthcare_vertical_service_1.HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
                patientId: patient.id,
                testName: "Complete Blood Count (CBC)",
                modality: "lab",
                cost: 45.75,
            });
            (0, vitest_1.expect)(order.status).toBe("requested");
            (0, vitest_1.expect)(order.orderNumber).toMatch(/^LAB-\d{4}-0001$/);
            // Skipping directly from requested -> completed must fail 422
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
                status: "completed",
            })).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(422);
                (0, vitest_1.expect)(hErr.code).toBe("INVALID_STATUS_TRANSITION");
                return true;
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
                status: "sample_collected",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
                status: "in_progress",
            });
            const completed = await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", order.id, {
                status: "completed",
                resultSummary: "WBC 6.8, RBC 4.9, HGB 14.2 — Normal",
            });
            (0, vitest_1.expect)(completed.status).toBe("completed");
            (0, vitest_1.expect)(completed.completedAt).toBeTruthy();
            (0, vitest_1.expect)(completed.resultSummary).toContain("Normal");
        });
    });
    // ── 6. Unified Encounter Billing (Decimal.js) & Cross-Tenant Isolation ────
    (0, vitest_1.describe)("Unified Encounter Billing (Decimal.js) & Cross-Tenant Isolation", () => {
        (0, vitest_1.it)("aggregates consultation + discharged bed + completed lab/radiology + pharmacy via Decimal.js and enforces tenant isolation", async () => {
            const doc = await healthcare_vertical_service_1.HealthcareVerticalService.registerDoctor("tenant-hosp-a", {
                employeeId: "EMP-DOC-10",
                name: "Dr. Priya Menon",
                specialization: "Orthopedics",
                licenseNumber: "MED-ORTHO-99",
                licenseExpiresAt: "2030-01-01T00:00:00.000Z",
                consultationFee: 125.1,
            });
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-hosp-a", { name: "Karan Mehta", bloodGroup: "A+", primaryDoctorId: doc.id }, "admin-a");
            // 1. Consultation: 125.10
            await healthcare_vertical_service_1.HealthcareVerticalService.scheduleAppointment("tenant-hosp-a", {
                patientId: patient.id,
                doctorId: doc.id,
                scheduledAt: "2026-12-09T09:00:00.000Z",
                referenceDate: "2026-12-08T12:00:00.000Z",
            });
            // 2. Discharged Bed: 3 days * 199.99 = 599.97
            const bed = await healthcare_vertical_service_1.HealthcareVerticalService.registerBed("tenant-hosp-a", {
                bedCode: "WARD-204",
                wardName: "Surgical Ward",
                bedType: "Semi-Private",
                dailyRate: 199.99,
            });
            const { assignment } = await healthcare_vertical_service_1.HealthcareVerticalService.admitPatientToBed("tenant-hosp-a", {
                bedId: bed.id,
                patientId: patient.id,
                admittedAt: "2026-12-01T10:00:00.000Z",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.dischargeBed("tenant-hosp-a", assignment.id, {
                dischargedAt: "2026-12-04T10:00:00.000Z",
            });
            // 3. Completed Lab (89.95) + Completed Radiology (145.50) + Pending Lab (excluded: 60.00)
            const lab1 = await healthcare_vertical_service_1.HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
                patientId: patient.id,
                testName: "Lipid Panel",
                modality: "lab",
                cost: 89.95,
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
                status: "sample_collected",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
                status: "in_progress",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", lab1.id, {
                status: "completed",
                resultSummary: "Cholesterol 178 mg/dL",
            });
            const rad1 = await healthcare_vertical_service_1.HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
                patientId: patient.id,
                testName: "Chest X-Ray PA View",
                modality: "radiology",
                cost: 145.5,
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
                status: "sample_collected",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
                status: "in_progress",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.updateLabTestStatus("tenant-hosp-a", rad1.id, {
                status: "completed",
                resultSummary: "Clear lung fields",
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.orderLabTest("tenant-hosp-a", {
                patientId: patient.id,
                testName: "Pending Thyroid Panel",
                modality: "lab",
                cost: 60.0,
            });
            // 4. Pharmacy FEFO dispensation: 3 * 13.83 = 41.49 (classic float hazard if using JS math)
            await healthcare_vertical_service_1.HealthcareVerticalService.addMedicineBatch("tenant-hosp-a", {
                medicineName: "Paracetamol IV 1g",
                sku: "PARA-IV",
                batchNumber: "PIV-001",
                expiresAt: "2028-01-01T00:00:00.000Z",
                quantity: 20,
                unitPrice: 13.83,
            });
            await healthcare_vertical_service_1.HealthcareVerticalService.dispenseMedicine("tenant-hosp-a", {
                patientId: patient.id,
                sku: "PARA-IV",
                quantity: 3,
                referenceDate: "2026-12-08T12:00:00.000Z",
            });
            // Exact Decimal.js rollup: 125.10 + 599.97 + 89.95 + 145.50 + 41.49 = 1002.01
            // 5% tax: 1002.01 * 0.05 = 50.1005 -> ROUND_HALF_UP = 50.10 -> Total = 1052.11
            const bill = await healthcare_vertical_service_1.HealthcareVerticalService.generateEncounterBill("tenant-hosp-a", patient.id, { taxRatePercent: 5 });
            (0, vitest_1.expect)(bill.billNumber).toMatch(/^ENC-\d{4}-0001$/);
            (0, vitest_1.expect)(bill.lineItems).toHaveLength(5);
            (0, vitest_1.expect)(bill.breakdown).toEqual({
                consultation: 125.1,
                inpatientBed: 599.97,
                labAndRadiology: 235.45,
                pharmacy: 41.49,
            });
            (0, vitest_1.expect)(bill.subtotal).toBe(1002.01);
            (0, vitest_1.expect)(bill.taxAmount).toBe(50.1);
            (0, vitest_1.expect)(bill.totalAmount).toBe(1052.11);
            // Cross-tenant isolation: tenant-hosp-b sees 0 records and gets 404 for tenant-hosp-a patient
            (0, vitest_1.expect)(await healthcare_vertical_service_1.HealthcareVerticalService.listDoctors("tenant-hosp-b")).toEqual([]);
            (0, vitest_1.expect)(await healthcare_vertical_service_1.HealthcareVerticalService.listPatients("tenant-hosp-b")).toEqual([]);
            await (0, vitest_1.expect)(healthcare_vertical_service_1.HealthcareVerticalService.generateEncounterBill("tenant-hosp-b", patient.id)).rejects.toSatisfy((err) => {
                const hErr = err;
                (0, vitest_1.expect)(hErr.statusCode).toBe(404);
                (0, vitest_1.expect)(hErr.code).toBe("PATIENT_NOT_FOUND");
                return true;
            });
        });
        (0, vitest_1.it)("persists tenant healthcare state via PrismaHealthcareStore under group 'vertical_healthcare' with zero plaintext PHI", async () => {
            healthcare_vertical_service_1.HealthcareVerticalService.setStore(new healthcare_vertical_service_1.PrismaHealthcareStore());
            const patient = await healthcare_vertical_service_1.HealthcareVerticalService.registerPatient("tenant-prisma-1", {
                name: "Prisma Stored Patient",
                bloodGroup: "O-",
                clinicalNotes: "Confidential oncology biopsy pending",
            }, "dr-prisma");
            (0, vitest_1.expect)(mockPrisma.setting.upsert).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                create: vitest_1.expect.objectContaining({
                    scope: "TENANT",
                    scopeId: "tenant-prisma-1",
                    group: healthcare_vertical_service_1.HEALTHCARE_SETTING_GROUP,
                }),
            }));
            // Stored Setting JSON must NOT contain plaintext PHI
            const rawSetting = Array.from(mockState.settings.values())[0];
            (0, vitest_1.expect)(JSON.stringify(rawSetting)).not.toContain("Confidential oncology biopsy pending");
            const phi = await healthcare_vertical_service_1.HealthcareVerticalService.getPatientPhi("tenant-prisma-1", patient.id, "dr-prisma");
            (0, vitest_1.expect)(phi.clinicalNotes).toBe("Confidential oncology biopsy pending");
        });
    });
});
// ─── Express HTTP Integration Tests: verticalsHealthcareRouter ───────────────
(0, vitest_1.describe)("verticalsHealthcareRouter — Express HTTP Integration Tests", () => {
    let store;
    function buildTestApp(user) {
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        if (user) {
            app.use((req, _res, next) => {
                req.user = user;
                next();
            });
        }
        app.use("/api/verticals/healthcare", verticals_healthcare_routes_1.verticalsHealthcareRouter);
        return app;
    }
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        store = new healthcare_vertical_service_1.InMemoryHealthcareStore();
        healthcare_vertical_service_1.HealthcareVerticalService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        healthcare_vertical_service_1.HealthcareVerticalService.resetStore();
    });
    (0, vitest_1.it)("blocks unauthenticated requests with HTTP 401 across clinical endpoints", async () => {
        const unauthApp = buildTestApp(undefined);
        const overviewRes = await invokeApp(unauthApp, "GET", "/api/verticals/healthcare/overview");
        (0, vitest_1.expect)(overviewRes.status).toBe(401);
        const phiRes = await invokeApp(unauthApp, "GET", "/api/verticals/healthcare/patients/pat-1/phi");
        (0, vitest_1.expect)(phiRes.status).toBe(401);
    });
    (0, vitest_1.it)("enforces 422 expired doctor license, 409 bed conflict, 422 blood incompatibility, and returns 200 unified encounter bill", async () => {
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
        (0, vitest_1.expect)(expiredDocRes.status).toBe(201);
        const activeDocRes = await invokeApp(app, "POST", "/api/verticals/healthcare/doctors", {
            employeeId: "EMP-H-02",
            name: "Dr. Active",
            specialization: "Surgery",
            licenseNumber: "LIC-ACT-02",
            licenseExpiresAt: "2030-01-01T00:00:00.000Z",
            consultationFee: 200.5,
        });
        (0, vitest_1.expect)(activeDocRes.status).toBe(201);
        // 2. Register patients & decrypt PHI with no-store header + HIPAA audit verification
        const pat1Res = await invokeApp(app, "POST", "/api/verticals/healthcare/patients", {
            name: "HTTP Patient One",
            bloodGroup: "A-",
            primaryDoctorId: activeDocRes.json.id,
            clinicalNotes: "Post-operative appendectomy follow-up",
        });
        (0, vitest_1.expect)(pat1Res.status).toBe(201);
        (0, vitest_1.expect)(pat1Res.json.clinicalNotes).toBeUndefined();
        const pat2Res = await invokeApp(app, "POST", "/api/verticals/healthcare/patients", {
            name: "HTTP Patient Two",
            bloodGroup: "AB+",
        });
        (0, vitest_1.expect)(pat2Res.status).toBe(201);
        const phiRes = await invokeApp(app, "GET", `/api/verticals/healthcare/patients/${pat1Res.json.id}/phi?reason=Ward+Rounds`);
        (0, vitest_1.expect)(phiRes.status).toBe(200);
        (0, vitest_1.expect)(phiRes.json.clinicalNotes).toBe("Post-operative appendectomy follow-up");
        (0, vitest_1.expect)(phiRes.headers["cache-control"]).toContain("no-store");
        const auditRes = await invokeApp(app, "GET", "/api/verticals/healthcare/phi-audit");
        (0, vitest_1.expect)(auditRes.status).toBe(200);
        (0, vitest_1.expect)(auditRes.json.total).toBe(3); // 2 creates + 1 read
        // 3. Appointment with expired license -> 422 LICENSE_EXPIRED
        const expiredAptRes = await invokeApp(app, "POST", "/api/verticals/healthcare/appointments", {
            patientId: pat1Res.json.id,
            doctorId: expiredDocRes.json.id,
            scheduledAt: "2026-12-12T10:00:00.000Z",
            referenceDate: "2026-12-08T12:00:00.000Z",
        });
        (0, vitest_1.expect)(expiredAptRes.status).toBe(422);
        (0, vitest_1.expect)(expiredAptRes.json.code).toBe("LICENSE_EXPIRED");
        // Valid appointment -> 201
        const validAptRes = await invokeApp(app, "POST", "/api/verticals/healthcare/appointments", {
            patientId: pat1Res.json.id,
            doctorId: activeDocRes.json.id,
            scheduledAt: "2026-12-12T10:00:00.000Z",
            referenceDate: "2026-12-08T12:00:00.000Z",
        });
        (0, vitest_1.expect)(validAptRes.status).toBe(201);
        // 4. Beds: register, admit, double-occupancy -> 409 BED_ALREADY_OCCUPIED, discharge, clean
        const bedRes = await invokeApp(app, "POST", "/api/verticals/healthcare/beds", {
            bedCode: "SURG-01",
            wardName: "Surgery Ward",
            bedType: "Private",
            dailyRate: 150.25,
        });
        (0, vitest_1.expect)(bedRes.status).toBe(201);
        const admit1Res = await invokeApp(app, "POST", "/api/verticals/healthcare/beds/admit", {
            bedId: bedRes.json.id,
            patientId: pat1Res.json.id,
            admittedAt: "2026-12-05T10:00:00.000Z",
        });
        (0, vitest_1.expect)(admit1Res.status).toBe(201);
        const admitConflictRes = await invokeApp(app, "POST", "/api/verticals/healthcare/beds/admit", {
            bedId: bedRes.json.id,
            patientId: pat2Res.json.id,
            admittedAt: "2026-12-06T10:00:00.000Z",
        });
        (0, vitest_1.expect)(admitConflictRes.status).toBe(409);
        (0, vitest_1.expect)(admitConflictRes.json.code).toBe("BED_ALREADY_OCCUPIED");
        const dischargeRes = await invokeApp(app, "POST", `/api/verticals/healthcare/beds/assignments/${admit1Res.json.assignment.id}/discharge`, { dischargedAt: "2026-12-07T10:00:00.000Z" });
        (0, vitest_1.expect)(dischargeRes.status).toBe(200);
        (0, vitest_1.expect)(dischargeRes.json.bed.status).toBe("cleaning");
        (0, vitest_1.expect)(dischargeRes.json.assignment.totalBedCharge).toBe(300.5); // 2 * 150.25
        const cleanRes = await invokeApp(app, "POST", `/api/verticals/healthcare/beds/${bedRes.json.id}/clean`);
        (0, vitest_1.expect)(cleanRes.status).toBe(200);
        (0, vitest_1.expect)(cleanRes.json.status).toBe("available");
        // 5. Pharmacy FEFO & Expired Block via HTTP
        const expBatchRes = await invokeApp(app, "POST", "/api/verticals/healthcare/pharmacy/batches", {
            medicineName: "Expired Drug",
            sku: "EXP-ONLY",
            batchNumber: "B-OLD",
            expiresAt: "2024-01-01T00:00:00.000Z",
            quantity: 5,
            unitPrice: 10,
        });
        (0, vitest_1.expect)(expBatchRes.status).toBe(201);
        const blockedDispRes = await invokeApp(app, "POST", "/api/verticals/healthcare/pharmacy/dispense", {
            patientId: pat1Res.json.id,
            sku: "EXP-ONLY",
            quantity: 1,
            referenceDate: "2026-12-08T12:00:00.000Z",
        });
        (0, vitest_1.expect)(blockedDispRes.status).toBe(422);
        (0, vitest_1.expect)(blockedDispRes.json.code).toBe("EXPIRED_BATCH_BLOCKED");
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
        (0, vitest_1.expect)(okDispRes.status).toBe(201);
        (0, vitest_1.expect)(okDispRes.json.totalCharge).toBe(49);
        // 6. Lab order completed
        const labRes = await invokeApp(app, "POST", "/api/verticals/healthcare/labs", {
            patientId: pat1Res.json.id,
            testName: "CRP Quantitative",
            modality: "lab",
            cost: 35.0,
        });
        (0, vitest_1.expect)(labRes.status).toBe(201);
        await invokeApp(app, "PATCH", `/api/verticals/healthcare/labs/${labRes.json.id}`, {
            status: "sample_collected",
        });
        await invokeApp(app, "PATCH", `/api/verticals/healthcare/labs/${labRes.json.id}`, {
            status: "in_progress",
        });
        const labDoneRes = await invokeApp(app, "PATCH", `/api/verticals/healthcare/labs/${labRes.json.id}`, { status: "completed", resultSummary: "CRP 2.1 mg/L" });
        (0, vitest_1.expect)(labDoneRes.status).toBe(200);
        // 7. Blood Bank: incompatible B+ -> A- rejected 422 BLOOD_TYPE_INCOMPATIBLE; O- -> AB+ succeeds 200
        const bPosUnitRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/units", {
            bloodGroup: "B+",
            bagNumber: "HTTP-BPOS-1",
            expiresAt: "2027-05-01T00:00:00.000Z",
            volumeMl: 450,
        });
        (0, vitest_1.expect)(bPosUnitRes.status).toBe(201);
        const incompatRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/transfuse", {
            patientId: pat1Res.json.id, // A-
            unitId: bPosUnitRes.json.id, // B+
            referenceDate: "2026-12-08T12:00:00.000Z",
        });
        (0, vitest_1.expect)(incompatRes.status).toBe(422);
        (0, vitest_1.expect)(incompatRes.json.code).toBe("BLOOD_TYPE_INCOMPATIBLE");
        const oNegUnitRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/units", {
            bloodGroup: "O-",
            bagNumber: "HTTP-ONEG-2",
            expiresAt: "2027-05-01T00:00:00.000Z",
            volumeMl: 450,
        });
        const okTransfuseRes = await invokeApp(app, "POST", "/api/verticals/healthcare/blood-bank/transfuse", {
            patientId: pat2Res.json.id, // AB+
            unitId: oNegUnitRes.json.id, // O-
            referenceDate: "2026-12-08T12:00:00.000Z",
        });
        (0, vitest_1.expect)(okTransfuseRes.status).toBe(200);
        (0, vitest_1.expect)(okTransfuseRes.json.compatible).toBe(true);
        // 8. Unified Encounter Bill -> 200 (200.50 + 300.50 + 35.00 + 49.00 = 585.00)
        const billRes = await invokeApp(app, "GET", `/api/verticals/healthcare/patients/${pat1Res.json.id}/encounter-bill`);
        (0, vitest_1.expect)(billRes.status).toBe(200);
        (0, vitest_1.expect)(billRes.json.subtotal).toBe(585);
        (0, vitest_1.expect)(billRes.json.taxAmount).toBe(0);
        (0, vitest_1.expect)(billRes.json.totalAmount).toBe(585);
        (0, vitest_1.expect)(billRes.json.lineItems).toHaveLength(4);
        // 9. Overview KPIs -> 200
        const overviewRes = await invokeApp(app, "GET", "/api/verticals/healthcare/overview");
        (0, vitest_1.expect)(overviewRes.status).toBe(200);
        (0, vitest_1.expect)(overviewRes.json).toMatchObject({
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
