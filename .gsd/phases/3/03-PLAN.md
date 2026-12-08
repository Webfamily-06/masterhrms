---
phase: 3
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/src/services/fiscal-einvoice.service.ts
  - server/src/services/recurring-invoice.service.ts
  - server/src/routes/invoices.routes.ts
  - server/src/services/__tests__/fiscal-einvoice.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "FiscalEinvoiceService generates ZATCA Phase-1 TLV Base64 QR payloads AND Phase-2 compliant UBL 2.1 XML with UUID, Invoice Counter Value (ICV), SHA-256 Invoice Hash, and Previous Invoice Hash (PIH) chaining"
    - "FiscalEinvoiceService generates EU EN-16931 UBL 2.1 XML invoices and structurally validates mandatory VAT IDs, ISO currency, line-item math, and tax totals (closing WorkDo's ZATCA Phase-1-only and EU unvalidated XML gaps)"
    - "RecurringInvoiceService registers its due-invoice sweep (`invoices.recurring.process_due`) on ManagedSchedulerService so recurring billing runs automatically without manual server crontabs"
  artifacts:
    - "server/src/services/fiscal-einvoice.service.ts exists and exports FiscalEinvoiceService"
    - "server/src/services/recurring-invoice.service.ts exports registerRecurringInvoiceSchedule"
    - "server/src/routes/invoices.routes.ts exposes /:id/einvoice/zatca, /:id/einvoice/eu-xml, and /einvoice/validate-eu"
    - "server/src/services/__tests__/fiscal-einvoice.test.ts passes under vitest"
  key_links:
    - "recurring-invoice.service.ts registers into ManagedSchedulerService (Plan 1.3)"
    - "invoices.routes.ts wires ZATCA and EU EN-16931 e-invoice routes to FiscalEinvoiceService"
---

# Plan 3.3: Fiscal E-Invoicing Compliance (ZATCA Phase-2 UBL XML + EU EN-16931) & Managed Recurring Billing

<objective>
Close the exact tax-compliance and automation gaps identified in WorkDo's `ZATCA`, `E-Invoice for European`, and `Recurring Invoice/Bill` add-ons: upgrade ZATCA from Phase-1 QR-only to full **Phase-2 UBL 2.1 XML + SHA-256 PIH Hash Chaining**, add **EU EN-16931 UBL 2.1 XML generation + structural rule validation**, and register recurring invoice billing inside `ManagedSchedulerService`.

