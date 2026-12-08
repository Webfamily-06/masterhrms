# Razorpay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Razorpay |
| **Full Marketplace Title** | Razorpay – Dash SaaS Add-On |
| **SEO Positioning Headline** | Razorpay Payment Gateway Integration for UPI and Cards |
| **Slug / Product ID** | `razorpay-dash-saas-add-on` (WP ID: `2938`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #108 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 44 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/razorpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-razorpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Razorpay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 25 Sections · 666 Words |

---

## 2. Core Add-On Function

Enables WorkDo Dash SaaS Super Admins and tenant Companies to accept online payments across India and nine international markets (INR, USD, EUR, GBP, SGD, AED, AUD, CAD, CNY, MXN) via UPI, credit/debit cards, digital wallets, and net banking. It powers one-time SaaS subscription plan purchases on the Super Admin side while collecting customer revenue across Bookings, Beauty Spa Management (including Gift Cards as of v8.2), LMS, Parking, Laundry, Events, and Hotel & Room Management.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Finance / Billing Manager**
- **End Customer / Learner / Guest**

### Key Functional Capabilities
- Dual-tier API key configuration allowing isolated Razorpay Key ID and Secret Key credentials for Super Admin plan billing and Company tenant collections
- Multi-instrument Indian and cross-border checkout supporting UPI, cards, net banking, and domestic digital wallets across 10 currencies
- Automated order creation, coupon discount calculation, payment verification, and receipt generation within Dash SaaS billing flows
- Broad module coverage spanning SaaS Plans, Bookings, Beauty Spa Management (plus Gift Cards), LMS, Parking, Laundry, Events, and Hotel & Room Management
- Real-time transaction tracking and instant service or booking confirmation upon successful Razorpay checkout completion

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Workflow` · `LMS`

---

## 3. High-Level Add-On Flow

A Super Admin first activates the paid Razorpay add-on from the WorkDo Dash Add-On marketplace, then obtains a Razorpay Key ID (Public Key) and Secret Key from the Razorpay Dashboard. Both Super Admins (Super Admin Login -> Settings -> Razorpay Settings) and tenant Companies (Company Login -> Settings -> Razorpay Settings) toggle Enable Razorpay, enter their respective credentials, and save. During checkout for a subscription plan, LMS course, booking, or Beauty Spa Gift Card, Dash SaaS calculates coupons/totals, launches Razorpay's trusted checkout experience (UPI/cards/net banking/wallets), verifies the resulting transaction via Razorpay APIs, records the payment in Account/order tables, and automatically confirms the plan upgrade or customer service booking with a generated receipt.

```mermaid
flowchart TD
  A["Activate Razorpay Add-On in Dash SaaS"] --> B["Configure Key ID & Secret Key in Super Admin or Company Settings"]
  B --> C["Customer Initiates Plan, Booking, LMS, or Spa Gift Card Checkout"]
  C --> D["Dash SaaS Applies Coupons & Initializes Razorpay Order"]
  D --> E["Customer Pays via UPI, Card, Wallet, or Net Banking in Razorpay Checkout"]
  E --> F{"Razorpay API Payment Verification"}
  F -->|"Verified"| G["Activate Plan or Confirm Booking/LMS/Gift Card & Issue Receipt"]
  F -->|"Failed or Cancelled"| H["Display Checkout Error & Retain Pending Order State"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gateway Configuration | Admin toggles Enable Razorpay, inputs Razorpay Key ID and Secret Key, and clicks Save | Persists tenant-scoped or global Super Admin Razorpay credentials and marks the gateway active for enabled modules | Settings save confirmation toast appears and Razorpay becomes selectable in plan or customer-facing checkout screens |
| Checkout Initialization | Company purchases a subscription plan or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Evaluates coupon codes, computes payable total in INR or supported international currency, and prepares Razorpay checkout payload | Razorpay Checkout modal renders with available UPI, card, wallet, and net banking options prefilled with amount and reference |
| Payment Verification & Settlement Sync | Customer authorizes UPI PIN, 3DS OTP, or net banking transfer and Razorpay returns payment callback | Backend queries/verifies payment reference against Razorpay API using configured Secret Key and reconciles order amount | Order transitions to Paid, subscription plan activates or booking/LMS/Gift Card unlocks immediately, and receipt is generated |
| Payment Failure / Abandonment | UPI collect times out, card authentication fails, or user closes Razorpay checkout modal | Captures failure status without activating entitlements and preserves unpaid order record for retry | Error alert notifies the user of unsuccessful transaction and returns them to the module checkout screen |
| Super Admin Plan Audit | Super Admin reviews completed tenant plan purchases in Orders/Transactions | Aggregates Razorpay payment IDs, applied coupons, and plan metadata in real time | Displays updated plan order table with payment method tagged as Razorpay and downloadable receipt details |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Razorpay Updated |
| `v1.3` | Jun 30th 2023 | Added | Payment Gateway Add-on : Razorpay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce HMAC-SHA256 Signature & Webhook Verification**
   Add a dedicated Webhook Secret field alongside Key ID/Secret Key and cryptographically verify both razorpay_signature on client callbacks and X-Razorpay-Signature on asynchronous payment.captured/order.paid webhooks to prevent spoofed success callbacks and recover dropped UPI redirects.

2. **[Workflow & Automation] Support Razorpay Subscriptions & UPI AutoPay Mandates**
   Current Super Admin plan checkout is limited to one-time plan purchases; integrate Razorpay Subscriptions API with UPI AutoPay and e-Mandates so SaaS tenant plans auto-renew without manual monthly intervention.

3. **[Architecture & API] Add Explicit Test/Live Mode Isolation & Connection Health Check**
   Unlike newer Dash gateways, Razorpay Settings lacks an explicit Sandbox/Live environment toggle and relies on key prefix inference (rzp_test_ vs rzp_live_); add separate Test/Live credential vaults plus a live Ping/Validate Keys action before saving.

4. **[UX & UI] In-App Partial/Full Refund & Settlement Reconciliation Panel**
   Surface Razorpay Refunds API and Settlements API data inside Dash SaaS Billing so finance admins can issue Beauty Spa, Booking, or LMS refunds and match UTR settlement batches directly without switching to the Razorpay Dashboard.

5. **[Master HRMS Integration] Extend to RazorpayX Payouts for Indian Payroll & Reimbursements**
   In Master HRMS, pair inbound Razorpay collections with RazorpayX Payouts API to disburse employee salaries, contractor payouts, and approved expense claims via IMPS/NEFT/UPI with automated TDS and bank-ledger reconciliation.
