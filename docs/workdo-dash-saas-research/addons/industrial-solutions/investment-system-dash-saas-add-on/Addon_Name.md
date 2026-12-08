# Investment System — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Investment System |
| **Full Marketplace Title** | Investment System – Dash SaaS Add-On |
| **SEO Positioning Headline** | Investment Management System for Investor Portfolios |
| **Slug / Product ID** | `investment-system-dash-saas-add-on` (WP ID: `25616`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #239 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 August 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/investment-system-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/investment-system-integration-in-dash-saas-2/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InvestmentSystem |
| **Captured Media Assets** | 18 Product Images · 52 Documentation Screenshots |
| **Documentation Depth** | 37 Sections · 4231 Words |

---

## 2. Core Add-On Function

Provides an end-to-end digital investment portal and portfolio administration suite where fund operators design categorized investment plans with configurable return rates, risk tiers, and durations, while investors register online, deposit funds via payment gateways or receipts, monitor portfolio maturity, and submit withdrawal requests. Admins oversee total capital inflows, outflows, investor login access, and multi-stage withdrawal payment confirmations.

### Primary Roles & Actors
- **Fund / Platform Administrator**
- **Registered Investor**
- **Treasury & Payout Officer**
- **Content & Investor Relations Manager**

### Key Functional Capabilities
- Investment Dashboard with QR portal sharing, KPI cards (Total Plans, Total Investors, Total Deposits, Total Withdrawals), monthly Credit vs. Debit Transaction Overview line chart, and live deposit/withdrawal feeds
- 15-section corporate website CMS under System Setup covering Brand, Banners, Features, Testimonials, FAQs, Multi-Branch Contact Info with Google Maps, Service Hours (Mon-Sun), About/Story/Mission/Vision, Leadership Team, Journey Milestones, Blogs, and Legal Custom Pages
- Card-based Investment Plan Builder defining Category, Return Type, Risk Level (Low/Medium/High), minimum investment threshold, Fixed or Range duration, feature bullets, and Active/Inactive public visibility
- Self-service Investor Account lifecycle with auto-registration, admin Login Enable/Disable lock control, bank detail storage, full Portfolio summary (Invested Amount, Return Rate, Expected Return, Purchase & Expiry Dates), and Credit/Debit Transaction Ledger
- Deposit processing supporting Stripe, PayPal, and uploaded manual transfer receipts linked directly to chosen investment plans
- Two-step Withdrawal Operations separating investor Withdrawal Requests (Pending/Paid) from processed Withdrawal Payments (Reference Number entry and final Mark as Paid confirmation)

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Administrators configure corporate branding, branch contacts, leadership/journey content, Plan Categories, and Blog Categories under System Setup, then publish active investment plans with defined return rates, risk levels, minimums, and durations in Manage Plans. Prospective investors explore plans on the public site, self-register (populating Manage Investors), store bank details, and fund a selected plan via Stripe, PayPal, or receipt upload (tracked in Manage Deposits). Investors monitor expected returns and expiry dates in their portfolio dashboard and submit payout requests into Manage Withdrawals. Treasury admins initiate payouts via the pre-filled Add Payment modal, generating a record in Manage Withdrawal Payments with a bank reference number, and finalize disbursement using Mark as Paid.

```mermaid
flowchart TD
  A["System Setup: CMS, Plan & Blog Categories"] --> B["Create Investment Plans (Return, Risk, Min, Duration)"]
  B --> C["Investor Self-Registers & Saves Bank Details"]
  C --> D["Investor Deposits into Plan (Stripe/PayPal/Receipt)"]
  D --> E["Portfolio Tracks Return Rate, Expected Return & Expiry"]
  E --> F["Investor Submits Withdrawal Request (Pending)"]
  F --> G["Treasury Logs Payout & Reference in Withdrawal Payments"]
  G --> H["Admin Clicks Mark as Paid to Debit Ledger & Dashboard Update"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Plan Publishing | Admin creates an Investment Plan specifying Category, Return Type, Risk Level, Minimum Amount, and Fixed/Range Duration | Stores plan rules and binds category filter metadata | Active plan renders as an investable card on the public Investment Plans page under its Plan Category tab |
| Investor Account Control | Investor signs up on frontend or Admin clicks the lock icon in Manage Investors | Provisions investor profile or toggles Login Status between Enabled and Disabled | Investor appears in Manage Investors table with instant login blocking/restoration and accessible Portfolio & Transaction detail modals |
| Capital Deposit Processing | Investor funds a selected plan via Stripe, PayPal, or uploads a payment receipt | Associates deposit amount with plan terms, calculates expected return and expiry date, and logs a Credit transaction | Entry populates Manage Deposits, updates Investor Portfolio holdings, and increments monthly Credit totals on the Investment Dashboard |
| Withdrawal Initiation | Admin clicks the Payment action button on a Pending request in Manage Withdrawals | Opens Add Payment modal pre-populated with Payment Amount, Plan, and Investor Name for reference capture | Creates a corresponding entry in Manage Withdrawal Payments awaiting final settlement confirmation |
| Final Payout Confirmation | Treasury officer clicks Mark as Paid in Manage Withdrawal Payments | Finalizes payout reference, marks original withdrawal request Paid, and logs a Debit ledger transaction | Withdrawal status switches to Paid, Pay/Delete actions lock down to View-only on Manage Withdrawals, and Debit line updates on dashboard |


---

## 5. Changelog & Version History

- **Published:** 27 August 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.5` | May 13th 2026 | Updated | Add-on : Investment System Updated |
| `v6.7` | August 27th 2025 | Added | Add-on : Investment System Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandatory KYC/AML Verification Gate & Immutable Financial Audit Logs**
   Enforce identity document upload, KYC approval status, and bank-account ownership verification before allowing deposits or withdrawals, and eliminate the Delete action on Manage Deposits and Manage Withdrawal Payments in favor of immutable audit-stamped reversal entries.

2. **[Workflow & Automation] Automated Interest Accrual Scheduler & Maker-Checker Payout Approval**
   Build a scheduled yield-accrual engine supporting simple/compound daily or monthly return postings up to plan Expiry Date, and enforce two-person Maker-Checker approval for withdrawals exceeding configurable risk thresholds.

3. **[Architecture & API] Multi-Currency Precision Ledger & Core Accounting Reconciliation**
   Store all principal, return rates, and payouts using fixed-precision decimal accounting ledgers synced with Core Account liability/equity GL codes, plus webhook-verified Stripe/PayPal idempotency keys to prevent duplicate deposit credits.

4. **[UX & UI] Interactive ROI Simulator & Portfolio Statement PDF Export**
   Add a live return-on-investment calculator on public plan cards (allowing visitors to test amounts across Fixed/Range durations) and one-click downloadable monthly investor tax/portfolio PDF statements.

5. **[Master HRMS Integration] Relationship Manager Commission & Employee Savings/Provident Plan Integration**
   Bind assigned financial advisors (HRMS Employees) to investor accounts for AUM-based commission payroll calculations, and support optional employee payroll-deducted investment/provident fund contributions.
