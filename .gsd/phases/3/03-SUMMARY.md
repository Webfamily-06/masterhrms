---
phase: 3
plan: 3
completed_at: 2026-12-08T09:45:30Z
duration_minutes: 11
status: complete
---

# Summary: Plan 3.3 — Fiscal E-Invoicing Compliance (ZATCA Phase-2 UBL XML + EU EN-16931) & Managed Recurring Billing

## Results

- **Tasks:** 2/2 completed
- **Commits:** 0 (deferred to orchestrator wave commit)
- **Verification:** Passed (`vitest` 12/12 passed, `typecheck:server` exit 0)

---

## Tasks Completed

| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Build `FiscalEinvoiceService` for ZATCA Phase-1/2 (TLV QR Tags 1–6 + UBL 2.1 XML + SHA-256 PIH chain) and EU EN-16931 / PEPPOL BIS 3.0 XML & Decimal.js validator + Vitest suite | — (wave commit) | Complete |
| 2 | Register recurring invoice sweep (`invoices.recurring.process_due`) on `ManagedSchedulerService` and mount authenticated tenant-scoped ZATCA & EU e-invoice routes on `invoices.routes.ts` | — (wave commit) | Complete |

---

## Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `server/src/services/fiscal-einvoice.service.ts` | Created | Implemented `FiscalEinvoiceService`, `FiscalEinvoiceError`, and `escapeXml` using `decimal.js` and Node `crypto`. Added ZATCA Phase-1/2 binary TLV Base64 encoder/decoder (`Tags 1–6` using UTF-8 byte lengths for Arabic/English names), ZATCA Phase-2 UBL 2.1 XML generator (`reporting:1.0`, `UUID`, `ICV`, `PIH` chaining with `ZATCA_GENESIS_PIH`, SHA-256 `invoiceHashBase64` over unsigned canonical XML, and embedded Phase-2 QR attachment), and EU EN-16931 / PEPPOL BIS Billing 3.0 validator (`validateEuEn16931Invoice` checking BT-1/BT-2/BT-5/BT-27/BT-31/BT-44/BR-16/BR-CO-04/BR-CO-13/BR-CO-14/BR-CO-15/BR-CO-16 within `0.01` Decimal precision) and XML emitter (`generateEuEn16931UblXml`). |
| `server/src/services/recurring-invoice.service.ts` | Modified | Added `RECURRING_INVOICE_DUE_JOB_KEY` (`invoices.recurring.process_due`), `runScheduledRecurringInvoiceSweep()` (tenant-scoped or multi-tenant sweep across active workspaces with per-tenant fault isolation), and `registerRecurringInvoiceSchedule()` registering daily `02:30 UTC`, `maxAttempts: 3`, `category: "finance"`, `tenantScoped: true` on `ManagedSchedulerService` (auto-registration cleanly guarded with `process.env.NODE_ENV !== "test"`). |
| `server/src/routes/invoices.routes.ts` | Modified | Mounted 3 additive authenticated, tenant-scoped routes (`POST /einvoice/validate-eu`, `GET /:id/einvoice/zatca`, `GET /:id/einvoice/eu-xml`) supporting JSON and `?format=xml` attachment export, ICV/PIH chain derivation, and HTTP 422 structured validation responses, while keeping all 23 pre-existing invoice routes untouched. |
| `server/src/services/__tests__/fiscal-einvoice.test.ts` | Created | Added 12 Vitest tests verifying ZATCA TLV Tags 1–5 & Tag 6 Base64 byte round-trips (including multi-byte UTF-8 Arabic text), ZATCA Phase-2 UBL 2.1 XML + PIH chaining and tamper propagation, XML special-character escaping (`&`, `<`, `>`, `"`, `'`), EU EN-16931 valid vs invalid rule checks (missing fields, invalid VAT/ISO codes, mismatched line/VAT/payable Decimal totals), `ManagedScheduler` registration & test-env guard, HTTP route tenant isolation, and preservation of all 23 pre-existing routes. |

---

## Deviations Applied

None — executed strictly within declared `files_modified`.

---

## Verification

| Check | Status | Evidence |
|-------|--------|----------|
| `npm --prefix server run test -- src/services/__tests__/fiscal-einvoice.test.ts` | Pass | `1 passed (1)`, `12 passed (12)` in 77ms (exit 0) |
| `npm run typecheck:server` | Pass | `tsc -p tsconfig.json --noEmit` completed with 0 errors (exit 0) |

---

## Must-Haves Confirmed

- `FiscalEinvoiceService` generates ZATCA Phase-1 TLV Base64 QR (Tags 1–5) and Phase-2 UBL 2.1 XML with UUID, ICV, SHA-256 `invoiceHashBase64` (Tag 6), and PIH chaining.
- `FiscalEinvoiceService` structurally validates EU EN-16931 mandatory business rules and Decimal.js line/tax/payable reconciliation before emitting PEPPOL BIS Billing 3.0 UBL 2.1 XML.
- `registerRecurringInvoiceSchedule()` registers `invoices.recurring.process_due` (02:30 UTC daily, `category: "finance"`, `maxAttempts: 3`) on `ManagedSchedulerService` with clean `NODE_ENV !== "test"` guard.
- `invoices.routes.ts` exposes `POST /einvoice/validate-eu`, `GET /:id/einvoice/zatca`, and `GET /:id/einvoice/eu-xml` with all 23 existing routes preserved.
