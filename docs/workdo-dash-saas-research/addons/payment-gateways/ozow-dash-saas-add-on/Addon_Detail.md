# Ozow — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/ozow-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Ozow – Dash SaaS Add-On
- **Headline (H1):** Ozow Instant EFT Payment Integration for South Africa
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 8 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Ozow
- **Add-On Documentation Link:** https://workdo.io/documents/ozow-payment-gateway-in-dash-saas/

### Product Summary
Supported Countries : South Africa

Supported Currencies : Zuid-Afrikaanse Rand (ZAR)

Introducing the Ozow Payment Gateway integration to transform your payment processing experience. It enables fast, secure, and convenient online payments for your customers, making every transaction smooth and reliable. Simplifying the checkout process enhances the overall purchasing journey and reduces friction for users. This seamless solution helps maximize your business’s revenue potential while improving customer satisfaction.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Ozow Integration

The API Key Settings Page for Ozow Integration allows you to securely connect your application or website with the Ozow payment gateway. By configuring your API keys on this page, you enable your platform to interact with Ozow services, providing seamless payment processing and transaction management. Both Superadmin and Company accounts can utilize this integration, though each has a specific focus. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `ozow-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash2.webp))

### 2.2 Seamless Plan Payments

Ozow Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel&Room Management
- More+

**Section Visuals:** `ozow-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Ozow using globally supported methods such as credit cards, debit cards, e-wallets, and bank transfers, all processed securely with real-time tracking and complete transaction transparency.

**Section Visuals:** `ozow-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Across the 5 product screenshots and 2 documentation images, Ozow is configured via a compact form under Payment Settings (nested inside System Settings on the Company side) containing inputs for Site Key, Private Key, and API Key plus an activation toggle. Checkout screens present Ozow alongside other regional gateways as a clean ZAR payment selection tab leading into the bank-selection EFT flow. Notably, WorkDo's documentation text reflects template drift—mentioning 'debit cards' and erroneously citing 'businesses in Bahrain'—signaling a need for clearer South African Instant EFT visual cues and bank-logo trust badges in the UI.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `ozow-dash-banner.webp` | Ozow | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash-banner.webp) |
| 2 | `feature` | `ozow-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash1.webp) |
| 3 | `feature` | `ozow-dash2.webp` | API Key Settings Page for Ozow Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash2.webp) |
| 4 | `feature` | `ozow-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash3.webp) |
| 5 | `feature` | `ozow-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/ozow-dash/ozow-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Ozow Gateway Setup | Admin submits Site Key, Private Key, and API Key in Ozow Settings | Stores credentials under the active tenant scope and marks Ozow active in the payment gateway registry | Shows confirmation toast and renders the Ozow checkout option for ZAR-configured modules |
| Instant EFT Payload Signing | Customer clicks Pay with Ozow on a Plan, Booking, LMS, or Beauty Spa Gift Card checkout | Assembles TransactionReference, BankReference, ZAR Amount, SiteCode, and Private Key to compute Ozow SHA-512 HashCheck | Launches Ozow bank-selection payment flow without breaking the customer session |
| Bank Transfer Confirmation | Ozow receives instant clearing confirmation from the payer's South African bank | Verifies inbound NotifyUrl signature and queries Ozow transaction status API using API Key | Marks transaction Complete, updates Dash SaaS reconciliation reports, and unlocks the booking, course, or subscription |
| EFT Cancellation or Bank Timeout | Customer aborts bank OTP verification or bank session expires | Receives Cancelled/PendingInvestigation status and leaves invoice/booking unpaid | Redirects customer back with clear status banner and option to re-initiate Instant EFT |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Nadine Al-Sabah** (2025-09-13) : Helpful guides for each addon
- **Nadine Al-Sabah** (2025-09-13) : Helpful guides for each addon


---

## 6. Related Add-Ons Featured on Page

- **CoinGate** (`coingate-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/coingate-dash-saas-add-on/)
- **WordPress (WooCommerce)** (`wordpress-woocommerce-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/wordpress-woocommerce-dash-saas-add-on/)
- **Sign-In With Facebook** (`sign-in-with-facebook-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-facebook-dash-saas-add-on/)
- **audit-inspection** (`audit-inspection-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/audit-inspection-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce Cryptographic SHA-512 HashCheck Verification on NotifyUrl (`Security & Compliance`)
Validate every inbound Ozow NotifyUrl webhook by recomputing the lowercase SHA-512 HashCheck using the stored Private Key and cross-checking TransactionId via Ozow's GetTransaction API (using the API Key) before marking any SaaS plan or booking Paid.

### 2. Add Explicit IsTest Sandbox Flag and BankReference Sanitizer (`Architecture & API`)
Ozow settings currently omit a Sandbox/IsTest toggle. Add an explicit IsTest boolean flag and enforce Ozow's strict 20-character alphanumeric BankReference sanitization rule so South African bank statements display clean, traceable invoice numbers.

### 3. Support Ozow Automated Refunds API and PendingInvestigation Polling (`Workflow & Automation`)
Instant EFT cannot be reversed like a card authorization; integrate Ozow's Refund API for cancelled Beauty Spa appointments or LMS drops, and run a scheduled poller for PendingInvestigation transactions caused by intermittent South African banking outages.

### 4. Add ZAR-Only Currency Guard and South African Bank Trust Indicators (`UX & UI`)
Hide or disable Ozow automatically when workspace currency is not ZAR (preventing gateway rejection at checkout), display major South African bank icons (FNB, Standard Bank, Absa, Nedbank, Capitec), and correct misleading Bahrain/debit-card help text.

### 5. South African Benefit Copay, Training & SARS-Ready ZAR Reconciliation (`Master HRMS Integration`)
Connect Ozow Instant EFT in Master HRMS to collect South African tenant HRIS subscriptions, employee training/upskilling copays, or company-store charges in ZAR with automated bank-reference matching into SARS-ready accounting journals.
