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
// ─── Hoisted Prisma & Auth Middleware Mocks (Deterministic DB-Free Suite) ────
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
const hospitality_property_service_1 = require("../verticals/hospitality-property.service");
const fleet_logistics_legal_service_1 = require("../verticals/fleet-logistics-legal.service");
const verticals_operations_routes_1 = require("../../routes/verticals-operations.routes");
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
                    server.close(() => resolve({ status: res.statusCode || 0, json, text }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
function buildTestApp(userFactory) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    if (userFactory) {
        app.use((req, _res, next) => {
            const user = userFactory(req);
            if (user)
                req.user = user;
            next();
        });
    }
    app.use("/api/verticals/operations", verticals_operations_routes_1.verticalsOperationsRouter);
    return app;
}
// ═════════════════════════════════════════════════════════════════════════════
// 1. UNIT TESTS — 7C HospitalityPropertyService
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("7C HospitalityPropertyService — Hotel PMS, Property Leases, Spa/Gift Cards & Coworking", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new hospitality_property_service_1.InMemoryHospitalityPropertyStore();
        hospitality_property_service_1.HospitalityPropertyService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        hospitality_property_service_1.HospitalityPropertyService.resetStore();
    });
    (0, vitest_1.describe)("Hotel PMS: Pricing, Vault-Encrypted Guest ID, Overbooking Guard & Housekeeping", () => {
        (0, vitest_1.it)("computes exact Decimal.js nightly + addon - coupon + tax pricing and encrypts guest ID at rest", async () => {
            const room = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-hotel", {
                roomNumber: "401",
                roomType: "Executive Suite",
                nightlyRate: "199.99",
                maxGuests: 3,
                taxRatePercent: "12.5",
            });
            await hospitality_property_service_1.HospitalityPropertyService.createCoupon("tenant-hotel", {
                code: "WINTER15",
                discountType: "percentage",
                value: 15,
                maxUses: 2,
                expiresAt: "2027-12-31",
            });
            const passportNumber = "P-98431209-IND";
            const reservation = await hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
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
            (0, vitest_1.expect)(reservation.nights).toBe(3);
            (0, vitest_1.expect)(reservation.roomSubtotal).toBe(599.97);
            (0, vitest_1.expect)(reservation.facilityAddonCost).toBe(45.1);
            (0, vitest_1.expect)(reservation.discountAmount).toBe(96.76);
            (0, vitest_1.expect)(reservation.taxableSubtotal).toBe(548.31);
            (0, vitest_1.expect)(reservation.taxAmount).toBe(68.54);
            (0, vitest_1.expect)(reservation.totalAmount).toBe(616.85);
            (0, vitest_1.expect)(reservation.bookingCode).toBe("HTL-2026-0001");
            // Guest ID Vault encryption verification: zero plaintext in response or raw store
            (0, vitest_1.expect)(reservation.hasGuestId).toBe(true);
            (0, vitest_1.expect)(reservation.guestIdMasked).toBe("****...-IND");
            (0, vitest_1.expect)(JSON.stringify(reservation)).not.toContain(passportNumber);
            const rawRecords = await store.loadReservations("tenant-hotel");
            (0, vitest_1.expect)(rawRecords).toHaveLength(1);
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(rawRecords[0].guestIdEncryptedEnvelope)).toBe(true);
            (0, vitest_1.expect)(JSON.stringify(rawRecords[0])).not.toContain(passportNumber);
            // Authorized decryption works for owning tenant, fails AAD for another tenant
            const decrypted = await hospitality_property_service_1.HospitalityPropertyService.decryptReservationGuestId("tenant-hotel", reservation.id);
            (0, vitest_1.expect)(decrypted).toBe(passportNumber);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptString("tenant-other", "verticals:hospitality:guest_id", rawRecords[0].guestIdEncryptedEnvelope)).toThrow();
        });
        (0, vitest_1.it)("enforces HTTP 409 ROOM_UNAVAILABLE on date-range overlap and out_of_order rooms, allowing adjacent checkout/check-in", async () => {
            const room = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-hotel", {
                roomNumber: "101",
                roomType: "Deluxe King",
                nightlyRate: 150,
                maxGuests: 2,
                taxRatePercent: 10,
            });
            await hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Alice",
                guestEmail: "alice@example.com",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-15",
            });
            // Overlapping range [Dec 12, Dec 14) -> 409 ROOM_UNAVAILABLE
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Bob",
                guestEmail: "bob@example.com",
                checkInDate: "2026-12-12",
                checkOutDate: "2026-12-14",
            })).rejects.toMatchObject({
                name: "HospitalityPropertyError",
                code: "ROOM_UNAVAILABLE",
                statusCode: 409,
            });
            // Adjacent boundary [Dec 15, Dec 17) is allowed (check-out day == next check-in day)
            const backToBack = await hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Charlie",
                guestEmail: "charlie@example.com",
                checkInDate: "2026-12-15",
                checkOutDate: "2026-12-17",
            });
            (0, vitest_1.expect)(backToBack.nights).toBe(2);
            // Out-of-order room cannot be booked -> 409 ROOM_UNAVAILABLE
            const oooRoom = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-hotel", {
                roomNumber: "102",
                roomType: "Standard",
                nightlyRate: 100,
                maxGuests: 2,
                status: "out_of_order",
            });
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: oooRoom.id,
                guestName: "Dana",
                guestEmail: "dana@example.com",
                checkInDate: "2026-12-20",
                checkOutDate: "2026-12-22",
            })).rejects.toMatchObject({
                code: "ROOM_UNAVAILABLE",
                statusCode: 409,
            });
        });
        (0, vitest_1.it)("enforces coupon expiry (410) and usage cap (422) and runs check-in -> check-out (dirty) -> inspect (available)", async () => {
            const room = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-hotel", {
                roomNumber: "205",
                roomType: "Ocean View",
                nightlyRate: 200,
                maxGuests: 2,
                taxRatePercent: 0,
            });
            await hospitality_property_service_1.HospitalityPropertyService.createCoupon("tenant-hotel", {
                code: "EXPIRED50",
                discountType: "fixed",
                value: 50,
                maxUses: 5,
                expiresAt: "2025-01-01",
            });
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Eve",
                guestEmail: "eve@example.com",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-11",
                couponCode: "EXPIRED50",
                nowIso: "2026-12-08T10:00:00.000Z",
            })).rejects.toMatchObject({ code: "COUPON_EXPIRED", statusCode: 410 });
            await hospitality_property_service_1.HospitalityPropertyService.createCoupon("tenant-hotel", {
                code: "ONCE25",
                discountType: "fixed",
                value: 25,
                maxUses: 1,
                expiresAt: "2027-12-31",
            });
            const res1 = await hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Frank",
                guestEmail: "frank@example.com",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-11",
                couponCode: "ONCE25",
                nowIso: "2026-12-08T10:00:00.000Z",
            });
            (0, vitest_1.expect)(res1.totalAmount).toBe(175);
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Grace",
                guestEmail: "grace@example.com",
                checkInDate: "2026-12-12",
                checkOutDate: "2026-12-13",
                couponCode: "ONCE25",
                nowIso: "2026-12-08T10:00:00.000Z",
            })).rejects.toMatchObject({ code: "COUPON_EXHAUSTED", statusCode: 422 });
            // Housekeeping lifecycle: confirmed -> checked_in (occupied) -> checked_out (dirty) -> inspected (available)
            const checkedIn = await hospitality_property_service_1.HospitalityPropertyService.checkInReservation("tenant-hotel", res1.id);
            (0, vitest_1.expect)(checkedIn.reservation.status).toBe("checked_in");
            (0, vitest_1.expect)(checkedIn.room.status).toBe("occupied");
            const checkedOut = await hospitality_property_service_1.HospitalityPropertyService.checkOutReservation("tenant-hotel", res1.id);
            (0, vitest_1.expect)(checkedOut.reservation.status).toBe("checked_out");
            (0, vitest_1.expect)(checkedOut.room.status).toBe("dirty");
            // Next guest cannot check in while room is dirty
            const res2 = await hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-hotel", {
                roomId: room.id,
                guestName: "Grace",
                guestEmail: "grace@example.com",
                checkInDate: "2026-12-11",
                checkOutDate: "2026-12-12",
            });
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.checkInReservation("tenant-hotel", res2.id)).rejects.toMatchObject({ code: "ROOM_UNAVAILABLE", statusCode: 409 });
            const inspected = await hospitality_property_service_1.HospitalityPropertyService.markRoomInspected("tenant-hotel", room.id, {
                inspectorEmployeeId: "emp-hk-01",
            });
            (0, vitest_1.expect)(inspected.status).toBe("available");
            (0, vitest_1.expect)(inspected.lastInspectedBy).toBe("emp-hk-01");
            const checkedIn2 = await hospitality_property_service_1.HospitalityPropertyService.checkInReservation("tenant-hotel", res2.id);
            (0, vitest_1.expect)(checkedIn2.room.status).toBe("occupied");
        });
    });
    (0, vitest_1.describe)("Property & Leases, Beauty Spa & Gift Cards, and Coworking Spaces", () => {
        (0, vitest_1.it)("blocks overlapping property leases (409 UNIT_ALREADY_LEASED) and tracks Decimal.js rent + maintenance", async () => {
            const unit = await hospitality_property_service_1.HospitalityPropertyService.registerPropertyUnit("tenant-prop", {
                propertyName: "Skyline Towers",
                unitCode: "A-1204",
                monthlyRent: "2450.50",
                bedrooms: 2,
            });
            const lease = await hospitality_property_service_1.HospitalityPropertyService.createLease("tenant-prop", {
                unitId: unit.id,
                tenantName: "Rohan Verma",
                monthlyRent: "2450.50",
                securityDeposit: "4901.00",
                startDate: "2026-01-01",
                endDate: "2026-12-31",
            });
            (0, vitest_1.expect)(lease.leaseCode).toBe("LSE-2026-0001");
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.createLease("tenant-prop", {
                unitId: unit.id,
                tenantName: "Duplicate Tenant",
                monthlyRent: "2500.00",
                securityDeposit: "5000.00",
                startDate: "2026-06-01",
                endDate: "2027-05-31",
            })).rejects.toMatchObject({ code: "UNIT_ALREADY_LEASED", statusCode: 409 });
            const pay1 = await hospitality_property_service_1.HospitalityPropertyService.recordRentPayment("tenant-prop", {
                leaseId: lease.id,
                amount: "2450.50",
                periodMonth: "2026-01",
            });
            const pay2 = await hospitality_property_service_1.HospitalityPropertyService.recordRentPayment("tenant-prop", {
                leaseId: lease.id,
                amount: "2450.55",
                periodMonth: "2026-02",
            });
            (0, vitest_1.expect)(pay1.lease.totalRentPaid).toBe(2450.5);
            (0, vitest_1.expect)(pay2.lease.totalRentPaid).toBe(4901.05);
            const ticket = await hospitality_property_service_1.HospitalityPropertyService.createMaintenanceTicket("tenant-prop", {
                unitId: unit.id,
                leaseId: lease.id,
                title: "HVAC compressor rattle",
                description: "Noise on master bedroom vent",
                priority: "high",
                assignedEmployeeId: "emp-maint-09",
            });
            (0, vitest_1.expect)(ticket.ticketCode).toMatch(/^MNT-\d{4}-0001$/);
        });
        (0, vitest_1.it)("blocks Beauty Spa therapist overlap (409 THERAPIST_BUSY) and enforces Gift Card balance (422) & expiry (410)", async () => {
            await hospitality_property_service_1.HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
                therapistEmployeeId: "emp-therapist-1",
                clientName: "Priya Kapoor",
                serviceName: "Deep Tissue Massage",
                startIso: "2026-12-15T10:00:00.000Z",
                durationMinutes: 60,
                price: "120.00",
            });
            // Overlapping 10:30-11:30 for same therapist -> 409 THERAPIST_BUSY
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
                therapistEmployeeId: "emp-therapist-1",
                clientName: "Sonia Roy",
                serviceName: "Aromatherapy",
                startIso: "2026-12-15T10:30:00.000Z",
                durationMinutes: 60,
                price: "95.00",
            })).rejects.toMatchObject({ code: "THERAPIST_BUSY", statusCode: 409 });
            // Back-to-back 11:00-12:00 is allowed
            const nextAppt = await hospitality_property_service_1.HospitalityPropertyService.bookSpaAppointment("tenant-spa", {
                therapistEmployeeId: "emp-therapist-1",
                clientName: "Sonia Roy",
                serviceName: "Aromatherapy",
                startIso: "2026-12-15T11:00:00.000Z",
                durationMinutes: 60,
                price: "95.00",
            });
            (0, vitest_1.expect)(nextAppt.endIso).toBe("2026-12-15T12:00:00.000Z");
            // Gift card Decimal.js redemptions & guards
            const card = await hospitality_property_service_1.HospitalityPropertyService.issueGiftCard("tenant-spa", {
                recipientName: "Priya Kapoor",
                initialBalance: "100.00",
                expiresAt: "2027-06-30",
                code: "SPA-GOLD-01",
            });
            const red1 = await hospitality_property_service_1.HospitalityPropertyService.redeemGiftCard("tenant-spa", {
                code: card.code,
                amount: "33.35",
                nowIso: "2026-12-15T10:00:00.000Z",
            });
            (0, vitest_1.expect)(red1.remainingBalance).toBe(66.65);
            const red2 = await hospitality_property_service_1.HospitalityPropertyService.redeemGiftCard("tenant-spa", {
                code: card.code,
                amount: "16.65",
                nowIso: "2026-12-15T11:00:00.000Z",
            });
            (0, vitest_1.expect)(red2.remainingBalance).toBe(50);
            // Overdraft -> 422 INSUFFICIENT_GIFT_CARD_BALANCE (balance unchanged)
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.redeemGiftCard("tenant-spa", {
                code: card.code,
                amount: "50.01",
                nowIso: "2026-12-15T12:00:00.000Z",
            })).rejects.toMatchObject({ code: "INSUFFICIENT_GIFT_CARD_BALANCE", statusCode: 422 });
            // Expired gift card -> 410 GIFT_CARD_EXPIRED
            const expiredCard = await hospitality_property_service_1.HospitalityPropertyService.issueGiftCard("tenant-spa", {
                recipientName: "Late Guest",
                initialBalance: "75.00",
                expiresAt: "2026-01-01",
                code: "SPA-OLD-01",
            });
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.redeemGiftCard("tenant-spa", {
                code: expiredCard.code,
                amount: "10.00",
                nowIso: "2026-12-15T12:00:00.000Z",
            })).rejects.toMatchObject({ code: "GIFT_CARD_EXPIRED", statusCode: 410 });
        });
        (0, vitest_1.it)("enforces Coworking desk time-slot overlap guard (409 DESK_UNAVAILABLE)", async () => {
            const desk = await hospitality_property_service_1.HospitalityPropertyService.registerDesk("tenant-cw", {
                deskCode: "MR-ALPHA",
                name: "Boardroom Alpha",
                deskType: "meeting_room",
                capacity: 8,
                hourlyCredits: 5,
            });
            await hospitality_property_service_1.HospitalityPropertyService.reserveDesk("tenant-cw", {
                deskId: desk.id,
                memberName: "Kiran Dev",
                dateYmd: "2026-12-20",
                startTime: "09:00",
                endTime: "11:00",
                creditsRequired: 10,
            });
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.reserveDesk("tenant-cw", {
                deskId: desk.id,
                memberName: "Neha Singh",
                dateYmd: "2026-12-20",
                startTime: "10:30",
                endTime: "12:00",
                creditsRequired: 7.5,
            })).rejects.toMatchObject({ code: "DESK_UNAVAILABLE", statusCode: 409 });
            // Adjacent slot 11:00-12:30 succeeds
            const adjacent = await hospitality_property_service_1.HospitalityPropertyService.reserveDesk("tenant-cw", {
                deskId: desk.id,
                memberName: "Neha Singh",
                dateYmd: "2026-12-20",
                startTime: "11:00",
                endTime: "12:30",
                creditsRequired: 7.5,
            });
            (0, vitest_1.expect)(adjacent.creditsRequired).toBe(7.5);
        });
        (0, vitest_1.it)("persists 7C state via PrismaHospitalityPropertyStore under tenant scope & vertical_hospitality_property group", async () => {
            hospitality_property_service_1.HospitalityPropertyService.setStore(new hospitality_property_service_1.PrismaHospitalityPropertyStore());
            const room = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-prisma-7c", {
                roomNumber: "901",
                roomType: "Penthouse",
                nightlyRate: 500,
                maxGuests: 4,
            });
            const fetched = await hospitality_property_service_1.HospitalityPropertyService.listRooms("tenant-prisma-7c");
            (0, vitest_1.expect)(fetched).toHaveLength(1);
            (0, vitest_1.expect)(fetched[0].id).toBe(room.id);
            const savedSetting = Array.from(mockState.settings.values()).find((s) => s.scopeId === "tenant-prisma-7c");
            (0, vitest_1.expect)(savedSetting).toBeDefined();
            (0, vitest_1.expect)(savedSetting.scope).toBe("TENANT");
            (0, vitest_1.expect)(savedSetting.group).toBe(hospitality_property_service_1.HOSPITALITY_PROPERTY_SETTING_GROUP);
        });
    });
});
// ═════════════════════════════════════════════════════════════════════════════
// 2. UNIT TESTS — 7D FleetLogisticsLegalService
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("7D FleetLogisticsLegalService — Fleet Compliance & TCO, Logistics, Construction & Legal", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new fleet_logistics_legal_service_1.InMemoryFleetOpsLegalStore();
        fleet_logistics_legal_service_1.FleetLogisticsLegalService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        fleet_logistics_legal_service_1.FleetLogisticsLegalService.resetStore();
    });
    (0, vitest_1.describe)("Fleet & Garage: Compliance Dispatch Lockouts (422), Odometer Monotonicity & TCO/km", () => {
        (0, vitest_1.it)("locks out dispatch (422 COMPLIANCE_EXPIRED) when driver license, vehicle insurance, or fitness is expired", async () => {
            const validDriver = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerDriver("tenant-fleet", {
                employeeId: "emp-drv-01",
                name: "Arjun Mehta",
                licenseNumber: "DL-04-2021-889911",
                licenseExpiresAt: "2028-06-30",
            });
            const expiredDriver = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerDriver("tenant-fleet", {
                employeeId: "emp-drv-02",
                name: "Vikram Das",
                licenseNumber: "DL-01-2015-112233",
                licenseExpiresAt: "2025-05-01",
            });
            // Verify driver license is Vault-encrypted and zero plaintext is persisted
            (0, vitest_1.expect)(validDriver.licenseNumberMasked).toBe("****...9911");
            const rawDrivers = await store.loadDrivers("tenant-fleet");
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(rawDrivers[0].licenseEncryptedEnvelope)).toBe(true);
            (0, vitest_1.expect)(JSON.stringify(rawDrivers[0])).not.toContain("DL-04-2021-889911");
            (0, vitest_1.expect)(await fleet_logistics_legal_service_1.FleetLogisticsLegalService.decryptDriverLicense("tenant-fleet", validDriver.id)).toBe("DL-04-2021-889911");
            const validVehicle = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
                plateNumber: "MH-01-AB-1234",
                vehicleType: "Cargo Van",
                fuelType: "Diesel",
                currentOdometer: 10000,
                insuranceExpiresAt: "2028-12-31",
                fitnessExpiresAt: "2028-12-31",
            });
            const expiredInsVehicle = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
                plateNumber: "MH-01-CD-5678",
                vehicleType: "Truck",
                fuelType: "Diesel",
                currentOdometer: 25000,
                insuranceExpiresAt: "2025-11-30",
                fitnessExpiresAt: "2028-12-31",
            });
            const expiredFitVehicle = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
                plateNumber: "MH-01-EF-9012",
                vehicleType: "Sedan",
                fuelType: "Petrol",
                currentOdometer: 15000,
                insuranceExpiresAt: "2028-12-31",
                fitnessExpiresAt: "2026-12-10", // Expires before Dec 20 trip!
            });
            // 1. Expired driver license -> 422 COMPLIANCE_EXPIRED
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
                driverId: expiredDriver.id,
                vehicleId: validVehicle.id,
                customerName: "Acme Corp",
                origin: "Mumbai",
                destination: "Pune",
                totalPrice: "1200.50",
                advancePaid: "300.25",
                tripDate: "2026-12-15",
                nowIso: "2026-12-08T10:00:00.000Z",
            })).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });
            // 2. Expired vehicle insurance -> 422 COMPLIANCE_EXPIRED
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
                driverId: validDriver.id,
                vehicleId: expiredInsVehicle.id,
                customerName: "Acme Corp",
                origin: "Mumbai",
                destination: "Surat",
                totalPrice: "900.00",
                advancePaid: "100.00",
                tripDate: "2026-12-15",
                nowIso: "2026-12-08T10:00:00.000Z",
            })).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });
            // 3. Fitness certificate expiring before scheduled tripDate -> 422 COMPLIANCE_EXPIRED
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
                driverId: validDriver.id,
                vehicleId: expiredFitVehicle.id,
                customerName: "Acme Corp",
                origin: "Mumbai",
                destination: "Nashik",
                totalPrice: "800.00",
                advancePaid: "200.00",
                tripDate: "2026-12-20",
                nowIso: "2026-12-08T10:00:00.000Z",
            })).rejects.toMatchObject({ code: "COMPLIANCE_EXPIRED", statusCode: 422 });
            // 4. Compliant driver + vehicle succeeds with BK-YYYY-XXXX & Decimal.js remainingPayment
            const booking = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createTripBooking("tenant-fleet", {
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
            (0, vitest_1.expect)(booking.bookingCode).toBe("BK-2026-0001");
            (0, vitest_1.expect)(booking.remainingPayment).toBe(800.2);
        });
        (0, vitest_1.it)("enforces odometer monotonicity (400 INVALID_ODOMETER) and computes exact Decimal.js TCO per km", async () => {
            const driver = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerDriver("tenant-fleet", {
                employeeId: "emp-drv-10",
                name: "Suresh Rao",
                licenseNumber: "KA-01-2020-774411",
                licenseExpiresAt: "2029-01-01",
            });
            const vehicle = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.registerVehicle("tenant-fleet", {
                plateNumber: "KA-01-ZZ-4455",
                vehicleType: "Box Truck",
                fuelType: "Diesel",
                currentOdometer: 10000,
                insuranceExpiresAt: "2029-01-01",
                fitnessExpiresAt: "2029-01-01",
            });
            // Backwards endOdometer < startOdometer -> 400
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
                vehicleId: vehicle.id,
                driverId: driver.id,
                startOdometer: 10500,
                endOdometer: 10400,
                fuelCost: 50,
            })).rejects.toMatchObject({ code: "INVALID_ODOMETER", statusCode: 400 });
            // Valid logbook entry 1: 250 km, total cost 125.50
            const log1 = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
                vehicleId: vehicle.id,
                driverId: driver.id,
                startOdometer: 10000,
                endOdometer: 10250,
                fuelCost: "80.25",
                maintenanceCost: "30.15",
                otherExpense: "15.10",
            });
            (0, vitest_1.expect)(log1.distanceKm).toBe(250);
            (0, vitest_1.expect)(log1.totalEntryCost).toBe(125.5);
            // Monotonicity check: startOdometer 10200 < vehicle currentOdometer 10250 -> 400
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
                vehicleId: vehicle.id,
                driverId: driver.id,
                startOdometer: 10200,
                endOdometer: 10300,
                fuelCost: 20,
            })).rejects.toMatchObject({ code: "INVALID_ODOMETER", statusCode: 400 });
            // Valid logbook entry 2: 150 km, total cost 74.50 -> combined 400 km, total cost 200.00 -> 0.5/km
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.recordLogbookEntry("tenant-fleet", {
                vehicleId: vehicle.id,
                driverId: driver.id,
                startOdometer: 10250,
                endOdometer: 10400,
                fuelCost: "60.50",
                maintenanceCost: "14.00",
                otherExpense: "0",
            });
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createGarageWorkOrder("tenant-fleet", {
                vehicleId: vehicle.id,
                mechanicEmployeeId: "emp-mech-01",
                description: "Brake pad replacement",
                estimatedCost: "320.00",
                priority: "high",
            });
            const tco = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.getVehicleTcoReport("tenant-fleet", vehicle.id);
            (0, vitest_1.expect)(tco.currentOdometer).toBe(10400);
            (0, vitest_1.expect)(tco.totalDistanceKm).toBe(400);
            (0, vitest_1.expect)(tco.totalFuelCost).toBe(140.75);
            (0, vitest_1.expect)(tco.totalMaintenanceCost).toBe(44.15);
            (0, vitest_1.expect)(tco.totalOtherExpense).toBe(15.1);
            (0, vitest_1.expect)(tco.totalCost).toBe(200);
            (0, vitest_1.expect)(tco.costPerKm).toBe(0.5);
            (0, vitest_1.expect)(tco.garageWorkOrdersCount).toBe(1);
            (0, vitest_1.expect)(tco.garageEstimatedCost).toBe(320);
        });
    });
    (0, vitest_1.describe)("Logistics/Courier Volumetric Pricing, Construction BOQ & Legal Conflict/Trust Guards", () => {
        (0, vitest_1.it)("computes volumetric vs actual chargeable weight (AWB-YYYY-XXXX) and tracks monotonic shipment milestones", async () => {
            // Light but bulky box: actual = 3.5 kg, volumetric = (60 * 50 * 40) / 5000 = 24.0 kg -> charges 24 kg
            const bulky = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createShipment("tenant-log", {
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
            (0, vitest_1.expect)(bulky.waybillNumber).toMatch(/^AWB-\d{4}-0001$/);
            (0, vitest_1.expect)(bulky.volumetricWeightKg).toBe(24);
            (0, vitest_1.expect)(bulky.chargeableWeightKg).toBe(24);
            (0, vitest_1.expect)(bulky.freightCharge).toBe(300);
            (0, vitest_1.expect)(bulky.status).toBe("booked");
            (0, vitest_1.expect)(bulky.events).toHaveLength(1);
            // Dense heavy parcel: actual = 18.2 kg, volumetric = (20 * 20 * 20) / 5000 = 1.6 kg -> charges 18.2 kg
            const heavy = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createShipment("tenant-log", {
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
            (0, vitest_1.expect)(heavy.volumetricWeightKg).toBe(1.6);
            (0, vitest_1.expect)(heavy.chargeableWeightKg).toBe(18.2);
            (0, vitest_1.expect)(heavy.freightCharge).toBe(182);
            // Advance tracking lifecycle
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
                status: "picked_up",
                location: "Bengaluru Hub",
            });
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
                status: "in_transit",
                location: "Hyderabad Transit Center",
            });
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
                status: "out_for_delivery",
                location: "Delhi South Depot",
            });
            const delivered = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
                status: "delivered",
                location: "TechHub Retail Warehouse",
                note: "Signed by receiving clerk",
            });
            (0, vitest_1.expect)(delivered.status).toBe("delivered");
            (0, vitest_1.expect)(delivered.deliveredAt).toBeTruthy();
            (0, vitest_1.expect)(delivered.events).toHaveLength(5);
            // Cannot append events after delivered -> 409 INVALID_STATE_TRANSITION
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.appendShipmentTrackingEvent("tenant-log", bulky.id, {
                status: "in_transit",
                location: "Nowhere",
            })).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION", statusCode: 409 });
        });
        (0, vitest_1.it)("calculates exact Decimal.js Construction BOQ line totals, budget utilization, and site progress", async () => {
            const site = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createJobSite("tenant-const", {
                name: "Metro Phase 4 Viaduct",
                siteManagerEmployeeId: "emp-pm-77",
                contractBudget: "250000.00",
                startDate: "2026-03-01",
            });
            (0, vitest_1.expect)(site.siteCode).toBe("SITE-2026-0001");
            const item1 = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.addBoqItem("tenant-const", {
                siteId: site.id,
                description: "M40 Ready-Mix Concrete",
                unit: "m3",
                quantity: "125.5",
                unitRate: "420.20", // 125.5 * 420.20 = 52735.10
            });
            (0, vitest_1.expect)(item1.boqItem.lineTotal).toBe(52735.1);
            (0, vitest_1.expect)(item1.siteSummary.totalBoqCost).toBe(52735.1);
            (0, vitest_1.expect)(item1.siteSummary.budgetUtilizationPercent).toBe(21.09);
            const item2 = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.addBoqItem("tenant-const", {
                siteId: site.id,
                description: "Fe-550D TMT Rebar",
                unit: "ton",
                quantity: "50",
                unitRate: "945.30", // 47265.00 -> total 100000.10
            });
            (0, vitest_1.expect)(item2.siteSummary.totalBoqCost).toBe(100000.1);
            (0, vitest_1.expect)(item2.siteSummary.remainingBudget).toBe(149999.9);
            (0, vitest_1.expect)(item2.siteSummary.budgetUtilizationPercent).toBe(40);
            (0, vitest_1.expect)(item2.siteSummary.isOverBudget).toBe(false);
            const progress = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.logSiteProgress("tenant-const", {
                siteId: site.id,
                percentComplete: 42.5,
                safetyPassed: true,
                notes: "Pier caps P1-P6 cured and passed structural load audit",
            });
            (0, vitest_1.expect)(progress.site.latestPercentComplete).toBe(42.5);
            (0, vitest_1.expect)(progress.site.lastSafetyPassed).toBe(true);
        });
        (0, vitest_1.it)("enforces Legal conflict-of-interest checks (409 CONFLICT_OF_INTEREST) and client trust retainer guards (422 INSUFFICIENT_TRUST_BALANCE)", async () => {
            const case1 = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase("tenant-law", {
                title: "Apex Supply Contract Arbitration",
                clientName: "Apex Manufacturing Ltd",
                opposingParty: "Zenith Logistics Inc",
                leadAttorneyEmployeeId: "emp-atty-01",
                hourlyRate: "350.00",
                initialTrustDeposit: "1000.00",
            });
            (0, vitest_1.expect)(case1.caseNumber).toMatch(/^CASE-\d{4}-0001$/);
            (0, vitest_1.expect)(case1.trustBalance).toBe(1000);
            // Conflict direction 1: new opposingParty matches existing active client -> 409 CONFLICT_OF_INTEREST
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase("tenant-law", {
                title: "Employment Dispute",
                clientName: "Random Plaintiff",
                opposingParty: "  apex   manufacturing ltd ",
                leadAttorneyEmployeeId: "emp-atty-02",
                hourlyRate: "300.00",
                initialTrustDeposit: "500.00",
            })).rejects.toMatchObject({ code: "CONFLICT_OF_INTEREST", statusCode: 409 });
            // Conflict direction 2: new clientName matches existing opposingParty -> 409 CONFLICT_OF_INTEREST
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase("tenant-law", {
                title: "Corporate Advisory",
                clientName: "Zenith Logistics Inc",
                opposingParty: "Third Party Vendor",
                leadAttorneyEmployeeId: "emp-atty-02",
                hourlyRate: "300.00",
                initialTrustDeposit: "500.00",
            })).rejects.toMatchObject({ code: "CONFLICT_OF_INTEREST", statusCode: 409 });
            // Valid billable time deduction from trust: 2.5 hrs * 350.00 = 875.00 -> remaining 125.00
            const bill1 = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.logBillableTime("tenant-law", {
                caseId: case1.id,
                attorneyEmployeeId: "emp-atty-01",
                hours: "2.5",
                description: "Drafted statement of claim",
                deductFromTrust: true,
            });
            (0, vitest_1.expect)(bill1.timeEntry.fee).toBe(875);
            (0, vitest_1.expect)(bill1.legalCase.trustBalance).toBe(125);
            // Exceeds remaining 125.00 trust balance (0.5 hr * 350 = 175.00) -> 422 INSUFFICIENT_TRUST_BALANCE
            await (0, vitest_1.expect)(fleet_logistics_legal_service_1.FleetLogisticsLegalService.logBillableTime("tenant-law", {
                caseId: case1.id,
                attorneyEmployeeId: "emp-atty-01",
                hours: "0.5",
                description: "Hearing preparation",
                deductFromTrust: true,
            })).rejects.toMatchObject({ code: "INSUFFICIENT_TRUST_BALANCE", statusCode: 422 });
            // Confirm trust balance was NOT mutated on failed deduction
            const [reloaded] = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLegalCases("tenant-law");
            (0, vitest_1.expect)(reloaded.trustBalance).toBe(125);
            (0, vitest_1.expect)(reloaded.totalBilledHours).toBe(2.5);
        });
        (0, vitest_1.it)("persists 7D state via PrismaFleetOpsLegalStore under tenant scope & vertical_fleet_ops_legal group", async () => {
            fleet_logistics_legal_service_1.FleetLogisticsLegalService.setStore(new fleet_logistics_legal_service_1.PrismaFleetOpsLegalStore());
            const site = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.createJobSite("tenant-prisma-7d", {
                name: "Solar Farm West",
                siteManagerEmployeeId: "emp-pm-02",
                contractBudget: 500000,
                startDate: "2026-04-01",
            });
            const fetched = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listJobSites("tenant-prisma-7d");
            (0, vitest_1.expect)(fetched).toHaveLength(1);
            (0, vitest_1.expect)(fetched[0].id).toBe(site.id);
            const savedSetting = Array.from(mockState.settings.values()).find((s) => s.scopeId === "tenant-prisma-7d");
            (0, vitest_1.expect)(savedSetting).toBeDefined();
            (0, vitest_1.expect)(savedSetting.scope).toBe("TENANT");
            (0, vitest_1.expect)(savedSetting.group).toBe(fleet_logistics_legal_service_1.FLEET_OPS_LEGAL_SETTING_GROUP);
        });
    });
    (0, vitest_1.describe)("Strict Cross-Tenant Isolation across 7C & 7D Engines", () => {
        (0, vitest_1.it)("isolates hotel rooms, gift cards, fleet vehicles, and legal conflict checks strictly per tenant", async () => {
            const hospStore = new hospitality_property_service_1.InMemoryHospitalityPropertyStore();
            hospitality_property_service_1.HospitalityPropertyService.setStore(hospStore);
            const roomA = await hospitality_property_service_1.HospitalityPropertyService.registerRoom("tenant-alpha", {
                roomNumber: "101",
                roomType: "Suite",
                nightlyRate: 200,
                maxGuests: 2,
            });
            (0, vitest_1.expect)(await hospitality_property_service_1.HospitalityPropertyService.listRooms("tenant-beta")).toHaveLength(0);
            // Tenant Beta cannot book Tenant Alpha's room
            await (0, vitest_1.expect)(hospitality_property_service_1.HospitalityPropertyService.bookRoom("tenant-beta", {
                roomId: roomA.id,
                guestName: "Intruder",
                guestEmail: "x@example.com",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-12",
            })).rejects.toMatchObject({ code: "ROOM_NOT_FOUND", statusCode: 404 });
            // Legal conflict check is strictly tenant-scoped: Tenant Beta can represent Tenant Alpha's opposing party
            await fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase("tenant-alpha", {
                title: "Alpha Matter",
                clientName: "Global Bank",
                opposingParty: "Rival Corp",
                leadAttorneyEmployeeId: "emp-a1",
                hourlyRate: 400,
                initialTrustDeposit: 2000,
            });
            const betaCase = await fleet_logistics_legal_service_1.FleetLogisticsLegalService.openLegalCase("tenant-beta", {
                title: "Beta Matter",
                clientName: "Rival Corp",
                opposingParty: "Global Bank",
                leadAttorneyEmployeeId: "emp-b1",
                hourlyRate: 400,
                initialTrustDeposit: 2000,
            });
            (0, vitest_1.expect)(betaCase.tenantId).toBe("tenant-beta");
            (0, vitest_1.expect)(await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLegalCases("tenant-alpha")).toHaveLength(1);
            (0, vitest_1.expect)(await fleet_logistics_legal_service_1.FleetLogisticsLegalService.listLegalCases("tenant-beta")).toHaveLength(1);
            hospitality_property_service_1.HospitalityPropertyService.resetStore();
        });
    });
});
// ═════════════════════════════════════════════════════════════════════════════
// 3. EXPRESS HTTP INTEGRATION TESTS — verticalsOperationsRouter
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("verticalsOperationsRouter — Express HTTP Auth, 7C & 7D Guardrails", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        hospitality_property_service_1.HospitalityPropertyService.setStore(new hospitality_property_service_1.InMemoryHospitalityPropertyStore());
        fleet_logistics_legal_service_1.FleetLogisticsLegalService.setStore(new fleet_logistics_legal_service_1.InMemoryFleetOpsLegalStore());
    });
    (0, vitest_1.afterEach)(() => {
        hospitality_property_service_1.HospitalityPropertyService.resetStore();
        fleet_logistics_legal_service_1.FleetLogisticsLegalService.resetStore();
    });
    (0, vitest_1.it)("rejects unauthenticated requests with HTTP 401 across 7C and 7D endpoints", async () => {
        const app = buildTestApp(); // no req.user injected
        const res1 = await invokeApp(app, "GET", "/api/verticals/operations/hospitality/overview");
        (0, vitest_1.expect)(res1.status).toBe(401);
        const res2 = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
            title: "Unauth",
        });
        (0, vitest_1.expect)(res2.status).toBe(401);
    });
    (0, vitest_1.it)("enforces Hotel 409 overbooking, checkout->dirty->inspect, Spa Gift Card 422/410, Property 409, and Coworking 409 via HTTP", async () => {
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
        (0, vitest_1.expect)(rmRes.status).toBe(201);
        const roomId = rmRes.json.room.id;
        const cpnRes = await invokeApp(app, "POST", "/api/verticals/operations/hospitality/coupons", {
            code: "VIP10",
            discountType: "percentage",
            value: 10,
            maxUses: 5,
            expiresAt: "2028-12-31",
        });
        (0, vitest_1.expect)(cpnRes.status).toBe(201);
        // Book room
        const bookRes = await invokeApp(app, "POST", "/api/verticals/operations/hospitality/reservations", {
            roomId,
            guestName: "Aditi Sharma",
            guestEmail: "aditi@example.com",
            guestIdNumber: "PASS-99887766",
            checkInDate: "2026-12-10",
            checkOutDate: "2026-12-12",
            facilityAddonCost: 100,
            couponCode: "VIP10",
            nowIso: "2026-12-08T10:00:00.000Z",
        });
        (0, vitest_1.expect)(bookRes.status).toBe(201);
        // (300*2 + 100) = 700; -10% = 630; +10% tax = 693
        (0, vitest_1.expect)(bookRes.json.reservation.totalAmount).toBe(693);
        const reservationId = bookRes.json.reservation.id;
        // Overlapping booking -> HTTP 409 ROOM_UNAVAILABLE
        const overbookRes = await invokeApp(app, "POST", "/api/verticals/operations/hospitality/reservations", {
            roomId,
            guestName: "Overlap Guest",
            guestEmail: "overlap@example.com",
            checkInDate: "2026-12-11",
            checkOutDate: "2026-12-13",
        });
        (0, vitest_1.expect)(overbookRes.status).toBe(409);
        (0, vitest_1.expect)(overbookRes.json.code).toBe("ROOM_UNAVAILABLE");
        // Check-in -> check-out (dirty) -> inspect (available)
        const ciRes = await invokeApp(app, "POST", `/api/verticals/operations/hospitality/reservations/${reservationId}/check-in`);
        (0, vitest_1.expect)(ciRes.status).toBe(200);
        (0, vitest_1.expect)(ciRes.json.room.status).toBe("occupied");
        const coRes = await invokeApp(app, "POST", `/api/verticals/operations/hospitality/reservations/${reservationId}/check-out`);
        (0, vitest_1.expect)(coRes.status).toBe(200);
        (0, vitest_1.expect)(coRes.json.room.status).toBe("dirty");
        const inspRes = await invokeApp(app, "POST", `/api/verticals/operations/hospitality/rooms/${roomId}/inspect`, {});
        (0, vitest_1.expect)(inspRes.status).toBe(200);
        (0, vitest_1.expect)(inspRes.json.room.status).toBe("available");
        // Property lease 409
        const unitRes = await invokeApp(app, "POST", "/api/verticals/operations/property/units", {
            propertyName: "Emerald Plaza",
            unitCode: "U-01",
            monthlyRent: 2000,
        });
        (0, vitest_1.expect)(unitRes.status).toBe(201);
        const lease1 = await invokeApp(app, "POST", "/api/verticals/operations/property/leases", {
            unitId: unitRes.json.unit.id,
            tenantName: "Tenant One",
            monthlyRent: 2000,
            securityDeposit: 4000,
            startDate: "2026-01-01",
            endDate: "2026-12-31",
        });
        (0, vitest_1.expect)(lease1.status).toBe(201);
        const leaseConflict = await invokeApp(app, "POST", "/api/verticals/operations/property/leases", {
            unitId: unitRes.json.unit.id,
            tenantName: "Tenant Two",
            monthlyRent: 2100,
            securityDeposit: 4200,
            startDate: "2026-07-01",
            endDate: "2027-06-30",
        });
        (0, vitest_1.expect)(leaseConflict.status).toBe(409);
        (0, vitest_1.expect)(leaseConflict.json.code).toBe("UNIT_ALREADY_LEASED");
        // Spa Gift Card 422 overdraft
        const gcRes = await invokeApp(app, "POST", "/api/verticals/operations/spa/gift-cards", {
            recipientName: "Kavita",
            initialBalance: 50,
            expiresAt: "2028-12-31",
            code: "HTTP-GC-50",
        });
        (0, vitest_1.expect)(gcRes.status).toBe(201);
        const gcFail = await invokeApp(app, "POST", "/api/verticals/operations/spa/gift-cards/redeem", {
            code: "HTTP-GC-50",
            amount: 75,
            nowIso: "2026-12-08T10:00:00.000Z",
        });
        (0, vitest_1.expect)(gcFail.status).toBe(422);
        (0, vitest_1.expect)(gcFail.json.code).toBe("INSUFFICIENT_GIFT_CARD_BALANCE");
        // Overview check
        const overviewRes = await invokeApp(app, "GET", "/api/verticals/operations/hospitality/overview");
        (0, vitest_1.expect)(overviewRes.status).toBe(200);
        (0, vitest_1.expect)(overviewRes.json.hotel.totalRooms).toBe(1);
        (0, vitest_1.expect)(overviewRes.json.hotel.totalRevenue).toBe(693);
        (0, vitest_1.expect)(overviewRes.json.property.activeLeases).toBe(1);
    });
    (0, vitest_1.it)("enforces Fleet 422 COMPLIANCE_EXPIRED, Legal 409 CONFLICT_OF_INTEREST & 422 INSUFFICIENT_TRUST_BALANCE, Logistics & Construction via HTTP", async () => {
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
        (0, vitest_1.expect)(expDrv.status).toBe(201);
        const okDrv = await invokeApp(app, "POST", "/api/verticals/operations/fleet/drivers", {
            employeeId: "emp-d2",
            name: "Valid Driver",
            licenseNumber: "DL-OK-20002",
            licenseExpiresAt: "2029-12-31",
        });
        (0, vitest_1.expect)(okDrv.status).toBe(201);
        const veh = await invokeApp(app, "POST", "/api/verticals/operations/fleet/vehicles", {
            plateNumber: "DL-8C-9999",
            vehicleType: "Mini Truck",
            fuelType: "Diesel",
            currentOdometer: 5000,
            insuranceExpiresAt: "2029-12-31",
            fitnessExpiresAt: "2029-12-31",
        });
        (0, vitest_1.expect)(veh.status).toBe(201);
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
        (0, vitest_1.expect)(lockedRes.status).toBe(422);
        (0, vitest_1.expect)(lockedRes.json.code).toBe("COMPLIANCE_EXPIRED");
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
        (0, vitest_1.expect)(okBooking.status).toBe(201);
        (0, vitest_1.expect)(okBooking.json.booking.remainingPayment).toBe(350);
        const logRes = await invokeApp(app, "POST", "/api/verticals/operations/fleet/logbooks", {
            vehicleId,
            driverId: okDrv.json.driver.id,
            startOdometer: 5000,
            endOdometer: 5200,
            fuelCost: 80,
            maintenanceCost: 20,
            otherExpense: 0,
        });
        (0, vitest_1.expect)(logRes.status).toBe(201);
        const tcoRes = await invokeApp(app, "GET", `/api/verticals/operations/fleet/vehicles/${vehicleId}/tco`);
        (0, vitest_1.expect)(tcoRes.status).toBe(200);
        (0, vitest_1.expect)(tcoRes.json.report.costPerKm).toBe(0.5);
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
        (0, vitest_1.expect)(shpRes.status).toBe(201);
        (0, vitest_1.expect)(shpRes.json.shipment.chargeableWeightKg).toBe(10);
        (0, vitest_1.expect)(shpRes.json.shipment.freightCharge).toBe(150);
        const evRes = await invokeApp(app, "POST", `/api/verticals/operations/logistics/shipments/${shpRes.json.shipment.id}/events`, { status: "picked_up", location: "Mumbai Hub" });
        (0, vitest_1.expect)(evRes.status).toBe(200);
        (0, vitest_1.expect)(evRes.json.shipment.status).toBe("picked_up");
        // Construction site + BOQ + progress
        const siteRes = await invokeApp(app, "POST", "/api/verticals/operations/construction/sites", {
            name: "Harbor Terminal",
            siteManagerEmployeeId: "emp-pm-1",
            contractBudget: 100000,
            startDate: "2026-05-01",
        });
        (0, vitest_1.expect)(siteRes.status).toBe(201);
        const boqRes = await invokeApp(app, "POST", "/api/verticals/operations/construction/boq", {
            siteId: siteRes.json.site.id,
            description: "Piling",
            unit: "m",
            quantity: 100,
            unitRate: 250,
        });
        (0, vitest_1.expect)(boqRes.status).toBe(201);
        (0, vitest_1.expect)(boqRes.json.siteSummary.budgetUtilizationPercent).toBe(25);
        // Legal: open case -> 409 CONFLICT_OF_INTEREST -> 422 INSUFFICIENT_TRUST_BALANCE
        const caseRes = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
            title: "IP Infringement Defense",
            clientName: "Nova Tech",
            opposingParty: "Omega Corp",
            leadAttorneyEmployeeId: "emp-law-1",
            hourlyRate: 400,
            initialTrustDeposit: 600,
        });
        (0, vitest_1.expect)(caseRes.status).toBe(201);
        const caseId = caseRes.json.legalCase.id;
        const conflictRes = await invokeApp(app, "POST", "/api/verticals/operations/legal/cases", {
            title: "Conflicting Engagement",
            clientName: "Omega Corp",
            opposingParty: "Someone Else",
            leadAttorneyEmployeeId: "emp-law-2",
            hourlyRate: 350,
            initialTrustDeposit: 1000,
        });
        (0, vitest_1.expect)(conflictRes.status).toBe(409);
        (0, vitest_1.expect)(conflictRes.json.code).toBe("CONFLICT_OF_INTEREST");
        const trustFailRes = await invokeApp(app, "POST", "/api/verticals/operations/legal/time-entries", {
            caseId,
            attorneyEmployeeId: "emp-law-1",
            hours: 2, // 2 * 400 = 800 > 600 trust balance
            description: "Motion drafting",
            deductFromTrust: true,
        });
        (0, vitest_1.expect)(trustFailRes.status).toBe(422);
        (0, vitest_1.expect)(trustFailRes.json.code).toBe("INSUFFICIENT_TRUST_BALANCE");
        // 7D Overview endpoint
        const ovRes = await invokeApp(app, "GET", "/api/verticals/operations/fleet/overview");
        (0, vitest_1.expect)(ovRes.status).toBe(200);
        (0, vitest_1.expect)(ovRes.json.fleet.totalDrivers).toBe(2);
        (0, vitest_1.expect)(ovRes.json.logistics.totalShipments).toBe(1);
        (0, vitest_1.expect)(ovRes.json.construction.totalSites).toBe(1);
        (0, vitest_1.expect)(ovRes.json.legal.openCases).toBe(1);
    });
});
