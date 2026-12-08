# Adyen — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/adyen-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Adyen – Dash SaaS Add-On
- **Headline (H1):** Adyen Payment Gateway Integration for Global Enterprises
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Adyen
- **Add-On Documentation Link:** https://workdo.io/documents/adyen-detailed-documentation/

### Product Summary
Supported Currencies: USD, EUR, GBP, JPY, AUD, CAD, INR, AED, and more

Supported Countries: United States, United Kingdom, Germany, Japan, Australia, Canada, India, United Arab Emirates, and more

Unlock the full potential of seamless payment processing by integrating Adyen into your WorkDo Dash platform. Adyen is a globally trusted payment solution that brings speed, security, and scalability together in one powerful gateway. Whether you are managing high-volume transactions or expanding into new markets, Adyen's robust infrastructure simplifies the entire payment journey, from checkout to confirmation, while keeping operations efficient and customers satisfied at every step.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Adyen Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the Adyen payment gateway. By entering your API credentials, your system gains the ability to process payments, authenticate transactions, and manage all financial operations with confidence. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `adyen-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side and is built for handling platform plan purchases. It allows customers to securely complete a one-time payment to activate or upgrade their subscription plan. All transactions are processed through Adyen and updated in real time for accurate and transparent financial tracking.

**Section Visuals:** `adyen-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash3.webp))

### 2.3 Payment Management

On the Company side, Adyen enables efficient payment collection across diverse customer billing scenarios and financial transactions, including bookings, appointments, beauty spa services, LMS course purchases, hotel and room reservations, and similar services. Its scalable and reliable gateway ensures smooth transaction processing, while all payments are recorded and updated in real time, providing complete control and visibility over financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `adyen-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation visuals show a three-field Adyen Settings panel (`Adyen Mode`, `Adyen Prefix`, `Merchant Account`) nested inside System Settings on the Company side. Architectural inspection flags a glaring credential omission in the documented form: Step 4 completely omits `Adyen API Key` (`X-API-Key`), `Client Key` (strictly required by Adyen Web Drop-in), and `Webhook HMAC Key` (required to cryptographically verify Adyen's asynchronous `AUTHORISATION` webhooks)—making production security hardening impossible without expanding the settings form.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `adyen-dash-banner.webp` | Adyen | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash-banner.webp) |
| 2 | `feature` | `adyen-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash1.webp) |
| 3 | `feature` | `adyen-dash2.webp` | API Key Settings Page for Adyen Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash2.webp) |
| 4 | `feature` | `adyen-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash3.webp) |
| 5 | `feature` | `adyen-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/adyen-dash/adyen-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Adyen Account Binding | Admin selects Sandbox/Live Mode and enters Adyen Prefix (Live) and Merchant Account in Adyen Settings | Persists mode-scoped Adyen merchant parameters and switches between checkout-test.adyen.com and {prefix}-checkout-live.adyenpayments.com | Displays saved confirmation and surfaces Adyen across enabled checkout screens |
| Checkout Session Initialization | Customer chooses Adyen on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Constructs Adyen Checkout request with `merchantAccount`, minor-unit currency value, and returnUrl | Mounts Adyen checkout flow presenting cards and regionally eligible alternative payment methods |
| Authorization & Ledger Settlement | Customer authorizes payment and Adyen returns `Authorised` result with unique `pspReference` | Verifies payment outcome, stores `pspReference` idempotently, and reconciles Dash SaaS order status | Marks order Paid, generates confirmation receipt, and activates booking, course, or subscription |
| Refusal or Missing Live Prefix Error | Adyen refuses card (`Refused` / `CVC Declined`) or Live mode lacks required regional Adyen URL Prefix | Logs Adyen refusalCode / endpoint error without unlocking service or plan | Shows clear checkout error banner and alerts admin if Live endpoint prefix is misconfigured |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Luis Fernandez** (2025-10-26) : The interface layout is visually pleasing and makes navigation effortless
- **Luis Fernandez** (2025-10-26) : The interface layout is visually pleasing and makes navigation effortless


---

## 6. Related Add-Ons Featured on Page

- **Fatora** (`fatora-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fatora-dash-saas-add-on/)
- **Elderly Care Management** (`elderly-care-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/elderly-care-management-dash-saas-add-on/)
- **Property Management** (`property-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/property-management-dash-saas-add-on/)
- **Sign-In With Microsoft** (`sign-in-with-microsoft-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-microsoft-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Missing API Key, Client Key & Webhook HMAC Key with [accepted] Processor (`Security & Compliance`)
Expand Adyen Settings immediately to capture encrypted `API Key` (`X-API-Key`), `Client Key` (for Adyen Web Drop-in v5+/v6 PCI SAQ-A), and `Webhook HMAC Key`, verifying HMAC-SHA256 on asynchronous `AUTHORISATION` webhooks and responding with `[accepted]`.

### 2. Adopt Adyen Sessions API (/v71/sessions) & ISO Currency Minor-Unit Table (`Architecture & API`)
Standardize on Adyen Checkout Sessions API (`/v71/sessions`) with an authoritative minor-unit exponent map (`JPY`/`KRW`=0 decimals, `USD`/`EUR`/`GBP`/`AED`=2, `KWD`/`BHD`=3) so multi-currency checkouts never miscalculate amounts by 10x or 100x.

### 3. Enable Adyen Tokenization, Recurring ContAuth & Dispute/Fraud Webhooks (`Workflow & Automation`)
Enable `storePaymentMethodMode` + `shopperInteraction: ContAuth` with Adyen Real-Time Account Updater for uninterrupted SaaS plan renewals, and subscribe to `CHARGEBACK`, `REFUND`, and `NOTIFICATION_OF_FRAUD` webhooks.

### 4. Dynamically Surface Local Methods (iDEAL, Klarna, Bancontact, SEPA, Apple Pay) (`UX & UI`)
Pass customer `countryCode` and `shopperLocale` to Adyen Sessions so Drop-in automatically presents iDEAL (NL), Bancontact (BE), Klarna (EU/US), UPI (IN), and Apple/Google Pay without manual per-country checkout engineering.

### 5. Global Enterprise Legal-Entity Merchant Account Isolation in Master HRMS (`Master HRMS Integration`)
Map Adyen `Merchant Account` codes directly to Master HRMS legal entities so one enterprise Adyen company account handles global HRIS billing, academy fees, and entity-isolated settlement payouts across the US, EU, UK, Japan, India, and UAE.
