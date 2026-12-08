# PayHere — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-payhere/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayHere – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage PayHere payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-payhere/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayHere |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 681 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the PayHere Add-On, retrieve sandbox or production credentials (Merchant ID, Merchant Secret, App ID, and App Secret) from PayHere's Merchant Portal (support.payhere.lk), and save them under Super Admin Settings -> PayHere Settings or Company Login -> Settings -> System Settings -> PayHere Settings. When a customer initiates payment for a plan, retainer/sales invoice, booking, spa gift card, or LMS course, Dash SaaS signs the LKR checkout payload and renders PayHere's seamless embedded checkout modal. Upon card or Sri Lankan mobile-wallet authorization, PayHere dispatches an instant server-to-server notification to Dash SaaS, updating payment status, confirming the service, and logging the receipt.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayHere and Save Mode, Merchant, and App Credentials"] --> B["Customer Selects PayHere at LKR Checkout"]
  B --> C["Generate MD5 Checkout Hash and Open Embedded Modal"]
  C --> D["Customer Completes Local Card or Wallet Payment"]
  D --> E["PayHere Dispatches Async notify_url Callback"]
  E --> F{"Verify md5sig and status_code Equals 2?"}
  F -->|"Verified"| G["Mark Invoice, Plan, Booking, or Gift Card Paid"]
  F -->|"Failed or Charged Back"| H["Flag Error Status and Notify Admin"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PayHere Gateway Configuration | Admin selects Sandbox/Live mode and saves Merchant ID, Merchant Secret, App ID, and App Secret | Stores five credential parameters under tenant settings and validates mode selection | Confirms activation and displays PayHere payment option across enabled LKR modules |
| Embedded Checkout Launch | Customer clicks Pay with PayHere on an Invoice, Retainer, Booking, LMS, or Spa Gift Card | Computes MD5 hash from merchant_id, order_id, formatted LKR amount, currency, and hashed Merchant Secret | Opens uninterrupted PayHere modal overlay directly inside Dash SaaS |
| Asynchronous IPN Verification | PayHere posts payment notification to notify_url after customer authorizes LKR payment | Validates cryptographic md5sig using Merchant Secret and checks status_code (2=Success, 0=Pending, -2=Failed, -3=ChargedBack) | Transitions invoice/booking to Paid in real time and dispatches electronic receipt |
| Sandbox vs Live Mode Isolation | Admin switches PayHere Mode from Sandbox to Live after completing UAT | Switches outbound PayHere Checkout and OAuth API endpoints from sandbox.payhere.lk to www.payhere.lk | Routes subsequent checkouts to production acquiring with live credentials |
| Domain Whitelist or Hash Rejection | PayHere rejects checkout because merchant domain is not approved in PayHere dashboard or hash mismatches | Captures PayHere client error callback without mutating invoice status | Shows clear checkout error banner guiding admin to verify Merchant Secret and domain approval |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Sri Lanka

Supported Currencies: Sri Lankan Rupee (LKR)

### Benefits of PayHere Payment Gateway


#### Smooth & Uninterrupted Checkout

PayHere allows customers to complete payments quickly and directly within the platform without any redirects, delivering a fast and frictionless checkout experience from start to finish.

#### Locally Trusted Payment Solution

As a widely recognized payment method among Sri Lankan users, PayHere brings a sense of familiarity and confidence to every transaction, naturally improving user satisfaction and trust in the payment process.

#### Instant Transaction Notifications

PayHere delivers real-time payment status updates, enabling businesses to process orders promptly and eliminate the need for manual payment tracking or follow-ups.

#### Reliable Fraud Prevention

Every transaction processed through PayHere is backed by robust security measures that actively minimize fraud risks and ensure the safety of both merchant and customer financial data.

#### Higher Payment Success Rates

A smooth, familiar, and locally optimized payment flow reduces checkout abandonment and encourages customers to complete their purchases, contributing to better overall conversion rates.

### How to Access PayHere Add-On?

1. Visit WorkDo Website Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover PayHere Navigate to the “Dash SaaS Add-Ons” section and locate the “PayHere Add-On.”
3. Activate the Add-On Click the “Activate” button next to the PayHere Add-On to enable it for your WorkDo Dash account. Once activated, PayHere becomes available across supported modules based on permissions and settings.

### How Does PayHere Work?

PayHere functions as an Add-On within the WorkDo Dash SaaS ecosystem, predominantly catering to businesses operating in Sri Lanka. It provides online payment solutions, empowering businesses to accept payments through their websites and applications securely. With a focus on Sri Lanka, PayHere’s integration streamlines payment processing, offering businesses a dependable solution for accepting payments from their customers in Sri Lankan Rupees (LKR).

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure PayHere API credentials for plan payments
- Enable or disable PayHere as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → PayHere Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure PayHere for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → PayHere Settings

#### Company-Level Capabilities:

- Configure PayHere API credentials
- Enable PayHere for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate PayHere API Keys?

To integrate PayHere seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Follow this link to learn how to generate the API Key of PayHere and add them in the settings: https://support.payhere.lk/api-&-mobile-sdk/checkout-api
- Note: Use sandbox credentials for testing purposes only. For real transactions, switch to live mode and obtain production credentials from the PayHere team.

#### 2. Configure PayHere Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up PayHere Gateway:

- Scroll down the page until you find the PayHere Gateway option.
- Click on the PayHere Gateway to access its configuration settings.

#### 4. Enter Required Details:

- In the settings, provide the following essential details:
- PayHere Mode, Merchant ID, Merchant Secret, App ID, and App Secret

- **UI Screenshot:** `payhere-dash1.webp` — payhere ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payhere-dash/payhere-dash1.webp))

