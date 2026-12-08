import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { CredentialVaultError } from "../services/security/credential-vault.service";
import {
  HospitalityPropertyError,
  HospitalityPropertyService,
} from "../services/verticals/hospitality-property.service";
import {
  FleetLogisticsLegalError,
  FleetLogisticsLegalService,
} from "../services/verticals/fleet-logistics-legal.service";

/**
 * MASTERHRMS — Unified Tier-1 Industrial Verticals Operations Router (7C & 7D)
 *
 * Mounted in Wave 2 at `/api/verticals/operations` and `/api/v1/verticals/operations`.
 * Strictly guarded by `requireAuth` + `resolveTenantContext` for fail-closed
 * multi-tenant isolation across Hospitality/Property/Spa/Coworking (7C) and
 * Fleet/Garage/Logistics/Construction/Legal (7D).
 */
export const verticalsOperationsRouter = Router();

verticalsOperationsRouter.use(requireAuth, resolveTenantContext);

function extractTenantId(req: AuthRequest, res: Response): string | null {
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

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof HospitalityPropertyError || err instanceof FleetLogisticsLegalError) {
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
  console.error("[VerticalsOperationsRoutes Error]:", err);
  return res.status(500).json({
    error: fallbackMessage,
    code: "INTERNAL_ERROR",
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// 7C — HOSPITALITY PMS, PROPERTY LEASES, BEAUTY SPA & GIFT CARDS, COWORKING
// ═════════════════════════════════════════════════════════════════════════════

verticalsOperationsRouter.get("/hospitality/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const overview = await HospitalityPropertyService.getHospitalityOverview(tenantId);
    return res.status(200).json({ success: true, data: overview, ...overview });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load hospitality overview.");
  }
});

verticalsOperationsRouter.get("/hospitality/rooms", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const rooms = await HospitalityPropertyService.listRooms(tenantId);
    return res.status(200).json({ success: true, rooms, total: rooms.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list hotel rooms.");
  }
});

verticalsOperationsRouter.post("/hospitality/rooms", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const room = await HospitalityPropertyService.registerRoom(tenantId, req.body || {});
    return res.status(201).json({ success: true, room, data: room });
  } catch (err) {
    return handleRouteError(res, err, "Failed to register hotel room.");
  }
});

verticalsOperationsRouter.get("/hospitality/coupons", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const coupons = await HospitalityPropertyService.listCoupons(tenantId);
    return res.status(200).json({ success: true, coupons, total: coupons.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list hotel coupons.");
  }
});

verticalsOperationsRouter.post("/hospitality/coupons", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const coupon = await HospitalityPropertyService.createCoupon(tenantId, req.body || {});
    return res.status(201).json({ success: true, coupon, data: coupon });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create hotel coupon.");
  }
});

verticalsOperationsRouter.get(
  "/hospitality/reservations",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const reservations = await HospitalityPropertyService.listReservations(tenantId);
      return res.status(200).json({ success: true, reservations, total: reservations.length });
    } catch (err) {
      return handleRouteError(res, err, "Failed to list hotel reservations.");
    }
  }
);

verticalsOperationsRouter.post(
  "/hospitality/reservations",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const reservation = await HospitalityPropertyService.bookRoom(tenantId, req.body || {});
      return res.status(201).json({ success: true, reservation, data: reservation });
    } catch (err) {
      return handleRouteError(res, err, "Failed to create hotel reservation.");
    }
  }
);

verticalsOperationsRouter.post(
  "/hospitality/reservations/:id/check-in",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const result = await HospitalityPropertyService.checkInReservation(tenantId, req.params.id);
      return res.status(200).json({ success: true, ...result, data: result });
    } catch (err) {
      return handleRouteError(res, err, "Failed to check in hotel reservation.");
    }
  }
);

verticalsOperationsRouter.post(
  "/hospitality/reservations/:id/check-out",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const result = await HospitalityPropertyService.checkOutReservation(tenantId, req.params.id);
      return res.status(200).json({ success: true, ...result, data: result });
    } catch (err) {
      return handleRouteError(res, err, "Failed to check out hotel reservation.");
    }
  }
);

