---
phase: 7
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/verticals/healthcare-vertical.service.ts
  - server/src/routes/verticals-healthcare.routes.ts
  - server/src/services/__tests__/vertical-healthcare.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Doctors bind to Master HRMS employeeId with license expiry enforcement — scheduling an appointment for a doctor with an expired license rejects with HTTP 422 LICENSE_EXPIRED"
    - "Patient clinical diagnosis/PHI records are encrypted at rest via CredentialVaultService (tenant AAD) and every read/write appends an immutable HIPAA-style access audit entry"
    - "Inpatient Bed state machine prevents double-occupancy (HTTP 409 BED_ALREADY_OCCUPIED), calculates exact Decimal.js multi-day bed charges on discharge, and transitions discharged beds to cleaning"
    - "Pharmacy FEFO dispensing selects the earliest non-expired batch and blocks expired batches (HTTP 422 EXPIRED_BATCH_BLOCKED), Blood Bank enforces ABO/Rh transfusion compatibility (HTTP 422 BLOOD_TYPE_INCOMPATIBLE), and Unified Encounter Billing aggregates consult + bed + lab + pharmacy with Decimal.js"
  artifacts:
    - "server/src/services/verticals/healthcare-vertical.service.ts exists and exports HealthcareVerticalService"
    - "server/src/routes/verticals-healthcare.routes.ts exists and exports verticalsHealthcareRouter"
    - "server/src/services/__tests__/vertical-healthcare.test.ts passes under vitest"
  key_links:
    - "healthcare-vertical.service.ts uses CredentialVaultService from ../security/credential-vault.service and Decimal from decimal.js"
    - "verticals-healthcare.routes.ts enforces requireAuth and resolveTenantContext on every endpoint"
---

# Plan 7.1: 7A Healthcare Vertical Engine (Hospital, Pharmacy FEFO, Lab/Radiology & Blood Bank)

<objective>
Consolidate WorkDo's Healthcare verticals (`Hospital Management`, `Pharmacy Management`, `Medical Lab Management`, `Blood Bank`) into a single clinically safe, HRMS-anchored Healthcare ERP engine with doctor license expiry blocks, Vault-encrypted PHI notes, bed occupancy state machines, FEFO pharmacy batch dispensing, ABO/Rh blood compatibility guards, and Decimal.js unified encounter billing.

