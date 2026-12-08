# Yoco — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/yoco-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Yoco – Dash SaaS Add-On
- **Headline (H1):** Yoco Payment Gateway Integration for South African SMEs
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 5 | **Rating:** 5/5 (2 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Yoco
- **Add-On Documentation Link:** https://workdo.io/documents/yoco-add-on-detailed-documentation/

### Product Summary
Supported Currencies: ZAR (South African Rand)

Supported Countries: South Africa

Yoco is a modern and reliable payment gateway built to serve businesses across South Africa. It enables merchants to process payments securely using ZAR currency, supporting both online and in-store transactions through Visa, Mastercard, Apple Pay, and more. With its clean API, transparent pricing, and intuitive dashboard, Yoco gives businesses full control over their payment operations while delivering a fast and secure checkout experience to every customer.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Yoco Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the Yoco payment gateway. Once your credentials are entered, your system can process payments, manage transactions, and interact with Yoco services without interruption. Both Superadmin and Company accounts share this integration setup, with the Superadmin focusing on subscription-based plan payments and the Company managing customer-facing transactions and service payments, ensuring a consistent experience across the platform.

**Section Visuals:** `yoco-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, allowing customers to purchase platform plans through a simple and secure one-time payment. All transactions are processed reliably through Yoco and tracked in real time, ensuring complete accuracy and transparency at every step.

**Section Visuals:** `yoco-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a broad range of business services and customer transactions, including bookings, beauty spa appointments, course purchases, hotel reservations, laundry orders, parking, and events. Companies can accept payments from their customers through Yoco using multiple supported methods, all processed securely with real-time tracking and full transaction visibility.

- Plans
- LMS
- Bookings
- Beauty Spa Management
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `yoco-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product showcase images and 2 guide visuals show a straightforward settings form with an Enable Yoco toggle, Public Key, and Secret Key mirrored across Super Admin and Company Settings. Two notable artifacts appear in the documentation: Step 2's heading erroneously reads 'Configure Razorpay Gateway in (Product Name)' (copy-paste error), and the UI relies on key prefixes (`sk_test_` vs `sk_live_`) without displaying an explicit Sandbox/Live badge or registering Yoco Checkout API webhooks.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `yoco-dash-banner.webp` | Yoco | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash-banner.webp) |
| 2 | `feature` | `yoco-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash1.webp) |
| 3 | `feature` | `yoco-dash2.webp` | API Key Settings Page for Yoco Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash2.webp) |
| 4 | `feature` | `yoco-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash3.webp) |
| 5 | `feature` | `yoco-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yoco-dash/yoco-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Yoco Credential Activation | Admin enables Yoco toggle and submits Public Key and Secret Key under Yoco Settings | Stores tenant-level Yoco keys and registers Yoco across enabled South African checkout modules | Confirms settings save and renders Yoco payment tab for ZAR transactions |
| Checkout Session Creation | Customer clicks Pay with Yoco on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Converts ZAR total to integer cents, attaches success/cancel URLs and metadata, and calls Yoco Checkout API with Bearer Secret Key | Opens Yoco hosted checkout / card & Apple Pay payment interface |
| Payment Authorization & Ledger Sync | Customer completes 3D Secure card or Apple Pay authentication | Validates payment completion via server-side Secret Key verification and reconciles checkout ID | Updates Dash SaaS payment status to Paid in real time and confirms booking, course, or plan upgrade |
| Minimum Amount or 3DS Failure | Transaction amount falls below Yoco R2.00 (200 cents) minimum or 3DS authentication fails | Catches Yoco API 400/declined response and leaves order unpaid | Displays actionable checkout error prompting customer to retry with another card |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (4 extracted of 2)
- **Yasmine Khalil** (2026-04-15) : Maintainable backend architecture simplifies long-term development management
- **Yasmine Khalil** (2026-04-15) : Maintainable backend architecture simplifies long-term development management
- **Gabriela Costa** (2025-11-17) : The overall stability and responsiveness made our daily workflow far more reliable
- **Gabriela Costa** (2025-11-17) : The overall stability and responsiveness made our daily workflow far more reliable


---

## 6. Related Add-Ons Featured on Page

- **Sign-In With Google** (`sign-in-with-google-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-google-dash-saas-add-on/)
- **Restaurant Menu** (`restaurant-menu-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/restaurant-menu-dash-saas-add-on/)
- **Newspaper Distribution Management** (`newspaper-distribution-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/newspaper-distribution-management-dash-saas-add-on/)
- **Repair Management System** (`repair-management-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/repair-management-system-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Auto-Register Yoco Checkout Webhooks & Verify Svix HMAC Signatures (`Security & Compliance`)
Modern Yoco Checkout API (`payments.yoco.com/api/checkouts`) delivers asynchronous `payment.succeeded` webhooks signed via `webhook-id`, `webhook-timestamp`, and `webhook-signature` headers. Auto-register the tenant webhook via `/api/webhooks`, store the returned signing secret encrypted, and verify HMAC signatures on every event.

### 2. Auto-Detect sk_test_ vs sk_live_ Key Mode & Fix Razorpay Copy-Paste Heading (`UX & UI`)
Inspect key prefixes (`pk_test_`/`sk_test_` vs `pk_live_`/`sk_live_`) on input to render an unmistakable Sandbox vs Live status badge, prevent mixing test public keys with live secret keys, and correct the 'Configure Razorpay Gateway' heading.

### 3. Integrate Yoco Refunds API with Idempotency Keys & R2 Minimum Guard (`Workflow & Automation`)
Expose one-click full/partial refunds (`POST /api/checkouts/{id}/refund`) with UUID `Idempotency-Key` headers for Beauty Spa and Booking cancellations, and validate `amount >= 200` cents (R2.00 ZAR) before calling Yoco.

### 4. Align Adapter Fully with Yoco Checkout API v1 (Deprecating Legacy Inline SDK) (`Architecture & API`)
Yoco deprecated its legacy client-side Public Key Inline SDK in favor of server-initiated Checkout API v1 using Bearer Secret Keys. Make Public Key optional for legacy fallback while defaulting new tenants to Checkout API v1 with Apple Pay and Instant EFT support.

### 5. South African SME HRIS Subscription Checkout & Employee Perk Store Billing (`Master HRMS Integration`)
Integrate Yoco Checkout into Master HRMS for South African SMEs to pay monthly HRIS workspace subscriptions in ZAR, collect employee merchandise/training fees via Apple Pay or card, and match 1-2 day bank settlements to accounting journals.
