# Adyen — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Adyen |
| **Full Marketplace Title** | Adyen – Dash SaaS Add-On |
| **SEO Positioning Headline** | Adyen Payment Gateway Integration for Global Enterprises |
| **Slug / Product ID** | `adyen-dash-saas-add-on` (WP ID: `24612`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #319 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 July 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/adyen-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/adyen-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Adyen |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 785 Words |

---

## 2. Core Add-On Function

Adyen brings Tier-1 global enterprise acquiring and omnichannel payment processing into WorkDo Dash SaaS across the United States, UK, Europe, Japan, Australia, Canada, India, and the UAE supporting USD, EUR, GBP, JPY, AUD, CAD, INR, AED, and more. Priced at $19, it enables Super Admins to collect one-time platform plan purchases and Companies to process credit/debit cards, bank transfers, and local alternative payment methods across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Its global infrastructure, high uptime, and direct acquiring make it the premier gateway for scaling multinational SaaS operations.

### Primary Roles & Actors
- **Super Admin (Multinational Enterprise SaaS Operator)**
- **Enterprise Company Finance / Treasury Administrator**
- **Global Customer (Cards / SEPA / Local Methods Payer)**
- **Enterprise Payments Security Architect**

### Key Functional Capabilities
- Adyen Customer Area settings capturing Adyen Mode (Sandbox/Live), Adyen Prefix (Live URL prefix), and Merchant Account per tenant
- Global multi-currency coverage spanning USD, EUR, GBP, JPY, AUD, CAD, INR, AED, and international markets
- Broad payment method acceptance spanning global credit/debit cards, bank transfers, and regional alternative payment methods
- Enterprise-grade transaction encryption, high infrastructure uptime, and frictionless checkout design
- Dual-scope billing separating Super Admin Plans from Company Settings -> System Settings -> Adyen Settings across Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators log into the Adyen Customer Area (adyen.com), select Sandbox or Live mode, obtain their Merchant Account and Live URL Prefix (required in Live mode), and configure Adyen Mode, Adyen Prefix, and Merchant Account under Super Admin Settings -> Adyen Settings or Company Login -> Settings -> System Settings -> Adyen Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes an Adyen Checkout session scoped to the configured Merchant Account and environment, renders Adyen's payment interface for cards or local methods, processes authorization with 3DS2 where applicable, and updates Dash SaaS payment records upon confirmation.

```mermaid
flowchart TD
  A["Activate Adyen and Save Mode, Prefix, Merchant Account, and Keys"] --> B["Create Adyen Checkout Session (/v71/sessions)"]
  B --> C["Render Adyen Web Drop-in (Cards, Bank, Local Methods)"]
  C --> D["Complete 3DS2 or Local Bank Authorization"]
  D --> E["Adyen Sends HMAC-Signed AUTHORISATION Webhook"]
  E --> F{"HMAC Valid and Success True?"}
  F -->|"Accepted"| G["Return accepted Ack and Fulfill Plan, LMS, or Booking"]
  F -->|"Refused"| H["Log Refusal Reason and Display Checkout Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Adyen Account Binding | Admin selects Sandbox/Live Mode and enters Adyen Prefix (Live) and Merchant Account in Adyen Settings | Persists mode-scoped Adyen merchant parameters and switches between checkout-test.adyen.com and {prefix}-checkout-live.adyenpayments.com | Displays saved confirmation and surfaces Adyen across enabled checkout screens |
| Checkout Session Initialization | Customer chooses Adyen on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Constructs Adyen Checkout request with `merchantAccount`, minor-unit currency value, and returnUrl | Mounts Adyen checkout flow presenting cards and regionally eligible alternative payment methods |
| Authorization & Ledger Settlement | Customer authorizes payment and Adyen returns `Authorised` result with unique `pspReference` | Verifies payment outcome, stores `pspReference` idempotently, and reconciles Dash SaaS order status | Marks order Paid, generates confirmation receipt, and activates booking, course, or subscription |
| Refusal or Missing Live Prefix Error | Adyen refuses card (`Refused` / `CVC Declined`) or Live mode lacks required regional Adyen URL Prefix | Logs Adyen refusalCode / endpoint error without unlocking service or plan | Shows clear checkout error banner and alerts admin if Live endpoint prefix is misconfigured |


---

## 5. Changelog & Version History

- **Published:** 15 July 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Adyen Updated |
| `v6.5` | July 14th 2025 | Added | Add-on : Adyen Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Missing API Key, Client Key & Webhook HMAC Key with [accepted] Processor**
   Expand Adyen Settings immediately to capture encrypted `API Key` (`X-API-Key`), `Client Key` (for Adyen Web Drop-in v5+/v6 PCI SAQ-A), and `Webhook HMAC Key`, verifying HMAC-SHA256 on asynchronous `AUTHORISATION` webhooks and responding with `[accepted]`.

2. **[Architecture & API] Adopt Adyen Sessions API (/v71/sessions) & ISO Currency Minor-Unit Table**
   Standardize on Adyen Checkout Sessions API (`/v71/sessions`) with an authoritative minor-unit exponent map (`JPY`/`KRW`=0 decimals, `USD`/`EUR`/`GBP`/`AED`=2, `KWD`/`BHD`=3) so multi-currency checkouts never miscalculate amounts by 10x or 100x.

3. **[Workflow & Automation] Enable Adyen Tokenization, Recurring ContAuth & Dispute/Fraud Webhooks**
   Enable `storePaymentMethodMode` + `shopperInteraction: ContAuth` with Adyen Real-Time Account Updater for uninterrupted SaaS plan renewals, and subscribe to `CHARGEBACK`, `REFUND`, and `NOTIFICATION_OF_FRAUD` webhooks.

4. **[UX & UI] Dynamically Surface Local Methods (iDEAL, Klarna, Bancontact, SEPA, Apple Pay)**
   Pass customer `countryCode` and `shopperLocale` to Adyen Sessions so Drop-in automatically presents iDEAL (NL), Bancontact (BE), Klarna (EU/US), UPI (IN), and Apple/Google Pay without manual per-country checkout engineering.

5. **[Master HRMS Integration] Global Enterprise Legal-Entity Merchant Account Isolation in Master HRMS**
   Map Adyen `Merchant Account` codes directly to Master HRMS legal entities so one enterprise Adyen company account handles global HRIS billing, academy fees, and entity-isolated settlement payouts across the US, EU, UK, Japan, India, and UAE.
