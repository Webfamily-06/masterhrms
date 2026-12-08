# Esewa — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/esewa-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Esewa – Dash SaaS Add-On
- **Headline (H1):** eSewa Payment Gateway Integration for Nepali Merchants
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 4 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Esewa
- **Add-On Documentation Link:** https://workdo.io/documents/esewa-payment-gateway-in-dash-saas/

### Product Summary
Supported Countries : Nepal

Supported Currencies : Nepalese Rupee (NPR)

eSewa is Nepal's most widely used digital wallet and payment gateway, offering businesses a trusted and secure way to accept online payments from customers across the country. With its strong reputation and massive user base in Nepal, eSewa makes it effortless for customers to complete transactions using their preferred local payment method. Integrating eSewa with WorkDo Dash expands your payment capabilities, strengthens transaction security, and brings greater efficiency to your overall financial operations, all within a single reliable platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for eSewa Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the eSewa payment gateway. By entering your API credentials, your system gains the ability to process payments, verify transactions, and manage all payment-related operations smoothly. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `esewa-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is built for managing platform plan purchases. It allows customers to securely complete a one-time payment to activate or upgrade their chosen subscription plan. All transactions are processed through eSewa and updated in real time for accurate and transparent financial tracking.

**Section Visuals:** `esewa-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash3.webp))

### 2.3 Payment Management

On the Company side, eSewa enables businesses to efficiently collect payments across a variety of customer billing needs and service transactions. Whether bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services, companies can rely on eSewa's secure and locally trusted gateway to handle every transaction with ease. All payments are automatically recorded and reflected in real time, giving businesses complete visibility and control over their financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `esewa-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Based on the 5 product screenshots and 2 documentation visuals, eSewa presents a minimal two-input settings card (Merchant ID and Secret Key) located at Settings -> eSewa Settings (Super Admin) and Settings -> System Settings -> eSewa Settings (Company). Notably, the configuration UI omits an explicit Sandbox (`rc-epay.esewa.com.np`) vs Production (`epay.esewa.com.np`) mode toggle, making safe UAT testing against eSewa's `EPAYTEST` product code ambiguous without manual endpoint adjustments.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `esewa-dash-banner.webp` | Esewa | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash-banner.webp) |
| 2 | `feature` | `esewa-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash1.webp) |
| 3 | `feature` | `esewa-dash2.webp` | API Key Settings Page for eSewa Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash2.webp) |
| 4 | `feature` | `esewa-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash3.webp) |
| 5 | `feature` | `esewa-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/esewa-dash/esewa-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| eSewa Gateway Configuration | Admin inputs eSewa Merchant ID and Secret Key and saves settings | Stores tenant-isolated eSewa credentials and enables eSewa gateway for NPR checkouts | Displays saved confirmation and renders eSewa option across enabled checkout pages |
| Signed Payment Form Dispatch | Customer clicks Pay via eSewa on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates unique transaction_uuid and computes HMAC-SHA256 signature over total_amount, transaction_uuid, and product_code using Secret Key | Submits signed form and redirects customer cleanly to eSewa wallet login portal |
| Wallet Confirmation & Verification | Payer completes eSewa wallet OTP and returns to Dash SaaS success callback | Decodes base64 response, validates HMAC signature with Secret Key, and confirms COMPLETE status with eSewa Transaction Status API | Records eSewa ref_id, marks order Paid, and immediately provisions plan or booking |
| Cancelled Wallet Login or Signature Failure | User clicks Cancel on eSewa portal or callback signature fails cryptographic check | Aborts order fulfillment and logs failed/tampered callback attempt | Redirects customer to Dash SaaS checkout with clear error banner and retry button |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **André Oliveira** (2025-09-21) : Platform is stable and efficient
- **André Oliveira** (2025-09-21) : Platform is stable and efficient


---

## 6. Related Add-Ons Featured on Page

- **Repair Management System** (`repair-management-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/repair-management-system-dash-saas-add-on/)
- **Sports Club & Academy Management** (`sports-club-academy-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sports-club-academy-management-dash-saas-add-on/)
- **MSG91** (`msg91-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/msg91-dash-saas-add-on/)
- **Diagram** (`diagram-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/diagram-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Explicit Sandbox vs Production Mode Toggle for eSewa ePay v2 (`Architecture & API`)
Add a Sandbox/Live selector switching automatically between `rc-epay.esewa.com.np` and `epay.esewa.com.np`, and align labels clearly (`Product Code / Merchant ID` and `HMAC Secret Key`) to match eSewa ePay v2 specifications.

### 2. Mandate Server-Side eSewa Transaction Status Check Beyond Base64 Callback (`Security & Compliance`)
Never trust browser redirect parameters alone. After verifying the HMAC-SHA256 signature on the decoded base64 response, invoke eSewa's server-side `/api/epay/transaction/status/` endpoint checking `product_code`, `total_amount`, and `status === 'COMPLETE'`.

### 3. Enforce Strict UUID Uniqueness & Reconcile Dropped Mobile Wallet Returns (`Workflow & Automation`)
Guarantee globally unique `transaction_uuid` values per retry attempt (eSewa rejects duplicate UUIDs) and run a scheduled status-check job for `AMBIGUOUS` or browser-dropped wallet payments so completed NPR debits never go uncredited.

### 4. Enforce NPR Currency Guard & Itemized Tax/Service Charge Math (`UX & UI`)
Restrict eSewa checkout visibility to NPR workspaces and ensure `amount + tax_amount + product_service_charge + product_delivery_charge === total_amount` strictly to prevent eSewa signature rejections on discounted or taxed bookings.

### 5. Nepali Employee Welfare, Training & Canteen Wallet Collections (`Master HRMS Integration`)
Integrate eSewa ePay v2 into Master HRMS for Nepali employers to collect employee certification/LMS fees, corporate event registrations, and optional cafeteria/welfare settlements directly into NPR accounting ledgers.
