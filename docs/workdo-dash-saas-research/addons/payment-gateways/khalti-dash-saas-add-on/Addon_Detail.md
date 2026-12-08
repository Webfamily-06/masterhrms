# Khalti — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/khalti-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Khalti – Dash SaaS Add-On
- **Headline (H1):** Khalti Payment Gateway Integration for Nepali Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 6 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Khalti
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-khalti/

### Product Summary
Supported Countries: Nepal

Supported Currencies: NPR (Nepalese Rupee)

Khalti is a leading digital payment gateway designed to help businesses across Nepal accept secure and convenient online payments with ease. It connects merchants to a broad local customer base by supporting a range of payment methods, including E-banking, SCT cards, and locally preferred options. With a straightforward API, real-time transaction processing, and strong security standards, Khalti streamlines the entire payment experience and helps businesses of all sizes manage their financial operations efficiently and reliably.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Khalti Integration

The API Key Settings Page allows you to establish a secure and seamless connection between your platform and the Khalti payment gateway. By entering your credentials here, your system gains the ability to interact with Khalti services for smooth and reliable payment processing across all transaction types. Superadmin and Company accounts use separate integration setups, but both follow a unified integration structure to ensure consistency. The Superadmin focuses on subscription-based plan payments, while the Company manages customer-facing invoices, retainer billing, and other one-time transactions, ensuring a consistent and easy-to-use experience across the platform.

**Section Visuals:** `khalti-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, enabling customers to purchase platform plans through a secure and straightforward one-time payment process. All transactions are processed reliably through Khalti and updated in real time, ensuring complete accuracy and full financial transparency at every stage.

**Section Visuals:** `khalti-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a range of business services and customer transactions, including invoice collections and retainer billing. Companies can accept digital payments from their customers through Khalti using locally trusted and widely used payment methods, all processed securely with real-time tracking and complete transaction visibility.

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `khalti-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation visuals show a focused two-input Khalti Settings form (Public Key and Secret Key) under both Super Admin and Company Settings, plus customer checkout views integrated into Invoices, Retainers, Plans, and service bookings. Because the form exposes both Public Key and Secret Key without a Sandbox/Live toggle, it reflects Khalti's older Web Checkout widget pattern rather than the newer ePayment API v2 (`pidx` lookup) structure, and docs briefly overstate multi-currency support despite the Overview restricting currency to NPR.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `khalti-dash-banner.webp` | Khalti | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash-banner.webp) |
| 2 | `feature` | `khalti-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash1.webp) |
| 3 | `feature` | `khalti-dash2.webp` | API Key Settings Page for Khalti Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash2.webp) |
| 4 | `feature` | `khalti-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash3.webp) |
| 5 | `feature` | `khalti-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/khalti-dash/khalti-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Khalti Key Configuration | Super Admin or Company Admin saves Khalti Public Key and Secret Key | Persists tenant-level keys and registers Khalti across Plan, Invoice, Retainer, and service checkout screens | Displays saved confirmation and activates Khalti payment button for customer checkouts |
| Invoice & Retainer Checkout Initiation | Client clicks Pay via Khalti on a Dash SaaS Invoice, Retainer, Booking, or Beauty Spa Gift Card | Converts NPR amount to paisa units, attaches order/invoice metadata, and initializes Khalti checkout flow | Opens Khalti payment portal displaying Khalti Wallet, E-banking, and SCT card tabs |
| Server-Side Payment Verification | Customer completes Khalti OTP/MPIN authorization and returns to Dash SaaS callback | Backend verifies transaction token/pidx and exact NPR amount against Khalti API using Secret Key | Marks Invoice or Retainer as Paid (or partially paid), logs transaction ID, and issues payment receipt |
| Plan Upgrade Fulfillment | Company Admin pays platform subscription via Super Admin Khalti gateway | Verifies Khalti settlement and updates company subscription package and expiry timestamp | Activates upgraded plan features immediately and records receipt in Plan Order history |
| Verification Mismatch or Cancelled Wallet Auth | Payer cancels OTP or verification lookup returns non-Completed status or mismatched paisa amount | Rejects fulfillment and logs discrepancy alert for fraud review | Displays transaction-unverified error while keeping invoice/retainer balance open |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Jacek Lewandowski** (2025-10-04) : The interface is clean and easy to understand
- **Jacek Lewandowski** (2025-10-04) : The interface is clean and easy to understand


---

## 6. Related Add-Ons Featured on Page

- **Sign-In With Google** (`sign-in-with-google-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-google-dash-saas-add-on/)
- **Childcare Management** (`childcare-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/childcare-management-dash-saas-add-on/)
- **toyyibPay** (`toyyib-pay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/toyyib-pay-dash-saas-add-on/)
- **Fix Equipment** (`fix-equipment-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fix-equipment-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Migrate from Legacy Public/Secret Widget to Khalti ePayment API v2 (pidx) (`Architecture & API`)
Khalti deprecated its legacy Public-Key Web Checkout in favor of ePayment API v2 (`/api/v2/epayment/initiate/` and `/api/v2/epayment/lookup/`). Upgrade the adapter to support API v2 with a dedicated Sandbox (`a.khalti.com`) vs Production (`khalti.com`) switch.

### 2. Enforce Strict Paisa Integer Conversion and Server Lookup Validation (`Security & Compliance`)
Always multiply NPR amounts by 100 into integer paisa, verify `status === 'Completed'` AND `total_amount === expectedPaisa` via server-side `/epayment/lookup/`, and reject any callback relying solely on query-string parameters.

### 3. Add Scheduled Re-Query Job for Abandoned Mobile Wallet Redirects (`Workflow & Automation`)
Nepali mobile users frequently close the browser after approving payment inside the Khalti app. Poll pending `pidx` records for 30 minutes via background worker so paid Invoices and Retainers auto-reconcile without manual finance tickets.

### 4. Support Partial Retainer/Invoice Payments & Khalti Fee Transparency (`UX & UI`)
Allow customers paying large Dash SaaS Invoices or Retainers via Khalti to make split installment payments within Nepal Rastra Bank (NRB) per-transaction wallet limits and clearly display applicable NPR transaction caps at checkout.

### 5. Nepali Employee Training Billing, Advance Recovery & IRD Ledger Integration (`Master HRMS Integration`)
Integrate Khalti ePayment v2 into Master HRMS for Nepali employers to collect LMS exam/certification fees, reconcile employee salary-advance repayments, and emit Nepal IRD-compliant VAT receipts linked to the HRMS accounting ledger.
