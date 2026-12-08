# PayHere — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PayHere |
| **Full Marketplace Title** | PayHere – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayHere Payment Gateway Integration for Sri Lankan Business |
| **Slug / Product ID** | `payhere-dash-saas-add-on` (WP ID: `10397`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #272 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 6 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 March 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/payhere-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-payhere/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayHere |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 681 Words |

---

## 2. Core Add-On Function

PayHere integrates Sri Lanka's market-leading online payment gateway into WorkDo Dash SaaS, empowering Sri Lankan merchants to accept LKR payments smoothly without redirecting customers away from the platform. It supports Super Admin subscription billing and electronic retainer/sales invoice generation alongside Company-side collections across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. With local familiarity, real-time notifications, and built-in fraud prevention, PayHere boosts payment conversion rates for Sri Lankan service businesses.

### Primary Roles & Actors
- **Super Admin (Sri Lankan SaaS Billing Admin)**
- **Company Administrator (LKR Merchant)**
- **Sri Lankan Customer (Local Card / Mobile Wallet Payer)**
- **Accounts & Invoicing Officer**

### Key Functional Capabilities
- Full five-parameter configuration supporting PayHere Mode (Sandbox/Live), Merchant ID, Merchant Secret, App ID, and App Secret
- Uninterrupted in-platform checkout experience (no jarring external redirects) optimized for Sri Lankan Rupee (LKR) payers
- Electronic invoice and retainer invoice payment processing paired with Super Admin plan billing
- Real-time asynchronous payment status notifications eliminating manual bank verification
- Multi-module Company collection across Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the PayHere Add-On, retrieve sandbox or production credentials (Merchant ID, Merchant Secret, App ID, and App Secret) from PayHere's Merchant Portal (support.payhere.lk), and save them under Super Admin Settings -> PayHere Settings or Company Login -> Settings -> System Settings -> PayHere Settings. When a customer initiates payment for a plan, retainer/sales invoice, booking, spa gift card, or LMS course, Dash SaaS signs the LKR checkout payload and renders PayHere's seamless embedded checkout modal. Upon card or Sri Lankan mobile-wallet authorization, PayHere dispatches an instant server-to-server notification to Dash SaaS, updating payment status, confirming the service, and logging the receipt.

```mermaid
flowchart TD
  A["Activate PayHere and Save Mode, Merchant, and App Credentials"] --> B["Customer Selects PayHere at LKR Checkout"]
  B --> C["Generate MD5 Checkout Hash and Open Embedded Modal"]
  C --> D["Customer Completes Local Card or Wallet Payment"]
  D --> E["PayHere Dispatches Async notify_url Callback"]
  E --> F{"Verify md5sig and status_code Equals 2?"}
  F -->|"Verified"| G["Mark Invoice, Plan, Booking, or Gift Card Paid"]
  F -->|"Failed or Charged Back"| H["Flag Error Status and Notify Admin"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PayHere Gateway Configuration | Admin selects Sandbox/Live mode and saves Merchant ID, Merchant Secret, App ID, and App Secret | Stores five credential parameters under tenant settings and validates mode selection | Confirms activation and displays PayHere payment option across enabled LKR modules |
| Embedded Checkout Launch | Customer clicks Pay with PayHere on an Invoice, Retainer, Booking, LMS, or Spa Gift Card | Computes MD5 hash from merchant_id, order_id, formatted LKR amount, currency, and hashed Merchant Secret | Opens uninterrupted PayHere modal overlay directly inside Dash SaaS |
| Asynchronous IPN Verification | PayHere posts payment notification to notify_url after customer authorizes LKR payment | Validates cryptographic md5sig using Merchant Secret and checks status_code (2=Success, 0=Pending, -2=Failed, -3=ChargedBack) | Transitions invoice/booking to Paid in real time and dispatches electronic receipt |
| Sandbox vs Live Mode Isolation | Admin switches PayHere Mode from Sandbox to Live after completing UAT | Switches outbound PayHere Checkout and OAuth API endpoints from sandbox.payhere.lk to www.payhere.lk | Routes subsequent checkouts to production acquiring with live credentials |
| Domain Whitelist or Hash Rejection | PayHere rejects checkout because merchant domain is not approved in PayHere dashboard or hash mismatches | Captures PayHere client error callback without mutating invoice status | Shows clear checkout error banner guiding admin to verify Merchant Secret and domain approval |


---

## 5. Changelog & Version History

- **Published:** 06 March 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : PayHere Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : PayHere Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Cryptographic md5sig Validation and Full Status-Code State Machine**
   Explicitly verify PayHere's server-to-server `md5sig` signature on `notify_url` and handle all five status codes (`2` Paid, `0` Pending, `-1` Canceled, `-2` Failed, `-3` Chargedback) so chargebacks automatically flag affected bookings or plans.

2. **[Architecture & API] Activate PayHere Retrieval & Refund APIs Using Configured App ID and App Secret**
   Admins already supply App ID and App Secret; utilize them to obtain OAuth2 Bearer tokens for in-app Refund execution (`POST /merchant/v1/payment/refund`) and automated order reconciliation (`GET /merchant/v1/payment/search`) when webhooks are missed.

3. **[Workflow & Automation] Enable PayHere Recurring & Preapproval API for Subscriptions and Retainers**
   Integrate PayHere's Recurring API and Charging API so Super Admin subscription renewals and recurring Company retainers charge automatically in LKR without forcing manual monthly checkouts.

4. **[UX & UI] Add PayHere Approved-Domain Diagnostic and LKR/USD Currency Validator**
   PayHere strictly rejects checkout requests from unapproved domains. Display the exact callback/domain URL to whitelist in the PayHere Settings card and provide a one-click OAuth credential health check.

5. **[Master HRMS Integration] Sri Lankan Tenant Subscription, Training Billing & EPF/Local Accounting Sync**
   Embed PayHere into Master HRMS for Sri Lankan enterprises to handle HRIS SaaS subscriptions, employee training/welfare program collections, and LKR settlement reconciliation aligned with local statutory accounting ledgers.