verticalsOperationsRouter.post(
  "/hospitality/rooms/:id/inspect",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const inspectorEmployeeId =
        req.body?.inspectorEmployeeId || req.user?.userId || req.user?.id || null;
      const room = await HospitalityPropertyService.markRoomInspected(tenantId, req.params.id, {
        inspectorEmployeeId,
      });
      return res.status(200).json({ success: true, room, data: room });
    } catch (err) {
      return handleRouteError(res, err, "Failed to mark hotel room as inspected.");
    }
  }
);

// ─── Property & Lease ────────────────────────────────────────────────────────

verticalsOperationsRouter.get("/property/units", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const units = await HospitalityPropertyService.listPropertyUnits(tenantId);
    return res.status(200).json({ success: true, units, total: units.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list property units.");
  }
});

verticalsOperationsRouter.post("/property/units", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const unit = await HospitalityPropertyService.registerPropertyUnit(tenantId, req.body || {});
    return res.status(201).json({ success: true, unit, data: unit });
  } catch (err) {
    return handleRouteError(res, err, "Failed to register property unit.");
  }
});

verticalsOperationsRouter.get("/property/leases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const leases = await HospitalityPropertyService.listLeases(tenantId);
    return res.status(200).json({ success: true, leases, total: leases.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list property leases.");
  }
});

verticalsOperationsRouter.post("/property/leases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const lease = await HospitalityPropertyService.createLease(tenantId, req.body || {});
    return res.status(201).json({ success: true, lease, data: lease });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create property lease.");
  }
});

verticalsOperationsRouter.get(
  "/property/rent-payments",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const leaseId = typeof req.query.leaseId === "string" ? req.query.leaseId : undefined;
      const payments = await HospitalityPropertyService.listRentPayments(tenantId, leaseId);
      return res.status(200).json({ success: true, payments, total: payments.length });
    } catch (err) {
      return handleRouteError(res, err, "Failed to list rent payments.");
    }
  }
);

verticalsOperationsRouter.post(
  "/property/rent-payments",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const result = await HospitalityPropertyService.recordRentPayment(tenantId, req.body || {});
      return res.status(201).json({ success: true, ...result, data: result });
    } catch (err) {
      return handleRouteError(res, err, "Failed to record rent payment.");
    }
  }
);

verticalsOperationsRouter.get(
  "/property/maintenance-tickets",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const tickets = await HospitalityPropertyService.listMaintenanceTickets(tenantId);
      return res.status(200).json({ success: true, tickets, total: tickets.length });
    } catch (err) {
      return handleRouteError(res, err, "Failed to list property maintenance tickets.");
    }
  }
);

verticalsOperationsRouter.post(
  "/property/maintenance-tickets",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const ticket = await HospitalityPropertyService.createMaintenanceTicket(
        tenantId,
        req.body || {}
      );
      return res.status(201).json({ success: true, ticket, data: ticket });
    } catch (err) {
      return handleRouteError(res, err, "Failed to create maintenance ticket.");
    }
  }
);

// ─── Beauty Spa & Gift Cards ─────────────────────────────────────────────────

verticalsOperationsRouter.get("/spa/appointments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const appointments = await HospitalityPropertyService.listSpaAppointments(tenantId);
    return res.status(200).json({ success: true, appointments, total: appointments.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list spa appointments.");
  }
});

verticalsOperationsRouter.post("/spa/appointments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const appointment = await HospitalityPropertyService.bookSpaAppointment(
      tenantId,
      req.body || {}
    );
    return res.status(201).json({ success: true, appointment, data: appointment });
  } catch (err) {
    return handleRouteError(res, err, "Failed to book spa appointment.");
  }
});

verticalsOperationsRouter.get("/spa/gift-cards", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const giftCards = await HospitalityPropertyService.listGiftCards(tenantId);
    return res.status(200).json({ success: true, giftCards, total: giftCards.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list spa gift cards.");
  }
});

verticalsOperationsRouter.post("/spa/gift-cards", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const giftCard = await HospitalityPropertyService.issueGiftCard(tenantId, req.body || {});
    return res.status(201).json({ success: true, giftCard, data: giftCard });
  } catch (err) {
    return handleRouteError(res, err, "Failed to issue spa gift card.");
  }
});

verticalsOperationsRouter.post(
  "/spa/gift-cards/redeem",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const result = await HospitalityPropertyService.redeemGiftCard(tenantId, req.body || {});
      return res.status(200).json({ success: true, ...result, data: result });
    } catch (err) {
      return handleRouteError(res, err, "Failed to redeem spa gift card.");
    }
  }
);

