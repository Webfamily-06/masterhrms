# Phase 3, Plan 3.2 Summary — Double Entry Running-Balance Ledger, Petty Cash Imprest & Asset Borrow/Rent

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/3/02-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/finance-extensions.service.ts`**
   - **Exports:** `FinanceExtensionsService`, `FinanceExtensionError`, `PrismaFinanceExtensionsStore`, `InMemoryFinanceExtensionsStore`, `PrismaLedgerDataProvider`, `InMemoryLedgerDataProvider`, `isDebitNormalAccountType`, plus standalone exports (`validateBalancedJournalLines`, `computeRunningLedgerSummary`, `getTenantLedgerSummary`, `listPettyCashFunds`, `createPettyCashFund`, `recordPettyCashVoucher`, `replenishPettyCashFund`, `listAssetRentals`, `checkoutAsset`, `returnAsset`).
   - **Decimal-Safe Monetary Engine:** All ledger balances, journal sums, imprest float math, overdue rental fees, damage charges, and deposit refunds use `decimal.js` (`ROUND_HALF_UP`, zero IEEE-754 float drift).
   - **Double-Entry Validator & Running-Balance Ledger:**
     - `validateBalancedJournalLines(lines)` enforces `>= 2` lines, rejects negative amounts, dual-sided debit/credit lines, zero-value lines, and unbalanced entries (`sum(debits) !== sum(credits)`) with HTTP `422` (`UNBALANCED_JOURNAL`) and exact variance details.
     - `computeRunningLedgerSummary(entries, options)` sorts entries chronologically and computes running balances per debit-normal (`asset`, `expense`) vs credit-normal (`liability`, `equity`, `revenue`) rules alongside `reconciled` flags and totals (`openingBalance`, `totalDebit`, `totalCredit`, `netMovement`, `closingBalance`).
     - `getTenantLedgerSummary(tenantId, { accountId?, startDate?, endDate?, limit? })` queries tenant-scoped Prisma `ChartOfAccount` and `JournalItem` models (via injectable `LedgerDataProvider`), carrying forward prior-period opening balances before `startDate`.
   - **Petty Cash Imprest Fund:** Tenant-scoped Prisma `Setting` persistence (`scope: "TENANT"`, `group: "finance_extensions"`, `key: "petty_cash_funds"`) supporting `listPettyCashFunds`, `createPettyCashFund`, `recordPettyCashVoucher` (blocking overdrafts with HTTP `422` `PETTY_CASH_OVERDRAFT` and flagging `needsReplenishment` when `currentBalance <= replenishmentThreshold`), and `replenishPettyCashFund` (auto-topping cleanly to `imprestLimit` when `amount` is omitted, blocking top-ups that exceed `imprestLimit`).
   - **Asset Borrow & Rent:** Tenant-scoped Prisma `Setting` persistence (`key: "asset_rentals"`) supporting `listAssetRentals`, `checkoutAsset` (blocking double-checkout of any currently `checked_out` asset with HTTP `409` `ASSET_ALREADY_CHECKED_OUT`), and `returnAsset` (calculating UTC calendar overdue days × `dailyRate` + `damageFee`, non-negative `depositRefund`, and `balanceDue` when charges exceed deposit, then freeing the asset for subsequent checkouts).

2. **`server/src/routes/accounting.routes.ts`**
   - Purely additive (`+235/-0` lines); preserved all 26 existing accounting routes untouched (now 34 routes total).
   - Added `handleFinanceExtensionError` mapping `FinanceExtensionError` status codes (`400`, `404`, `409`, `422`) to structured JSON error payloads.
   - Mounted 8 tenant-scoped authenticated endpoints:
     - `GET /ledger-summary`
     - `GET /petty-cash/funds`
     - `POST /petty-cash/funds`
     - `POST /petty-cash/funds/:fundId/vouchers`
     - `POST /petty-cash/funds/:fundId/replenish`
     - `GET /asset-rentals`
     - `POST /asset-rentals/checkout`
     - `POST /asset-rentals/:rentalId/return`

3. **`server/src/services/__tests__/finance-extensions.test.ts`**
   - 9 deterministic Vitest tests using injectable `InMemoryFinanceExtensionsStore` and `InMemoryLedgerDataProvider`, covering Decimal.js float-drift edge cases (`0.1 + 0.2 === 0.3`), unbalanced/negative journal rejection (HTTP 422), debit-normal vs credit-normal running balances, prior-period opening balance carry-forward & cross-tenant isolation, petty cash overdraft blocking (HTTP 422), replenishment threshold alerts & auto top-up, asset double-checkout blocking (HTTP 409) & re-checkout after return, and overdue late fee + damage fee + deposit refund / balance-due settlements.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/finance-extensions.test.ts` | **PASS — 1 test file, 9 / 9 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] `FinanceExtensionsService` computes chronological Double-Entry Ledger Summaries with exact `Decimal.js` running balances per account and enforces balanced journal entries (`sum(debits) === sum(credits)`)
- [x] Petty Cash Imprest Fund tracks float limit, custodian, expense vouchers with remaining-balance guard (rejecting overdrafts with HTTP 422), and automatic replenishment triggers when balance drops to/below threshold
- [x] Asset Borrow & Rent lifecycle tracks active checkout, due date, return inspection condition, overdue late-fee + damage-fee + net deposit refund calculation, and prevents double-booking an already checked-out asset (HTTP 409)
- [x] `server/src/routes/accounting.routes.ts` mounts `/ledger-summary`, `/petty-cash/*`, and `/asset-rentals/*` cleanly while preserving all 26 existing routes
