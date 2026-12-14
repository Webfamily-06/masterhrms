"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verticalsOperationsRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const credential_vault_service_1 = require("../services/security/credential-vault.service");
const hospitality_property_service_1 = require("../services/verticals/hospitality-property.service");
const fleet_logistics_legal_service_1 = require("../services/verticals/fleet-logistics-legal.service");
/**
 * MASTERHRMS — Unified Tier-1 Industrial Verticals Operations Router (7C & 7D)
 *
 * Mounted in Wave 2 at `/api/verticals/operations` and `/api/v1/verticals/operations`.
 * Strictly guarded by `requireAuth` + `resolveTenantContext` for fail-closed
 * multi-tenant isolation across Hospitality/Property/Spa/Coworking (7C) and
 * Fleet/Garage/Logistics/Construction/Legal (7D).
 */
exports.verticalsOperationsRouter = (0, express_1.Router)();
exports.verticalsOperationsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function extractTenantId(req, res) {
    const tenantId = req.user?.tenantId || req.tenantId || null;
    if (!tenantId || tenantId === "default") {
        res.status(403).json({
            error: "Forbidden: Valid authenticated tenant context is required.",
            code: "MISSING_TENANT_CONTEXT",
        });
        return null;
    }
    return tenantId;
}
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof hospitality_property_service_1.HospitalityPropertyError || err instanceof fleet_logistics_legal_service_1.FleetLogisticsLegalError) {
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
    console.error("[VerticalsOperationsRoutes Error]:", err);
    return res.status(500).json({
        error: fallbackMessage,
        code: "INTERNAL_ERROR",
    });
}
// ═════════════════════════════════════════════════════════════════════════════
// 7C — HOSPITALITY PMS, PROPERTY LEASES, BEAUTY SPA & GIFT CARDS, COWORKING
// ═════════════════════════════════════════════════════════════════════════════
exports.verticalsOperationsRouter.get("/hospitality/overview", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const overview = await hospitality_property_service_1.HospitalityPropertyService.getHospitalityOverview(tenantId);
        return res.status(200).json({ success: true, data: overview, ...overview });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load hospitality overview.");
    }
});
exports.verticalsOperationsRouter.get("/hospitality/rooms", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const rooms = await hospitality_property_service_1.HospitalityPropertyService.listRooms(tenantId);
        return res.status(200).json({ success: true, rooms, total: rooms.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list hotel rooms.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/rooms", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const room = await hospitality_property_service_1.HospitalityPropertyService.registerRoom(tenantId, req.body || {});
        return res.status(201).json({ success: true, room, data: room });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register hotel room.");
    }
});
exports.verticalsOperationsRouter.get("/hospitality/coupons", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const coupons = await hospitality_property_service_1.HospitalityPropertyService.listCoupons(tenantId);
        return res.status(200).json({ success: true, coupons, total: coupons.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list hotel coupons.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/coupons", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const coupon = await hospitality_property_service_1.HospitalityPropertyService.createCoupon(tenantId, req.body || {});
        return res.status(201).json({ success: true, coupon, data: coupon });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create hotel coupon.");
    }
});
exports.verticalsOperationsRouter.get("/hospitality/reservations", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const reservations = await hospitality_property_service_1.HospitalityPropertyService.listReservations(tenantId);
        return res.status(200).json({ success: true, reservations, total: reservations.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list hotel reservations.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/reservations", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const reservation = await hospitality_property_service_1.HospitalityPropertyService.bookRoom(tenantId, req.body || {});
        return res.status(201).json({ success: true, reservation, data: reservation });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create hotel reservation.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/reservations/:id/check-in", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await hospitality_property_service_1.HospitalityPropertyService.checkInReservation(tenantId, req.params.id);
        return res.status(200).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to check in hotel reservation.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/reservations/:id/check-out", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await hospitality_property_service_1.HospitalityPropertyService.checkOutReservation(tenantId, req.params.id);
        return res.status(200).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to check out hotel reservation.");
    }
});
exports.verticalsOperationsRouter.post("/hospitality/rooms/:id/inspect", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const inspectorEmployeeId = req.body?.inspectorEmployeeId || req.user?.userId || req.user?.id || null;
        const room = await hospitality_property_service_1.HospitalityPropertyService.markRoomInspected(tenantId, req.params.id, {
            inspectorEmployeeId,
        });
        return res.status(200).json({ success: true, room, data: room });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to mark hotel room as inspected.");
    }
});
// ─── Property & Lease ────────────────────────────────────────────────────────
exports.verticalsOperationsRouter.get("/property/units", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const units = await hospitality_property_service_1.HospitalityPropertyService.listPropertyUnits(tenantId);
        return res.status(200).json({ success: true, units, total: units.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list property units.");
    }
});
exports.verticalsOperationsRouter.post("/property/units", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const unit = await hospitality_property_service_1.HospitalityPropertyService.registerPropertyUnit(tenantId, req.body || {});
        return res.status(201).json({ success: true, unit, data: unit });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register property unit.");
    }
});
exports.verticalsOperationsRouter.get("/property/leases", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const leases = await hospitality_property_service_1.HospitalityPropertyService.listLeases(tenantId);
        return res.status(200).json({ success: true, leases, total: leases.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list property leases.");
    }
});
exports.verticalsOperationsRouter.post("/property/leases", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const lease = await hospitality_property_service_1.HospitalityPropertyService.createLease(tenantId, req.body || {});
        return res.status(201).json({ success: true, lease, data: lease });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create property lease.");
    }
});
exports.verticalsOperationsRouter.get("/property/rent-payments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const leaseId = typeof req.query.leaseId === "string" ? req.query.leaseId : undefined;
        const payments = await hospitality_property_service_1.HospitalityPropertyService.listRentPayments(tenantId, leaseId);
        return res.status(200).json({ success: true, payments, total: payments.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list rent payments.");
    }
});
exports.verticalsOperationsRouter.post("/property/rent-payments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await hospitality_property_service_1.HospitalityPropertyService.recordRentPayment(tenantId, req.body || {});
        return res.status(201).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to record rent payment.");
    }
});
exports.verticalsOperationsRouter.get("/property/maintenance-tickets", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const tickets = await hospitality_property_service_1.HospitalityPropertyService.listMaintenanceTickets(tenantId);
        return res.status(200).json({ success: true, tickets, total: tickets.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list property maintenance tickets.");
    }
});
exports.verticalsOperationsRouter.post("/property/maintenance-tickets", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const ticket = await hospitality_property_service_1.HospitalityPropertyService.createMaintenanceTicket(tenantId, req.body || {});
        return res.status(201).json({ success: true, ticket, data: ticket });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create maintenance ticket.");
    }
});
// ─── Beauty Spa & Gift Cards ─────────────────────────────────────────────────
exports.verticalsOperationsRouter.get("/spa/appointments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const appointments = await hospitality_property_service_1.HospitalityPropertyService.listSpaAppointments(tenantId);
        return res.status(200).json({ success: true, appointments, total: appointments.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list spa appointments.");
    }
});
exports.verticalsOperationsRouter.post("/spa/appointments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const appointment = await hospitality_property_service_1.HospitalityPropertyService.bookSpaAppointment(tenantId, req.body || {});
        return res.status(201).json({ success: true, appointment, data: appointment });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to book spa appointment.");
    }
});
exports.verticalsOperationsRouter.get("/spa/gift-cards", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const giftCards = await hospitality_property_service_1.HospitalityPropertyService.listGiftCards(tenantId);
        return res.status(200).json({ success: true, giftCards, total: giftCards.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list spa gift cards.");
    }
});
exports.verticalsOperationsRouter.post("/spa/gift-cards", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const giftCard = await hospitality_property_service_1.HospitalityPropertyService.issueGiftCard(tenantId, req.body || {});
        return res.status(201).json({ success: true, giftCard, data: giftCard });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to issue spa gift card.");
    }
});
exports.verticalsOperationsRouter.post("/spa/gift-cards/redeem", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await hospitality_property_service_1.HospitalityPropertyService.redeemGiftCard(tenantId, req.body || {});
        return res.status(200).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to redeem spa gift card.");
    }
});
// ─── Coworking Space ─────────────────────────────────────────────────────────
exports.verticalsOperationsRouter.get("/coworking/desks", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const desks = await hospitality_property_service_1.HospitalityPropertyService.listDesks(tenantId);
        return res.status(200).json({ success: true, desks, total: desks.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list coworking desks.");
    }
});
exports.verticalsOperationsRouter.post("/coworking/desks", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const desk = await hospitality_property_service_1.HospitalityPropertyService.registerDesk(tenantId, req.body || {});
        return res.status(201).json({ success: true, desk, data: desk });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register coworking desk.");
    }
});
exports.verticalsOperationsRouter.get("/coworking/reservations", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const reservations = await hospitality_property_service_1.HospitalityPropertyService.listDeskReservations(tenantId);
        return res.status(200).json({ success: true, reservations, total: reservations.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list coworking reservations.");
    }
});
exports.verticalsOperationsRouter.post("/coworking/reservations", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const reservation = await hospitality_property_service_1.HospitalityPropertyService.reserveDesk(tenantId, req.body || {});
        return res.status(201).json({ success: true, reservation, data: reservation });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to reserve coworking desk.");
    }
});
// ═════════════════════════════════════════════════════════════════════════════
// 7D — FLEET & GARAGE, LOGISTICS/COURIER, CONSTRUCTION & BOQ, LEGAL CASES
// ═════════════════════════════════════════════════════════════════════════════
exports.verticalsOperationsRouter.get("/fleet/overview", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const overview = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.getFleetOpsOverview(tenantId);
        return res.status(200).json({ success: true, data: overview, ...overview });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load fleet operations overview.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/drivers", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const drivers = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listDrivers(tenantId);
        return res.status(200).json({ success: true, drivers, total: drivers.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list fleet drivers.");
    }
});
exports.verticalsOperationsRouter.post("/fleet/drivers", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const driver = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerDriver(tenantId, req.body || {});
        return res.status(201).json({ success: true, driver, data: driver });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register fleet driver.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/vehicles", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const vehicles = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listVehicles(tenantId);
        return res.status(200).json({ success: true, vehicles, total: vehicles.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list fleet vehicles.");
    }
});
exports.verticalsOperationsRouter.post("/fleet/vehicles", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const vehicle = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerVehicle(tenantId, req.body || {});
        return res.status(201).json({ success: true, vehicle, data: vehicle });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register fleet vehicle.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/bookings", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const bookings = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listTripBookings(tenantId);
        return res.status(200).json({ success: true, bookings, total: bookings.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list fleet trip bookings.");
    }
});
exports.verticalsOperationsRouter.post("/fleet/bookings", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const booking = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createTripBooking(tenantId, req.body || {});
        return res.status(201).json({ success: true, booking, data: booking });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create fleet trip booking.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/logbooks", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const vehicleId = typeof req.query.vehicleId === "string" ? req.query.vehicleId : undefined;
        const logbooks = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLogbookEntries(tenantId, vehicleId);
        return res.status(200).json({ success: true, logbooks, total: logbooks.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list fleet logbook entries.");
    }
});
exports.verticalsOperationsRouter.post("/fleet/logbooks", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const logbook = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.recordLogbookEntry(tenantId, req.body || {});
        return res.status(201).json({ success: true, logbook, data: logbook });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to record fleet logbook entry.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/vehicles/:id/tco", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const report = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.getVehicleTcoReport(tenantId, req.params.id);
        return res.status(200).json({ success: true, report, data: report });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to compute vehicle TCO report.");
    }
});
exports.verticalsOperationsRouter.get("/fleet/work-orders", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const workOrders = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listGarageWorkOrders(tenantId);
        return res.status(200).json({ success: true, workOrders, total: workOrders.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list garage work orders.");
    }
});
exports.verticalsOperationsRouter.post("/fleet/work-orders", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const workOrder = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createGarageWorkOrder(tenantId, req.body || {});
        return res.status(201).json({ success: true, workOrder, data: workOrder });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create garage work order.");
    }
});
// ─── Logistics / Courier & Freight ───────────────────────────────────────────
exports.verticalsOperationsRouter.get("/logistics/shipments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const shipments = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listShipments(tenantId);
        return res.status(200).json({ success: true, shipments, total: shipments.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list logistics shipments.");
    }
});
exports.verticalsOperationsRouter.post("/logistics/shipments", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const shipment = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createShipment(tenantId, req.body || {});
        return res.status(201).json({ success: true, shipment, data: shipment });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create logistics shipment.");
    }
});
exports.verticalsOperationsRouter.post("/logistics/shipments/:id/events", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const shipment = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent(tenantId, req.params.id, req.body || {});
        return res.status(200).json({ success: true, shipment, data: shipment });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to append shipment tracking event.");
    }
});
// ─── Construction Management ─────────────────────────────────────────────────
exports.verticalsOperationsRouter.get("/construction/sites", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const sites = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listJobSites(tenantId);
        return res.status(200).json({ success: true, sites, total: sites.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list construction job sites.");
    }
});
exports.verticalsOperationsRouter.post("/construction/sites", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const site = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createJobSite(tenantId, req.body || {});
        return res.status(201).json({ success: true, site, data: site });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to create construction job site.");
    }
});
exports.verticalsOperationsRouter.post("/construction/boq", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.addBoqItem(tenantId, req.body || {});
        return res.status(201).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to add BOQ line item.");
    }
});
exports.verticalsOperationsRouter.post("/construction/progress", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.logSiteProgress(tenantId, req.body || {});
        return res.status(201).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to log construction site progress.");
    }
});
// ─── Legal Case Management ───────────────────────────────────────────────────
exports.verticalsOperationsRouter.get("/legal/cases", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const cases = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLegalCases(tenantId);
        return res.status(200).json({ success: true, cases, total: cases.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list legal cases.");
    }
});
exports.verticalsOperationsRouter.post("/legal/cases", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const legalCase = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase(tenantId, req.body || {});
        return res.status(201).json({ success: true, case: legalCase, legalCase, data: legalCase });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to open legal case.");
    }
});
exports.verticalsOperationsRouter.get("/legal/time-entries", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const caseId = typeof req.query.caseId === "string" ? req.query.caseId : undefined;
        const timeEntries = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLegalTimeEntries(tenantId, caseId);
        return res.status(200).json({ success: true, timeEntries, total: timeEntries.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list legal time entries.");
    }
});
exports.verticalsOperationsRouter.post("/legal/time-entries", async (req, res) => {
    try {
        const tenantId = extractTenantId(req, res);
        if (!tenantId)
            return;
        const result = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.logBillableTime(tenantId, req.body || {});
        return res.status(201).json({ success: true, ...result, data: result });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to log legal billable time.");
    }
});
