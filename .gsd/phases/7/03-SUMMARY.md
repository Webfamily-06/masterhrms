# Phase 7, Plan 7.3 Summary — 7C Hospitality/Property/Spa/Coworking & 7D Fleet/Logistics/Construction/Legal Vertical Engines

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/7/03-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed; `server/src/index.ts` untouched — mounting owned by Wave 2 Plan 7.4)

## Files Created

1. **`server/src/services/verticals/hospitality-property.service.ts`** *(created)*
   - Exports `HospitalityPropertyService`, `HospitalityPropertyError`, `PrismaHospitalityPropertyStore`, `InMemoryHospitalityPropertyStore`, and `HOSPITALITY_PROPERTY_SETTING_GROUP` (`"vertical_hospitality_property"`).
   - **Hotel PMS:**
     - `registerRoom`, `listRooms`, `updateRoomStatus`, `createCoupon`, `listCoupons`, `bookRoom`, `listReservations`, `decryptReservationGuestId`, `checkInReservation`, `checkOutReservation`, `markRoomInspected`.
     - Prevents date-range overbooking over half-open `[checkIn, checkOut)` intervals and blocks `out_of_order` rooms with HTTP `409 ROOM_UNAVAILABLE` (while permitting adjacent same-day check-out / check-in boundaries).
     - Encrypts `guestIdNumber` via `CredentialVaultService.encryptString` (`verticals:hospitality:guest_id` tenant-bound AAD), exposes only `guestIdMasked` & `hasGuestId`, and never persists plaintext guest IDs.
     - Validates coupons (active/expiry `410 COUPON_EXPIRED`/usage cap `422 COUPON_EXHAUSTED`/invalid `422 COUPON_INVALID`) and computes exact `Decimal.js` pricing (`nights * rate + facilityAddon - discount + tax`).
     - Enforces housekeeping lifecycle: `checkInReservation` (`available` -> `occupied`) -> `checkOutReservation` (`occupied` -> `dirty`) -> `markRoomInspected` (`dirty` -> `available`).
   - **Property & Lease Management:**
     - `registerPropertyUnit`, `listPropertyUnits`, `createLease`, `listLeases`, `recordRentPayment`, `listRentPayments`, `createMaintenanceTicket`, `listMaintenanceTickets`.
     - Blocks overlapping active leases on the same unit with HTTP `409 UNIT_ALREADY_LEASED` and accumulates `totalRentPaid` via `Decimal.js`.
   - **Beauty Spa & Gift Cards:**
     - `bookSpaAppointment`, `listSpaAppointments`, `issueGiftCard`, `listGiftCards`, `redeemGiftCard`.
     - Binds therapists directly to Master HRMS `therapistEmployeeId` with overlap guard (`HTTP 409 THERAPIST_BUSY`).
     - Enforces Gift Card expiry (`HTTP 410 GIFT_CARD_EXPIRED`) and balance (`HTTP 422 INSUFFICIENT_GIFT_CARD_BALANCE`) with exact `Decimal.js` remaining balance tracking.
   - **Coworking Space:**
     - `registerDesk`, `listDesks`, `reserveDesk`, `listDeskReservations` with same-date time-slot overlap guard (`HTTP 409 DESK_UNAVAILABLE`).
   - **Unified 7C KPI Overview:** `getHospitalityOverview`.
   - **Persistence:** Per-tenant Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_hospitality_property"`) + injectable `InMemoryHospitalityPropertyStore`.

