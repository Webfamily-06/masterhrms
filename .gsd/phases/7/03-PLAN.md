---
phase: 7
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/src/services/verticals/hospitality-property.service.ts
  - server/src/services/verticals/fleet-logistics-legal.service.ts
  - server/src/routes/verticals-operations.routes.ts
  - server/src/services/__tests__/vertical-hospitality-fleet.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Hotel PMS prevents date-range overbooking on physical rooms (HTTP 409 ROOM_UNAVAILABLE), computes Decimal.js nightly + facility + coupon + tax pricing, and auto-marks rooms dirty on checkout for housekeeping"
    - "Property leases track rent/deposits, Beauty Spa binds therapists to Master HRMS employees with Gift Card balance guards (422 INSUFFICIENT_GIFT_CARD_BALANCE / 410 GIFT_CARD_EXPIRED), and Coworking enforces desk slot availability"
    - "Fleet & Garage enforces hard compliance dispatch lockouts (HTTP 422 COMPLIANCE_EXPIRED) when driver license or vehicle insurance/fitness is expired, validates odometer monotonicity, and computes TCO per kilometer with Decimal.js"
    - "Courier/Freight tracks AWB waybills with volumetric weight pricing, Construction tracks job sites/BOQ/progress, and Legal Case Management enforces party conflict-of-interest checks (HTTP 409 CONFLICT_OF_INTEREST) and client trust retainer guards (HTTP 422 INSUFFICIENT_TRUST_BALANCE)"
  artifacts:
    - "server/src/services/verticals/hospitality-property.service.ts exists and exports HospitalityPropertyService"
    - "server/src/services/verticals/fleet-logistics-legal.service.ts exists and exports FleetLogisticsLegalService"
    - "server/src/routes/verticals-operations.routes.ts exists and exports verticalsOperationsRouter"
    - "server/src/services/__tests__/vertical-hospitality-fleet.test.ts passes under vitest"
  key_links:
    - "Both services use Decimal from decimal.js and CredentialVaultService from ../security/credential-vault.service"
    - "verticals-operations.routes.ts enforces requireAuth and resolveTenantContext across all 7C & 7D routes"
---

# Plan 7.3: 7C Hospitality/Property/Spa/Coworking & 7D Fleet/Logistics/Construction/Legal Vertical Engines

<objective>
Consolidate WorkDo's remaining Tier-1 Industrial Verticals (`Hotel Room Management`, `Property Management`, `Beauty Spa + Gift Cards`, `Coworking Space`, `Fleet`, `Garage Workshop`, `Vehicle Booking`, `Courier`, `Freight Management`, `Construction Management`, `Legal Case Management`) into two clean, Decimal.js-precise, HRMS-anchored vertical engines and one unified operations router.