Purpose: Deliver Phase 7A Healthcare backend services, REST routes, and comprehensive empirical unit & HTTP tests.
Output: `HealthcareVerticalService`, `verticals-healthcare.routes.ts`, and passing Vitest suite (`vertical-healthcare.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- docs/workdo-dash-saas-research/addons/industrial-solutions/hospital-management-dash-saas-add-on/Addon_Name.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/html-sanitizer.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build HealthcareVerticalService (Doctors/Patients/PHI Vault, Bed State Machine, Pharmacy FEFO, Lab & Blood Bank, Unified Encounter Billing)</name>
  <files>server/src/services/verticals/healthcare-vertical.service.ts, server/src/services/__tests__/vertical-healthcare.test.ts</files>
  <action>
    1. Create `server/src/services/verticals/healthcare-vertical.service.ts` using `Decimal` from `decimal.js`, `CredentialVaultService`, and `HtmlSanitizerService`:
       - **Doctors (HRMS-bound)**: `registerDoctor(tenantId, { employeeId, name, specialization, licenseNumber, licenseExpiresAt, consultationFee })` & `listDoctors(tenantId)`.
       - **Patients & Encrypted PHI**: `registerPatient(tenantId, { name, bloodGroup, primaryDoctorId?, phone?, allergies?, clinicalNotes? }, actorId)`: generates sequential `PAT-YYYY-XXXX`, encrypts `clinicalNotes` via `CredentialVaultService.encryptJson` with `${tenantId}:healthcare_phi:${patientId}` AAD, and records a PHI audit log entry on create/read (`listPhiAuditLogs`).
       - **Outpatient Appointments**: `scheduleAppointment(tenantId, { patientId, doctorId, scheduledAt, notes? })`: generates `APT-YYYY-XXXX`; checks `doctor.licenseExpiresAt` — if expired, throws HTTP `422 LICENSE_EXPIRED`; auto-populates doctor's `consultationFee`.
       - **Ward Beds & Inpatient Admissions**: `registerBed`, `admitPatientToBed(tenantId, { bedId, patientId, admittedAt })` (throws HTTP `409 BED_ALREADY_OCCUPIED` if bed status !== `"available"`), `dischargeBed(tenantId, assignmentId, { dischargedAt })` (computes exact `Decimal.js` days * `dailyRate`, marks assignment discharged, sets bed status to `"cleaning"`), `markBedCleaned(tenantId, bedId)` (sets status to `"available"`).
       - **Pharmacy FEFO Dispensing**: `addMedicineBatch(tenantId, { medicineName, sku, batchNumber, expiresAt, quantity, unitPrice, requiresPrescription })`, `dispenseMedicine(tenantId, { patientId, sku, quantity, referenceDate? })`: strictly filters non-expired batches sorted ascending by `expiresAt` (FEFO), deducts across earliest valid batches, throws HTTP `422 EXPIRED_BATCH_BLOCKED` if only expired stock exists or `422 INSUFFICIENT_STOCK` if total non-expired quantity < requested, returns itemized `Decimal.js` charge & dispensed batch numbers.
       - **Lab / Radiology & Blood Bank Compatibility**:
         - `orderLabTest(tenantId, { patientId, testName, modality: "lab" | "radiology", cost })` & `updateLabTestStatus(tenantId, orderId, { status, resultSummary? })` (`requested` -> `sample_collected` -> `in_progress` -> `completed`).
         - `addBloodUnit(tenantId, { bloodGroup, bagNumber, expiresAt, volumeMl })` & `transfuseBloodUnit(tenantId, { patientId, unitId })`: enforces exact clinical ABO/Rh compatibility matrix (e.g., `O-` compatible with all; `A+` compatible only with `A+`/`AB+`; rejects incompatible match with HTTP `422 BLOOD_TYPE_INCOMPATIBLE` and expired unit with `422 BLOOD_UNIT_EXPIRED`).
       - **Unified Encounter Billing**: `generateEncounterBill(tenantId, patientId)` aggregates unbilled appointments, discharged bed charges, completed lab/radiology orders, and pharmacy dispensations using `Decimal.js` into a single itemized invoice payload (`subtotal`, `taxAmount`, `totalAmount`, `lineItems[]`).
       - Persist per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_healthcare"`) + injectable `InMemoryHealthcareStore`.
    2. Create `server/src/services/__tests__/vertical-healthcare.test.ts` covering:
       - Doctor expired license HTTP `422 LICENSE_EXPIRED` vs valid doctor appointment.
       - PHI Vault encryption (ciphertext on disk, zero plaintext leak, tenant AAD isolation, HIPAA access audit log recorded).
       - Bed double-occupancy HTTP `409`, exact `Decimal.js` multi-day discharge calculation, `cleaning` -> `available` transition.
       - Pharmacy FEFO choosing earliest valid batch while blocking expired batches (`422 EXPIRED_BATCH_BLOCKED`).
       - Blood Bank ABO/Rh compatibility matrix (`O-` to `AB+` succeeds, `B+` to `A-` throws `422 BLOOD_TYPE_INCOMPATIBLE`).
       - Unified Encounter Billing `Decimal.js` rollup + cross-tenant isolation.
    AVOID: Floating-point JS math for billing or storing plaintext PHI notes in storage.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-healthcare.test.ts && npm run typecheck:server</verify>
  <done>All healthcare vertical unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Build verticals-healthcare.routes.ts and add Express HTTP integration tests</name>
  <files>server/src/routes/verticals-healthcare.routes.ts, server/src/services/__tests__/vertical-healthcare.test.ts</files>
  <action>
    1. Create `server/src/routes/verticals-healthcare.routes.ts` guarded by `requireAuth, resolveTenantContext`:
       - `GET /overview` (KPIs: doctors, patients, availableBeds, occupiedBeds, activeLabs, pharmacyBatches, bloodUnits)
       - `GET /doctors`, `POST /doctors`
       - `GET /patients`, `POST /patients`, `GET /patients/:id/phi` (decrypts PHI + logs audit), `GET /phi-audit`
       - `GET /appointments`, `POST /appointments`
       - `GET /beds`, `POST /beds`, `POST /beds/admit`, `POST /beds/assignments/:id/discharge`, `POST /beds/:id/clean`
       - `GET /pharmacy/batches`, `POST /pharmacy/batches`, `POST /pharmacy/dispense`
       - `GET /labs`, `POST /labs`, `PATCH /labs/:id`
       - `GET /blood-bank`, `POST /blood-bank/units`, `POST /blood-bank/transfuse`
       - `GET /patients/:id/encounter-bill`
    2. Add Express HTTP integration tests in `server/src/services/__tests__/vertical-healthcare.test.ts` verifying 401 unauthenticated blocking, 422 expired doctor license, 409 bed conflict, 422 blood incompatibility, and 200 unified encounter bill.
    AVOID: Modifying `server/src/index.ts` in Wave 1 (mounting is owned by Wave 2 Plan 7.4).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-healthcare.test.ts && npm run typecheck:server</verify>
  <done>All healthcare service & Express router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/vertical-healthcare.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Doctor license expiry, bed occupancy, FEFO pharmacy, and blood compatibility guards all verified
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
