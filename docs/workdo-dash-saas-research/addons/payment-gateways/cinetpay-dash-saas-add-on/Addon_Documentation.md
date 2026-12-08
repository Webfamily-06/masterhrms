# CinetPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/cinetpay-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | CinetPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage CinetPay payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/cinetpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CinetPay |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 667 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Refund, Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the CinetPay Add-On (introduced v3.9, updated v7.4 and v8.2), administrators register on cinetpay.com and retrieve their API Key and Site ID from the Integrations section. In Dash SaaS, Super Admins and Company Admins open Settings -> CinetPay Settings, enter API Key and Site ID, and save. When a tenant buys a subscription plan or a customer checks out a booking, LMS course, event ticket, laundry order, or Beauty Spa Gift Card in XOF/XAF/GNF/CDF/USD/EUR, Dash SaaS calls CinetPay's Payment Init API, redirects the user to CinetPay's seamless mobile money/card checkout, verifies payment via CinetPay's Check Status API/notify webhook, and confirms the order immediately.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate CinetPay Add-On"] --> B["Enter CinetPay API Key & Site ID in Super Admin or Company Settings"]
  B --> C["User Initiates XOF/XAF Plan, Booking, LMS, Event, or Spa Gift Card"]
  C --> D["Dash SaaS Calls CinetPay Payment Init API Rounded to Multiple of 5"]
  D --> E["Redirect Buyer to CinetPay Seamless Mobile Money & Card Checkout"]
  E --> F["Notify Webhook Triggers Server CinetPay /v2/payment/check Verification"]
  F -->|"ACCEPTED"| G["Update Dash Ledger & Confirm Plan, Booking, Event, or Gift Card"]
  F -->|"REFUSED / WAITING"| H["Hold Entitlement & Log Mobile Money Failure"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| CinetPay Credentials Setup | Admin enters API Key and Site ID in Settings -> CinetPay Settings and clicks Save | Stores apikey and site_id scoped to Super Admin or Company tenant and activates CinetPay | Displays saved confirmation and reveals CinetPay across configured Francophone Africa modules |
| Seamless Checkout Initialization | Customer selects CinetPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Calls POST https://api-checkout.cinetpay.com/v2/payment with apikey, site_id, transaction_id, amount, currency (XOF/XAF/etc.), and notify_url/return_url | Redirects buyer to CinetPay payment_url displaying country-relevant Mobile Money operators (Orange Money, MTN MoMo, Moov, Wave) and bank cards |
| Status Check & Settlement Confirmation | Customer confirms Mobile Money USSD PIN and CinetPay triggers notify_url / return_url | Calls POST /v2/payment/check with apikey, site_id, and transaction_id to validate status === 'ACCEPTED' and exact amount | Marks Dash SaaS order Paid, unlocks tenant plan or confirms booking/event/Gift Card, and emits confirmation receipt |
| Mobile Money Timeout or Card Field Rejection | Customer misses USSD approval window or CinetPay rejects invalid amount multiple / missing card customer metadata | Receives REFUSED or error code from CinetPay API without activating service | Displays clear payment failure alert allowing buyer to retry with another mobile wallet or card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Ivory Coast, Senegal, Mali, Burkina Faso, Benin, Guinea, Togo, Niger, Cameroon

Supported Currency: XOF, XAF, USD, EUR, GNF, CDF

### Benefits of CinetPay Payment Gateway


#### Versatile Payment Method Support

CinetPay gives customers the freedom to pay using their preferred method, whether that is a credit or debit card, net banking, UPI, or a digital wallet, ensuring a flexible and accommodating checkout experience for every type of user.

#### Faster & Smoother Checkout

With quick UPI flows and saved card options, CinetPay significantly reduces the time customers spend at checkout, leading to fewer abandoned transactions and a more satisfying overall payment experience.

#### Instant Transaction Status Updates

Both merchants and customers receive real-time confirmations for every successful or failed transaction, keeping all parties informed and eliminating uncertainty throughout the payment process.

#### PCI-DSS Compliant Security

CinetPay adheres to PCI-DSS compliance standards and applies strong encryption to every transaction, providing businesses and their customers with a trustworthy and well-protected payment environment.

#### Simplified Refund & Dispute Handling

Merchants can initiate refunds and manage chargebacks directly from their dashboard, making post-payment processes straightforward and reducing the administrative burden associated with transaction disputes.

### How to Access CinetPay Add-On?

- Visit the WorkDo Dash website: Go to https://workdo.io/ to access the WorkDo Dash platform.
- Navigate to Dash SaaS Add-Ons: Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
- Discover CinetPay Add-On: Browse the list of available Add-Ons and find the “CinetPay Payment Gateway.”
- Activate the Add-On: Click the “Activate” button next to the CinetPay Add-On to enable it for your WorkDo Dash account.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure CinetPay API keys for plan payments
- Enable or disable CinetPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → CinetPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure CinetPay for receiving payments from customers across multiple modules.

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

Company Login → Settings → CinetPay Settings

#### Company-Level Capabilities:

- Configure CinetPay API keys
- Enable CinetPay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate CinetPay API Keys?

To integrate CinetPay into your (Product Name), follow the steps below:

#### 1. Generate API Key:

To integrate CinetPay with WorkDo Dash, you need to obtain credentials from your CinetPay merchant dashboard. Follow these steps:

##### 1. Register a Developer Account

- Visit the official CinetPay site: https://www.cinetpay.com
- Sign up for a merchant account.

##### 2. Access Your Sandbox Credentials

- After logging in, navigate to the “Integrations” section.
- Copy the provided API Key and Site ID.

#### 2. Configure CinetPay Gateway :

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up CinetPay Gateway:

- Scroll down the page until you find the CinetPay Gateway option.
- Click on the CinetPay Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- API Key and Site ID

- **UI Screenshot:** `cinetpay-dash1.webp` — cinetpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cinetpay-dash/cinetpay-dash1.webp))

