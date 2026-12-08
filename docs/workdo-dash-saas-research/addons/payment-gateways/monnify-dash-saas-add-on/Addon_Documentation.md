# Monnify — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/dash-saas-monnify-payment-gateway/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Monnify – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Monnify integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/dash-saas-monnify-payment-gateway/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Monnify |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 678 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Contract, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register at the Monnify Admin Portal (app.monnify.com) to retrieve their API Key, Secret Key, and Contract Code, then configure Enable Monnify, Monnify Mode (Sandbox/Live), API Key, and Secret Key under Super Admin Settings -> Monnify Settings or Company Login -> Settings -> Monnify Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS authenticates via Monnify Basic Auth to obtain a Bearer token, initializes an NGN payment session, and displays Monnify's checkout options (dynamic bank transfer account, card, or USSD). When the transfer clears, Monnify sends an instant notification updating Dash SaaS payment status and activating the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Monnify Mode, API Key, Secret Key, and Contract Code"] --> B["Exchange Basic Auth for Monnify Bearer Token"]
  B --> C["Initialize NGN Transaction via Monnify API"]
  C --> D["Customer Pays via Dynamic Virtual Account, USSD, or Card"]
  D --> E["Monnify Fires Transaction Webhook and Callback"]
  E --> F{"Verify monnify-signature and PAID Status?"}
  F -->|"PAID"| G["Confirm Plan, LMS, Booking, or Spa Gift Card"]
  F -->|"EXPIRED or FAILED"| H["Retain Unpaid Order and Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Monnify Credential Setup | Admin toggles Enable Monnify, selects Sandbox/Live mode, and saves API Key and Secret Key | Stores mode-aware Monnify credentials and targets sandbox.monnify.com or api.monnify.com endpoints | Displays saved notification and exposes Monnify across enabled NGN module checkouts |
| Transaction Initialization | Customer clicks Pay via Monnify on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Requests Bearer JWT via `/api/v1/auth/login` and calls `/api/v1/merchant/transactions/init-transaction` with NGN amount and payment methods | Opens Monnify checkout modal presenting a unique bank transfer account number, USSD string, and card entry |
| Instant Bank Transfer Confirmation | Payer transfers NGN from their Nigerian bank app to the generated dynamic virtual account | Monnify matches NIP transfer in real time, fires confirmation callback/webhook, and Dash SaaS verifies `/api/v2/transactions/{ref}` | Marks invoice/booking Paid immediately and dispatches confirmation receipt without manual review |
| Dynamic Account Expiry or Missing Contract Code | Transfer window expires unpaid or transaction initialization fails because Contract Code was omitted | Records expired/API error state without activating booking or plan upgrade | Shows clear error message allowing payer to generate a fresh virtual account or alert admin |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Nigeria and Ghana.

Supported Currencies: Nigerian Naira (NGN)

### Benefits of Monnify Payment Gateway


#### Effortless Checkout Experience

Monnify provides seamlessly integrated with multiple WorkDo Dash modules such as Plan, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management, allowing customers with a quick and intuitive payment process, allowing them to complete transactions without friction or unnecessary steps, resulting in a more satisfying overall experience.

#### Wider Payment Accessibility

By supporting bank transfers, card payments, and USSD, Monnify caters to a broad audience across Nigeria and Ghana, ensuring no customer is left without a convenient payment option.

#### Real-Time Transaction Notifications

Every payment triggers an instant update, keeping businesses informed about transaction statuses without the need for manual verification, making order management faster and more efficient.

#### Robust Security Standards

Monnify employs strong security protocols to safeguard every transaction, significantly reducing the risk of fraud and giving both merchants and customers greater confidence during payment.

#### Higher Conversion Rates

A seamless and familiar payment flow reduces drop-offs at checkout, encouraging more customers to complete their purchases and improving overall business revenue.

### How To Access Monnify Add-On?

- Visit the WorkDo Dash website:Go to https://www.workdo.io/ to access the WorkDo Dash platform.
- Navigate to Dash SaaS Add-Ons:Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
- Discover Monnify Add-On:Browse the list of available Add-Ons and find the “Monnify Payment Gateway.”
- Activate the Add-On:Click the “Activate” button next to the Monnify Add-On to enable it for your WorkDo Dash account.

Once activated, Monnify becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Monnify API keys for plan payments
- Enable or disable Monnify as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Monnify Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Monnify for receiving payments from customers across multiple modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

#### Configuration Path:

Company Login → Settings → Monnify Settings

#### Company-Level Capabilities:

- Configure Monnify API keys
- Enable Monnify for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Monnify API Keys?

To integrate Monnify into your (Product Name), follow the steps below:

#### 1. Generate API Keys

Visit the Monnify Admin Portal: https://app.monnify.com/ Log in or create a Monnify account and retrieve your credentials.

You will receive:

- API Key – Used for client-side integration
- Secret Key – Used for server-side payment verification
- Contract Code – Used to identify your merchant account

#### Configure Monnify Gateway in (Product Name)


##### 2. Login to Admin Panel

Log in to your (Product Name) account using administrator credentials.

##### 3. Access Monnify Settings

Navigate to the Settings section and select Monnify Settings.

##### 4. Open Monnify Gateway Settings

Scroll down to find the Monnify Payment Gateway option and click to configure it.

##### 5. Enter Required Details

Provide the following details carefully:

- Enable Monnify – Toggle to activate the gateway
- Monnify Mode – Select Sandbox or Live mode
- API Key – Enter your Monnify API Key
- Secret Key – Enter your Monnify Secret Key
- Contract Code – Enter your Monnify Contract Code

- **UI Screenshot:** `monnify-dash1.webp` — Monnify Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/monnify-dash/monnify-dash1.webp))

