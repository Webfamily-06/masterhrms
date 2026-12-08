import crypto from "crypto";
import Decimal from "decimal.js";
import { prisma as proxiedPrisma, rawPrisma } from "../../prisma";
import { CredentialVaultService } from "../security/credential-vault.service";

/**
 * MASTERHRMS — 7C Hospitality, Property, Beauty Spa & Coworking Vertical Engine
 *
 * Consolidates WorkDo's Tier-1 Hospitality & Real-Estate vertical add-ons
 * (`Hotel Room Management`, `Property Management`, `Beauty Spa + Gift Cards`,
 * `Coworking Space`) into one Decimal.js-precise, multi-tenant-isolated,
 * HRMS-anchored engine:
 *  - Hotel PMS: physical room inventory, half-open date-range overbooking guard
 *    (HTTP 409 `ROOM_UNAVAILABLE`), Vault-encrypted guest ID numbers, Decimal.js
 *    nightly + facility + coupon + tax pricing, and automatic checkout -> `dirty`
 *    -> inspected `available` housekeeping transitions.
 *  - Property & Lease: unit registry, active lease overlap guard (HTTP 409
 *    `UNIT_ALREADY_LEASED`), Decimal.js rent ledger, and maintenance tickets.
 *  - Beauty Spa & Gift Cards: HRMS-bound therapist scheduling with overlap guard
 *    (HTTP 409 `THERAPIST_BUSY`), plus Gift Card issuance & redemption with expiry
 *    (HTTP 410 `GIFT_CARD_EXPIRED`) and balance (HTTP 422 `INSUFFICIENT_GIFT_CARD_BALANCE`) guards.
 *  - Coworking Space: hot-desk / meeting room registry with time-slot overlap guard
 *    (HTTP 409 `DESK_UNAVAILABLE`).
 */

export const HOSPITALITY_PROPERTY_SETTING_GROUP = "vertical_hospitality_property";

const KEY_HOTEL_ROOMS = "vhp_hotel_rooms";
const KEY_HOTEL_COUPONS = "vhp_hotel_coupons";
const KEY_HOTEL_RESERVATIONS = "vhp_hotel_reservations";
const KEY_PROPERTY_UNITS = "vhp_property_units";
const KEY_PROPERTY_LEASES = "vhp_property_leases";
const KEY_PROPERTY_RENT_PAYMENTS = "vhp_property_rent_payments";
const KEY_PROPERTY_MAINTENANCE_TICKETS = "vhp_property_maintenance_tickets";
const KEY_SPA_APPOINTMENTS = "vhp_spa_appointments";
const KEY_SPA_GIFT_CARDS = "vhp_spa_gift_cards";
const KEY_COWORKING_DESKS = "vhp_coworking_desks";
const KEY_COWORKING_RESERVATIONS = "vhp_coworking_reservations";

const GUEST_ID_VAULT_NAMESPACE = "verticals:hospitality:guest_id";

function getDb(): any {
  return (rawPrisma || proxiedPrisma) as any;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type HospitalityPropertyErrorCode =
  | "INVALID_TENANT"
  | "INVALID_INPUT"
  | "ROOM_NOT_FOUND"
  | "ROOM_DUPLICATE"
  | "ROOM_UNAVAILABLE"
  | "COUPON_DUPLICATE"
  | "COUPON_INVALID"
  | "COUPON_EXPIRED"
  | "COUPON_EXHAUSTED"
  | "RESERVATION_NOT_FOUND"
  | "INVALID_STATE_TRANSITION"
  | "UNIT_NOT_FOUND"
  | "UNIT_DUPLICATE"
  | "UNIT_ALREADY_LEASED"
  | "LEASE_NOT_FOUND"
  | "THERAPIST_BUSY"
  | "GIFT_CARD_NOT_FOUND"
  | "GIFT_CARD_DUPLICATE"
  | "GIFT_CARD_EXPIRED"
  | "INSUFFICIENT_GIFT_CARD_BALANCE"
  | "DESK_NOT_FOUND"
  | "DESK_DUPLICATE"
  | "DESK_UNAVAILABLE";

export class HospitalityPropertyError extends Error {
  public readonly code: HospitalityPropertyErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: HospitalityPropertyErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "HospitalityPropertyError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, HospitalityPropertyError.prototype);
  }
}

// ─── Domain Models ───────────────────────────────────────────────────────────

export type HotelRoomStatus = "available" | "occupied" | "dirty" | "out_of_order";
export type HotelCouponDiscountType = "percentage" | "fixed";
export type HotelReservationStatus = "confirmed" | "checked_in" | "checked_out" | "cancelled";

export interface HotelRoom {
  id: string;
  tenantId: string;
  roomNumber: string;
  roomType: string;
  nightlyRate: number;
  maxGuests: number;
  taxRatePercent: number;
  status: HotelRoomStatus;
  floor: string | null;
  amenities: string[];
  lastInspectedAt: string | null;
  lastInspectedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterHotelRoomInput {
  roomNumber: string;
  roomType: string;
  nightlyRate: number | string;
  maxGuests: number;
  taxRatePercent?: number | string;
  status?: HotelRoomStatus;
  floor?: string | null;
  amenities?: string[];
}

export interface HotelCoupon {
  id: string;
  tenantId: string;
  code: string;
  discountType: HotelCouponDiscountType;
  value: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateHotelCouponInput {
  code: string;
  discountType: HotelCouponDiscountType;
  value: number | string;
  maxUses: number;
  expiresAt: string;
  active?: boolean;
}

export interface StoredHotelReservation {
  id: string;
  bookingCode: string;
  tenantId: string;
  roomId: string;
  roomNumber: string;
  roomType: string;
  guestName: string;
  guestEmail: string;
  /** AES-256-GCM CredentialVaultService envelope; plaintext guest ID is NEVER persisted. */
  guestIdEncryptedEnvelope: string | null;
  guestIdMasked: string | null;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guestsCount: number;
  nightlyRate: number;
  roomSubtotal: number;
  facilityAddonCost: number;
  couponCode: string | null;
  discountAmount: number;
  taxableSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
  status: HotelReservationStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SafeHotelReservation
  extends Omit<StoredHotelReservation, "guestIdEncryptedEnvelope"> {
  hasGuestId: boolean;
}

export interface BookHotelRoomInput {
  roomId: string;
  guestName: string;
  guestEmail: string;
  guestIdNumber?: string | null;
  checkInDate: string;
  checkOutDate: string;
  guestsCount?: number;
  facilityAddonCost?: number | string;
  couponCode?: string | null;
  nowIso?: string;
}

export type PropertyUnitStatus = "vacant" | "leased" | "maintenance";
export type PropertyLeaseStatus = "active" | "terminated" | "expired";
export type MaintenancePriority = "low" | "medium" | "high" | "urgent";
export type MaintenanceTicketStatus = "open" | "in_progress" | "resolved";

export interface PropertyUnit {
  id: string;
  tenantId: string;
  propertyName: string;
  unitCode: string;
  unitType: string;
  bedrooms: number;
  areaSqft: number | null;
  monthlyRent: number;
  address: string | null;
  status: PropertyUnitStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterPropertyUnitInput {
  propertyName: string;
  unitCode: string;
  unitType?: string;
  bedrooms?: number;
  areaSqft?: number | null;
  monthlyRent: number | string;
  address?: string | null;
}

export interface PropertyLease {
  id: string;
  leaseCode: string;
  tenantId: string;
  unitId: string;
  propertyName: string;
  unitCode: string;
  tenantName: string;
  tenantEmail: string | null;
  monthlyRent: number;
  securityDeposit: number;
  startDate: string;
  endDate: string;
  totalRentPaid: number;
  status: PropertyLeaseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeaseInput {
  unitId: string;
  tenantName: string;
  tenantEmail?: string | null;
  monthlyRent: number | string;
  securityDeposit: number | string;
  startDate: string;
  endDate: string;
}

export interface RentPayment {
  id: string;
  receiptCode: string;
  tenantId: string;
  leaseId: string;
  unitId: string;
  amount: number;
  periodMonth: string;
  paymentMethod: string;
  reference: string | null;
  paidAt: string;
}

export interface RecordRentPaymentInput {
  leaseId: string;
  amount: number | string;
  periodMonth: string;
  paymentMethod?: string;
  reference?: string | null;
  paidAt?: string;
}

export interface PropertyMaintenanceTicket {
  id: string;
  ticketCode: string;
  tenantId: string;
  unitId: string;
  leaseId: string | null;
  title: string;
  description: string;
  priority: MaintenancePriority;
  assignedEmployeeId: string | null;
  status: MaintenanceTicketStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMaintenanceTicketInput {
  unitId: string;
  leaseId?: string | null;
  title: string;
  description: string;
  priority?: MaintenancePriority;
  assignedEmployeeId?: string | null;
}

export type SpaAppointmentStatus = "scheduled" | "completed" | "cancelled";
export type SpaGiftCardStatus = "active" | "redeemed" | "expired";

export interface SpaAppointment {
  id: string;
  tenantId: string;
  therapistEmployeeId: string;
  clientName: string;
  clientEmail: string | null;
  serviceName: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  price: number;
  status: SpaAppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BookSpaAppointmentInput {
  therapistEmployeeId: string;
  clientName: string;
  clientEmail?: string | null;
  serviceName: string;
  startIso: string;
  durationMinutes: number;
  price: number | string;
}

export interface SpaGiftCardRedemption {
  id: string;
  amount: number;
  balanceAfter: number;
  appointmentId: string | null;
  note: string | null;
  redeemedAt: string;
}

export interface SpaGiftCard {
  id: string;
  tenantId: string;
  code: string;
  recipientName: string;
  recipientEmail: string | null;
  initialBalance: number;
  remainingBalance: number;
  expiresAt: string;
  status: SpaGiftCardStatus;
  redemptions: SpaGiftCardRedemption[];
  createdAt: string;
  updatedAt: string;
}

export interface IssueGiftCardInput {
  recipientName: string;
  recipientEmail?: string | null;
  initialBalance: number | string;
  expiresAt: string;
  code?: string | null;
}

export interface RedeemGiftCardInput {
  code: string;
  amount: number | string;
  appointmentId?: string | null;
  note?: string | null;
  nowIso?: string;
}

export type CoworkingDeskType =
  | "hot_desk"
  | "dedicated_desk"
  | "meeting_room"
  | "private_office";

export interface CoworkingDesk {
  id: string;
  tenantId: string;
  deskCode: string;
  name: string;
  zone: string;
  deskType: CoworkingDeskType;
  capacity: number;
  hourlyCredits: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterCoworkingDeskInput {
  deskCode: string;
  name: string;
  zone?: string;
  deskType?: CoworkingDeskType;
  capacity?: number;
  hourlyCredits?: number | string;
}

export interface CoworkingReservation {
  id: string;
  tenantId: string;
  deskId: string;
  deskCode: string;
  deskName: string;
  memberName: string;
  memberEmail: string | null;
  dateYmd: string;
  startTime: string;
  endTime: string;
  creditsRequired: number;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

export interface ReserveCoworkingDeskInput {
  deskId: string;
  memberName: string;
  memberEmail?: string | null;
  dateYmd: string;
  startTime: string;
  endTime: string;
  creditsRequired: number | string;
}

export interface HospitalityPropertyOverview {
  hotel: {
    totalRooms: number;
    availableRooms: number;
    occupiedRooms: number;
    dirtyRooms: number;
    outOfOrderRooms: number;
    totalReservations: number;
    activeReservations: number;
    totalRevenue: number;
    activeCoupons: number;
  };
  property: {
    totalUnits: number;
    leasedUnits: number;
    vacantUnits: number;
    activeLeases: number;
    totalRentCollected: number;
    openMaintenanceTickets: number;
  };
  spa: {
    totalAppointments: number;
    scheduledAppointments: number;
    totalGiftCards: number;
    activeGiftCards: number;
    outstandingGiftCardBalance: number;
  };
  coworking: {
    totalDesks: number;
    totalReservations: number;
    totalCreditsBooked: number;
  };
}

// ─── Persistence Store Interface (Prisma Setting + Injectable In-Memory) ─────

export interface HospitalityPropertyStore {
  loadRooms(tenantId: string): Promise<HotelRoom[]>;
  saveRooms(tenantId: string, items: HotelRoom[]): Promise<void>;