- **UI Screenshot:** `payhere-dash2.webp` — payhere ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payhere-dash/payhere-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the PayHere Payment Gateway within your platform.

This detailed documentation overviews PayHere Payment Integration, its benefits, and the integration process. By integrating PayHere, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayHere Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayHere Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 guide visuals highlight a comprehensive 5-field PayHere Settings panel (PayHere Mode, Merchant ID, Merchant Secret, App ID, App Secret) nested under Settings -> System Settings on the Company side, alongside an in-page PayHere checkout popup that keeps customers inside Dash SaaS. Including App ID and App Secret signals readiness for PayHere's Merchant Retrieval/Refund APIs, though the documentation does not yet expose in-app refund triggers or domain-whitelisting status checks.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `payhere-dash1.webp` | payhere | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payhere-dash/payhere-dash1.webp) |
| 2 | 4. Enter Required Details: | `payhere-dash2.webp` | payhere | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payhere-dash/payhere-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 March 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : PayHere Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : PayHere Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Cryptographic md5sig Validation and Full Status-Code State Machine

Explicitly verify PayHere's server-to-server `md5sig` signature on `notify_url` and handle all five status codes (`2` Paid, `0` Pending, `-1` Canceled, `-2` Failed, `-3` Chargedback) so chargebacks automatically flag affected bookings or plans.

### 6.2 [Architecture & API] Activate PayHere Retrieval & Refund APIs Using Configured App ID and App Secret

Admins already supply App ID and App Secret; utilize them to obtain OAuth2 Bearer tokens for in-app Refund execution (`POST /merchant/v1/payment/refund`) and automated order reconciliation (`GET /merchant/v1/payment/search`) when webhooks are missed.

### 6.3 [Workflow & Automation] Enable PayHere Recurring & Preapproval API for Subscriptions and Retainers

Integrate PayHere's Recurring API and Charging API so Super Admin subscription renewals and recurring Company retainers charge automatically in LKR without forcing manual monthly checkouts.

### 6.4 [UX & UI] Add PayHere Approved-Domain Diagnostic and LKR/USD Currency Validator

PayHere strictly rejects checkout requests from unapproved domains. Display the exact callback/domain URL to whitelist in the PayHere Settings card and provide a one-click OAuth credential health check.

### 6.5 [Master HRMS Integration] Sri Lankan Tenant Subscription, Training Billing & EPF/Local Accounting Sync

Embed PayHere into Master HRMS for Sri Lankan enterprises to handle HRIS SaaS subscriptions, employee training/welfare program collections, and LKR settlement reconciliation aligned with local statutory accounting ledgers.
