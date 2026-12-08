# Paiement Pro — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/paiement-pro-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Paiement Pro – Dash SaaS Add-On
- **Headline (H1):** Paiement Pro Payment Gateway Integration for West Africa
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 6 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PaiementPro
- **Add-On Documentation Link:** https://workdo.io/documents/paiement-pro-integration-in-dash-saas/

### Product Summary
Supported Currencies: USD, EUR, GBP, CAD, AUD, CHF, JPY, NZD, SGD, HKD.

Supported Countries: United States, United Kingdom, Canada, Australia, Germany, France, Spain, Italy, Netherlands, Switzerland

Paiement PRO is a payment gateway integration that lets businesses securely handle transactions and recurring payments. With API key setup, Superadmins manage subscription plans while Companies process customer payments for services like bookings, courses, and reservations, all with support for multiple currencies and payment methods. It ensures a smooth, reliable, and flexible payment experience for both businesses and their customers.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Paiement PRO Integration

The API Key Settings Page for Paiement PRO Integration allows you to securely connect your application or website with the Paiement PRO payment gateway. By configuring your API keys on this page, you enable your platform to interact with Paiement PRO services, providing seamless payment processing and transaction management. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `paiement-pro-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash2.webp))

### 2.2 Seamless Plan Payments

Paiement PRO Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

**Section Visuals:** `paiement-pro-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Paiement PRO, which supports multiple payment methods, allowing customers to choose the most convenient way to pay.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel&Room Management
- More+

**Section Visuals:** `paiement-pro-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation visuals show an ultra-minimal configuration form containing only a Merchant ID field and enable toggle under Settings -> Paiement PRO Settings, paired with standard hosted checkout handoff screens. A major documentation discrepancy stands out: while the SEO heading correctly identifies Paiement Pro as a West African gateway, the Overview text mistakenly lists Western countries (US, UK, Germany, Switzerland) and currencies (USD, EUR, GBP, JPY, etc.) while omitting XOF—indicating the UI also lacks regional currency and channel-selection controls.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `paiement-pro-dash-banner.webp` | Paiement Pro | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash-banner.webp) |
| 2 | `feature` | `paiement-pro-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash1.webp) |
| 3 | `feature` | `paiement-pro-dash2.webp` | API Key Settings Page for Paiement PRO Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash2.webp) |
| 4 | `feature` | `paiement-pro-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash3.webp) |
| 5 | `feature` | `paiement-pro-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paiement-pro-dash/paiement-pro-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Merchant ID Configuration | Admin inputs Paiement Pro Merchant ID and clicks Save in Payment Settings | Persists Merchant ID for the active Super Admin or Company tenant and activates gateway visibility | Displays confirmation alert and adds Paiement Pro tab to checkout modals |
| Session Initialization | Customer clicks Pay via Paiement Pro on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Paiement Pro initTransact service with merchantId, amount, referenceNumber, returnURL, and notificationURL | Receives sessionid and redirects customer to Paiement Pro hosted payment page |
| Payment Channel Completion | Customer completes Mobile Money OTP or card payment and Paiement Pro calls notificationURL | Parses responsecode and referenceNumber, reconciles order amount, and updates payment status | Marks order Paid, unlocks subscription or booking, and displays confirmation on returnURL |
| Failed Session or Declined Transfer | Paiement Pro returns non-zero responsecode or session initialization fails due to invalid Merchant ID | Logs error response without activating plan or booking reservation | Redirects user back to Dash SaaS with retry prompt and failure toast |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Marco Ferraro** (2025-09-13) : Frequent updates make it even better
- **Marco Ferraro** (2025-09-13) : Frequent updates make it even better


---

## 6. Related Add-Ons Featured on Page

- **n8n** (`n8n-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/n8n-dash-saas-add-on/)
- **Parking Management** (`parking-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/parking-management-dash-saas-add-on/)
- **Visitor Management** (`visitor-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/visitor-management-dash-saas-add-on/)
- **Telesign SMS** (`telesign-sms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/telesign-sms-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Cryptographic Hashcode Verification and Server-Side Status Inquiry (`Security & Compliance`)
Relying solely on a public Merchant ID leaves `notificationURL` callbacks vulnerable to forged payment confirmations. Require Paiement Pro's `hashcode` / signature verification and perform a server-side transaction verification query before marking any order Paid.

### 2. Correct XOF Currency Matrix and Expose Channel Selector (OMCI/MOMO/FLOOZ/CARD) (`Architecture & API`)
Align the gateway metadata with Paiement Pro's actual West African footprint by natively supporting XOF (CFA Franc, zero decimals) and allowing admins or payers to pre-select Paiement Pro channels (`OMCIV2`, `MOMOCI`, `FLOOZ`, `WAVECI`, `CARD`).

### 3. Add Sandbox vs Production Endpoint Toggle and Timeout Reconciliation (`Workflow & Automation`)
Add an explicit Sandbox/Production mode switch (preventing test transactions from hitting live merchant accounts) and run a scheduled reconciliation sweep for abandoned Mobile Money sessions where the user closed the browser before returning.

### 4. Display Explicit Francophone/English Mobile Money Instructions at Checkout (`UX & UI`)
Present clear localized instructions (French/English) with USSD dial codes and telecom provider logos before redirecting to Paiement Pro so West African payers experience fewer OTP timeouts.

### 5. Ivory Coast & UEMOA Subsidiary Billing and Employee Service Collections (`Master HRMS Integration`)
Integrate Paiement Pro into Master HRMS for Ivory Coast and West African HR entities to handle tenant HRIS billing, employee training/certification payments via Orange/MTN/Wave Mobile Money, and automatic XOF accounting journal posting.