  loadCoupons(tenantId: string): Promise<HotelCoupon[]>;
  saveCoupons(tenantId: string, items: HotelCoupon[]): Promise<void>;

  loadReservations(tenantId: string): Promise<StoredHotelReservation[]>;
  saveReservations(tenantId: string, items: StoredHotelReservation[]): Promise<void>;

  loadPropertyUnits(tenantId: string): Promise<PropertyUnit[]>;
  savePropertyUnits(tenantId: string, items: PropertyUnit[]): Promise<void>;

  loadLeases(tenantId: string): Promise<PropertyLease[]>;
  saveLeases(tenantId: string, items: PropertyLease[]): Promise<void>;

  loadRentPayments(tenantId: string): Promise<RentPayment[]>;
  saveRentPayments(tenantId: string, items: RentPayment[]): Promise<void>;

  loadMaintenanceTickets(tenantId: string): Promise<PropertyMaintenanceTicket[]>;
  saveMaintenanceTickets(tenantId: string, items: PropertyMaintenanceTicket[]): Promise<void>;

  loadSpaAppointments(tenantId: string): Promise<SpaAppointment[]>;
  saveSpaAppointments(tenantId: string, items: SpaAppointment[]): Promise<void>;

  loadGiftCards(tenantId: string): Promise<SpaGiftCard[]>;
  saveGiftCards(tenantId: string, items: SpaGiftCard[]): Promise<void>;

  loadCoworkingDesks(tenantId: string): Promise<CoworkingDesk[]>;
  saveCoworkingDesks(tenantId: string, items: CoworkingDesk[]): Promise<void>;

  loadCoworkingReservations(tenantId: string): Promise<CoworkingReservation[]>;
  saveCoworkingReservations(tenantId: string, items: CoworkingReservation[]): Promise<void>;
}

export class PrismaHospitalityPropertyStore implements HospitalityPropertyStore {
  private async readSetting<T>(tenantId: string, key: string, fallback: T): Promise<T> {
    const db = getDb();
    if (!db?.setting) return deepClone(fallback);

    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: HOSPITALITY_PROPERTY_SETTING_GROUP,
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
          group: HOSPITALITY_PROPERTY_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
        },
        update: {
          group: HOSPITALITY_PROPERTY_SETTING_GROUP,
          valueJson: valueJson as any,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: HOSPITALITY_PROPERTY_SETTING_GROUP,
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
          group: HOSPITALITY_PROPERTY_SETTING_GROUP,
          key,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
        },
      });
    }
  }

  loadRooms(tenantId: string): Promise<HotelRoom[]> {
    return this.readSetting<HotelRoom[]>(tenantId, KEY_HOTEL_ROOMS, []);
  }
  saveRooms(tenantId: string, items: HotelRoom[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_HOTEL_ROOMS, items);
  }

  loadCoupons(tenantId: string): Promise<HotelCoupon[]> {
    return this.readSetting<HotelCoupon[]>(tenantId, KEY_HOTEL_COUPONS, []);
  }
  saveCoupons(tenantId: string, items: HotelCoupon[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_HOTEL_COUPONS, items);
  }

  loadReservations(tenantId: string): Promise<StoredHotelReservation[]> {
    return this.readSetting<StoredHotelReservation[]>(tenantId, KEY_HOTEL_RESERVATIONS, []);
  }
  saveReservations(tenantId: string, items: StoredHotelReservation[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_HOTEL_RESERVATIONS, items);
  }

  loadPropertyUnits(tenantId: string): Promise<PropertyUnit[]> {
    return this.readSetting<PropertyUnit[]>(tenantId, KEY_PROPERTY_UNITS, []);
  }
  savePropertyUnits(tenantId: string, items: PropertyUnit[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_PROPERTY_UNITS, items);
  }

  loadLeases(tenantId: string): Promise<PropertyLease[]> {
    return this.readSetting<PropertyLease[]>(tenantId, KEY_PROPERTY_LEASES, []);
  }
  saveLeases(tenantId: string, items: PropertyLease[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_PROPERTY_LEASES, items);
  }

  loadRentPayments(tenantId: string): Promise<RentPayment[]> {
    return this.readSetting<RentPayment[]>(tenantId, KEY_PROPERTY_RENT_PAYMENTS, []);
  }
  saveRentPayments(tenantId: string, items: RentPayment[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_PROPERTY_RENT_PAYMENTS, items);
  }

  loadMaintenanceTickets(tenantId: string): Promise<PropertyMaintenanceTicket[]> {
    return this.readSetting<PropertyMaintenanceTicket[]>(
      tenantId,
      KEY_PROPERTY_MAINTENANCE_TICKETS,
      []
    );
  }
  saveMaintenanceTickets(tenantId: string, items: PropertyMaintenanceTicket[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_PROPERTY_MAINTENANCE_TICKETS, items);
  }

  loadSpaAppointments(tenantId: string): Promise<SpaAppointment[]> {
    return this.readSetting<SpaAppointment[]>(tenantId, KEY_SPA_APPOINTMENTS, []);
  }
  saveSpaAppointments(tenantId: string, items: SpaAppointment[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_SPA_APPOINTMENTS, items);
  }

  loadGiftCards(tenantId: string): Promise<SpaGiftCard[]> {
    return this.readSetting<SpaGiftCard[]>(tenantId, KEY_SPA_GIFT_CARDS, []);
  }
  saveGiftCards(tenantId: string, items: SpaGiftCard[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_SPA_GIFT_CARDS, items);
  }