Purpose: Make Master HRMS enterprise-ready for Saudi Arabian (ZATCA) and European (PEPPOL/EN-16931) e-invoicing mandates with zero manual OS crontabs.
Output: `FiscalEinvoiceService`, managed recurring schedule registration, `/api/invoices/*` e-invoice endpoints, and Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/recurring-invoice.service.ts
- server/src/routes/invoices.routes.ts
- server/src/services/scheduler/managed-scheduler.service.ts
- docs/workdo-dash-saas-research/addons/finance/zatca-dash-saas-add-on/Addon_Name.md
- docs/workdo-dash-saas-research/addons/finance/e-invoice-for-european-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Build FiscalEinvoiceService for ZATCA Phase-1/2 (TLV QR + UBL 2.1 XML + PIH Chain) and EU EN-16931 XML</name>
  <files>server/src/services/fiscal-einvoice.service.ts, server/src/services/__tests__/fiscal-einvoice.test.ts</files>
  <action>
    1. Create `server/src/services/fiscal-einvoice.service.ts` using `decimal.js` and Node `crypto`:
       - **XML Escaping Helper**: Strictly escape `&`, `<`, `>`, `"`, `'` on all seller/buyer/line text to prevent XML injection.
       - **ZATCA TLV Phase-1 + Phase-2**: `encodeZatcaTlvBase64({ sellerName, vatRegistrationNumber, timestampIso, invoiceTotal, vatTotal, xmlHashBase64? })` encoding Tags 1–5 (and Tag 6 XML SHA-256 hash when Phase-2 is included) cleanly into valid binary TLV Base64; `generateZatcaPhase2UblXml(invoiceInput, { icv, previousInvoiceHash })` producing valid UBL 2.1 XML (`urn:oasis:names:specification:ubl:schema:xsd:Invoice-2`) with `<cbc:ProfileID>reporting:1.0</cbc:ProfileID>`, `<cbc:UUID>`, `<cac:AdditionalDocumentReference>` (`ICV` & `PIH`), `<cac:AccountingSupplierParty>`, `<cac:AccountingCustomerParty>`, `<cac:TaxTotal>`, `<cac:LegalMonetaryTotal>`, and `<cac:InvoiceLine>` elements, returning `{ uuid, icv, previousInvoiceHash, invoiceHashBase64, qrTlvBase64, xml }`.
       - **EU EN-16931 UBL 2.1**: `validateEuEn16931Invoice(invoiceInput)` verifying mandatory Business Rules (BT-1 Invoice Number, BT-2 Issue Date, BT-5 ISO Currency, BT-27/31 Seller Name & EU VAT ID pattern, BT-44 Buyer Name, >= 1 line item, `sum(lineExtensions) === taxExclusiveAmount`, `taxExclusiveAmount + taxTotal === payableAmount` within 0.01 Decimal precision); `generateEuEn16931UblXml(invoiceInput)` emitting PEPPOL BIS Billing 3.0 CustomizationID (`urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0`) UBL XML.
    2. Write `server/src/services/__tests__/fiscal-einvoice.test.ts` decoding generated TLV Base64 bytes back to exact Tags 1–6, verifying SHA-256 PIH chaining across consecutive invoices, verifying XML special-character escaping, verifying valid vs invalid EU EN-16931 business-rule checks, and verifying recurring schedule registration.
    AVOID: Concatenating unescaped user strings directly into XML tags or using JS floats for VAT reconciliation math.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/fiscal-einvoice.test.ts && npm run typecheck:server</verify>
  <done>All ZATCA & EU EN-16931 e-invoice tests pass and `typecheck:server` exits 0.</done>
</task>

<task type="auto">
  <name>Register Recurring Invoice sweep on ManagedSchedulerService and mount ZATCA/EU endpoints on invoices.routes.ts</name>
  <files>server/src/services/recurring-invoice.service.ts, server/src/routes/invoices.routes.ts</files>
  <action>
    1. Inspect `server/src/services/recurring-invoice.service.ts` and add `registerRecurringInvoiceSchedule()` that registers `invoices.recurring.process_due` (daily UTC 02:30, `maxAttempts: 3`, `category: "finance"`) in `ManagedSchedulerService` invoking the existing due-invoice processor across active tenants (guarded cleanly for `NODE_ENV !== "test"`).
    2. Inspect `server/src/routes/invoices.routes.ts` and mount authenticated tenant-scoped e-invoicing endpoints (preserving all 23 existing invoice routes):
       - `GET /:id/einvoice/zatca` (generates Phase-2 ZATCA UBL XML + TLV QR Base64 + PIH hash for tenant's invoice)
       - `GET /:id/einvoice/eu-xml` (validates and generates EU EN-16931 / PEPPOL BIS 3.0 UBL XML)
       - `POST /einvoice/validate-eu` (validates an invoice payload against EN-16931 business rules without mutating DB)
    AVOID: Breaking any existing `/api/invoices/*` or `/api/invoices/recurring/*` endpoints.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/fiscal-einvoice.test.ts && npm run typecheck:server</verify>
  <done>Server compiles cleanly, recurring invoice job is registered with ManagedSchedulerService, and all e-invoice tests pass.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/fiscal-einvoice.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] ZATCA TLV tags 1-6 decode accurately and EU EN-16931 rejects mismatched line/tax totals
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
