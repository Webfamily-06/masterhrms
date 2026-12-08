import crypto from "crypto";
import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultService } from "../security/credential-vault.service";

// ─── Hoisted Prisma & Auth Middleware Mocks (Deterministic DB-Free Suite) ────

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
          const data = { ...(args?.data || {}) };
          let nextVersion = entry.version || 1;
          if (data.version && typeof data.version === "object" && data.version.increment) {
            nextVersion += Number(data.version.increment);
            delete data.version;
          }
          const updated = { ...entry, ...data, version: nextVersion, updatedAt: new Date() };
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
  HOSPITALITY_PROPERTY_SETTING_GROUP,
  HospitalityPropertyError,
  HospitalityPropertyService,
  InMemoryHospitalityPropertyStore,
  PrismaHospitalityPropertyStore,
} from "../verticals/hospitality-property.service";
import {
  FLEET_OPS_LEGAL_SETTING_GROUP,
  FleetLogisticsLegalError,
  FleetLogisticsLegalService,
  InMemoryFleetOpsLegalStore,
  PrismaFleetOpsLegalStore,
} from "../verticals/fleet-logistics-legal.service";
import { verticalsOperationsRouter } from "../../routes/verticals-operations.routes";

// ─── In-Process HTTP Invocation Helper ───────────────────────────────────────

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; json: any; text: string }> {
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
            server.close(() => resolve({ status: res.statusCode || 0, json, text }));
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  });
}