  loadCoworkingDesks(tenantId: string): Promise<CoworkingDesk[]> {
    return this.readSetting<CoworkingDesk[]>(tenantId, KEY_COWORKING_DESKS, []);
  }
  saveCoworkingDesks(tenantId: string, items: CoworkingDesk[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_COWORKING_DESKS, items);
  }

  loadCoworkingReservations(tenantId: string): Promise<CoworkingReservation[]> {
    return this.readSetting<CoworkingReservation[]>(tenantId, KEY_COWORKING_RESERVATIONS, []);
  }
  saveCoworkingReservations(tenantId: string, items: CoworkingReservation[]): Promise<void> {
    return this.writeSetting(tenantId, KEY_COWORKING_RESERVATIONS, items);
  }
}

export class InMemoryHospitalityPropertyStore implements HospitalityPropertyStore {
  private readonly buckets = new Map<string, unknown>();

  private read<T>(tenantId: string, key: string, fallback: T): T {
    const entry = this.buckets.get(`${tenantId}::${key}`);
    return entry !== undefined ? deepClone(entry as T) : deepClone(fallback);
  }

  private write<T>(tenantId: string, key: string, data: T): void {
    this.buckets.set(`${tenantId}::${key}`, deepClone(data));
  }

  async loadRooms(tenantId: string): Promise<HotelRoom[]> {
    return this.read(tenantId, KEY_HOTEL_ROOMS, []);
  }
  async saveRooms(tenantId: string, items: HotelRoom[]): Promise<void> {
    this.write(tenantId, KEY_HOTEL_ROOMS, items);
  }

  async loadCoupons(tenantId: string): Promise<HotelCoupon[]> {
    return this.read(tenantId, KEY_HOTEL_COUPONS, []);
  }
  async saveCoupons(tenantId: string, items: HotelCoupon[]): Promise<void> {
    this.write(tenantId, KEY_HOTEL_COUPONS, items);
  }

  async loadReservations(tenantId: string): Promise<StoredHotelReservation[]> {
    return this.read(tenantId, KEY_HOTEL_RESERVATIONS, []);
  }
  async saveReservations(tenantId: string, items: StoredHotelReservation[]): Promise<void> {
    this.write(tenantId, KEY_HOTEL_RESERVATIONS, items);
  }

  async loadPropertyUnits(tenantId: string): Promise<PropertyUnit[]> {
    return this.read(tenantId, KEY_PROPERTY_UNITS, []);
  }
  async savePropertyUnits(tenantId: string, items: PropertyUnit[]): Promise<void> {
    this.write(tenantId, KEY_PROPERTY_UNITS, items);
  }

  async loadLeases(tenantId: string): Promise<PropertyLease[]> {
    return this.read(tenantId, KEY_PROPERTY_LEASES, []);
  }
  async saveLeases(tenantId: string, items: PropertyLease[]): Promise<void> {
    this.write(tenantId, KEY_PROPERTY_LEASES, items);
  }

  async loadRentPayments(tenantId: string): Promise<RentPayment[]> {
    return this.read(tenantId, KEY_PROPERTY_RENT_PAYMENTS, []);
  }
  async saveRentPayments(tenantId: string, items: RentPayment[]): Promise<void> {
    this.write(tenantId, KEY_PROPERTY_RENT_PAYMENTS, items);
  }

  async loadMaintenanceTickets(tenantId: string): Promise<PropertyMaintenanceTicket[]> {
    return this.read(tenantId, KEY_PROPERTY_MAINTENANCE_TICKETS, []);
  }
  async saveMaintenanceTickets(tenantId: string, items: PropertyMaintenanceTicket[]): Promise<void> {
    this.write(tenantId, KEY_PROPERTY_MAINTENANCE_TICKETS, items);
  }

  async loadSpaAppointments(tenantId: string): Promise<SpaAppointment[]> {
    return this.read(tenantId, KEY_SPA_APPOINTMENTS, []);
  }
  async saveSpaAppointments(tenantId: string, items: SpaAppointment[]): Promise<void> {
    this.write(tenantId, KEY_SPA_APPOINTMENTS, items);
  }

  async loadGiftCards(tenantId: string): Promise<SpaGiftCard[]> {
    return this.read(tenantId, KEY_SPA_GIFT_CARDS, []);
  }
  async saveGiftCards(tenantId: string, items: SpaGiftCard[]): Promise<void> {
    this.write(tenantId, KEY_SPA_GIFT_CARDS, items);
  }

  async loadCoworkingDesks(tenantId: string): Promise<CoworkingDesk[]> {
    return this.read(tenantId, KEY_COWORKING_DESKS, []);
  }
  async saveCoworkingDesks(tenantId: string, items: CoworkingDesk[]): Promise<void> {
    this.write(tenantId, KEY_COWORKING_DESKS, items);
  }

  async loadCoworkingReservations(tenantId: string): Promise<CoworkingReservation[]> {
    return this.read(tenantId, KEY_COWORKING_RESERVATIONS, []);
  }
  async saveCoworkingReservations(tenantId: string, items: CoworkingReservation[]): Promise<void> {
    this.write(tenantId, KEY_COWORKING_RESERVATIONS, items);
  }
}

// ─── Validation, Date & Decimal Helpers ──────────────────────────────────────

function validateTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new HospitalityPropertyError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
    throw new HospitalityPropertyError(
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
    throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} is required.`, 400);
  }
  return clean;
}

function toDecimal(value: unknown, fieldName: string): Decimal {
  if (value instanceof Decimal) {
    if (!value.isFinite()) {
      throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} must be a finite number.`, 400);
    }
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} must be a finite number.`, 400);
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
  throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} must be a valid number.`, 400);
}

function roundMoney(value: Decimal): number {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return rounded.isZero() ? 0 : rounded.toNumber();
}

function parseYmdDateUtc(value: unknown, fieldName: string): { ymd: string; utcMs: number } {
  const raw = requireNonEmptyString(value, fieldName);
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!ymdMatch) {
    throw new HospitalityPropertyError(
      "INVALID_INPUT",
      `${fieldName} must be a valid ISO date (YYYY-MM-DD).`,
      400
    );
  }
  const year = Number(ymdMatch[1]);
  const month = Number(ymdMatch[2]);
  const day = Number(ymdMatch[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new HospitalityPropertyError(
      "INVALID_INPUT",
      `${fieldName} is not a valid calendar date.`,
      400
    );
  }
  return {
    ymd: `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`,
    utcMs: date.getTime(),
  };
}

