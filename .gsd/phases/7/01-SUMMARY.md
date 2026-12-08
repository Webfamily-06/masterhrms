# Phase 7, Plan 7.1 Summary — 7A Healthcare Vertical Engine (Hospital, Pharmacy FEFO, Lab/Radiology & Blood Bank)

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/7/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed; `server/src/index.ts` untouched — mounting owned by Wave 2 Plan 7.4)

## Files Created

1. **`server/src/services/verticals/healthcare-vertical.service.ts`** *(created)*
   - **HRMS-Bound Doctors & License Compliance (`registerDoctor`, `listDoctors`, `scheduleAppointment`, `listAppointments`):**
     - Anchors doctors directly to Master HRMS `employeeId` alongside `specialization`, `licenseNumber`, `licenseExpiresAt`, and `consultationFee` (exact `Decimal.js` precision).
     - Enforces medical license compliance on outpatient scheduling: rejects doctors whose license is expired at reference time or before `scheduledAt` with **HTTP `422` (`LICENSE_EXPIRED`)**, auto-resolves primary doctor & consultation fee, and generates sequential `APT-YYYY-XXXX` numbers.
   - **Patients, AES-256-GCM PHI Vault & HIPAA Access Audit (`registerPatient`, `listPatients`, `getPatientPhi`, `listPhiAuditLogs`):**
     - Generates sequential `PAT-YYYY-XXXX` codes, sanitizes free-text clinical notes/diagnosis via `HtmlSanitizerService.sanitizeTemplateHtml`, and encrypts PHI payloads at rest via `CredentialVaultService.encryptJson` bound to `${tenantId}:healthcare_phi:${patientId}` AAD.
     - Never exposes plaintext PHI or raw Vault envelopes in storage summaries or `listPatients`; every create/read appends an immutable HIPAA-style audit entry (`PHI_CREATE`, `PHI_READ`) with `actorId`, `patientId`, `reason`, `aadNamespace`, and ISO timestamp.
   - **Ward Beds & Inpatient Admissions State Machine (`registerBed`, `listBeds`, `listBedAssignments`, `admitPatientToBed`, `dischargeBed`, `markBedCleaned`):**
     - Enforces strict occupancy state machine: rejects admission into any non-available bed (occupied/cleaning/maintenance/reserved) with **HTTP `409` (`BED_ALREADY_OCCUPIED`)**.
     - On discharge, calculates exact `Decimal.js` multi-day bed charges (`ceil(days) * dailyRate`, minimum 1 billable day, `ROUND_HALF_UP`) and transitions the bed to `"cleaning"` until `markBedCleaned` restores `"available"`.
   - **Pharmacy FEFO Inventory & Dispensing (`addMedicineBatch`, `listMedicineBatches`, `dispenseMedicine`, `listDispensations`):**
     - Filters strictly non-expired batches sorted ascending by `expiresAt` (First-Expired, First-Out), deducting across earliest valid batches with exact `Decimal.js` line totals and total charge.
     - Blocks expired-only stock with **HTTP `422` (`EXPIRED_BATCH_BLOCKED`)** and insufficient valid stock with **HTTP `422` (`INSUFFICIENT_STOCK`)**.
   - **Lab / Radiology Lifecycle & Blood Bank ABO/Rh Compatibility (`orderLabTest`, `listLabTests`, `updateLabTestStatus`, `addBloodUnit`, `listBloodUnits`, `transfuseBloodUnit`, `isBloodTypeCompatible`, `BLOOD_COMPATIBILITY_MATRIX`):**
     - Enforces strict forward lab/radiology progression (`requested -> sample_collected -> in_progress -> completed`), rejecting invalid/skipped transitions with **HTTP `422` (`INVALID_STATUS_TRANSITION`)**.
     - Enforces exact clinical RBC ABO/Rh transfusion compatibility (`O-` universal donor; `A+` -> `A+`/`AB+`; `B+` -> `A-` rejected with **HTTP `422` (`BLOOD_TYPE_INCOMPATIBLE`)**) and blocks expired blood bags (**HTTP `422` (`BLOOD_UNIT_EXPIRED`)**) or already-transfused units (**HTTP `409` (`BLOOD_UNIT_UNAVAILABLE`)**).
   - **Unified Encounter Billing (`generateEncounterBill`) & KPIs (`getOverview`):**
     - Aggregates unbilled outpatient consultations, discharged multi-day inpatient bed charges, completed lab/radiology orders, and pharmacy dispensations using `Decimal.js` into an itemized `ENC-YYYY-XXXX` bill (`subtotal`, `taxAmount`, `totalAmount`, `breakdown`, `lineItems[]`).
   - **Dual Store Persistence (`PrismaHealthcareStore` + `InMemoryHealthcareStore`):**
     - Persists per-tenant state via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_healthcare"`) with an injectable in-memory store for deterministic DB-free tests.

