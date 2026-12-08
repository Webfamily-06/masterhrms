# Square — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Square |
| **Full Marketplace Title** | Square – Dash SaaS Add-On |
| **SEO Positioning Headline** | Square Payment Gateway Integration for Retail Business |
| **Slug / Product ID** | `square-dash-saas-add-on` (WP ID: `15360`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #181 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 18 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 08 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/square-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/square-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Square |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 711 Words |

---

## 2. Core Add-On Function

Integrates Square's omnichannel retail and online payment platform into WorkDo Dash SaaS across eight tier-1 markets (US, Canada, Australia, Japan, UK, Ireland, France, Spain) in USD, CAD, GBP, AUD, JPY, and EUR. Configured with Sandbox/Production mode, Application ID, Access Token, and Location ID, it supports unified Super Admin plan purchases and Company-level invoices, retainers, bookings, Beauty Spa Gift Cards, LMS, parking, and laundry collections.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Retail / Branch Operations Manager**
- **End Customer / Shopper**

### Key Functional Capabilities
- Eight-country tier-1 support (US, CA, AU, JP, UK, IE, FR, ES) across six major currencies (USD, CAD, GBP, AUD, JPY, EUR)
- Location-aware configuration capturing Square Mode (Sandbox/Production), Application ID, Access Token, and Location ID
- Unified payment handling for one-time Super Admin subscription plans plus Company invoices, retainers, bookings, Beauty Spa Gift Cards, LMS, parking, and laundry
- Card, digital wallet, and bank transfer support with built-in Square security and real-time merchant insights
- Multi-branch operational readiness via Square Location ID binding per Company tenant

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the Square Add-On (introduced v4.4), administrators create an application in the Square Developer Dashboard to retrieve their Application ID, Access Token, and Location ID. In Dash SaaS Payment Settings, Super Admins and Company Admins select Square Mode (Sandbox or Production), input Application ID, Access Token, and Location ID, and save. When a tenant upgrades a plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes a Square payment request scoped to the merchant's Location ID, processes the card or wallet payment via Square's secure checkout, records confirmation in Dash SaaS, and activates the plan or booking.

```mermaid
flowchart TD
  A["Activate Square Add-On"] --> B["Configure Mode, Application ID, Access Token & Location ID"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Square Payment/Checkout Scoped to Location ID"]
  D --> E["Customer Authorizes Card, Apple/Google Pay, or Local Method"]
  E --> F{"Square Payments API Status Completed?"}
  F -->|"COMPLETED"| G["Update Dash Ledger & Confirm Plan, Retainer, or Service"]
  F -->|"FAILED / CANCELLED"| H["Display Square Decline Error & Preserve Unpaid Record"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Square Location & Token Setup | Admin selects Sandbox or Production, enters Application ID, Access Token, and Location ID, and clicks Save | Stores Square credentials, binds tenant transactions to the specified Square Location ID, and activates Square endpoints | Displays saved confirmation and reveals Square as a payment method across active modules |
| Checkout Session Initialization | Customer selects Square on Plan, Invoice, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Formats smallest-unit currency amount (handling 0-decimal JPY vs. 2-decimal USD/GBP/EUR) and calls Square Checkout/Payments API | Presents Square checkout UI accepting cards and supported wallets tied to the merchant's Square location |
| Payment Completion & Receipt Sync | Square authorizes and completes the payment transaction | Confirms payment.status === 'COMPLETED', records Square payment_id, and reconciles Dash SaaS invoice/order | Marks transaction Paid, activates subscription or confirms booking/Gift Card, and displays Square receipt link |
| Invalid Location or Declined Card | Location ID mismatches currency/mode or card issuer declines CVV/3DS | Catches Square API error category (INVALID_REQUEST_ERROR or PAYMENT_METHOD_ERROR) and aborts activation | Surfaces specific payment error message without modifying plan or booking state |


---

## 5. Changelog & Version History

- **Published:** 08 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Square Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Replace Static Access Tokens with Square OAuth 2.0 & Webhook HMAC Validation**
   Allow Company Admins to connect via Square OAuth 2.0 (with automated 30-day token refresh) instead of manually pasting long-lived Access Tokens, and verify x-square-hmacsha256-signature on payment.updated and refund.updated webhooks.

2. **[Architecture & API] Enforce UUID Idempotency Keys & Zero-Decimal JPY Handling**
   Square's CreatePayment and CreatePaymentLink APIs mandate an idempotency_key; generate deterministic per-attempt UUIDs and handle zero-decimal Japanese Yen (JPY) alongside 2-decimal USD/CAD/GBP/AUD/EUR currencies.

3. **[UX & UI] Add Multi-Location Dropdown Discovery & Square Web Payments SDK**
   Auto-fetch available Locations via Square Locations API after token entry so admins pick their branch from a dropdown instead of pasting raw Location IDs, and embed Square Web Payments SDK (Apple Pay, Google Pay, Cash App Pay, Afterpay).

4. **[Workflow & Automation] Sync Square Terminal POS & Square Gift Cards with Dash Beauty Spa & POS**
   Bridge Dash SaaS Beauty Spa Bookings/Gift Cards and retail POS orders with Square Terminal API for in-person tap-to-pay checkout and bi-directional Square Refunds synchronization.

5. **[Master HRMS Integration] Align Square Location Sales & Tips with Master HRMS Shift & Payroll Calculation**
   In Master HRMS for retail, hospitality, and spa tenants, ingest Square location payment tips and service commission splits directly into employee shift payroll and commission payout batches.