// ─── Coworking Space ─────────────────────────────────────────────────────────

verticalsOperationsRouter.get("/coworking/desks", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const desks = await HospitalityPropertyService.listDesks(tenantId);
    return res.status(200).json({ success: true, desks, total: desks.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list coworking desks.");
  }
});

verticalsOperationsRouter.post("/coworking/desks", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const desk = await HospitalityPropertyService.registerDesk(tenantId, req.body || {});
    return res.status(201).json({ success: true, desk, data: desk });
  } catch (err) {
    return handleRouteError(res, err, "Failed to register coworking desk.");
  }
});

verticalsOperationsRouter.get(
  "/coworking/reservations",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const reservations = await HospitalityPropertyService.listDeskReservations(tenantId);
      return res.status(200).json({ success: true, reservations, total: reservations.length });
    } catch (err) {
      return handleRouteError(res, err, "Failed to list coworking reservations.");
    }
  }
);

verticalsOperationsRouter.post(
  "/coworking/reservations",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const reservation = await HospitalityPropertyService.reserveDesk(tenantId, req.body || {});
      return res.status(201).json({ success: true, reservation, data: reservation });
    } catch (err) {
      return handleRouteError(res, err, "Failed to reserve coworking desk.");
    }
  }
);

// ═════════════════════════════════════════════════════════════════════════════
// 7D — FLEET & GARAGE, LOGISTICS/COURIER, CONSTRUCTION & BOQ, LEGAL CASES
// ═════════════════════════════════════════════════════════════════════════════

verticalsOperationsRouter.get("/fleet/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const overview = await FleetLogisticsLegalService.getFleetOpsOverview(tenantId);
    return res.status(200).json({ success: true, data: overview, ...overview });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load fleet operations overview.");
  }
});

verticalsOperationsRouter.get("/fleet/drivers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const drivers = await FleetLogisticsLegalService.listDrivers(tenantId);
    return res.status(200).json({ success: true, drivers, total: drivers.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list fleet drivers.");
  }
});

verticalsOperationsRouter.post("/fleet/drivers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const driver = await FleetLogisticsLegalService.registerDriver(tenantId, req.body || {});
    return res.status(201).json({ success: true, driver, data: driver });
  } catch (err) {
    return handleRouteError(res, err, "Failed to register fleet driver.");
  }
});

verticalsOperationsRouter.get("/fleet/vehicles", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const vehicles = await FleetLogisticsLegalService.listVehicles(tenantId);
    return res.status(200).json({ success: true, vehicles, total: vehicles.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list fleet vehicles.");
  }
});

verticalsOperationsRouter.post("/fleet/vehicles", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const vehicle = await FleetLogisticsLegalService.registerVehicle(tenantId, req.body || {});
    return res.status(201).json({ success: true, vehicle, data: vehicle });
  } catch (err) {
    return handleRouteError(res, err, "Failed to register fleet vehicle.");
  }
});

verticalsOperationsRouter.get("/fleet/bookings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const bookings = await FleetLogisticsLegalService.listTripBookings(tenantId);
    return res.status(200).json({ success: true, bookings, total: bookings.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list fleet trip bookings.");
  }
});

verticalsOperationsRouter.post("/fleet/bookings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const booking = await FleetLogisticsLegalService.createTripBooking(tenantId, req.body || {});
    return res.status(201).json({ success: true, booking, data: booking });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create fleet trip booking.");
  }
});

verticalsOperationsRouter.get("/fleet/logbooks", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const vehicleId = typeof req.query.vehicleId === "string" ? req.query.vehicleId : undefined;
    const logbooks = await FleetLogisticsLegalService.listLogbookEntries(tenantId, vehicleId);
    return res.status(200).json({ success: true, logbooks, total: logbooks.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list fleet logbook entries.");
  }
});

verticalsOperationsRouter.post("/fleet/logbooks", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const logbook = await FleetLogisticsLegalService.recordLogbookEntry(tenantId, req.body || {});
    return res.status(201).json({ success: true, logbook, data: logbook });
  } catch (err) {
    return handleRouteError(res, err, "Failed to record fleet logbook entry.");
  }
});

