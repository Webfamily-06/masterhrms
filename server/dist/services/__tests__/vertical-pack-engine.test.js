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
                    const updated = { ...entry, ...data, version: (entry.version || 1) + 1, updatedAt: new Date() };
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
const vertical_pack_blueprints_1 = require("../verticals/vertical-pack-blueprints");
const vertical_pack_engine_service_1 = require("../verticals/vertical-pack-engine.service");
const verticals_packs_routes_1 = require("../../routes/verticals-packs.routes");
// ─── Authoritative List of All 93 WorkDo Industrial Slugs ────────────────────
const EXPECTED_93_WORKDO_SLUGS = [
    "agriculture-management-dash-saas-add-on",
    "art-showcase-dash-saas-add-on",
    "audit-inspection-dash-saas-add-on",
    "bakery-store-dash-saas-add-on",
    "beauty-spa-management-dash-saas-add-on",
    "beverages-production-system-dash-saas-add-on",
    "blog-article-dash-saas-add-on",
    "blood-bank-dash-saas-add-on",
    "boutique-and-designer-studio-dash-saas-add-on",
    "car-dealership-dash-saas-add-on",
    "catering-management-dash-saas-add-on",
    "cctv-and-security-system-dash-saas-add-on",
    "childcare-management-dash-saas-add-on",
    "cleaning-management-dash-saas-add-on",
    "cmms-dash-saas-add-on",
    "commission-dash-saas-add-on",
    "consignment-management-system-dash-saas-add-on",
    "construction-management-dash-saas-add-on",
    "consultancy-dash-saas-add-on",
    "courier-management-dash-saas-add-on",
    "coworking-space-management-dash-saas-add-on",
    "dairy-and-cattle-management-dash-saas-add-on",
    "dance-academy-dash-saas-add-on",
    "diet-nutrition-consultant-dash-saas-add-on",
    "digital-certificate-dash-saas-add-on",
    "dj-and-orchestra-management-dash-saas-add-on",
    "driving-school-dash-saas-add-on",
    "ebook-dash-saas-add-on",
    "elderly-care-management-dash-saas-add-on",
    "equipment-rental-dash-saas-add-on",
    "events-management-dash-saas-add-on",
    "fire-safety-dash-saas-add-on",
    "fix-equipment-dash-saas-add-on",
    "fleet-dash-saas-add-on",
    "franchise-management-dash-saas-add-on",
    "freelancing-platform-dash-saas-add-on",
    "freight-management-system-dash-saas-add-on",
    "game-zone-dash-saas-add-on",
    "garage-workshop-management-dash-saas-add-on",
    "garden-management-dash-saas-add-on",
    "grant-management-dash-saas-add-on",
    "gym-management-dash-saas-add-on",
    "hair-and-care-studio-dash-saas-add-on",
    "hospital-management-dash-saas-add-on",
    "hotel-room-management-dash-saas-add-on",
    "influencer-marketing-dash-saas-add-on",
    "insurance-management-dash-saas-add-on",
    "investment-system-dash-saas-add-on",
    "jewellery-store-management-dash-saas-add-on",
    "laundry-management-dash-saas-add-on",
    "legal-case-management-dash-saas-add-on",
    "library-management-dash-saas-add-on",
    "locker-safe-deposit-dash-saas-add-on",
    "machine-repair-management-dash-saas-add-on",
    "medical-lab-management-dash-saas-add-on",
    "mobile-service-management-dash-saas-add-on",
    "movie-show-booking-system-dash-saas-add-on",
    "music-institute-dash-saas-add-on",
    "newspaper-distribution-management-dash-saas-add-on",
    "ngo-management-dash-saas-add-on",
    "office-equipment-management-dash-saas-add-on",
    "optical-eyecare-center-dash-saas-add-on",
    "parking-management-dash-saas-add-on",
    "petcare-dash-saas-add-on",
    "pharmacy-management-dash-saas-add-on",
    "photo-studio-management-dash-saas-add-on",
    "printpress-management-dash-saas-add-on",
    "property-management-dash-saas-add-on",
    "queue-management-dash-saas-add-on",
    "quiz-management-dash-saas-add-on",
    "radiology-management-dash-saas-add-on",
    "rental-management-dash-saas-add-on",
    "repair-management-system-dash-saas-add-on",
    "sales-agent-dash-saas-add-on",
    "scholarship-dash-saas-add-on",
    "school-institute-management-dash-saas-add-on",
    "security-guard-management-dash-saas-add-on",
    "society-management-dash-saas-add-on",
    "solar-hub-dash-saas-add-on",
    "sports-club-academy-management-dash-saas-add-on",
    "tailoring-fashion-design-dash-saas-add-on",
    "tattoo-studio-management-dash-saas-add-on",
    "tiffin-service-manager-dash-saas-add-on",
    "tour-travel-management-dash-saas-add-on",
    "vehicle-booking-management-dash-saas-add-on",
    "vehicle-inspection-management-dash-saas-add-on",
    "vehicle-trade-dash-saas-add-on",
    "vehicle-wash-dash-saas-add-on",
    "visitor-management-dash-saas-add-on",
    "waste-management-dash-saas-add-on",
    "water-park-management-dash-saas-add-on",
    "work-permit-dash-saas-add-on",
    "yoga-classes-dash-saas-add-on",
];
const EXPECTED_TIER1_ROUTES = {
    "hospital-management-dash-saas-add-on": "/verticals/healthcare",
    "pharmacy-management-dash-saas-add-on": "/verticals/healthcare",
    "medical-lab-management-dash-saas-add-on": "/verticals/healthcare",
    "blood-bank-dash-saas-add-on": "/verticals/healthcare",
    "school-institute-management-dash-saas-add-on": "/verticals/education",
    "scholarship-dash-saas-add-on": "/verticals/education",
    "library-management-dash-saas-add-on": "/verticals/education",
    "hotel-room-management-dash-saas-add-on": "/verticals/hospitality",
    "property-management-dash-saas-add-on": "/verticals/hospitality",
    "beauty-spa-management-dash-saas-add-on": "/verticals/hospitality",
    "coworking-space-management-dash-saas-add-on": "/verticals/hospitality",
    "fleet-dash-saas-add-on": "/verticals/fleet-ops",
    "garage-workshop-management-dash-saas-add-on": "/verticals/fleet-ops",
    "vehicle-booking-management-dash-saas-add-on": "/verticals/fleet-ops",
    "courier-management-dash-saas-add-on": "/verticals/fleet-ops",
    "freight-management-system-dash-saas-add-on": "/verticals/fleet-ops",
    "construction-management-dash-saas-add-on": "/verticals/fleet-ops",
    "legal-case-management-dash-saas-add-on": "/verticals/fleet-ops",
};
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
                    const resHeaders = res.headers;
                    server.close(() => resolve({ status: res.statusCode || 0, json, text, headers: resHeaders }));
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
    app.use("/api/verticals/packs", verticals_packs_routes_1.verticalsPacksRouter);
    return app;
}
// ═════════════════════════════════════════════════════════════════════════════
// 1. 93 WORKDO INDUSTRIAL SOLUTIONS CATALOG INTEGRITY
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("Phase 8.1 — 93 WorkDo Industrial Solutions Blueprint Catalog", () => {
    (0, vitest_1.it)("contains ALL 93 exact WorkDo industrial slugs (18 Tier-1 Dedicated + 75 Composable) with zero duplicates", () => {
        (0, vitest_1.expect)(vertical_pack_blueprints_1.ALL_93_WORKDO_INDUSTRIAL_PACKS.length).toBe(93);
        (0, vitest_1.expect)(vertical_pack_blueprints_1.BLUEPRINT_BY_SLUG.size).toBe(93);
        const actualSlugs = vertical_pack_blueprints_1.ALL_93_WORKDO_INDUSTRIAL_PACKS.map((p) => p.slug).sort();
        const expectedSlugs = [...EXPECTED_93_WORKDO_SLUGS].sort();
        (0, vitest_1.expect)(actualSlugs).toEqual(expectedSlugs);
        const catalog = vertical_pack_engine_service_1.VerticalPackEngineService.listCatalogBlueprints();
        (0, vitest_1.expect)(catalog.total).toBe(93);
        (0, vitest_1.expect)(catalog.tier1Count).toBe(18);
        (0, vitest_1.expect)(catalog.composableCount).toBe(75);
        (0, vitest_1.expect)(catalog.filteredTotal).toBe(93);
    });
    (0, vitest_1.it)("maps all 18 Tier-1 slugs directly to their exact Phase 7 dedicated routes", () => {
        const tier1Packs = vertical_pack_blueprints_1.ALL_93_WORKDO_INDUSTRIAL_PACKS.filter((p) => p.deliveryMode === "tier1_dedicated");
        (0, vitest_1.expect)(tier1Packs.length).toBe(18);
        for (const [slug, expectedRoute] of Object.entries(EXPECTED_TIER1_ROUTES)) {
            const pack = vertical_pack_blueprints_1.BLUEPRINT_BY_SLUG.get(slug);
            (0, vitest_1.expect)(pack).toBeDefined();
            (0, vitest_1.expect)(pack?.deliveryMode).toBe("tier1_dedicated");
            (0, vitest_1.expect)(pack?.archetype).toBe("tier1_dedicated");
            (0, vitest_1.expect)(pack?.dedicatedRoute).toBe(expectedRoute);
        }
    });
    (0, vitest_1.it)("validates every single one of the 93 blueprints through validatePackDefinition without errors", () => {
        for (const blueprint of vertical_pack_blueprints_1.ALL_93_WORKDO_INDUSTRIAL_PACKS) {
            const validated = vertical_pack_engine_service_1.VerticalPackEngineService.validatePackDefinition(blueprint);
            (0, vitest_1.expect)(validated.slug).toBe(blueprint.slug);
            (0, vitest_1.expect)(validated.entities.length).toBeGreaterThanOrEqual(1);
        }
    });
    (0, vitest_1.it)("supports filtering catalog by search, archetype, and deliveryMode while keeping global counts accurate", () => {
        const bakerySearch = vertical_pack_engine_service_1.VerticalPackEngineService.listCatalogBlueprints({ search: "bakery" });
        (0, vitest_1.expect)(bakerySearch.total).toBe(93);
        (0, vitest_1.expect)(bakerySearch.tier1Count).toBe(18);
        (0, vitest_1.expect)(bakerySearch.composableCount).toBe(75);
        (0, vitest_1.expect)(bakerySearch.packs.some((p) => p.slug === "bakery-store-dash-saas-add-on")).toBe(true);
        const bookingOnly = vertical_pack_engine_service_1.VerticalPackEngineService.listCatalogBlueprints({
            archetype: "booking_events_rec",
        });
        (0, vitest_1.expect)(bookingOnly.filteredTotal).toBe(18);
        (0, vitest_1.expect)(bookingOnly.packs.every((p) => p.archetype === "booking_events_rec")).toBe(true);
        const tier1Only = vertical_pack_engine_service_1.VerticalPackEngineService.listCatalogBlueprints({
            deliveryMode: "tier1_dedicated",
        });
        (0, vitest_1.expect)(tier1Only.filteredTotal).toBe(18);
    });
});
// ═════════════════════════════════════════════════════════════════════════════
// 2. UNIT TESTS — DECLARATIVE VERTICAL PACK ENGINE
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("Phase 8.1 — VerticalPackEngineService (Schema, Vault, XSS, Decimal, State Machine, Storefront)", () => {
    let store;
    const tenantA = "tenant-alpha";
    const tenantB = "tenant-beta";
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new vertical_pack_engine_service_1.InMemoryVerticalPackStore();
        vertical_pack_engine_service_1.VerticalPackEngineService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        vertical_pack_engine_service_1.VerticalPackEngineService.resetStore();
    });
    (0, vitest_1.it)("installs composable blueprints in 1 click (agriculture, bakery, gym, car-dealership) and blocks Tier-1 duplicate install", async () => {
        const agri = await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "agriculture-management-dash-saas-add-on", "user-admin");
        const bakery = await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "bakery-store-dash-saas-add-on", "user-admin");
        const gym = await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "gym-management-dash-saas-add-on", "user-admin");
        const dealer = await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "car-dealership-dash-saas-add-on", "user-admin");
        (0, vitest_1.expect)(agri.source).toBe("blueprint");
        (0, vitest_1.expect)(bakery.qrBookingUrl).toContain("bakery-store-dash-saas-add-on");
        (0, vitest_1.expect)(gym.archetype).toBe("booking_events_rec");
        (0, vitest_1.expect)(dealer.archetype).toBe("automotive_maintenance");
        const installed = await vertical_pack_engine_service_1.VerticalPackEngineService.listInstalledPacks(tenantA);
        (0, vitest_1.expect)(installed.length).toBe(4);
        // Duplicate install -> 409 PACK_ALREADY_INSTALLED
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "bakery-store-dash-saas-add-on")).rejects.toMatchObject({ statusCode: 409, code: "PACK_ALREADY_INSTALLED" });
        // Tier-1 dedicated suite -> 409 TIER1_USE_DEDICATED_SUITE with dedicatedRoute
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "hospital-management-dash-saas-add-on")).rejects.toMatchObject({
            statusCode: 409,
            code: "TIER1_USE_DEDICATED_SUITE",
            details: { dedicatedRoute: "/verticals/healthcare" },
        });
    });
    (0, vitest_1.it)("authors custom declarative packs and rejects malformed or prototype-polluting schemas with HTTP 400", async () => {
        // Reject prototype-polluting entity key
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.createCustomPack(tenantA, {
            slug: "bad-proto-pack",
            name: "Bad Proto Pack",
            archetype: "specialized_b2b",
            entities: [
                {
                    key: "__proto__",
                    label: "Bad",
                    fields: [{ key: "title", label: "Title", type: "string", required: true }],
                    stateMachine: { states: ["open"], initialState: "open", transitions: { open: [] } },
                },
            ],
            storefront: { enabled: false, title: "Bad", tagline: "Bad", primaryEntityKey: "__proto__" },
            bindings: {
                hrmsEmployeeField: "",
                accountingRevenueAccount: "4000-REV",
                accountingExpenseAccount: "5000-EXP",
                autoInvoiceOnStates: [],
            },
        })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PACK_SCHEMA" });
        // Reject enum without enumOptions + invalid initialState + invalid transition target
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.createCustomPack(tenantA, {
            slug: "broken-sm-pack",
            name: "Broken State Machine",
            archetype: "specialized_b2b",
            entities: [
                {
                    key: "ticket",
                    label: "Ticket",
                    fields: [{ key: "tier", label: "Tier", type: "enum", enumOptions: [] }],
                    stateMachine: {
                        states: ["draft", "closed"],
                        initialState: "nonexistent",
                        transitions: { draft: ["ghost_state"] },
                    },
                },
            ],
            storefront: { enabled: true, title: "Broken", tagline: "Broken", primaryEntityKey: "missing" },
            bindings: {
                hrmsEmployeeField: "",
                accountingRevenueAccount: "4000-REV",
                accountingExpenseAccount: "5000-EXP",
                autoInvoiceOnStates: ["unknown_state"],
            },
        })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PACK_SCHEMA" });
        // Valid custom pack succeeds
        const custom = await vertical_pack_engine_service_1.VerticalPackEngineService.createCustomPack(tenantA, {
            slug: "drone-delivery-ops",
            name: "Drone Delivery Ops",
            headline: "Autonomous UAV parcel dispatch",
            archetype: "specialized_b2b",
            entities: [
                {
                    key: "flight_mission",
                    label: "Flight Mission",
                    pluralLabel: "Flight Missions",
                    priceField: "flightFee",
                    quantityField: "packages",
                    fields: [
                        { key: "recipientName", label: "Recipient", type: "string", required: true },
                        { key: "recipientEmail", label: "Email", type: "email", required: true },
                        { key: "flightDate", label: "Flight Date", type: "date", required: true },
                        {
                            key: "airspaceClass",
                            label: "Airspace",
                            type: "enum",
                            required: true,
                            enumOptions: ["class_g", "corridor_b"],
                        },
                        { key: "flightFee", label: "Fee", type: "decimal", required: true },
                        { key: "packages", label: "Packages", type: "number", required: true },
                        { key: "weatherCleared", label: "Weather Cleared", type: "boolean" },
                        { key: "pilotEmployeeId", label: "HRMS Pilot", type: "employee_ref" },
                        { key: "dropZonePin", label: "Drop Zone PIN", type: "string", sensitive: true },
                    ],
                    stateMachine: {
                        states: ["queued", "in_flight", "delivered", "aborted"],
                        initialState: "queued",
                        terminalStates: ["delivered", "aborted"],
                        transitions: {
                            queued: ["in_flight", "aborted"],
                            in_flight: ["delivered", "aborted"],
                            delivered: [],
                            aborted: [],
                        },
                    },
                },
            ],
            storefront: {
                enabled: true,
                title: "Drone Express Drop",
                tagline: "Book autonomous doorstep parcel delivery",
                primaryEntityKey: "flight_mission",
                ctaLabel: "Schedule Drone Drop",
                currency: "USD",
                catalogItems: [
                    { id: "uav-std", name: "Standard Drop", description: "Under 2kg", price: "18.50", unit: "drop" },
                ],
            },
            bindings: {
                hrmsEmployeeField: "pilotEmployeeId",
                accountingRevenueAccount: "4910-UAV-DELIVERY",
                accountingExpenseAccount: "5910-BATTERY-OPS",
                autoInvoiceOnStates: ["delivered"],
            },
        }, "admin-1");
        (0, vitest_1.expect)(custom.source).toBe("custom");
        (0, vitest_1.expect)(custom.slug).toBe("drone-delivery-ops");
        (0, vitest_1.expect)(custom.qrBookingUrl).toBe("/api/verticals/packs/public/storefront/tenant-alpha/drone-delivery-ops");
    });
    (0, vitest_1.it)("enforces field types, strips XSS, encrypts sensitive fields with tenant AAD, computes exact Decimal.js totals, and enforces state machine (422)", async () => {
        await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "bakery-store-dash-saas-add-on", "baker-admin");
        // Reject invalid email, invalid decimal, invalid enum
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.createPackRecord(tenantA, "bakery-store-dash-saas-add-on", "production_order", {
            orderTitle: "Morning Sourdough",
            customerName: "Cafe Luna",
            customerEmail: "not-an-email",
            category: "Artisan Breads",
            scheduledDate: "2026-12-10",
            unitCost: "19.99",
            batchQuantity: 3,
        })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_RECORD_DATA" });
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.createPackRecord(tenantA, "bakery-store-dash-saas-add-on", "production_order", {
            orderTitle: "Morning Sourdough",
            customerName: "Cafe Luna",
            customerEmail: "buyer@cafeluna.com",
            category: "Invalid Category",
            scheduledDate: "2026-12-10",
            unitCost: "19.99",
            batchQuantity: 3,
        })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_RECORD_DATA" });
        // Create valid record with XSS injection attempt + sensitive secret + Decimal.js math
        const secretFormula = "SOURDOUGH-STARTER-PIN-994821";
        const created = await vertical_pack_engine_service_1.VerticalPackEngineService.createPackRecord(tenantA, "bakery-store-dash-saas-add-on", "production_order", {
            orderTitle: '<script>alert("xss")</script>Artisan Rye Batch',
            customerName: '<img src=x onerror=alert(1)>Cafe Luna',
            customerEmail: "Orders@CafeLuna.com",
            category: "Artisan Breads",
            scheduledDate: "2026-12-10",
            unitCost: "19.99",
            batchQuantity: 3,
            qualityCertified: true,
            supervisorEmployeeId: "EMP-2042",
            proprietaryFormulaRef: secretFormula,
        }, "baker-lead");
        // 1. Sequential code VP-YYYY-XXXX & initial state
        (0, vitest_1.expect)(created.code).toMatch(/^VP-\d{4}-0001$/);
        (0, vitest_1.expect)(created.currentState).toBe("planned");
        // 2. XSS completely stripped
        (0, vitest_1.expect)(created.data.orderTitle).toBe("Artisan Rye Batch");
        (0, vitest_1.expect)(created.data.customerName).toBe("Cafe Luna");
        (0, vitest_1.expect)(created.data.customerEmail).toBe("orders@cafeluna.com");
        (0, vitest_1.expect)(String(created.data.orderTitle)).not.toContain("<script");
        (0, vitest_1.expect)(String(created.data.customerName)).not.toContain("onerror");
        // 3. Exact Decimal.js calculation (19.99 * 3 = 59.97)
        (0, vitest_1.expect)(created.computedTotal).toBe("59.97");
        (0, vitest_1.expect)(created.hrmsBinding).toEqual({
            employeeField: "supervisorEmployeeId",
            employeeRef: "EMP-2042",
            linked: true,
        });
        (0, vitest_1.expect)(created.accountingBinding.revenueAccount).toBe("4100-PRODUCTION-SALES");
        (0, vitest_1.expect)(created.accountingBinding.computedTotal).toBe("59.97");
        // 4. Sensitive field encrypted at rest & masked on safe response/list view
        (0, vitest_1.expect)(created.encryptedSensitiveEnvelope).toBeUndefined();
        (0, vitest_1.expect)(created.data.proprietaryFormulaRef).toBeUndefined();
        (0, vitest_1.expect)(created.hasSensitiveFields).toBe(true);
        (0, vitest_1.expect)(created.maskedSensitiveFields.proprietaryFormulaRef).toBe("****...4821");
        const listed = await vertical_pack_engine_service_1.VerticalPackEngineService.listPackRecords(tenantA, "bakery-store-dash-saas-add-on", "production_order");
        (0, vitest_1.expect)(listed.length).toBe(1);
        (0, vitest_1.expect)(JSON.stringify(listed)).not.toContain(secretFormula);
        (0, vitest_1.expect)(listed[0].maskedSensitiveFields.proprietaryFormulaRef).toBe("****...4821");
        // Verify raw persisted state has ZERO plaintext secret & valid GCM envelope bound to tenant AAD
        const rawState = store.peekRawState(tenantA);
        const rawRecord = rawState.records["bakery-store-dash-saas-add-on::production_order"][0];
        (0, vitest_1.expect)(JSON.stringify(rawRecord)).not.toContain(secretFormula);
        (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(rawRecord.encryptedSensitiveEnvelope)).toBe(true);
        // Tenant A decrypts successfully
        const decrypted = await vertical_pack_engine_service_1.VerticalPackEngineService.getPackRecordSensitiveFields(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, "baker-admin");
        (0, vitest_1.expect)(decrypted.aadNamespace).toBe(`vpack:bakery-store-dash-saas-add-on:production_order:${created.id}`);
        (0, vitest_1.expect)(decrypted.fields.proprietaryFormulaRef).toBe(secretFormula);
        // Cross-tenant AAD tamper check fails closed
        (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson(tenantB, decrypted.aadNamespace, rawRecord.encryptedSensitiveEnvelope)).toThrow(/DECRYPTION_FAILED|Failed to decrypt/i);
        // 5. State machine rejects illegal jump (planned -> invoiced) with HTTP 422 INVALID_STATE_TRANSITION
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "invoiced", actor: "baker-admin" })).rejects.toMatchObject({
            statusCode: 422,
            code: "INVALID_STATE_TRANSITION",
            details: {
                currentState: "planned",
                targetState: "invoiced",
                allowedNextStates: ["in_production", "cancelled"],
            },
        });
        // Valid progressive transitions -> autoInvoiceOnStates ("dispatched") emits accountingPostingPreview
        const step1 = await vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "in_production", note: "Mixing dough", actor: "baker-1" });
        (0, vitest_1.expect)(step1.record.currentState).toBe("in_production");
        (0, vitest_1.expect)(step1.accountingPostingPreview).toBeNull();
        const step2 = await vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "qa_verified", actor: "qa-1" });
        (0, vitest_1.expect)(step2.record.currentState).toBe("qa_verified");
        const step3 = await vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "dispatched", actor: "dispatch-1" });
        (0, vitest_1.expect)(step3.record.currentState).toBe("dispatched");
        (0, vitest_1.expect)(step3.accountingPostingPreview).not.toBeNull();
        (0, vitest_1.expect)(step3.accountingPostingPreview?.amount).toBe("59.97");
        (0, vitest_1.expect)(step3.accountingPostingPreview?.creditAccount).toBe("4100-PRODUCTION-SALES");
        (0, vitest_1.expect)(step3.record.stateHistory.length).toBe(4);
        // Move to terminal state ("invoiced"), then verify no further transitions allowed (422)
        await vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "invoiced", actor: "finance-1" });
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.transitionPackRecordState(tenantA, "bakery-store-dash-saas-add-on", "production_order", created.id, { targetState: "planned", actor: "finance-1" })).rejects.toMatchObject({ statusCode: 422, code: "INVALID_STATE_TRANSITION" });
    });
    (0, vitest_1.it)("handles Public Storefront & QR Booking intake with zero PII/secret leakage and strict cross-tenant isolation", async () => {
        await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "gym-management-dash-saas-add-on", "gym-owner");
        // Tenant B does NOT have gym installed -> 404 STOREFRONT_NOT_AVAILABLE
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.getPublicStorefront(tenantB, "gym-management-dash-saas-add-on")).rejects.toMatchObject({ statusCode: 404, code: "STOREFRONT_NOT_AVAILABLE" });
        // Non-storefront internal B2B pack -> 404 even when installed
        await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "audit-inspection-dash-saas-add-on", "compliance-admin");
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.getPublicStorefront(tenantA, "audit-inspection-dash-saas-add-on")).rejects.toMatchObject({ statusCode: 404, code: "STOREFRONT_NOT_AVAILABLE" });
        // Public storefront for Tenant A's Gym pack
        const storefront = await vertical_pack_engine_service_1.VerticalPackEngineService.getPublicStorefront(tenantA, "gym-management-dash-saas-add-on");
        (0, vitest_1.expect)(storefront.packSlug).toBe("gym-management-dash-saas-add-on");
        (0, vitest_1.expect)(storefront.qrBookingUrl).toBe("/api/verticals/packs/public/storefront/tenant-alpha/gym-management-dash-saas-add-on");
        // Sensitive & internal employee_ref fields are strictly excluded from public booking schema
        (0, vitest_1.expect)(storefront.bookingFields.some((f) => f.sensitive === true)).toBe(false);
        (0, vitest_1.expect)(storefront.bookingFields.some((f) => f.type === "employee_ref")).toBe(false);
        (0, vitest_1.expect)(JSON.stringify(storefront)).not.toContain("4300-BOOKING-MEMBERSHIP-REV");
        (0, vitest_1.expect)(JSON.stringify(storefront)).not.toContain("gym-owner");
        // Submit unauthenticated public QR booking with XSS payload & attempted sensitive/staff injection
        const confirmation = await vertical_pack_engine_service_1.VerticalPackEngineService.submitPublicBooking(tenantA, "gym-management-dash-saas-add-on", {
            guestName: "<script>steal()</script>Alex Mercer",
            guestEmail: "alex@example.com",
            planType: "Monthly All-Access",
            sessionDate: "2026-12-15",
            catalogItemId: "gym-management-dash-saas-add-on-pass",
            attendees: 2,
            instructorEmployeeId: "SPOOFED-STAFF",
            emergencyMedicalNote: "SHOULD-BE-IGNORED",
        });
        (0, vitest_1.expect)(confirmation.confirmed).toBe(true);
        (0, vitest_1.expect)(confirmation.referenceCode).toMatch(/^VP-\d{4}-0001$/);
        (0, vitest_1.expect)(confirmation.status).toBe("requested");
        (0, vitest_1.expect)(confirmation.computedTotal).toBe("118.00"); // 59.00 * 2 via Decimal.js
        (0, vitest_1.expect)(confirmation.summary.guestName).toBe("Alex Mercer");
        (0, vitest_1.expect)(confirmation.summary.instructorEmployeeId).toBeUndefined();
        (0, vitest_1.expect)(confirmation.summary.emergencyMedicalNote).toBeUndefined();
        // Record exists inside Tenant A, invisible to Tenant B
        const tenantARecords = await vertical_pack_engine_service_1.VerticalPackEngineService.listPackRecords(tenantA, "gym-management-dash-saas-add-on", "booking");
        (0, vitest_1.expect)(tenantARecords.length).toBe(1);
        (0, vitest_1.expect)(tenantARecords[0].source).toBe("public_storefront");
        (0, vitest_1.expect)(tenantARecords[0].hrmsBinding.linked).toBe(false);
        (0, vitest_1.expect)(tenantARecords[0].hasSensitiveFields).toBe(false);
        await (0, vitest_1.expect)(vertical_pack_engine_service_1.VerticalPackEngineService.listPackRecords(tenantB, "gym-management-dash-saas-add-on", "booking")).rejects.toMatchObject({ statusCode: 404, code: "PACK_NOT_INSTALLED" });
        // Uninstall removes pack and its records cleanly
        const uninstalled = await vertical_pack_engine_service_1.VerticalPackEngineService.uninstallPack(tenantA, "gym-management-dash-saas-add-on", "gym-owner");
        (0, vitest_1.expect)(uninstalled.uninstalled).toBe(true);
        (0, vitest_1.expect)(uninstalled.removedRecords).toBe(1);
    });
    (0, vitest_1.it)("persists tenant vertical pack state through PrismaVerticalPackStore (Setting group vertical_pack_engine)", async () => {
        vertical_pack_engine_service_1.VerticalPackEngineService.setStore(new vertical_pack_engine_service_1.PrismaVerticalPackStore());
        await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantA, "agriculture-management-dash-saas-add-on", "farm-admin");
        await vertical_pack_engine_service_1.VerticalPackEngineService.createPackRecord(tenantA, "agriculture-management-dash-saas-add-on", "production_order", {
            orderTitle: "Winter Wheat Lot",
            customerName: "GrainCo",
            customerEmail: "ops@grainco.test",
            category: "Grain Harvest",
            scheduledDate: "2026-12-20",
            unitCost: "0.10",
            batchQuantity: 3,
        }, "farm-admin");
        (0, vitest_1.expect)(mockPrisma.setting.upsert).toHaveBeenCalled();
        const settingRow = Array.from(mockState.settings.values())[0];
        (0, vitest_1.expect)(settingRow.scope).toBe("TENANT");
        (0, vitest_1.expect)(settingRow.scopeId).toBe(tenantA);
        (0, vitest_1.expect)(settingRow.group).toBe(vertical_pack_engine_service_1.VERTICAL_PACK_SETTING_GROUP);
        const records = await vertical_pack_engine_service_1.VerticalPackEngineService.listPackRecords(tenantA, "agriculture-management-dash-saas-add-on", "production_order");
        (0, vitest_1.expect)(records.length).toBe(1);
        (0, vitest_1.expect)(records[0].computedTotal).toBe("0.30"); // Decimal.js precision (no 0.30000000000000004)
    });
});
// ═════════════════════════════════════════════════════════════════════════════
// 3. EXPRESS HTTP INTEGRATION TESTS — verticalsPacksRouter
// ═════════════════════════════════════════════════════════════════════════════
(0, vitest_1.describe)("Phase 8.1 — Express Router HTTP Integration (verticalsPacksRouter)", () => {
    let store;
    const tenantId = "tenant-http-1";
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        store = new vertical_pack_engine_service_1.InMemoryVerticalPackStore();
        vertical_pack_engine_service_1.VerticalPackEngineService.setStore(store);
    });
    (0, vitest_1.afterEach)(() => {
        vertical_pack_engine_service_1.VerticalPackEngineService.resetStore();
    });
    (0, vitest_1.it)("enforces HTTP 401 on protected management routes while allowing unauthenticated /public/storefront/* access", async () => {
        // Pre-install a pack for tenantId so public storefront is live
        await vertical_pack_engine_service_1.VerticalPackEngineService.installBlueprintPack(tenantId, "bakery-store-dash-saas-add-on", "owner-1");
        const unauthApp = buildTestApp(); // No req.user injected
        // Protected routes MUST return 401
        const catalogRes = await invokeApp(unauthApp, "GET", "/api/verticals/packs/catalog");
        (0, vitest_1.expect)(catalogRes.status).toBe(401);
        const installedRes = await invokeApp(unauthApp, "GET", "/api/verticals/packs/installed");
        (0, vitest_1.expect)(installedRes.status).toBe(401);
        const installRes = await invokeApp(unauthApp, "POST", "/api/verticals/packs/install/gym-management-dash-saas-add-on");
        (0, vitest_1.expect)(installRes.status).toBe(401);
        // Public Storefront GET returns 200 without auth and zero internal secrets
        const sfRes = await invokeApp(unauthApp, "GET", `/api/verticals/packs/public/storefront/${tenantId}/bakery-store-dash-saas-add-on`);
        (0, vitest_1.expect)(sfRes.status).toBe(200);
        (0, vitest_1.expect)(sfRes.json.packSlug).toBe("bakery-store-dash-saas-add-on");
        (0, vitest_1.expect)(sfRes.json.qrBookingUrl).toContain(tenantId);
        (0, vitest_1.expect)(sfRes.json.bookingFields.some((f) => f.sensitive)).toBe(false);
        (0, vitest_1.expect)(sfRes.text).not.toContain("4100-PRODUCTION-SALES");
        // Public Storefront POST /book returns 201 without auth
        const bookRes = await invokeApp(unauthApp, "POST", `/api/verticals/packs/public/storefront/${tenantId}/bakery-store-dash-saas-add-on/book`, {
            orderTitle: "<script>evil()</script>Birthday Croissant Box",
            customerName: "Maya Lin",
            customerEmail: "maya@example.com",
            category: "Custom Cakes",
            scheduledDate: "2026-12-22",
            unitCost: "28.50",
            batchQuantity: 4,
        });
        (0, vitest_1.expect)(bookRes.status).toBe(201);
        (0, vitest_1.expect)(bookRes.json.confirmed).toBe(true);
        (0, vitest_1.expect)(bookRes.json.referenceCode).toMatch(/^VP-\d{4}-0001$/);
        (0, vitest_1.expect)(bookRes.json.computedTotal).toBe("114.00");
        (0, vitest_1.expect)(bookRes.json.summary.orderTitle).toBe("Birthday Croissant Box");
    });
    (0, vitest_1.it)("executes full authenticated lifecycle over HTTP: catalog (93), install, record + Vault sensitive view, 422 illegal transition, 400 invalid custom pack", async () => {
        const authApp = buildTestApp(() => ({
            userId: "user-ops-1",
            tenantId,
            role: "ADMIN",
        }));
        // 1. Catalog returns all 93 packs
        const catRes = await invokeApp(authApp, "GET", "/api/verticals/packs/catalog");
        (0, vitest_1.expect)(catRes.status).toBe(200);
        (0, vitest_1.expect)(catRes.json.total).toBe(93);
        (0, vitest_1.expect)(catRes.json.tier1Count).toBe(18);
        (0, vitest_1.expect)(catRes.json.composableCount).toBe(75);
        // 2. Install composable blueprint
        const instRes = await invokeApp(authApp, "POST", "/api/verticals/packs/install/car-dealership-dash-saas-add-on");
        (0, vitest_1.expect)(instRes.status).toBe(201);
        (0, vitest_1.expect)(instRes.json.pack.slug).toBe("car-dealership-dash-saas-add-on");
        // 3. Create record with sensitive securityPasscode
        const createRes = await invokeApp(authApp, "POST", "/api/verticals/packs/installed/car-dealership-dash-saas-add-on/entities/service_job/records", {
            clientName: "Jordan Vance",
            clientEmail: "jordan@vance.io",
            assetIdentifier: "VIN-1HGCM82633A004352",
            serviceType: "New Showroom Purchase",
            appointmentDate: "2026-12-18",
            laborRate: "24500.00",
            serviceUnits: 1,
            technicianEmployeeId: "EMP-9001",
            securityPasscode: "IMMOBILIZER-KEY-778899",
        });
        (0, vitest_1.expect)(createRes.status).toBe(201);
        const recordId = createRes.json.record.id;
        (0, vitest_1.expect)(createRes.json.record.computedTotal).toBe("24500.00");
        (0, vitest_1.expect)(createRes.json.record.maskedSensitiveFields.securityPasscode).toBe("****...8899");
        (0, vitest_1.expect)(createRes.text).not.toContain("IMMOBILIZER-KEY-778899");
        // 4. List records keeps secret masked
        const listRes = await invokeApp(authApp, "GET", "/api/verticals/packs/installed/car-dealership-dash-saas-add-on/entities/service_job/records");
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(listRes.json.total).toBe(1);
        (0, vitest_1.expect)(listRes.text).not.toContain("IMMOBILIZER-KEY-778899");
        // 5. Explicit sensitive view returns decrypted secret with Cache-Control: no-store
        const sensRes = await invokeApp(authApp, "GET", `/api/verticals/packs/installed/car-dealership-dash-saas-add-on/entities/service_job/records/${recordId}/sensitive`);
        (0, vitest_1.expect)(sensRes.status).toBe(200);
        (0, vitest_1.expect)(sensRes.json.fields.securityPasscode).toBe("IMMOBILIZER-KEY-778899");
        (0, vitest_1.expect)(String(sensRes.headers["cache-control"] || "")).toContain("no-store");
        // 6. Illegal state transition jump -> HTTP 422 INVALID_STATE_TRANSITION
        const badTransition = await invokeApp(authApp, "POST", `/api/verticals/packs/installed/car-dealership-dash-saas-add-on/entities/service_job/records/${recordId}/transition`, { targetState: "released" });
        (0, vitest_1.expect)(badTransition.status).toBe(422);
        (0, vitest_1.expect)(badTransition.json.code).toBe("INVALID_STATE_TRANSITION");
        // 7. Valid state transition -> HTTP 200
        const goodTransition = await invokeApp(authApp, "POST", `/api/verticals/packs/installed/car-dealership-dash-saas-add-on/entities/service_job/records/${recordId}/transition`, { targetState: "diagnosed", note: "Showroom inspection started" });
        (0, vitest_1.expect)(goodTransition.status).toBe(200);
        (0, vitest_1.expect)(goodTransition.json.record.currentState).toBe("diagnosed");
        // 8. Invalid custom pack schema -> HTTP 400 INVALID_PACK_SCHEMA
        const badCustom = await invokeApp(authApp, "POST", "/api/verticals/packs/custom", {
            slug: "invalid pack slug with spaces!",
            name: "",
            entities: [],
        });
        (0, vitest_1.expect)(badCustom.status).toBe(400);
        (0, vitest_1.expect)(badCustom.json.code).toBe("INVALID_PACK_SCHEMA");
        // 9. Uninstall installed pack -> HTTP 200
        const delRes = await invokeApp(authApp, "DELETE", "/api/verticals/packs/installed/car-dealership-dash-saas-add-on");
        (0, vitest_1.expect)(delRes.status).toBe(200);
        (0, vitest_1.expect)(delRes.json.uninstalled).toBe(true);
        (0, vitest_1.expect)(delRes.json.removedRecords).toBe(1);
    });
});
