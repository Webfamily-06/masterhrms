# Cashfree — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-cashfree/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Cashfree – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept online payments securely with Cashfree in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-cashfree/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Cashfree |
| **Documented Sections** | 15 |
| **Documentation Word Count** | 738 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Workspace, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Cashfree Add-On, sign in to the Cashfree Merchant Dashboard (API & Webhooks -> API Keys) to obtain their App ID and Secret Key, and configure Cashfree Mode (Sandbox or Production), App ID, and Secret Key under Settings -> Cashfree Settings (Super Admin) or Settings -> System Settings -> Cashfree Settings (Company Workspace). When a user selects Cashfree for a plan, booking, invoice, retainer, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Cashfree to create a secure payment link/order, redirects the customer to Cashfree's hosted page (UPI/BHIM/cards/EMI/Pay Later), verifies transaction completion via Cashfree APIs, and unlocks the plan or service automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Cashfree Add-On"] --> B["Configure Sandbox/Production Mode, App ID & Secret Key per Workspace"]
  B --> C["User Selects Cashfree on Plan, Invoice, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Cashfree Payment Link / Order Session"]
  D --> E["Redirect Customer to Cashfree Hosted Page UPI/BHIM/Card/EMI/BNPL"]
  E --> F{"Cashfree Order Status API Confirmed PAID?"}
  F -->|"PAID"| G["Update Workspace Ledger & Confirm Plan, Booking, or Gift Card"]
  F -->|"ACTIVE / EXPIRED / FAILED"| H["Keep Order Pending & Prompt Customer Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Workspace Credential Setup | Super Admin or Company Admin selects Sandbox/Production mode, enters Cashfree App ID and Secret Key, and saves | Stores x-client-id and x-client-secret scoped to global or Company Workspace settings and maps sandbox/prod API URLs | Displays saved confirmation and activates Cashfree across eligible modules in that workspace |
| Payment Link Initialization | Customer clicks Pay with Cashfree on a Plan, Booking, LMS course, or Beauty Spa Gift Card | Calls Cashfree PG API (with x-api-version header) to generate a hosted payment link/session in INR or enabled currency | Redirects buyer to Cashfree hosted payment screen showcasing UPI QR/Intent (PhonePe, Paytm, BHIM), cards, net banking, and Pay Later |
| Server-Side Order Verification | Customer completes UPI/card authorization and returns to Dash SaaS callback URL | Queries Cashfree Get Order / Get Payment Link Status endpoint verifying order_status === 'PAID' and amount equality | Marks order Paid, upgrades tenant plan or confirms booking/Gift Card, and records Cashfree cf_payment_id |
| Abandoned Link or Failed UPI Collect | Customer exits Cashfree hosted page or UPI bank rejects debit | Detects FAILED or ACTIVE/EXPIRED state and blocks entitlement activation | Displays payment unsuccessful message with option to retry payment |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Cashfree is a powerful and reliable payment gateway integrated into WorkDo Dash, enabling businesses to accept secure online payments across multiple modules such as subscriptions, invoices, retainers, bookings, LMS, hospitality, and more. This documentation follows the latest WorkDo Dash payment flow architecture, covering supported regions, benefits, access steps, configuration, and complete module-wise usage.

Supported Countries:India, United States, Eurozone Countries, United Kingdom, Canada, Australia, More+

Supported Currencies:INR (Indian Rupee), USD (US Dollar), EUR (Euro), GBP (British Pound), AUD (Australian Dollar), CAD (Canadian Dollar), More+

> [!NOTE]
> Note: INR is the default currency for Cashfree. International currencies depend on merchant account activation.

### Benefits of Cashfree Payment Gateway

- Seamless Payment Processing Accepts a wide range of payment methods, including credit/debit cards, UPI, net banking, wallets, Pay Later, and EMI options—ensuring smooth checkout experiences.
- Multi-Currency & International Payments Supports global transactions, making Cashfree ideal for businesses serving both Indian and international customers.
- Localized Indian Payment Methods Integrated support for UPI, Paytm, PhonePe, BHIM, and other popular Indian payment options improves conversion rates.
- Fast & Developer-Friendly Integration Robust APIs and hosted payment pages allow quick and secure integration with minimal development effort.
- Full Integration with Billing & Business Modules Cashfree is seamlessly integrated with multiple WorkDo Dash modules such as Plan, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management, allowing all payments to be processed through a single, centralized system. This ensures consistent, secure, and efficient transaction handling across the platform.

### How to Access the Cashfree Add-On

1. Visit the https://workdo.io/ and browse the Dash SaaS Add-Ons section.
2. Locate the Cashfree Add-On from the available payment gateways.
3. Purchase and activate the Add-On for your WorkDo Dash account.
4. Once activated, Cashfree becomes available in payment settings.

> [!NOTE]
> Note: Cashfree is a paid Add-On and is available only after purchase and activation.

### How Cashfree Works in WorkDo Dash

Cashfree integrates into WorkDo Dash using a secure payment link–based flow:

1. User selects Cashfree as the payment method.
2. The system initializes payment and creates a secure payment link.
3. Customer is redirected to Cashfree’s hosted payment page.
4. Cashfree processes the transaction securely.
5. System verifies the payment using Cashfree APIs.
6. Upon successful verification, the related module action is completed automatically.

This ensures fast, secure, and reliable payment processing across all supported modules.

### Super Admin Settings

(Plan Purchase by the Company)

Super Admin settings control the global availability of Cashfree for company plan purchases.

- Log in as Super Admin.
- Navigate to Settings → Cashfree Settings.
- Configure the following:
- Save the settings.

#### Usage Scope (Super Admin)

- Enables Cashfree for company subscription plan purchases.
- Controls gateway availability across the platform.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company-level settings enable module-wise and workspace-wise payment processing.

- Log in to the Company Dashboard.
- Navigate to Settings → System Settings → Cashfree Settings.
- Enter the following credentials:
- Save the settings.

These credentials are used for all company-side payments such as invoices, retainers, and service bookings.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Event Management
- Parking Slot Bookings
- Hotel & Room Management (Holidayz)
- More+

### How to Generate the API Key?


#### 1. Generate API Key:

- Visit Cashfree and sign up for a merchant account.
- Log in to your Cashfree Dashboard.
- Go to API & Webhooks > API Keys.
- You will get your App ID and Secret Key.

#### 2. Configure Cashfree Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up Cashfree Gateway:

- Scroll down the page until you find the Cashfree Gateway option.
- Click on the Cashfree Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Cashfree Mode (Sandbox or Production).
- Cashfree App ID.
- Cashfree Secret Key.

- **UI Screenshot:** `cashfree-dash1.webp` — cashfree ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cashfree-dash/cashfree-dash1.webp))

