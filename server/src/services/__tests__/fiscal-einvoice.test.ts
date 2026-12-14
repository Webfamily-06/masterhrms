import http from "http";
import express from "express";
import { describe, it, expect, beforeEach, vi } from "vitest";
import Decimal from "decimal.js";
import {
  InMemoryScheduledJobRunStore,
  ManagedScheduler,
  ManagedSchedulerService,
} from "../scheduler/managed-scheduler.service";

const mockSalesStore = vi.hoisted(() => new Map<string, any>());
const mockCompanyProfiles = vi.hoisted(() => new Map<string, any>());
const mockTenants = vi.hoisted(() => [] as Array<{ id: string; status: string }>);

const mockPrisma = vi.hoisted(() => ({
  tenant: {
    findMany: vi.fn(async (args?: any) => {
      // Tenant has no `status` column: status lives on the `subscription` relation.
      const clauses: any[] = args?.where?.OR || [];
      const statuses: string[] | undefined = clauses
        .map((c) => c?.subscription?.is?.status?.in)
        .find(Boolean);
      return mockTenants
        .filter((t) => !statuses || statuses.includes(t.status))
        .map((t) => ({ id: t.id }));
    }),
    findUnique: vi.fn(async (args?: any) => {
      return mockTenants.find((t) => t.id === args?.where?.id) || null;
    }),
  },
  recurringInvoice: {
    findMany: vi.fn(async () => []),
  },
  sale: {
    findFirst: vi.fn(async (args?: any) => {
      const where = args?.where || {};
      const tenantId = where.tenantId;
      const all = Array.from(mockSalesStore.values()).filter((s) =>
        tenantId ? s.tenantId === tenantId : true
      );

      // Lookup by id or invoiceNo
      if (
        Array.isArray(where.OR) &&
        where.OR.some((c: any) => typeof c.id === "string" || typeof c.invoiceNo === "string")
      ) {
        const match = all.find((s) =>
          where.OR.some((c: any) => (typeof c.id === "string" && s.id === c.id) || (typeof c.invoiceNo === "string" && s.invoiceNo === c.invoiceNo))
        );
        return match || null;
      }

      // Lookup preceding sale for PIH chaining
      if (Array.isArray(where.OR) && where.OR.some((c: any) => c.createdAt?.lt)) {
        const ltCond = where.OR.find((c: any) => c.createdAt?.lt);
        const eqCond = where.OR.find((c: any) => c.id?.lt);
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
    count: vi.fn(async (args?: any) => {
      const where = args?.where || {};
      const tenantId = where.tenantId;
      const all = Array.from(mockSalesStore.values()).filter((s) =>
        tenantId ? s.tenantId === tenantId : true
      );

      if (Array.isArray(where.OR) && where.OR.some((c: any) => c.createdAt?.lt)) {
        const ltCond = where.OR.find((c: any) => c.createdAt?.lt);
        const eqCond = where.OR.find((c: any) => c.id?.lt);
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

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../company-profile/company-profile.service", () => ({
  CompanyProfileService: {
    getProfile: vi.fn(async (tenantId: string) => mockCompanyProfiles.get(tenantId) || null),
  },
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    return next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  FiscalEinvoiceService,
  FiscalEinvoiceError,
  FiscalInvoiceInput,
  escapeXml,
  EU_EN16931_CUSTOMIZATION_ID,
  ZATCA_GENESIS_PIH,
  ZATCA_REPORTING_PROFILE_ID,
} from "../fiscal-einvoice.service";
import {
  RECURRING_INVOICE_DUE_JOB_KEY,
  registerRecurringInvoiceSchedule,
} from "../recurring-invoice.service";
import { invoicesRouter } from "../../routes/invoices.routes";

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; text: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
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
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = JSON.parse(text);
            } catch {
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
        }
      );
      req.on("error", (err) => {
        server.close(() => reject(err));
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

function buildValidSaudiInvoice(overrides: Partial<FiscalInvoiceInput> = {}): FiscalInvoiceInput {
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

function buildValidEuInvoice(overrides: Partial<FiscalInvoiceInput> = {}): FiscalInvoiceInput {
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

describe("FiscalEinvoiceService & Managed Recurring Billing", () => {
  beforeEach(() => {
    mockSalesStore.clear();
    mockCompanyProfiles.clear();
    mockTenants.length = 0;
    vi.clearAllMocks();
  });

  // ═══════════════════════════════════════════════════════════════════
  // 1. ZATCA PHASE-1 & PHASE-2 BINARY TLV BASE64 ENCODING / DECODING
  // ═══════════════════════════════════════════════════════════════════
  describe("ZATCA Binary TLV Base64 Encoding & Decoding (Tags 1–6)", () => {
    it("encodes and decodes Phase-1 Tags 1–5 accurately including multi-byte UTF-8 Arabic names", () => {
      const sellerName = "شركة النخبة للتقنية - Elite Tech";
      const tlvBase64 = FiscalEinvoiceService.encodeZatcaTlvBase64({
        sellerName,
        vatRegistrationNumber: "310122393500003",
        timestampIso: "2026-12-08T10:30:00Z",
        invoiceTotal: new Decimal("1150.5"),
        vatTotal: new Decimal("150.07"),
      });

      // Verify raw TLV byte framing directly (Tag, UTF-8 byte length, Value bytes)
      const raw = Buffer.from(tlvBase64, "base64");
      expect(raw[0]).toBe(1);
      expect(raw[1]).toBe(Buffer.byteLength(sellerName, "utf8"));
      expect(raw[1]).toBeGreaterThan(sellerName.length); // Multi-byte Arabic UTF-8 proof

      const decoded = FiscalEinvoiceService.decodeZatcaTlvBase64(tlvBase64);
      expect(decoded.tags[1]).toBe(sellerName);
      expect(decoded.tags[2]).toBe("310122393500003");
      expect(decoded.tags[3]).toBe("2026-12-08T10:30:00Z");
      expect(decoded.tags[4]).toBe("1150.50");
      expect(decoded.tags[5]).toBe("150.07");
      expect(decoded.tags[6]).toBeUndefined();
      expect(decoded.isPhase2).toBe(false);
    });

    it("encodes and decodes Phase-2 Tag 6 (SHA-256 XML hash Base64) cleanly", () => {
      const xmlHash = FiscalEinvoiceService.computeInvoiceHashBase64("<Invoice>sample</Invoice>");
      const tlvBase64 = FiscalEinvoiceService.encodeZatcaTlvBase64({
        sellerName: "Riyadh Digital Corp",
        vatRegistrationNumber: "310122393500003",
        timestampIso: "2026-12-08T11:00:00Z",
        invoiceTotal: "2300.00",
        vatTotal: "300.00",
        xmlHashBase64: xmlHash,
      });

      const decoded = FiscalEinvoiceService.decodeZatcaTlvBase64(tlvBase64);
      expect(decoded.tags[1]).toBe("Riyadh Digital Corp");
      expect(decoded.tags[2]).toBe("310122393500003");
      expect(decoded.tags[3]).toBe("2026-12-08T11:00:00Z");
      expect(decoded.tags[4]).toBe("2300.00");
      expect(decoded.tags[5]).toBe("300.00");
      expect(decoded.tags[6]).toBe(xmlHash);
      expect(decoded.xmlHashBase64).toBe(xmlHash);
      expect(decoded.isPhase2).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 2. ZATCA PHASE-2 UBL 2.1 XML GENERATION & PIH HASH CHAINING
  // ═══════════════════════════════════════════════════════════════════
  describe("ZATCA Phase-2 UBL 2.1 XML & PIH Chaining", () => {
    it("generates UBL 2.1 XML with UUID, ICV, PIH, SHA-256 hash, and Phase-2 QR Tag 6 matching invoiceHashBase64", () => {
      const inv1 = buildValidSaudiInvoice({ invoiceNumber: "INV-KSA-0001" });
      const res1 = FiscalEinvoiceService.generateZatcaPhase2UblXml(inv1, {
        icv: 1,
        previousInvoiceHash: ZATCA_GENESIS_PIH,
      });

      expect(res1.icv).toBe(1);
      expect(res1.previousInvoiceHash).toBe(ZATCA_GENESIS_PIH);
      expect(res1.uuid).toMatch(/^[0-9a-f-]{36}$/i);
      expect(res1.invoiceHashBase64).toMatch(/^[A-Za-z0-9+/=]{44}$/);
      expect(res1.warnings).toEqual([]);

      // Verify required UBL 2.1 XML elements
      expect(res1.xml).toContain('xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"');
      expect(res1.xml).toContain(`<cbc:ProfileID>${ZATCA_REPORTING_PROFILE_ID}</cbc:ProfileID>`);
      expect(res1.xml).toContain(`<cbc:UUID>${res1.uuid}</cbc:UUID>`);
      expect(res1.xml).toContain("<cbc:ID>ICV</cbc:ID>");
      expect(res1.xml).toContain("<cbc:UUID>1</cbc:UUID>");
      expect(res1.xml).toContain("<cbc:ID>PIH</cbc:ID>");
      expect(res1.xml).toContain(ZATCA_GENESIS_PIH);
      expect(res1.xml).toContain("<cac:AccountingSupplierParty>");
      expect(res1.xml).toContain("<cac:AccountingCustomerParty>");
      expect(res1.xml).toContain("<cac:TaxTotal>");
      expect(res1.xml).toContain("<cac:LegalMonetaryTotal>");
      expect(res1.xml).toContain("<cac:InvoiceLine>");
      expect(res1.xml).toContain(res1.qrTlvBase64);

      // Verify QR TLV Tag 6 equals SHA-256 invoice hash
      const decodedQr = FiscalEinvoiceService.decodeZatcaTlvBase64(res1.qrTlvBase64);
      expect(decodedQr.isPhase2).toBe(true);
      expect(decodedQr.tags[1]).toBe(inv1.seller.name);
      expect(decodedQr.tags[2]).toBe("310122393500003");
      expect(decodedQr.tags[4]).toBe("1150.00");
      expect(decodedQr.tags[5]).toBe("150.00");
      expect(decodedQr.tags[6]).toBe(res1.invoiceHashBase64);
    });

    it("chains PIH cryptographically across consecutive invoices and detects upstream mutations", () => {
      const inv1 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-001", uuid: "11111111-1111-4111-8111-111111111111" });
      const res1 = FiscalEinvoiceService.generateZatcaPhase2UblXml(inv1, {
        icv: 1,
        previousInvoiceHash: ZATCA_GENESIS_PIH,
      });

      const inv2 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-002", uuid: "22222222-2222-4222-8222-222222222222" });
      const res2 = FiscalEinvoiceService.generateZatcaPhase2UblXml(inv2, {
        icv: 2,
        previousInvoiceHash: res1.invoiceHashBase64,
      });

      const inv3 = buildValidSaudiInvoice({ invoiceNumber: "INV-CHAIN-003", uuid: "33333333-3333-4333-8333-333333333333" });
      const res3 = FiscalEinvoiceService.generateZatcaPhase2UblXml(inv3, {
        icv: 3,
        previousInvoiceHash: res2.invoiceHashBase64,
      });

      expect(res2.previousInvoiceHash).toBe(res1.invoiceHashBase64);
      expect(res2.xml).toContain(res1.invoiceHashBase64);
      expect(res3.previousInvoiceHash).toBe(res2.invoiceHashBase64);
      expect(res3.xml).toContain(res2.invoiceHashBase64);
      expect(new Set([res1.invoiceHashBase64, res2.invoiceHashBase64, res3.invoiceHashBase64]).size).toBe(3);

      // Mutating Invoice 1 alters its hash and cascades through Invoice 2's hash
      const tamperedInv1 = buildValidSaudiInvoice({
        invoiceNumber: "INV-CHAIN-001",
        uuid: "11111111-1111-4111-8111-111111111111",
        taxTotal: "151.00",
        payableAmount: "1151.00",
      });
      const tamperedRes1 = FiscalEinvoiceService.generateZatcaPhase2UblXml(tamperedInv1, {
        icv: 1,
        previousInvoiceHash: ZATCA_GENESIS_PIH,
      });
      const res2WithTamperedPrev = FiscalEinvoiceService.generateZatcaPhase2UblXml(inv2, {
        icv: 2,
        previousInvoiceHash: tamperedRes1.invoiceHashBase64,
      });

      expect(tamperedRes1.invoiceHashBase64).not.toBe(res1.invoiceHashBase64);
      expect(res2WithTamperedPrev.invoiceHashBase64).not.toBe(res2.invoiceHashBase64);
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 3. XML SPECIAL-CHARACTER ESCAPING & INJECTION PREVENTION
  // ═══════════════════════════════════════════════════════════════════
  describe("XML Injection Protection & Special-Character Escaping", () => {
    it("strictly escapes &, <, >, \", and ' across seller, buyer, line items, and notes", () => {
      expect(escapeXml(`O'Reilly & Sons <"XML">`)).toBe(
        "O&apos;Reilly &amp; Sons &lt;&quot;XML&quot;&gt;"
      );

      const maliciousPayload = `Acme & <InjectedTag attr="x">'Test'</InjectedTag>`;
      const zatca = FiscalEinvoiceService.generateZatcaPhase2UblXml(
        buildValidSaudiInvoice({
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
        }),
        { icv: 1 }
      );

      expect(zatca.xml).not.toContain("<InjectedTag");
      expect(zatca.xml).not.toContain("<Audit>");
      expect(zatca.xml).not.toContain("<Corp>");
      expect(zatca.xml).toContain(
        "Acme &amp; &lt;InjectedTag attr=&quot;x&quot;&gt;&apos;Test&apos;&lt;/InjectedTag&gt;"
      );
      expect(zatca.xml).toContain("Buyer&apos;s &lt;Corp&gt; &amp; Co");
      expect(zatca.xml).toContain("Consulting &amp; &lt;Audit&gt; &quot;Tier 1&quot; &apos;Pro&apos;");

      const eu = FiscalEinvoiceService.generateEuEn16931UblXml(
        buildValidEuInvoice({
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
        })
      );
      expect(eu.xml).not.toContain("<GmbH>");
      expect(eu.xml).not.toContain("<B2B>");
      expect(eu.xml).toContain("Müller &amp; Söhne &lt;GmbH&gt; &quot;DE&quot; &apos;HQ&apos;");
      expect(eu.xml).toContain("Client &lt;B2B&gt; &amp; Partners");
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 4. EU EN-16931 / PEPPOL BIS 3.0 VALIDATION & XML GENERATION
  // ═══════════════════════════════════════════════════════════════════
  describe("EU EN-16931 Validation & PEPPOL BIS 3.0 UBL 2.1 XML", () => {
    it("validates a compliant EU invoice and emits PEPPOL BIS Billing 3.0 UBL XML", () => {
      const invoice = buildValidEuInvoice();
      const validation = FiscalEinvoiceService.validateEuEn16931Invoice(invoice);

      expect(validation.valid).toBe(true);
      expect(validation.errors).toEqual([]);
      expect(validation.computedTotals).toMatchObject({
        lineExtensionTotal: "239.92",
        taxExclusiveAmount: "239.92",
        taxTotal: "45.58",
        taxInclusiveAmount: "285.50",
        payableAmount: "285.50",
      });

      const generated = FiscalEinvoiceService.generateEuEn16931UblXml(invoice);
      expect(generated.customizationId).toBe(EU_EN16931_CUSTOMIZATION_ID);
      expect(generated.xml).toContain(`<cbc:CustomizationID>${EU_EN16931_CUSTOMIZATION_ID}</cbc:CustomizationID>`);
      expect(generated.xml).toContain("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>");
      expect(generated.xml).toContain("<cbc:CompanyID>DE123456789</cbc:CompanyID>");
      expect(generated.xml).toContain("<cbc:CompanyID>FRXX999999999</cbc:CompanyID>");
      expect(generated.xml).toContain('<cbc:TaxExclusiveAmount currencyID="EUR">239.92</cbc:TaxExclusiveAmount>');
      expect(generated.xml).toContain('<cbc:PayableAmount currencyID="EUR">285.50</cbc:PayableAmount>');
    });

    it("rejects missing mandatory fields and invalid EU VAT / ISO currency codes", () => {
      const invalid = buildValidEuInvoice({
        invoiceNumber: "",
        issueDate: "not-a-date",
        currency: "EURO",
        seller: { name: "", vatId: "US123456789" },
        buyer: { name: "" },
        lines: [],
      });

      const validation = FiscalEinvoiceService.validateEuEn16931Invoice(invalid);
      expect(validation.valid).toBe(false);
      const ruleIds = validation.errors.map((e) => e.ruleId);
      expect(ruleIds).toContain("BT-1");
      expect(ruleIds).toContain("BT-2");
      expect(ruleIds).toContain("BT-5");
      expect(ruleIds).toContain("BT-27");
      expect(ruleIds).toContain("BT-31");
      expect(ruleIds).toContain("BT-44");
      expect(ruleIds).toContain("BR-16");

      expect(() => FiscalEinvoiceService.generateEuEn16931UblXml(invalid)).toThrow(FiscalEinvoiceError);
    });

    it("rejects mismatched line extension sum, VAT total, or payable amount beyond 0.01 Decimal precision", () => {
      // Mismatched sum(lineExtensions) !== taxExclusiveAmount
      const badSubtotal = buildValidEuInvoice({
        taxExclusiveAmount: "250.00",
        taxTotal: "45.58",
        payableAmount: "295.58",
      });
      const resSub = FiscalEinvoiceService.validateEuEn16931Invoice(badSubtotal);
      expect(resSub.valid).toBe(false);
      expect(resSub.errors.some((e) => e.ruleId === "BR-CO-13")).toBe(true);

      // Mismatched taxTotal vs VAT category calculation
      const badTax = buildValidEuInvoice({
        taxExclusiveAmount: "239.92",
        taxTotal: "50.00",
        payableAmount: "289.92",
      });
      const resTax = FiscalEinvoiceService.validateEuEn16931Invoice(badTax);
      expect(resTax.valid).toBe(false);
      expect(resTax.errors.some((e) => e.ruleId === "BR-CO-14")).toBe(true);

      // Mismatched taxExclusiveAmount + taxTotal !== payableAmount
      const badPayable = buildValidEuInvoice({
        taxExclusiveAmount: "239.92",
        taxTotal: "45.58",
        payableAmount: "290.00",
      });
      const resPay = FiscalEinvoiceService.validateEuEn16931Invoice(badPayable);
      expect(resPay.valid).toBe(false);
      expect(resPay.errors.some((e) => e.ruleId === "BR-CO-16")).toBe(true);

      // Generating XML on mismatched totals throws HTTP 422 FiscalEinvoiceError
      try {
        FiscalEinvoiceService.generateEuEn16931UblXml(badPayable);
        expect.unreachable("Should have thrown FiscalEinvoiceError");
      } catch (err) {
        expect(err).toBeInstanceOf(FiscalEinvoiceError);
        expect((err as FiscalEinvoiceError).statusCode).toBe(422);
        expect((err as FiscalEinvoiceError).code).toBe("EU_EN16931_VALIDATION_FAILED");
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 5. MANAGED SCHEDULER REGISTRATION FOR RECURRING INVOICES
  // ═══════════════════════════════════════════════════════════════════
  describe("Recurring Invoice ManagedScheduler Registration", () => {
    it("does not auto-register onto global ManagedSchedulerService during NODE_ENV=test", () => {
      expect(process.env.NODE_ENV).toBe("test");
      expect(ManagedSchedulerService.hasJob(RECURRING_INVOICE_DUE_JOB_KEY)).toBe(false);
    });

    it("registers invoices.recurring.process_due at 02:30 UTC daily and sweeps active tenants", async () => {
      mockTenants.push(
        { id: "tenant-active-1", status: "active" },
        { id: "tenant-trial-2", status: "trial" },
        { id: "tenant-suspended-3", status: "suspended" }
      );

      const store = new InMemoryScheduledJobRunStore();
      const scheduler = new ManagedScheduler({
        store,
        logger: { log: () => {}, warn: () => {}, error: () => {} },
      });

      registerRecurringInvoiceSchedule(scheduler);

      expect(scheduler.hasJob(RECURRING_INVOICE_DUE_JOB_KEY)).toBe(true);
      const def = scheduler.getJobDefinition(RECURRING_INVOICE_DUE_JOB_KEY);
      expect(def?.category).toBe("finance");
      expect(def?.dailyUtcHour).toBe(2);
      expect(def?.dailyUtcMinute).toBe(30);
      expect(def?.maxAttempts).toBe(3);
      expect(def?.tenantScoped).toBe(true);

      const triggerRes = await scheduler.triggerJob(RECURRING_INVOICE_DUE_JOB_KEY, {
        triggerType: "manual",
      });
      expect(triggerRes.skipped).toBe(false);
      expect(triggerRes.run?.status).toBe("succeeded");
      expect(triggerRes.run?.summaryJson).toMatchObject({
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
  describe("Invoices Router E-Invoicing Endpoints & Tenant Isolation", () => {
    function buildApp(tenantId: string) {
      const app = express();
      app.use(express.json());
      app.use((req: any, _res, next) => {
        req.user = { userId: "user-1", tenantId, email: "finance@acme.test", roles: ["tenant_admin"] };
        req.tenantId = tenantId;
        next();
      });
      app.use("/api/invoices", invoicesRouter);
      return app;
    }

    it("serves POST /einvoice/validate-eu, GET /:id/einvoice/zatca, GET /:id/einvoice/eu-xml with strict tenant scoping", async () => {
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
        subtotal: new Decimal("1000.00"),
        discountAmt: new Decimal("0.00"),
        totalTax: new Decimal("150.00"),
        total: new Decimal("1150.00"),
        date: new Date("2026-12-08T08:00:00Z"),
        dueDate: new Date("2026-12-23T08:00:00Z"),
        createdAt: new Date("2026-12-08T08:00:00Z"),
        notes: "ZATCA invoice 1",
        customer: { name: "Riyadh Client Co", gstin: "300098765400003", country: "SA", email: "ap@riyadh.sa" },
        tenant: { name: "Nordic & Gulf Solutions GmbH", currency: "SAR" },
        details: [
          { productName: "Cloud Payroll", quantity: 2, unit: "Pcs", price: new Decimal("500.00"), discount: new Decimal("0"), taxRate: new Decimal("15") },
        ],
      });

      mockSalesStore.set(sale2Id, {
        id: sale2Id,
        tenantId: tenantA,
        invoiceNo: "INV-2026-0002",
        customerName: "Paris Studio SAS",
        customerGstin: "FRXX999999999",
        subtotal: new Decimal("200.00"),
        discountAmt: new Decimal("0.00"),
        totalTax: new Decimal("38.00"),
        total: new Decimal("238.00"),
        date: new Date("2026-12-08T09:00:00Z"),
        dueDate: new Date("2027-01-07T09:00:00Z"),
        createdAt: new Date("2026-12-08T09:00:00Z"),
        notes: "EU invoice 2",
        customer: { name: "Paris Studio SAS", gstin: "FRXX999999999", country: "FR", email: "ap@paris.fr" },
        tenant: { name: "Nordic & Gulf Solutions GmbH", currency: "EUR" },
        details: [
          { productName: "HR Suite", quantity: 2, unit: "Pcs", price: new Decimal("100.00"), discount: new Decimal("0"), taxRate: new Decimal("19") },
        ],
      });

      const appA = buildApp(tenantA);
      const appB = buildApp(tenantB);

      // 1. POST /einvoice/validate-eu (valid & invalid without DB mutation)
      const valOk = await invokeApp(appA, "POST", "/api/invoices/einvoice/validate-eu", buildValidEuInvoice() as any);
      expect(valOk.status).toBe(200);
      expect(valOk.json?.valid).toBe(true);
      expect(valOk.json?.errors).toEqual([]);

      const valBad = await invokeApp(
        appA,
        "POST",
        "/api/invoices/einvoice/validate-eu",
        buildValidEuInvoice({ payableAmount: "999.99" }) as any
      );
      expect(valBad.status).toBe(200);
      expect(valBad.json?.valid).toBe(false);
      expect(valBad.json?.errors.some((e: any) => e.ruleId === "BR-CO-16")).toBe(true);

      // 2. GET /:id/einvoice/zatca (ICV=1 uses genesis PIH, ICV=2 chains from sale 1)
      const zatca1 = await invokeApp(appA, "GET", `/api/invoices/${sale1Id}/einvoice/zatca`);
      expect(zatca1.status).toBe(200);
      expect(zatca1.json?.icv).toBe(1);
      expect(zatca1.json?.previousInvoiceHash).toBe(ZATCA_GENESIS_PIH);
      expect(zatca1.json?.xml).toContain("<cbc:ProfileID>reporting:1.0</cbc:ProfileID>");
      const decoded1 = FiscalEinvoiceService.decodeZatcaTlvBase64(zatca1.json?.qrTlvBase64);
      expect(decoded1.tags[6]).toBe(zatca1.json?.invoiceHashBase64);

      const zatca2 = await invokeApp(appA, "GET", `/api/invoices/${sale2Id}/einvoice/zatca`);
      expect(zatca2.status).toBe(200);
      expect(zatca2.json?.icv).toBe(2);
      expect(zatca2.json?.previousInvoiceHash).not.toBe(ZATCA_GENESIS_PIH);

      // 3. GET /:id/einvoice/eu-xml (passes with valid EU VAT override, rejects with 422 on non-EU VAT)
      const euFail = await invokeApp(appA, "GET", `/api/invoices/${sale2Id}/einvoice/eu-xml`);
      expect(euFail.status).toBe(422);
      expect(euFail.json?.code).toBe("EU_EN16931_VALIDATION_FAILED");

      const euOk = await invokeApp(
        appA,
        "GET",
        `/api/invoices/${sale2Id}/einvoice/eu-xml?sellerVat=DE123456789&currency=EUR`
      );
      expect(euOk.status).toBe(200);
      expect(euOk.json?.customizationId).toBe(EU_EN16931_CUSTOMIZATION_ID);
      expect(euOk.json?.xml).toContain(EU_EN16931_CUSTOMIZATION_ID);

      // 4. Cross-tenant isolation: Tenant B receives 404 for Tenant A's invoice
      const crossTenantZatca = await invokeApp(appB, "GET", `/api/invoices/${sale1Id}/einvoice/zatca`);
      expect(crossTenantZatca.status).toBe(404);

      const crossTenantEu = await invokeApp(appB, "GET", `/api/invoices/${sale2Id}/einvoice/eu-xml?sellerVat=DE123456789`);
      expect(crossTenantEu.status).toBe(404);
    });

    it("preserves all 27 pre-existing invoice, POS, template, recurring, and public routes plus the 3 additive e-invoice routes", () => {
      const routes = (invoicesRouter.stack || [])
        .filter((layer: any) => layer.route)
        .map((layer: any) => ({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods),
        }));

      expect(routes.length).toBe(30);
      const paths = routes.map((r: any) => `${r.methods[0].toUpperCase()} ${r.path}`);
      expect(paths).toContain("GET /template-settings");
      expect(paths).toContain("PUT /template-settings");
      expect(paths).toContain("POST /template-settings/sample-pdf");
      expect(paths).toContain("POST /einvoice/validate-eu");
      expect(paths).toContain("GET /:id/einvoice/zatca");
      expect(paths).toContain("GET /:id/einvoice/eu-xml");
      expect(paths).toContain("GET /");
      expect(paths).toContain("POST /");
      expect(paths).toContain("GET /recurring");
      expect(paths).toContain("POST /recurring/process-due");
      expect(paths).toContain("GET /:id/pdf");
      expect(paths).toContain("GET /:id");
      expect(paths).toContain("POST /:id/void");
      expect(paths).toContain("POST /:id/payments");
      expect(paths).toContain("GET /pos/sales");
      expect(paths).toContain("POST /pos/sales");
      expect(paths).toContain("GET /public/client/statement");
      expect(paths).toContain("GET /public/:id");
      expect(paths).toContain("POST /public/:id/pay");
    });
  });
});
