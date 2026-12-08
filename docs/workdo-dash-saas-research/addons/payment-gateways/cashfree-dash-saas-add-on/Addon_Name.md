# Cashfree — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Cashfree |
| **Full Marketplace Title** | Cashfree – Dash SaaS Add-On |
| **SEO Positioning Headline** | Cashfree Payment Gateway Integration for Collections |
| **Slug / Product ID** | `cashfree-dash-saas-add-on` (WP ID: `3487`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #196 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 15 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/cashfree-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-cashfree/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Cashfree |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 738 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Cashfree Payments, a high-conversion Indian and cross-border payment gateway defaulting to INR while supporting USD, EUR, GBP, AUD, CAD, and additional currencies. Using a payment-link hosted checkout flow configured with Sandbox/Production Mode, Cashfree App ID, and Secret Key, it supports workspace-wise and module-wise payment collection across UPI, Paytm, PhonePe, BHIM, cards, net banking, Pay Later, and EMI for Plans, Invoices, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Workspace Finance Manager**
- **Indian / Cross-Border Customer**

### Key Functional Capabilities
- Payment-link hosted checkout architecture generating secure Cashfree checkout URLs with minimal client-side PCI exposure
- Indian local payment depth spanning UPI, Paytm, PhonePe, BHIM, net banking, cards, Pay Later, and EMI plus international multi-currency activation
- Explicit Super Admin global scope and Company workspace-wise/module-wise configuration using Mode (Sandbox/Production), App ID, and Secret Key
- Broad module coverage across Plans, Invoices, Retainers, Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry
- Real-time payment verification and instant booking, subscription, or course activation

### Cross-Module Ecosystem Touchpoints
`Account` · `Workspace` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Cashfree Add-On, sign in to the Cashfree Merchant Dashboard (API & Webhooks -> API Keys) to obtain their App ID and Secret Key, and configure Cashfree Mode (Sandbox or Production), App ID, and Secret Key under Settings -> Cashfree Settings (Super Admin) or Settings -> System Settings -> Cashfree Settings (Company Workspace). When a user selects Cashfree for a plan, booking, invoice, retainer, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Cashfree to create a secure payment link/order, redirects the customer to Cashfree's hosted page (UPI/BHIM/cards/EMI/Pay Later), verifies transaction completion via Cashfree APIs, and unlocks the plan or service automatically.

```mermaid
flowchart TD
  A["Activate Cashfree Add-On"] --> B["Configure Sandbox/Production Mode, App ID & Secret Key per Workspace"]
  B --> C["User Selects Cashfree on Plan, Invoice, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Cashfree Payment Link / Order Session"]
  D --> E["Redirect Customer to Cashfree Hosted Page UPI/BHIM/Card/EMI/BNPL"]
  E --> F{"Cashfree Order Status API Confirmed PAID?"}
  F -->|"PAID"| G["Update Workspace Ledger & Confirm Plan, Booking, or Gift Card"]
  F -->|"ACTIVE / EXPIRED / FAILED"| H["Keep Order Pending & Prompt Customer Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Workspace Credential Setup | Super Admin or Company Admin selects Sandbox/Production mode, enters Cashfree App ID and Secret Key, and saves | Stores x-client-id and x-client-secret scoped to global or Company Workspace settings and maps sandbox/prod API URLs | Displays saved confirmation and activates Cashfree across eligible modules in that workspace |
| Payment Link Initialization | Customer clicks Pay with Cashfree on a Plan, Booking, LMS course, or Beauty Spa Gift Card | Calls Cashfree PG API (with x-api-version header) to generate a hosted payment link/session in INR or enabled currency | Redirects buyer to Cashfree hosted payment screen showcasing UPI QR/Intent (PhonePe, Paytm, BHIM), cards, net banking, and Pay Later |
| Server-Side Order Verification | Customer completes UPI/card authorization and returns to Dash SaaS callback URL | Queries Cashfree Get Order / Get Payment Link Status endpoint verifying order_status === 'PAID' and amount equality | Marks order Paid, upgrades tenant plan or confirms booking/Gift Card, and records Cashfree cf_payment_id |
| Abandoned Link or Failed UPI Collect | Customer exits Cashfree hosted page or UPI bank rejects debit | Detects FAILED or ACTIVE/EXPIRED state and blocks entitlement activation | Displays payment unsuccessful message with option to retry payment |


---

## 5. Changelog & Version History

- **Published:** 21 July 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Cashfree Updated |
| `v2.0` | Jul 25th 2023 | Added | Payment Gateway Add-on : Cashfree Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Cashfree Webhook HMAC-SHA256 Validation (x-webhook-signature + x-webhook-timestamp)**
   Implement Cashfree Payment Gateway webhook handlers verifying base64 HMAC-SHA256 of `timestamp + rawBody` using the Secret Key plus timestamp replay protection so dropped UPI callbacks auto-reconcile securely.

2. **[Architecture & API] Pin Modern Cashfree PG API Version & Upgrade to Seamless SDK / Payment Session ID**
   Migrate from legacy payment-link redirects to Cashfree PG v2023-08-01+ Orders (`payment_session_id`) with Cashfree JS SDK modal checkout, supporting instant UPI Intent on mobile browsers and structured Refunds API calls.

3. **[Workflow & Automation] Enable Cashfree Subscriptions (UPI AutoPay / eNACH) & Easy Split**
   Integrate Cashfree Subscriptions API for recurring SaaS tenant plans and Cashfree Easy Split to automatically settle multi-branch spa/hotel commissions to vendor accounts.

4. **[UX & UI] Surface Instant Refunds & UTR Bank Settlement Status in Dash Billing**
   Display Cashfree's bank_reference (UTR) and instant-refund status directly inside Dash SaaS order details so Indian finance teams resolve customer UPI inquiries in seconds.

5. **[Master HRMS Integration] Integrate Cashfree Payouts & Verification Suite for Indian Onboarding & Payroll**
   In Master HRMS, pair Cashfree collections with Cashfree Bank Account Verification (penny-drop), PAN/Aadhaar KYC checks during employee onboarding, and Cashfree Payouts for automated IMPS/NEFT/UPI salary disbursements.