Purpose: Complete the entire Phase 7C & 7D backend with hard operational safety invariants (hotel overbooking prevention + housekeeping transitions, gift card balance guards, fleet license/insurance dispatch lockouts, odometer TCO/km, legal conflict-of-interest checks, and client trust balance protection).
Output: `HospitalityPropertyService`, `FleetLogisticsLegalService`, `verticals-operations.routes.ts`, and passing Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- docs/workdo-dash-saas-research/addons/industrial-solutions/hotel-room-management-dash-saas-add-on/Addon_Name.md
- docs/workdo-dash-saas-research/addons/industrial-solutions/fleet-dash-saas-add-on/Addon_Name.md
- server/src/services/security/credential-vault.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build HospitalityPropertyService (7C: Hotel PMS, Property Leases, Beauty Spa & Gift Cards, Coworking) and FleetLogisticsLegalService (7D: Fleet/Garage, Courier/Freight, Construction, Legal)</name>
  <files>server/src/services/verticals/hospitality-property.service.ts, server/src/services/verticals/fleet-logistics-legal.service.ts, server/src/services/__tests__/vertical-hospitality-fleet.test.ts</files>
  <action>
    1. Create `server/src/services/verticals/hospitality-property.service.ts` (`Decimal.js` + `CredentialVaultService`):
       - **Hotel PMS**: `registerRoom(tenantId, { roomNumber, roomType, nightlyRate, maxGuests, taxRatePercent })`, `createCoupon(tenantId, { code, discountType: "percentage" | "fixed", value, maxUses, expiresAt })`, `bookRoom(tenantId, { roomId, guestName, guestEmail, guestIdNumber?, checkInDate, checkOutDate, facilityAddonCost?, couponCode? })` (encrypts `guestIdNumber` via Vault, checks date-range overlap & `out_of_order` status -> HTTP `409 ROOM_UNAVAILABLE`, validates coupon active/usage/expiry, computes `Decimal.js` nights * rate + addons - discount + tax), `checkInReservation`, `checkOutReservation` (transitions physical room to `"dirty"`), `markRoomInspected` (`"dirty"` -> `"available"`).
       - **Property & Lease**: `registerPropertyUnit`, `createLease(tenantId, { unitId, tenantName, monthlyRent, securityDeposit, startDate, endDate })` (blocks overlapping active lease with HTTP `409 UNIT_ALREADY_LEASED`), `recordRentPayment`, `createMaintenanceTicket`.
       - **Beauty Spa & Gift Cards**: `bookSpaAppointment(tenantId, { therapistEmployeeId, clientName, serviceName, startIso, durationMinutes, price })` (blocks therapist overlap HTTP `409 THERAPIST_BUSY`), `issueGiftCard(tenantId, { recipientName, initialBalance, expiresAt })`, `redeemGiftCard(tenantId, { code, amount })` (HTTP `410 GIFT_CARD_EXPIRED` or `422 INSUFFICIENT_GIFT_CARD_BALANCE`, exact `Decimal.js` remaining balance).
       - **Coworking Space**: `registerDesk`, `reserveDesk(tenantId, { deskId, memberName, dateYmd, startTime, endTime, creditsRequired })` (HTTP `409 DESK_UNAVAILABLE` on slot overlap).
       - Persist per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_hospitality_property"`) + injectable `InMemoryHospitalityPropertyStore`.
    2. Create `server/src/services/verticals/fleet-logistics-legal.service.ts` (`Decimal.js`):
       - **Fleet & Garage**:
         - `registerDriver(tenantId, { employeeId, name, licenseNumber, licenseExpiresAt })`, `registerVehicle(tenantId, { plateNumber, vehicleType, fuelType, currentOdometer, insuranceExpiresAt, fitnessExpiresAt })`.
         - `createTripBooking(tenantId, { driverId, vehicleId, customerName, origin, destination, totalPrice, advancePaid, tripDate })`: checks `driver.licenseExpiresAt`, `vehicle.insuranceExpiresAt`, and `vehicle.fitnessExpiresAt` against `tripDate`/now — throws HTTP `422 COMPLIANCE_EXPIRED` if ANY document is expired; generates `BK-YYYY-XXXX` and computes `Decimal.js` `remainingPayment`.
         - `recordLogbookEntry(tenantId, { vehicleId, driverId, startOdometer, endOdometer, fuelCost, maintenanceCost, otherExpense })`: enforces `endOdometer >= startOdometer` (HTTP 400 otherwise), updates vehicle odometer, and `getVehicleTcoReport(tenantId, vehicleId)` calculates exact `Decimal.js` total cost & `costPerKm`.
         - `createGarageWorkOrder(tenantId, { vehicleId, mechanicEmployeeId?, description, estimatedCost, priority })`.
       - **Logistics / Courier & Freight**:
         - `createShipment(tenantId, { senderName, receiverName, originCity, destinationCity, actualWeightKg, lengthCm, widthCm, heightCm, ratePerKg })`: computes volumetric weight `(L * W * H) / 5000`, chargeable weight `max(actual, volumetric)`, `Decimal.js` freight charge, generates `AWB-YYYY-XXXX`.
         - `appendShipmentTrackingEvent(tenantId, shipmentId, { status, location, note? })` (`booked` -> `picked_up` -> `in_transit` -> `out_for_delivery` -> `delivered`).
       - **Construction Management**:
         - `createJobSite(tenantId, { name, siteManagerEmployeeId, contractBudget, startDate })`, `addBoqItem(tenantId, { siteId, description, unit, quantity, unitRate })` (`Decimal.js` line total + site budget utilization), `logSiteProgress(tenantId, { siteId, percentComplete, safetyPassed, notes })`.
       - **Legal Case Management**:
         - `openLegalCase(tenantId, { title, clientName, opposingParty, leadAttorneyEmployeeId, hourlyRate, initialTrustDeposit })`: checks existing open cases for party conflict-of-interest (e.g., new `opposingParty` matches an active `clientName` or vice versa -> throws HTTP `409 CONFLICT_OF_INTEREST`), generates `CASE-YYYY-XXXX`.
         - `logBillableTime(tenantId, { caseId, attorneyEmployeeId, hours, description, deductFromTrust?: boolean })`: calculates `Decimal.js` `fee = hours * hourlyRate`; if `deductFromTrust` and `trustBalance < fee`, throws HTTP `422 INSUFFICIENT_TRUST_BALANCE`.
       - Persist per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_fleet_ops_legal"`) + injectable `InMemoryFleetOpsLegalStore`.
    3. Create `server/src/services/__tests__/vertical-hospitality-fleet.test.ts` verifying ALL critical invariants across both services (hotel overbooking 409 + coupon + housekeeping dirty/available, property lease 409, spa gift card 422/410, coworking slot 409, fleet license/insurance/fitness lockout 422 + TCO/km, courier volumetric pricing + tracking, construction BOQ math, legal conflict-of-interest 409 + trust balance 422, and cross-tenant isolation).
    AVOID: Floating-point arithmetic on pricing, gift cards, TCO, or legal trust accounts.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-hospitality-fleet.test.ts && npm run typecheck:server</verify>
  <done>All 7C & 7D unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Build verticals-operations.routes.ts and add Express HTTP integration tests</name>
  <files>server/src/routes/verticals-operations.routes.ts, server/src/services/__tests__/vertical-hospitality-fleet.test.ts</files>
  <action>
    1. Create `server/src/routes/verticals-operations.routes.ts` guarded by `requireAuth, resolveTenantContext`:
       - **7C Overview & Routes**:
         - `GET /hospitality/overview`, `GET /hospitality/rooms`, `POST /hospitality/rooms`, `POST /hospitality/coupons`, `GET /hospitality/reservations`, `POST /hospitality/reservations`, `POST /hospitality/reservations/:id/check-in`, `POST /hospitality/reservations/:id/check-out`, `POST /hospitality/rooms/:id/inspect`
         - `GET /property/units`, `POST /property/units`, `GET /property/leases`, `POST /property/leases`
         - `GET /spa/appointments`, `POST /spa/appointments`, `GET /spa/gift-cards`, `POST /spa/gift-cards`, `POST /spa/gift-cards/redeem`
         - `GET /coworking/desks`, `POST /coworking/desks`, `POST /coworking/reservations`
       - **7D Overview & Routes**:
         - `GET /fleet/overview`, `GET /fleet/drivers`, `POST /fleet/drivers`, `GET /fleet/vehicles`, `POST /fleet/vehicles`, `GET /fleet/bookings`, `POST /fleet/bookings`, `POST /fleet/logbooks`, `GET /fleet/vehicles/:id/tco`, `GET /fleet/work-orders`, `POST /fleet/work-orders`
         - `GET /logistics/shipments`, `POST /logistics/shipments`, `POST /logistics/shipments/:id/events`
         - `GET /construction/sites`, `POST /construction/sites`, `POST /construction/boq`, `POST /construction/progress`
         - `GET /legal/cases`, `POST /legal/cases`, `POST /legal/time-entries`
    2. Add Express HTTP integration tests to `server/src/services/__tests__/vertical-hospitality-fleet.test.ts` verifying 401 unauthenticated rejection, 409 hotel overbooking, 422 fleet compliance lockout, 409 legal conflict-of-interest, and 422 trust balance guard.
    AVOID: Modifying `server/src/index.ts` in Wave 1 (mounting is owned by Wave 2 Plan 7.4).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-hospitality-fleet.test.ts && npm run typecheck:server</verify>
  <done>All 7C & 7D service & Express router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/vertical-hospitality-fleet.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Hotel overbooking, gift cards, fleet compliance lockouts, courier volumetric weight, BOQ, and legal conflict/trust invariants all verified
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
