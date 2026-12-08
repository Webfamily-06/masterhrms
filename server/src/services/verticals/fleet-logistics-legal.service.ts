import crypto from "crypto";
import Decimal from "decimal.js";
import { prisma as proxiedPrisma, rawPrisma } from "../../prisma";
import { CredentialVaultService } from "../security/credential-vault.service";

/**
 * MASTERHRMS — 7D Fleet, Garage, Logistics, Construction & Legal Vertical Engine
 *
 * Consolidates WorkDo's Tier-1 Industrial Operations & Legal vertical add-ons
 * (`Fleet`, `Garage Workshop`, `Vehicle Booking`, `Courier`, `Freight Management`,
 * `Construction Management`, `Legal Case Management`) into one Decimal.js-precise,
 * multi-tenant-isolated, HRMS-anchored engine:
 *  - Fleet & Garage: HRMS-bound drivers (Vault-encrypted driver license numbers),
 *    vehicle registry, hard compliance dispatch lockouts (HTTP 422 `COMPLIANCE_EXPIRED`)
 *    when driver license, vehicle insurance, or vehicle fitness is expired, monotonic
 *    odometer logbooks, exact Decimal.js TCO per kilometer, and garage work orders.
 *  - Logistics / Courier & Freight: volumetric `(L * W * H) / 5000` vs actual
 *    chargeable weight pricing (`Decimal.js`), sequential `AWB-YYYY-XXXX` waybills,
 *    and monotonic milestone tracking (`booked` -> `picked_up` -> `in_transit` ->
 *    `out_for_delivery` -> `delivered`).
 *  - Construction Management: HRMS-anchored job sites, Decimal.js BOQ line items
 *    and budget utilization calculations, plus daily progress & safety logs.
 *  - Legal Case Management: automated party conflict-of-interest checks across
 *    open cases (HTTP 409 `CONFLICT_OF_INTEREST`), `CASE-YYYY-XXXX` dockets,
 *    and Decimal.js billable time with client trust retainer balance guards
 *    (HTTP 422 `INSUFFICIENT_TRUST_BALANCE`).
 */

export const FLEET_OPS_LEGAL_SETTING_GROUP = "vertical_fleet_ops_legal";

const KEY_FLEET_DRIVERS = "vfol_fleet_drivers";
const KEY_FLEET_VEHICLES = "vfol_fleet_vehicles";
const KEY_FLEET_BOOKINGS = "vfol_fleet_bookings";
const KEY_FLEET_LOGBOOKS = "vfol_fleet_logbooks";
const KEY_GARAGE_WORK_ORDERS = "vfol_garage_work_orders";
const KEY_LOGISTICS_SHIPMENTS = "vfol_logistics_shipments";
const KEY_CONSTRUCTION_SITES = "vfol_construction_sites";
const KEY_CONSTRUCTION_BOQ = "vfol_construction_boq";
const KEY_CONSTRUCTION_PROGRESS = "vfol_construction_progress";
const KEY_LEGAL_CASES = "vfol_legal_cases";
const KEY_LEGAL_TIME_ENTRIES = "vfol_legal_time_entries";

const DRIVER_LICENSE_VAULT_NAMESPACE = "verticals:fleet:driver_license";

const SHIPMENT_STATUS_ORDER = [
  "booked",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUS_ORDER)[number];

function getDb(): any {
  return (rawPrisma || proxiedPrisma) as any;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type FleetLogisticsLegalErrorCode =
  | "INVALID_TENANT"
  | "INVALID_INPUT"
  | "INVALID_ODOMETER"
  | "DRIVER_NOT_FOUND"
  | "DRIVER_DUPLICATE"
  | "VEHICLE_NOT_FOUND"
  | "VEHICLE_DUPLICATE"
  | "COMPLIANCE_EXPIRED"
  | "SHIPMENT_NOT_FOUND"
  | "INVALID_STATE_TRANSITION"
  | "SITE_NOT_FOUND"
  | "CASE_NOT_FOUND"
  | "CONFLICT_OF_INTEREST"
  | "INSUFFICIENT_TRUST_BALANCE";

export class FleetLogisticsLegalError extends Error {
  public readonly code: FleetLogisticsLegalErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: FleetLogisticsLegalErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "FleetLogisticsLegalError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, FleetLogisticsLegalError.prototype);
  }
}

// ─── Domain Models ───────────────────────────────────────────────────────────

export type DriverType = "staff" | "contractor";
export type VehicleStatus = "active" | "maintenance" | "retired" | "out_of_service";
export type GaragePriority = "low" | "medium" | "high" | "critical";
export type GarageWorkOrderStatus = "open" | "in_progress" | "completed" | "cancelled";

export interface StoredFleetDriver {
  id: string;
  driverCode: string;
  tenantId: string;
  employeeId: string;
  name: string;
  driverType: DriverType;
  phone: string | null;
  /** AES-256-GCM CredentialVaultService envelope; plaintext license is NEVER persisted. */
  licenseEncryptedEnvelope: string;
  licenseNumberMasked: string;
  licenseExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeFleetDriver extends Omit<StoredFleetDriver, "licenseEncryptedEnvelope"> {
  hasEncryptedLicense: true;
}

export interface RegisterDriverInput {
  employeeId: string;
  name: string;
  licenseNumber: string;
  licenseExpiresAt: string;
  driverType?: DriverType;
  phone?: string | null;
}

export interface FleetVehicle {
  id: string;
  tenantId: string;
  plateNumber: string;
  vehicleType: string;
  fuelType: string;
  makeModel: string | null;
  currentOdometer: number;
  insuranceExpiresAt: string;
  fitnessExpiresAt: string;
  status: VehicleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterVehicleInput {
  plateNumber: string;
  vehicleType: string;
  fuelType: string;
  currentOdometer: number | string;
  insuranceExpiresAt: string;
  fitnessExpiresAt: string;
  makeModel?: string | null;
  status?: VehicleStatus;
}

export interface FleetTripBooking {
  id: string;
  bookingCode: string;
  tenantId: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  plateNumber: string;
  customerName: string;
  origin: string;
  destination: string;
  tripDate: string;
  totalPrice: number;
  advancePaid: number;
  remainingPayment: number;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

export interface CreateTripBookingInput {
  driverId: string;
  vehicleId: string;
  customerName: string;
  origin: string;
  destination: string;
  totalPrice: number | string;
  advancePaid?: number | string;
  tripDate: string;
  nowIso?: string;
}

export interface FleetLogbookEntry {
  id: string;
  tenantId: string;
  vehicleId: string;
  driverId: string;
  startOdometer: number;
  endOdometer: number;
  distanceKm: number;
  fuelCost: number;
  maintenanceCost: number;
  otherExpense: number;
  totalEntryCost: number;
  tripDate: string;
  notes: string | null;
  createdAt: string;
}

export interface RecordLogbookEntryInput {
  vehicleId: string;
  driverId: string;
  startOdometer: number | string;
  endOdometer: number | string;
  fuelCost?: number | string;
  maintenanceCost?: number | string;
  otherExpense?: number | string;
  tripDate?: string;
  notes?: string | null;
}

export interface VehicleTcoReport {
  vehicleId: string;
  plateNumber: string;
  currentOdometer: number;
  logbookEntriesCount: number;
  totalDistanceKm: number;
  totalFuelCost: number;
  totalMaintenanceCost: number;
  totalOtherExpense: number;
  totalCost: number;
  costPerKm: number;
  garageWorkOrdersCount: number;
  garageEstimatedCost: number;
}

export interface GarageWorkOrder {
  id: string;
  workOrderCode: string;
  tenantId: string;
  vehicleId: string;
  plateNumber: string;
  mechanicEmployeeId: string | null;
  description: string;
  estimatedCost: number;
  priority: GaragePriority;
  status: GarageWorkOrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGarageWorkOrderInput {
  vehicleId: string;
  mechanicEmployeeId?: string | null;
  description: string;
  estimatedCost: number | string;
  priority?: GaragePriority;
}

export interface ShipmentTrackingEvent {
  id: string;
  status: ShipmentStatus;
  location: string;
  note: string | null;
  timestamp: string;
}

export interface LogisticsShipment {
  id: string;
  waybillNumber: string;
  tenantId: string;
  senderName: string;
  receiverName: string;
  originCity: string;
  destinationCity: string;
  actualWeightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  ratePerKg: number;
  freightCharge: number;
  status: ShipmentStatus;
  currentLocation: string;
  deliveredAt: string | null;
  events: ShipmentTrackingEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateShipmentInput {
  senderName: string;
  receiverName: string;
  originCity: string;
  destinationCity: string;
  actualWeightKg: number | string;
  lengthCm: number | string;
  widthCm: number | string;
  heightCm: number | string;
  ratePerKg: number | string;
}

export interface AppendShipmentEventInput {
  status: ShipmentStatus;
  location: string;
  note?: string | null;
}

export interface ConstructionJobSite {
  id: string;
  siteCode: string;
  tenantId: string;
  name: string;
  siteManagerEmployeeId: string;
  location: string | null;
  contractBudget: number;
  startDate: string;
  totalBoqCost: number;
  remainingBudget: number;
  budgetUtilizationPercent: number;
  latestPercentComplete: number;
  lastSafetyPassed: boolean | null;
  status: "active" | "completed" | "on_hold";
  createdAt: string;
  updatedAt: string;
}

export interface CreateJobSiteInput {
  name: string;
  siteManagerEmployeeId: string;
  contractBudget: number | string;
  startDate: string;
  location?: string | null;
}

export interface ConstructionBoqItem {
  id: string;
  tenantId: string;
  siteId: string;
  description: string;
  unit: string;
  quantity: number;
  unitRate: number;
  lineTotal: number;
  createdAt: string;
}

export interface AddBoqItemInput {
  siteId: string;
  description: string;
  unit: string;
  quantity: number | string;
  unitRate: number | string;
}

export interface ConstructionProgressLog {
  id: string;
  tenantId: string;
  siteId: string;
  percentComplete: number;
  safetyPassed: boolean;
  notes: string;
  inspectorEmployeeId: string | null;
  loggedAt: string;
}

export interface LogSiteProgressInput {
  siteId: string;
  percentComplete: number | string;
  safetyPassed: boolean;
  notes: string;
  inspectorEmployeeId?: string | null;
}

export interface ConstructionJobSiteWithDetails extends ConstructionJobSite {
  boqItems: ConstructionBoqItem[];
  progressLogs: ConstructionProgressLog[];
}

export interface LegalCase {
  id: string;
  caseNumber: string;
  tenantId: string;
  title: string;
  clientName: string;
  opposingParty: string;
  leadAttorneyEmployeeId: string;
  hourlyRate: number;
  initialTrustDeposit: number;
  trustBalance: number;
  totalBilledHours: number;
  totalBilledAmount: number;
  status: "open" | "closed";
  createdAt: string;
  updatedAt: string;
}

export interface OpenLegalCaseInput {
  title: string;
  clientName: string;
  opposingParty: string;
  leadAttorneyEmployeeId: string;
  hourlyRate: number | string;
  initialTrustDeposit?: number | string;
}

export interface LegalTimeEntry {
  id: string;
  tenantId: string;
  caseId: string;
  caseNumber: string;
  attorneyEmployeeId: string;
  hours: number;
  hourlyRate: number;
  fee: number;
  description: string;
  deductedFromTrust: boolean;
  trustBalanceAfter: number;
  loggedAt: string;
}

export interface LogBillableTimeInput {
  caseId: string;
  attorneyEmployeeId: string;
  hours: number | string;
  description: string;
  deductFromTrust?: boolean;
}

export interface FleetOpsLegalOverview {
  fleet: {
    totalDrivers: number;
    expiredLicenseDrivers: number;
    totalVehicles: number;
    nonCompliantVehicles: number;
    totalBookings: number;
    totalBookingRevenue: number;
    openWorkOrders: number;
  };
  logistics: {
    totalShipments: number;
    inTransitShipments: number;
    deliveredShipments: number;
    totalFreightRevenue: number;
  };
  construction: {
    totalSites: number;
    totalContractBudget: number;
    totalBoqAllocated: number;
    averageUtilizationPercent: number;
  };
  legal: {
    totalCases: number;
    openCases: number;
    totalTrustBalance: number;
    totalBilledAmount: number;
  };
}

// ─── Persistence Store Interface (Prisma Setting + Injectable In-Memory) ─────

export interface FleetOpsLegalStore {
  loadDrivers(tenantId: string): Promise<StoredFleetDriver[]>;
  saveDrivers(tenantId: string, items: StoredFleetDriver[]): Promise<void>;

