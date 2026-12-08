# 2Checkout — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/2checkout-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | 2Checkout – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage 2Checkout integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/2checkout-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TwoCheckout |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 764 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, PayPal, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the 2Checkout Add-On (introduced v4.4, updated v7.4 and v8.2), sign in to their Verifone/2Checkout Merchant Control Panel (referencing verifone.cloud/docs/2checkout/API-Integration) to retrieve their Merchant Code, Private Key, and Secret Key, and enter all three under Settings -> 2Checkout Settings for Super Admin or Company scope. When a global tenant purchases a subscription plan or a customer checks out a booking, LMS course, event, hotel room, laundry order, or Beauty Spa Gift Card, Dash SaaS initializes a 2Checkout/Verifone checkout session in the customer's local currency/language, captures payment via card or PayPal, verifies completion via Verifone API/callback, and activates the Dash SaaS order and receipt.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate 2Checkout Add-On"] --> B["Configure Merchant Code, Private Key & Secret Key in Settings"]
  B --> C["Global Buyer Initiates Plan, Booking, Hotel, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Initializes 2Checkout Hosted/Inline Session in 100+ Currencies"]
  D --> E["Buyer Completes Localized Card or PayPal Checkout in 30+ Languages"]
  E --> F{"Verifone/2Checkout API & Signature Verification"}
  F -->|"COMPLETE / AUTHRECEIVED"| G["Activate Plan or Confirm Booking/Hotel/Gift Card & Sync Order"]
  F -->|"DECLINED / FRAUD REVIEW"| H["Hold Fulfillment & Display Checkout Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Verifone/2Checkout Credential Setup | Admin enters Merchant Code, Private Key, and Secret Key in Settings -> 2Checkout Settings and clicks Save | Stores 2Checkout/Verifone API credentials scoped to Super Admin or Company tenant and activates the gateway | Displays saved confirmation and reveals 2Checkout across global Plan and service checkout screens |
| Localized Global Checkout Launch | International customer selects 2Checkout on a Plan, Booking, Hotel reservation, LMS course, or Beauty Spa Gift Card | Builds 2Checkout ConvertPlus / 2Pay.js / API payment payload with local currency, language, and signed parameters | Presents localized 2Checkout hosted or inline payment UI accepting international cards and PayPal |
| Order Verification & Fulfillment | 2Checkout approves payment and returns RefNo/order status to Dash SaaS | Verifies order completion via 2Checkout REST API / HMAC signature and matches against Dash SaaS order ID | Marks order Paid, upgrades tenant plan or confirms booking/hotel/Gift Card, and logs Verifone RefNo |
| Fraud Hold or Card Decline | 2Checkout anti-fraud review flags cross-border order or issuer declines payment | Retains Pending/Failed state without prematurely unlocking digital LMS courses or SaaS plans | Displays clear payment status message informing buyer of decline or pending fraud verification |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, Canada, United Kingdom, Australia, Brazil, India, South Africa, and Many More

Supported Currencies: USD (United States Dollar), CAD (Canadian Dollar), AUD (Australian Dollar), EUR (Euro), and Many More

### Benefits of 2Checkout Payment Gateway


#### Versatile Payment Model Support

2Checkout is seamlessly integrated with multiple WorkDo Dash modules such as Plan, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management. It accommodates one-time payments, subscriptions, and recurring billing arrangements, giving businesses the flexibility to structure their payment offerings in a way that best suits their products and services.

#### Globally Localized Checkout Experience

With support for over 30 languages and more than 100 currencies, 2Checkout delivers a checkout experience that feels native and familiar to customers around the world, helping businesses improve conversion rates across diverse markets.

#### Fully Customizable Checkout Options

Businesses can choose from hosted checkout, inline checkout, or API-driven checkout to create a payment experience that aligns perfectly with their brand identity and meets their specific user experience requirements.

#### Flexible Merchant Payout Methods

Merchants have the freedom to receive their funds through bank transfer, Payoneer, or wire transfer in multiple currencies, making it easy to manage earnings regardless of where the business is based.

### How to Access 2Checkout Add-On?

Ready to enhance your online payment capabilities with 2Checkout? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover 2Checkout: Navigate to the “Dash SaaS Add-Ons” section and locate the “2Checkout Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the 2Checkout Add-On to enable it for your WorkDo Dash account.

### How does 2Checkout work?

2Checkout is an all-in-one payment gateway that enables businesses to accept online payments globally. After signing up, merchants can integrate 2Checkout with their website or online store using plugins or APIs. When a customer makes a purchase, they are directed to a secure checkout page (hosted or inline), where they can pay using various methods like credit/debit cards, PayPal, or local payment options. The platform handles the transaction securely, applies taxes if needed, and confirms payment in real time. Funds are then processed and transferred to the merchant’s bank account on a scheduled payout basis. Additionally, 2Checkout offers tools for subscription billing, fraud prevention, compliance, and reporting — all accessible through a user-friendly merchant dashboard.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure 2Checkout API keys for plan payments
- Enable or disable 2Checkout as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → 2Checkout Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure 2Checkout for receiving payments from customers across multiple modules.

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

Company Login → Settings → 2Checkout Settings

#### Company-Level Capabilities:

- Configure 2Checkout API credentials
- Enable 2Checkout for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate 2Checkout API Keys?

To integrate 2Checkout into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your 2Checkout account or create one if you don’t have an account yet.
- Obtain comprehensive information about 2Checkout.
- To learn how to generate the secret key, you can follow this link: https://verifone.cloud/docs/2checkout/API-Integration

#### 2. Configure 2Checkout Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up 2Checkout Gateway:

- Scroll down the page until you find the 2Checkout Gateway option.
- Click on the 2Checkout Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Merchant Code
- Private Key
- Secret Key

- **UI Screenshot:** `2checkout-dash1.webp` — 2checkout Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/2checkout-dash/2checkout-dash1.webp))