- **UI Screenshot:** `cashfree-dash2.webp` — cashfree ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cashfree-dash/cashfree-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Cashfree Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Cashfree Payment Integration, its benefits, and the integration process. By integrating Cashfree, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Cashfree Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Cashfree Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 documentation screenshots, Cashfree's configuration panel clearly exposes Sandbox/Production mode selection, Cashfree App ID, and Cashfree Secret Key with explicit Super Admin vs. Workspace-wise Company Settings guidance. It omits an explicit x-api-version pinning display, webhook signature validation setup, and Cashfree JS Drop-in toggle.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `cashfree-dash1.webp` | cashfree | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cashfree-dash/cashfree-dash1.webp) |
| 2 | 5. Enter Required Details: | `cashfree-dash2.webp` | cashfree | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cashfree-dash/cashfree-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 July 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Cashfree Updated
- **v2.0** (Jul 25th 2023) [Added]: Payment Gateway Add-on : Cashfree Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Cashfree Webhook HMAC-SHA256 Validation (x-webhook-signature + x-webhook-timestamp)

Implement Cashfree Payment Gateway webhook handlers verifying base64 HMAC-SHA256 of `timestamp + rawBody` using the Secret Key plus timestamp replay protection so dropped UPI callbacks auto-reconcile securely.

### 6.2 [Architecture & API] Pin Modern Cashfree PG API Version & Upgrade to Seamless SDK / Payment Session ID

Migrate from legacy payment-link redirects to Cashfree PG v2023-08-01+ Orders (`payment_session_id`) with Cashfree JS SDK modal checkout, supporting instant UPI Intent on mobile browsers and structured Refunds API calls.

### 6.3 [Workflow & Automation] Enable Cashfree Subscriptions (UPI AutoPay / eNACH) & Easy Split

Integrate Cashfree Subscriptions API for recurring SaaS tenant plans and Cashfree Easy Split to automatically settle multi-branch spa/hotel commissions to vendor accounts.

### 6.4 [UX & UI] Surface Instant Refunds & UTR Bank Settlement Status in Dash Billing

Display Cashfree's bank_reference (UTR) and instant-refund status directly inside Dash SaaS order details so Indian finance teams resolve customer UPI inquiries in seconds.

### 6.5 [Master HRMS Integration] Integrate Cashfree Payouts & Verification Suite for Indian Onboarding & Payroll

In Master HRMS, pair Cashfree collections with Cashfree Bank Account Verification (penny-drop), PAN/Aadhaar KYC checks during employee onboarding, and Cashfree Payouts for automated IMPS/NEFT/UPI salary disbursements.
