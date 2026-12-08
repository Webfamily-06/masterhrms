---
phase: 3
plan: 5
wave: 2
depends_on: ["01", "02"]
files_modified:
  - CMS/src/app/(workspace)/razorpay-gateway/page.tsx
  - CMS/src/app/(workspace)/accounting/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "CMS/src/app/(workspace)/razorpay-gateway/page.tsx upgrades into the Unified 60-Gateway Payment Orchestrator Hub (preserving the existing Razorpay tab while adding the 7-Region 60-Gateway directory, vaulted Sandbox/Live config Dialog, ISO-4217 currency precision badges, and checkout test simulator)"
    - "CMS/src/app/(workspace)/accounting/page.tsx preserves all existing Double Entry tabs and adds live Running-Balance Ledger Summary, Petty Cash Imprest Fund, and Asset Borrow & Rent tabs wired to /accounting/ledger-summary, /accounting/petty-cash/*, and /accounting/asset-rentals/*"
    - "Both upgraded pages strictly comply with AGENTS.md Root Theme (max-w-7xl mx-auto, PageHeader, @/components/ui/* primitives, Phosphor/Lucide icons, zero raw emojis, safe unwraps res?.data || res || {})"
  artifacts:
    - "CMS/src/app/(workspace)/razorpay-gateway/page.tsx consumes /payments/orchestrator/gateways, /payments/orchestrator/config/:gatewayId, and /payments/orchestrator/checkout"
    - "CMS/src/app/(workspace)/accounting/page.tsx consumes /accounting/ledger-summary, /accounting/petty-cash/funds, and /accounting/asset-rentals"
  key_links:
    - "razorpay-gateway/page.tsx wires directly to PaymentOrchestratorService endpoints (Plan 3.1)"
    - "accounting/page.tsx wires directly to FinanceExtensionsService endpoints (Plan 3.2)"
---

# Plan 3.5: Unified 60-Gateway Payment Orchestrator & Extended Double-Entry CMS UIs

<objective>
Connect the backend **Unified 60-Gateway Payment Orchestrator** (Plan 3.1) and **Running-Balance Ledger / Petty Cash / Asset Borrow & Rent** engines (Plan 3.2) to polished, `AGENTS.md`-compliant CMS workspace interfaces inside `/razorpay-gateway` and `/accounting`.

Purpose: Give Finance Admins a single unified control plane for all 60 global payment rails, real-time running ledger balances, imprest petty cash, and asset lending without leaving Master HRMS.
Output: Upgraded `/razorpay-gateway` and `/accounting` workspace pages passing `cms:typecheck` with zero raw emojis.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- AGENTS.md
- server/src/routes/payments.routes.ts
- server/src/routes/accounting.routes.ts
- CMS/src/app/(workspace)/razorpay-gateway/page.tsx
- CMS/src/app/(workspace)/accounting/page.tsx
</context>

<tasks>

<task type="auto">
  <name>Upgrade /razorpay-gateway into Unified 60-Gateway Payment Orchestrator Console</name>
  <files>CMS/src/app/(workspace)/razorpay-gateway/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/razorpay-gateway/page.tsx` first, then upgrade it cleanly while preserving existing Razorpay functionality:
    1. Strictly enforce `AGENTS.md` Root Theme: `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader title="Payment Gateways & Orchestrator" ... />`, `<StatCard>`, `@/components/ui/*` (`Card`, `Badge`, `Button`, `Dialog`, `Input`, `Label`, `Select`, `Switch`, `Table`), Lucide/Phosphor icons, **ZERO raw emojis**, safe API unwraps `res?.data || res || {}`.
    2. Provide a clean top tab switcher: `All 60 Global Gateways` (default) | `Razorpay Direct` (preserves existing direct Razorpay setup & test) | `Orchestrator Transactions`.
    3. In `All 60 Global Gateways`, fetch `GET /payments/orchestrator/gateways`, render region filter pills (`All (60)`, `India`, `MENA / GCC`, `Africa`, `SEA & South Asia`, `Europe & NA`, `LATAM`, `Crypto`), live search input, and clean gateway cards showing supported currencies, Sandbox/Live badge, configured status, and a **"Configure Gateway"** Radix `<Dialog>` rendering that gateway's exact `requiredFields` (masked password inputs with reveal toggle, Sandbox/Live switch, custom URL input where applicable) calling `PUT /payments/orchestrator/config/:gatewayId`.
    4. Include a **"Simulate Checkout Intent"** modal verifying ISO-4217 minor-unit math (`KWD`/`USD`/`INR`/`XOF`) live against `POST /payments/orchestrator/checkout`.
    AVOID: Displaying unmasked secret values or hardcoding gateway lists on the client (render dynamically from `GET /payments/orchestrator/gateways`).
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>`/razorpay-gateway` compiles cleanly with 0 TypeScript errors and zero raw emojis.</done>
</task>

<task type="auto">
  <name>Extend /accounting with Running-Balance Ledger Summary, Petty Cash Imprest & Asset Borrow/Rent tabs</name>
  <files>CMS/src/app/(workspace)/accounting/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/accounting/page.tsx` carefully (preserve 100% of existing Accounting dashboard, COA, fiscal years, journal entries, statements, and aging views!), then add 3 clean tabs conforming strictly to `AGENTS.md` (zero raw emojis, `@/components/ui/*`, accessible keyboard-scrollable tables, safe unwraps `res?.data || res || {}`):
    1. **Ledger Running Balance** (`GET /accounting/ledger-summary`): account filter dropdown, date range, and chronological table with `Date`, `Account`, `Reference`, `Debit`, `Credit`, **`Running Balance`**, and `Reconciled` badge (directly closing the WorkDo screenshot gap!).
    2. **Petty Cash Imprest** (`GET/POST /accounting/petty-cash/funds`, `vouchers`, `replenish`): fund KPI cards showing `Imprest Limit`, `Current Balance`, `Needs Replenishment` warning badge, Create Fund dialog, Record Expense Voucher dialog, and one-click Replenish button.
    3. **Asset Borrow & Rent** (`GET/POST /accounting/asset-rentals`, `checkout`, `return`): active checkouts table with `Borrower`, `Due Date`, `Daily Rate`, `Status`, Checkout Asset dialog, and Return Inspection dialog showing overdue late-fee & net deposit settlement.
    AVOID: Breaking any existing `/accounting` tabs, modals, or ApexCharts components.
  </action>
  <verify>npm run cms:typecheck && npm run typecheck:all</verify>
  <done>`npm run typecheck:all` passes with 0 errors across root, server, and CMS.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:all` exits 0
- [ ] Both `/razorpay-gateway` and `/accounting` strictly pass `AGENTS.md` audit (0 raw emojis, `max-w-7xl mx-auto`, `<PageHeader>`, `@/components/ui/*`)
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
