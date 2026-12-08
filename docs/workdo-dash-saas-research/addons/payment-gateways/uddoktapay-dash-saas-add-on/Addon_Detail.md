# UddoktaPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/uddoktapay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** UddoktaPay – Dash SaaS Add-On
- **Headline (H1):** UddoktaPay Payment Gateway Integration for bKash Payments
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=UddoktaPay
- **Add-On Documentation Link:** https://workdo.io/documents/uddoktapay-payement-gateway-in-dash-saas/

### Product Summary
Supported Countries: United States, European Union Countries, United Kingdom, Australia, Canada, Bangladesh, India, and more

Supported Currencies: BDT, USD, INR, GBP, EUR, AUD, CAD, and more

Integrate UddoktaPay Payment Gateway effortlessly with Dash SaaS to provide secure, fast, and reliable transactions for your customers. Designed to support businesses across multiple regions and currencies, UddoktaPay simplifies the entire payment experience, from bookings and services to subscription management. With its robust security infrastructure, real-time transaction tracking, and support for popular payment channels including mobile banking and online payments, UddoktaPay empowers businesses to handle their financial operations with confidence and ease, all within a single unified platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for UddoktaPay Integration

The API Key Settings Page enables you to establish a secure connection between your platform and the UddoktaPay payment gateway. By entering your API credentials, your system gains the ability to process payments, handle transaction verification, and manage financial operations reliably. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `uddoktapay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is designed for managing platform plan purchases. It allows customers to complete a secure one-time payment to activate or upgrade their subscription plan. Every transaction is processed through UddoktaPay and reflected in real time for accurate and transparent record-keeping.

**Section Visuals:** `uddoktapay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash3.webp))

### 2.3 Payment Management

On the Company side, UddoktaPay facilitates efficient collection of payments for various business operations and customer billing needs. Companies can seamlessly accept payments for bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services through UddoktaPay's secure gateway. All transactions are tracked and updated in real time, providing businesses with complete visibility over their financial activity at all times.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `uddoktapay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation visuals show a compact two-input settings card (`UddoktaPay URL` and `UddoktaPay API Key`) housed under Settings -> System Settings -> UddoktaPay Settings on the Company side. Because UddoktaPay is deployed per merchant domain (e.g., `pay.merchant.com`), accepting a custom URL is necessary—but the UI currently lacks a Sandbox toggle (`sandbox.uddoktapay.com`), URL/SSRF validation, and an API connectivity test button.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `uddoktapay-dash-banner.webp` | UddoktaPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash-banner.webp) |
| 2 | `feature` | `uddoktapay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash1.webp) |
| 3 | `feature` | `uddoktapay-dash2.webp` | API Key Settings Page for UddoktaPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash2.webp) |
| 4 | `feature` | `uddoktapay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash3.webp) |
| 5 | `feature` | `uddoktapay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/uddoktapay-dash/uddoktapay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| UddoktaPay Endpoint & Key Save | Admin enters custom UddoktaPay URL and UddoktaPay API Key and saves settings | Stores tenant-specific base URL and API Key and enables UddoktaPay in checkout routing | Displays saved confirmation and adds UddoktaPay payment option to enabled modules |
| Checkout V2 Redirect Creation | Customer clicks Pay via UddoktaPay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST {uddoktapay_url}/api/checkout-v2` with `RT-UDDOKTAPAY-API-KEY` header, metadata, webhook_url, and redirect_url | Receives `payment_url` and redirects payer cleanly to merchant's UddoktaPay bKash/MFS screen |
| Webhook & Verify-Payment Confirmation | Customer finishes bKash/Nagad payment and UddoktaPay sends webhook or redirects with `invoice_id` | Validates `RT-UDDOKTAPAY-API-KEY` header and calls `POST {uddoktapay_url}/api/verify-payment` to confirm `status === 'COMPLETED'` | Records sender number, payment method, and TrxID, transitions order to Paid, and fulfills booking or plan |
| Pending Manual MFS Queue or Unreachable Host | UddoktaPay returns `PENDING` for manual MFS review or merchant's custom UddoktaPay URL fails TLS/DNS | Retains order in Pending state without granting immediate plan or course access | Displays pending-verification message to customer and logs connectivity warning for admin |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Zahra Al-Fares** (2025-09-17) : Addons help us automate daily work
- **Zahra Al-Fares** (2025-09-17) : Addons help us automate daily work


---

## 6. Related Add-Ons Featured on Page

- **Repair Management System** (`repair-management-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/repair-management-system-dash-saas-add-on/)
- **Vehicle Inspection Management** (`vehicle-inspection-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vehicle-inspection-management-dash-saas-add-on/)
- **Rental Management** (`rental-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/rental-management-dash-saas-add-on/)
- **Parking Management** (`parking-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/parking-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce HTTPS SSRF Guards on Custom UddoktaPay URL & Authenticate Webhook Header (`Security & Compliance`)
Validate that tenant-entered `UddoktaPay URL` resolves only to public HTTPS endpoints (blocking localhost/169.254.169.254 internal metadata SSRF vectors), and strictly verify the inbound `RT-UDDOKTAPAY-API-KEY` header via constant-time comparison before processing webhooks.

### 2. Support Explicit Checkout V2 Pending vs Completed State & Sandbox Toggle (`Architecture & API`)
Add a Sandbox (`sandbox.uddoktapay.com`) vs Live mode toggle and distinguish UddoktaPay `PENDING` (manual MFS verification in queue) from `COMPLETED` so bookings/courses unlock automatically only when verified by `/api/verify-payment`.

### 3. Add Configurable BDT Exchange Rate Snapshot for USD-Priced Dash Workspaces (`Workflow & Automation`)
Many Bangladeshi SaaS businesses price plans in USD while collecting BDT through UddoktaPay bKash/Nagad. Provide an automatic or admin-configured USD-to-BDT conversion rate snapshot persisted on every payment record for accurate reconciliation.

### 4. Add One-Click 'Test UddoktaPay Endpoint' & Display Sender MFS TrxID on Receipts (`UX & UI`)
Add a connection validator button in UddoktaPay Settings that pings `/api/checkout-v2` syntax and store the verified bKash/Nagad `transaction_id` and masked `sender_number` directly on Dash SaaS customer receipts.

### 5. Bangladeshi SaaS HRIS Plan Billing & bKash/Nagad Employee Training Collections (`Master HRMS Integration`)
Integrate UddoktaPay into Master HRMS for Bangladeshi SMEs to automate HRIS subscription collections, employee assessment/training payments via bKash/Nagad, and BDT accounting reconciliation with full TrxID audit trails.
