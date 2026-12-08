# Xendit — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Xendit |
| **Full Marketplace Title** | Xendit – Dash SaaS Add-On |
| **SEO Positioning Headline** | Xendit Payment Gateway Integration for Southeast Asia |
| **Slug / Product ID** | `xendit-dash-saas-add-on` (WP ID: `5019`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #176 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 19 sales · 4.8/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 October 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/xendit-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/xendit-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Xendit |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 624 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Xendit, a Southeast Asian payment infrastructure provider serving Indonesia, the Philippines, Vietnam, Thailand, and Malaysia across IDR, PHP, USD, VND, MYR, and THB. Using a paired Xendit Key and Xendit Token configuration, it enables Super Admins to collect subscription plan purchases and Companies to process retainers, bookings, Beauty Spa services and Gift Cards, LMS courses, parking, and laundry orders through locally preferred SEA payment methods.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Southeast Asia Finance Manager**
- **Regional Customer / Learner**

### Key Functional Capabilities
- Multi-country Southeast Asian currency coverage spanning IDR, PHP, VND, MYR, THB, and USD across five ASEAN markets
- Acceptance of regional SEA payment methods including credit/debit cards, bank transfers/virtual accounts, and local digital wallets
- Unified Super Admin and Company credential setup under Settings -> Xendit Settings using Xendit Key and Xendit Token
- Cross-module payment collection supporting SaaS Plans, Retainers, Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry
- Real-time payment status tracking and automated transaction confirmation integrated with Dash SaaS Account records

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the Xendit Add-On, administrators sign into the Xendit Dashboard to generate their API Key and Webhook/Callback Token (per Xendit's API Key guide). They navigate to Settings -> Xendit Settings under Super Admin or Company scope, enter Xendit Key and Xendit Token, and save. During checkout for a subscription plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Xendit to create a hosted invoice/payment session in the tenant's ASEAN currency, routes the buyer to select a local bank transfer, e-wallet, or card, verifies completion via Xendit's callback/API response, and activates the purchased plan or service automatically.

```mermaid
flowchart TD
  A["Activate Xendit Add-On in Dash SaaS"] --> B["Enter Xendit Key & Xendit Token in Settings"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Xendit Hosted Invoice in IDR/PHP/VND/MYR/THB/USD"]
  D --> E["Customer Pays via SEA E-Wallet, Virtual Account, QR, or Card"]
  E --> F{"Xendit Callback Token & Payment Status Verified?"}
  F -->|"PAID / SETTLED"| G["Update Dash Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"EXPIRED / FAILED"| H["Keep Order Pending & Prompt New Invoice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Xendit Credential Registration | Admin inputs Xendit Key and Xendit Token in Settings -> Xendit Settings and clicks Save | Stores Xendit secret API key and verification token scoped to Super Admin or Company tenant | Displays configuration saved notice and enables Xendit across configured ASEAN billing modules |
| Xendit Invoice Generation | Customer chooses Xendit on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card checkout | Calls Xendit POST /v2/invoices with external_id, amount, currency (IDR/PHP/THB/MYR/VND/USD), and redirect URLs | Redirects buyer to Xendit Checkout showing localized Virtual Accounts, QRIS/PromptPay, e-wallets, and cards |
| Callback & Status Settlement | Buyer pays via e-wallet or bank virtual account and Xendit sends invoice callback | Validates Xendit x-callback-token against stored Xendit Token and reconciles PAID status with external_id | Marks order/retainer Paid, unlocks subscription plan or confirms booking/Gift Card, and logs receipt |
| Invoice Expiry | Virtual Account or retail outlet payment code expires before customer transfers funds | Receives EXPIRED webhook or timeout without provisioning Dash SaaS entitlements | Updates checkout state to Expired and invites customer to regenerate a fresh payment link |


---

## 5. Changelog & Version History

- **Published:** 25 October 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v3.0` | November 20th 2023 | Added | Payment Gateway Add-on : Xendit Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Strict x-callback-token Verification & Separate Test/Live Key Vaults**
   Explicitly enforce constant-time comparison of the HTTP header x-callback-token against the configured Xendit Token on all invoice callbacks, and provide isolated Development vs. Production key fields to prevent test-key leakage.

2. **[UX & UI] Surface Country-Specific ASEAN Rails (QRIS, GCash, OVO, PromptPay, FPX) & Expiry Countdown**
   Allow Company Admins to configure allowed payment_methods and invoice_duration (e.g., 24h for BCA/Mandiri Virtual Accounts or 7-Eleven PH) and show pending Virtual Account instructions cleanly inside customer invoice portals.

3. **[Architecture & API] Support Xendit XenPlatform Sub-Accounts & Split Rules for Multi-Tenant Franchises**
   Pass the for-user-id header and split_rule_id for multi-branch spa/hotel tenants on Dash SaaS so customer payments automatically split platform commissions from branch revenue at settlement time.

4. **[Workflow & Automation] Add Xendit Recurring Plans API & Zero-Decimal Currency Safeguards**
   Integrate Xendit Recurring API for automated SaaS plan renewals via tokenized cards/e-wallets and enforce zero-decimal rounding rules for IDR and VND to prevent API rejection.

5. **[Master HRMS Integration] Leverage Xendit Payouts (Disbursements) for ASEAN Multi-Country Payroll**
   In Master HRMS, pair inbound Xendit billing with Xendit Payouts API v2 to disburse monthly salaries and reimbursements to Indonesian, Philippine, Thai, Malaysian, and Vietnamese employee bank accounts and e-wallets.
