# Pesapal — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/pesapal-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Pesapal – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Pesapal integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/pesapal-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Pesapal |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 681 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a merchant account at pesapal.com, obtain their Consumer Key and Consumer Secret from API Credentials, and configure Mode, Consumer Key, and Consumer Secret Key under Super Admin Settings -> Pesapal Settings or Company Login -> Settings -> Pesapal Settings. When a customer selects Pesapal at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS exchanges the Consumer Key and Secret for an OAuth Bearer token, submits an order request, and renders Pesapal's checkout interface for M-Pesa, Airtel Money, or card payment. Once Pesapal confirms payment, Dash SaaS verifies transaction status, updates the ledger automatically, and provisions the service or plan.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Pesapal and Save Mode, Consumer Key, and Secret"] --> B["Authenticate via Pesapal OAuth RequestToken"]
  B --> C["Submit Order Request with IPN Notification ID"]
  C --> D["Customer Pays via M-Pesa, Airtel Money, or Card"]
  D --> E["Receive Pesapal IPN Callback and Query Status"]
  E --> F{"Transaction Status Completed?"}
  F -->|"Yes"| G["Reconcile Ledger and Activate Plan or Booking"]
  F -->|"No"| H["Retain Pending Status and Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pesapal OAuth Configuration | Admin selects Sandbox or Live Mode and saves Consumer Key and Consumer Secret Key | Stores credentials in tenant settings and switches Pesapal base URL between cybqa.pesapal.com and pay.pesapal.com | Confirms settings save and exposes Pesapal as an active checkout option |
| Token Acquisition & Order Submission | Customer chooses Pesapal for a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls `/api/Auth/RequestToken` for JWT bearer token and posts order payload to `/api/Transactions/SubmitOrderRequest` | Returns Pesapal `redirect_url` and `order_tracking_id`, displaying Pesapal Mobile Money/Card checkout frame |
| IPN Callback & Status Verification | Customer approves M-Pesa STK push or card 3DS challenge and Pesapal triggers IPN/callback | Server queries `/api/Transactions/GetTransactionStatus?orderTrackingId=...` to verify payment_status_code | Updates order status to Paid automatically, records confirmation code, and fulfills booking or plan |
| Mobile Money Timeout or Cancellation | M-Pesa prompt expires or customer cancels payment on Pesapal hosted page | Status query returns FAILED or INVALID; order remains unpaid in Dash SaaS | Displays failure banner on redirect and allows customer to re-attempt Mobile Money or switch to card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Kenya, Malawi, Tanzania, Rwanda, Uganda, Zambia, and South Africa, Zimbabwe

Supported Currency: KES, UGX, TZA and more.

### Benefits of Pesapal Payment Gateway


#### Encrypted & Fraud-Protected Transactions

Pesapal safeguards every payment with advanced encryption technology and dedicated fraud prevention systems, creating a secure and trustworthy transaction environment for both merchants and their customers.

#### Wide Range of Accepted Payment Methods

From mobile money services to Visa, Mastercard, and bank transfers, Pesapal supports a diverse selection of payment options, ensuring customers across East and Southern Africa can always pay in the way most convenient to them.

#### Automated Payment Reconciliation

Payment statuses are automatically synced and updated within the platform, significantly reducing the need for manual follow-ups and keeping financial records accurate, current, and easy to manage.

#### Real-Time Transaction Processing

Every payment is processed instantly through Pesapal, enabling immediate confirmation and eliminating delays in order fulfillment and service delivery for a smoother overall customer experience.

### How to Access Pesapal Add-On?

Ready to enhance your online payment capabilities with Pesapal? Follow these simple steps to get started:

1. Visit WorkDo Website:Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover Pesapal:Navigate to the “Dash SaaS Add-Ons” section and locate the “Pesapal Add-On”.
3. Activate the Add-On:Click the “Activate” button next to the Pesapal Add-On to enable it for your WorkDo Dash account.

### How Does Pesapal Work?

Pesapal integrates with Dash SaaS to provide a secure, multi-currency payment solution tailored for African businesses. By activating the Pesapal Add-On and configuring API credentials, administrators can accept various payment methods, including mobile money, credit/debit cards, and bank transfers. Pesapal’s robust security features, including PCI DSS compliance and advanced fraud protection, safeguard all transactions, while its intuitive interface simplifies payment management for businesses and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Pesapal API credentials for plan payments
- Enable or disable Pesapal as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Pesapal Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Pesapal for receiving payments from customers across multiple modules.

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

Company Login → Settings → Pesapal Settings

#### Company-Level Capabilities:

- Configure Pesapal API credentials
- Enable Pesapal for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate a Key


#### 1. Generate API Key:

To integrate Pesapal with WorkDo Dash, obtain API credentials from your Pesapal merchant dashboard:

##### 1. Register a Developer Account

- Visit the official Pesapal site: https://www.pesapal.com
- Sign up for a merchant account.

##### 2. Access Your API Credentials

- After logging in, navigate to your account settings.
- Locate the API Credentials section.
- Copy the Consumer Key and Consumer Secret provided.

> [!NOTE]
> Note: Pesapal uses OAuth for secure API communication. Pesapal Developer Community

#### 2. Configure Pesapal Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up Pesapal Gateway:

- Scroll down the page until you find the Pesapal Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- Mode, Consumer Key, and Consumer Secret Key

- **UI Screenshot:** `pesapal-dash1.webp` — Pesapal Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pesapal-dash/pesapal-dash1.webp))

