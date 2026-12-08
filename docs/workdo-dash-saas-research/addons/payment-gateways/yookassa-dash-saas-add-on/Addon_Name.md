# YooKassa — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | YooKassa |
| **Full Marketplace Title** | YooKassa – Dash SaaS Add-On |
| **SEO Positioning Headline** | YooKassa Payment Gateway Integration for Russian Business |
| **Slug / Product ID** | `yookassa-dash-saas-add-on` (WP ID: `3396`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #195 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 15 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 July 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/yookassa-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-yookassa/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=YooKassa |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 588 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to YooKassa (formerly Yandex.Checkout), Russia's leading payment service provider for Russian Ruble (RUB) online transactions. Configured via Shop ID and Secret Key, it enables Russian businesses to accept bank cards, SberPay, Tinkoff Pay, QIWI, WebMoney, mobile payments, and cash kiosks for Super Admin plan subscriptions and Company-side retainers, bookings, Beauty Spa Gift Cards, LMS courses, parking, and laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Russian Accounting / Finance Manager**
- **Russian Customer / Learner**

### Key Functional Capabilities
- Optimized Russian Ruble (RUB) processing supporting domestic cards alongside Russian alternative payment rails (SberPay, Tinkoff Pay, e-wallets, online banking, cash)
- Simple dual-credential setup using YooKassa Shop ID and Secret Key across Super Admin and Company Settings
- Support for one-time and recurring transaction workflows spanning Super Admin subscription plans and Company invoice/retainer billing
- Cross-module coverage across Plans, Retainers, Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry
- Hosted confirmation redirect and real-time API status verification through YooKassa's REST v3 platform

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the YooKassa Add-On, register and pass merchant approval on YooKassa, and copy their Shop ID and Secret Key from Settings -> API Keys in the YooKassa Merchant Profile. They enter Shop ID and Secret Key under Settings -> Payment Settings -> YooKassa Gateway for Super Admin or Company scope and save. When a user pays for a plan, retainer, booking, LMS course, or Beauty Spa Gift Card in RUB, Dash SaaS calls YooKassa's Create Payment API with HTTP Basic Auth (Shop ID:Secret Key), redirects the buyer to YooKassa's confirmation URL (supporting SberPay, Tinkoff Pay, MIR/bank cards, wallets), verifies payment capture upon return, and activates the purchased plan or service.

```mermaid
flowchart TD
  A["Activate YooKassa Add-On"] --> B["Enter Shop ID & Secret Key in Super Admin or Company Settings"]
  B --> C["User Initiates RUB Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls YooKassa POST /v3/payments with Idempotence-Key"]
  D --> E["Redirect Buyer to YooKassa Confirmation URL SberPay/T-Pay/MIR/Wallet"]
  E --> F{"YooKassa Payment Status Succeeded?"}
  F -->|"succeeded"| G["Update RUB Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"pending / canceled"| H["Hold Entitlement & Display Payment Status Notice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| YooKassa Credential Setup | Admin enters Shop ID and Secret Key in Payment Settings -> YooKassa Gateway and clicks Save | Stores Basic Auth credentials (shopId:secretKey) for Super Admin or Company scope and activates YooKassa | Displays saved confirmation and adds YooKassa to RUB checkout options across enabled modules |
| Payment Creation & Redirect | Customer chooses YooKassa on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v3/payments with RUB amount, capture flag, and return_url using Shop ID/Secret Key | Redirects buyer to confirmation_url displaying MIR/bank cards, SberPay, Tinkoff Pay, and local wallet choices |
| Payment Verification & Capture | Customer authorizes SberPay/card payment and returns to Dash SaaS | Queries GET /v3/payments/{payment_id} to verify status === 'succeeded' and paid === true | Marks order/retainer Paid, unlocks tenant plan or confirms booking/Gift Card, and logs YooKassa payment ID |
| Canceled or Waiting for Capture State | User cancels on YooKassa page or payment enters waiting_for_capture / canceled status | Prevents entitlement unlock and logs cancellation_details reason code | Returns buyer to checkout with clear failure/cancellation banner |


---

## 5. Changelog & Version History

- **Published:** 11 July 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v3.0` | November 20th 2023 | Added | Payment Gateway Add-on : YooKassa Added |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : YooKassa Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Mandatory Russian 54-FZ Fiscal Receipt (Online Cash Register) Payload Support**
   Russian law (54-FZ) mandates sending itemized fiscal receipt objects (customer email/phone, line-item description, quantity, amount, vat_code, tax_system_code) with YooKassa payments for online KKT transmission; add 54-FZ tax mapping fields in Company Settings.

2. **[Architecture & API] Enforce UUID Idempotence-Key Headers & Verify YooKassa Webhook Source IPs**
   YooKassa requires an Idempotence-Key header on POST /v3/payments and POST /v3/refunds and does not sign webhooks with HMAC—instead requiring IP allowlist verification against YooKassa's official CIDR blocks plus server-side GET /v3/payments/{id} confirmation.

3. **[UX & UI] Update Payment Rails for SBP (Faster Payments System) & MIR, Plus Test/Live Shop Toggle**
   Replace outdated QIWI/WebMoney references with SBP QR, SberPay, T-Pay (Tinkoff), and MIR cards, and add separate Test Shop ID / Live Shop ID slots so admins can test safely without replacing production credentials.

4. **[Workflow & Automation] Enable save_payment_method Auto-Payments for Recurring RUB Subscriptions**
   Pass save_payment_method=true during initial Super Admin plan purchase and charge stored payment_method_id tokens on renewal cycles with automated YooKassa Refund API support for cancellations.

5. **[Master HRMS Integration] Reconcile YooKassa RUB Settlements with 1C Accounting & Russian Payroll Ledgers**
   In Master HRMS for Russian entities, export YooKassa settlement registries and 54-FZ fiscal receipt IDs in formats compatible with 1C:Enterprise accounting and Russian RUB treasury reporting.