2. **`server/src/routes/verticals-healthcare.routes.ts`** *(created)*
   - Exports `verticalsHealthcareRouter` guarded across all endpoints by `requireAuth` and `resolveTenantContext`:
     - `GET /overview`
     - `GET /doctors`, `POST /doctors`
     - `GET /patients`, `POST /patients`, `GET /patients/:id/phi` (`Cache-Control: no-store`), `GET /phi-audit`
     - `GET /appointments`, `POST /appointments`
     - `GET /beds`, `POST /beds`, `POST /beds/admit`, `POST /beds/assignments/:id/discharge`, `POST /beds/:id/clean`
     - `GET /pharmacy/batches`, `POST /pharmacy/batches`, `POST /pharmacy/dispense`
     - `GET /labs`, `POST /labs`, `PATCH /labs/:id`
     - `GET /blood-bank`, `POST /blood-bank/units`, `POST /blood-bank/transfuse`
     - `GET /patients/:id/encounter-bill`

3. **`server/src/services/__tests__/vertical-healthcare.test.ts`** *(created)*
   - **10** Vitest unit & Express HTTP integration tests covering:
     - HRMS-bound doctor expired license `422 LICENSE_EXPIRED` (expired now & expiring prior to `scheduledAt`) vs valid appointment scheduling
     - PHI Vault encryption (`v1:` AES-256-GCM envelope on disk, zero plaintext leak, XSS script stripping, cross-tenant & cross-patient AAD decryption failure, immutable `PHI_CREATE` / `PHI_READ` audit trail)
     - Inpatient bed double-occupancy `409 BED_ALREADY_OCCUPIED`, exact `Decimal.js` 3-day discharge calculation (`3 * 199.99 = 599.97`), mandatory `cleaning` block, and `cleaning -> available` transition
     - Pharmacy FEFO draining earliest non-expired batches with exact `Decimal.js` arithmetic, `422 EXPIRED_BATCH_BLOCKED` on expired-only stock, and `422 INSUFFICIENT_STOCK`
     - Blood Bank ABO/Rh compatibility matrix (`O-` -> `AB+` succeeds, `B+` -> `A-` throws `422 BLOOD_TYPE_INCOMPATIBLE`, expired unit throws `422 BLOOD_UNIT_EXPIRED`) & strict lab lifecycle progression
     - Unified Encounter Billing `Decimal.js` aggregation across consultation + bed + completed lab/radiology + pharmacy (with tax & `ROUND_HALF_UP`), cross-tenant isolation (`404`), and `PrismaHealthcareStore` persistence under `group: "vertical_healthcare"`
     - Express HTTP integration verifying `401` unauthenticated rejection, `422` expired doctor license, `409` bed conflict, `422` expired pharmacy batch, `422` blood incompatibility, `no-store` PHI header, `200` unified encounter bill, and `200` overview KPIs

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/vertical-healthcare.test.ts` | **PASS — 1 test file, 10 / 10 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Doctors bind to Master HRMS `employeeId` with license expiry enforcement (`HTTP 422 LICENSE_EXPIRED`)
- [x] Patient clinical diagnosis/PHI records are encrypted at rest via `CredentialVaultService` (tenant AAD `${tenantId}:healthcare_phi:${patientId}`) with append-only HIPAA access audit entries
- [x] Inpatient bed state machine prevents double-occupancy (`HTTP 409 BED_ALREADY_OCCUPIED`), computes exact `Decimal.js` multi-day bed charges on discharge, and transitions discharged beds to `cleaning`
- [x] Pharmacy FEFO selects earliest valid non-expired batches and blocks expired stock (`HTTP 422 EXPIRED_BATCH_BLOCKED`), Blood Bank enforces ABO/Rh transfusion compatibility (`HTTP 422 BLOOD_TYPE_INCOMPATIBLE`), and Unified Encounter Billing aggregates consult + bed + lab + pharmacy via `Decimal.js`
