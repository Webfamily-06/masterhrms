# 2Checkout — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | 2Checkout |
| **Full Marketplace Title** | 2Checkout – Dash SaaS Add-On |
| **SEO Positioning Headline** | 2Checkout Payment Gateway Integration for Digital Sellers |
| **Slug / Product ID** | `2checkout-dash-saas-add-on` (WP ID: `14720`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #243 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 9 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 June 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/2checkout-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/2checkout-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TwoCheckout |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 764 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to 2Checkout (now Verifone), a global digital commerce and Merchant-of-Record payment gateway supporting 200+ countries and territories, 100+ currencies, and 30+ checkout languages. Configured with Merchant Code, Private Key, and Secret Key, it delivers hosted, inline, or API-driven global checkout and flexible merchant payouts (bank transfer, Payoneer, wire) across Super Admin Plans and Company Bookings, Beauty Spa Gift Cards, LMS, Parking, Laundry, Events, and Hotel & Room Management.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Global Digital Commerce Finance Manager**
- **International Buyer / Subscriber**

### Key Functional Capabilities
- Massive global footprint spanning 200+ countries, 100+ billing currencies (USD, CAD, AUD, EUR, GBP, BRL, INR, ZAR, and more), and 30+ localized checkout languages
- Flexible checkout modalities supporting hosted checkout, inline checkout, or API-driven payment experiences
- Three-part Verifone/2Checkout credential setup capturing Merchant Code, Private Key, and Secret Key across Super Admin and Company Settings
- Flexible multi-currency merchant payouts via bank transfer, Payoneer, or international wire transfer plus PayPal wallet cross-channel compatibility
- Comprehensive Dash SaaS vertical integration spanning Plans, Bookings, Beauty Spa Gift Cards, LMS, Parking, Laundry, Events, and Hotel & Room Management

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `PayPal` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the 2Checkout Add-On (introduced v4.4, updated v7.4 and v8.2), sign in to their Verifone/2Checkout Merchant Control Panel (referencing verifone.cloud/docs/2checkout/API-Integration) to retrieve their Merchant Code, Private Key, and Secret Key, and enter all three under Settings -> 2Checkout Settings for Super Admin or Company scope. When a global tenant purchases a subscription plan or a customer checks out a booking, LMS course, event, hotel room, laundry order, or Beauty Spa Gift Card, Dash SaaS initializes a 2Checkout/Verifone checkout session in the customer's local currency/language, captures payment via card or PayPal, verifies completion via Verifone API/callback, and activates the Dash SaaS order and receipt.

```mermaid
flowchart TD
  A["Activate 2Checkout Add-On"] --> B["Configure Merchant Code, Private Key & Secret Key in Settings"]
  B --> C["Global Buyer Initiates Plan, Booking, Hotel, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Initializes 2Checkout Hosted/Inline Session in 100+ Currencies"]
  D --> E["Buyer Completes Localized Card or PayPal Checkout in 30+ Languages"]
  E --> F{"Verifone/2Checkout API & Signature Verification"}
  F -->|"COMPLETE / AUTHRECEIVED"| G["Activate Plan or Confirm Booking/Hotel/Gift Card & Sync Order"]
  F -->|"DECLINED / FRAUD REVIEW"| H["Hold Fulfillment & Display Checkout Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Verifone/2Checkout Credential Setup | Admin enters Merchant Code, Private Key, and Secret Key in Settings -> 2Checkout Settings and clicks Save | Stores 2Checkout/Verifone API credentials scoped to Super Admin or Company tenant and activates the gateway | Displays saved confirmation and reveals 2Checkout across global Plan and service checkout screens |
| Localized Global Checkout Launch | International customer selects 2Checkout on a Plan, Booking, Hotel reservation, LMS course, or Beauty Spa Gift Card | Builds 2Checkout ConvertPlus / 2Pay.js / API payment payload with local currency, language, and signed parameters | Presents localized 2Checkout hosted or inline payment UI accepting international cards and PayPal |
| Order Verification & Fulfillment | 2Checkout approves payment and returns RefNo/order status to Dash SaaS | Verifies order completion via 2Checkout REST API / HMAC signature and matches against Dash SaaS order ID | Marks order Paid, upgrades tenant plan or confirms booking/hotel/Gift Card, and logs Verifone RefNo |
| Fraud Hold or Card Decline | 2Checkout anti-fraud review flags cross-border order or issuer declines payment | Retains Pending/Failed state without prematurely unlocking digital LMS courses or SaaS plans | Displays clear payment status message informing buyer of decline or pending fraud verification |


---

## 5. Changelog & Version History

- **Published:** 25 June 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : 2 Checkout Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : 2Checkout Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Buy-Link Secret Word & HMAC-SHA256/SHA3 INS/LCN Webhook Validation**
   Modern Verifone/2Checkout ConvertPlus requires a Buy-Link Secret Word to sign checkout links (preventing price tampering) and signs Instant Notification Service (INS) & License Change Notification (LCN) webhooks with HMAC-SHA256/SHA3; add these fields and verify `HASH` signatures server-side.

2. **[Architecture & API] Add Explicit Demo/Sandbox Mode Toggle & Upgrade to 2Pay.js v2 Tokenization**
   Provide a clear Sandbox/Demo Mode toggle in Settings so admins test without real charges, and ensure inline card capture uses Verifone's 2Pay.js client tokenizer (PCI SAQ-A) with 3DS 2.x challenge handling.

3. **[Workflow & Automation] Leverage 2Checkout Merchant-of-Record Tax/VAT & LCN Recurring Subscriptions**
   For global SaaS plans sold into 200+ countries, let 2Checkout's Merchant-of-Record engine calculate and remit cross-border VAT/GST/US sales tax automatically and synchronize LCN subscription renewal/churn webhooks directly with WorkDo tenant plan expiry.

4. **[UX & UI] Expose Checkout Mode Selector (Hosted ConvertPlus vs. Inline) & Auto-Language Pass-Through**
   Allow Company Admins to toggle between Hosted ConvertPlus and Inline Checkout as advertised in docs, and forward the active user's Dash SaaS locale so 2Checkout renders natively in 30+ languages.

5. **[Master HRMS Integration] Sync Multi-Currency Verifone Payouts & Cross-Border Sales Tax Liability into HRMS Finance**
   In Master HRMS for global SaaS/digital companies, map Verifone RefNo settlements (including Payoneer/wire payout batches and Merchant-of-Record remitted taxes) into multi-currency revenue recognition schedules.