  loadVehicles(tenantId: string): Promise<FleetVehicle[]>;
  saveVehicles(tenantId: string, items: FleetVehicle[]): Promise<void>;

  loadBookings(tenantId: string): Promise<FleetTripBooking[]>;
  saveBookings(tenantId: string, items: FleetTripBooking[]): Promise<void>;

  loadLogbooks(tenantId: string): Promise<FleetLogbookEntry[]>;
  saveLogbooks(tenantId: string, items: FleetLogbookEntry[]): Promise<void>;

  loadWorkOrders(tenantId: string): Promise<GarageWorkOrder[]>;
  saveWorkOrders(tenantId: string, items: GarageWorkOrder[]): Promise<void>;

  loadShipments(tenantId: string): Promise<LogisticsShipment[]>;
  saveShipments(tenantId: string, items: LogisticsShipment[]): Promise<void>;

  loadJobSites(tenantId: string): Promise<ConstructionJobSite[]>;
  saveJobSites(tenantId: string, items: ConstructionJobSite[]): Promise<void>;

  loadBoqItems(tenantId: string): Promise<ConstructionBoqItem[]>;
  saveBoqItems(tenantId: string, items: ConstructionBoqItem[]): Promise<void>;

  loadProgressLogs(tenantId: string): Promise<ConstructionProgressLog[]>;
  saveProgressLogs(tenantId: string, items: ConstructionProgressLog[]): Promise<void>;

  loadLegalCases(tenantId: string): Promise<LegalCase[]>;
  saveLegalCases(tenantId: string, items: LegalCase[]): Promise<void>;

  loadLegalTimeEntries(tenantId: string): Promise<LegalTimeEntry[]>;
  saveLegalTimeEntries(tenantId: string, items: LegalTimeEntry[]): Promise<void>;
}

export class PrismaFleetOpsLegalStore implements FleetOpsLegalStore {
  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb();
    if (!db?.setting) return deepClone(fallback);

    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: FLEET_OPS_LEGAL_SETTING_GROUP,
        key,
      },
    });

    if (!row?.valueJson || typeof row.valueJson !== "object") {
      return deepClone(fallback);
    }
    const payload = row.valueJson as any;
    if (payload.data !== undefined) {
      return deepClone(payload.data as T);
    }
    return deepClone(fallback);
  }

  private async writeSetting<T>(tenantId: string, key: string, data: T): Promise<void> {
    const db = getDb();
    if (!db?.setting) return;

    const valueJson = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      data: deepClone(data),
    };

    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: FLEET_OPS_LEGAL_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
        },
        update: {
          group: FLEET_OPS_LEGAL_SETTING_GROUP,
          valueJson: valueJson as any,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: FLEET_OPS_LEGAL_SETTING_GROUP,
        key,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: valueJson as any,
          version: { increment: 1 },
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: FLEET_OPS_LEGAL_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
        },
      });
    }
  }

  loadDrivers(tenantId: string): Promise<StoredFleetDriver[]> {
    return this.readSetting<StoredFleetDriver[]>(tenantId, KEY_FLEET_DRIVERS, []);
  }
  saveDrivers(tenantId: string, items: StoredFleetDriver[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_FLEET_DRIVERS, items);
  }

  loadVehicles(tenantId: string): Promise<FleetVehicle[]> {
    return this.readSetting<FleetVehicle[]>(tenantId, KEY_FLEET_VEHICLES, []);
  }
  saveVehicles(tenantId: string, items: FleetVehicle[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_FLEET_VEHICLES, items);
  }

  loadBookings(tenantId: string): Promise<FleetTripBooking[]> {
    return this.readSetting<FleetTripBooking[]>(tenantId, KEY_FLEET_BOOKINGS, []);
  }
  saveBookings(tenantId: string, items: FleetTripBooking[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_FLEET_BOOKINGS, items);
  }

  loadLogbooks(tenantId: string): Promise<FleetLogbookEntry[]> {
    return this.readSetting<FleetLogbookEntry[]>(tenantId, KEY_FLEET_LOGBOOKS, []);
  }
  saveLogbooks(tenantId: string, items: FleetLogbookEntry[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_FLEET_LOGBOOKS, items);
  }

  loadWorkOrders(tenantId: string): Promise<GarageWorkOrder[]> {
    return this.readSetting<GarageWorkOrder[]>(tenantId, KEY_GARAGE_WORK_ORDERS, []);
  }
  saveWorkOrders(tenantId: string, items: GarageWorkOrder[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_GARAGE_WORK_ORDERS, items);
  }

  loadShipments(tenantId: string): Promise<LogisticsShipment[]> {
    return this.readSetting<LogisticsShipment[]>(tenantId, KEY_LOGISTICS_SHIPMENTS, []);
  }
  saveShipments(tenantId: string, items: LogisticsShipment[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_LOGISTICS_SHIPMENTS, items);
  }

  loadJobSites(tenantId: string): Promise<ConstructionJobSite[]> {
    return this.readSetting<ConstructionJobSite[]>(tenantId, KEY_CONSTRUCTION_SITES, []);
  }
  saveJobSites(tenantId: string, items: ConstructionJobSite[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_CONSTRUCTION_SITES, items);
  }

  loadBoqItems(tenantId: string): Promise<ConstructionBoqItem[]> {
    return this.readSetting<ConstructionBoqItem[]>(tenantId, KEY_CONSTRUCTION_BOQ, []);
  }
  saveBoqItems(tenantId: string, items: ConstructionBoqItem[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_CONSTRUCTION_BOQ, items);
  }

  loadProgressLogs(tenantId: string): Promise<ConstructionProgressLog[]> {
    return this.readSetting<ConstructionProgressLog[]>(tenantId, KEY_CONSTRUCTION_PROGRESS, []);
  }
  saveProgressLogs(tenantId: string, items: ConstructionProgressLog[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_CONSTRUCTION_PROGRESS, items);
  }

  loadLegalCases(tenantId: string): Promise<LegalCase[]> {
    return this.readSetting<LegalCase[]>(tenantId, KEY_LEGAL_CASES, []);
  }
  saveLegalCases(tenantId: string, items: LegalCase[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_LEGAL_CASES, items);
  }

  loadLegalTimeEntries(tenantId: string): Promise<LegalTimeEntry[]> {
    return this.readSetting<LegalTimeEntry[]>(tenantId, KEY_LEGAL_TIME_ENTRIES, []);
  }
  saveLegalTimeEntries(tenantId: string, items: LegalTimeEntry[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_LEGAL_TIME_ENTRIES, items);
  }
}

