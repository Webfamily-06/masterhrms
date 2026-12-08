# iyzipay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-iyzipay/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Iyzipay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Iyzipay in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-iyzipay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Iyzipay |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 803 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Workspace, Super Admin, Company Admin, LMS |
| **Detected UI Actions** | Refund, Generate |

---

## 2. End-to-End Functional Flow Explanation

After activating the Iyzipay Add-On, administrators register a test account on sandbox-merchant.iyzipay.com (or live iyzico portal) to retrieve their API Key and Secret Key. Super Admins configure global Iyzipay settings (Mode, API Key, Secret Key) under System Settings -> Iyzipay Settings to enable company plan subscriptions, while Company Admins configure workspace-wise keys under Settings -> System Settings -> Iyzipay Settings for customer-facing modules. At checkout for a plan, booking, LMS course, hotel reservation, or Beauty Spa Gift Card, Dash SaaS initializes an iyzico Checkout Form token, redirects the buyer to Iyzipay's hosted form (supporting Turkish installments), retrieves and verifies payment status upon callback, and activates the subscription or booking instantly.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Iyzipay Add-On"] --> B["Configure Sandbox/Live Mode, API Key & Secret Key per Workspace"]
  B --> C["User Selects Iyzipay on Plan, Booking, Hotel, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Iyzipay CheckoutFormInitialize API"]
  D --> E["Redirect Buyer to iyzico Hosted Checkout Form with Installments"]
  E --> F["Callback Triggers Server Retrieve CheckoutForm Request with Token"]
  F -->|"paymentStatus SUCCESS"| G["Activate Plan, Confirm Booking/LMS/Gift Card & Store Payment ID"]
  F -->|"FAILURE / FRAUD BLOCK"| H["Display iyzico Error Message & Retain Unpaid Order"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Workspace-Wise Credential Setup | Super Admin or Company Admin sets Mode (Sandbox/Live), API Key, and Secret Key and clicks Save | Stores credentials scoped to global Super Admin or individual Company Workspace and binds sandbox/production iyzico base URL | Displays saved confirmation and activates Iyzipay across selected workspace modules |
| Checkout Form Initialization | Company Admin pays for Plan Subscription or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Submits buyer, billing/shipping address, basketItems, price, paidPrice, and currency (TRY/USD/EUR/etc.) to iyzico CheckoutFormInitialize | Renders or redirects to iyzico's hosted checkout form displaying card inputs and eligible Turkish installment options |
| Token Verification & Fulfillment | iyzico posts payment token to callbackUrl after 3DS verification | Executes server-side CheckoutFormRetrieve using API Key/Secret Key and confirms paymentStatus === 'SUCCESS' | Activates plan subscription or confirms booking/Gift Card, saves paymentTransactionId for future refunds, and issues receipt |
| Buyer Field Validation or Fraud Decline | Mandatory iyzico fields (e.g., identityNumber, buyer IP, billing city) are missing or iyzico fraud engine rejects card | Receives iyzico errorCode/errorMessage and aborts checkout initialization or capture | Displays failure banner to customer without activating entitlements |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Iyzipay is a secure and flexible payment gateway integrated into WorkDo Dash that enables businesses to accept online payments across multiple modules, such as subscriptions, bookings, LMS, hotel management, and more. This documentation explains supported regions, benefits, access steps, configuration flow, and complete payment usage aligned with the latest WorkDo Dash architecture.

Supported Countries: Turkey, United States, Eurozone Countries, United Kingdom, Russia, Switzerland, Norway

Supported Currencies: TRY (Turkish Lira), USD (US Dollar), EUR (Euro), GBP (British Pound), RUB (Russian Ruble), CHF (Swiss Franc), NOK (Norwegian Krone)

> [!NOTE]
> Note: TRY is the default currency for Iyzipay. Other currencies are supported based on merchant account configuration.

### Benefits of Iyzipay Payment Gateway

- Secure Online Payments: All transactions are processed through encrypted and secure checkout forms, ensuring sensitive customer data remains protected.
- Multiple Payment Methods Support: Accepts credit cards, debit cards, and installment-based payments, improving customer flexibility and conversion rates.
- Real-Time Payment Confirmation: Instant transaction verification allows automatic order confirmation, subscription activation, or booking approval.
- Localized Currency Support: Enables businesses to collect payments in local currencies, ideal for Turkey and nearby regions.
- Refund & Transaction Management: Supports tracking, refund processing, and transaction management directly from the system.

### How to Access the Iyzipay Add-On

- Visit the https://workdo.io/ and navigate to the Dash SaaS Add-Ons section.
- Locate the Iyzipay Add-On from the available payment gateways.
- Purchase and activate the Add-On for your WorkDo Dash account.
- Once activated, Iyzipay becomes available in system payment settings.

> [!NOTE]
> Note: Iyzipay is a paid Add-On and is accessible only after purchase and activation.

### How Iyzipay Works in WorkDo Dash

Iyzipay integrates seamlessly with WorkDo Dash using a secure checkout form-based payment flow:

- Users select Iyzipay as their payment method.
- The system initializes the payment and generates a checkout form.
- Customers are redirected to Iyzipay’s hosted payment page.
- Iyzipay processes the transaction securely.
- After completion, the system verifies the payment using checkout form retrieval.
- Upon successful verification, the related module action is completed automatically.

This flow ensures reliability, security, and compliance with payment standards.

### Super Admin Settings

(Plan Purchase by the Company)

Super Admin settings control global payment gateway availability in WorkDo Dash.

- Log in as Super Admin.
- Navigate to System Settings → Iyzipay Settings.
- Configure the following:
- Save the settings.

#### Usage Scope (Super Admin)

- Enables Iyzipay for company plan purchases.
- Controls whether companies can use Iyzipay as a payment option.

### Company Side – Plan Subscription Using Iyzipay

- Log in as a Company Admin.
- Navigate to Plan Subscription.
- Select a subscription plan and choose Iyzipay as the payment method.
- The system redirects to the Iyzipay checkout form.
- After successful payment:

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company settings allow workspace-wise and module-wise payment processing.

- Log in to the Company Dashboard.
- Navigate to Settings → System Settings → Iyzipay Settings.
- Enter the same Iyzipay credentials:
  - Mode (Sandbox / Live)
  - API Key
  - Secret Key
- Save the settings.

Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Laundry Management
- Event Management
- Parking Management
- Hotel & Room Management
- More+

### How to Generate the API Key?


#### 1. Generate API Key :

For Sandbox (Test) Environment

- Register for a Sandbox Account:
- Visit the iyzico Sandbox Registration Page and sign up for a free test account: https://sandbox-merchant.iyzipay.com/auth/register

Access Your API Credentials:

- After logging in, navigate to Settings and find Merchant Settings.
- Under the API Keys section, click on Show details to reveal your API Key and Secret Key.

For Live (Production) Environment

- Log in to your iyzico Merchant Account:
- Access the iyzico Merchant Panel https://merchant.iyzipay.com/auth/login?retUrl=%2F with your credentials.

Navigate to API Settings:

- Go to Account, click on Account Settings, and find API Keys and Live Keys.
- Here, you’ll find your API Key and Secret Key for live transactions.

Account Activation:

- After setting up, contact the iyzico Integration Team to finalize the process.
- They will perform necessary checks and activate your account for live transactions.

#### 2. Configure IyziPay Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up IyziPay Gateway:

- Scroll down the page until you find the IyziPay Gateway option.
- Click on the IyziPay Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Iyzipay Mode (Sandbox / Live)
- Iyzipay API Key
- Iyzipay Secret Key

- **UI Screenshot:** `iyzipay-dash1.webp` — iyzipay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/iyzipay-dash/iyzipay-dash1.webp))

