# Peach Payment — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/peach-payment-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Peach Payment – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Peach Payment integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/peach-payment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PeachPayment |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 707 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Peach Payment Add-On, retrieve their Entity ID, Username, and Password from their Peach Payments onboarding console (peachpayments.com/resources/get-started), and enter them under Super Admin Settings -> Peach Payments Settings or Company Login -> Settings -> Peach Payments Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a Peach Payments checkout session tied to the Entity ID and renders Peach's mobile-friendly payment interface supporting cards, Instant EFT, and digital wallets. Following 3D Secure verification and fraud screening, Peach redirects back with a checkout/resource reference; Dash SaaS queries payment status, validates the Peach result code, and confirms the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Peach Payment and Save Entity ID, User, and Password"] --> B["Initialize Peach Checkout Session for ZAR, KES, or MUR"]
  B --> C["Render Mobile Checkout (Cards, Instant EFT, Wallets)"]
  C --> D["Complete 3D Secure Authentication and Fraud Check"]
  D --> E["Query Payment Status Using Resource Path or Checkout ID"]
  E --> F{"Peach Result Code Matches Success Regex?"}
  F -->|"Success"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Declined or Pending"| H["Log Peach Result Code and Show Retry Prompt"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Peach Gateway Credential Save | Admin enters Peach Payment Entity ID, Username, and Password and clicks Save | Stores tenant-isolated Peach credentials and enables Peach Payments across eligible modules | Displays saved confirmation and surfaces Peach Payments tab at checkout |
| Checkout Session Creation | Customer clicks Pay via Peach Payments on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Peach Payments API with `entityId`, amount, currency (`ZAR`/`KES`/`MUR`/`USD`), and merchantTransactionId | Opens Peach Payments customizable mobile checkout supporting Visa, Mastercard, AMEX, Instant EFT, Apple Pay, and Google Pay |
| Result Code Verification & Fulfillment | Customer completes 3DS challenge or Instant EFT and returns to shopperResultUrl | Backend queries Peach status endpoint and evaluates result code against official Peach success regex (`^(000\.000\.\|000\.100\.1)`) | Marks order Paid in real time, stores Peach payment ID, and activates subscription or booking |
| 3DS Failure or Hard Decline | Issuing bank fails 3D Secure check or fraud engine returns reject result code | Records Peach result code and description without unlocking service or plan | Displays clean error banner allowing customer to switch from card to Instant EFT or retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: South Africa, United States, Canada, Germany, France, Australia, United Kingdom, and Many More

Supported Currencies: ZAR (South African Rand), USD (United States Dollar), KES (Kenyan Shilling), MUR (Mauritian Rupee), GBP (Great British Pound), EUR (Euro)

### Benefits of Peach Payments Gateway


#### Diverse Payment Method Support

Peach Payments accommodates a wide variety of payment preferences, including credit and debit cards such as Visa, Mastercard, and AMEX, instant EFT, digital wallets like Apple Pay, Samsung Pay, and Google Pay, as well as Buy Now Pay Later options, ensuring every customer can pay in the way that suits them best.

#### Advanced Security & Fraud Protection

With 3D Secure authentication, end-to-end encryption, and intelligent fraud detection tools, Peach Payments keeps every transaction safe and protected, significantly reducing the risk of chargebacks and unauthorized activity.

#### Quick & Reliable Fund Settlement

Merchants benefit from settlement times of one to three business days, providing a consistent and predictable cash flow that supports smooth day-to-day business operations.

#### Optimized Checkout Experience

Peach Payments delivers a mobile-friendly and fully customizable checkout process that reduces cart abandonment and creates a seamless, satisfying experience for every customer at the point of payment.

#### Dedicated Local Support

Businesses have access to responsive and knowledgeable customer support, ensuring any payment-related concerns are addressed promptly and efficiently without unnecessary delays.

### How to Access Peach Payment Add-On?

Ready to enhance your online payment capabilities with Peach Payment? Follow these simple steps to get started:

1. Visit WorkDo Website:Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover Peach Payment:Navigate to the “Dash SaaS Add-Ons” section and locate the “Peach Payment Add-On”.
4. Activate the Add-On:Click the “Activate” button next to the Peach Payment Add-On to enable it for your WorkDo Dash account.

