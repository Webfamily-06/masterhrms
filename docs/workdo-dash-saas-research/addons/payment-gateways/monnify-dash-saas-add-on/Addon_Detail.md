# Monnify — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/monnify-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Monnify – Dash SaaS Add-On
- **Headline (H1):** Monnify Payment Gateway Integration for Nigerian Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Monnify
- **Add-On Documentation Link:** https://workdo.io/documents/dash-saas-monnify-payment-gateway/

### Product Summary
Supported Countries : Nigeria and Ghana.

Supported Currencies : NGN (Nigerian Naira)

Monnify is a dependable and feature-rich payment gateway built for businesses across Nigeria and Ghana. It enables merchants to accept payments through multiple channels, including bank transfers, debit cards, and USSD, making it one of the most versatile payment solutions in the region. With unique virtual account generation, real-time transaction tracking, and a developer-friendly API, Monnify helps businesses automate their payment workflows and deliver a smooth, secure experience to every customer.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Monnify Integration

The API Key Settings Page allows you to establish a secure and reliable connection between your platform and the Monnify payment gateway. Once your credentials are configured, your system can seamlessly process payments, manage transactions, and maintain consistent communication with Monnify services. Both Superadmin and Company accounts share this integration setup, with the Superadmin focusing on subscription-based plan payments and the Company handling customer-facing transactions and service payments.

**Section Visuals:** `monnify-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, enabling customers to purchase platform plans through a straightforward one-time payment. All transactions are securely processed via Monnify and updated in real time, ensuring full visibility and accurate record-keeping at every stage.

**Section Visuals:** `monnify-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to handle payments across a variety of business services and customer interactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Monnify using bank transfers, cards, and USSD, all processed securely with real-time transaction tracking.

- LMS
- Bookings
- Beauty Spa Management
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `monnify-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation visuals show a four-control Monnify Settings card (Enable toggle, Sandbox/Live Mode, API Key, Secret Key) mirrored across Super Admin and Company Settings. Critically, a direct audit of the guide uncovers an inconsistency between Step 1 (which explicitly instructs admins to copy API Key, Secret Key, AND Contract Code from app.monnify.com) and Step 5 (which omits the Contract Code input from the settings form list)—even though Monnify's `init-transaction` API strictly mandates `contractCode`—and GHS is absent from Supported Currencies despite Ghana being listed.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `monnify-dash-banner.webp` | Monnify | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash-banner.webp) |
| 2 | `feature` | `monnify-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash1.webp) |
| 3 | `feature` | `monnify-dash2.webp` | API Key Settings Page for Monnify Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash2.webp) |
| 4 | `feature` | `monnify-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash3.webp) |
| 5 | `feature` | `monnify-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/monnify-dash/monnify-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Monnify Credential Setup | Admin toggles Enable Monnify, selects Sandbox/Live mode, and saves API Key and Secret Key | Stores mode-aware Monnify credentials and targets sandbox.monnify.com or api.monnify.com endpoints | Displays saved notification and exposes Monnify across enabled NGN module checkouts |
| Transaction Initialization | Customer clicks Pay via Monnify on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Requests Bearer JWT via `/api/v1/auth/login` and calls `/api/v1/merchant/transactions/init-transaction` with NGN amount and payment methods | Opens Monnify checkout modal presenting a unique bank transfer account number, USSD string, and card entry |
| Instant Bank Transfer Confirmation | Payer transfers NGN from their Nigerian bank app to the generated dynamic virtual account | Monnify matches NIP transfer in real time, fires confirmation callback/webhook, and Dash SaaS verifies `/api/v2/transactions/{ref}` | Marks invoice/booking Paid immediately and dispatches confirmation receipt without manual review |
| Dynamic Account Expiry or Missing Contract Code | Transfer window expires unpaid or transaction initialization fails because Contract Code was omitted | Records expired/API error state without activating booking or plan upgrade | Shows clear error message allowing payer to generate a fresh virtual account or alert admin |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Zainab Al-Harthy** (2025-09-17) : Each feature works exactly as expected
- **Zainab Al-Harthy** (2025-09-17) : Each feature works exactly as expected


---

## 6. Related Add-Ons Featured on Page

- **Google Sheet** (`google-sheet-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/google-sheet-dash-saas-add-on/)
- **asset-borrow-and-rent** (`asset-borrow-rent-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/asset-borrow-rent-dash-saas-add-on/)
- **click-send** (`click-send-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/click-send-dash-saas-add-on/)
- **Pesapal** (`pesapal-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/pesapal-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Expose Mandatory Contract Code Field & Support Ghana (GHS) Settlement (`Architecture & API`)
Add the missing `Contract Code` input explicitly into Step 5 of Monnify Settings (required by Monnify's `/init-transaction` and reserved-account endpoints), validate it on save, and add `GHS` currency support to match the documented Ghana market coverage.

### 2. Verify monnify-signature HMAC-SHA512 Webhooks & Re-Query Transaction v2 API (`Security & Compliance`)
Compute HMAC-SHA512 over the raw webhook JSON body using the Monnify Secret Key to validate the `monnify-signature` header on `SUCCESSFUL_TRANSACTION` events, then cross-check exact `amountPaid` via `GET /api/v2/transactions/{encodedRef}` to defend against underpaid bank transfers.

### 3. Issue Persistent Monnify Reserved Virtual Accounts per Company Tenant (`Workflow & Automation`)
Leverage Monnify's Reserved Accounts API (`/api/v2/bank-transfer/reserved-accounts`) to assign each Company tenant a permanent dedicated NUBAN account number so SaaS plan renewals and recurring retainers settle automatically whenever the company wires NGN.

### 4. Display Bank Transfer Countdown, One-Click Account Copy & USSD Dial Links (`UX & UI`)
Surface a live dynamic-account expiry timer, copy-to-clipboard NUBAN button, and tappable `tel:*...#` USSD bank strings directly in checkout to maximize conversion on Nigerian mobile devices.

### 5. Dedicated Employee Virtual Accounts for Loan/Co-op Recovery & Nigerian HRIS Billing (`Master HRMS Integration`)
Embed Monnify into Master HRMS for Nigerian enterprises to assign dedicated Monnify NUBAN accounts to employees for automated staff-loan/cooperative repayments and to collect tenant HRIS subscriptions with zero-touch NGN bank reconciliation.
