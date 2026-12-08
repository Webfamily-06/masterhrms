# Flutterwave — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-flutterwave/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutterwave – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Flutterwave in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-flutterwave/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Flutterwave |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 679 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Track, Generate |

---

## 2. End-to-End Functional Flow Explanation

After activating the paid Flutterwave Add-On, administrators log into the Flutterwave Dashboard (Settings -> API) to copy their Public Key and Secret Key. They enter these credentials under Super Admin Settings for subscription plans or Company Settings (Settings -> Flutterwave Settings) for customer service modules. At checkout, Dash SaaS redirects the customer to Flutterwave's hosted payment page where they choose cards, bank transfer, mobile money, or digital wallets in their local currency. Once completed, Dash SaaS calls Flutterwave's Transaction Verification API to confirm payment status and amount before activating the subscription plan, booking, parking slot, LMS course, or Beauty Spa Gift Card.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Flutterwave Add-On"] --> B["Configure Public Key & Secret Key in Super Admin or Company Settings"]
  B --> C["Customer Selects Flutterwave on Plan, Booking, Parking, or Spa Checkout"]
  C --> D["Redirect to Flutterwave Hosted Checkout Page"]
  D --> E["Customer Pays via Card, Mobile Money, Bank Transfer, or Wallet"]
  E --> F["Backend Calls Flutterwave Transaction Verification API"]
  F -->|"Verified & Currency Matched"| G["Record Payment & Activate Subscription, Booking, or Gift Card"]
  F -->|"Failed or Mismatched"| H["Reject Order & Notify Customer to Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| API Key Configuration | Admin inputs Flutterwave Public Key and Secret Key in Flutterwave Settings and clicks Save | Stores credentials for the active tenant or Super Admin scope and registers Flutterwave as an eligible payment method | Displays settings updated notification and exposes Flutterwave across configured checkout views |
| Hosted Checkout Redirect | Customer clicks Pay with Flutterwave on a Plan, Booking, Beauty Spa Gift Card, or Parking Slot Booking | Generates unique tx_ref, attaches local currency/customer metadata, and initializes Flutterwave hosted payment link | Redirects browser to Flutterwave hosted page displaying region-appropriate Mobile Money, card, and bank options |
| Real-Time Transaction Verification | Flutterwave returns transaction_id and tx_ref to the Dash SaaS callback endpoint | Executes GET /v3/transactions/{id}/verify with Secret Key, validating status='successful', currency, and charged_amount >= expected | Marks transaction Paid, activates subscription or confirms booking/parking slot/Gift Card, and emits receipt |
| Mobile Money Timeout / Failure | Customer fails to approve STK Push / USSD prompt on M-Pesa or MTN MoMo | Verification returns failed/pending status; Dash SaaS withholds entitlement activation | Shows clear decline message with option to retry using another mobile money network or card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Nigeria, Kenya, Ghana, South Africa, Uganda, and more.

Supported Currencies: USD, EUR, GBP, NGN, GHS, and additional currencies.

### Benefits of Flutterwave Payment Gateway

- Seamless Payment Processing: Flutterwave allows businesses to accept various payment methods, including credit cards, debit cards, bank transfers, mobile money, and digital wallets, ensuring a smooth experience for customers.
- Multi-Currency Support: Flutterwave supports multiple currencies, making it ideal for businesses operating across countries. It allows transactions in local currencies, helping businesses scale globally.
- Localized Payment Methods: Flutterwave supports numerous local payment options across Africa and beyond, catering to customer preferences in the regions you serve.
- Quick and Easy Integration: Flutterwave makes it easy to integrate payment functionality into websites and mobile apps with minimal hassle.

### How to Access PayTabs Add-On?

- Visit WorkDo Website: Go to https://workdo.io/ and explore the wide range of Dash SaaS Add-Ons.
- Discover Flutterwave: Head over to the “Dash SaaS Add-Ons” section and find the “Flutterwave Add-On”.
- Activate the Add-On: Click on the “Activate” button beside the Flutterwave Add-On to enable it for your WorkDo Dash account.

### How Does Flutterwave Work?

Flutterwave integrates seamlessly with WorkDo Dash SaaS using a secure and reliable payment flow. After activating the Flutterwave Add-On and configuring the required API credentials, businesses can accept online payments across multiple modules without additional setup.

Key Highlights of the Flutterwave Integration:

- Payments are redirected to Flutterwave’s secure hosted checkout page
- Customers can choose from multiple payment methods such as cards, bank transfers, mobile money, and wallets
- Transactions are verified in real time using Flutterwave’s transaction verification API
- Multi-currency and region-based processing ensures accurate and compliant transactions
- Payment status is automatically synchronized with WorkDo Dash modules
- Centralized handling of orders, bookings, subscriptions, and service payments
- Secure callbacks and webhooks ensure reliable success and failure handling

This integration ensures a smooth and secure payment experience for both businesses and customers while maintaining consistent payment tracking across all supported WorkDo Dash modules.

### Super Admin Settings

The Super Admin Settings are accessible only to the highest-level administrator and are primarily used for subscription plan payments.

Super Admin Capabilities:

- Purchase or upgrade company subscription plans
- Configure Flutterwave credentials for plan payments
- Enable or disable Flutterwave for subscription checkout

Configuration Path:

Super Admin Login → Settings → Flutterwave Setting

### Company Settings

Company Settings allow organizations to configure Flutterwave for accepting customer payments across supported modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- Parking Slot Bookings
- LMS Course Purchases
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

Configuration Path:

Company Login → Settings → Flutterwave Settings

Company-Level Capabilities:

- Configure Flutterwave Flutterwave Public Key, Flutterwave Secret Key
- Accept online payments from customers
- Automatically verify and confirm transactions
- Track payment status per module
- Manage taxes, coupons, and discounts (where applicable)

### How to Generate the API Key?


#### 1. Generate API Key:

- Log in to your Flutterwave dashboard or create an account.
- Navigate to Settings > API to get your Public and Secret Keys.
- Refer to this guide for help: Flutterwave API Key Guide

#### 2. Configure Flutterwave Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Flutterwave Settings” option.

#### 4. Set Up Flutterwave Gateway:

- Scroll down the page until you find the Flutterwave Gateway option.
- Click on the Flutterwave Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Flutterwave Public Key.
- Flutterwave Secret Key.

- **UI Screenshot:** `flutterwave-dash1.webp` — flutterwave ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/flutterwave-dash/flutterwave-dash1.webp))