export class InMemoryFleetOpsLegalStore implements FleetOpsLegalStore {
  private readonly buckets = new Map<string, unknown>();

  private read<T>(tenantId: string, key: string, fallback: T): T {
    const entry = this.buckets.get(`${tenantId}::${key}`);
    return entry !== undefined ? deepClone(entry as T) : deepClone(fallback);
  }

  private write<T>(tenantId: string, key: string, data: T): void {
    this.buckets.set(`${tenantId}::${key}`, deepClone(data));
  }

  async loadDrivers(tenantId: string): Promise<StoredFleetDriver[]> {
    return this.read(tenantId, KEY_FLEET_DRIVERS, []);
  }
  async saveDrivers(tenantId: string, items: StoredFleetDriver[]): Promise<void> {
    this.write(tenantId, KEY_FLEET_DRIVERS, items);
  }

  async loadVehicles(tenantId: string): Promise<FleetVehicle[]> {
    return this.read(tenantId, KEY_FLEET_VEHICLES, []);
  }
  async saveVehicles(tenantId: string, items: FleetVehicle[]): Promise<void> {
    this.write(tenantId, KEY_FLEET_VEHICLES, items);
  }

  async loadBookings(tenantId: string): Promise<FleetTripBooking[]> {
    return this.read(tenantId, KEY_FLEET_BOOKINGS, []);
  }
  async saveBookings(tenantId: string, items: FleetTripBooking[]): Promise<void> {
    this.write(tenantId, KEY_FLEET_BOOKINGS, items);
  }

  async loadLogbooks(tenantId: string): Promise<FleetLogbookEntry[]> {
    return this.read(tenantId, KEY_FLEET_LOGBOOKS, []);
  }
  async saveLogbooks(tenantId: string, items: FleetLogbookEntry[]): Promise<void> {
    this.write(tenantId, KEY_FLEET_LOGBOOKS, items);
  }

  async loadWorkOrders(tenantId: string): Promise<GarageWorkOrder[]> {
    return this.read(tenantId, KEY_GARAGE_WORK_ORDERS, []);
  }
  async saveWorkOrders(tenantId: string, items: GarageWorkOrder[]): Promise<void> {
    this.write(tenantId, KEY_GARAGE_WORK_ORDERS, items);
  }

  async loadShipments(tenantId: string): Promise<LogisticsShipment[]> {
    return this.read(tenantId, KEY_LOGISTICS_SHIPMENTS, []);
  }
  async saveShipments(tenantId: string, items: LogisticsShipment[]): Promise<void> {
    this.write(tenantId, KEY_LOGISTICS_SHIPMENTS, items);
  }

  async loadJobSites(tenantId: string): Promise<ConstructionJobSite[]> {
    return this.read(tenantId, KEY_CONSTRUCTION_SITES, []);
  }
  async saveJobSites(tenantId: string, items: ConstructionJobSite[]): Promise<void> {
    this.write(tenantId, KEY_CONSTRUCTION_SITES, items);
  }

  async loadBoqItems(tenantId: string): Promise<ConstructionBoqItem[]> {
    return this.read(tenantId, KEY_CONSTRUCTION_BOQ, []);
  }
  async saveBoqItems(tenantId: string, items: ConstructionBoqItem[]): Promise<void> {
    this.write(tenantId, KEY_CONSTRUCTION_BOQ, items);
  }

  async loadProgressLogs(tenantId: string): Promise<ConstructionProgressLog[]> {
    return this.read(tenantId, KEY_CONSTRUCTION_PROGRESS, []);
  }
  async saveProgressLogs(tenantId: string, items: ConstructionProgressLog[]): Promise<void> {
    this.write(tenantId, KEY_CONSTRUCTION_PROGRESS, items);
  }

  async loadLegalCases(tenantId: string): Promise<LegalCase[]> {
    return this.read(tenantId, KEY_LEGAL_CASES, []);
  }
  async saveLegalCases(tenantId: string, items: LegalCase[]): Promise<void> {
    this.write(tenantId, KEY_LEGAL_CASES, items);
  }

  async loadLegalTimeEntries(tenantId: string): Promise<LegalTimeEntry[]> {
    return this.read(tenantId, KEY_LEGAL_TIME_ENTRIES, []);
  }
  async saveLegalTimeEntries(tenantId: string, items: LegalTimeEntry[]): Promise<void> {
    this.write(tenantId, KEY_LEGAL_TIME_ENTRIES, items);
  }
}

// ─── Validation, Date & Decimal Helpers ──────────────────────────────────────

function validateTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new FleetLogisticsLegalError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
    throw new FleetLogisticsLegalError(
      "INVALID_TENANT",
      "Valid isolated tenantId is required and cannot contain ':' or null bytes.",
      400
    );
  }
  return clean;
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  const clean = typeof value === "string" ? value.trim() : "";
  if (!clean) {
    throw new FleetLogisticsLegalError("INVALID_INPUT", `${fieldName} is required.`, 400);
  }
  return clean;
}

function toDecimal(value: unknown, fieldName: string): Decimal {
  if (value instanceof Decimal) {
    if (!value.isFinite()) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", `${fieldName} must be a finite number.`, 400);
    }
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", `${fieldName} must be a finite number.`, 400);
    }
    return new Decimal(value);
  }
  if (typeof value === "string" && value.trim().length > 0) {
    try {
      const dec = new Decimal(value.trim());
      if (dec.isFinite()) return dec;
    } catch {
      // fall through
    }
  }
  throw new FleetLogisticsLegalError("INVALID_INPUT", `${fieldName} must be a valid number.`, 400);
}

function roundMoney(value: Decimal): number {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return rounded.isZero() ? 0 : rounded.toNumber();
}

function roundPrecision(value: Decimal, decimals: number): number {
  const rounded = value.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
  return rounded.isZero() ? 0 : rounded.toNumber();
}

function parseIsoTimestampMs(
  value: unknown,
  fieldName: string,
  dateOnlyEndOfDay = false
): { iso: string; ms: number; year: number } {
  const raw = requireNonEmptyString(value, fieldName);
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const date = dateOnlyEndOfDay
      ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      Number.isNaN(date.getTime()) ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", `${fieldName} is not a valid date.`, 400);
    }
    return { iso: date.toISOString(), ms: date.getTime(), year };
  }

  const parsedMs = Date.parse(raw);
  if (!Number.isFinite(parsedMs)) {
    throw new FleetLogisticsLegalError(
      "INVALID_INPUT",
      `${fieldName} must be a valid ISO date or timestamp.`,
      400
    );
  }
  const date = new Date(parsedMs);
  return { iso: date.toISOString(), ms: parsedMs, year: date.getUTCFullYear() };
}

function normalizePartyName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function toSafeDriver(driver: StoredFleetDriver): SafeFleetDriver {
  const { licenseEncryptedEnvelope: _hidden, ...rest } = driver;
  return {
    ...rest,
    hasEncryptedLicense: true,
  };
}

