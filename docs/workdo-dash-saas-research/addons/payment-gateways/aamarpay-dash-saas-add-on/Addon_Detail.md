# aamarPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/aamarpay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** aamarPay – Dash SaaS Add-On
- **Headline (H1):** aamarPay Payment Gateway Integration for BDT Billing
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 12 | **Rating:** 5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Aamarpay
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-aamarpay/

### Product Summary
Supported Country: Bangladesh

Supported Currencies : Bangladeshi Taka (BDT)

aamarPay is a trusted Bangladeshi payment gateway that enables secure and convenient online transactions for businesses of all sizes. With its integration into the WorkDo Dash platform, users can now seamlessly handle both subscription-based and transactional payments within the system. Whether you are managing a business, educational platform, or hotel service, aamarPay ensures fast, reliable, and local currency payment processing tailored for the Bangladeshi market.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for aamarPay Integration

The API Key Settings Page allows you to securely connect your platform with the aamarPay payment gateway. By entering your merchant credentials, your system can communicate directly with aamarPay to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `aamarpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through aamarPay and are tracked in real time.

**Section Visuals:** `aamarpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through aamarPay using multiple payment modes, including credit cards, debit cards, bank transfers, and digital wallets. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `aamarpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product images and 2 doc screenshots, aamarPay Settings cleanly exposes Aamarpay Mode (Sandbox/Live), Store ID, and Signature Key. Documentation contains a mild geographic copy-paste error stating 'popular local payment methods in Southeast Asia' instead of South Asia/Bangladesh (bKash, Nagad, Rocket, DBBL NexusPay).

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `aamarpay-dash-banner.webp` | aamarPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash-banner.webp) |
| 2 | `feature` | `aamarpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash1.webp) |
| 3 | `feature` | `aamarpay-dash2.webp` | API Key Settings Page for aamarPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash2.webp) |
| 4 | `feature` | `aamarpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash3.webp) |
| 5 | `feature` | `aamarpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/aamarpay-dash/aamarpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| aamarPay Credential Configuration | Admin selects Sandbox or Live mode, enters Store ID and Signature Key, and clicks Save | Stores store_id and signature_key scoped to Super Admin or Company tenant and routes to sandbox.aamarpay.com or secure.aamarpay.com | Displays saved confirmation and adds aamarPay to BDT checkout screens |
| Checkout Session Initialization | Customer chooses aamarPay on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Posts JSON payload (store_id, signature_key, tran_id, amount, currency='BDT', customer info, success/fail/cancel URLs) to aamarPay jsonpost.php | Redirects buyer to aamarPay payment_url displaying Bangladeshi MFS wallets (bKash, Nagad, Rocket, Upay) and cards |
| Transaction Verification | Customer completes bKash/Nagad/card payment and aamarPay posts back to success_url | Queries aamarPay /api/v1/trxcheck/request.php with request_id, store_id, and signature_key to verify pay_status === 'Successful' and amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or confirms booking/Gift Card, and logs pg_txnid |
| Failed or Cancelled MFS Payment | Customer cancels bKash PIN prompt or card OTP fails and aamarPay routes to fail_url/cancel_url | Records gateway reason code without activating entitlements | Displays failure/cancellation notice with option to re-initiate payment |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **shktradeasia** (2024-04-04) : _Rating only_
- **shktradeasia** (2024-04-04) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **AI Assistant** (`ai-assistant-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ai-assistant-dash-saas-add-on/)
- **Pharmacy Management** (`pharmacy-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/pharmacy-management-dash-saas-add-on/)
- **Garden Management** (`garden-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/garden-management-dash-saas-add-on/)
- **SWOT Analysis Model** (`swot-analysis-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/swot-analysis-model-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Mandate Server-Side trxcheck Verification & IPN Listener Against POST Spoofing (`Security & Compliance`)
aamarPay sends transaction results via browser form POST to success_url, which can be forged if trusted directly; enforce mandatory server-side verification against `/api/v1/trxcheck/request.php` comparing `amount_original` and `currency` plus an asynchronous IPN handler.

### 2. Surface Bangladeshi MFS Badges (bKash, Nagad, Rocket) & Validate Mandatory Phone Fields (`UX & UI`)
aamarPay rejects checkout requests missing valid Bangladeshi customer phone/address fields; validate customer phone formatting prior to calling jsonpost.php, highlight bKash/Nagad/Rocket/NexusPay badges, and fix the 'Southeast Asia' doc copy.

### 3. Enforce Unique tran_id Retries & Capture Gateway Charge Deductions (`Architecture & API`)
Ensure every retry generates a fresh unique tran_id (preventing duplicate transaction ID errors in aamarPay) and persist `store_amount` vs. `amount` so Bangladeshi accounting tracks net settlement after MFS/card MDR fees.

### 4. Add Scheduled Reconciliation for Interrupted bKash/Nagad Callbacks (`Workflow & Automation`)
Poll `/api/v1/trxcheck/request.php` automatically for pending orders older than 5 minutes so customers who completed bKash OTP on poor mobile networks still receive automated LMS or booking confirmation.

### 5. Reconcile BDT Collections with Bangladeshi NBR VAT (Mushak) & Payroll Ledgers (`Master HRMS Integration`)
In Master HRMS for Bangladeshi enterprises, link verified aamarPay BDT transaction IDs and net bank settlements into Mushak-6.3 VAT invoices and BDT payroll cash-flow projections.
