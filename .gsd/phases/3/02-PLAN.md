---
phase: 3
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/services/finance-extensions.service.ts
  - server/src/routes/accounting.routes.ts
  - server/src/services/__tests__/finance-extensions.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "FinanceExtensionsService computes chronological Double-Entry Ledger Summaries with exact Decimal.js running balances per account and enforces balanced journal entries (sum(debits) === sum(credits))"
    - "Petty Cash Imprest Fund tracks float limit, custodian, expense vouchers with remaining-balance guard (rejecting overdrafts), and automatic replenishment triggers when balance drops below threshold"
    - "Asset Borrow & Rent lifecycle tracks active checkout, due date, return inspection condition, overdue late-fee calculation, and prevents double-booking an already borrowed asset"
  artifacts:
    - "server/src/services/finance-extensions.service.ts exists and exports FinanceExtensionsService"
    - "server/src/routes/accounting.routes.ts exposes /ledger-summary, /petty-cash/*, and /asset-rentals/* while preserving all 26 existing routes"
    - "server/src/services/__tests__/finance-extensions.test.ts passes under vitest"
  key_links:
    - "accounting.routes.ts wires /ledger-summary, /petty-cash/*, and /asset-rentals/* directly to FinanceExtensionsService"
    - "finance-extensions.service.ts queries Prisma journalEntry / journalLine for running balances and persists petty cash & asset rental ledgers tenant-scoped"
---

# Plan 3.2: Double Entry Running-Balance Ledger, Petty Cash Imprest & Asset Borrow/Rent

<objective>
Close the key Finance gaps identified in WorkDo's `Double Entry`, `Petty Cash Management`, and `Asset Borrow & Rent` add-ons (including the visual UI gap we observed on WorkDo's Double Entry Ledger Summary screenshot: missing running balance column and reconciliation status!) by implementing `FinanceExtensionsService` and mounting its endpoints cleanly onto `/api/accounting`.

Purpose: Complete Master HRMS's Double Entry ledger experience alongside day-to-day imprest petty cash governance and company asset lending/rental tracking.
Output: `FinanceExtensionsService`, additive routes on `accounting.routes.ts`, and passing Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/routes/accounting.routes.ts
- server/src/services/ledger-posting.service.ts
- docs/workdo-dash-saas-research/addons/finance/double-entry-dash-saas-add-on/Addon_Documentation.md
- docs/workdo-dash-saas-research/addons/finance/petty-cash-management-dash-saas-add-on/Addon_Name.md
- docs/workdo-dash-saas-research/addons/finance/asset-borrow-rent-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Implement FinanceExtensionsService (Running-Balance Ledger, Petty Cash Imprest, Asset Borrow & Rent)</name>
  <files>server/src/services/finance-extensions.service.ts, server/src/services/__tests__/finance-extensions.test.ts</files>
  <action>
    1. Create `server/src/services/finance-extensions.service.ts` using `decimal.js` for all monetary math (zero IEEE-754 float drift!) and tenant-scoped Prisma `Setting` persistence (with injectable store for deterministic tests):
       - **Double-Entry Running Balance & Validator**: `validateBalancedJournalLines(lines)` rejecting unbalanced debit/credit sums or negative amounts; `computeRunningLedgerSummary(entries, { accountType, openingBalance })` producing chronological rows with `debit`, `credit`, `runningBalance`, `reconciled`, and `totalDebit`/`totalCredit`/`closingBalance`; `getTenantLedgerSummary(tenantId, { accountId?, startDate?, endDate?, limit? })` querying existing Prisma accounting models cleanly.
       - **Petty Cash Imprest Fund**: `listPettyCashFunds`, `createPettyCashFund(tenantId, { name, custodianEmployeeId, imprestLimit, replenishmentThreshold, currency })`, `recordPettyCashVoucher(tenantId, fundId, { amount, category, description, receiptRef? })` (rejects overdrafts with HTTP 422, flags `needsReplenishment: true` when remaining balance `<= replenishmentThreshold`), and `replenishPettyCashFund(tenantId, fundId, { amount?, reference })` topping balance up cleanly to `imprestLimit`.
       - **Asset Borrow & Rent**: `listAssetRentals`, `checkoutAsset(tenantId, { assetId, assetName, borrowerType: "employee" | "customer", borrowerId, borrowerName, dueDate, dailyRate?, depositAmount? })` (blocks double-checkout of any currently `checked_out` asset with HTTP 409!), `returnAsset(tenantId, rentalId, { returnedAt?, condition: "good" | "damaged" | "lost", damageFee? })` automatically calculating overdue days × `dailyRate` + `damageFee` using `Decimal.js` and net deposit refund.
    2. Write `server/src/services/__tests__/finance-extensions.test.ts` testing: Decimal.js running balances (Asset/Expense debit-normal vs Liability/Revenue credit-normal), unbalanced journal rejection, petty cash overdraft rejection & replenishment alert/top-up, double-checkout 409 conflict, and overdue rental fee + deposit refund calculation.
    AVOID: Using native JS floating-point addition for ledger balances or allowing an already checked-out asset to be lent twice.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/finance-extensions.test.ts && npm run typecheck:server</verify>
  <done>All finance extensions unit tests pass and `typecheck:server` exits 0.</done>
</task>

<task type="auto">
  <name>Mount /ledger-summary, /petty-cash/*, and /asset-rentals/* routes on accounting.routes.ts</name>
  <files>server/src/routes/accounting.routes.ts</files>
  <action>
    Inspect the end of `server/src/routes/accounting.routes.ts` and add authenticated tenant-scoped routes without altering any existing routes:
    - `GET /ledger-summary` (queryable by `accountId`, `startDate`, `endDate`, returning running-balance rows + totals)
    - `GET /petty-cash/funds`, `POST /petty-cash/funds`, `POST /petty-cash/funds/:fundId/vouchers`, `POST /petty-cash/funds/:fundId/replenish`
    - `GET /asset-rentals`, `POST /asset-rentals/checkout`, `POST /asset-rentals/:rentalId/return`
    Map `FinanceExtensionError` status codes (`400`, `404`, `409`, `422`) cleanly to JSON error responses.
    AVOID: Modifying any of the 26 existing routes in `accounting.routes.ts`.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>Accounting routes compile cleanly with all new Double Entry, Petty Cash, and Asset Rental endpoints mounted.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/finance-extensions.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Unbalanced journals, petty cash overdrafts, and double-booked asset checkouts are rejected deterministically
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