Once activated, Peach Paymen becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Peach Payments credentials for plan payments
- Enable or disable Peach Payments as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Peach Payments Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Peach Payments for receiving payments from customers across multiple modules.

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

Company Login → Settings → Peach Payments Settings

#### Company-Level Capabilities:

- Configure Peach Payments credentials
- Enable Peach Payments for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate Peach Payments API Keys?

To integrate Peach Payments into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your Peach Payment account or create one if you don’t have an account yet.
- Obtain comprehensive information about Peach Payment.
- To learn how to generate the Entity ID, Username and Password, you can follow this link: https://www.peachpayments.com/resources/get-started

#### 2. Configure Peach Payment Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up Peach Payment Gateway:

- Scroll down the page until you find the Peach Payment Gateway option.
- Click on the Peach Payment Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Peach Payment Entity ID, Username, and Password

- **UI Screenshot:** `peach-payment-dash1.webp` — Peach Payment Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/peach-payment-dash/peach-payment-dash1.webp))

- **UI Screenshot:** `peach-payment-dash2.webp` — Peach Payment Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/peach-payment-dash/peach-payment-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the Peach Payment Payment Gateway within your (Product Name) platform.

This detailed documentation overviews Peach Payment Integration, its benefits, and the integration process. By integrating Peach Payment, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Peach Payment Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Peach Payment Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 guide visuals, Peach Payments displays a compact three-field form (`Peach Payment Entity ID`, `Username`, `Password`) under both Super Admin and Company Settings, paired with Peach's mobile-responsive checkout flow. Audit flags two notable modernization gaps: the settings screen has no Sandbox vs Live mode toggle and relies on legacy CopyandPay `Username`/`Password` authentication rather than Peach Payments Checkout v2's OAuth2 `clientId`/`clientSecret`/`merchantId` + Bearer token architecture, nor does it expose card-registration tokenization despite the SEO headline emphasizing Recurring Billing.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `peach-payment-dash1.webp` | Peach Payment Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/peach-payment-dash/peach-payment-dash1.webp) |
| 2 | 4. Enter Required Details: | `peach-payment-dash2.webp` | Peach Payment Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/peach-payment-dash/peach-payment-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 05 March 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Peach Payment Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Peach Payment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Upgrade to Peach Payments Checkout v2 OAuth2 & Add Sandbox/Live Toggle

Support Peach Payments Checkout v2 (`clientId`, `clientSecret`, `merchantId`, `entityId`) alongside an explicit Sandbox (`testsecure.peachpayments.com`) vs Live (`secure.peachpayments.com`) toggle and per-currency Entity ID routing (`ZAR` vs `KES` vs `MUR`).

### 6.2 [Workflow & Automation] Activate Peach Card Tokenization (createRegistration) for True Recurring Billing

Fulfill the gateway's recurring billing positioning by enabling Peach registration tokens (`createRegistration=true`) and scheduled server-to-server MIT recurring debits for Super Admin SaaS plans and recurring retainers.

### 6.3 [Security & Compliance] Enforce Official Peach Result-Code Regex & HMAC-SHA256 Webhook Validation

Classify every payment response strictly using Peach Payments' canonical result-code regular expressions (separating immediate success, 3DS pending, manual review, and hard declines) and verify HMAC-SHA256 signatures on Peach webhooks.

### 6.4 [UX & UI] Expose In-App Refund/Reversal API & Wallet Payment Method Controls

Wire Peach Refund/Reversal calls directly into Dash SaaS Beauty Spa and Booking cancellation modals and let admins toggle Instant EFT, Apple Pay, Samsung Pay, and Google Pay individually in Peach Settings.

### 6.5 [Master HRMS Integration] Multi-Country African HRIS Recurring Billing (ZA/MU/KE) & Treasury Sync

Integrate Peach Payments into Master HRMS for regional employers spanning South Africa, Mauritius, and Kenya to automate recurring HRIS subscription charges in ZAR/MUR/KES and reconcile 1-3 day bank payouts into multi-entity accounting.