- **UI Screenshot:** `cinetpay-dash2.webp` — cinetpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cinetpay-dash/cinetpay-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the CinetPay Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of the CinetPay Payment Gateway Add-On, its CinetPays, and the Add-On process. By integrating the CinetPay Payment Gateway, businesses in Bahrain can offer their customers a secure and efficient payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The CinetPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the CinetPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 doc images, CinetPay Settings captures API Key and Site ID cleanly, without a Sandbox toggle or Secret Key input. Notably, the documentation suffers from two glaring template copy-paste leaks: Benefits headings cite Indian 'UPI flows' instead of Francophone Mobile Money (Orange Money/MTN/Wave), and the closing paragraph says 'businesses in Bahrain' (leaked from the Benefit gateway guide).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `cinetpay-dash1.webp` | cinetpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cinetpay-dash/cinetpay-dash1.webp) |
| 2 | 5. Enter Required Details: | `cinetpay-dash2.webp` | cinetpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cinetpay-dash/cinetpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 April 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : CinetPay Updated
- **v3.9** (April 18th 2024) [Added]: Add-on : CinetPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Enforce XOF/XAF Multiple-of-5 Rounding & Mandatory Card Billing Metadata

CinetPay strictly rejects XOF/XAF/GNF transactions whose integer amount is not a multiple of 5 (except USD) and requires customer_address, customer_city, customer_country, customer_state, and customer_zip when `channels=ALL` includes cards; enforce pre-flight validation and rounding rules.

### 6.2 [Security & Compliance] Add Secret Key Field for HMAC-SHA256 x-token Webhook Validation

Add CinetPay's Secret Key to Settings and validate the `x-token` HMAC-SHA256 header on `notify_url` POST webhooks alongside mandatory `/v2/payment/check` verification before granting plan or booking access.

### 6.3 [UX & UI] Localize Checkout to French (lang=fr), Surface Mobile Money Operators & Fix Docs

Pass `lang: 'fr'` automatically for Francophone workspaces, allow selecting `channels` (`MOBILE_MONEY`, `CREDIT_CARD`, `WALLET`, `ALL`), and scrub erroneous 'UPI' and 'Bahrain' boilerplate from UI/help docs.

### 6.4 [Workflow & Automation] Wire In-App Dispute Tracking & CinetPay Transfer API for Mobile Money Refunds

Documentation highlights Refund & Dispute Handling; implement operator-aware refund workflows using CinetPay Transfer/Disbursement APIs since West African Mobile Money rails often require outbound payout refunds rather than card reversals.

### 6.5 [Master HRMS Integration] Pair CinetPay Collections with CinetPay Mass Transfer for WAEMU/CEMAC Payroll

In Master HRMS for Ivory Coast, Senegal, Cameroon, and Mali employers, leverage CinetPay's Transfer API to disburse employee salaries and field per-diems directly to Orange Money, MTN MoMo, and Wave wallets in XOF/XAF.