verticalsOperationsRouter.get(
  "/fleet/vehicles/:id/tco",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const report = await FleetLogisticsLegalService.getVehicleTcoReport(tenantId, req.params.id);
      return res.status(200).json({ success: true, report, data: report });
    } catch (err) {
      return handleRouteError(res, err, "Failed to compute vehicle TCO report.");
    }
  }
);

verticalsOperationsRouter.get("/fleet/work-orders", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const workOrders = await FleetLogisticsLegalService.listGarageWorkOrders(tenantId);
    return res.status(200).json({ success: true, workOrders, total: workOrders.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list garage work orders.");
  }
});

verticalsOperationsRouter.post("/fleet/work-orders", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const workOrder = await FleetLogisticsLegalService.createGarageWorkOrder(
      tenantId,
      req.body || {}
    );
    return res.status(201).json({ success: true, workOrder, data: workOrder });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create garage work order.");
  }
});

// ─── Logistics / Courier & Freight ───────────────────────────────────────────

verticalsOperationsRouter.get("/logistics/shipments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const shipments = await FleetLogisticsLegalService.listShipments(tenantId);
    return res.status(200).json({ success: true, shipments, total: shipments.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list logistics shipments.");
  }
});

verticalsOperationsRouter.post("/logistics/shipments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const shipment = await FleetLogisticsLegalService.createShipment(tenantId, req.body || {});
    return res.status(201).json({ success: true, shipment, data: shipment });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create logistics shipment.");
  }
});

verticalsOperationsRouter.post(
  "/logistics/shipments/:id/events",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const shipment = await FleetLogisticsLegalService.appendShipmentTrackingEvent(
        tenantId,
        req.params.id,
        req.body || {}
      );
      return res.status(200).json({ success: true, shipment, data: shipment });
    } catch (err) {
      return handleRouteError(res, err, "Failed to append shipment tracking event.");
    }
  }
);

// ─── Construction Management ─────────────────────────────────────────────────

verticalsOperationsRouter.get("/construction/sites", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const sites = await FleetLogisticsLegalService.listJobSites(tenantId);
    return res.status(200).json({ success: true, sites, total: sites.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list construction job sites.");
  }
});

verticalsOperationsRouter.post("/construction/sites", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const site = await FleetLogisticsLegalService.createJobSite(tenantId, req.body || {});
    return res.status(201).json({ success: true, site, data: site });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create construction job site.");
  }
});

verticalsOperationsRouter.post("/construction/boq", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const result = await FleetLogisticsLegalService.addBoqItem(tenantId, req.body || {});
    return res.status(201).json({ success: true, ...result, data: result });
  } catch (err) {
    return handleRouteError(res, err, "Failed to add BOQ line item.");
  }
});

verticalsOperationsRouter.post(
  "/construction/progress",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = extractTenantId(req, res);
      if (!tenantId) return;
      const result = await FleetLogisticsLegalService.logSiteProgress(tenantId, req.body || {});
      return res.status(201).json({ success: true, ...result, data: result });
    } catch (err) {
      return handleRouteError(res, err, "Failed to log construction site progress.");
    }
  }
);

// ─── Legal Case Management ───────────────────────────────────────────────────

verticalsOperationsRouter.get("/legal/cases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const cases = await FleetLogisticsLegalService.listLegalCases(tenantId);
    return res.status(200).json({ success: true, cases, total: cases.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list legal cases.");
  }
});

verticalsOperationsRouter.post("/legal/cases", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const legalCase = await FleetLogisticsLegalService.openLegalCase(tenantId, req.body || {});
    return res.status(201).json({ success: true, case: legalCase, legalCase, data: legalCase });
  } catch (err) {
    return handleRouteError(res, err, "Failed to open legal case.");
  }
});

verticalsOperationsRouter.get("/legal/time-entries", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const caseId = typeof req.query.caseId === "string" ? req.query.caseId : undefined;
    const timeEntries = await FleetLogisticsLegalService.listLegalTimeEntries(tenantId, caseId);
    return res.status(200).json({ success: true, timeEntries, total: timeEntries.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list legal time entries.");
  }
});

verticalsOperationsRouter.post("/legal/time-entries", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = extractTenantId(req, res);
    if (!tenantId) return;
    const result = await FleetLogisticsLegalService.logBillableTime(tenantId, req.body || {});
    return res.status(201).json({ success: true, ...result, data: result });
  } catch (err) {
    return handleRouteError(res, err, "Failed to log legal billable time.");
  }
});