2. **`server/src/services/verticals/fleet-logistics-legal.service.ts`** *(created)*
   - Exports `FleetLogisticsLegalService`, `FleetLogisticsLegalError`, `PrismaFleetOpsLegalStore`, `InMemoryFleetOpsLegalStore`, and `FLEET_OPS_LEGAL_SETTING_GROUP` (`"vertical_fleet_ops_legal"`).
   - **Fleet & Garage Workshop:**
     - `registerDriver`, `listDrivers`, `decryptDriverLicense`, `registerVehicle`, `listVehicles`, `createTripBooking`, `listTripBookings`, `recordLogbookEntry`, `listLogbookEntries`, `getVehicleTcoReport`, `createGarageWorkOrder`, `listGarageWorkOrders`.
     - Binds drivers to Master HRMS `employeeId` and encrypts driver `licenseNumber` at rest via `CredentialVaultService` (`verticals:fleet:driver_license`).
     - Hard compliance dispatch lockout (`HTTP 422 COMPLIANCE_EXPIRED`) when `driver.licenseExpiresAt`, `vehicle.insuranceExpiresAt`, or `vehicle.fitnessExpiresAt` is expired relative to `now` or `tripDate`; generates sequential `BK-YYYY-XXXX` bookings and exact `Decimal.js` `remainingPayment`.
     - Enforces odometer monotonicity (`endOdometer >= startOdometer` and `startOdometer >= vehicle.currentOdometer`, HTTP `400 INVALID_ODOMETER`), updates `vehicle.currentOdometer`, and computes exact `Decimal.js` `totalCost` & `costPerKm` in `getVehicleTcoReport`.
   - **Logistics / Courier & Freight:**
     - `createShipment`, `listShipments`, `appendShipmentTrackingEvent`.
     - Computes volumetric weight `(L * W * H) / 5000`, chargeable weight `max(actual, volumetric)`, `Decimal.js` `freightCharge`, and sequential `AWB-YYYY-XXXX` waybills.
     - Enforces monotonic tracking progression (`booked` -> `picked_up` -> `in_transit` -> `out_for_delivery` -> `delivered`, blocking regression or post-delivery events with HTTP `409 INVALID_STATE_TRANSITION`).
   - **Construction Management:**
     - `createJobSite`, `listJobSites`, `addBoqItem`, `logSiteProgress` anchored to HRMS `siteManagerEmployeeId`, with `Decimal.js` BOQ `lineTotal`, `totalBoqCost`, `remainingBudget`, and `budgetUtilizationPercent`.
   - **Legal Case Management:**
     - `openLegalCase`, `listLegalCases`, `logBillableTime`, `listLegalTimeEntries`.
     - Enforces party conflict-of-interest checks across open tenant cases (`HTTP 409 CONFLICT_OF_INTEREST`) and generates sequential `CASE-YYYY-XXXX` dockets.
     - Calculates exact `Decimal.js` `fee = hours * hourlyRate` and guards client trust retainer deductions (`HTTP 422 INSUFFICIENT_TRUST_BALANCE` without mutating balance on failure).
   - **Unified 7D KPI Overview:** `getFleetOpsOverview`.
   - **Persistence:** Per-tenant Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_fleet_ops_legal"`) + injectable `InMemoryFleetOpsLegalStore`.

3. **`server/src/routes/verticals-operations.routes.ts`** *(created)*
   - Exports `verticalsOperationsRouter` guarded globally by `requireAuth` and `resolveTenantContext`.
   - Exposes all 7C routes (`/hospitality/overview`, `/hospitality/rooms`, `/hospitality/coupons`, `/hospitality/reservations`, `/hospitality/reservations/:id/check-in`, `/hospitality/reservations/:id/check-out`, `/hospitality/rooms/:id/inspect`, `/property/units`, `/property/leases`, `/property/rent-payments`, `/property/maintenance-tickets`, `/spa/appointments`, `/spa/gift-cards`, `/spa/gift-cards/redeem`, `/coworking/desks`, `/coworking/reservations`) and all 7D routes (`/fleet/overview`, `/fleet/drivers`, `/fleet/vehicles`, `/fleet/bookings`, `/fleet/logbooks`, `/fleet/vehicles/:id/tco`, `/fleet/work-orders`, `/logistics/shipments`, `/logistics/shipments/:id/events`, `/construction/sites`, `/construction/boq`, `/construction/progress`, `/legal/cases`, `/legal/time-entries`).

4. **`server/src/services/__tests__/vertical-hospitality-fleet.test.ts`** *(created)*
   - **17** deterministic Vitest unit and Express HTTP integration tests verifying all 7C & 7D business invariants, Decimal.js financial math, Vault AAD encryption, Prisma `Setting` persistence, cross-tenant isolation, and HTTP status codes (`401`, `409`, `410`, `422`).

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/vertical-hospitality-fleet.test.ts` | **PASS — 1 test file, 17 / 17 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Hotel PMS prevents date-range overbooking (`HTTP 409 ROOM_UNAVAILABLE`), encrypts guest ID via `CredentialVaultService`, computes `Decimal.js` nightly + facility + coupon + tax pricing, and transitions rooms `occupied` -> `dirty` on checkout -> `available` on inspect
- [x] Property leases enforce overlap guard (`HTTP 409 UNIT_ALREADY_LEASED`), Beauty Spa binds therapists to Master HRMS employees (`HTTP 409 THERAPIST_BUSY`) with Gift Card balance/expiry guards (`422 INSUFFICIENT_GIFT_CARD_BALANCE` / `410 GIFT_CARD_EXPIRED`), and Coworking enforces desk slot overlap (`409 DESK_UNAVAILABLE`)
- [x] Fleet & Garage enforces hard compliance dispatch lockouts (`HTTP 422 COMPLIANCE_EXPIRED`) on expired driver license / vehicle insurance / vehicle fitness, enforces odometer monotonicity (`400 INVALID_ODOMETER`), and computes exact `Decimal.js` TCO per km
- [x] Courier/Freight tracks `AWB-YYYY-XXXX` waybills with volumetric vs actual chargeable weight pricing, Construction computes `Decimal.js` BOQ utilization, and Legal Case Management enforces party conflict-of-interest checks (`HTTP 409 CONFLICT_OF_INTEREST`) and client trust retainer guards (`HTTP 422 INSUFFICIENT_TRUST_BALANCE`)
- [x] `verticals-operations.routes.ts` enforces `requireAuth` and `resolveTenantContext` across all 7C & 7D routes and passes Express HTTP integration tests without modifying `server/src/index.ts`
