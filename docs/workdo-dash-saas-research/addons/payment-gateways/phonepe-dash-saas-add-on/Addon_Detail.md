# PhonePe — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/phonepe-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** PhonePe – Dash SaaS Add-On
- **Headline (H1):** PhonePe UPI Payment Gateway Integration for Merchants
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 13 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PhonePe
- **Add-On Documentation Link:** https://workdo.io/documents/phonepe-integration-in-dash-saas/

### Product Summary
Supported Countries : India, United Arab Emirates, Singapore, Sri Lanka

Supported Currencies : INR, AED, SGD, LKR

With PhonePe Integration, you can also gain access to detailed transaction tracking and reporting tools. Monitor payment statuses in real time, access payment histories, and generate comprehensive financial reports directly from your dashboard. This helps in maintaining accurate records, identifying payment issues promptly, and improving overall financial transparency for both Superadmin and Company users.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PhonePe Integration

The API Key Settings Page allows you to securely connect your platform with the PhonePe payment gateway. By entering your merchant credentials, your system can communicate directly with PhonePe to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `phonepe-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through PhonePe and are tracked in real time.

**Section Visuals:** `phonepe-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through PhonePe using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `phonepe-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 doc images, PhonePe Settings presents Mode (Sandbox/Live), Client ID, and Client Secret fields. Notably, there is an internal documentation contradiction: Step 1 instructs merchants to collect Merchant ID (MID), Salt Key, and API endpoint URLs (PhonePe PG v1), whereas Step 4's form asks for Client ID and Client Secret (PhonePe PG v2 OAuth)—an artifact of PhonePe's 2024–2025 API v2 migration that omits Client Version and Webhook Username/Password.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `phonepe-dash-banner.webp` | PhonePe | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash-banner.webp) |
| 2 | `feature` | `phonepe-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash1.webp) |
| 3 | `feature` | `phonepe-dash2.webp` | API Key Settings Page for PhonePe Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash2.webp) |
| 4 | `feature` | `phonepe-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash3.webp) |
| 5 | `feature` | `phonepe-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/phonepe-dash/phonepe-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| PhonePe Credential Configuration | Admin selects Sandbox or Live mode, inputs Client ID and Client Secret, and clicks Save | Stores PhonePe OAuth credentials and binds Sandbox (api-preprod.phonepe.com) or Production endpoints | Displays saved confirmation and activates PhonePe on eligible checkout screens |
| UPI / Checkout Session Creation | Customer chooses PhonePe on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Converts amount to paise (x100), requests PhonePe OAuth bearer token (v2) or signed payload, and generates checkout redirect/iframe URL | Launches PhonePe Standard Checkout displaying UPI QR, UPI app intent, PhonePe Wallet, cards, and net banking |
| Status Reconciliation & Confirmation | Customer approves UPI PIN in PhonePe/GPay/Paytm and browser returns to callback URL | Calls PhonePe Order Status API with merchantOrderId to confirm COMPLETED status and verify exact paise amount | Marks transaction Paid, activates subscription plan or confirms booking/Gift Card, and populates payment history report |
| UPI Timeout / Pending Bank Response | NPCI UPI switch delays confirmation or customer rejects UPI collect request | Receives PENDING or FAILED state and withholds service activation until terminal status is verified | Displays pending/failed banner instructing buyer to check status or retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Hussain Al-Mutlaq** (2025-09-29) : Highly recommend WorkDo for professional tools
- **Hussain Al-Mutlaq** (2025-09-29) : Highly recommend WorkDo for professional tools


---

## 6. Related Add-Ons Featured on Page

- **Procurement** (`procurement-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/procurement-dash-saas-add-on/)
- **Fedapay** (`fedapay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fedapay-dash-saas-add-on/)
- **Asana Project Management** (`asana-project-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/asana-project-management-dash-saas-add-on/)
- **Requests** (`requests-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/requests-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Resolve PhonePe PG v1 vs. v2 Credential Mismatch & Add Client Version Field (`Architecture & API`)
PhonePe PG v2 OAuth strictly requires `client_id`, `client_secret`, AND `client_version` to mint bearer tokens; add the missing Client Version input, reconcile Step 1 documentation away from deprecated MID/Salt Key instructions, and cache OAuth tokens until expiry.

### 2. Implement PhonePe v2 S2S Callback SHA-256 Authorization Verification (`Security & Compliance`)
Add Webhook Username and Password fields in PhonePe Settings and validate the `Authorization: SHA256(username:password)` header on PhonePe server-to-server callbacks to reconcile delayed NPCI UPI transactions safely.

### 3. Add Scheduled Reconciliation Poller for UPI PENDING Transactions & Refund API (`Workflow & Automation`)
Follow PhonePe's mandated reconciliation schedule (polling Order Status API at 20s, 30s, 60s, and 5m intervals for PENDING UPI payments) and wire PhonePe's v2 Refund API for Beauty Spa/Booking cancellations.

### 4. Embed PhonePe PayPage iFrame Modal & Clarify UPI International Corridors (`UX & UI`)
Use PhonePe's PayPage JS iFrame (`window.PhonePeCheckout.transact`) to keep users inside Dash SaaS as promised by the 'Convenience' doc claim, and add clear UPI International eligibility notices for AED/SGD/LKR.

### 5. Auto-Tag UPI Merchant UTRs & Support PhonePe UPI AutoPay for HRMS SaaS Billing (`Master HRMS Integration`)
In Master HRMS, persist PhonePe transactionId and NPCI UTR numbers into GST accounting journals and enable PhonePe Recurring/AutoPay mandates for automated monthly HR SaaS plan renewals.
