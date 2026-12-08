# SSLCommerz — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | SSLCommerz |
| **Full Marketplace Title** | SSLCommerz – Dash SaaS Add-On |
| **SEO Positioning Headline** | SSLCommerz Payment Gateway Integration for BDT Payments |
| **Slug / Product ID** | `sslcommerz-dash-saas-add-on` (WP ID: `22478`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #328 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 2 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 May 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sslcommerz-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sslcommerz-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SSLCommerz |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 674 Words |

---

## 2. Core Add-On Function

SSLCommerz integrates Bangladesh's largest licensed Payment Systems Operator (PSO) into WorkDo Dash SaaS, enabling merchants across Bangladesh—and international clients in the US, Europe, and India—to collect BDT, USD, EUR, and INR payments through Visa, MasterCard, AMEX, bKash, Nagad, internet banking, and major Bangladeshi bank networks. Priced at $29, it serves Super Admin one-time SaaS plan purchases and Company customer billing across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Its broad bank reach, real-time confirmation, and native transaction tracking make it the institutional standard for regulated Bangladeshi digital commerce.

### Primary Roles & Actors
- **Super Admin (Bangladeshi Enterprise SaaS Operator)**
- **Company Merchant Administrator (Bangladesh / Cross-Border)**
- **Bangladeshi Customer (bKash / Nagad / Local Bank / Card Payer)**
- **Finance & Compliance Auditor**

### Key Functional Capabilities
- Store-based credential configuration capturing Store ID and Secret Key (Store Password) for Super Admin and Company tenants
- Comprehensive Bangladeshi payment acceptance spanning Visa, MasterCard, AMEX, bKash, Nagad, internet banking, and digital wallets
- Extensive domestic Bangladeshi banking network plus cross-border BDT, USD, EUR, and INR currency support
- Real-time transaction confirmation and detailed transaction tracking synced back to Dash SaaS records
- Dual-tenant governance isolating Super Admin Plans from Company Settings -> System Settings -> SSLCommerz Settings across Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a Live or Sandbox merchant account with SSLCommerz to obtain their Store ID and Secret Key (`store_passwd`), then enter Store ID and Secret Key under Super Admin Settings -> SSLCommerz Settings or Company Login -> Settings -> System Settings -> SSLCommerz Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates an SSLCommerz session (`gwprocess/v4/api.php`) and redirects the payer to SSLCommerz's hosted multi-channel page to pay via bKash, Nagad, cards, or Bangladeshi internet banking. Following real-time authorization, SSLCommerz posts validation data (`val_id`) to Dash SaaS's IPN and success URLs; Dash SaaS validates the transaction with SSLCommerz's Order Validation API and confirms the order.

```mermaid
flowchart TD
  A["Activate SSLCommerz and Save Store ID and Secret Key"] --> B["Initiate Session via SSLCommerz /gwprocess/v4/api.php"]
  B --> C["Redirect Payer to GatewayPageURL (bKash, Nagad, Cards, Bank)"]
  C --> D["Customer Completes MFS OTP, Card 3DS, or Bank Auth"]
  D --> E["SSLCommerz Posts val_id to IPN and Success URL"]
  E --> F{"Order Validation API Status VALID and Risk Level 0?"}
  F -->|"VALID"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"FAILED or RISK"| H["Hold Order, Log Fraud Flag, and Notify Admin"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| SSLCommerz Store Configuration | Admin inputs Store ID and Secret Key in SSLCommerz Settings and clicks Save | Persists store credentials under the active Super Admin or Company tenant and activates SSLCommerz gateway | Displays saved confirmation and surfaces SSLCommerz tab across enabled module checkouts |
| Hosted Gateway Session Creation | Customer clicks Pay via SSLCommerz on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Sends `store_id`, `store_passwd`, unique `tran_id`, `total_amount`, `currency`, and callback URLs to `/gwprocess/v4/api.php` | Receives `GatewayPageURL` and redirects customer to SSLCommerz multi-channel bank/MFS/card checkout |
| IPN & Order Validation API Check | Customer completes bKash, Nagad, or card payment and SSLCommerz sends `val_id` to `ipn_url`/`success_url` | Calls `/validator/api/validationserverAPI.php` verifying `status === 'VALID'`, matching `tran_id`, exact `amount`/`currency`, and `risk_level === '0'` | Records `bank_tran_id` and `card_type`, updates Dash SaaS status to Paid, and fulfills booking or plan |
| Risk Flag, Cancellation, or Failed Auth | SSLCommerz returns `risk_level === '1'` (suspected fraud), `FAILED`, or `CANCELLED` callback | Blocks automatic plan/booking activation and logs SSLCommerz `error` and `risk_title` for compliance review | Redirects payer back to Dash SaaS with clear decline banner and retry option |


---

## 5. Changelog & Version History

- **Published:** 15 May 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : SSLCommerz Updated |
| `v6.4` | June 11th 2025 | Added | Add-on : SSLCommerz Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Missing Sandbox vs Live Mode Toggle & EMI Option Controls**
   Step 1 instructs admins to obtain Sandbox and Live Store IDs, yet Step 4 omits a Mode toggle. Add an explicit `Sandbox (sandbox.sslcommerz.com)` vs `Live (securepay.sslcommerz.com)` selector plus optional Bangladeshi bank EMI (`emi_option=1`) controls for high-value LMS courses and annual plans.

2. **[Security & Compliance] Enforce Mandatory Server-Side Validation API, verify_sign & risk_level Guard**
   Never mark an order Paid solely on browser `success_url` POSTs. Verify SSLCommerz `verify_sign` MD5 checksum on asynchronous `ipn_url`, invoke `validationserverAPI.php` with `val_id`, assert `amount`/`currency`/`tran_id` equality, and quarantine any `risk_level == 1` payment for manual approval.

3. **[Workflow & Automation] Integrate SSLCommerz Refund API (bank_tran_id) & Stuck MFS Status Query**
   Store `bank_tran_id` on every paid order so Dash SaaS can trigger automated full/partial refunds via SSLCommerz's `merchantTransIDvalidationAPI.php?refund_amount=...` when bookings or spa gift cards are cancelled, and poll stuck bKash/Nagad sessions automatically.

4. **[UX & UI] Surface Local Card/MFS Channel Pre-Selection & BDT Conversion Clarity**
   Allow passing `multi_card_name` hints (bKash, Nagad, Visa, MasterCard, AMEX) directly from checkout tabs and show clear BDT/USD currency badges along with a 'Test SSLCommerz Store Credentials' button in settings.

5. **[Master HRMS Integration] Regulated Bangladeshi Enterprise HRIS Billing & VAT/Mushak Ledger Compliance**
   Integrate SSLCommerz into Master HRMS for licensed Bangladeshi enterprises to collect BDT/USD HRIS subscriptions and corporate training fees across all major local banks and MFS wallets while posting audit-ready VAT/Mushak journal entries.
