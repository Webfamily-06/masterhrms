# Instamojo — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/instamojo-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Instamojo – Dash SaaS Add-On
- **Headline (H1):** Instamojo Payment Gateway Integration for Small Sellers
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 4 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Instamojo
- **Add-On Documentation Link:** https://workdo.io/documents/instamojo-payment-gateway-detailed-documentation/

### Product Summary
Supported Currencies: INR

Supported Country: India

Instamojo is a widely trusted payment gateway built specifically for Indian businesses, offering a straightforward and reliable way to collect payments online. It supports a variety of popular payment methods, including credit cards, debit cards, UPI, net banking, and digital wallets, making transactions convenient for every customer. With its simple setup and secure infrastructure, Instamojo helps businesses of all sizes manage payments efficiently within its platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Instamojo Integration

The API Key Settings Page enables you to establish a secure connection between your platform and the Instamojo payment gateway. By entering your API credentials, your system gains the ability to process payments, handle transaction verification, and manage financial operations reliably. This single configuration applies across both Superadmin and Company accounts — where Superadmin focuses on plan-level payments and Company accounts handle customer-facing transactions — ensuring a unified and consistent payment experience throughout the platform.

**Section Visuals:** `instamojo-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is designed for managing plan purchases. It enables customers to complete one-time payments to activate or upgrade a platform plan. Every transaction is securely handled through Instamojo and updated in real time for accurate tracking.

**Section Visuals:** `instamojo-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash3.webp))

### 2.3 Payment Management

On the Company side, Instamojo facilitates the smooth collection of payments for a wide range of business operations and customer transactions. Whether it's bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services, companies can accept payments securely using multiple modes, including cards, UPI, net banking, and digital wallets. All transactions are recorded and tracked in real time for complete financial visibility.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `instamojo-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product gallery screenshots and 2 documentation visuals, Instamojo's settings panel features a clean two-input OAuth form (`Instamojo Client ID` and `Instamojo Client Secret`) identical across Super Admin and Company Settings. However, the UI omits two essential production fields: an explicit Sandbox (`test.instamojo.com`) vs Live (`api.instamojo.com`) mode selector and Instamojo's Private Salt field needed to authenticate webhook `mac` HMAC-SHA1 signatures.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `instamojo-dash-banner.webp` | Instamojo | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash-banner.webp) |
| 2 | `feature` | `instamojo-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash1.webp) |
| 3 | `feature` | `instamojo-dash2.webp` | API Key Settings Page for Instamojo Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash2.webp) |
| 4 | `feature` | `instamojo-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash3.webp) |
| 5 | `feature` | `instamojo-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/instamojo-dash/instamojo-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Instamojo OAuth Credential Setup | Admin enters Instamojo Client ID and Client Secret and clicks Save | Persists OAuth2 client credentials in tenant settings and activates Instamojo checkout option | Displays saved toast and exposes Instamojo tab across enabled INR modules |
| Payment Request Link Generation | Customer clicks Pay with Instamojo on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Authenticates via `POST /oauth2/token/` (client_credentials) and creates INR payment request with buyer name, email, phone, and redirect_url | Redirects customer to Instamojo hosted UPI/card/net-banking checkout link |
| Payment Verification & Fulfillment | Customer completes UPI/card payment and returns with `payment_id` and `payment_status=Credit` | Queries Instamojo `/v2/payments/{payment_id}/` server-side to verify `status === true` and exact INR amount | Logs payment transaction in Dash SaaS, marks order Paid, and activates subscription or booking |
| Minimum Amount or OAuth Error | Order is below Instamojo's INR 9 minimum or Client Secret fails OAuth token issuance | Catches HTTP 400/401 from Instamojo API without altering order status | Displays clear payment error alert to user and logs diagnostic detail for admin |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Aisha Al-Fulan** (2025-10-03) : Interface is clean simple and professional
- **Aisha Al-Fulan** (2025-10-03) : Interface is clean simple and professional


---

## 6. Related Add-Ons Featured on Page

- **Vehicle Booking Management** (`vehicle-booking-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vehicle-booking-management-dash-saas-add-on/)
- **Recurring Invoice/Bill** (`recurring-invoice-bill-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/recurring-invoice-bill-dash-saas-add-on/)
- **Tour & Travel Management** (`tour-travel-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/tour-travel-management-dash-saas-add-on/)
- **Radiology Management** (`radiology-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/radiology-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Sandbox/Live Toggle and Private Salt Webhook MAC Verification (`Security & Compliance`)
Introduce an explicit Sandbox (`test.instamojo.com`) vs Production (`api.instamojo.com`) mode switch and a Private Salt input so inbound Instamojo webhooks can be verified via HMAC-SHA1 `mac` signature before crediting any order.

### 2. Cache OAuth2 Access Tokens with Proactive Expiry Refresh (`Architecture & API`)
Instead of requesting a fresh OAuth2 token on every single checkout click (adding latency and risking rate limits), cache the Instamojo Bearer token per tenant in Redis/database cache until 60 seconds prior to `expires_in`.

### 3. Expose In-App Instamojo Refund API & Repeated-Payment Prevention Flags (`Workflow & Automation`)
Always pass `allow_repeated_payments: false` when generating payment requests to stop customers from accidentally paying an invoice twice, and integrate `POST /v2/payments/{id}/refund/` directly into Dash SaaS booking/event cancellation flows.

### 4. Enforce INR Minimum Validation (INR 9+) and Mobile Phone Formatting (`UX & UI`)
Validate that checkout totals meet Instamojo's INR 9 minimum and sanitize Indian 10-digit mobile numbers (`+91`) before API submission so SMS/UPI payment requests never fail with schema validation errors.

### 5. Indian SMB HRIS Subscription Links & Candidate/Training Fee Collection (`Master HRMS Integration`)
Connect Instamojo into Master HRMS for Indian startups and SMBs to send shareable INR payment links for HRIS workspace plans, external academy courses, or assessment fees with automatic GST receipt logging.
