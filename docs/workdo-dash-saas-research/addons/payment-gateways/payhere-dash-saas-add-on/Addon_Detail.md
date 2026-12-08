# PayHere — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/payhere-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** PayHere – Dash SaaS Add-On
- **Headline (H1):** PayHere Payment Gateway Integration for Sri Lankan Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 6 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PayHere
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-payhere/

### Product Summary
Supported Countries : Sri Lanka

Supported Currencies : Sri Lankan Rupee (LKR)

PayHere is Sri Lanka's leading online payment gateway, purpose-built to help businesses accept payments securely and efficiently through their websites and applications. Designed with a strong focus on the Sri Lankan market, PayHere provides a dependable and locally familiar payment experience for customers paying in LKR. Its straightforward integration with WorkDo Dash makes it the go-to payment solution for businesses looking to streamline their financial operations while keeping every transaction safe and reliable.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PayHere Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the PayHere payment gateway. By entering your API credentials, your system gains the ability to process payments, authenticate transactions, and manage all payment-related operations efficiently. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `payhere-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash2.webp))

### 2.2 Seamless Plan Payments

Simplify your billing process with PayHere Payments electronic invoice generation. Create, send, and manage retainer invoices for advance payments and sales invoices for completed transactions with ease. Ensure secure delivery and provide customers with a hassle-free payment experience.

**Section Visuals:** `payhere-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash3.webp))

### 2.3 Payment Management

On the Company side, PayHere enables businesses to efficiently collect payments for a range of customer billing needs and financial transactions. Whether processing bookings service, managing, or handling other service-related transactions, companies can count on PayHere's secure and locally trusted gateway to keep operations running without disruption. All payments are automatically recorded and updated in real time, giving businesses full visibility and control over their financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `payhere-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 guide visuals highlight a comprehensive 5-field PayHere Settings panel (PayHere Mode, Merchant ID, Merchant Secret, App ID, App Secret) nested under Settings -> System Settings on the Company side, alongside an in-page PayHere checkout popup that keeps customers inside Dash SaaS. Including App ID and App Secret signals readiness for PayHere's Merchant Retrieval/Refund APIs, though the documentation does not yet expose in-app refund triggers or domain-whitelisting status checks.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `payhere-dash-banner.webp` | PayHere | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash-banner.webp) |
| 2 | `feature` | `payhere-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash1.webp) |
| 3 | `feature` | `payhere-dash2.webp` | API Key Settings Page for PayHere Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash2.webp) |
| 4 | `feature` | `payhere-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash3.webp) |
| 5 | `feature` | `payhere-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/payhere-dash/payhere-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| PayHere Gateway Configuration | Admin selects Sandbox/Live mode and saves Merchant ID, Merchant Secret, App ID, and App Secret | Stores five credential parameters under tenant settings and validates mode selection | Confirms activation and displays PayHere payment option across enabled LKR modules |
| Embedded Checkout Launch | Customer clicks Pay with PayHere on an Invoice, Retainer, Booking, LMS, or Spa Gift Card | Computes MD5 hash from merchant_id, order_id, formatted LKR amount, currency, and hashed Merchant Secret | Opens uninterrupted PayHere modal overlay directly inside Dash SaaS |
| Asynchronous IPN Verification | PayHere posts payment notification to notify_url after customer authorizes LKR payment | Validates cryptographic md5sig using Merchant Secret and checks status_code (2=Success, 0=Pending, -2=Failed, -3=ChargedBack) | Transitions invoice/booking to Paid in real time and dispatches electronic receipt |
| Sandbox vs Live Mode Isolation | Admin switches PayHere Mode from Sandbox to Live after completing UAT | Switches outbound PayHere Checkout and OAuth API endpoints from sandbox.payhere.lk to www.payhere.lk | Routes subsequent checkouts to production acquiring with live credentials |
| Domain Whitelist or Hash Rejection | PayHere rejects checkout because merchant domain is not approved in PayHere dashboard or hash mismatches | Captures PayHere client error callback without mutating invoice status | Shows clear checkout error banner guiding admin to verify Merchant Secret and domain approval |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Sara Benali** (2025-09-22) : Support team is patient and professional
- **Sara Benali** (2025-09-22) : Support team is patient and professional


---

## 6. Related Add-Ons Featured on Page

- **MSG91** (`msg91-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/msg91-dash-saas-add-on/)
- **investment-system** (`investment-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/investment-system-dash-saas-add-on/)
- **AI Assistant** (`ai-assistant-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ai-assistant-dash-saas-add-on/)
- **WhatsApp** (`whatsapp-twilio-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/whatsapp-twilio-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce Cryptographic md5sig Validation and Full Status-Code State Machine (`Security & Compliance`)
Explicitly verify PayHere's server-to-server `md5sig` signature on `notify_url` and handle all five status codes (`2` Paid, `0` Pending, `-1` Canceled, `-2` Failed, `-3` Chargedback) so chargebacks automatically flag affected bookings or plans.

### 2. Activate PayHere Retrieval & Refund APIs Using Configured App ID and App Secret (`Architecture & API`)
Admins already supply App ID and App Secret; utilize them to obtain OAuth2 Bearer tokens for in-app Refund execution (`POST /merchant/v1/payment/refund`) and automated order reconciliation (`GET /merchant/v1/payment/search`) when webhooks are missed.

### 3. Enable PayHere Recurring & Preapproval API for Subscriptions and Retainers (`Workflow & Automation`)
Integrate PayHere's Recurring API and Charging API so Super Admin subscription renewals and recurring Company retainers charge automatically in LKR without forcing manual monthly checkouts.

### 4. Add PayHere Approved-Domain Diagnostic and LKR/USD Currency Validator (`UX & UI`)
PayHere strictly rejects checkout requests from unapproved domains. Display the exact callback/domain URL to whitelist in the PayHere Settings card and provide a one-click OAuth credential health check.

### 5. Sri Lankan Tenant Subscription, Training Billing & EPF/Local Accounting Sync (`Master HRMS Integration`)
Embed PayHere into Master HRMS for Sri Lankan enterprises to handle HRIS SaaS subscriptions, employee training/welfare program collections, and LKR settlement reconciliation aligned with local statutory accounting ledgers.
