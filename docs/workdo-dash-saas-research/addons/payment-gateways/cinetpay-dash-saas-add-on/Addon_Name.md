# CinetPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | CinetPay |
| **Full Marketplace Title** | CinetPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | CinetPay Mobile Money Integration for Francophone Africa |
| **Slug / Product ID** | `cinetpay-dash-saas-add-on` (WP ID: `12203`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #225 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 11 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 April 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/cinetpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/cinetpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CinetPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 667 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to CinetPay, a leading Francophone West and Central African digital payment gateway covering Ivory Coast, Senegal, Mali, Burkina Faso, Benin, Guinea, Togo, Niger, and Cameroon across XOF, XAF, USD, EUR, GNF, and CDF. Configured with API Key and Site ID, it powers Super Admin subscription plan purchases and Company collections across Bookings, Beauty Spa Management (including Gift Cards), LMS, Laundry, and Events Management, with explicit refund and dispute handling capabilities.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Francophone Africa Finance Manager**
- **West / Central African Mobile Money Customer**

### Key Functional Capabilities
- Nine-country Francophone West and Central Africa coverage across CFA Franc zones (XOF, XAF), GNF, CDF, USD, and EUR
- Mobile money and bank card acceptance tailored to Francophone African consumers (Orange Money, MTN MoMo, Moov Money, Wave, Visa/Mastercard)
- Compact configuration requiring CinetPay API Key and Site ID under Super Admin Settings -> CinetPay Settings and Company Settings -> CinetPay Settings
- PCI-DSS compliant security, real-time transaction status confirmations, and refund/dispute management support
- Cross-module integration across Plans, Bookings, Beauty Spa Gift Cards, LMS Course Purchases, Laundry, and Events Management

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the CinetPay Add-On (introduced v3.9, updated v7.4 and v8.2), administrators register on cinetpay.com and retrieve their API Key and Site ID from the Integrations section. In Dash SaaS, Super Admins and Company Admins open Settings -> CinetPay Settings, enter API Key and Site ID, and save. When a tenant buys a subscription plan or a customer checks out a booking, LMS course, event ticket, laundry order, or Beauty Spa Gift Card in XOF/XAF/GNF/CDF/USD/EUR, Dash SaaS calls CinetPay's Payment Init API, redirects the user to CinetPay's seamless mobile money/card checkout, verifies payment via CinetPay's Check Status API/notify webhook, and confirms the order immediately.

```mermaid
flowchart TD
  A["Activate CinetPay Add-On"] --> B["Enter CinetPay API Key & Site ID in Super Admin or Company Settings"]
  B --> C["User Initiates XOF/XAF Plan, Booking, LMS, Event, or Spa Gift Card"]
  C --> D["Dash SaaS Calls CinetPay Payment Init API Rounded to Multiple of 5"]
  D --> E["Redirect Buyer to CinetPay Seamless Mobile Money & Card Checkout"]
  E --> F["Notify Webhook Triggers Server CinetPay /v2/payment/check Verification"]
  F -->|"ACCEPTED"| G["Update Dash Ledger & Confirm Plan, Booking, Event, or Gift Card"]
  F -->|"REFUSED / WAITING"| H["Hold Entitlement & Log Mobile Money Failure"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| CinetPay Credentials Setup | Admin enters API Key and Site ID in Settings -> CinetPay Settings and clicks Save | Stores apikey and site_id scoped to Super Admin or Company tenant and activates CinetPay | Displays saved confirmation and reveals CinetPay across configured Francophone Africa modules |
| Seamless Checkout Initialization | Customer selects CinetPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Calls POST https://api-checkout.cinetpay.com/v2/payment with apikey, site_id, transaction_id, amount, currency (XOF/XAF/etc.), and notify_url/return_url | Redirects buyer to CinetPay payment_url displaying country-relevant Mobile Money operators (Orange Money, MTN MoMo, Moov, Wave) and bank cards |
| Status Check & Settlement Confirmation | Customer confirms Mobile Money USSD PIN and CinetPay triggers notify_url / return_url | Calls POST /v2/payment/check with apikey, site_id, and transaction_id to validate status === 'ACCEPTED' and exact amount | Marks Dash SaaS order Paid, unlocks tenant plan or confirms booking/event/Gift Card, and emits confirmation receipt |
| Mobile Money Timeout or Card Field Rejection | Customer misses USSD approval window or CinetPay rejects invalid amount multiple / missing card customer metadata | Receives REFUSED or error code from CinetPay API without activating service | Displays clear payment failure alert allowing buyer to retry with another mobile wallet or card |


---

## 5. Changelog & Version History

- **Published:** 18 April 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : CinetPay Updated |
| `v3.9` | April 18th 2024 | Added | Add-on : CinetPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Enforce XOF/XAF Multiple-of-5 Rounding & Mandatory Card Billing Metadata**
   CinetPay strictly rejects XOF/XAF/GNF transactions whose integer amount is not a multiple of 5 (except USD) and requires customer_address, customer_city, customer_country, customer_state, and customer_zip when `channels=ALL` includes cards; enforce pre-flight validation and rounding rules.

2. **[Security & Compliance] Add Secret Key Field for HMAC-SHA256 x-token Webhook Validation**
   Add CinetPay's Secret Key to Settings and validate the `x-token` HMAC-SHA256 header on `notify_url` POST webhooks alongside mandatory `/v2/payment/check` verification before granting plan or booking access.

3. **[UX & UI] Localize Checkout to French (lang=fr), Surface Mobile Money Operators & Fix Docs**
   Pass `lang: 'fr'` automatically for Francophone workspaces, allow selecting `channels` (`MOBILE_MONEY`, `CREDIT_CARD`, `WALLET`, `ALL`), and scrub erroneous 'UPI' and 'Bahrain' boilerplate from UI/help docs.

4. **[Workflow & Automation] Wire In-App Dispute Tracking & CinetPay Transfer API for Mobile Money Refunds**
   Documentation highlights Refund & Dispute Handling; implement operator-aware refund workflows using CinetPay Transfer/Disbursement APIs since West African Mobile Money rails often require outbound payout refunds rather than card reversals.

5. **[Master HRMS Integration] Pair CinetPay Collections with CinetPay Mass Transfer for WAEMU/CEMAC Payroll**
   In Master HRMS for Ivory Coast, Senegal, Cameroon, and Mali employers, leverage CinetPay's Transfer API to disburse employee salaries and field per-diems directly to Orange Money, MTN MoMo, and Wave wallets in XOF/XAF.