- **UI Screenshot:** `monnify-dash2.webp` — Monnify Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/monnify-dash/monnify-dash2.webp))

##### 6. Save Settings

Click Save to apply the configuration. Monnify will now be active across all enabled modules.

This documentation provides a complete overview of the Monnify Payment Gateway integration, covering its key benefits and step-by-step setup process. By integrating Monnify, businesses operating in Nigeria and Ghana can offer customers a secure, flexible, and locally familiar payment experience while keeping their financial workflows streamlined and efficient.

> [!NOTE]
> Note: The information provided in this documentation is intended for guidance purposes. Please ensure your Monnify account and API credentials are handled securely to guarantee smooth and proper payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a four-control Monnify Settings card (Enable toggle, Sandbox/Live Mode, API Key, Secret Key) mirrored across Super Admin and Company Settings. Critically, a direct audit of the guide uncovers an inconsistency between Step 1 (which explicitly instructs admins to copy API Key, Secret Key, AND Contract Code from app.monnify.com) and Step 5 (which omits the Contract Code input from the settings form list)—even though Monnify's `init-transaction` API strictly mandates `contractCode`—and GHS is absent from Supported Currencies despite Ghana being listed.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `monnify-dash1.webp` | Monnify Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/monnify-dash/monnify-dash1.webp) |
| 2 | 5. Enter Required Details | `monnify-dash2.webp` | Monnify Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/monnify-dash/monnify-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 December 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Monnify Updated
- **v5.6** (December 23rd 2024) [Added]: Add-on : Monnify Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Expose Mandatory Contract Code Field & Support Ghana (GHS) Settlement

Add the missing `Contract Code` input explicitly into Step 5 of Monnify Settings (required by Monnify's `/init-transaction` and reserved-account endpoints), validate it on save, and add `GHS` currency support to match the documented Ghana market coverage.

### 6.2 [Security & Compliance] Verify monnify-signature HMAC-SHA512 Webhooks & Re-Query Transaction v2 API

Compute HMAC-SHA512 over the raw webhook JSON body using the Monnify Secret Key to validate the `monnify-signature` header on `SUCCESSFUL_TRANSACTION` events, then cross-check exact `amountPaid` via `GET /api/v2/transactions/{encodedRef}` to defend against underpaid bank transfers.

### 6.3 [Workflow & Automation] Issue Persistent Monnify Reserved Virtual Accounts per Company Tenant

Leverage Monnify's Reserved Accounts API (`/api/v2/bank-transfer/reserved-accounts`) to assign each Company tenant a permanent dedicated NUBAN account number so SaaS plan renewals and recurring retainers settle automatically whenever the company wires NGN.

### 6.4 [UX & UI] Display Bank Transfer Countdown, One-Click Account Copy & USSD Dial Links

Surface a live dynamic-account expiry timer, copy-to-clipboard NUBAN button, and tappable `tel:*...#` USSD bank strings directly in checkout to maximize conversion on Nigerian mobile devices.

### 6.5 [Master HRMS Integration] Dedicated Employee Virtual Accounts for Loan/Co-op Recovery & Nigerian HRIS Billing

Embed Monnify into Master HRMS for Nigerian enterprises to assign dedicated Monnify NUBAN accounts to employees for automated staff-loan/cooperative repayments and to collect tenant HRIS subscriptions with zero-touch NGN bank reconciliation.