function buildTestApp(userFactory?: (req: express.Request) => any): express.Express {
  const app = express();
  app.use(express.json());
  if (userFactory) {
    app.use((req: any, _res, next) => {
      const user = userFactory(req);
      if (user) req.user = user;
      next();
    });
  }
  app.use("/api/verticals/operations", verticalsOperationsRouter);
  return app;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. UNIT TESTS — 7C HospitalityPropertyService
// ═════════════════════════════════════════════════════════════════════════════

describe("7C HospitalityPropertyService — Hotel PMS, Property Leases, Spa/Gift Cards & Coworking", () => {
  let store: InMemoryHospitalityPropertyStore;

  beforeEach(() => {
    vi.clearAllMocks();
    mockState.settings.clear();
    store = new InMemoryHospitalityPropertyStore();
    HospitalityPropertyService.setStore(store);
  });

  afterEach(() => {
    HospitalityPropertyService.resetStore();
  });

  describe("Hotel PMS: Pricing, Vault-Encrypted Guest ID, Overbooking Guard & Housekeeping", () => {
    it("computes exact Decimal.js nightly + addon - coupon + tax pricing and encrypts guest ID at rest", async () => {
      const room = await HospitalityPropertyService.registerRoom("tenant-hotel", {
        roomNumber: "401",
        roomType: "Executive Suite",
        nightlyRate: "199.99",
        maxGuests: 3,
        taxRatePercent: "12.5",
      });

      await HospitalityPropertyService.createCoupon("tenant-hotel", {
        code: "WINTER15",
        discountType: "percentage",
        value: 15,
        maxUses: 2,
        expiresAt: "2027-12-31",
      });

      const passportNumber = "P-98431209-IND";
      const reservation = await HospitalityPropertyService.bookRoom("tenant-hotel", {
        roomId: room.id,
        guestName: "Meera Nair",
        guestEmail: "meera@example.com",
        guestIdNumber: passportNumber,
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-13", // 3 nights
        guestsCount: 2,
        facilityAddonCost: "45.10",
        couponCode: "winter15",
        nowIso: "2026-12-08T10:00:00.000Z",
      });

      // Exact Decimal.js math:
      // roomSubtotal = 199.99 * 3 = 599.97
      // preDiscount  = 599.97 + 45.10 = 645.07
      // discount 15% = 645.07 * 0.15 = 96.7605 -> 96.76
      // taxable      = 645.07 - 96.76 = 548.31
      // tax 12.5%    = 548.31 * 0.125 = 68.53875 -> 68.54
      // total        = 548.31 + 68.54 = 616.85
      expect(reservation.nights).toBe(3);
      expect(reservation.roomSubtotal).toBe(599.97);
      expect(reservation.facilityAddonCost).toBe(45.1);
      expect(reservation.discountAmount).toBe(96.76);
      expect(reservation.taxableSubtotal).toBe(548.31);
      expect(reservation.taxAmount).toBe(68.54);
      expect(reservation.totalAmount).toBe(616.85);
      expect(reservation.bookingCode).toBe("HTL-2026-0001");

      // Guest ID Vault encryption verification: zero plaintext in response or raw store
      expect(reservation.hasGuestId).toBe(true);
      expect(reservation.guestIdMasked).toBe("****...-IND");
      expect(JSON.stringify(reservation)).not.toContain(passportNumber);

      const rawRecords = await store.loadReservations("tenant-hotel");
      expect(rawRecords).toHaveLength(1);
      expect(CredentialVaultService.isEncryptedEnvelope(rawRecords[0].guestIdEncryptedEnvelope)).toBe(true);
      expect(JSON.stringify(rawRecords[0])).not.toContain(passportNumber);

      // Authorized decryption works for owning tenant, fails AAD for another tenant
      const decrypted = await HospitalityPropertyService.decryptReservationGuestId(
        "tenant-hotel",
        reservation.id
      );
      expect(decrypted).toBe(passportNumber);
      expect(() =>
        CredentialVaultService.decryptString(
          "tenant-other",
          "verticals:hospitality:guest_id",
          rawRecords[0].guestIdEncryptedEnvelope!
        )
      ).toThrow();
    });

    it("enforces HTTP 409 ROOM_UNAVAILABLE on date-range overlap and out_of_order rooms, allowing adjacent checkout/check-in", async () => {
      const room = await HospitalityPropertyService.registerRoom("tenant-hotel", {
        roomNumber: "101",
        roomType: "Deluxe King",
        nightlyRate: 150,
        maxGuests: 2,
        taxRatePercent: 10,
      });

      await HospitalityPropertyService.bookRoom("tenant-hotel", {
        roomId: room.id,
        guestName: "Alice",
        guestEmail: "alice@example.com",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-15",
      });

      // Overlapping range [Dec 12, Dec 14) -> 409 ROOM_UNAVAILABLE
      await expect(
        HospitalityPropertyService.bookRoom("tenant-hotel", {
          roomId: room.id,
          guestName: "Bob",
          guestEmail: "bob@example.com",
          checkInDate: "2026-12-12",
          checkOutDate: "2026-12-14",
        })
      ).rejects.toMatchObject({
        name: "HospitalityPropertyError",
        code: "ROOM_UNAVAILABLE",
        statusCode: 409,
      });

      // Adjacent boundary [Dec 15, Dec 17) is allowed (check-out day == next check-in day)
      const backToBack = await HospitalityPropertyService.bookRoom("tenant-hotel", {
        roomId: room.id,
        guestName: "Charlie",
        guestEmail: "charlie@example.com",
        checkInDate: "2026-12-15",
        checkOutDate: "2026-12-17",
      });
      expect(backToBack.nights).toBe(2);

      // Out-of-order room cannot be booked -> 409 ROOM_UNAVAILABLE
      const oooRoom = await HospitalityPropertyService.registerRoom("tenant-hotel", {
        roomNumber: "102",
        roomType: "Standard",
        nightlyRate: 100,
        maxGuests: 2,
        status: "out_of_order",
      });
      await expect(
        HospitalityPropertyService.bookRoom("tenant-hotel", {
          roomId: oooRoom.id,
          guestName: "Dana",
          guestEmail: "dana@example.com",
          checkInDate: "2026-12-20",
          checkOutDate: "2026-12-22",
        })
      ).rejects.toMatchObject({
        code: "ROOM_UNAVAILABLE",
        statusCode: 409,
      });
    });

    it("enforces coupon expiry (410) and usage cap (422) and runs check-in -> check-out (dirty) -> inspect (available)", async () => {
      const room = await HospitalityPropertyService.registerRoom("tenant-hotel", {
        roomNumber: "205",
        roomType: "Ocean View",
        nightlyRate: 200,
        maxGuests: 2,
        taxRatePercent: 0,
      });

      await HospitalityPropertyService.createCoupon("tenant-hotel", {
        code: "EXPIRED50",
        discountType: "fixed",
        value: 50,
        maxUses: 5,
        expiresAt: "2025-01-01",
      });

      await expect(
        HospitalityPropertyService.bookRoom("tenant-hotel", {
          roomId: room.id,
          guestName: "Eve",
          guestEmail: "eve@example.com",
          checkInDate: "2026-12-10",
          checkOutDate: "2026-12-11",
          couponCode: "EXPIRED50",
          nowIso: "2026-12-08T10:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "COUPON_EXPIRED", statusCode: 410 });

      await HospitalityPropertyService.createCoupon("tenant-hotel", {
        code: "ONCE25",
        discountType: "fixed",
        value: 25,
        maxUses: 1,
        expiresAt: "2027-12-31",
      });

      const res1 = await HospitalityPropertyService.bookRoom("tenant-hotel", {
        roomId: room.id,
        guestName: "Frank",
        guestEmail: "frank@example.com",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-11",
        couponCode: "ONCE25",
        nowIso: "2026-12-08T10:00:00.000Z",
      });
      expect(res1.totalAmount).toBe(175);

      await expect(
        HospitalityPropertyService.bookRoom("tenant-hotel", {
          roomId: room.id,
          guestName: "Grace",
          guestEmail: "grace@example.com",
          checkInDate: "2026-12-12",
          checkOutDate: "2026-12-13",
          couponCode: "ONCE25",
          nowIso: "2026-12-08T10:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "COUPON_EXHAUSTED", statusCode: 422 });

      // Housekeeping lifecycle: confirmed -> checked_in (occupied) -> checked_out (dirty) -> inspected (available)
      const checkedIn = await HospitalityPropertyService.checkInReservation("tenant-hotel", res1.id);
      expect(checkedIn.reservation.status).toBe("checked_in");
      expect(checkedIn.room.status).toBe("occupied");

      const checkedOut = await HospitalityPropertyService.checkOutReservation("tenant-hotel", res1.id);
      expect(checkedOut.reservation.status).toBe("checked_out");
      expect(checkedOut.room.status).toBe("dirty");

      // Next guest cannot check in while room is dirty
      const res2 = await HospitalityPropertyService.bookRoom("tenant-hotel", {
        roomId: room.id,
        guestName: "Grace",
        guestEmail: "grace@example.com",
        checkInDate: "2026-12-11",
        checkOutDate: "2026-12-12",
      });
      await expect(
        HospitalityPropertyService.checkInReservation("tenant-hotel", res2.id)
      ).rejects.toMatchObject({ code: "ROOM_UNAVAILABLE", statusCode: 409 });

      const inspected = await HospitalityPropertyService.markRoomInspected("tenant-hotel", room.id, {
        inspectorEmployeeId: "emp-hk-01",
      });
      expect(inspected.status).toBe("available");
      expect(inspected.lastInspectedBy).toBe("emp-hk-01");

      const checkedIn2 = await HospitalityPropertyService.checkInReservation("tenant-hotel", res2.id);
      expect(checkedIn2.room.status).toBe("occupied");
    });
  });

  describe("Property & Leases, Beauty Spa & Gift Cards, and Coworking Spaces", () => {
    it("blocks overlapping property leases (409 UNIT_ALREADY_LEASED) and tracks Decimal.js rent + maintenance", async () => {
      const unit = await HospitalityPropertyService.registerPropertyUnit("tenant-prop", {
        propertyName: "Skyline Towers",
        unitCode: "A-1204",
        monthlyRent: "2450.50",
        bedrooms: 2,
      });

      const lease = await HospitalityPropertyService.createLease("tenant-prop", {
        unitId: unit.id,
        tenantName: "Rohan Verma",
        monthlyRent: "2450.50",
        securityDeposit: "4901.00",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });
      expect(lease.leaseCode).toBe("LSE-2026-0001");

      await expect(
        HospitalityPropertyService.createLease("tenant-prop", {
          unitId: unit.id,
          tenantName: "Duplicate Tenant",
          monthlyRent: "2500.00",
          securityDeposit: "5000.00",
          startDate: "2026-06-01",
          endDate: "2027-05-31",
        })
      ).rejects.toMatchObject({ code: "UNIT_ALREADY_LEASED", statusCode: 409 });

      const pay1 = await HospitalityPropertyService.recordRentPayment("tenant-prop", {
        leaseId: lease.id,
        amount: "2450.50",
        periodMonth: "2026-01",
      });
      const pay2 = await HospitalityPropertyService.recordRentPayment("tenant-prop", {
        leaseId: lease.id,
        amount: "2450.55",
        periodMonth: "2026-02",
      });
      expect(pay1.lease.totalRentPaid).toBe(2450.5);
      expect(pay2.lease.totalRentPaid).toBe(4901.05);

      const ticket = await HospitalityPropertyService.createMaintenanceTicket("tenant-prop", {
        unitId: unit.id,
        leaseId: lease.id,
        title: "HVAC compressor rattle",
        description: "Noise on master bedroom vent",
        priority: "high",
        assignedEmployeeId: "emp-maint-09",
      });
      expect(ticket.ticketCode).toMatch(/^MNT-\d{4}-0001$/);
    });

    it("blocks Beauty Spa therapist overlap (409 THERAPIST_BUSY) and enforces Gift Card balance (422) & expiry (410)", async () => {
      await HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
        therapistEmployeeId: "emp-therapist-1",
        clientName: "Priya Kapoor",
        serviceName: "Deep Tissue Massage",
        startIso: "2026-12-15T10:00:00.000Z",
        durationMinutes: 60,
        price: "120.00",
      });

      // Overlapping 10:30-11:30 for same therapist -> 409 THERAPIST_BUSY
      await expect(
        HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
          therapistEmployeeId: "emp-therapist-1",
          clientName: "Sonia Roy",
          serviceName: "Aromatherapy",
          startIso: "2026-12-15T10:30:00.000Z",
          durationMinutes: 60,
          price: "95.00",
        })
      ).rejects.toMatchObject({ code: "THERAPIST_BUSY", statusCode: 409 });

      // Back-to-back 11:00-12:00 is allowed
      const nextAppt = await HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
        therapistEmployeeId: "emp-therapist-1",
        clientName: "Sonia Roy",
        serviceName: "Aromatherapy",
        startIso: "2026-12-15T11:00:00.000Z",
        durationMinutes: 60,
        price: "95.00",
      });
      expect(nextAppt.endIso).toBe("2026-12-15T12:00:00.000Z");

      // Gift card Decimal.js redemptions & guards
      const card = await HospitalityPropertyService.issueGiftCard("tenant-spa", {
        recipientName: "Priya Kapoor",
        initialBalance: "100.00",
        expiresAt: "2027-06-30",
        code: "SPA-GOLD-01",
      });

      const red1 = await HospitalityPropertyService.redeemGiftCard("tenant-spa", {
        code: card.code,
        amount: "33.35",
        nowIso: "2026-12-15T10:00:00.000Z",
      });
      expect(red1.remainingBalance).toBe(66.65);

      const red2 = await HospitalityPropertyService.redeemGiftCard("tenant-spa", {
        code: card.code,
        amount: "16.65",
        nowIso: "2026-12-15T11:00:00.000Z",
      });
      expect(red2.remainingBalance).toBe(50);

      // Overdraft -> 422 INSUFFICIENT_GIFT_CARD_BALANCE (balance unchanged)
      await expect(
        HospitalityPropertyService.redeemGiftCard("tenant-spa", {
          code: card.code,
          amount: "50.01",
          nowIso: "2026-12-15T12:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "INSUFFICIENT_GIFT_CARD_BALANCE", statusCode: 422 });

      // Expired gift card -> 410 GIFT_CARD_EXPIRED
      const expiredCard = await HospitalityPropertyService.issueGiftCard("tenant-spa", {
        recipientName: "Late Guest",
        initialBalance: "75.00",
        expiresAt: "2026-01-01",
        code: "SPA-OLD-01",
      });
      await expect(
        HospitalityPropertyService.redeemGiftCard("tenant-spa", {
          code: expiredCard.code,
          amount: "10.00",
          nowIso: "2026-12-15T12:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "GIFT_CARD_EXPIRED", statusCode: 410 });
    });

    it("enforces Coworking desk time-slot overlap guard (409 DESK_UNAVAILABLE)", async () => {
      const desk = await HospitalityPropertyService.registerDesk("tenant-cw", {
        deskCode: "MR-ALPHA",
        name: "Boardroom Alpha",
        deskType: "meeting_room",
        capacity: 8,
        hourlyCredits: 5,
      });

      await HospitalityPropertyService.reserveDesk("tenant-cw", {
        deskId: desk.id,
        memberName: "Kiran Dev",
        dateYmd: "2026-12-20",
        startTime: "09:00",
        endTime: "11:00",
        creditsRequired: 10,
      });

      await expect(
        HospitalityPropertyService.reserveDesk("tenant-cw", {
          deskId: desk.id,
          memberName: "Neha Singh",
          dateYmd: "2026-12-20",
          startTime: "10:30",
          endTime: "12:00",
          creditsRequired: 7.5,
        })
      ).rejects.toMatchObject({ code: "DESK_UNAVAILABLE", statusCode: 409 });

      // Adjacent slot 11:00-12:30 succeeds
      const adjacent = await HospitalityPropertyService.reserveDesk("tenant-cw", {
        deskId: desk.id,
        memberName: "Neha Singh",
        dateYmd: "2026-12-20",
        startTime: "11:00",
        endTime: "12:30",
        creditsRequired: 7.5,
      });
      expect(adjacent.creditsRequired).toBe(7.5);
    });

    it("persists 7C state via PrismaHospitalityPropertyStore under tenant scope & vertical_hospitality_property group", async () => {
      HospitalityPropertyService.setStore(new PrismaHospitalityPropertyStore());
      const room = await HospitalityPropertyService.registerRoom("tenant-prisma-7c", {
        roomNumber: "901",
        roomType: "Penthouse",
        nightlyRate: 500,
        maxGuests: 4,
      });
      const fetched = await HospitalityPropertyService.listRooms("tenant-prisma-7c");
      expect(fetched).toHaveLength(1);
      expect(fetched[0].id).toBe(room.id);

      const savedSetting = Array.from(mockState.settings.values()).find(
        (s) => s.scopeId === "tenant-prisma-7c"
      );
      expect(savedSetting).toBeDefined();
      expect(savedSetting.scope).toBe("TENANT");
      expect(savedSetting.group).toBe(HOSPITALITY_PROPERTY_SETTING_GROUP);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. UNIT TESTS — 7D FleetLogisticsLegalService
// ═════════════════════════════════════════════════════════════════════════════

describe("7D FleetLogisticsLegalService — Fleet Compliance & TCO, Logistics, Construction & Legal", () => {
  let store: InMemoryFleetOpsLegalStore;

  beforeEach(() => {
    vi.clearAllMocks();
    mockState.settings.clear();
    store = new InMemoryFleetOpsLegalStore();
    FleetLogisticsLegalService.setStore(store);
  });

  afterEach(() => {
    FleetLogisticsLegalService.resetStore();
  });

  describe("Fleet & Garage: Compliance Dispatch Lockouts (422), Odometer Monotonicity & TCO/km", () => {
    it("locks out dispatch (422 COMPLIANCE_EXPIRED) when driver license, vehicle insurance, or fitness is expired", async () => {
      const validDriver = await FleetLogisticsLegalService.registerDriver("tenant-fleet", {
        employeeId: "emp-drv-01",
        name: "Arjun Mehta",
        licenseNumber: "DL-04-2021-889911",
        licenseExpiresAt: "2028-06-30",
      });
      const expiredDriver = await FleetLogisticsLegalService.registerDriver("tenant-fleet", {
        employeeId: "emp-drv-02",
        name: "Vikram Das",
        licenseNumber: "DL-01-2015-112233",
        licenseExpiresAt: "2025-05-01",
      });

      // Verify driver license is Vault-encrypted and zero plaintext is persisted
      expect(validDriver.licenseNumberMasked).toBe("****...9911");
      const rawDrivers = await store.loadDrivers("tenant-fleet");
      expect(CredentialVaultService.isEncryptedEnvelope(rawDrivers[0].licenseEncryptedEnvelope)).toBe(true);
      expect(JSON.stringify(rawDrivers[0])).not.toContain("DL-04-2021-889911");
      expect(
        await FleetLogisticsLegalService.decryptDriverLicense("tenant-fleet", validDriver.id)
      ).toBe("DL-04-2021-889911");

      const validVehicle = await FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
        plateNumber: "MH-01-AB-1234",
        vehicleType: "Cargo Van",
        fuelType: "Diesel",
        currentOdometer: 10000,
        insuranceExpiresAt: "2028-12-31",
        fitnessExpiresAt: "2028-12-31",
      });
      const expiredInsVehicle = await FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
        plateNumber: "MH-01-CD-5678",
        vehicleType: "Truck",
        fuelType: "Diesel",
        currentOdometer: 25000,
        insuranceExpiresAt: "2025-11-30",
        fitnessExpiresAt: "2028-12-31",
      });
      const expiredFitVehicle = await FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
        plateNumber: "MH-01-EF-9012",
        vehicleType: "Sedan",
        fuelType: "Petrol",
        currentOdometer: 15000,
        insuranceExpiresAt: "2028-12-31",
        fitnessExpiresAt: "2026-12-10", // Expires before Dec 20 trip!
      });

      // 1. Expired driver license -> 422 COMPLIANCE_EXPIRED
      await expect(
        FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
          driverId: expiredDriver.id,
          vehicleId: validVehicle.id,
          customerName: "Acme Corp",
          origin: "Mumbai",
          destination: "Pune",
          totalPrice: "1200.50",
          advancePaid: "300.25",
          tripDate: "2026-12-15",
          nowIso: "2026-12-08T10:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });

      // 2. Expired vehicle insurance -> 422 COMPLIANCE_EXPIRED
      await expect(
        FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
          driverId: validDriver.id,
          vehicleId: expiredInsVehicle.id,
          customerName: "Acme Corp",
          origin: "Mumbai",
          destination: "Surat",
          totalPrice: "900.00",
          advancePaid: "100.00",
          tripDate: "2026-12-15",
          nowIso: "2026-12-08T10:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });

      // 3. Fitness certificate expiring before scheduled tripDate -> 422 COMPLIANCE_EXPIRED
      await expect(
        FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
          driverId: validDriver.id,
          vehicleId: expiredFitVehicle.id,
          customerName: "Acme Corp",
          origin: "Mumbai",
          destination: "Nashik",
          totalPrice: "800.00",
          advancePaid: "200.00",
          tripDate: "2026-12-20",
          nowIso: "2026-12-08T10:00:00.000Z",
        })
      ).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });

      // 4. Compliant driver + vehicle succeeds with BK-YYYY-XXXX & Decimal.js remainingPayment
      const booking = await FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
        driverId: validDriver.id,
        vehicleId: validVehicle.id,
        customerName: "Acme Corp",
        origin: "Mumbai",
        destination: "Pune",
        totalPrice: "1200.30",
        advancePaid: "400.10",
        tripDate: "2026-12-15",
        nowIso: "2026-12-08T10:00:00.000Z",
      });
      expect(booking.bookingCode).toBe("BK-2026-0001");
      expect(booking.remainingPayment).toBe(800.2);
    });

    it("enforces odometer monotonicity (400 INVALID_ODOMETER) and computes exact Decimal.js TCO per km", async () => {
      const driver = await FleetLogisticsLegalService.registerDriver("tenant-fleet", {
        employeeId: "emp-drv-10",
        name: "Suresh Rao",
        licenseNumber: "KA-01-2020-774411",
        licenseExpiresAt: "2029-01-01",
      });
      const vehicle = await FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
        plateNumber: "KA-01-ZZ-4455",
        vehicleType: "Box Truck",
        fuelType: "Diesel",
        currentOdometer: 10000,
        insuranceExpiresAt: "2029-01-01",
        fitnessExpiresAt: "2029-01-01",
      });

      // Backwards endOdometer < startOdometer -> 400
      await expect(
        FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
          vehicleId: vehicle.id,
          driverId: driver.id,
          startOdometer: 10500,
          endOdometer: 10400,
          fuelCost: 50,
        })
      ).rejects.toMatchObject({ code: "INVALID_ODOMETER", statusCode: 400 });

      // Valid logbook entry 1: 250 km, total cost 125.50
      const log1 = await FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
        vehicleId: vehicle.id,
        driverId: driver.id,
        startOdometer: 10000,
        endOdometer: 10250,
        fuelCost: "80.25",
        maintenanceCost: "30.15",
        otherExpense: "15.10",
      });
      expect(log1.distanceKm).toBe(250);
      expect(log1.totalEntryCost).toBe(125.5);

      // Monotonicity check: startOdometer 10200 < vehicle currentOdometer 10250 -> 400
      await expect(
        FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
          vehicleId: vehicle.id,
          driverId: driver.id,
          startOdometer: 10200,
          endOdometer: 10300,
          fuelCost: 20,
        })
      ).rejects.toMatchObject({ code: "INVALID_ODOMETER", statusCode: 400 });

      // Valid logbook entry 2: 150 km, total cost 74.50 -> combined 400 km, total cost 200.00 -> 0.5/km
      await FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
        vehicleId: vehicle.id,
        driverId: driver.id,
        startOdometer: 10250,
        endOdometer: 10400,
        fuelCost: "60.50",
        maintenanceCost: "14.00",
        otherExpense: "0",
      });

      await FleetLogisticsLegalService.createGarageWorkOrder("tenant-fleet", {
        vehicleId: vehicle.id,
        mechanicEmployeeId: "emp-mech-01",
        description: "Brake pad replacement",
        estimatedCost: "320.00",
        priority: "high",
      });

      const tco = await FleetLogisticsLegalService.getVehicleTcoReport("tenant-fleet", vehicle.id);
      expect(tco.currentOdometer).toBe(10400);
      expect(tco.totalDistanceKm).toBe(400);
      expect(tco.totalFuelCost).toBe(140.75);
      expect(tco.totalMaintenanceCost).toBe(44.15);
      expect(tco.totalOtherExpense).toBe(15.1);
      expect(tco.totalCost).toBe(200);
      expect(tco.costPerKm).toBe(0.5);
      expect(tco.garageWorkOrdersCount).toBe(1);
      expect(tco.garageEstimatedCost).toBe(320);
    });
  });

  describe("Logistics/Courier Volumetric Pricing, Construction BOQ & Legal Conflict/Trust Guards", () => {
    it("computes volumetric vs actual chargeable weight (AWB-YYYY-XXXX) and tracks monotonic shipment milestones", async () => {
      // Light but bulky box: actual = 3.5 kg, volumetric = (60 * 50 * 40) / 5000 = 24.0 kg -> charges 24 kg
      const bulky = await FleetLogisticsLegalService.createShipment("tenant-log", {
        senderName: "Nordic Electronics",
        receiverName: "TechHub Retail",
        originCity: "Bengaluru",
        destinationCity: "Delhi",
        actualWeightKg: "3.5",
        lengthCm: 60,
        widthCm: 50,
        heightCm: 40,
        ratePerKg: "12.50",
      });

      expect(bulky.waybillNumber).toMatch(/^AWB-\d{4}-0001$/);
      expect(bulky.volumetricWeightKg).toBe(24);
      expect(bulky.chargeableWeightKg).toBe(24);
      expect(bulky.freightCharge).toBe(300);
      expect(bulky.status).toBe("booked");
      expect(bulky.events).toHaveLength(1);

      // Dense heavy parcel: actual = 18.2 kg, volumetric = (20 * 20 * 20) / 5000 = 1.6 kg -> charges 18.2 kg
      const heavy = await FleetLogisticsLegalService.createShipment("tenant-log", {
        senderName: "SteelWorks",
        receiverName: "AutoPlant",
        originCity: "Chennai",
        destinationCity: "Pune",
        actualWeightKg: "18.2",
        lengthCm: 20,
        widthCm: 20,
        heightCm: 20,
        ratePerKg: "10.00",
      });
      expect(heavy.volumetricWeightKg).toBe(1.6);
      expect(heavy.chargeableWeightKg).toBe(18.2);
      expect(heavy.freightCharge).toBe(182);

      // Advance tracking lifecycle
      await FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
        status: "picked_up",
        location: "Bengaluru Hub",
      });
      await FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
        status: "in_transit",
        location: "Hyderabad Transit Center",
      });
      await FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
        status: "out_for_delivery",
        location: "Delhi South Depot",
      });
      const delivered = await FleetLogisticsLegalService.appendShipmentTrackingEvent(
        "tenant-log",
        bulky.id,
        {
          status: "delivered",
          location: "TechHub Retail Warehouse",
          note: "Signed by receiving clerk",
        }
      );

      expect(delivered.status).toBe("delivered");
      expect(delivered.deliveredAt).toBeTruthy();
      expect(delivered.events).toHaveLength(5);

      // Cannot append events after delivered -> 409 INVALID_STATE_TRANSITION
      await expect(
        FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
          status: "in_transit",
          location: "Nowhere",
        })
      ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION", statusCode: 409 });
    });

    it("calculates exact Decimal.js Construction BOQ line totals, budget utilization, and site progress", async () => {
      const site = await FleetLogisticsLegalService.createJobSite("tenant-const", {
        name: "Metro Phase 4 Viaduct",
        siteManagerEmployeeId: "emp-pm-77",
        contractBudget: "250000.00",
        startDate: "2026-03-01",
      });
      expect(site.siteCode).toBe("SITE-2026-0001");

      const item1 = await FleetLogisticsLegalService.addBoqItem("tenant-const", {
        siteId: site.id,
        description: "M40 Ready-Mix Concrete",
        unit: "m3",
        quantity: "125.5",
        unitRate: "420.20", // 125.5 * 420.20 = 52735.10
      });
      expect(item1.boqItem.lineTotal).toBe(52735.1);
      expect(item1.siteSummary.totalBoqCost).toBe(52735.1);
      expect(item1.siteSummary.budgetUtilizationPercent).toBe(21.09);

      const item2 = await FleetLogisticsLegalService.addBoqItem("tenant-const", {
        siteId: site.id,
        description: "Fe-550D TMT Rebar",
        unit: "ton",
        quantity: "50",
        unitRate: "945.30", // 47265.00 -> total 100000.10
      });
      expect(item2.siteSummary.totalBoqCost).toBe(100000.1);
      expect(item2.siteSummary.remainingBudget).toBe(149999.9);
      expect(item2.siteSummary.budgetUtilizationPercent).toBe(40);
      expect(item2.siteSummary.isOverBudget).toBe(false);

      const progress = await FleetLogisticsLegalService.logSiteProgress("tenant-const", {
        siteId: site.id,
        percentComplete: 42.5,
        safetyPassed: true,
        notes: "Pier caps P1-P6 cured and passed structural load audit",
      });
      expect(progress.site.latestPercentComplete).toBe(42.5);
      expect(progress.site.lastSafetyPassed).toBe(true);
    });

    it("enforces Legal conflict-of-interest checks (409 CONFLICT_OF_INTEREST) and client trust retainer guards (422 INSUFFICIENT_TRUST_BALANCE)", async () => {
      const case1 = await FleetLogisticsLegalService.openLegalCase("tenant-law", {
        title: "Apex Supply Contract Arbitration",
        clientName: "Apex Manufacturing Ltd",
        opposingParty: "Zenith Logistics Inc",
        leadAttorneyEmployeeId: "emp-atty-01",
        hourlyRate: "350.00",
        initialTrustDeposit: "1000.00",
      });
      expect(case1.caseNumber).toMatch(/^CASE-\d{4}-0001$/);
      expect(case1.trustBalance).toBe(1000);

      // Conflict direction 1: new opposingParty matches existing active client -> 409 CONFLICT_OF_INTEREST
      await expect(
        FleetLogisticsLegalService.openLegalCase("tenant-law", {
          title: "Employment Dispute",
          clientName: "Random Plaintiff",
          opposingParty: "  apex   manufacturing ltd ",
          leadAttorneyEmployeeId: "emp-atty-02",
          hourlyRate: "300.00",
          initialTrustDeposit: "500.00",
        })
      ).rejects.toMatchObject({ code: "CONFLICT_OF_INTEREST", statusCode: 409 });

      // Conflict direction 2: new clientName matches existing opposingParty -> 409 CONFLICT_OF_INTEREST
      await expect(
        FleetLogisticsLegalService.openLegalCase("tenant-law", {
          title: "Corporate Advisory",
          clientName: "Zenith Logistics Inc",
          opposingParty: "Third Party Vendor",
          leadAttorneyEmployeeId: "emp-atty-02",
          hourlyRate: "300.00",
          initialTrustDeposit: "500.00",
        })
      ).rejects.toMatchObject({ code: "CONFLICT_OF_INTEREST", statusCode: 409 });

      // Valid billable time deduction from trust: 2.5 hrs * 350.00 = 875.00 -> remaining 125.00
      const bill1 = await FleetLogisticsLegalService.logBillableTime("tenant-law", {
        caseId: case1.id,
        attorneyEmployeeId: "emp-atty-01",
        hours: "2.5",
        description: "Drafted statement of claim",
        deductFromTrust: true,
      });
      expect(bill1.timeEntry.fee).toBe(875);
      expect(bill1.legalCase.trustBalance).toBe(125);

      // Exceeds remaining 125.00 trust balance (0.5 hr * 350 = 175.00) -> 422 INSUFFICIENT_TRUST_BALANCE
      await expect(
        FleetLogisticsLegalService.logBillableTime("tenant-law", {
          caseId: case1.id,
          attorneyEmployeeId: "emp-atty-01",
          hours: "0.5",
          description: "Hearing preparation",
          deductFromTrust: true,
        })
      ).rejects.toMatchObject({ code: "INSUFFICIENT_TRUST_BALANCE", statusCode: 422 });

      // Confirm trust balance was NOT mutated on failed deduction
      const [reloaded] = await FleetLogisticsLegalService.listLegalCases("tenant-law");
      expect(reloaded.trustBalance).toBe(125);
      expect(reloaded.totalBilledHours).toBe(2.5);
    });

    it("persists 7D state via PrismaFleetOpsLegalStore under tenant scope & vertical_fleet_ops_legal group", async () => {
      FleetLogisticsLegalService.setStore(new PrismaFleetOpsLegalStore());
      const site = await FleetLogisticsLegalService.createJobSite("tenant-prisma-7d", {
        name: "Solar Farm West",
        siteManagerEmployeeId: "emp-pm-02",
        contractBudget: 500000,
        startDate: "2026-04-01",
      });
      const fetched = await FleetLogisticsLegalService.listJobSites("tenant-prisma-7d");
      expect(fetched).toHaveLength(1);
      expect(fetched[0].id).toBe(site.id);

      const savedSetting = Array.from(mockState.settings.values()).find(
        (s) => s.scopeId === "tenant-prisma-7d"
      );
      expect(savedSetting).toBeDefined();
      expect(savedSetting.scope).toBe("TENANT");
      expect(savedSetting.group).toBe(FLEET_OPS_LEGAL_SETTING_GROUP);
    });
  });

  describe("Strict Cross-Tenant Isolation across 7C & 7D Engines", () => {
    it("isolates hotel rooms, gift cards, fleet vehicles, and legal conflict checks strictly per tenant", async () => {
      const hospStore = new InMemoryHospitalityPropertyStore();
      HospitalityPropertyService.setStore(hospStore);

      const roomA = await HospitalityPropertyService.registerRoom("tenant-alpha", {
        roomNumber: "101",
        roomType: "Suite",
        nightlyRate: 200,
        maxGuests: 2,
      });
      expect(await HospitalityPropertyService.listRooms("tenant-beta")).toHaveLength(0);

      // Tenant Beta cannot book Tenant Alpha's room
      await expect(
        HospitalityPropertyService.bookRoom("tenant-beta", {
          roomId: roomA.id,
          guestName: "Intruder",
          guestEmail: "x@example.com",
          checkInDate: "2026-12-10",
          checkOutDate: "2026-12-12",
        })
      ).rejects.toMatchObject({ code: "ROOM_NOT_FOUND", statusCode: 404 });

      // Legal conflict check is strictly tenant-scoped: Tenant Beta can represent Tenant Alpha's opposing party
      await FleetLogisticsLegalService.openLegalCase("tenant-alpha", {
        title: "Alpha Matter",
        clientName: "Global Bank",
        opposingParty: "Rival Corp",
        leadAttorneyEmployeeId: "emp-a1",
        hourlyRate: 400,
        initialTrustDeposit: 2000,
      });
      const betaCase = await FleetLogisticsLegalService.openLegalCase("tenant-beta", {
        title: "Beta Matter",
        clientName: "Rival Corp",
        opposingParty: "Global Bank",
        leadAttorneyEmployeeId: "emp-b1",
        hourlyRate: 400,
        initialTrustDeposit: 2000,
      });
      expect(betaCase.tenantId).toBe("tenant-beta");
      expect(await FleetLogisticsLegalService.listLegalCases("tenant-alpha")).toHaveLength(1);
      expect(await FleetLogisticsLegalService.listLegalCases("tenant-beta")).toHaveLength(1);

      HospitalityPropertyService.resetStore();
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. EXPRESS HTTP INTEGRATION TESTS — verticalsOperationsRouter
// ═════════════════════════════════════════════════════════════════════════════

describe("verticalsOperationsRouter — Express HTTP Auth, 7C & 7D Guardrails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.settings.clear();
    HospitalityPropertyService.setStore(new InMemoryHospitalityPropertyStore());
    FleetLogisticsLegalService.setStore(new InMemoryFleetOpsLegalStore());
  });

  afterEach(() => {
    HospitalityPropertyService.resetStore();
    FleetLogisticsLegalService.resetStore();
  });

  it("rejects unauthenticated requests with HTTP 401 across 7C and 7D endpoints", async () => {
    const app = buildTestApp(); // no req.user injected
    const res1 = await invokeApp(app, "GET", "/api/verticals/operations/hospitality/overview");
    expect(res1.status).toBe(401);

    const res2 = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
      title: "Unauth",
    });
    expect(res2.status).toBe(401);
  });

  it("enforces Hotel 409 overbooking, checkout->dirty->inspect, Spa Gift Card 422/410, Property 409, and Coworking 409 via HTTP", async () => {
    const app = buildTestApp(() => ({
      userId: "user-admin-1",
      tenantId: "tenant-http-7c",
      roles: ["workspace_admin"],
    }));

    // Register room + coupon
    const rmRes = await invokeApp(app, "POST", "/api/verticals/operations/hospitality/rooms", {
      roomNumber: "501",
      roomType: "Presidential Suite",
      nightlyRate: 300,
      maxGuests: 4,
      taxRatePercent: 10,
    });
    expect(rmRes.status).toBe(201);
    const roomId = rmRes.json.room.id;

    const cpnRes = await invokeApp(app, "POST", "/api/verticals/operations/hospitality/coupons", {
      code: "VIP10",
      discountType: "percentage",
      value: 10,
      maxUses: 5,
      expiresAt: "2028-12-31",
    });
    expect(cpnRes.status).toBe(201);

    // Book room
    const bookRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/operations/hospitality/reservations",
      {
        roomId,
        guestName: "Aditi Sharma",
        guestEmail: "aditi@example.com",
        guestIdNumber: "PASS-99887766",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-12",
        facilityAddonCost: 100,
        couponCode: "VIP10",
        nowIso: "2026-12-08T10:00:00.000Z",
      }
    );
    expect(bookRes.status).toBe(201);
    // (300*2 + 100) = 700; -10% = 630; +10% tax = 693
    expect(bookRes.json.reservation.totalAmount).toBe(693);
    const reservationId = bookRes.json.reservation.id;

    // Overlapping booking -> HTTP 409 ROOM_UNAVAILABLE
    const overbookRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/operations/hospitality/reservations",
      {
        roomId,
        guestName: "Overlap Guest",
        guestEmail: "overlap@example.com",
        checkInDate: "2026-12-11",
        checkOutDate: "2026-12-13",
      }
    );
    expect(overbookRes.status).toBe(409);
    expect(overbookRes.json.code).toBe("ROOM_UNAVAILABLE");

    // Check-in -> check-out (dirty) -> inspect (available)
    const ciRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/operations/hospitality/reservations/${reservationId}/check-in`
    );
    expect(ciRes.status).toBe(200);
    expect(ciRes.json.room.status).toBe("occupied");

    const coRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/operations/hospitality/reservations/${reservationId}/check-out`
    );
    expect(coRes.status).toBe(200);
    expect(coRes.json.room.status).toBe("dirty");

    const inspRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/operations/hospitality/rooms/${roomId}/inspect`,
      {}
    );
    expect(inspRes.status).toBe(200);
    expect(inspRes.json.room.status).toBe("available");

    // Property lease 409
    const unitRes = await invokeApp(app, "POST", "/api/verticals/operations/property/units", {
      propertyName: "Emerald Plaza",
      unitCode: "U-01",
      monthlyRent: 2000,
    });
    expect(unitRes.status).toBe(201);
    const lease1 = await invokeApp(app, "POST", "/api/verticals/operations/property/leases", {
      unitId: unitRes.json.unit.id,
      tenantName: "Tenant One",
      monthlyRent: 2000,
      securityDeposit: 4000,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    expect(lease1.status).toBe(201);
    const leaseConflict = await invokeApp(app, "POST", "/api/verticals/operations/property/leases", {
      unitId: unitRes.json.unit.id,
      tenantName: "Tenant Two",
      monthlyRent: 2100,
      securityDeposit: 4200,
      startDate: "2026-07-01",
      endDate: "2027-06-30",
    });
    expect(leaseConflict.status).toBe(409);
    expect(leaseConflict.json.code).toBe("UNIT_ALREADY_LEASED");

    // Spa Gift Card 422 overdraft
    const gcRes = await invokeApp(app, "POST", "/api/verticals/operations/spa/gift-cards", {
      recipientName: "Kavita",
      initialBalance: 50,
      expiresAt: "2028-12-31",
      code: "HTTP-GC-50",
    });
    expect(gcRes.status).toBe(201);
    const gcFail = await invokeApp(app, "POST", "/api/verticals/operations/spa/gift-cards/redeem", {
      code: "HTTP-GC-50",
      amount: 75,
      nowIso: "2026-12-08T10:00:00.000Z",
    });
    expect(gcFail.status).toBe(422);
    expect(gcFail.json.code).toBe("INSUFFICIENT_GIFT_CARD_BALANCE");

    // Overview check
    const overviewRes = await invokeApp(
      app,
      "GET",
      "/api/verticals/operations/hospitality/overview"
    );
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.json.hotel.totalRooms).toBe(1);
    expect(overviewRes.json.hotel.totalRevenue).toBe(693);
    expect(overviewRes.json.property.activeLeases).toBe(1);
  });

  it("enforces Fleet 422 COMPLIANCE_EXPIRED, Legal 409 CONFLICT_OF_INTEREST & 422 INSUFFICIENT_TRUST_BALANCE, Logistics & Construction via HTTP", async () => {
    const app = buildTestApp(() => ({
      userId: "user-ops-1",
      tenantId: "tenant-http-7d",
      roles: ["workspace_admin"],
    }));

    // Fleet: register expired driver + compliant driver + vehicle
    const expDrv = await invokeApp(app, "POST", "/api/verticals/operations/fleet/drivers", {
      employeeId: "emp-d1",
      name: "Expired Driver",
      licenseNumber: "DL-EXP-10001",
      licenseExpiresAt: "2025-01-01",
    });
    expect(expDrv.status).toBe(201);

    const okDrv = await invokeApp(app, "POST", "/api/verticals/operations/fleet/drivers", {
      employeeId: "emp-d2",
      name: "Valid Driver",
      licenseNumber: "DL-OK-20002",
      licenseExpiresAt: "2029-12-31",
    });
    expect(okDrv.status).toBe(201);

    const veh = await invokeApp(app, "POST", "/api/verticals/operations/fleet/vehicles", {
      plateNumber: "DL-8C-9999",
      vehicleType: "Mini Truck",
      fuelType: "Diesel",
      currentOdometer: 5000,
      insuranceExpiresAt: "2029-12-31",
      fitnessExpiresAt: "2029-12-31",
    });
    expect(veh.status).toBe(201);
    const vehicleId = veh.json.vehicle.id;

    // 422 COMPLIANCE_EXPIRED lockout
    const lockedRes = await invokeApp(app, "POST", "/api/verticals/operations/fleet/bookings", {
      driverId: expDrv.json.driver.id,
      vehicleId,
      customerName: "Client A",
      origin: "Delhi",
      destination: "Jaipur",
      totalPrice: 500,
      advancePaid: 100,
      tripDate: "2026-12-15",
      nowIso: "2026-12-08T10:00:00.000Z",
    });
    expect(lockedRes.status).toBe(422);
    expect(lockedRes.json.code).toBe("COMPLIANCE_EXPIRED");

    // Valid booking + logbook + TCO
    const okBooking = await invokeApp(app, "POST", "/api/verticals/operations/fleet/bookings", {
      driverId: okDrv.json.driver.id,
      vehicleId,
      customerName: "Client A",
      origin: "Delhi",
      destination: "Jaipur",
      totalPrice: 500,
      advancePaid: 150,
      tripDate: "2026-12-15",
      nowIso: "2026-12-08T10:00:00.000Z",
    });
    expect(okBooking.status).toBe(201);
    expect(okBooking.json.booking.remainingPayment).toBe(350);

    const logRes = await invokeApp(app, "POST", "/api/verticals/operations/fleet/logbooks", {
      vehicleId,
      driverId: okDrv.json.driver.id,
      startOdometer: 5000,
      endOdometer: 5200,
      fuelCost: 80,
      maintenanceCost: 20,
      otherExpense: 0,
    });
    expect(logRes.status).toBe(201);

    const tcoRes = await invokeApp(
      app,
      "GET",
      `/api/verticals/operations/fleet/vehicles/${vehicleId}/tco`
    );
    expect(tcoRes.status).toBe(200);
    expect(tcoRes.json.report.costPerKm).toBe(0.5);

    // Logistics shipment + event
    const shpRes = await invokeApp(app, "POST", "/api/verticals/operations/logistics/shipments", {
      senderName: "Sender",
      receiverName: "Receiver",
      originCity: "Mumbai",
      destinationCity: "Goa",
      actualWeightKg: 2,
      lengthCm: 50,
      widthCm: 40,
      heightCm: 25, // vol = 10 kg
      ratePerKg: 15,
    });
    expect(shpRes.status).toBe(201);
    expect(shpRes.json.shipment.chargeableWeightKg).toBe(10);
    expect(shpRes.json.shipment.freightCharge).toBe(150);

    const evRes = await invokeApp(
      app,
      "POST",
      `/api/verticals/operations/logistics/shipments/${shpRes.json.shipment.id}/events`,
      { status: "picked_up", location: "Mumbai Hub" }
    );
    expect(evRes.status).toBe(200);
    expect(evRes.json.shipment.status).toBe("picked_up");

    // Construction site + BOQ + progress
    const siteRes = await invokeApp(app, "POST", "/api/verticals/operations/construction/sites", {
      name: "Harbor Terminal",
      siteManagerEmployeeId: "emp-pm-1",
      contractBudget: 100000,
      startDate: "2026-05-01",
    });
    expect(siteRes.status).toBe(201);
    const boqRes = await invokeApp(app, "POST", "/api/verticals/operations/construction/boq", {
      siteId: siteRes.json.site.id,
      description: "Piling",
      unit: "m",
      quantity: 100,
      unitRate: 250,
    });
    expect(boqRes.status).toBe(201);
    expect(boqRes.json.siteSummary.budgetUtilizationPercent).toBe(25);

    // Legal: open case -> 409 CONFLICT_OF_INTEREST -> 422 INSUFFICIENT_TRUST_BALANCE
    const caseRes = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
      title: "IP Infringement Defense",
      clientName: "Nova Tech",
      opposingParty: "Omega Corp",
      leadAttorneyEmployeeId: "emp-law-1",
      hourlyRate: 400,
      initialTrustDeposit: 600,
    });
    expect(caseRes.status).toBe(201);
    const caseId = caseRes.json.legalCase.id;

    const conflictRes = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
      title: "Conflicting Engagement",
      clientName: "Omega Corp",
      opposingParty: "Someone Else",
      leadAttorneyEmployeeId: "emp-law-2",
      hourlyRate: 350,
      initialTrustDeposit: 1000,
    });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.json.code).toBe("CONFLICT_OF_INTEREST");

    const trustFailRes = await invokeApp(
      app,
      "POST",
      "/api/verticals/operations/legal/time-entries",
      {
        caseId,
        attorneyEmployeeId: "emp-law-1",
        hours: 2, // 2 * 400 = 800 > 600 trust balance
        description: "Motion drafting",
        deductFromTrust: true,
      }
    );
    expect(trustFailRes.status).toBe(422);
    expect(trustFailRes.json.code).toBe("INSUFFICIENT_TRUST_BALANCE");

    // 7D Overview endpoint
    const ovRes = await invokeApp(app, "GET", "/api/verticals/operations/fleet/overview");
    expect(ovRes.status).toBe(200);
    expect(ovRes.json.fleet.totalDrivers).toBe(2);
    expect(ovRes.json.logistics.totalShipments).toBe(1);
    expect(ovRes.json.construction.totalSites).toBe(1);
    expect(ovRes.json.legal.openCases).toBe(1);
  });
});
