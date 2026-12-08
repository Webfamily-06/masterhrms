# Paynow — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/paynow-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Paynow – Dash SaaS Add-On
- **Headline (H1):** Paynow Payment Gateway Integration for Zimbabwean Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Paynow
- **Add-On Documentation Link:** https://workdo.io/documents/paynow-payment-gateway-integration-in-dash-saas/

### Product Summary
Supported Countries : Zimbabwe

Supported Currencies: Zimbabwean Dollar (ZWL), United States Dollar (USD)

Unlock fast, secure, and localized payment processing with Paynow, a leading gateway solution in Zimbabwe. Designed for effortless integration across web and mobile platforms, Paynow supports multiple payment methods including mobile money (EcoCash, OneMoney), Visa, Mastercard, and Zimswitch. With its developer-friendly API and robust transaction tracking, Paynow empowers businesses to streamline checkout experiences while ensuring secure and compliant transactions at every step.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Paynow Integration

The API Key Settings Page enables you to establish a secure connection between your platform and the Paynow payment gateway. By entering your credentials here, your system gains the ability to process payments, verify transaction statuses, and handle payment operations reliably. This unified setup applies across both Superadmin and Company accounts, ensuring a consistent and secure payment handling experience throughout the platform.

**Section Visuals:** `paynow-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side to facilitate plan purchases. It allows customers to complete a one-time payment to acquire a platform plan of their choice. Every transaction is securely handled through Paynow and monitored in real time for complete transparency and reliability.

**Section Visuals:** `paynow-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for a wide range of business services and customer transactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can confidently accept payments from their customers through Paynow using multiple supported methods such as mobile money, Visa, Mastercard, and Zimswitch. All transactions are processed securely and tracked in real time.

- LMS
- Bookings
- Beauty Spa Management
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `paynow-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 guide visuals show a well-structured four-control Paynow Settings panel (Enable toggle, Sandbox/Live Mode dropdown, Integration ID, Integration Key) under both Super Admin and Company Settings. Minor copy-editing artifacts appear in the docs ('SSupported Currency' and truncated 'allowing From' sentence), and while the form captures a single Integration ID/Key pair, Zimbabwean merchants actually receive separate Paynow Integration IDs for USD versus local-currency settlement accounts.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `paynow-dash-banner.webp` | Paynow | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash-banner.webp) |
| 2 | `feature` | `paynow-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash1.webp) |
| 3 | `feature` | `paynow-dash2.webp` | API Key Settings Page for Paynow Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash2.webp) |
| 4 | `feature` | `paynow-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash3.webp) |
| 5 | `feature` | `paynow-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paynow-dash/paynow-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Paynow Gateway Configuration | Admin enables Paynow toggle, picks Sandbox/Live mode, and saves Integration ID and Integration Key | Stores mode-aware Paynow credentials under tenant configuration and enables Paynow checkout routing | Confirms settings save and surfaces Paynow across all enabled Zimbabwean modules |
| Transaction Initiation & URL Generation | Customer clicks Pay via Paynow on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Computes uppercase SHA-512 hash over form fields + Integration Key and posts to `/interface/initiatetransaction` | Receives `browserurl` and `pollurl`, persisting `pollurl` and redirecting customer to Paynow checkout |
| Result Callback & Poll Verification | Customer completes EcoCash/OneMoney/Zimswitch payment and Paynow posts to `resulturl` | Validates SHA-512 hash on callback payload (or polls `pollurl`), verifies `status === 'Paid'`, and records Paynow reference | Updates Dash SaaS ledger automatically and activates booking, hotel reservation, or subscription plan |
| Mobile Network Drop or Declined Push | EcoCash/OneMoney USSD session times out or user cancels on Paynow portal | Poll status returns `Cancelled` or `Failed`; order remains unpaid | Shows clear decline toast on return URL allowing customer to retry mobile money or card |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Khalid Al-Zayani** (2025-09-23) : Très bon support technique merci
- **Khalid Al-Zayani** (2025-09-23) : Très bon support technique merci


---

## 6. Related Add-Ons Featured on Page

- **McKinsey 7-S Model** (`mckinsey-7-s-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/mckinsey-7-s-model-dash-saas-add-on/)
- **Tattoo Studio Management** (`tattoo-studio-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/tattoo-studio-management-dash-saas-add-on/)
- **AI Document** (`ai-document-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ai-document-dash-saas-add-on/)
- **Grant Management** (`grant-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/grant-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Support Separate Dual-Currency Integration IDs (USD vs ZWG/ZiG) per Tenant (`Architecture & API`)
Paynow Zimbabwe issues distinct Integration ID/Key pairs per settlement currency, and Zimbabwe replaced ZWL with Zimbabwe Gold (`ZWG`/ZiG) in 2024. Allow configuring both a USD Integration ID/Key and a ZWG Integration ID/Key routed automatically by invoice currency.

### 2. Add Paynow Express Checkout (Remote Mobile STK Push) for EcoCash & OneMoney (`UX & UI`)
Implement Paynow's `/interface/remotetransaction` Express Checkout endpoint so customers can enter their EcoCash or OneMoney phone number directly inside Dash SaaS and approve an instant USSD push without leaving the page.

### 3. Enforce Uppercase SHA-512 Hash Validation & Persistent pollurl Reconciliation (`Security & Compliance`)
Verify Paynow's SHA-512 signature on every `resulturl` POST and run a resilient background worker polling stored `pollurl` endpoints for 15 minutes to catch delayed EcoCash/Zimswitch settlements cleanly.

### 4. Enforce Paynow Sandbox Test-Email Rules & Add Pre-Flight Credential Test (`Workflow & Automation`)
Paynow Sandbox mode requires `authemail` to match the merchant's registered developer email or returns cryptic initiation errors. Auto-inject the configured test email in Sandbox mode and provide a one-click sandbox initiation test in settings.

### 5. Zimbabwean Dual-Currency HRIS Billing & RBZ-Aligned Financial Ledger Sync (`Master HRMS Integration`)
Integrate Paynow into Master HRMS for Zimbabwean organizations managing dual-currency USD/ZWG operations so HRIS subscriptions, employee training fees, and EcoCash/OneMoney collections post cleanly to currency-segregated ledgers.
