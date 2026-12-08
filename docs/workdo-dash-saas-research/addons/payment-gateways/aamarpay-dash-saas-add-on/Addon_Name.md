# aamarPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | aamarPay |
| **Full Marketplace Title** | aamarPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | aamarPay Payment Gateway Integration for BDT Billing |
| **Slug / Product ID** | `aamarpay-dash-saas-add-on` (WP ID: `3486`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #216 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 12 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/aamarpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-aamarpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Aamarpay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 635 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to aamarPay, a leading Bangladeshi payment gateway enabling merchants in Bangladesh to collect Bangladeshi Taka (BDT) transactions across local mobile financial services, cards, and bank transfers. Configured with Aamarpay Mode (Sandbox/Live), Store ID, and Signature Key, it powers Super Admin subscription plan billing and Company-side invoices, retainers, bookings, Beauty Spa Gift Cards, LMS courses, parking, and laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Bangladeshi Accounts Officer**
- **Bangladeshi MFS / Card Customer**

### Key Functional Capabilities
- Native Bangladeshi Taka (BDT) payment collection tailored for Bangladeshi businesses, educational platforms, and hospitality services
- Complete three-field setup capturing Aamarpay Mode (Sandbox/Live), Store ID, and Signature Key
- Support for locally dominant Bangladeshi payment rails alongside Visa/Mastercard/Amex cards and internet banking
- Dual-tier billing spanning Super Admin plan purchases and Company invoices, retainers, bookings, Beauty Spa Gift Cards, LMS, parking, and laundry
- Real-time payment validation and automated status updates inside Dash SaaS Account records

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the aamarPay Add-On, log into merchant.aamarpay.com to obtain their Store ID and Signature Key (per aamarpay.com/index.php/docs), and configure Aamarpay Mode (Sandbox or Live), Store ID, and Signature Key under Settings -> Payment Settings -> aamarPay Gateway for Super Admin or Company scope. When a tenant buys a plan or a customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card in BDT, Dash SaaS calls aamarPay's JSON checkout endpoint (sandbox.aamarpay.com or secure.aamarpay.com), redirects to aamarPay's hosted payment screen, validates the returned transaction via aamarPay's Transaction Search/Validation API, and activates the plan or booking.

```mermaid
flowchart TD
  A["Activate aamarPay Add-On"] --> B["Configure Sandbox/Live Mode, Store ID & Signature Key"]
  B --> C["User Initiates BDT Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls aamarPay jsonpost Checkout API in BDT"]
  D --> E["Redirect Buyer to aamarPay Hosted Page bKash/Nagad/Rocket/Cards"]
  E --> F["Backend Calls aamarPay trxcheck Validation API with Store ID & Key"]
  F -->|"pay_status Successful"| G["Update BDT Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"Failed / Cancelled"| H["Preserve Unpaid Order & Display aamarPay Decline Notice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| aamarPay Credential Configuration | Admin selects Sandbox or Live mode, enters Store ID and Signature Key, and clicks Save | Stores store_id and signature_key scoped to Super Admin or Company tenant and routes to sandbox.aamarpay.com or secure.aamarpay.com | Displays saved confirmation and adds aamarPay to BDT checkout screens |
| Checkout Session Initialization | Customer chooses aamarPay on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Posts JSON payload (store_id, signature_key, tran_id, amount, currency='BDT', customer info, success/fail/cancel URLs) to aamarPay jsonpost.php | Redirects buyer to aamarPay payment_url displaying Bangladeshi MFS wallets (bKash, Nagad, Rocket, Upay) and cards |
| Transaction Verification | Customer completes bKash/Nagad/card payment and aamarPay posts back to success_url | Queries aamarPay /api/v1/trxcheck/request.php with request_id, store_id, and signature_key to verify pay_status === 'Successful' and amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or confirms booking/Gift Card, and logs pg_txnid |
| Failed or Cancelled MFS Payment | Customer cancels bKash PIN prompt or card OTP fails and aamarPay routes to fail_url/cancel_url | Records gateway reason code without activating entitlements | Displays failure/cancellation notice with option to re-initiate payment |


---

## 5. Changelog & Version History

- **Published:** 21 July 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v2.0` | Jul 25th 2023 | Added | Payment Gateway Add-on : AamarPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandate Server-Side trxcheck Verification & IPN Listener Against POST Spoofing**
   aamarPay sends transaction results via browser form POST to success_url, which can be forged if trusted directly; enforce mandatory server-side verification against `/api/v1/trxcheck/request.php` comparing `amount_original` and `currency` plus an asynchronous IPN handler.

2. **[UX & UI] Surface Bangladeshi MFS Badges (bKash, Nagad, Rocket) & Validate Mandatory Phone Fields**
   aamarPay rejects checkout requests missing valid Bangladeshi customer phone/address fields; validate customer phone formatting prior to calling jsonpost.php, highlight bKash/Nagad/Rocket/NexusPay badges, and fix the 'Southeast Asia' doc copy.

3. **[Architecture & API] Enforce Unique tran_id Retries & Capture Gateway Charge Deductions**
   Ensure every retry generates a fresh unique tran_id (preventing duplicate transaction ID errors in aamarPay) and persist `store_amount` vs. `amount` so Bangladeshi accounting tracks net settlement after MFS/card MDR fees.

4. **[Workflow & Automation] Add Scheduled Reconciliation for Interrupted bKash/Nagad Callbacks**
   Poll `/api/v1/trxcheck/request.php` automatically for pending orders older than 5 minutes so customers who completed bKash OTP on poor mobile networks still receive automated LMS or booking confirmation.

5. **[Master HRMS Integration] Reconcile BDT Collections with Bangladeshi NBR VAT (Mushak) & Payroll Ledgers**
   In Master HRMS for Bangladeshi enterprises, link verified aamarPay BDT transaction IDs and net bank settlements into Mushak-6.3 VAT invoices and BDT payroll cash-flow projections.
