# Checkout Payment — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Checkout Payment |
| **Full Marketplace Title** | Checkout Payment – Dash SaaS Add-On |
| **SEO Positioning Headline** | Checkout.com Payment Gateway Integration for High Volume |
| **Slug / Product ID** | `checkout-payment-dash-saas-add-on` (WP ID: `20422`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #312 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/checkout-payment-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/checkout-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Checkout |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 763 Words |

---

## 2. Core Add-On Function

Checkout Payment integrates Checkout.com—a high-volume enterprise global acquiring platform—into WorkDo Dash SaaS across the United States, UK, Europe, Australia, Canada, India, and China supporting USD, EUR, GBP, AUD, CAD, JPY, INR, and CNY. Priced at $29, it enables Super Admins to collect platform subscription plans and Companies to process high-throughput card and digital payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry using Checkout.com's New Architecture System (NAS) processing channels. It serves scaling multi-region businesses requiring enterprise authorization rates and real-time reconciliation.

### Primary Roles & Actors
- **Super Admin (High-Volume Global SaaS Operator)**
- **Enterprise Company Finance / Payments Administrator**
- **International Cardholder (Visa / Mastercard / Global Methods)**
- **Payments Operations & Risk Engineer**

### Key Functional Capabilities
- Checkout.com NAS configuration capturing Mode (Sandbox/Live), Secret API Key, and Processing Channel ID (`Channel ID`)
- High-volume multi-currency acquiring across USD, EUR, GBP, AUD, CAD, JPY, INR, and CNY
- Real-time payment authorization with automated payment status reconciliation inside Dash SaaS
- Dual-tenant configuration isolating Super Admin Settings -> CheckOut Payment Settings from Company Settings -> System Settings -> CheckOut Payment Settings
- Cross-module checkout coverage spanning Plans, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a merchant account at checkout.com, navigate to Developers -> Keys to generate a Secret Key assigned to a specific Processing Channel, and enter Mode, Secret API Key, and Channel ID under Super Admin Settings -> CheckOut Payment Settings or Company Login -> Settings -> System Settings -> CheckOut Payment Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates a Checkout.com payment session scoped to the configured Channel ID and Sandbox/Live environment. Upon card authorization and 3DS verification, Checkout.com confirms payment in real time and Dash SaaS updates the order ledger and fulfills the purchase.

```mermaid
flowchart TD
  A["Activate Checkout Payment Add-On"] --> B["Save Mode, Secret API Key, and Processing Channel ID"]
  B --> C["Create Checkout.com Payment Session or Token"]
  C --> D["Customer Submits Card via Checkout Flow and 3DS2"]
  D --> E["Submit Authorized Request to Checkout.com NAS API"]
  E --> F{"Payment Approved and Captured?"}
  F -->|"Approved"| G["Reconcile Ledger and Unlock Plan, LMS, or Booking"]
  F -->|"Declined or 3DS Failed"| H["Log Response Summary Code and Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Checkout.com NAS Setup | Admin selects Sandbox/Live Mode and saves Secret API Key and Processing Channel ID | Stores mode-aware NAS credentials targeting api.sandbox.checkout.com or api.checkout.com | Displays saved confirmation and activates Checkout Payment across enabled modules |
| Payment Session / Hosted Page Initiation | Customer clicks Pay via Checkout Payment on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Calls Checkout.com Payments/Hosted Payments API with Bearer Secret Key, `processing_channel_id`, minor-unit amount, and currency | Presents Checkout.com payment flow and handles 3D Secure 2 authentication redirect when required |
| Real-Time Capture & Reconciliation | Checkout.com approves authorization and returns `approved: true` with action/payment ID | Logs Checkout.com `id` (`pay_...`) and `reference`, marks Dash SaaS transaction Paid, and triggers fulfillment | Updates tenant payment dashboard automatically and activates booking, course, or subscription |
| Channel Mismatch or Issuer Decline | Currency is unsupported by the assigned `processing_channel_id` or card issuer returns soft/hard decline | Captures Checkout.com `response_code` (e.g., `20005` Do Not Honor) without fulfilling order | Shows clear decline banner and preserves unpaid invoice state for retry |


---

## 5. Changelog & Version History

- **Published:** 19 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Checkout Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : Checkout Payment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Public Key (Frames/Flow Tokenization) & Cko-Signature Webhook Verification**
   Add Checkout.com's `Public Key` (enabling PCI SAQ-A Checkout Flow/Frames card tokenization) and `Webhook Signature Key` so inbound `payment_captured`, `payment_declined`, and `dispute_received` webhooks are verified via HMAC-SHA256 `Cko-Signature` headers.

2. **[Architecture & API] Support Checkout.com NAS OAuth2 Client Credentials & Multi-Channel Currency Routing**
   Checkout.com's modern NAS API favors OAuth2 (`client_id`/`client_secret`) with scoped gateway/flow permissions alongside Processing Channel IDs bound per legal entity or currency. Support OAuth token refresh and map currencies to specific `processing_channel_id` values.

3. **[Workflow & Automation] Implement Async Capture, Void, Partial Refund & 3DS2 Challenge Orchestration**
   Handle 3DS2 (`status: Pending` + `_links.redirect.href`) reliably for EU/UK PSD2 compliance, and wire `POST /payments/{id}/refunds` and `/voids` directly into Dash SaaS booking and spa gift card cancellation controls.

4. **[UX & UI] Purge Copy-Paste Documentation Errors & Add Channel-Currency Validator**
   Remove erroneous EcoCash/BlueSnap/Patnow/cryptocurrency copy and ChatGPT UTM query strings from admin help guides, and validate `processing_channel_id` connectivity on Save.

5. **[Master HRMS Integration] High-Volume Multinational Enterprise HRIS Billing & Entity-Isolated Channels**
   Connect Checkout.com's multi-channel NAS architecture into Master HRMS so global enterprises assign separate Processing Channel IDs per regional subsidiary, maximizing approval rates and automating multi-currency AR reconciliation.
