# Moyasar — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Moyasar |
| **Full Marketplace Title** | Moyasar – Dash SaaS Add-On |
| **SEO Positioning Headline** | Moyasar Payment Gateway Integration for Saudi Arabia |
| **Slug / Product ID** | `moyasar-dash-saas-add-on` (WP ID: `15742`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #206 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 14 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 16 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/moyasar-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/moyasar-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Moyasar |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 642 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Moyasar, a Saudi-focused SAMA-compliant payment gateway serving Saudi Arabia, Kuwait, the United States, and international buyers in SAR, KWD, USD, and additional currencies. Configured with an Enable Moyasar toggle, API Key (Publishable), and Secret Key, it enables Super Admins to bill tenant plans and Companies to settle invoices, retainers, bookings, Beauty Spa Gift Cards, LMS courses, and parking fees seamlessly.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Saudi / GCC Finance Controller**
- **Middle East Cardholder / Client**

### Key Functional Capabilities
- Saudi Arabia and GCC market alignment anchored in SAR, KWD, and USD with cards and bank transfers
- Clean credential pairing separating Moyasar API Key (client payment request authentication) and Secret Key (server-side verification)
- Dual Super Admin subscription plan billing (Settings -> Moyasar Settings) and Company invoice, retainer, and service management
- Cross-module coverage spanning Plans, Invoices, Retainers, Bookings, Beauty Spa Management (plus Gift Cards), LMS, and Parking Management
- Real-time transaction verification and frictionless checkout designed to reduce Middle East checkout drop-off

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Moyasar Add-On (introduced v4.4, updated v7.4 and v8.2), sign up at dashboard.moyasar.com, and copy their Publishable API Key and Secret Key from Account Settings -> API Keys. In Dash SaaS, Super Admins and Company Admins open Settings -> Moyasar Settings, enable the Moyasar toggle, enter API Key and Secret Key, and save. When a tenant purchases a subscription plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes Moyasar's payment form/checkout in SAR/KWD/USD, processes 3DS card or regional wallet authorization, verifies payment status server-side using the Secret Key, and automatically updates Dash SaaS ledgers and entitlements.

```mermaid
flowchart TD
  A["Activate Moyasar Add-On"] --> B["Toggle Enable Moyasar & Enter API Key + Secret Key in Settings"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Converts Amount to Halalas/Subunits & Launches Moyasar Checkout"]
  D --> E["Customer Completes mada, Visa/Mastercard, Apple Pay, or STC Pay 3DS"]
  E --> F["Backend Queries Moyasar GET /v1/payments/ID Using Secret Key"]
  F -->|"status == paid"| G["Update Invoice/Retainer/Plan & Confirm Service or Gift Card"]
  F -->|"failed / initiated"| H["Reject Activation & Display Moyasar Decline Reason"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Moyasar API Key Configuration | Admin toggles Enable Moyasar, enters API Key and Secret Key in Settings -> Moyasar Settings, and clicks Save | Stores publishable pk_test_/pk_live_ API Key and secret sk_test_/sk_live_ Secret Key scoped to Super Admin or Company | Displays settings saved notice and exposes Moyasar on configured Plan, Invoice, Retainer, and Service checkouts |
| Checkout Form Launch | Customer clicks Pay with Moyasar on an Invoice, Retainer, Plan, Booking, LMS course, or Beauty Spa Gift Card | Converts SAR/USD to 2-decimal halalas/cents (or 3-decimal fils for KWD) and mounts Moyasar checkout with callback_url | Presents Moyasar checkout form supporting Saudi mada cards, Visa/Mastercard, Apple Pay, and STC Pay |
| Server-Side Secret Key Verification | Moyasar completes 3DS verification and redirects back with payment id and status | Calls GET https://api.moyasar.com/v1/payments/{id} using HTTP Basic Auth with Secret Key to verify status === 'paid' and exact amount/currency | Marks Dash invoice/retainer/plan Paid, unlocks service or Gift Card, and stores Moyasar payment UUID |
| 3DS Challenge Failure or Insufficient Funds | Saudi mada/card bank declines OTP or Moyasar returns status === 'failed' | Logs source.message decline reason and withholds plan/booking confirmation | Displays localized error message and allows buyer to re-attempt payment |


---

## 5. Changelog & Version History

- **Published:** 16 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Moyasar Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Moyasar Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Enable Native Saudi mada, STC Pay & Apple Pay Express Checkout + Arabic UI**
   Configure Moyasar Web Form v1.x with `methods: ['creditcard', 'stcpay', 'applepay']`, pass `language: 'ar'` for Arabic workspaces, and include an Apple Pay domain association file uploader in Moyasar Settings.

2. **[Security & Compliance] Add Moyasar Webhook Secret Verification & Test/Live Credential Isolation**
   Add a Webhook Secret Token field to verify Moyasar payment_paid/payment_refunded webhooks (preventing loss of mobile STC Pay or 3DS completions when browsers close) and split Test vs. Live key slots.

3. **[Architecture & API] Enforce KWD 3-Decimal Scaling & Add Moyasar Refunds/Void API**
   Ensure subunit calculation multiplies SAR/USD by 100 (halalas/cents) and KWD by 1000 (fils) dynamically, and integrate POST /v1/payments/{id}/refund and /void for automated spa/booking cancellations.

4. **[Workflow & Automation] Leverage Moyasar Save-Card Tokenization for Recurring Saudi SaaS Subscriptions**
   Use Moyasar's card tokenization (`save_only` / token payments) to automate recurring monthly SAR plan billing and retainer auto-collections for Saudi corporate tenants.

5. **[Master HRMS Integration] Link Moyasar SAR Settlements Directly to ZATCA Phase 2 Fatoora E-Invoicing**
   In Master HRMS for Saudi Arabia, attach Moyasar verified payment IDs, mada card fee breakdowns, and timestamps to ZATCA Phase 2 XML/QR invoices and corporate treasury cash books.