- **UI Screenshot:** `flutterwave-dash2.webp` — flutterwave ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/flutterwave-dash/flutterwave-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Flutterwave Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Flutterwave Payment Integration, its benefits, and the integration process. By integrating Flutterwave, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their own payment processes.

> [!NOTE]
> Note: The Flutterwave Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Flutterwave Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 doc screenshots, the configuration page resides inside Payment/Flutterwave Settings with Public Key and Secret Key fields and an activation toggle. Documentation includes a minor copy-paste heading artifact ('How to Access PayTabs Add-On?' inside the Flutterwave guide) and lacks an explicit Webhook Secret Hash or Encryption Key input field in the settings UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `flutterwave-dash1.webp` | flutterwave | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/flutterwave-dash/flutterwave-dash1.webp) |
| 2 | 5. Enter Required Details: | `flutterwave-dash2.webp` | flutterwave | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/flutterwave-dash/flutterwave-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Flutterwave Updated
- **v1.3** (Jun 30th 2023) [Added]: Payment Gateway Add-on : Flutterwave Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add verif-hash Webhook Secret Validation for Async Mobile Money

Add a Webhook Secret Hash field in Flutterwave Settings and verify the verif-hash HTTP header on charge.completed webhooks so asynchronous M-Pesa, MTN MoMo, and Nigerian bank transfers reconcile reliably even if the customer closes their browser.

### 6.2 [Architecture & API] Strictly Validate Currency & Charged Amount During Verification

Because Flutterwave supports dozens of African and global currencies, enforce server-side checks matching response.data.currency and response.data.amount against the internal Dash SaaS invoice record to defeat parameter-tampering currency downgrade attacks.

### 6.3 [Workflow & Automation] Map Super Admin Plans to Flutterwave Payment Plans & Recurring Tokens

Sync Dash SaaS recurring subscription tiers with Flutterwave Payment Plans API so monthly/annual tenant renewals run automatically and sync cancellation/failed-charge events back to tenant access state.

### 6.4 [UX & UI] Separate Test/Live Keys & Expose Country-Specific Payment Channel Controls

Add explicit Test vs. Live environment fields and allow Company Admins to toggle specific Flutterwave payment_options (card, mobilemoneykenya, mobilemoneyghana, ussd, banktransfer) per tenant country.

### 6.5 [Master HRMS Integration] Enable Flutterwave Transfers for Pan-African Cross-Border Payroll

In Master HRMS, extend Flutterwave integration to outbound Transfers API so multi-country African employers can disburse salaries and field-agent stipends directly to local bank accounts and Mobile Money wallets across NGN, KES, GHS, UGX, and ZAR.
