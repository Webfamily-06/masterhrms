"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const decimal_js_1 = __importDefault(require("decimal.js"));
const managed_scheduler_service_1 = require("../scheduler/managed-scheduler.service");
const mockSalesStore = vitest_1.vi.hoisted(() => new Map());
const mockCompanyProfiles = vitest_1.vi.hoisted(() => new Map());
const mockTenants = vitest_1.vi.hoisted(() => []);
const mockPrisma = vitest_1.vi.hoisted(() => ({
    tenant: {
        findMany: vitest_1.vi.fn(async (args) => {
            // Tenant has no `status` column: status lives on the `subscription` relation.
            const clauses = args?.where?.OR || [];
            const statuses = clauses
                .map((c) => c?.subscription?.is?.status?.in)
                .find(Boolean);
            return mockTenants
                .filter((t) => !statuses || statuses.includes(t.status))
                .map((t) => ({ id: t.id }));
        }),
        findUnique: vitest_1.vi.fn(async (args) => {
            return mockTenants.find((t) => t.id === args?.where?.id) || null;
        }),
    },
    recurringInvoice: {
        findMany: vitest_1.vi.fn(async () => []),
    },
    sale: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const where = args?.where || {};
            const tenantId = where.tenantId;
            const all = Array.from(mockSalesStore.values()).filter((s) => tenantId ? s.tenantId === tenantId : true);
            // Lookup by id or invoiceNo
            if (Array.isArray(where.OR) &&
                where.OR.some((c) => typeof c.id === "string" || typeof c.invoiceNo === "string")) {
                const match = all.find((s) => where.OR.some((c) => (typeof c.id === "string" && s.id === c.id) || (typeof c.invoiceNo === "string" && s.invoiceNo === c.invoiceNo)));
                return match || null;
            }
            // Lookup preceding sale for PIH chaining
            if (Array.isArray(where.OR) && where.OR.some((c) => c.createdAt?.lt)) {
                const ltCond = where.OR.find((c) => c.createdAt?.lt);
                const eqCond = where.OR.find((c) => c.id?.lt);
                const cutoffTime = ltCond.createdAt.lt.getTime();
                const cutoffId = eqCond?.id?.lt;
                const preceding = all
                    .filter((s) => {
                    const t = s.createdAt.getTime();
                    return t < cutoffTime || (t === cutoffTime && cutoffId && s.id < cutoffId);
                })
                    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
                return preceding[0] || null;
            }
            return all[0] || null;
        }),
        count: vitest_1.vi.fn(async (args) => {
            const where = args?.where || {};
            const tenantId = where.tenantId;
            const all = Array.from(mockSalesStore.values()).filter((s) => tenantId ? s.tenantId === tenantId : true);
            if (Array.isArray(where.OR) && where.OR.some((c) => c.createdAt?.lt)) {
                const ltCond = where.OR.find((c) => c.createdAt?.lt);
                const eqCond = where.OR.find((c) => c.id?.lt);
                const cutoffTime = ltCond.createdAt.lt.getTime();
                const cutoffId = eqCond?.id?.lt;
                return all.filter((s) => {
                    const t = s.createdAt.getTime();
                    return t < cutoffTime || (t === cutoffTime && cutoffId && s.id < cutoffId);
                }).length;
            }
            return all.length;
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../company-profile/company-profile.service", () => ({
    CompanyProfileService: {
        getProfile: vitest_1.vi.fn(async (tenantId) => mockCompanyProfiles.get(tenantId) || null),
    },
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user)
            return res.status(401).json({ error: "Unauthorized" });
        return next();
    },
    requirePermission: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireCoreModule: () => (_req, _res, next) => next(),
}));
const fiscal_einvoice_service_1 = require("../fiscal-einvoice.service");
const recurring_invoice_service_1 = require("../recurring-invoice.service");
const invoices_routes_1 = require("../../routes/invoices.routes");
async function invokeApp(app, method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload
                        ? {
                            "Content-Type": "application/json",
                            "Content-Length": Buffer.byteLength(payload),
                        }
                        : {}),
                    ...headers,
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => {
                        resolve({
                            status: res.statusCode || 500,
                            json,
                            text,
                            headers: res.headers,
                        });
                    });
                });
            });
            req.on("error", (err) => {
                server.close(() => reject(err));
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
function buildValidSaudiInvoice(overrides = {}) {
    return {
        invoiceNumber: "INV-KSA-2026-0001",
        issueDate: "2026-12-08T10:30:00Z",
        currency: "SAR",
        seller: {
            name: "شركة الحلول المتقدمة | Advanced Solutions LLC",
            vatId: "310122393500003",
            registrationId: "1010123456",
            street: "King Fahd Rd",
            city: "Riyadh",
            postalCode: "12271",
            countryCode: "SA",
        },
        buyer: {
            name: "Al-Noor Enterprise Trading",
            vatId: "300098765400003",
            street: "Olaya Street",
            city: "Riyadh",
            postalCode: "11564",
            countryCode: "SA",
        },
        lines: [
            {
                id: "1",
                name: "Enterprise HRMS License",
                description: "Annual cloud subscription",
                quantity: 2,
                unitCode: "Pcs",
                unitPrice: "500.00",
                taxRate: 15,
            },
        ],
        taxExclusiveAmount: "1000.00",
        taxTotal: "150.00",
        payableAmount: "1150.00",
        ...overrides,
    };
}
function buildValidEuInvoice(overrides = {}) {
    return {
        invoiceNumber: "EU-2026-0042",
        issueDate: "2026-12-08",
        dueDate: "2027-01-07",
        currency: "EUR",
        buyerReference: "PO-2026-8812",
        seller: {
            name: "Nordic Cloud GmbH",
            vatId: "DE123456789",
            electronicAddress: "billing@nordiccloud.de",
            electronicAddressScheme: "EM",
            street: "Friedrichstraße 100",
            city: "Berlin",
            postalCode: "10117",
            countryCode: "DE",
        },
        buyer: {
            name: "Atelier Lumière SAS",
            vatId: "FRXX999999999",
            electronicAddress: "ap@atelier-lumiere.fr",
            electronicAddressScheme: "EM",
            street: "12 Rue de Rivoli",
            city: "Paris",
            postalCode: "75004",
            countryCode: "FR",
        },
        lines: [
            {
                id: "1",
                name: "HRMS Enterprise Seat",
                description: "Monthly user seat",
                quantity: 7,
                unitCode: "C62",
                unitPrice: "19.99",
                taxRate: 19,
                lineExtensionAmount: "139.93",
            },
            {
                id: "2",
                name: "Payroll Implementation",
                description: "Onboarding consulting hours",
                quantity: 3,
                unitCode: "HUR",
                unitPrice: "33.33",
                taxRate: 19,
                lineExtensionAmount: "99.99",
            },
        ],
        // Exact Decimal: 139.93 + 99.99 = 239.92; 239.92 * 19% = 45.5848 -> 45.58; payable = 285.50
        taxExclusiveAmount: "239.92",
        taxTotal: "45.58",
        payableAmount: "285.50",
        iban: "DE89370400440532013000",
        ...overrides,
    };
}
(0, vitest_1.describe)("FiscalEinvoiceService & Managed Recurring Billing", () => {
    (0, vitest_1.beforeEach)(() => {
        mockSalesStore.clear();
        mockCompanyProfiles.clear();
        mockTenants.length = 0;
        vitest_1.vi.clearAllMocks();
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. ZATCA PHASE-1 & PHASE-2 BINARY TLV BASE64 ENCODING / DECODING
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("ZATCA Binary TLV Base64 Encoding & Decoding (Tags 1–6)", () => {
        (0, vitest_1.it)("encodes and decodes Phase-1 Tags 1–5 accurately including multi-byte UTF-8 Arabic names", () => {
            const sellerName = "شركة النخبة للتقنية - Elite Tech";
            const tlvBase64 = fiscal_einvoice_service_1.FiscalEinvoiceService.encodeZatcaTlvBase64({
                sellerName,
                vatRegistrationNumber: "310122393500003",
                timestampIso: "2026-12-08T10:30:00Z",
                invoiceTotal: new decimal_js_1.default("1150.5"),
                vatTotal: new decimal_js_1.default("150.07"),
            });
            // Verify raw TLV byte framing directly (Tag, UTF-8 byte length, Value bytes)
            const raw = Buffer.from(tlvBase64, "base64");
            (0, vitest_1.expect)(raw[0]).toBe(1);
            (0, vitest_1.expect)(raw[1]).toBe(Buffer.byteLength(sellerName, "utf8"));
            (0, vitest_1.expect)(raw[1]).toBeGreaterThan(sellerName.length); // Multi-byte Arabic UTF-8 proof
            const decoded = fiscal_einvoice_service_1.FiscalEinvoiceService.decodeZatcaTlvBase64(tlvBase64);
            (0, vitest_1.expect)(decoded.tags[1]).toBe(sellerName);
            (0, vitest_1.expect)(decoded.tags[2]).toBe("310122393500003");
            (0, vitest_1.expect)(decoded.tags[3]).toBe("2026-12-08T10:30:00Z");
            (0, vitest_1.expect)(decoded.tags[4]).toBe("1150.50");
            (0, vitest_1.expect)(decoded.tags[5]).toBe("150.07");
            (0, vitest_1.expect)(decoded.tags[6]).toBeUndefined();
            (0, vitest_1.expect)(decoded.isPhase2).toBe(false);
        });
        (0, vitest_1.it)("encodes and decodes Phase-2 Tag 6 (SHA-256 XML hash Base64) cleanly", () => {
            const xmlHash = fiscal_einvoice_service_1.FiscalEinvoiceService.computeInvoiceHashBase64("<Invoice>sample</Invoice>");
            const tlvBase64 = fiscal_einvoice_service_1.FiscalEinvoiceService.encodeZatcaTlvBase64({
                sellerName: "Riyadh Digital Corp",
                vatRegistrationNumber: "310122393500003",
                timestampIso: "2026-12-08T11:00:00Z",
                invoiceTotal: "2300.00",
                vatTotal: "300.00",
                xmlHashBase64: xmlHash,
            });
            const decoded = fiscal_einvoice_service_1.FiscalEinvoiceService.decodeZatcaTlvBase64(tlvBase64);
            (0, vitest_1.expect)(decoded.tags[1]).toBe("Riyadh Digital Corp");
            (0, vitest_1.expect)(decoded.tags[2]).toBe("310122393500003");
            (0, vitest_1.expect)(decoded.tags[3]).toBe("2026-12-08T11:00:00Z");
            (0, vitest_1.expect)(decoded.tags[4]).toBe("2300.00");
            (0, vitest_1.expect)(decoded.tags[5]).toBe("300.00");
            (0, vitest_1.expect)(decoded.tags[6]).toBe(xmlHash);
            (0, vitest_1.expect)(decoded.xmlHashBase64).toBe(xmlHash);
            (0, vitest_1.expect)(decoded.isPhase2).toBe(true);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. ZATCA PHASE-2 UBL 2.1 XML GENERATION & PIH HASH CHAINING
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("ZATCA Phase-2 UBL 2.1 XML & PIH Chaining", () => {
        (0, vitest_1.it)("generates UBL 2.1 XML with UUID, ICV, PIH, SHA-256 hash, and Phase-2 QR Tag 6 matching invoiceHashBase64", () => {
            const inv1 = buildValidSaudiInvoice({ invoiceNumber: "INV-KSA-0001" });
            const res1 = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(inv1, {
                icv: 1,
                previousInvoiceHash: fiscal_einvoice_service_1.ZATCA_GENESIS_PIH,
            });
            (0, vitest_1.expect)(res1.icv).toBe(1);
            (0, vitest_1.expect)(res1.previousInvoiceHash).toBe(fiscal_einvoice_service_1.ZATCA_GENESIS_PIH);
            (0, vitest_1.expect)(res1.uuid).toMatch(/^[0-9a-f-]{36}$/i);
            (0, vitest_1.expect)(res1.invoiceHashBase64).toMatch(/^[A-Za-z0-9+/=]{44}$/);
            (0, vitest_1.expect)(res1.warnings).toEqual([]);
            // Verify required UBL 2.1 XML elements
            (0, vitest_1.expect)(res1.xml).toContain('xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"');
            (0, vitest_1.expect)(res1.xml).toContain(`<cbc:ProfileID>${fiscal_einvoice_service_1.ZATCA_REPORTING_PROFILE_ID}</cbc:ProfileID>`);
            (0, vitest_1.expect)(res1.xml).toContain(`<cbc:UUID>${res1.uuid}</cbc:UUID>`);
            (0, vitest_1.expect)(res1.xml).toContain("<cbc:ID>ICV</cbc:ID>");
            (0, vitest_1.expect)(res1.xml).toContain("<cbc:UUID>1</cbc:UUID>");
            (0, vitest_1.expect)(res1.xml).toContain("<cbc:ID>PIH</cbc:ID>");
            (0, vitest_1.expect)(res1.xml).toContain(fiscal_einvoice_service_1.ZATCA_GENESIS_PIH);
            (0, vitest_1.expect)(res1.xml).toContain("<cac:AccountingSupplierParty>");
            (0, vitest_1.expect)(res1.xml).toContain("<cac:AccountingCustomerParty>");
            (0, vitest_1.expect)(res1.xml).toContain("<cac:TaxTotal>");
            (0, vitest_1.expect)(res1.xml).toContain("<cac:LegalMonetaryTotal>");
            (0, vitest_1.expect)(res1.xml).toContain("<cac:InvoiceLine>");
            (0, vitest_1.expect)(res1.xml).toContain(res1.qrTlvBase64);
            // Verify QR TLV Tag 6 equals SHA-256 invoice hash
            const decodedQr = fiscal_einvoice_service_1.FiscalEinvoiceService.decodeZatcaTlvBase64(res1.qrTlvBase64);
            (0, vitest_1.expect)(decodedQr.isPhase2).toBe(true);
            (0, vitest_1.expect)(decodedQr.tags[1]).toBe(inv1.seller.name);
            (0, vitest_1.expect)(decodedQr.tags[2]).toBe("310122393500003");
            (0, vitest_1.expect)(decodedQr.tags[4]).toBe("1150.00");
            (0, vitest_1.expect)(decodedQr.tags[5]).toBe("150.00");
            (0, vitest_1.expect)(decodedQr.tags[6]).toBe(res1.invoiceHashBase64);
        });
        (0, vitest_1.it)("chains PIH cryptographically across consecutive invoices and detects upstream mutations", () => {
            const inv1 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-001", uuid: "11111111-1111-4111-8111-111111111111" });
            const res1 = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(inv1, {
                icv: 1,
                previousInvoiceHash: fiscal_einvoice_service_1.ZATCA_GENESIS_PIH,
            });
            const inv2 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-002", uuid: "22222222-2222-4222-8222-222222222222" });
            const res2 = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(inv2, {
                icv: 2,
                previousInvoiceHash: res1.invoiceHashBase64,
            });
            const inv3 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-003", uuid: "33333333-3333-4333-8333-333333333333" });
            const res3 = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(inv3, {
                icv: 3,
                previousInvoiceHash: res2.invoiceHashBase64,
            });
            (0, vitest_1.expect)(res2.previousInvoiceHash).toBe(res1.invoiceHashBase64);
            (0, vitest_1.expect)(res2.xml).toContain(res1.invoiceHashBase64);
            (0, vitest_1.expect)(res3.previousInvoiceHash).toBe(res2.invoiceHashBase64);
            (0, vitest_1.expect)(res3.xml).toContain(res2.invoiceHashBase64);
            (0, vitest_1.expect)(new Set([res1.invoiceHashBase64, res2.invoiceHashBase64, res3.invoiceHashBase64]).size).toBe(3);
            // Mutating Invoice 1 alters its hash and cascades through Invoice 2's hash
            const tamperedInv1 = buildValidSaudiInvoice({
                invoiceNumber: "INV-CHAIN-001",
                uuid: "11111111-1111-4111-8111-111111111111",
                taxTotal: "151.00",
                payableAmount: "1151.00",
            });
            const tamperedRes1 = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(tamperedInv1, {
                icv: 1,
                previousInvoiceHash: fiscal_einvoice_service_1.ZATCA_GENESIS_PIH,
            });
            const res2WithTamperedPrev = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(inv2, {
                icv: 2,
                previousInvoiceHash: tamperedRes1.invoiceHashBase64,
            });
            (0, vitest_1.expect)(tamperedRes1.invoiceHashBase64).not.toBe(res1.invoiceHashBase64);
            (0, vitest_1.expect)(res2WithTamperedPrev.invoiceHashBase64).not.toBe(res2.invoiceHashBase64);
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. XML SPECIAL-CHARACTER ESCAPING & INJECTION PREVENTION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("XML Injection Protection & Special-Character Escaping", () => {
        (0, vitest_1.it)("strictly escapes &, <, >, \", and ' across seller, buyer, line items, and notes", () => {
            (0, vitest_1.expect)((0, fiscal_einvoice_service_1.escapeXml)(`O'Reilly & Sons <"XML">`)).toBe("O&apos;Reilly &amp; Sons &lt;&quot;XML&quot;&gt;");
            const maliciousPayload = `Acme & <InjectedTag attr="x">'Test'</InjectedTag>`;
            const zatca = fiscal_einvoice_service_1.FiscalEinvoiceService.generateZatcaPhase2UblXml(buildValidSaudiInvoice({
                note: maliciousPayload,
                seller: {
                    name: maliciousPayload,
                    vatId: "310122393500003",
                    street: `Floor 3 & "Suite" <A>`,
                    city: "Riyadh",
                    countryCode: "SA",
                },
                buyer: {
                    name: `Buyer's <Corp> & Co`,
                    countryCode: "SA",
                },
                lines: [
                    {
                        id: "1",
                        name: `Consulting & <Audit> "Tier 1" 'Pro'`,
                        description: `Consulting & <Audit> "Tier 1" 'Pro'`,
                        quantity: 1,
                        unitPrice: "100.00",
                        taxRate: 15,
                    },
                ],
                taxExclusiveAmount: "100.00",
                taxTotal: "15.00",
                payableAmount: "115.00",
            }), { icv: 1 });
            (0, vitest_1.expect)(zatca.xml).not.toContain("<InjectedTag");
            (0, vitest_1.expect)(zatca.xml).not.toContain("<Audit>");
            (0, vitest_1.expect)(zatca.xml).not.toContain("<Corp>");
            (0, vitest_1.expect)(zatca.xml).toContain("Acme &amp; &lt;InjectedTag attr=&quot;x&quot;&gt;&apos;Test&apos;&lt;/InjectedTag&gt;");
            (0, vitest_1.expect)(zatca.xml).toContain("Buyer&apos;s &lt;Corp&gt; &amp; Co");
            (0, vitest_1.expect)(zatca.xml).toContain("Consulting &amp; &lt;Audit&gt; &quot;Tier 1&quot; &apos;Pro&apos;");
            const eu = fiscal_einvoice_service_1.FiscalEinvoiceService.generateEuEn16931UblXml(buildValidEuInvoice({
                seller: {
                    name: `Müller & Söhne <GmbH> "DE" 'HQ'`,
                    vatId: "DE123456789",
                    countryCode: "DE",
                },
                buyer: {
                    name: `Client <B2B> & Partners`,
                    vatId: "FRXX999999999",
                    countryCode: "FR",
                },
            }));
            (0, vitest_1.expect)(eu.xml).not.toContain("<GmbH>");
            (0, vitest_1.expect)(eu.xml).not.toContain("<B2B>");
            (0, vitest_1.expect)(eu.xml).toContain("Müller &amp; Söhne &lt;GmbH&gt; &quot;DE&quot; &apos;HQ&apos;");
            (0, vitest_1.expect)(eu.xml).toContain("Client &lt;B2B&gt; &amp; Partners");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 4. EU EN-16931 / PEPPOL BIS 3.0 VALIDATION & XML GENERATION
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("EU EN-16931 Validation & PEPPOL BIS 3.0 UBL 2.1 XML", () => {
        (0, vitest_1.it)("validates a compliant EU invoice and emits PEPPOL BIS Billing 3.0 UBL XML", () => {
            const invoice = buildValidEuInvoice();
            const validation = fiscal_einvoice_service_1.FiscalEinvoiceService.validateEuEn16931Invoice(invoice);
            (0, vitest_1.expect)(validation.valid).toBe(true);
            (0, vitest_1.expect)(validation.errors).toEqual([]);
            (0, vitest_1.expect)(validation.computedTotals).toMatchObject({
                lineExtensionTotal: "239.92",
                taxExclusiveAmount: "239.92",
                taxTotal: "45.58",
                taxInclusiveAmount: "285.50",
                payableAmount: "285.50",
            });
            const generated = fiscal_einvoice_service_1.FiscalEinvoiceService.generateEuEn16931UblXml(invoice);
            (0, vitest_1.expect)(generated.customizationId).toBe(fiscal_einvoice_service_1.EU_EN16931_CUSTOMIZATION_ID);
            (0, vitest_1.expect)(generated.xml).toContain(`<cbc:CustomizationID>${fiscal_einvoice_service_1.EU_EN16931_CUSTOMIZATION_ID}</cbc:CustomizationID>`);
            (0, vitest_1.expect)(generated.xml).toContain("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>");
            (0, vitest_1.expect)(generated.xml).toContain("<cbc:CompanyID>DE123456789</cbc:CompanyID>");
            (0, vitest_1.expect)(generated.xml).toContain("<cbc:CompanyID>FRXX999999999</cbc:CompanyID>");
            (0, vitest_1.expect)(generated.xml).toContain('<cbc:TaxExclusiveAmount currencyID="EUR">239.92</cbc:TaxExclusiveAmount>');
            (0, vitest_1.expect)(generated.xml).toContain('<cbc:PayableAmount currencyID="EUR">285.50</cbc:PayableAmount>');
        });
        (0, vitest_1.it)("rejects missing mandatory fields and invalid EU VAT / ISO currency codes", () => {
            const invalid = buildValidEuInvoice({
                invoiceNumber: "",
                issueDate: "not-a-date",
                currency: "EURO",
                seller: { name: "", vatId: "US123456789" },
                buyer: { name: "" },
                lines: [],
            });
            const validation = fiscal_einvoice_service_1.FiscalEinvoiceService.validateEuEn16931Invoice(invalid);
            (0, vitest_1.expect)(validation.valid).toBe(false);
            const ruleIds = validation.errors.map((e) => e.ruleId);
            (0, vitest_1.expect)(ruleIds).toContain("BT-1");
            (0, vitest_1.expect)(ruleIds).toContain("BT-2");
            (0, vitest_1.expect)(ruleIds).toContain("BT-5");
            (0, vitest_1.expect)(ruleIds).toContain("BT-27");
            (0, vitest_1.expect)(ruleIds).toContain("BT-31");
            (0, vitest_1.expect)(ruleIds).toContain("BT-44");
            (0, vitest_1.expect)(ruleIds).toContain("BR-16");
            (0, vitest_1.expect)(() => fiscal_einvoice_service_1.FiscalEinvoiceService.generateEuEn16931UblXml(invalid)).toThrow(fiscal_einvoice_service_1.FiscalEinvoiceError);
        });
        (0, vitest_1.it)("rejects mismatched line extension sum, VAT total, or payable amount beyond 0.01 Decimal precision", () => {
            // Mismatched sum(lineExtensions) !== taxExclusiveAmount
            const badSubtotal = buildValidEuInvoice({
                taxExclusiveAmount: "250.00",
                taxTotal: "45.58",
                payableAmount: "295.58",
            });
            const resSub = fiscal_einvoice_service_1.FiscalEinvoiceService.validateEuEn16931Invoice(badSubtotal);
            (0, vitest_1.expect)(resSub.valid).toBe(false);
            (0, vitest_1.expect)(resSub.errors.some((e) => e.ruleId === "BR-CO-13")).toBe(true);
            // Mismatched taxTotal vs VAT category calculation
            const badTax = buildValidEuInvoice({
                taxExclusiveAmount: "239.92",
                taxTotal: "50.00",
                payableAmount: "289.92",
            });
            const resTax = fiscal_einvoice_service_1.FiscalEinvoiceService.validateEuEn16931Invoice(badTax);
            (0, vitest_1.expect)(resTax.valid).toBe(false);
            (0, vitest_1.expect)(resTax.errors.some((e) => e.ruleId === "BR-CO-14")).toBe(true);
            // Mismatched taxExclusiveAmount + taxTotal !== payableAmount
            const badPayable = buildValidEuInvoice({
                taxExclusiveAmount: "239.92",
                taxTotal: "45.58",
                payableAmount: "290.00",
            });
            const resPay = fiscal_einvoice_service_1.FiscalEinvoiceService.validateEuEn16931Invoice(badPayable);
            (0, vitest_1.expect)(resPay.valid).toBe(false);
            (0, vitest_1.expect)(resPay.errors.some((e) => e.ruleId === "BR-CO-16")).toBe(true);
            // Generating XML on mismatched totals throws HTTP 422 FiscalEinvoiceError
            try {
                fiscal_einvoice_service_1.FiscalEinvoiceService.generateEuEn16931UblXml(badPayable);
                vitest_1.expect.unreachable("Should have thrown FiscalEinvoiceError");
            }
            catch (err) {
                (0, vitest_1.expect)(err).toBeInstanceOf(fiscal_einvoice_service_1.FiscalEinvoiceError);
                (0, vitest_1.expect)(err.statusCode).toBe(422);
                (0, vitest_1.expect)(err.code).toBe("EU_EN16931_VALIDATION_FAILED");
            }
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 5. MANAGED SCHEDULER REGISTRATION FOR RECURRING INVOICES
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Recurring Invoice ManagedScheduler Registration", () => {
        (0, vitest_1.it)("does not auto-register onto global ManagedSchedulerService during NODE_ENV=test", () => {
            (0, vitest_1.expect)(process.env.NODE_ENV).toBe("test");
            (0, vitest_1.expect)(managed_scheduler_service_1.ManagedSchedulerService.hasJob(recurring_invoice_service_1.RECURRING_INVOICE_DUE_JOB_KEY)).toBe(false);
        });
        (0, vitest_1.it)("registers invoices.recurring.process_due at 02:30 UTC daily and sweeps active tenants", async () => {
            mockTenants.push({ id: "tenant-active-1", status: "active" }, { id: "tenant-trial-2", status: "trial" }, { id: "tenant-suspended-3", status: "suspended" });
            const store = new managed_scheduler_service_1.InMemoryScheduledJobRunStore();
            const scheduler = new managed_scheduler_service_1.ManagedScheduler({
                store,
                logger: { log: () => { }, warn: () => { }, error: () => { } },
            });
            (0, recurring_invoice_service_1.registerRecurringInvoiceSchedule)(scheduler);
            (0, vitest_1.expect)(scheduler.hasJob(recurring_invoice_service_1.RECURRING_INVOICE_DUE_JOB_KEY)).toBe(true);
            const def = scheduler.getJobDefinition(recurring_invoice_service_1.RECURRING_INVOICE_DUE_JOB_KEY);
            (0, vitest_1.expect)(def?.category).toBe("finance");
            (0, vitest_1.expect)(def?.dailyUtcHour).toBe(2);
            (0, vitest_1.expect)(def?.dailyUtcMinute).toBe(30);
            (0, vitest_1.expect)(def?.maxAttempts).toBe(3);
            (0, vitest_1.expect)(def?.tenantScoped).toBe(true);
            const triggerRes = await scheduler.triggerJob(recurring_invoice_service_1.RECURRING_INVOICE_DUE_JOB_KEY, {
                triggerType: "manual",
            });
            (0, vitest_1.expect)(triggerRes.skipped).toBe(false);
            (0, vitest_1.expect)(triggerRes.run?.status).toBe("succeeded");
            (0, vitest_1.expect)(triggerRes.run?.summaryJson).toMatchObject({
                tenantsEvaluated: 2,
                scannedCount: 0,
                generatedCount: 0,
                errorCount: 0,
            });
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 6. EXPRESS HTTP ROUTES (/api/invoices/* E-INVOICING ENDPOINTS)
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Invoices Router E-Invoicing Endpoints & Tenant Isolation", () => {
        function buildApp(tenantId) {
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use((req, _res, next) => {
                req.user = { userId: "user-1", tenantId, email: "finance@acme.test", roles: ["tenant_admin"] };
                req.tenantId = tenantId;
                next();
            });
            app.use("/api/invoices", invoices_routes_1.invoicesRouter);
            return app;
        }
        (0, vitest_1.it)("serves POST /einvoice/validate-eu, GET /:id/einvoice/zatca, GET /:id/einvoice/eu-xml with strict tenant scoping", async () => {
            const tenantA = "tenant-eu-ksa-1";
            const tenantB = "tenant-other-2";
            mockCompanyProfiles.set(tenantA, {
                legalName: "Nordic & Gulf Solutions GmbH",
                email: "billing@nordicgulf.eu",
                registeredAddressLine1: "Alexanderplatz 1",
                registeredCity: "Berlin",
                registeredPostalCode: "10178",
                registeredCountry: "DE",
                gstRegistrations: [
                    { gstin: "310122393500003", isPrimary: true, status: "ACTIVE" },
                ],
            });
            const sale1Id = "11111111-1111-4111-8111-111111111111";
            const sale2Id = "22222222-2222-4222-8222-222222222222";
            mockSalesStore.set(sale1Id, {
                id: sale1Id,
                tenantId: tenantA,
                invoiceNo: "INV-2026-0001",
                customerName: "Riyadh Client Co",
                customerGstin: "300098765400003",
                subtotal: new decimal_js_1.default("1000.00"),
                discountAmt: new decimal_js_1.default("0.00"),
                totalTax: new decimal_js_1.default("150.00"),
                total: new decimal_js_1.default("1150.00"),
                date: new Date("2026-12-08T08:00:00Z"),
                dueDate: new Date("2026-12-23T08:00:00Z"),
                createdAt: new Date("2026-12-08T08:00:00Z"),
                notes: "ZATCA invoice 1",
                customer: { name: "Riyadh Client Co", gstin: "300098765400003", country: "SA", email: "ap@riyadh.sa" },
                tenant: { name: "Nordic & Gulf Solutions GmbH", currency: "SAR" },
                details: [
                    { productName: "Cloud Payroll", quantity: 2, unit: "Pcs", price: new decimal_js_1.default("500.00"), discount: new decimal_js_1.default("0"), taxRate: new decimal_js_1.default("15") },
                ],
            });
            mockSalesStore.set(sale2Id, {
                id: sale2Id,
                tenantId: tenantA,
                invoiceNo: "INV-2026-0002",
                customerName: "Paris Studio SAS",
                customerGstin: "FRXX999999999",
                subtotal: new decimal_js_1.default("200.00"),
                discountAmt: new decimal_js_1.default("0.00"),
                totalTax: new decimal_js_1.default("38.00"),
                total: new decimal_js_1.default("238.00"),
                date: new Date("2026-12-08T09:00:00Z"),
                dueDate: new Date("2027-01-07T09:00:00Z"),
                createdAt: new Date("2026-12-08T09:00:00Z"),
                notes: "EU invoice 2",
                customer: { name: "Paris Studio SAS", gstin: "FRXX999999999", country: "FR", email: "ap@paris.fr" },
                tenant: { name: "Nordic & Gulf Solutions GmbH", currency: "EUR" },
                details: [
                    { productName: "HR Suite", quantity: 2, unit: "Pcs", price: new decimal_js_1.default("100.00"), discount: new decimal_js_1.default("0"), taxRate: new decimal_js_1.default("19") },
                ],
            });
            const appA = buildApp(tenantA);
            const appB = buildApp(tenantB);
            // 1. POST /einvoice/validate-eu (valid & invalid without DB mutation)
            const valOk = await invokeApp(appA, "POST", "/api/invoices/einvoice/validate-eu", buildValidEuInvoice());
            (0, vitest_1.expect)(valOk.status).toBe(200);
            (0, vitest_1.expect)(valOk.json?.valid).toBe(true);
            (0, vitest_1.expect)(valOk.json?.errors).toEqual([]);
            const valBad = await invokeApp(appA, "POST", "/api/invoices/einvoice/validate-eu", buildValidEuInvoice({ payableAmount: "999.99" }));
            (0, vitest_1.expect)(valBad.status).toBe(200);
            (0, vitest_1.expect)(valBad.json?.valid).toBe(false);
            (0, vitest_1.expect)(valBad.json?.errors.some((e) => e.ruleId === "BR-CO-16")).toBe(true);
            // 2. GET /:id/einvoice/zatca (ICV=1 uses genesis PIH, ICV=2 chains from sale 1)
            const zatca1 = await invokeApp(appA, "GET", `/api/invoices/${sale1Id}/einvoice/zatca`);
            (0, vitest_1.expect)(zatca1.status).toBe(200);
            (0, vitest_1.expect)(zatca1.json?.icv).toBe(1);
            (0, vitest_1.expect)(zatca1.json?.previousInvoiceHash).toBe(fiscal_einvoice_service_1.ZATCA_GENESIS_PIH);
            (0, vitest_1.expect)(zatca1.json?.xml).toContain("<cbc:ProfileID>reporting:1.0</cbc:ProfileID>");
            const decoded1 = fiscal_einvoice_service_1.FiscalEinvoiceService.decodeZatcaTlvBase64(zatca1.json?.qrTlvBase64);
            (0, vitest_1.expect)(decoded1.tags[6]).toBe(zatca1.json?.invoiceHashBase64);
            const zatca2 = await invokeApp(appA, "GET", `/api/invoices/${sale2Id}/einvoice/zatca`);
            (0, vitest_1.expect)(zatca2.status).toBe(200);
            (0, vitest_1.expect)(zatca2.json?.icv).toBe(2);
            (0, vitest_1.expect)(zatca2.json?.previousInvoiceHash).not.toBe(fiscal_einvoice_service_1.ZATCA_GENESIS_PIH);
            // 3. GET /:id/einvoice/eu-xml (passes with valid EU VAT override, rejects with 422 on non-EU VAT)
            const euFail = await invokeApp(appA, "GET", `/api/invoices/${sale2Id}/einvoice/eu-xml`);
            (0, vitest_1.expect)(euFail.status).toBe(422);
            (0, vitest_1.expect)(euFail.json?.code).toBe("EU_EN16931_VALIDATION_FAILED");
            const euOk = await invokeApp(appA, "GET", `/api/invoices/${sale2Id}/einvoice/eu-xml?sellerVat=DE123456789&currency=EUR`);
            (0, vitest_1.expect)(euOk.status).toBe(200);
            (0, vitest_1.expect)(euOk.json?.customizationId).toBe(fiscal_einvoice_service_1.EU_EN16931_CUSTOMIZATION_ID);
            (0, vitest_1.expect)(euOk.json?.xml).toContain(fiscal_einvoice_service_1.EU_EN16931_CUSTOMIZATION_ID);
            // 4. Cross-tenant isolation: Tenant B receives 404 for Tenant A's invoice
            const crossTenantZatca = await invokeApp(appB, "GET", `/api/invoices/${sale1Id}/einvoice/zatca`);
            (0, vitest_1.expect)(crossTenantZatca.status).toBe(404);
            const crossTenantEu = await invokeApp(appB, "GET", `/api/invoices/${sale2Id}/einvoice/eu-xml?sellerVat=DE123456789`);
            (0, vitest_1.expect)(crossTenantEu.status).toBe(404);
        });
        (0, vitest_1.it)("preserves all 27 pre-existing invoice, POS, template, recurring, and public routes plus the 3 additive e-invoice routes", () => {
            const routes = (invoices_routes_1.invoicesRouter.stack || [])
                .filter((layer) => layer.route)
                .map((layer) => ({
                path: layer.route.path,
                methods: Object.keys(layer.route.methods),
            }));
            (0, vitest_1.expect)(routes.length).toBe(30);
            const paths = routes.map((r) => `${r.methods[0].toUpperCase()} ${r.path}`);
            (0, vitest_1.expect)(paths).toContain("GET /template-settings");
            (0, vitest_1.expect)(paths).toContain("PUT /template-settings");
            (0, vitest_1.expect)(paths).toContain("POST /template-settings/sample-pdf");
            (0, vitest_1.expect)(paths).toContain("POST /einvoice/validate-eu");
            (0, vitest_1.expect)(paths).toContain("GET /:id/einvoice/zatca");
            (0, vitest_1.expect)(paths).toContain("GET /:id/einvoice/eu-xml");
            (0, vitest_1.expect)(paths).toContain("GET /");
            (0, vitest_1.expect)(paths).toContain("POST /");
            (0, vitest_1.expect)(paths).toContain("GET /recurring");
            (0, vitest_1.expect)(paths).toContain("POST /recurring/process-due");
            (0, vitest_1.expect)(paths).toContain("GET /:id/pdf");
            (0, vitest_1.expect)(paths).toContain("GET /:id");
            (0, vitest_1.expect)(paths).toContain("POST /:id/void");
            (0, vitest_1.expect)(paths).toContain("POST /:id/payments");
            (0, vitest_1.expect)(paths).toContain("GET /pos/sales");
            (0, vitest_1.expect)(paths).toContain("POST /pos/sales");
            (0, vitest_1.expect)(paths).toContain("GET /public/client/statement");
            (0, vitest_1.expect)(paths).toContain("GET /public/:id");
            (0, vitest_1.expect)(paths).toContain("POST /public/:id/pay");
        });
    });
});