- **UI Screenshot:** `2checkout-dash2.webp` — 2checkout Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/2checkout-dash/2checkout-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the 2Checkout Payment Gateway within your (Product Name) platform.

This detailed documentation overviews 2Checkout Payment Integration, its benefits, and the integration process. By integrating 2Checkout, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The 2Checkout Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the 2Checkout Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 doc screenshots, 2Checkout Settings collects Merchant Code, Private Key, and Secret Key. Notably, it omits a Demo/Sandbox mode toggle, a Buy-Link Secret Word (required for ConvertPlus signed links), and an INS/LCN webhook endpoint setup for asynchronous Verifone order/subscription notifications.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `2checkout-dash1.webp` | 2checkout Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/2checkout-dash/2checkout-dash1.webp) |
| 2 | 4. Enter Required Details: | `2checkout-dash2.webp` | 2checkout Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/2checkout-dash/2checkout-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 June 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : 2 Checkout Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : 2Checkout Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Buy-Link Secret Word & HMAC-SHA256/SHA3 INS/LCN Webhook Validation

Modern Verifone/2Checkout ConvertPlus requires a Buy-Link Secret Word to sign checkout links (preventing price tampering) and signs Instant Notification Service (INS) & License Change Notification (LCN) webhooks with HMAC-SHA256/SHA3; add these fields and verify `HASH` signatures server-side.

### 6.2 [Architecture & API] Add Explicit Demo/Sandbox Mode Toggle & Upgrade to 2Pay.js v2 Tokenization

Provide a clear Sandbox/Demo Mode toggle in Settings so admins test without real charges, and ensure inline card capture uses Verifone's 2Pay.js client tokenizer (PCI SAQ-A) with 3DS 2.x challenge handling.

### 6.3 [Workflow & Automation] Leverage 2Checkout Merchant-of-Record Tax/VAT & LCN Recurring Subscriptions

For global SaaS plans sold into 200+ countries, let 2Checkout's Merchant-of-Record engine calculate and remit cross-border VAT/GST/US sales tax automatically and synchronize LCN subscription renewal/churn webhooks directly with WorkDo tenant plan expiry.

### 6.4 [UX & UI] Expose Checkout Mode Selector (Hosted ConvertPlus vs. Inline) & Auto-Language Pass-Through

Allow Company Admins to toggle between Hosted ConvertPlus and Inline Checkout as advertised in docs, and forward the active user's Dash SaaS locale so 2Checkout renders natively in 30+ languages.

### 6.5 [Master HRMS Integration] Sync Multi-Currency Verifone Payouts & Cross-Border Sales Tax Liability into HRMS Finance

In Master HRMS for global SaaS/digital companies, map Verifone RefNo settlements (including Payoneer/wire payout batches and Merchant-of-Record remitted taxes) into multi-currency revenue recognition schedules.