function parseIsoTimestampMs(value: unknown, fieldName: string, dateOnlyEndOfDay = false): {
  iso: string;
  ms: number;
} {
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
      throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} is not a valid date.`, 400);
    }
    return { iso: date.toISOString(), ms: date.getTime() };
  }

  const parsedMs = Date.parse(raw);
  if (!Number.isFinite(parsedMs)) {
    throw new HospitalityPropertyError("INVALID_INPUT", `${fieldName} must be a valid ISO timestamp.`, 400);
  }
  return { iso: new Date(parsedMs).toISOString(), ms: parsedMs };
}

function parseTimeMinutes(value: unknown, fieldName: string): { hhmm: string; minutes: number } {
  const raw = requireNonEmptyString(value, fieldName);
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw);
  if (!match) {
    throw new HospitalityPropertyError(
      "INVALID_INPUT",
      `${fieldName} must be in 24-hour HH:MM format.`,
      400
    );
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return { hhmm: `${match[1]}:${match[2]}`, minutes: hours * 60 + minutes };
}

function toSafeReservation(record: StoredHotelReservation): SafeHotelReservation {
  const { guestIdEncryptedEnvelope, ...rest } = record;
  return {
    ...rest,
    hasGuestId: Boolean(guestIdEncryptedEnvelope),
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

export class HospitalityPropertyService {
  private static store: HospitalityPropertyStore = new PrismaHospitalityPropertyStore();

  static setStore(store: HospitalityPropertyStore): void {
    HospitalityPropertyService.store = store;
  }

  static resetStore(): void {
    HospitalityPropertyService.store = new PrismaHospitalityPropertyStore();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. HOTEL PMS (ROOMS, COUPONS, RESERVATIONS, HOUSEKEEPING)
  // ═══════════════════════════════════════════════════════════════════════════

  static async listRooms(tenantId: string): Promise<HotelRoom[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadRooms(cleanTenantId);
  }

  static async registerRoom(tenantId: string, input: RegisterHotelRoomInput): Promise<HotelRoom> {
    const cleanTenantId = validateTenantId(tenantId);
    const roomNumber = requireNonEmptyString(input?.roomNumber, "roomNumber");
    const roomType = requireNonEmptyString(input?.roomType, "roomType");
    const nightlyRateDec = toDecimal(input?.nightlyRate, "nightlyRate");
    if (nightlyRateDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "nightlyRate must be greater than 0.", 400);
    }

    const maxGuests = Number(input?.maxGuests);
    if (!Number.isInteger(maxGuests) || maxGuests < 1) {
      throw new HospitalityPropertyError("INVALID_INPUT", "maxGuests must be an integer >= 1.", 400);
    }

    const taxRateDec =
      input?.taxRatePercent !== undefined && input.taxRatePercent !== null
        ? toDecimal(input.taxRatePercent, "taxRatePercent")
        : new Decimal(0);
    if (taxRateDec.lt(0) || taxRateDec.gt(100)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "taxRatePercent must be between 0 and 100.",
        400
      );
    }

    const allowedStatuses: HotelRoomStatus[] = ["available", "occupied", "dirty", "out_of_order"];
    const status: HotelRoomStatus = input?.status ?? "available";
    if (!allowedStatuses.includes(status)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        `Invalid room status '${status}'. Expected one of: ${allowedStatuses.join(", ")}.`,
        400
      );
    }

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    if (rooms.some((r) => r.roomNumber.toLowerCase() === roomNumber.toLowerCase())) {
      throw new HospitalityPropertyError(
        "ROOM_DUPLICATE",
        `Room '${roomNumber}' is already registered in this workspace.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const room: HotelRoom = {
      id: generateId("rm"),
      tenantId: cleanTenantId,
      roomNumber,
      roomType,
      nightlyRate: roundMoney(nightlyRateDec),
      maxGuests,
      taxRatePercent: roundMoney(taxRateDec),
      status,
      floor: typeof input?.floor === "string" && input.floor.trim() ? input.floor.trim() : null,
      amenities: Array.isArray(input?.amenities)
        ? input.amenities.map((a) => String(a).trim()).filter(Boolean)
        : [],
      lastInspectedAt: status === "available" ? nowIso : null,
      lastInspectedBy: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    rooms.push(room);
    await HospitalityPropertyService.store.saveRooms(cleanTenantId, rooms);
    return room;
  }

  static async updateRoomStatus(
    tenantId: string,
    roomId: string,
    status: HotelRoomStatus
  ): Promise<HotelRoom> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanRoomId = requireNonEmptyString(roomId, "roomId");
    const allowedStatuses: HotelRoomStatus[] = ["available", "occupied", "dirty", "out_of_order"];
    if (!allowedStatuses.includes(status)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        `Invalid room status '${status}'.`,
        400
      );
    }

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    const room = rooms.find((r) => r.id === cleanRoomId);
    if (!room) {
      throw new HospitalityPropertyError("ROOM_NOT_FOUND", `Hotel room '${cleanRoomId}' not found.`, 404);
    }

    room.status = status;
    room.updatedAt = new Date().toISOString();
    await HospitalityPropertyService.store.saveRooms(cleanTenantId, rooms);
    return room;
  }

  static async listCoupons(tenantId: string): Promise<HotelCoupon[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadCoupons(cleanTenantId);
  }

  static async createCoupon(tenantId: string, input: CreateHotelCouponInput): Promise<HotelCoupon> {
    const cleanTenantId = validateTenantId(tenantId);
    const code = requireNonEmptyString(input?.code, "code").toUpperCase();
    const discountType = input?.discountType;
    if (discountType !== "percentage" && discountType !== "fixed") {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "discountType must be 'percentage' or 'fixed'.",
        400
      );
    }

    const valueDec = toDecimal(input?.value, "value");
    if (valueDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "Coupon value must be greater than 0.", 400);
    }
    if (discountType === "percentage" && valueDec.gt(100)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "Percentage discount value cannot exceed 100.",
        400
      );
    }

    const maxUses = Number(input?.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1) {
      throw new HospitalityPropertyError("INVALID_INPUT", "maxUses must be an integer >= 1.", 400);
    }

    const { iso: expiresAt } = parseIsoTimestampMs(input?.expiresAt, "expiresAt", true);

    const coupons = await HospitalityPropertyService.store.loadCoupons(cleanTenantId);
    if (coupons.some((c) => c.code === code)) {
      throw new HospitalityPropertyError(
        "COUPON_DUPLICATE",
        `Coupon code '${code}' already exists in this workspace.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const coupon: HotelCoupon = {
      id: generateId("cpn"),
      tenantId: cleanTenantId,
      code,
      discountType,
      value: roundMoney(valueDec),
      maxUses,
      usedCount: 0,
      expiresAt,
      active: input?.active !== undefined ? Boolean(input.active) : true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    coupons.push(coupon);
    await HospitalityPropertyService.store.saveCoupons(cleanTenantId, coupons);
    return coupon;
  }

  static async listReservations(tenantId: string): Promise<SafeHotelReservation[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const records = await HospitalityPropertyService.store.loadReservations(cleanTenantId);
    return records.map(toSafeReservation);
  }

  static async bookRoom(tenantId: string, input: BookHotelRoomInput): Promise<SafeHotelReservation> {
    const cleanTenantId = validateTenantId(tenantId);
    const roomId = requireNonEmptyString(input?.roomId, "roomId");
    const guestName = requireNonEmptyString(input?.guestName, "guestName");
    const guestEmail = requireNonEmptyString(input?.guestEmail, "guestEmail");

    const checkIn = parseYmdDateUtc(input?.checkInDate, "checkInDate");
    const checkOut = parseYmdDateUtc(input?.checkOutDate, "checkOutDate");
    const nightsCount = Math.round((checkOut.utcMs - checkIn.utcMs) / (24 * 60 * 60 * 1000));
    if (nightsCount < 1) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "checkOutDate must be at least 1 night after checkInDate.",
        400
      );
    }

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    const room = rooms.find((r) => r.id === roomId);
    if (!room) {
      throw new HospitalityPropertyError("ROOM_NOT_FOUND", `Hotel room '${roomId}' not found.`, 404);
    }

    if (room.status === "out_of_order") {
      throw new HospitalityPropertyError(
        "ROOM_UNAVAILABLE",
        `Room '${room.roomNumber}' is currently out of order and cannot be booked.`,
        409,
        { roomId: room.id, roomNumber: room.roomNumber, status: room.status }
      );
    }

    const guestsCount =
      input?.guestsCount !== undefined && input.guestsCount !== null ? Number(input.guestsCount) : 1;
    if (!Number.isInteger(guestsCount) || guestsCount < 1 || guestsCount > room.maxGuests) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        `guestsCount must be an integer between 1 and room maxGuests (${room.maxGuests}).`,
        400
      );
    }

    const facilityAddonDec =
      input?.facilityAddonCost !== undefined && input.facilityAddonCost !== null
        ? toDecimal(input.facilityAddonCost, "facilityAddonCost")
        : new Decimal(0);
    if (facilityAddonDec.lt(0)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "facilityAddonCost cannot be negative.",
        400
      );
    }

    const reservations = await HospitalityPropertyService.store.loadReservations(cleanTenantId);

    // Date-range overbooking guard using half-open [checkIn, checkOut) stay intervals
    const overlapping = reservations.find((existing) => {
      if (existing.roomId !== room.id) return false;
      if (existing.status === "cancelled" || existing.status === "checked_out") return false;
      const existingIn = parseYmdDateUtc(existing.checkInDate, "existing.checkInDate").utcMs;
      const existingOut = parseYmdDateUtc(existing.checkOutDate, "existing.checkOutDate").utcMs;
      return checkIn.utcMs < existingOut && checkOut.utcMs > existingIn;
    });

    if (overlapping) {
      throw new HospitalityPropertyError(
        "ROOM_UNAVAILABLE",
        `Room '${room.roomNumber}' is already booked from ${overlapping.checkInDate} to ${overlapping.checkOutDate}.`,
        409,
        {
          roomId: room.id,
          roomNumber: room.roomNumber,
          conflictingReservationId: overlapping.id,
          conflictingBookingCode: overlapping.bookingCode,
        }
      );
    }

    const nowMs = input?.nowIso
      ? parseIsoTimestampMs(input.nowIso, "nowIso").ms
      : Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Validate & apply promotional coupon if provided
    let appliedCoupon: HotelCoupon | null = null;
    const coupons = await HospitalityPropertyService.store.loadCoupons(cleanTenantId);
    const cleanCouponCode =
      typeof input?.couponCode === "string" && input.couponCode.trim()
        ? input.couponCode.trim().toUpperCase()
        : null;

    if (cleanCouponCode) {
      const found = coupons.find((c) => c.code === cleanCouponCode);
      if (!found || !found.active) {
        throw new HospitalityPropertyError(
          "COUPON_INVALID",
          `Coupon '${cleanCouponCode}' is invalid or inactive.`,
          422
        );
      }
      const couponExpiryMs = Date.parse(found.expiresAt);
      if (Number.isFinite(couponExpiryMs) && nowMs > couponExpiryMs) {
        throw new HospitalityPropertyError(
          "COUPON_EXPIRED",
          `Coupon '${cleanCouponCode}' expired on ${found.expiresAt}.`,
          410
        );
      }
      if (found.usedCount >= found.maxUses) {
        throw new HospitalityPropertyError(
          "COUPON_EXHAUSTED",
          `Coupon '${cleanCouponCode}' has reached its maximum usage limit (${found.maxUses}).`,
          422
        );
      }
      appliedCoupon = found;
    }

    // Decimal.js exact pricing: nights * rate + facilityAddons - discount + tax
    const nightlyRateDec = new Decimal(room.nightlyRate);
    const roomSubtotalDec = nightlyRateDec.mul(nightsCount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const preDiscountDec = roomSubtotalDec.plus(facilityAddonDec);

    let discountDec = new Decimal(0);
    if (appliedCoupon) {
      if (appliedCoupon.discountType === "percentage") {
        discountDec = preDiscountDec
          .mul(new Decimal(appliedCoupon.value))
          .div(100)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      } else {
        discountDec = Decimal.min(preDiscountDec, new Decimal(appliedCoupon.value)).toDecimalPlaces(
          2,
          Decimal.ROUND_HALF_UP
        );
      }
    }

    const taxableSubtotalDec = Decimal.max(new Decimal(0), preDiscountDec.minus(discountDec)).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP
    );
    const taxRateDec = new Decimal(room.taxRatePercent);
    const taxAmountDec = taxableSubtotalDec
      .mul(taxRateDec)
      .div(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalAmountDec = taxableSubtotalDec.plus(taxAmountDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    // Encrypt Guest ID / Passport Number via Tenant Credential Vault (AES-256-GCM + tenant AAD)
    const rawGuestId =
      typeof input?.guestIdNumber === "string" && input.guestIdNumber.trim()
        ? input.guestIdNumber.trim()
        : null;
    const guestIdEncryptedEnvelope = rawGuestId
      ? CredentialVaultService.encryptString(cleanTenantId, GUEST_ID_VAULT_NAMESPACE, rawGuestId)
      : null;
    const guestIdMasked = rawGuestId ? CredentialVaultService.maskSecret(rawGuestId) : null;

    const bookingYear = Number(checkIn.ymd.slice(0, 4));
    const reservation: StoredHotelReservation = {
      id: generateId("res"),
      bookingCode: generateSequentialCode("HTL", bookingYear, reservations.length),
      tenantId: cleanTenantId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      roomType: room.roomType,
      guestName,
      guestEmail,
      guestIdEncryptedEnvelope,
      guestIdMasked,
      checkInDate: checkIn.ymd,
      checkOutDate: checkOut.ymd,
      nights: nightsCount,
      guestsCount,
      nightlyRate: roundMoney(nightlyRateDec),
      roomSubtotal: roundMoney(roomSubtotalDec),
      facilityAddonCost: roundMoney(facilityAddonDec),
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      discountAmount: roundMoney(discountDec),
      taxableSubtotal: roundMoney(taxableSubtotalDec),
      taxRatePercent: roundMoney(taxRateDec),
      taxAmount: roundMoney(taxAmountDec),
      totalAmount: roundMoney(totalAmountDec),
      status: "confirmed",
      checkedInAt: null,
      checkedOutAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    reservations.push(reservation);
    await HospitalityPropertyService.store.saveReservations(cleanTenantId, reservations);

    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
      appliedCoupon.updatedAt = nowIso;
      await HospitalityPropertyService.store.saveCoupons(cleanTenantId, coupons);
    }

    return toSafeReservation(reservation);
  }

  /**
   * Authorized decryption helper verifying AES-256-GCM tenant-bound AAD on guest ID documents.
   */
  static async decryptReservationGuestId(
    tenantId: string,
    reservationId: string
  ): Promise<string | null> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanResId = requireNonEmptyString(reservationId, "reservationId");
    const reservations = await HospitalityPropertyService.store.loadReservations(cleanTenantId);
    const record = reservations.find((r) => r.id === cleanResId);
    if (!record) {
      throw new HospitalityPropertyError(
        "RESERVATION_NOT_FOUND",
        `Reservation '${cleanResId}' not found.`,
        404
      );
    }
    if (!record.guestIdEncryptedEnvelope) return null;
    return CredentialVaultService.decryptString(
      cleanTenantId,
      GUEST_ID_VAULT_NAMESPACE,
      record.guestIdEncryptedEnvelope
    );
  }

  static async checkInReservation(
    tenantId: string,
    reservationId: string
  ): Promise<{ reservation: SafeHotelReservation; room: HotelRoom }> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanResId = requireNonEmptyString(reservationId, "reservationId");

    const reservations = await HospitalityPropertyService.store.loadReservations(cleanTenantId);
    const reservation = reservations.find((r) => r.id === cleanResId);
    if (!reservation) {
      throw new HospitalityPropertyError(
        "RESERVATION_NOT_FOUND",
        `Reservation '${cleanResId}' not found.`,
        404
      );
    }

    if (reservation.status !== "confirmed") {
      throw new HospitalityPropertyError(
        "INVALID_STATE_TRANSITION",
        `Reservation '${reservation.bookingCode}' cannot be checked in from status '${reservation.status}'.`,
        409
      );
    }

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    const room = rooms.find((r) => r.id === reservation.roomId);
    if (!room) {
      throw new HospitalityPropertyError(
        "ROOM_NOT_FOUND",
        `Hotel room '${reservation.roomId}' not found.`,
        404
      );
    }

    if (room.status !== "available") {
      throw new HospitalityPropertyError(
        "ROOM_UNAVAILABLE",
        `Room '${room.roomNumber}' is currently '${room.status}' and must be 'available' before check-in.`,
        409,
        { roomId: room.id, roomStatus: room.status }
      );
    }

    const nowIso = new Date().toISOString();
    reservation.status = "checked_in";
    reservation.checkedInAt = nowIso;
    reservation.updatedAt = nowIso;

    room.status = "occupied";
    room.updatedAt = nowIso;

    await Promise.all([
      HospitalityPropertyService.store.saveReservations(cleanTenantId, reservations),
      HospitalityPropertyService.store.saveRooms(cleanTenantId, rooms),
    ]);

    return { reservation: toSafeReservation(reservation), room };
  }

  static async checkOutReservation(
    tenantId: string,
    reservationId: string
  ): Promise<{ reservation: SafeHotelReservation; room: HotelRoom }> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanResId = requireNonEmptyString(reservationId, "reservationId");

    const reservations = await HospitalityPropertyService.store.loadReservations(cleanTenantId);
    const reservation = reservations.find((r) => r.id === cleanResId);
    if (!reservation) {
      throw new HospitalityPropertyError(
        "RESERVATION_NOT_FOUND",
        `Reservation '${cleanResId}' not found.`,
        404
      );
    }

    if (reservation.status !== "checked_in") {
      throw new HospitalityPropertyError(
        "INVALID_STATE_TRANSITION",
        `Reservation '${reservation.bookingCode}' cannot be checked out from status '${reservation.status}'.`,
        409
      );
    }

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    const room = rooms.find((r) => r.id === reservation.roomId);
    if (!room) {
      throw new HospitalityPropertyError(
        "ROOM_NOT_FOUND",
        `Hotel room '${reservation.roomId}' not found.`,
        404
      );
    }

    const nowIso = new Date().toISOString();
    reservation.status = "checked_out";
    reservation.checkedOutAt = nowIso;
    reservation.updatedAt = nowIso;

    // Auto-transition physical room to "dirty" for housekeeping upon checkout
    room.status = "dirty";
    room.updatedAt = nowIso;

    await Promise.all([
      HospitalityPropertyService.store.saveReservations(cleanTenantId, reservations),
      HospitalityPropertyService.store.saveRooms(cleanTenantId, rooms),
    ]);

    return { reservation: toSafeReservation(reservation), room };
  }

  static async markRoomInspected(
    tenantId: string,
    roomId: string,
    options?: { inspectorEmployeeId?: string | null }
  ): Promise<HotelRoom> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanRoomId = requireNonEmptyString(roomId, "roomId");

    const rooms = await HospitalityPropertyService.store.loadRooms(cleanTenantId);
    const room = rooms.find((r) => r.id === cleanRoomId);
    if (!room) {
      throw new HospitalityPropertyError("ROOM_NOT_FOUND", `Hotel room '${cleanRoomId}' not found.`, 404);
    }

    if (room.status !== "dirty") {
      throw new HospitalityPropertyError(
        "INVALID_STATE_TRANSITION",
        `Room '${room.roomNumber}' must be in 'dirty' status before inspection (current: '${room.status}').`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    room.status = "available";
    room.lastInspectedAt = nowIso;
    room.lastInspectedBy =
      typeof options?.inspectorEmployeeId === "string" && options.inspectorEmployeeId.trim()
        ? options.inspectorEmployeeId.trim()
        : null;
    room.updatedAt = nowIso;

    await HospitalityPropertyService.store.saveRooms(cleanTenantId, rooms);
    return room;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. PROPERTY & LEASE MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════

  static async listPropertyUnits(tenantId: string): Promise<PropertyUnit[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadPropertyUnits(cleanTenantId);
  }

  static async registerPropertyUnit(
    tenantId: string,
    input: RegisterPropertyUnitInput
  ): Promise<PropertyUnit> {
    const cleanTenantId = validateTenantId(tenantId);
    const propertyName = requireNonEmptyString(input?.propertyName, "propertyName");
    const unitCode = requireNonEmptyString(input?.unitCode, "unitCode");
    const monthlyRentDec = toDecimal(input?.monthlyRent, "monthlyRent");
    if (monthlyRentDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "monthlyRent must be greater than 0.", 400);
    }

    const bedrooms =
      input?.bedrooms !== undefined && input.bedrooms !== null ? Number(input.bedrooms) : 1;
    if (!Number.isInteger(bedrooms) || bedrooms < 0) {
      throw new HospitalityPropertyError("INVALID_INPUT", "bedrooms must be an integer >= 0.", 400);
    }

    const areaSqft =
      input?.areaSqft !== undefined && input.areaSqft !== null ? Number(input.areaSqft) : null;
    if (areaSqft !== null && (!Number.isFinite(areaSqft) || areaSqft <= 0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "areaSqft must be a positive number.", 400);
    }

    const units = await HospitalityPropertyService.store.loadPropertyUnits(cleanTenantId);
    if (
      units.some(
        (u) =>
          u.propertyName.toLowerCase() === propertyName.toLowerCase() &&
          u.unitCode.toLowerCase() === unitCode.toLowerCase()
      )
    ) {
      throw new HospitalityPropertyError(
        "UNIT_DUPLICATE",
        `Unit '${unitCode}' in property '${propertyName}' is already registered.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const unit: PropertyUnit = {
      id: generateId("unit"),
      tenantId: cleanTenantId,
      propertyName,
      unitCode,
      unitType:
        typeof input?.unitType === "string" && input.unitType.trim()
          ? input.unitType.trim()
          : "residential",
      bedrooms,
      areaSqft,
      monthlyRent: roundMoney(monthlyRentDec),
      address: typeof input?.address === "string" && input.address.trim() ? input.address.trim() : null,
      status: "vacant",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    units.push(unit);
    await HospitalityPropertyService.store.savePropertyUnits(cleanTenantId, units);
    return unit;
  }

  static async listLeases(tenantId: string): Promise<PropertyLease[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadLeases(cleanTenantId);
  }

  static async createLease(tenantId: string, input: CreateLeaseInput): Promise<PropertyLease> {
    const cleanTenantId = validateTenantId(tenantId);
    const unitId = requireNonEmptyString(input?.unitId, "unitId");
    const tenantName = requireNonEmptyString(input?.tenantName, "tenantName");
    const monthlyRentDec = toDecimal(input?.monthlyRent, "monthlyRent");
    const securityDepositDec = toDecimal(input?.securityDeposit, "securityDeposit");

    if (monthlyRentDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "monthlyRent must be greater than 0.", 400);
    }
    if (securityDepositDec.lt(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "securityDeposit cannot be negative.", 400);
    }

    const start = parseYmdDateUtc(input?.startDate, "startDate");
    const end = parseYmdDateUtc(input?.endDate, "endDate");
    if (end.utcMs <= start.utcMs) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "Lease endDate must be strictly after startDate.",
        400
      );
    }

    const units = await HospitalityPropertyService.store.loadPropertyUnits(cleanTenantId);
    const unit = units.find((u) => u.id === unitId);
    if (!unit) {
      throw new HospitalityPropertyError("UNIT_NOT_FOUND", `Property unit '${unitId}' not found.`, 404);
    }

    const leases = await HospitalityPropertyService.store.loadLeases(cleanTenantId);
    const overlap = leases.find((existing) => {
      if (existing.unitId !== unit.id || existing.status !== "active") return false;
      const existingStart = parseYmdDateUtc(existing.startDate, "existing.startDate").utcMs;
      const existingEnd = parseYmdDateUtc(existing.endDate, "existing.endDate").utcMs;
      return start.utcMs <= existingEnd && end.utcMs >= existingStart;
    });

    if (overlap) {
      throw new HospitalityPropertyError(
        "UNIT_ALREADY_LEASED",
        `Unit '${unit.unitCode}' already has an overlapping active lease (${overlap.leaseCode}: ${overlap.startDate} to ${overlap.endDate}).`,
        409,
        { unitId: unit.id, conflictingLeaseId: overlap.id, conflictingLeaseCode: overlap.leaseCode }
      );
    }

    const nowIso = new Date().toISOString();
    const leaseYear = Number(start.ymd.slice(0, 4));
    const lease: PropertyLease = {
      id: generateId("lse"),
      leaseCode: generateSequentialCode("LSE", leaseYear, leases.length),
      tenantId: cleanTenantId,
      unitId: unit.id,
      propertyName: unit.propertyName,
      unitCode: unit.unitCode,
      tenantName,
      tenantEmail:
        typeof input?.tenantEmail === "string" && input.tenantEmail.trim()
          ? input.tenantEmail.trim()
          : null,
      monthlyRent: roundMoney(monthlyRentDec),
      securityDeposit: roundMoney(securityDepositDec),
      startDate: start.ymd,
      endDate: end.ymd,
      totalRentPaid: 0,
      status: "active",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    unit.status = "leased";
    unit.updatedAt = nowIso;

    leases.push(lease);
    await Promise.all([
      HospitalityPropertyService.store.saveLeases(cleanTenantId, leases),
      HospitalityPropertyService.store.savePropertyUnits(cleanTenantId, units),
    ]);

    return lease;
  }

  static async recordRentPayment(
    tenantId: string,
    input: RecordRentPaymentInput
  ): Promise<{ payment: RentPayment; lease: PropertyLease }> {
    const cleanTenantId = validateTenantId(tenantId);
    const leaseId = requireNonEmptyString(input?.leaseId, "leaseId");
    const periodMonth = requireNonEmptyString(input?.periodMonth, "periodMonth");
    const amountDec = toDecimal(input?.amount, "amount");
    if (amountDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "Rent payment amount must be > 0.", 400);
    }

    const leases = await HospitalityPropertyService.store.loadLeases(cleanTenantId);
    const lease = leases.find((l) => l.id === leaseId);
    if (!lease) {
      throw new HospitalityPropertyError("LEASE_NOT_FOUND", `Lease '${leaseId}' not found.`, 404);
    }

    const payments = await HospitalityPropertyService.store.loadRentPayments(cleanTenantId);
    const paidAt = input?.paidAt
      ? parseIsoTimestampMs(input.paidAt, "paidAt").iso
      : new Date().toISOString();

    const payment: RentPayment = {
      id: generateId("rpay"),
      receiptCode: generateSequentialCode("RNT", new Date(paidAt).getUTCFullYear(), payments.length),
      tenantId: cleanTenantId,
      leaseId: lease.id,
      unitId: lease.unitId,
      amount: roundMoney(amountDec),
      periodMonth,
      paymentMethod:
        typeof input?.paymentMethod === "string" && input.paymentMethod.trim()
          ? input.paymentMethod.trim()
          : "bank_transfer",
      reference:
        typeof input?.reference === "string" && input.reference.trim()
          ? input.reference.trim()
          : null,
      paidAt,
    };

    lease.totalRentPaid = roundMoney(new Decimal(lease.totalRentPaid).plus(amountDec));
    lease.updatedAt = new Date().toISOString();

    payments.push(payment);
    await Promise.all([
      HospitalityPropertyService.store.saveRentPayments(cleanTenantId, payments),
      HospitalityPropertyService.store.saveLeases(cleanTenantId, leases),
    ]);

    return { payment, lease };
  }

  static async listRentPayments(tenantId: string, leaseId?: string): Promise<RentPayment[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const payments = await HospitalityPropertyService.store.loadRentPayments(cleanTenantId);
    return leaseId ? payments.filter((p) => p.leaseId === leaseId) : payments;
  }

  static async createMaintenanceTicket(
    tenantId: string,
    input: CreateMaintenanceTicketInput
  ): Promise<PropertyMaintenanceTicket> {
    const cleanTenantId = validateTenantId(tenantId);
    const unitId = requireNonEmptyString(input?.unitId, "unitId");
    const title = requireNonEmptyString(input?.title, "title");
    const description = requireNonEmptyString(input?.description, "description");

    const allowedPriorities: MaintenancePriority[] = ["low", "medium", "high", "urgent"];
    const priority: MaintenancePriority = input?.priority ?? "medium";
    if (!allowedPriorities.includes(priority)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        `Invalid priority '${priority}'. Expected: ${allowedPriorities.join(", ")}.`,
        400
      );
    }

    const units = await HospitalityPropertyService.store.loadPropertyUnits(cleanTenantId);
    const unit = units.find((u) => u.id === unitId);
    if (!unit) {
      throw new HospitalityPropertyError("UNIT_NOT_FOUND", `Property unit '${unitId}' not found.`, 404);
    }

    const tickets = await HospitalityPropertyService.store.loadMaintenanceTickets(cleanTenantId);
    const nowIso = new Date().toISOString();
    const ticket: PropertyMaintenanceTicket = {
      id: generateId("mnt"),
      ticketCode: generateSequentialCode("MNT", new Date().getUTCFullYear(), tickets.length),
      tenantId: cleanTenantId,
      unitId: unit.id,
      leaseId:
        typeof input?.leaseId === "string" && input.leaseId.trim() ? input.leaseId.trim() : null,
      title,
      description,
      priority,
      assignedEmployeeId:
        typeof input?.assignedEmployeeId === "string" && input.assignedEmployeeId.trim()
          ? input.assignedEmployeeId.trim()
          : null,
      status: "open",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tickets.push(ticket);
    await HospitalityPropertyService.store.saveMaintenanceTickets(cleanTenantId, tickets);
    return ticket;
  }

  static async listMaintenanceTickets(tenantId: string): Promise<PropertyMaintenanceTicket[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadMaintenanceTickets(cleanTenantId);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. BEAUTY SPA & GIFT CARDS
  // ═══════════════════════════════════════════════════════════════════════════

  static async listSpaAppointments(tenantId: string): Promise<SpaAppointment[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadSpaAppointments(cleanTenantId);
  }

  static async bookSpaAppointment(
    tenantId: string,
    input: BookSpaAppointmentInput
  ): Promise<SpaAppointment> {
    const cleanTenantId = validateTenantId(tenantId);
    const therapistEmployeeId = requireNonEmptyString(
      input?.therapistEmployeeId,
      "therapistEmployeeId"
    );
    const clientName = requireNonEmptyString(input?.clientName, "clientName");
    const serviceName = requireNonEmptyString(input?.serviceName, "serviceName");

    const start = parseIsoTimestampMs(input?.startIso, "startIso");
    const durationMinutes = Number(input?.durationMinutes);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 720) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "durationMinutes must be an integer between 5 and 720.",
        400
      );
    }

    const priceDec = toDecimal(input?.price, "price");
    if (priceDec.lt(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "price cannot be negative.", 400);
    }

    const endMs = start.ms + durationMinutes * 60_000;
    const endIso = new Date(endMs).toISOString();

    const appointments = await HospitalityPropertyService.store.loadSpaAppointments(cleanTenantId);
    const conflict = appointments.find((existing) => {
      if (existing.therapistEmployeeId !== therapistEmployeeId) return false;
      if (existing.status === "cancelled") return false;
      const existingStart = Date.parse(existing.startIso);
      const existingEnd = Date.parse(existing.endIso);
      return start.ms < existingEnd && endMs > existingStart;
    });

    if (conflict) {
      throw new HospitalityPropertyError(
        "THERAPIST_BUSY",
        `Therapist '${therapistEmployeeId}' already has an appointment from ${conflict.startIso} to ${conflict.endIso}.`,
        409,
        {
          therapistEmployeeId,
          conflictingAppointmentId: conflict.id,
        }
      );
    }

    const nowIso = new Date().toISOString();
    const appointment: SpaAppointment = {
      id: generateId("spa"),
      tenantId: cleanTenantId,
      therapistEmployeeId,
      clientName,
      clientEmail:
        typeof input?.clientEmail === "string" && input.clientEmail.trim()
          ? input.clientEmail.trim()
          : null,
      serviceName,
      startIso: start.iso,
      endIso,
      durationMinutes,
      price: roundMoney(priceDec),
      status: "scheduled",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    appointments.push(appointment);
    await HospitalityPropertyService.store.saveSpaAppointments(cleanTenantId, appointments);
    return appointment;
  }

  static async listGiftCards(tenantId: string): Promise<SpaGiftCard[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadGiftCards(cleanTenantId);
  }

  static async issueGiftCard(tenantId: string, input: IssueGiftCardInput): Promise<SpaGiftCard> {
    const cleanTenantId = validateTenantId(tenantId);
    const recipientName = requireNonEmptyString(input?.recipientName, "recipientName");
    const balanceDec = toDecimal(input?.initialBalance, "initialBalance");
    if (balanceDec.lte(0)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "initialBalance must be greater than 0.",
        400
      );
    }

    const { iso: expiresAt } = parseIsoTimestampMs(input?.expiresAt, "expiresAt", true);

    const cards = await HospitalityPropertyService.store.loadGiftCards(cleanTenantId);
    const code =
      typeof input?.code === "string" && input.code.trim()
        ? input.code.trim().toUpperCase()
        : `GC-${crypto.randomBytes(2).toString("hex").toUpperCase()}-${crypto
            .randomBytes(2)
            .toString("hex")
            .toUpperCase()}`;

    if (cards.some((c) => c.code === code)) {
      throw new HospitalityPropertyError(
        "GIFT_CARD_DUPLICATE",
        `Gift card code '${code}' already exists in this workspace.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const roundedBalance = roundMoney(balanceDec);
    const card: SpaGiftCard = {
      id: generateId("gc"),
      tenantId: cleanTenantId,
      code,
      recipientName,
      recipientEmail:
        typeof input?.recipientEmail === "string" && input.recipientEmail.trim()
          ? input.recipientEmail.trim()
          : null,
      initialBalance: roundedBalance,
      remainingBalance: roundedBalance,
      expiresAt,
      status: "active",
      redemptions: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    cards.push(card);
    await HospitalityPropertyService.store.saveGiftCards(cleanTenantId, cards);
    return card;
  }

  static async redeemGiftCard(
    tenantId: string,
    input: RedeemGiftCardInput
  ): Promise<{ giftCard: SpaGiftCard; redeemedAmount: number; remainingBalance: number }> {
    const cleanTenantId = validateTenantId(tenantId);
    const code = requireNonEmptyString(input?.code, "code").toUpperCase();
    const amountDec = toDecimal(input?.amount, "amount");
    if (amountDec.lte(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "Redemption amount must be > 0.", 400);
    }

    const cards = await HospitalityPropertyService.store.loadGiftCards(cleanTenantId);
    const card = cards.find((c) => c.code === code);
    if (!card) {
      throw new HospitalityPropertyError(
        "GIFT_CARD_NOT_FOUND",
        `Gift card '${code}' was not found.`,
        404
      );
    }

    const nowMs = input?.nowIso ? parseIsoTimestampMs(input.nowIso, "nowIso").ms : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiryMs = Date.parse(card.expiresAt);

    if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
      throw new HospitalityPropertyError(
        "GIFT_CARD_EXPIRED",
        `Gift card '${code}' expired on ${card.expiresAt}.`,
        410,
        { code: card.code, expiresAt: card.expiresAt }
      );
    }

    const currentBalanceDec = new Decimal(card.remainingBalance);
    if (currentBalanceDec.lt(amountDec)) {
      throw new HospitalityPropertyError(
        "INSUFFICIENT_GIFT_CARD_BALANCE",
        `Gift card '${code}' has insufficient balance (${roundMoney(currentBalanceDec)} available, ${roundMoney(amountDec)} requested).`,
        422,
        {
          code: card.code,
          availableBalance: roundMoney(currentBalanceDec),
          requestedAmount: roundMoney(amountDec),
        }
      );
    }

    const nextBalanceDec = currentBalanceDec.minus(amountDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const redeemedAmount = roundMoney(amountDec);
    const remainingBalance = roundMoney(nextBalanceDec);

    card.remainingBalance = remainingBalance;
    card.status = nextBalanceDec.isZero() ? "redeemed" : "active";
    card.updatedAt = nowIso;
    card.redemptions.push({
      id: generateId("gcr"),
      amount: redeemedAmount,
      balanceAfter: remainingBalance,
      appointmentId:
        typeof input?.appointmentId === "string" && input.appointmentId.trim()
          ? input.appointmentId.trim()
          : null,
      note: typeof input?.note === "string" && input.note.trim() ? input.note.trim() : null,
      redeemedAt: nowIso,
    });

    await HospitalityPropertyService.store.saveGiftCards(cleanTenantId, cards);
    return { giftCard: card, redeemedAmount, remainingBalance };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. COWORKING SPACE MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════

  static async listDesks(tenantId: string): Promise<CoworkingDesk[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadCoworkingDesks(cleanTenantId);
  }

  static async registerDesk(
    tenantId: string,
    input: RegisterCoworkingDeskInput
  ): Promise<CoworkingDesk> {
    const cleanTenantId = validateTenantId(tenantId);
    const deskCode = requireNonEmptyString(input?.deskCode, "deskCode").toUpperCase();
    const name = requireNonEmptyString(input?.name, "name");

    const allowedTypes: CoworkingDeskType[] = [
      "hot_desk",
      "dedicated_desk",
      "meeting_room",
      "private_office",
    ];
    const deskType: CoworkingDeskType = input?.deskType ?? "hot_desk";
    if (!allowedTypes.includes(deskType)) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        `Invalid deskType '${deskType}'. Expected: ${allowedTypes.join(", ")}.`,
        400
      );
    }

    const capacity =
      input?.capacity !== undefined && input.capacity !== null ? Number(input.capacity) : 1;
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new HospitalityPropertyError("INVALID_INPUT", "capacity must be an integer >= 1.", 400);
    }

    const hourlyCreditsDec =
      input?.hourlyCredits !== undefined && input.hourlyCredits !== null
        ? toDecimal(input.hourlyCredits, "hourlyCredits")
        : new Decimal(1);
    if (hourlyCreditsDec.lt(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "hourlyCredits cannot be negative.", 400);
    }

    const desks = await HospitalityPropertyService.store.loadCoworkingDesks(cleanTenantId);
    if (desks.some((d) => d.deskCode === deskCode)) {
      throw new HospitalityPropertyError(
        "DESK_DUPLICATE",
        `Coworking desk '${deskCode}' is already registered.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const desk: CoworkingDesk = {
      id: generateId("dsk"),
      tenantId: cleanTenantId,
      deskCode,
      name,
      zone: typeof input?.zone === "string" && input.zone.trim() ? input.zone.trim() : "Main Floor",
      deskType,
      capacity,
      hourlyCredits: roundMoney(hourlyCreditsDec),
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    desks.push(desk);
    await HospitalityPropertyService.store.saveCoworkingDesks(cleanTenantId, desks);
    return desk;
  }

  static async listDeskReservations(tenantId: string): Promise<CoworkingReservation[]> {
    const cleanTenantId = validateTenantId(tenantId);
    return HospitalityPropertyService.store.loadCoworkingReservations(cleanTenantId);
  }

  static async reserveDesk(
    tenantId: string,
    input: ReserveCoworkingDeskInput
  ): Promise<CoworkingReservation> {
    const cleanTenantId = validateTenantId(tenantId);
    const deskId = requireNonEmptyString(input?.deskId, "deskId");
    const memberName = requireNonEmptyString(input?.memberName, "memberName");
    const date = parseYmdDateUtc(input?.dateYmd, "dateYmd");
    const start = parseTimeMinutes(input?.startTime, "startTime");
    const end = parseTimeMinutes(input?.endTime, "endTime");

    if (end.minutes <= start.minutes) {
      throw new HospitalityPropertyError(
        "INVALID_INPUT",
        "endTime must be strictly after startTime.",
        400
      );
    }

    const creditsDec = toDecimal(input?.creditsRequired, "creditsRequired");
    if (creditsDec.lt(0)) {
      throw new HospitalityPropertyError("INVALID_INPUT", "creditsRequired cannot be negative.", 400);
    }

    const desks = await HospitalityPropertyService.store.loadCoworkingDesks(cleanTenantId);
    const desk = desks.find((d) => d.id === deskId);
    if (!desk) {
      throw new HospitalityPropertyError("DESK_NOT_FOUND", `Coworking desk '${deskId}' not found.`, 404);
    }

    if (!desk.active) {
      throw new HospitalityPropertyError(
        "DESK_UNAVAILABLE",
        `Coworking desk '${desk.deskCode}' is inactive.`,
        409
      );
    }

    const reservations = await HospitalityPropertyService.store.loadCoworkingReservations(cleanTenantId);
    const overlap = reservations.find((existing) => {
      if (existing.deskId !== desk.id || existing.status === "cancelled") return false;
      if (existing.dateYmd !== date.ymd) return false;
      const existingStart = parseTimeMinutes(existing.startTime, "existing.startTime").minutes;
      const existingEnd = parseTimeMinutes(existing.endTime, "existing.endTime").minutes;
      return start.minutes < existingEnd && end.minutes > existingStart;
    });

    if (overlap) {
      throw new HospitalityPropertyError(
        "DESK_UNAVAILABLE",
        `Desk '${desk.deskCode}' is already reserved on ${date.ymd} from ${overlap.startTime} to ${overlap.endTime}.`,
        409,
        {
          deskId: desk.id,
          deskCode: desk.deskCode,
          conflictingReservationId: overlap.id,
        }
      );
    }

    const reservation: CoworkingReservation = {
      id: generateId("cwres"),
      tenantId: cleanTenantId,
      deskId: desk.id,
      deskCode: desk.deskCode,
      deskName: desk.name,
      memberName,
      memberEmail:
        typeof input?.memberEmail === "string" && input.memberEmail.trim()
          ? input.memberEmail.trim()
          : null,
      dateYmd: date.ymd,
      startTime: start.hhmm,
      endTime: end.hhmm,
      creditsRequired: roundMoney(creditsDec),
      status: "confirmed",
      createdAt: new Date().toISOString(),
    };

    reservations.push(reservation);
    await HospitalityPropertyService.store.saveCoworkingReservations(cleanTenantId, reservations);
    return reservation;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. UNIFIED 7C OVERVIEW KPIs
  // ═══════════════════════════════════════════════════════════════════════════

  static async getHospitalityOverview(tenantId: string): Promise<HospitalityPropertyOverview> {
    const cleanTenantId = validateTenantId(tenantId);
    const [
      rooms,
      coupons,
      reservations,
      units,
      leases,
      payments,
      tickets,
      appointments,
      giftCards,
      desks,
      deskReservations,
    ] = await Promise.all([
      HospitalityPropertyService.store.loadRooms(cleanTenantId),
      HospitalityPropertyService.store.loadCoupons(cleanTenantId),
      HospitalityPropertyService.store.loadReservations(cleanTenantId),
      HospitalityPropertyService.store.loadPropertyUnits(cleanTenantId),
      HospitalityPropertyService.store.loadLeases(cleanTenantId),
      HospitalityPropertyService.store.loadRentPayments(cleanTenantId),
      HospitalityPropertyService.store.loadMaintenanceTickets(cleanTenantId),
      HospitalityPropertyService.store.loadSpaAppointments(cleanTenantId),
      HospitalityPropertyService.store.loadGiftCards(cleanTenantId),
      HospitalityPropertyService.store.loadCoworkingDesks(cleanTenantId),
      HospitalityPropertyService.store.loadCoworkingReservations(cleanTenantId),
    ]);

    const nowMs = Date.now();
    const totalHotelRevenue = reservations
      .filter((r) => r.status !== "cancelled")
      .reduce((acc, r) => acc.plus(new Decimal(r.totalAmount)), new Decimal(0));

    const totalRentCollected = payments.reduce(
      (acc, p) => acc.plus(new Decimal(p.amount)),
      new Decimal(0)
    );

    const activeGiftCards = giftCards.filter(
      (c) => c.status === "active" && Date.parse(c.expiresAt) >= nowMs && c.remainingBalance > 0
    );
    const outstandingGiftCardBalance = activeGiftCards.reduce(
      (acc, c) => acc.plus(new Decimal(c.remainingBalance)),
      new Decimal(0)
    );

    const totalCreditsBooked = deskReservations
      .filter((r) => r.status !== "cancelled")
      .reduce((acc, r) => acc.plus(new Decimal(r.creditsRequired)), new Decimal(0));

    return {
      hotel: {
        totalRooms: rooms.length,
        availableRooms: rooms.filter((r) => r.status === "available").length,
        occupiedRooms: rooms.filter((r) => r.status === "occupied").length,
        dirtyRooms: rooms.filter((r) => r.status === "dirty").length,
        outOfOrderRooms: rooms.filter((r) => r.status === "out_of_order").length,
        totalReservations: reservations.length,
        activeReservations: reservations.filter(
          (r) => r.status === "confirmed" || r.status === "checked_in"
        ).length,
        totalRevenue: roundMoney(totalHotelRevenue),
        activeCoupons: coupons.filter(
          (c) => c.active && c.usedCount < c.maxUses && Date.parse(c.expiresAt) >= nowMs
        ).length,
      },
      property: {
        totalUnits: units.length,
        leasedUnits: units.filter((u) => u.status === "leased").length,
        vacantUnits: units.filter((u) => u.status === "vacant").length,
        activeLeases: leases.filter((l) => l.status === "active").length,
        totalRentCollected: roundMoney(totalRentCollected),
        openMaintenanceTickets: tickets.filter((t) => t.status !== "resolved").length,
      },
      spa: {
        totalAppointments: appointments.length,
        scheduledAppointments: appointments.filter((a) => a.status === "scheduled").length,
        totalGiftCards: giftCards.length,
        activeGiftCards: activeGiftCards.length,
        outstandingGiftCardBalance: roundMoney(outstandingGiftCardBalance),
      },
      coworking: {
        totalDesks: desks.length,
        totalReservations: deskReservations.length,
        totalCreditsBooked: roundMoney(totalCreditsBooked),
      },
    };
  }
}