function generateSequentialCode(prefix: string, year: number, existingCount: number): string {
  const seq = String(existingCount + 1).padStart(4, "0");
  return `${prefix}-${year}-${seq}`;
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

// ─── Service Implementation ──────────────────────────────────────────────────

export class FleetLogisticsLegalService {
  private static store: FleetOpsLegalStore = new PrismaFleetOpsLegalStore();

  static setStore(store: FleetOpsLegalStore): void {
    FleetLogisticsLegalService.store = store;
  }

  static resetStore(): void {
    FleetLogisticsLegalService.store = new PrismaFleetOpsLegalStore();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. FLEET & GARAGE WORKSHOP
  // ═══════════════════════════════════════════════════════════════════════════

  static async listDrivers(tenantId: string): Promise<SafeFleetDriver[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const drivers = await FleetLogisticsLegalService.store.loadDrivers(cleanTenantId);
    return drivers.map(toSafeDriver);
  }

  static async registerDriver(
    tenantId: string,
    input: RegisterDriverInput
  ): Promise<SafeFleetDriver> {
    const cleanTenantId = validateTenantId(tenantId);
    const employeeId = requireNonEmptyString(input?.employeeId, "employeeId");
    const name = requireNonEmptyString(input?.name, "name");
    const licenseNumber = requireNonEmptyString(input?.licenseNumber, "licenseNumber");
    const { iso: licenseExpiresAt } = parseIsoTimestampMs(
      input?.licenseExpiresAt,
      "licenseExpiresAt",
      true
    );

    const driverType: DriverType = input?.driverType ?? "staff";
    if (driverType !== "staff" && driverType !== "contractor") {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "driverType must be 'staff' or 'contractor'.",
        400
      );
    }

    const drivers = await FleetLogisticsLegalService.store.loadDrivers(cleanTenantId);
    if (drivers.some((d) => d.employeeId === employeeId)) {
      throw new FleetLogisticsLegalError(
        "DRIVER_DUPLICATE",
        `Driver linked to HRMS employee '${employeeId}' is already registered.`,
        409
      );
    }

    const licenseEncryptedEnvelope = CredentialVaultService.encryptString(
      cleanTenantId,
      DRIVER_LICENSE_VAULT_NAMESPACE,
      licenseNumber
    );
    const licenseNumberMasked = CredentialVaultService.maskSecret(licenseNumber);

    const nowIso = new Date().toISOString();
    const driver: StoredFleetDriver = {
      id: generateId("drv"),
      driverCode: `DRV-${String(drivers.length + 1).padStart(4, "0")}`,
      tenantId: cleanTenantId,
      employeeId,
      name,
      driverType,
      phone: typeof input?.phone === "string" && input.phone.trim() ? input.phone.trim() : null,
      licenseEncryptedEnvelope,
      licenseNumberMasked,
      licenseExpiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    drivers.push(driver);
    await FleetLogisticsLegalService.store.saveDrivers(cleanTenantId, drivers);
    return toSafeDriver(driver);
  }

  static async decryptDriverLicense(tenantId: string, driverId: string): Promise<string> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanDriverId = requireNonEmptyString(driverId, "driverId");
    const drivers = await FleetLogisticsLegalService.store.loadDrivers(cleanTenantId);
    const driver = drivers.find((d) => d.id === cleanDriverId);
    if (!driver) {
      throw new FleetLogisticsLegalError(
        "DRIVER_NOT_FOUND",
        `Fleet driver '${cleanDriverId}' not found.`,
        404
      );
    }
    return CredentialVaultService.decryptString(
      cleanTenantId,
      DRIVER_LICENSE_VAULT_NAMESPACE,
      driver.licenseEncryptedEnvelope
    );
  }

  static async listVehicles(tenantId: string): Promise<FleetVehicle[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return FleetLogisticsLegalService.store.loadVehicles(cleanTenantId);
  }

  static async registerVehicle(
    tenantId: string,
    input: RegisterVehicleInput
  ): Promise<FleetVehicle> {
    const cleanTenantId = validateTenantId(tenantId);
    const plateNumber = requireNonEmptyString(input?.plateNumber, "plateNumber").toUpperCase();
    const vehicleType = requireNonEmptyString(input?.vehicleType, "vehicleType");
    const fuelType = requireNonEmptyString(input?.fuelType, "fuelType");
    const odometerDec = toDecimal(input?.currentOdometer, "currentOdometer");
    if (odometerDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_ODOMETER",
        "currentOdometer must be >= 0.",
        400
      );
    }

    const { iso: insuranceExpiresAt } = parseIsoTimestampMs(
      input?.insuranceExpiresAt,
      "insuranceExpiresAt",
      true
    );
    const { iso: fitnessExpiresAt } = parseIsoTimestampMs(
      input?.fitnessExpiresAt,
      "fitnessExpiresAt",
      true
    );

    const allowedStatuses: VehicleStatus[] = ["active", "maintenance", "retired", "out_of_service"];
    const status: VehicleStatus = input?.status ?? "active";
    if (!allowedStatuses.includes(status)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", `Invalid vehicle status '${status}'.`, 400);
    }

    const vehicles = await FleetLogisticsLegalService.store.loadVehicles(cleanTenantId);
    if (vehicles.some((v) => v.plateNumber === plateNumber)) {
      throw new FleetLogisticsLegalError(
        "VEHICLE_DUPLICATE",
        `Vehicle with plate '${plateNumber}' is already registered.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const vehicle: FleetVehicle = {
      id: generateId("veh"),
      tenantId: cleanTenantId,
      plateNumber,
      vehicleType,
      fuelType,
      makeModel:
        typeof input?.makeModel === "string" && input.makeModel.trim()
          ? input.makeModel.trim()
          : null,
      currentOdometer: roundPrecision(odometerDec, 2),
      insuranceExpiresAt,
      fitnessExpiresAt,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    vehicles.push(vehicle);
    await FleetLogisticsLegalService.store.saveVehicles(cleanTenantId, vehicles);
    return vehicle;
  }

  static async listTripBookings(tenantId: string): Promise<FleetTripBooking[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return FleetLogisticsLegalService.store.loadBookings(cleanTenantId);
  }

  static async createTripBooking(
    tenantId: string,
    input: CreateTripBookingInput
  ): Promise<FleetTripBooking> {
    const cleanTenantId = validateTenantId(tenantId);
    const driverId = requireNonEmptyString(input?.driverId, "driverId");
    const vehicleId = requireNonEmptyString(input?.vehicleId, "vehicleId");
    const customerName = requireNonEmptyString(input?.customerName, "customerName");
    const origin = requireNonEmptyString(input?.origin, "origin");
    const destination = requireNonEmptyString(input?.destination, "destination");

    const totalPriceDec = toDecimal(input?.totalPrice, "totalPrice");
    const advancePaidDec =
      input?.advancePaid !== undefined && input.advancePaid !== null
        ? toDecimal(input.advancePaid, "advancePaid")
        : new Decimal(0);

    if (totalPriceDec.lt(0) || advancePaidDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "totalPrice and advancePaid must be non-negative.",
        400
      );
    }
    if (advancePaidDec.gt(totalPriceDec)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "advancePaid cannot exceed totalPrice.",
        400
      );
    }

    const tripParsed = parseIsoTimestampMs(input?.tripDate, "tripDate", false);
    const nowMs = input?.nowIso ? parseIsoTimestampMs(input.nowIso, "nowIso").ms : Date.now();
    const complianceCheckMs = Math.max(nowMs, tripParsed.ms);

    const [drivers, vehicles, bookings] = await Promise.all([
      FleetLogisticsLegalService.store.loadDrivers(cleanTenantId),
      FleetLogisticsLegalService.store.loadVehicles(cleanTenantId),
      FleetLogisticsLegalService.store.loadBookings(cleanTenantId),
    ]);

    const driver = drivers.find((d) => d.id === driverId);
    if (!driver) {
      throw new FleetLogisticsLegalError("DRIVER_NOT_FOUND", `Driver '${driverId}' not found.`, 404);
    }

    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      throw new FleetLogisticsLegalError("VEHICLE_NOT_FOUND", `Vehicle '${vehicleId}' not found.`, 404);
    }

    // Hard Compliance Dispatch Lockout Guard (License + Insurance + Fitness)
    const violations: Array<{ document: string; expiresAt: string; reason: string }> = [];
    const licenseExpMs = Date.parse(driver.licenseExpiresAt);
    const insuranceExpMs = Date.parse(vehicle.insuranceExpiresAt);
    const fitnessExpMs = Date.parse(vehicle.fitnessExpiresAt);

    if (!Number.isFinite(licenseExpMs) || licenseExpMs < complianceCheckMs) {
      violations.push({
        document: "driver_license",
        expiresAt: driver.licenseExpiresAt,
        reason: `Driver '${driver.name}' license expired on ${driver.licenseExpiresAt}.`,
      });
    }
    if (!Number.isFinite(insuranceExpMs) || insuranceExpMs < complianceCheckMs) {
      violations.push({
        document: "vehicle_insurance",
        expiresAt: vehicle.insuranceExpiresAt,
        reason: `Vehicle '${vehicle.plateNumber}' insurance expired on ${vehicle.insuranceExpiresAt}.`,
      });
    }
    if (!Number.isFinite(fitnessExpMs) || fitnessExpMs < complianceCheckMs) {
      violations.push({
        document: "vehicle_fitness",
        expiresAt: vehicle.fitnessExpiresAt,
        reason: `Vehicle '${vehicle.plateNumber}' fitness certificate expired on ${vehicle.fitnessExpiresAt}.`,
      });
    }

    if (violations.length > 0) {
      throw new FleetLogisticsLegalError(
        "COMPLIANCE_EXPIRED",
        `Dispatch locked out: ${violations.map((v) => v.reason).join(" ")}`,
        422,
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          violations,
        }
      );
    }

    const remainingPaymentDec = totalPriceDec
      .minus(advancePaidDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const nowIso = new Date(nowMs).toISOString();
    const booking: FleetTripBooking = {
      id: generateId("fbk"),
      bookingCode: generateSequentialCode("BK", tripParsed.year, bookings.length),
      tenantId: cleanTenantId,
      driverId: driver.id,
      driverName: driver.name,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      customerName,
      origin,
      destination,
      tripDate: tripParsed.iso,
      totalPrice: roundMoney(totalPriceDec),
      advancePaid: roundMoney(advancePaidDec),
      remainingPayment: roundMoney(remainingPaymentDec),
      status: "scheduled",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    bookings.push(booking);
    await FleetLogisticsLegalService.store.saveBookings(cleanTenantId, bookings);
    return booking;
  }

  static async listLogbookEntries(
    tenantId: string,
    vehicleId?: string
  ): Promise<FleetLogbookEntry[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const entries = await FleetLogisticsLegalService.store.loadLogbooks(cleanTenantId);
    return vehicleId ? entries.filter((e) => e.vehicleId === vehicleId) : entries;
  }

  static async recordLogbookEntry(
    tenantId: string,
    input: RecordLogbookEntryInput
  ): Promise<FleetLogbookEntry> {
    const cleanTenantId = validateTenantId(tenantId);
    const vehicleId = requireNonEmptyString(input?.vehicleId, "vehicleId");
    const driverId = requireNonEmptyString(input?.driverId, "driverId");

    const startOdoDec = toDecimal(input?.startOdometer, "startOdometer");
    const endOdoDec = toDecimal(input?.endOdometer, "endOdometer");
    const fuelCostDec =
      input?.fuelCost !== undefined && input.fuelCost !== null
        ? toDecimal(input.fuelCost, "fuelCost")
        : new Decimal(0);
    const maintCostDec =
      input?.maintenanceCost !== undefined && input.maintenanceCost !== null
        ? toDecimal(input.maintenanceCost, "maintenanceCost")
        : new Decimal(0);
    const otherCostDec =
      input?.otherExpense !== undefined && input.otherExpense !== null
        ? toDecimal(input.otherExpense, "otherExpense")
        : new Decimal(0);

    if (startOdoDec.lt(0) || endOdoDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_ODOMETER",
        "Odometer readings must be non-negative.",
        400
      );
    }
    if (endOdoDec.lt(startOdoDec)) {
      throw new FleetLogisticsLegalError(
        "INVALID_ODOMETER",
        `endOdometer (${endOdoDec.toString()}) cannot be less than startOdometer (${startOdoDec.toString()}).`,
        400
      );
    }
    if (fuelCostDec.lt(0) || maintCostDec.lt(0) || otherCostDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "fuelCost, maintenanceCost, and otherExpense must be non-negative.",
        400
      );
    }

    const [vehicles, drivers, logbooks] = await Promise.all([
      FleetLogisticsLegalService.store.loadVehicles(cleanTenantId),
      FleetLogisticsLegalService.store.loadDrivers(cleanTenantId),
      FleetLogisticsLegalService.store.loadLogbooks(cleanTenantId),
    ]);

    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      throw new FleetLogisticsLegalError("VEHICLE_NOT_FOUND", `Vehicle '${vehicleId}' not found.`, 404);
    }
    const driver = drivers.find((d) => d.id === driverId);
    if (!driver) {
      throw new FleetLogisticsLegalError("DRIVER_NOT_FOUND", `Driver '${driverId}' not found.`, 404);
    }

    // Strict odometer monotonicity: startOdometer cannot regress below vehicle's recorded currentOdometer
    const vehicleOdoDec = new Decimal(vehicle.currentOdometer);
    if (startOdoDec.lt(vehicleOdoDec)) {
      throw new FleetLogisticsLegalError(
        "INVALID_ODOMETER",
        `startOdometer (${startOdoDec.toString()}) cannot be lower than vehicle '${vehicle.plateNumber}' current odometer (${vehicleOdoDec.toString()}).`,
        400,
        {
          currentOdometer: vehicle.currentOdometer,
          submittedStartOdometer: roundPrecision(startOdoDec, 2),
        }
      );
    }

    const distanceDec = endOdoDec.minus(startOdoDec);
    const totalEntryCostDec = fuelCostDec.plus(maintCostDec).plus(otherCostDec);

    const nowIso = new Date().toISOString();
    const tripDate = input?.tripDate
      ? parseIsoTimestampMs(input.tripDate, "tripDate").iso
      : nowIso;

    const entry: FleetLogbookEntry = {
      id: generateId("log"),
      tenantId: cleanTenantId,
      vehicleId: vehicle.id,
      driverId: driver.id,
      startOdometer: roundPrecision(startOdoDec, 2),
      endOdometer: roundPrecision(endOdoDec, 2),
      distanceKm: roundPrecision(distanceDec, 2),
      fuelCost: roundMoney(fuelCostDec),
      maintenanceCost: roundMoney(maintCostDec),
      otherExpense: roundMoney(otherCostDec),
      totalEntryCost: roundMoney(totalEntryCostDec),
      tripDate,
      notes: typeof input?.notes === "string" && input.notes.trim() ? input.notes.trim() : null,
      createdAt: nowIso,
    };

    vehicle.currentOdometer = roundPrecision(endOdoDec, 2);
    vehicle.updatedAt = nowIso;

    logbooks.push(entry);
    await Promise.all([
      FleetLogisticsLegalService.store.saveLogbooks(cleanTenantId, logbooks),
      FleetLogisticsLegalService.store.saveVehicles(cleanTenantId, vehicles),
    ]);

    return entry;
  }

  static async getVehicleTcoReport(
    tenantId: string,
    vehicleId: string
  ): Promise<VehicleTcoReport> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanVehicleId = requireNonEmptyString(vehicleId, "vehicleId");

    const [vehicles, logbooks, workOrders] = await Promise.all([
      FleetLogisticsLegalService.store.loadVehicles(cleanTenantId),
      FleetLogisticsLegalService.store.loadLogbooks(cleanTenantId),
      FleetLogisticsLegalService.store.loadWorkOrders(cleanTenantId),
    ]);

    const vehicle = vehicles.find((v) => v.id === cleanVehicleId);
    if (!vehicle) {
      throw new FleetLogisticsLegalError(
        "VEHICLE_NOT_FOUND",
        `Vehicle '${cleanVehicleId}' not found.`,
        404
      );
    }

    const vehicleLogs = logbooks.filter((l) => l.vehicleId === vehicle.id);
    const vehicleWorkOrders = workOrders.filter((w) => w.vehicleId === vehicle.id);

    let totalDistanceDec = new Decimal(0);
    let totalFuelDec = new Decimal(0);
    let totalMaintDec = new Decimal(0);
    let totalOtherDec = new Decimal(0);

    for (const log of vehicleLogs) {
      totalDistanceDec = totalDistanceDec.plus(new Decimal(log.distanceKm));
      totalFuelDec = totalFuelDec.plus(new Decimal(log.fuelCost));
      totalMaintDec = totalMaintDec.plus(new Decimal(log.maintenanceCost));
      totalOtherDec = totalOtherDec.plus(new Decimal(log.otherExpense));
    }

    const totalCostDec = totalFuelDec.plus(totalMaintDec).plus(totalOtherDec);
    const costPerKmDec = totalDistanceDec.gt(0)
      ? totalCostDec.div(totalDistanceDec)
      : new Decimal(0);

    const garageEstimatedDec = vehicleWorkOrders.reduce(
      (acc, wo) => acc.plus(new Decimal(wo.estimatedCost)),
      new Decimal(0)
    );

    return {
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      currentOdometer: vehicle.currentOdometer,
      logbookEntriesCount: vehicleLogs.length,
      totalDistanceKm: roundPrecision(totalDistanceDec, 2),
      totalFuelCost: roundMoney(totalFuelDec),
      totalMaintenanceCost: roundMoney(totalMaintDec),
      totalOtherExpense: roundMoney(totalOtherDec),
      totalCost: roundMoney(totalCostDec),
      costPerKm: roundPrecision(costPerKmDec, 4),
      garageWorkOrdersCount: vehicleWorkOrders.length,
      garageEstimatedCost: roundMoney(garageEstimatedDec),
    };
  }

  static async listGarageWorkOrders(tenantId: string): Promise<GarageWorkOrder[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return FleetLogisticsLegalService.store.loadWorkOrders(cleanTenantId);
  }

  static async createGarageWorkOrder(
    tenantId: string,
    input: CreateGarageWorkOrderInput
  ): Promise<GarageWorkOrder> {
    const cleanTenantId = validateTenantId(tenantId);
    const vehicleId = requireNonEmptyString(input?.vehicleId, "vehicleId");
    const description = requireNonEmptyString(input?.description, "description");
    const estimatedCostDec = toDecimal(input?.estimatedCost, "estimatedCost");
    if (estimatedCostDec.lt(0)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", "estimatedCost cannot be negative.", 400);
    }

    const allowedPriorities: GaragePriority[] = ["low", "medium", "high", "critical"];
    const priority: GaragePriority = input?.priority ?? "medium";
    if (!allowedPriorities.includes(priority)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", `Invalid priority '${priority}'.`, 400);
    }

    const [vehicles, workOrders] = await Promise.all([
      FleetLogisticsLegalService.store.loadVehicles(cleanTenantId),
      FleetLogisticsLegalService.store.loadWorkOrders(cleanTenantId),
    ]);

    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      throw new FleetLogisticsLegalError("VEHICLE_NOT_FOUND", `Vehicle '${vehicleId}' not found.`, 404);
    }

    const nowIso = new Date().toISOString();
    const workOrder: GarageWorkOrder = {
      id: generateId("gwo"),
      workOrderCode: generateSequentialCode("WO", new Date().getUTCFullYear(), workOrders.length),
      tenantId: cleanTenantId,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      mechanicEmployeeId:
        typeof input?.mechanicEmployeeId === "string" && input.mechanicEmployeeId.trim()
          ? input.mechanicEmployeeId.trim()
          : null,
      description,
      estimatedCost: roundMoney(estimatedCostDec),
      priority,
      status: "open",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    workOrders.push(workOrder);
    await FleetLogisticsLegalService.store.saveWorkOrders(cleanTenantId, workOrders);
    return workOrder;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. LOGISTICS / COURIER & FREIGHT
  // ═══════════════════════════════════════════════════════════════════════════

  static async listShipments(tenantId: string): Promise<LogisticsShipment[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return FleetLogisticsLegalService.store.loadShipments(cleanTenantId);
  }

  static async createShipment(
    tenantId: string,
    input: CreateShipmentInput
  ): Promise<LogisticsShipment> {
    const cleanTenantId = validateTenantId(tenantId);
    const senderName = requireNonEmptyString(input?.senderName, "senderName");
    const receiverName = requireNonEmptyString(input?.receiverName, "receiverName");
    const originCity = requireNonEmptyString(input?.originCity, "originCity");
    const destinationCity = requireNonEmptyString(input?.destinationCity, "destinationCity");

    const actualWeightDec = toDecimal(input?.actualWeightKg, "actualWeightKg");
    const lengthDec = toDecimal(input?.lengthCm, "lengthCm");
    const widthDec = toDecimal(input?.widthCm, "widthCm");
    const heightDec = toDecimal(input?.heightCm, "heightCm");
    const ratePerKgDec = toDecimal(input?.ratePerKg, "ratePerKg");

    if (
      actualWeightDec.lte(0) ||
      lengthDec.lte(0) ||
      widthDec.lte(0) ||
      heightDec.lte(0) ||
      ratePerKgDec.lt(0)
    ) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "Weight and dimensions must be > 0, and ratePerKg must be >= 0.",
        400
      );
    }

    // Standard air/courier volumetric divisor: (L * W * H) / 5000
    const volumetricWeightDec = lengthDec
      .mul(widthDec)
      .mul(heightDec)
      .div(5000)
      .toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
    const chargeableWeightDec = Decimal.max(actualWeightDec, volumetricWeightDec);
    const freightChargeDec = chargeableWeightDec
      .mul(ratePerKgDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const shipments = await FleetLogisticsLegalService.store.loadShipments(cleanTenantId);
    const nowIso = new Date().toISOString();
    const year = new Date().getUTCFullYear();

    const shipment: LogisticsShipment = {
      id: generateId("shp"),
      waybillNumber: generateSequentialCode("AWB", year, shipments.length),
      tenantId: cleanTenantId,
      senderName,
      receiverName,
      originCity,
      destinationCity,
      actualWeightKg: roundPrecision(actualWeightDec, 3),
      lengthCm: roundPrecision(lengthDec, 2),
      widthCm: roundPrecision(widthDec, 2),
      heightCm: roundPrecision(heightDec, 2),
      volumetricWeightKg: roundPrecision(volumetricWeightDec, 3),
      chargeableWeightKg: roundPrecision(chargeableWeightDec, 3),
      ratePerKg: roundMoney(ratePerKgDec),
      freightCharge: roundMoney(freightChargeDec),
      status: "booked",
      currentLocation: originCity,
      deliveredAt: null,
      events: [
        {
          id: generateId("ev"),
          status: "booked",
          location: originCity,
          note: "Shipment booked and waybill generated.",
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    shipments.push(shipment);
    await FleetLogisticsLegalService.store.saveShipments(cleanTenantId, shipments);
    return shipment;
  }

  static async appendShipmentTrackingEvent(
    tenantId: string,
    shipmentId: string,
    input: AppendShipmentEventInput
  ): Promise<LogisticsShipment> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanShipmentId = requireNonEmptyString(shipmentId, "shipmentId");
    const status = input?.status;
    if (!SHIPMENT_STATUS_ORDER.includes(status)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        `Invalid shipment status '${String(status)}'. Expected one of: ${SHIPMENT_STATUS_ORDER.join(", ")}.`,
        400
      );
    }
    const location = requireNonEmptyString(input?.location, "location");

    const shipments = await FleetLogisticsLegalService.store.loadShipments(cleanTenantId);
    const shipment = shipments.find((s) => s.id === cleanShipmentId);
    if (!shipment) {
      throw new FleetLogisticsLegalError(
        "SHIPMENT_NOT_FOUND",
        `Shipment '${cleanShipmentId}' not found.`,
        404
      );
    }

    const currentIdx = SHIPMENT_STATUS_ORDER.indexOf(shipment.status);
    const nextIdx = SHIPMENT_STATUS_ORDER.indexOf(status);

    if (shipment.status === "delivered") {
      throw new FleetLogisticsLegalError(
        "INVALID_STATE_TRANSITION",
        `Shipment '${shipment.waybillNumber}' is already delivered and cannot accept further tracking events.`,
        409
      );
    }
    if (nextIdx < currentIdx) {
      throw new FleetLogisticsLegalError(
        "INVALID_STATE_TRANSITION",
        `Cannot regress shipment '${shipment.waybillNumber}' from '${shipment.status}' back to '${status}'.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    shipment.status = status;
    shipment.currentLocation = location;
    if (status === "delivered") {
      shipment.deliveredAt = nowIso;
    }
    shipment.updatedAt = nowIso;
    shipment.events.push({
      id: generateId("ev"),
      status,
      location,
      note: typeof input?.note === "string" && input.note.trim() ? input.note.trim() : null,
      timestamp: nowIso,
    });

    await FleetLogisticsLegalService.store.saveShipments(cleanTenantId, shipments);
    return shipment;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. CONSTRUCTION MANAGEMENT (JOB SITES, BOQ, PROGRESS)
  // ═══════════════════════════════════════════════════════════════════════════

  static async listJobSites(tenantId: string): Promise<ConstructionJobSiteWithDetails[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const [sites, boqItems, progressLogs] = await Promise.all([
      FleetLogisticsLegalService.store.loadJobSites(cleanTenantId),
      FleetLogisticsLegalService.store.loadBoqItems(cleanTenantId),
      FleetLogisticsLegalService.store.loadProgressLogs(cleanTenantId),
    ]);

    return sites.map((site) => ({
      ...site,
      boqItems: boqItems.filter((b) => b.siteId === site.id),
      progressLogs: progressLogs.filter((p) => p.siteId === site.id),
    }));
  }

  static async createJobSite(
    tenantId: string,
    input: CreateJobSiteInput
  ): Promise<ConstructionJobSite> {
    const cleanTenantId = validateTenantId(tenantId);
    const name = requireNonEmptyString(input?.name, "name");
    const siteManagerEmployeeId = requireNonEmptyString(
      input?.siteManagerEmployeeId,
      "siteManagerEmployeeId"
    );
    const contractBudgetDec = toDecimal(input?.contractBudget, "contractBudget");
    if (contractBudgetDec.lte(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "contractBudget must be greater than 0.",
        400
      );
    }
    const startParsed = parseIsoTimestampMs(input?.startDate, "startDate", false);

    const sites = await FleetLogisticsLegalService.store.loadJobSites(cleanTenantId);
    const nowIso = new Date().toISOString();
    const roundedBudget = roundMoney(contractBudgetDec);

    const site: ConstructionJobSite = {
      id: generateId("site"),
      siteCode: generateSequentialCode("SITE", startParsed.year, sites.length),
      tenantId: cleanTenantId,
      name,
      siteManagerEmployeeId,
      location:
        typeof input?.location === "string" && input.location.trim()
          ? input.location.trim()
          : null,
      contractBudget: roundedBudget,
      startDate: startParsed.iso.slice(0, 10),
      totalBoqCost: 0,
      remainingBudget: roundedBudget,
      budgetUtilizationPercent: 0,
      latestPercentComplete: 0,
      lastSafetyPassed: null,
      status: "active",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    sites.push(site);
    await FleetLogisticsLegalService.store.saveJobSites(cleanTenantId, sites);
    return site;
  }

  static async addBoqItem(
    tenantId: string,
    input: AddBoqItemInput
  ): Promise<{
    boqItem: ConstructionBoqItem;
    siteSummary: {
      siteId: string;
      contractBudget: number;
      totalBoqCost: number;
      remainingBudget: number;
      budgetUtilizationPercent: number;
      isOverBudget: boolean;
    };
  }> {
    const cleanTenantId = validateTenantId(tenantId);
    const siteId = requireNonEmptyString(input?.siteId, "siteId");
    const description = requireNonEmptyString(input?.description, "description");
    const unit = requireNonEmptyString(input?.unit, "unit");
    const quantityDec = toDecimal(input?.quantity, "quantity");
    const unitRateDec = toDecimal(input?.unitRate, "unitRate");

    if (quantityDec.lte(0) || unitRateDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "BOQ quantity must be > 0 and unitRate must be >= 0.",
        400
      );
    }

    const [sites, boqItems] = await Promise.all([
      FleetLogisticsLegalService.store.loadJobSites(cleanTenantId),
      FleetLogisticsLegalService.store.loadBoqItems(cleanTenantId),
    ]);

    const site = sites.find((s) => s.id === siteId);
    if (!site) {
      throw new FleetLogisticsLegalError("SITE_NOT_FOUND", `Job site '${siteId}' not found.`, 404);
    }

    const lineTotalDec = quantityDec.mul(unitRateDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const nowIso = new Date().toISOString();

    const boqItem: ConstructionBoqItem = {
      id: generateId("boq"),
      tenantId: cleanTenantId,
      siteId: site.id,
      description,
      unit,
      quantity: roundPrecision(quantityDec, 3),
      unitRate: roundMoney(unitRateDec),
      lineTotal: roundMoney(lineTotalDec),
      createdAt: nowIso,
    };

    boqItems.push(boqItem);

    const siteItems = boqItems.filter((b) => b.siteId === site.id);
    const totalBoqCostDec = siteItems.reduce(
      (acc, item) => acc.plus(new Decimal(item.lineTotal)),
      new Decimal(0)
    );
    const contractBudgetDec = new Decimal(site.contractBudget);
    const remainingBudgetDec = contractBudgetDec.minus(totalBoqCostDec);
    const utilizationDec = totalBoqCostDec
      .div(contractBudgetDec)
      .mul(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    site.totalBoqCost = roundMoney(totalBoqCostDec);
    site.remainingBudget = roundMoney(remainingBudgetDec);
    site.budgetUtilizationPercent = roundMoney(utilizationDec);
    site.updatedAt = nowIso;

    await Promise.all([
      FleetLogisticsLegalService.store.saveBoqItems(cleanTenantId, boqItems),
      FleetLogisticsLegalService.store.saveJobSites(cleanTenantId, sites),
    ]);

    return {
      boqItem,
      siteSummary: {
        siteId: site.id,
        contractBudget: site.contractBudget,
        totalBoqCost: site.totalBoqCost,
        remainingBudget: site.remainingBudget,
        budgetUtilizationPercent: site.budgetUtilizationPercent,
        isOverBudget: totalBoqCostDec.gt(contractBudgetDec),
      },
    };
  }

  static async logSiteProgress(
    tenantId: string,
    input: LogSiteProgressInput
  ): Promise<{ progressLog: ConstructionProgressLog; site: ConstructionJobSite }> {
    const cleanTenantId = validateTenantId(tenantId);
    const siteId = requireNonEmptyString(input?.siteId, "siteId");
    const notes = requireNonEmptyString(input?.notes, "notes");
    const percentDec = toDecimal(input?.percentComplete, "percentComplete");
    if (percentDec.lt(0) || percentDec.gt(100)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "percentComplete must be between 0 and 100.",
        400
      );
    }

    const [sites, logs] = await Promise.all([
      FleetLogisticsLegalService.store.loadJobSites(cleanTenantId),
      FleetLogisticsLegalService.store.loadProgressLogs(cleanTenantId),
    ]);

    const site = sites.find((s) => s.id === siteId);
    if (!site) {
      throw new FleetLogisticsLegalError("SITE_NOT_FOUND", `Job site '${siteId}' not found.`, 404);
    }

    const nowIso = new Date().toISOString();
    const percentComplete = roundMoney(percentDec);
    const safetyPassed = Boolean(input?.safetyPassed);

    const progressLog: ConstructionProgressLog = {
      id: generateId("prog"),
      tenantId: cleanTenantId,
      siteId: site.id,
      percentComplete,
      safetyPassed,
      notes,
      inspectorEmployeeId:
        typeof input?.inspectorEmployeeId === "string" && input.inspectorEmployeeId.trim()
          ? input.inspectorEmployeeId.trim()
          : null,
      loggedAt: nowIso,
    };

    site.latestPercentComplete = percentComplete;
    site.lastSafetyPassed = safetyPassed;
    if (percentComplete === 100 && safetyPassed) {
      site.status = "completed";
    }
    site.updatedAt = nowIso;

    logs.push(progressLog);
    await Promise.all([
      FleetLogisticsLegalService.store.saveProgressLogs(cleanTenantId, logs),
      FleetLogisticsLegalService.store.saveJobSites(cleanTenantId, sites),
    ]);

    return { progressLog, site };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. LEGAL CASE MANAGEMENT (CONFLICT CHECKS & CLIENT TRUST RETAINERS)
  // ═══════════════════════════════════════════════════════════════════════════

  static async listLegalCases(tenantId: string): Promise<LegalCase[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return FleetLogisticsLegalService.store.loadLegalCases(cleanTenantId);
  }

  static async openLegalCase(
    tenantId: string,
    input: OpenLegalCaseInput
  ): Promise<LegalCase> {
    const cleanTenantId = validateTenantId(tenantId);
    const title = requireNonEmptyString(input?.title, "title");
    const clientName = requireNonEmptyString(input?.clientName, "clientName");
    const opposingParty = requireNonEmptyString(input?.opposingParty, "opposingParty");
    const leadAttorneyEmployeeId = requireNonEmptyString(
      input?.leadAttorneyEmployeeId,
      "leadAttorneyEmployeeId"
    );

    const hourlyRateDec = toDecimal(input?.hourlyRate, "hourlyRate");
    if (hourlyRateDec.lte(0)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", "hourlyRate must be greater than 0.", 400);
    }

    const initialTrustDec =
      input?.initialTrustDeposit !== undefined && input.initialTrustDeposit !== null
        ? toDecimal(input.initialTrustDeposit, "initialTrustDeposit")
        : new Decimal(0);
    if (initialTrustDec.lt(0)) {
      throw new FleetLogisticsLegalError(
        "INVALID_INPUT",
        "initialTrustDeposit cannot be negative.",
        400
      );
    }

    const normClient = normalizePartyName(clientName);
    const normOpposing = normalizePartyName(opposingParty);
    if (normClient === normOpposing) {
      throw new FleetLogisticsLegalError(
        "CONFLICT_OF_INTEREST",
        `Client '${clientName}' cannot be the same party as opposingParty '${opposingParty}'.`,
        409
      );
    }

    const cases = await FleetLogisticsLegalService.store.loadLegalCases(cleanTenantId);

    // Automated ethical conflict-of-interest screen across active matters in tenant
    const conflict = cases.find((existing) => {
      if (existing.status === "closed") return false;
      const existingClient = normalizePartyName(existing.clientName);
      const existingOpposing = normalizePartyName(existing.opposingParty);
      return normOpposing === existingClient || normClient === existingOpposing;
    });

    if (conflict) {
      throw new FleetLogisticsLegalError(
        "CONFLICT_OF_INTEREST",
        `Party conflict of interest detected with active matter '${conflict.caseNumber}' (${conflict.clientName} vs. ${conflict.opposingParty}).`,
        409,
        {
          conflictingCaseId: conflict.id,
          conflictingCaseNumber: conflict.caseNumber,
          conflictingClient: conflict.clientName,
          conflictingOpposingParty: conflict.opposingParty,
        }
      );
    }

    const nowIso = new Date().toISOString();
    const roundedTrust = roundMoney(initialTrustDec);
    const legalCase: LegalCase = {
      id: generateId("case"),
      caseNumber: generateSequentialCode("CASE", new Date().getUTCFullYear(), cases.length),
      tenantId: cleanTenantId,
      title,
      clientName,
      opposingParty,
      leadAttorneyEmployeeId,
      hourlyRate: roundMoney(hourlyRateDec),
      initialTrustDeposit: roundedTrust,
      trustBalance: roundedTrust,
      totalBilledHours: 0,
      totalBilledAmount: 0,
      status: "open",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    cases.push(legalCase);
    await FleetLogisticsLegalService.store.saveLegalCases(cleanTenantId, cases);
    return legalCase;
  }

  static async listLegalTimeEntries(
    tenantId: string,
    caseId?: string
  ): Promise<LegalTimeEntry[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const entries = await FleetLogisticsLegalService.store.loadLegalTimeEntries(cleanTenantId);
    return caseId ? entries.filter((e) => e.caseId === caseId) : entries;
  }

  static async logBillableTime(
    tenantId: string,
    input: LogBillableTimeInput
  ): Promise<{ timeEntry: LegalTimeEntry; legalCase: LegalCase }> {
    const cleanTenantId = validateTenantId(tenantId);
    const caseId = requireNonEmptyString(input?.caseId, "caseId");
    const attorneyEmployeeId = requireNonEmptyString(
      input?.attorneyEmployeeId,
      "attorneyEmployeeId"
    );
    const description = requireNonEmptyString(input?.description, "description");
    const hoursDec = toDecimal(input?.hours, "hours");
    if (hoursDec.lte(0)) {
      throw new FleetLogisticsLegalError("INVALID_INPUT", "Billable hours must be > 0.", 400);
    }

    const [cases, entries] = await Promise.all([
      FleetLogisticsLegalService.store.loadLegalCases(cleanTenantId),
      FleetLogisticsLegalService.store.loadLegalTimeEntries(cleanTenantId),
    ]);

    const legalCase = cases.find((c) => c.id === caseId);
    if (!legalCase) {
      throw new FleetLogisticsLegalError("CASE_NOT_FOUND", `Legal case '${caseId}' not found.`, 404);
    }

    const hourlyRateDec = new Decimal(legalCase.hourlyRate);
    const feeDec = hoursDec.mul(hourlyRateDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const deductFromTrust = Boolean(input?.deductFromTrust);
    let nextTrustDec = new Decimal(legalCase.trustBalance);

    if (deductFromTrust) {
      if (nextTrustDec.lt(feeDec)) {
        throw new FleetLogisticsLegalError(
          "INSUFFICIENT_TRUST_BALANCE",
          `Client trust retainer for '${legalCase.caseNumber}' has insufficient balance (${roundMoney(nextTrustDec)} available, ${roundMoney(feeDec)} required).`,
          422,
          {
            caseId: legalCase.id,
            caseNumber: legalCase.caseNumber,
            availableTrustBalance: roundMoney(nextTrustDec),
            requiredFee: roundMoney(feeDec),
          }
        );
      }
      nextTrustDec = nextTrustDec.minus(feeDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    }

    const nowIso = new Date().toISOString();
    const roundedTrustAfter = roundMoney(nextTrustDec);
    const roundedFee = roundMoney(feeDec);

    legalCase.trustBalance = roundedTrustAfter;
    legalCase.totalBilledHours = roundPrecision(
      new Decimal(legalCase.totalBilledHours).plus(hoursDec),
      2
    );
    legalCase.totalBilledAmount = roundMoney(
      new Decimal(legalCase.totalBilledAmount).plus(feeDec)
    );
    legalCase.updatedAt = nowIso;

    const timeEntry: LegalTimeEntry = {
      id: generateId("lte"),
      tenantId: cleanTenantId,
      caseId: legalCase.id,
      caseNumber: legalCase.caseNumber,
      attorneyEmployeeId,
      hours: roundPrecision(hoursDec, 2),
      hourlyRate: legalCase.hourlyRate,
      fee: roundedFee,
      description,
      deductedFromTrust: deductFromTrust,
      trustBalanceAfter: roundedTrustAfter,
      loggedAt: nowIso,
    };

    entries.push(timeEntry);
    await Promise.all([
      FleetLogisticsLegalService.store.saveLegalTimeEntries(cleanTenantId, entries),
      FleetLogisticsLegalService.store.saveLegalCases(cleanTenantId, cases),
    ]);

    return { timeEntry, legalCase };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. UNIFIED 7D OVERVIEW KPIs
  // ═══════════════════════════════════════════════════════════════════════════

  static async getFleetOpsOverview(tenantId: string): Promise<FleetOpsLegalOverview> {
    const cleanTenantId = validateTenantId(tenantId);
    const [drivers, vehicles, bookings, workOrders, shipments, sites, cases] = await Promise.all([
      FleetLogisticsLegalService.store.loadDrivers(cleanTenantId),
      FleetLogisticsLegalService.store.loadVehicles(cleanTenantId),
      FleetLogisticsLegalService.store.loadBookings(cleanTenantId),
      FleetLogisticsLegalService.store.loadWorkOrders(cleanTenantId),
      FleetLogisticsLegalService.store.loadShipments(cleanTenantId),
      FleetLogisticsLegalService.store.loadJobSites(cleanTenantId),
      FleetLogisticsLegalService.store.loadLegalCases(cleanTenantId),
    ]);

    const nowMs = Date.now();
    const expiredLicenseDrivers = drivers.filter((d) => Date.parse(d.licenseExpiresAt) < nowMs).length;
    const nonCompliantVehicles = vehicles.filter(
      (v) => Date.parse(v.insuranceExpiresAt) < nowMs || Date.parse(v.fitnessExpiresAt) < nowMs
    ).length;

    const totalBookingRevenue = bookings.reduce(
      (acc, b) => acc.plus(new Decimal(b.totalPrice)),
      new Decimal(0)
    );
    const totalFreightRevenue = shipments.reduce(
      (acc, s) => acc.plus(new Decimal(s.freightCharge)),
      new Decimal(0)
    );
    const totalContractBudget = sites.reduce(
      (acc, s) => acc.plus(new Decimal(s.contractBudget)),
      new Decimal(0)
    );
    const totalBoqAllocated = sites.reduce(
      (acc, s) => acc.plus(new Decimal(s.totalBoqCost)),
      new Decimal(0)
    );
    const avgUtil =
      sites.length > 0
        ? sites
            .reduce((acc, s) => acc.plus(new Decimal(s.budgetUtilizationPercent)), new Decimal(0))
            .div(sites.length)
        : new Decimal(0);

    const totalTrustBalance = cases.reduce(
      (acc, c) => acc.plus(new Decimal(c.trustBalance)),
      new Decimal(0)
    );
    const totalBilledAmount = cases.reduce(
      (acc, c) => acc.plus(new Decimal(c.totalBilledAmount)),
      new Decimal(0)
    );

    return {
      fleet: {
        totalDrivers: drivers.length,
        expiredLicenseDrivers,
        totalVehicles: vehicles.length,
        nonCompliantVehicles,
        totalBookings: bookings.length,
        totalBookingRevenue: roundMoney(totalBookingRevenue),
        openWorkOrders: workOrders.filter((w) => w.status === "open" || w.status === "in_progress")
          .length,
      },
      logistics: {
        totalShipments: shipments.length,
        inTransitShipments: shipments.filter(
          (s) => s.status === "picked_up" || s.status === "in_transit" || s.status === "out_for_delivery"
        ).length,
        deliveredShipments: shipments.filter((s) => s.status === "delivered").length,
        totalFreightRevenue: roundMoney(totalFreightRevenue),
      },
      construction: {
        totalSites: sites.length,
        totalContractBudget: roundMoney(totalContractBudget),
        totalBoqAllocated: roundMoney(totalBoqAllocated),
        averageUtilizationPercent: roundMoney(avgUtil),
      },
      legal: {
        totalCases: cases.length,
        openCases: cases.filter((c) => c.status === "open").length,
        totalTrustBalance: roundMoney(totalTrustBalance),
        totalBilledAmount: roundMoney(totalBilledAmount),
      },
    };
  }
}