- **UI Screenshot:** `pesapal-dash2.webp` — Pesapal Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pesapal-dash/pesapal-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Pesapal Payment Gateway within your platform.

This process will enable you to seamlessly integrate Pesapal as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The Pesapal Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Pesapal Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 documentation images illustrate a clean three-field Pesapal Settings form (Mode, Consumer Key, Consumer Secret Key) under both Super Admin and Company Settings, paired with Pesapal's regional checkout screen. Review of the guide surfaces three concrete defects: the Overview mistypes Tanzanian Shilling as `TZA` instead of ISO `TZS`, Step 4 carries a copy-paste reference to 'Patnow Gateway', Step 6 mistakenly cites 'various cryptocurrencies', and the settings UI does not expose Pesapal API 3.0's mandatory `IPN ID` (`notification_id`) registration status.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `pesapal-dash1.webp` | Pesapal Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pesapal-dash/pesapal-dash1.webp) |
| 2 | 5. Enter Required Details: | `pesapal-dash2.webp` | Pesapal Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pesapal-dash/pesapal-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Pesapal Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Pesapal Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Automate Pesapal API 3.0 IPN URL Registration (RegisterIPN) & Persist ipn_id

Pesapal API 3.0 requires a registered `notification_id` (IPN ID) on every `SubmitOrderRequest`. Automatically invoke `POST /api/URLSetup/RegisterIPN` when admins save credentials, store the returned `ipn_id` per tenant, and display its active registration badge in settings.

### 6.2 [Workflow & Automation] Cache 5-Minute JWT Bearer Tokens & Poll Unconfirmed M-Pesa Orders

Cache Pesapal's short-lived OAuth bearer token per tenant to avoid redundant auth calls during checkout spikes, and schedule a background `GetTransactionStatus` sweep for orders still pending after 2 minutes when telecom callbacks lag.

### 6.3 [UX & UI] Fix TZA->TZS Currency Typo, Pre-fill Customer MSISDN & Clean Copy-Paste Text

Correct `TZA` to ISO-4217 `TZS`, map all eight regional currencies (`KES`, `UGX`, `TZS`, `RWF`, `MWK`, `ZMW`, `ZAR`, `USD`), pre-fill the payer's phone number into `billing_address.phone_number` for one-tap M-Pesa prompts, and strip stray Patnow/crypto text.

### 6.4 [Security & Compliance] Enforce Strict orderTrackingId & MerchantReference Idempotency Verification

Validate that the `OrderMerchantReference` and `amount` returned by `GetTransactionStatus` match the exact Dash SaaS invoice/booking and enforce idempotency locks so duplicate Pesapal IPN retries never double-credit plans or gift cards.

### 6.5 [Master HRMS Integration] East African HRIS Subscription Billing & M-Pesa Training/Welfare Ledger Sync

Connect Pesapal 3.0 to Master HRMS so East African HR deployments can collect tenant subscription fees and employee LMS/certification payments via M-Pesa/Airtel Money with automated KES/UGX/TZS accounting reconciliation.
