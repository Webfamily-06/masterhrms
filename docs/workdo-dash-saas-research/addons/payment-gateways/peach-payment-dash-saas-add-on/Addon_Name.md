# Peach Payment — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Peach Payment |
| **Full Marketplace Title** | Peach Payment – Dash SaaS Add-On |
| **SEO Positioning Headline** | Peach Payments Gateway Integration for Recurring Billing |
| **Slug / Product ID** | `peach-payment-dash-saas-add-on` (WP ID: `20970`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #318 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 March 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/peach-payment-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/peach-payment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PeachPayment |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 707 Words |

---

## 2. Core Add-On Function

Peach Payments integrates a high-conversion South African and African regional enterprise payment gateway into WorkDo Dash SaaS, supporting South Africa, Mauritius, and Kenya alongside major global markets across ZAR, USD, KES, MUR, GBP, and EUR. Priced at $29, it equips Super Admins for platform plan checkout and Companies for multi-method payments—Visa, Mastercard, AMEX, Instant EFT, Apple Pay, Samsung Pay, and Google Pay—across Plans, Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, and Laundry Management. Backed by 3D Secure authentication, intelligent fraud tools, and 1-3 business day bank settlement, Peach Payments delivers enterprise checkout polish across Southern and East Africa.

### Primary Roles & Actors
- **Super Admin (Southern / East African SaaS Operator)**
- **Company Merchant Administrator (South Africa / Mauritius / Kenya)**
- **Customer Paying via Cards, Instant EFT, Apple Pay, or Google Pay**
- **Recurring Billing & Finance Administrator**

### Key Functional Capabilities
- Three-credential configuration panel storing Peach Payment Entity ID, Username, and Password for Super Admin and Company roles
- Extensive local and international method coverage including Visa, Mastercard, AMEX, Instant EFT, Apple Pay, Samsung Pay, and Google Pay
- Multi-currency African and international support spanning ZAR, KES, MUR, USD, GBP, and EUR
- 3D Secure authentication, end-to-end encryption, fraud detection, and customizable mobile-friendly checkout
- Dual-scope billing covering Super Admin Plans and Company Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Peach Payment Add-On, retrieve their Entity ID, Username, and Password from their Peach Payments onboarding console (peachpayments.com/resources/get-started), and enter them under Super Admin Settings -> Peach Payments Settings or Company Login -> Settings -> Peach Payments Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a Peach Payments checkout session tied to the Entity ID and renders Peach's mobile-friendly payment interface supporting cards, Instant EFT, and digital wallets. Following 3D Secure verification and fraud screening, Peach redirects back with a checkout/resource reference; Dash SaaS queries payment status, validates the Peach result code, and confirms the order.

```mermaid
flowchart TD
  A["Activate Peach Payment and Save Entity ID, User, and Password"] --> B["Initialize Peach Checkout Session for ZAR, KES, or MUR"]
  B --> C["Render Mobile Checkout (Cards, Instant EFT, Wallets)"]
  C --> D["Complete 3D Secure Authentication and Fraud Check"]
  D --> E["Query Payment Status Using Resource Path or Checkout ID"]
  E --> F{"Peach Result Code Matches Success Regex?"}
  F -->|"Success"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Declined or Pending"| H["Log Peach Result Code and Show Retry Prompt"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Peach Gateway Credential Save | Admin enters Peach Payment Entity ID, Username, and Password and clicks Save | Stores tenant-isolated Peach credentials and enables Peach Payments across eligible modules | Displays saved confirmation and surfaces Peach Payments tab at checkout |
| Checkout Session Creation | Customer clicks Pay via Peach Payments on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Peach Payments API with `entityId`, amount, currency (`ZAR`/`KES`/`MUR`/`USD`), and merchantTransactionId | Opens Peach Payments customizable mobile checkout supporting Visa, Mastercard, AMEX, Instant EFT, Apple Pay, and Google Pay |
| Result Code Verification & Fulfillment | Customer completes 3DS challenge or Instant EFT and returns to shopperResultUrl | Backend queries Peach status endpoint and evaluates result code against official Peach success regex (`^(000\.000\.\|000\.100\.1)`) | Marks order Paid in real time, stores Peach payment ID, and activates subscription or booking |
| 3DS Failure or Hard Decline | Issuing bank fails 3D Secure check or fraud engine returns reject result code | Records Peach result code and description without unlocking service or plan | Displays clean error banner allowing customer to switch from card to Instant EFT or retry |


---

## 5. Changelog & Version History

- **Published:** 05 March 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Peach Payment Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Peach Payment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Upgrade to Peach Payments Checkout v2 OAuth2 & Add Sandbox/Live Toggle**
   Support Peach Payments Checkout v2 (`clientId`, `clientSecret`, `merchantId`, `entityId`) alongside an explicit Sandbox (`testsecure.peachpayments.com`) vs Live (`secure.peachpayments.com`) toggle and per-currency Entity ID routing (`ZAR` vs `KES` vs `MUR`).

2. **[Workflow & Automation] Activate Peach Card Tokenization (createRegistration) for True Recurring Billing**
   Fulfill the gateway's recurring billing positioning by enabling Peach registration tokens (`createRegistration=true`) and scheduled server-to-server MIT recurring debits for Super Admin SaaS plans and recurring retainers.

3. **[Security & Compliance] Enforce Official Peach Result-Code Regex & HMAC-SHA256 Webhook Validation**
   Classify every payment response strictly using Peach Payments' canonical result-code regular expressions (separating immediate success, 3DS pending, manual review, and hard declines) and verify HMAC-SHA256 signatures on Peach webhooks.

4. **[UX & UI] Expose In-App Refund/Reversal API & Wallet Payment Method Controls**
   Wire Peach Refund/Reversal calls directly into Dash SaaS Beauty Spa and Booking cancellation modals and let admins toggle Instant EFT, Apple Pay, Samsung Pay, and Google Pay individually in Peach Settings.

5. **[Master HRMS Integration] Multi-Country African HRIS Recurring Billing (ZA/MU/KE) & Treasury Sync**
   Integrate Peach Payments into Master HRMS for regional employers spanning South Africa, Mauritius, and Kenya to automate recurring HRIS subscription charges in ZAR/MUR/KES and reconcile 1-3 day bank payouts into multi-entity accounting.