- **UI Screenshot:** `iyzipay-dash2.webp` — iyzipay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/iyzipay-dash/iyzipay-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the IyziPay Payment Gateway within your platform.

This detailed documentation overviews IyziPay Payment Integration, its benefits, and the integration process. By integrating IyziPay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The IyziPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the IyziPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product screenshots and 2 documentation images, Iyzipay has some of the clearest documentation in Batch 7—explicitly separating Super Admin Settings, Company Side Plan Subscription flow, and Workspace-wise Company Settings with Mode (Sandbox/Live), Iyzipay API Key, and Iyzipay Secret Key inputs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `iyzipay-dash1.webp` | iyzipay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/iyzipay-dash/iyzipay-dash1.webp) |
| 2 | 4. Enter Required Details: | `iyzipay-dash2.webp` | iyzipay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/iyzipay-dash/iyzipay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 June 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Iyzipay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Persist paymentTransactionId & Expose Full/Partial iyzico Refund/Cancel UI

Iyzipay's Refund API requires per-item paymentTransactionId (distinct from paymentId) and distinguishes same-day Cancel vs. post-settlement Refund; store transaction line IDs and provide one-click Cancel/Refund actions in Dash SaaS Billing.

### 6.2 [Security & Compliance] Verify iyzico IYZWSv2 Signature Headers & Support Webhook Reconciliation

Ensure all API requests use iyzico's current IYZWSv2 HMAC-SHA256 authorization scheme (migrating off legacy PKI v1) and verify X-IYZ-SIGNATURE-V3 on iyzico webhook notifications for delayed 3DS callbacks.

### 6.3 [UX & UI] Collect Mandatory Turkish Buyer Fields Cleanly & Display Installment Breakdown

iyzico strictly requires buyer identityNumber (TCKN), GSM number, and billing address; capture these cleanly in Checkout forms instead of sending dummy placeholder values that trigger fraud rejections, and show paidPrice vs. installment interest on receipts.

### 6.4 [Workflow & Automation] Integrate iyzico Subscription API for Automated TRY/EUR Plan Renewals

Connect WorkDo SaaS Plans to iyzico's native Subscription Pricing Plans API so recurring tenant renewals, retries, and upgrade proration run automatically.

### 6.5 [Master HRMS Integration] Map Multi-Workspace iyzico Sub-Merchant Payouts to HRMS Cost Centers

In Master HRMS multi-branch Turkish deployments, leverage iyzico Marketplace Sub-Merchant settlement data to allocate revenue and gateway commissions cleanly across workspace cost centers.
