# MyFatoorah — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/myfatoorah-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** MyFatoorah – Dash SaaS Add-On
- **Headline (H1):** MyFatoorah Payment Gateway Integration for Gulf Markets
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 16 | **Rating:** 5/5 (2 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=MyFatoorah
- **Add-On Documentation Link:** https://workdo.io/documents/myfatoorah-payment-gateway-in-dash-saas/

### Product Summary
Supported Countries: Kuwait, Saudi Arabia, Bahrain, Emirates, Qatar, Egypt, Oman, Jordan, India

Supported Currencies: KWD, SAR, BHD, AED, QAR, EGP, OMR, JOD, INR

Enhance your platform with the MyFatoorah Payment Add-On for secure and flexible transactions. Accept payments via cards, Apple Pay, Google Pay, Benefit, KNET, QPay, STC Pay, and more. Enjoy a seamless checkout experience with instant confirmations, fully integrated into your platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for MyFatoorah Integration

The API Key Settings Page allows you to securely connect your platform with the MyFatoorah payment gateway. By entering your merchant credentials, your system can communicate directly with MyFatoorah to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `myfatoorah-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time MyFatoorah to buy a platform plan. All transactions are securely processed through MyFatoorah and are tracked in real time.

**Section Visuals:** `myfatoorah-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through MyFatoorah using multiple payment modes including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `myfatoorah-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Documented across 5 product screenshots and 2 doc images, MyFatoorah Settings properly includes Mode (Sandbox/Live), MyFatoorah API Key, and a Country selector—crucial because MyFatoorah enforces separate regional API endpoints per GCC/MENA country. Missing from the form are a Webhook Secret Key input and InitiatePayment method-picker preferences.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `myfatoorah-dash-banner.webp` | MyFatoorah | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash-banner.webp) |
| 2 | `feature` | `myfatoorah-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash1.webp) |
| 3 | `feature` | `myfatoorah-dash2.webp` | API Key Settings Page for MyFatoorah Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash2.webp) |
| 4 | `feature` | `myfatoorah-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash3.webp) |
| 5 | `feature` | `myfatoorah-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/myfatoorah-dash/myfatoorah-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Country-Routed Gateway Setup | Admin selects Sandbox/Live mode, enters MyFatoorah API Key, chooses Country (KW/SA/AE/QA/EG/BH/OM/JO/IN), and clicks Save | Maps Country selection to regional MyFatoorah API v2 base URL (e.g., api-sa.myfatoorah.com for KSA, api-qa for Qatar) and stores Bearer token | Confirms settings saved and activates MyFatoorah across configured checkout modules |
| Multi-Method Checkout Creation | Customer chooses MyFatoorah on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Invokes MyFatoorah /v2/SendPayment or /v2/ExecutePayment with DisplayCurrencyIso, InvoiceValue, CallBackUrl, and ErrorUrl | Redirects buyer to MyFatoorah hosted checkout displaying country-appropriate KNET, STC Pay, Benefit, QPay, Apple Pay, Google Pay, and cards |
| Payment Status Reconciliation | MyFatoorah redirects buyer back with paymentId query parameter | Queries POST /v2/GetPaymentStatus with KeyType='PaymentId' to confirm InvoiceStatus === 'Paid' and verify amount | Updates Dash SaaS ledger, upgrades tenant plan or confirms booking/Gift Card, and records MyFatoorah InvoiceId |
| ErrorUrl Redirect / Gateway Decline | KNET/STC Pay/card authorization fails and MyFatoorah routes buyer to ErrorUrl | Queries GetPaymentStatus to log exact TransactionError reason without activating service | Displays localized decline banner and allows customer to switch to another Gulf payment method |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (4 extracted of 2)
- **Ivana Horvat** (2025-09-18) : Documentation helped our team
- **Ivana Horvat** (2025-09-18) : Documentation helped our team
- **petershaar** (2025-01-20) : _Rating only_
- **petershaar** (2025-01-20) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Shopify Sync** (`shopify-sync-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/shopify-sync-dash-saas-add-on/)
- **CinetPay** (`cinetpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/cinetpay-dash-saas-add-on/)
- **Freight Management System** (`freight-management-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/freight-management-system-dash-saas-add-on/)
- **Security Guard Management** (`security-guard-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/security-guard-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Implement MyFatoorah Webhook V2 Signature Validation (MyFatoorah-Signature) (`Security & Compliance`)
Add a Webhook Secret Key field in MyFatoorah Settings and verify the HMAC-SHA256 MyFatoorah-Signature header on TransactionsStatusChanged webhooks so mobile STC Pay, Apple Pay, and KNET payments reconcile reliably even on dropped redirects.

### 2. Render Native Method Selector via InitiatePayment & Embedded Apple/Google Pay (`UX & UI`)
Call /v2/InitiatePayment during Dash SaaS checkout rendering to display native KNET, mada, STC Pay, Benefit, QPay, and Apple Pay logos directly on the Dash invoice/booking screen instead of a single generic MyFatoorah radio button.

### 3. Add MyFatoorah MakeRefund API & Multi-Vendor SupplierCode Splitting (`Architecture & API`)
Integrate /v2/MakeRefund for instant Booking/Spa/LMS refunds (respecting KNET refund constraints) and expose SupplierCode mapping for multi-branch Gulf franchises using MyFatoorah Multi-Vendor settlements.

### 4. Support MyFatoorah Recurring Payments for GCC SaaS Plan Renewals (`Workflow & Automation`)
Enable MyFatoorah's RecurringModel (Monthly/Yearly) and card tokenization so Super Admins can automate recurring SAR/AED/KWD tenant plan billing.

### 5. Reconcile Multi-Country GCC Receipts with Country-Specific VAT & Treasury (`Master HRMS Integration`)
In Master HRMS multi-subsidiary Gulf organizations, route MyFatoorah settlement reports per Country cluster into entity-specific VAT ledgers (15% KSA ZATCA, 5% UAE/Oman, 10% Bahrain, 0% Kuwait).
