# Checkout Payment — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/checkout-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Checkout – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Checkout integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/checkout-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Checkout |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 763 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate, Create, Assign |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a merchant account at checkout.com, navigate to Developers -> Keys to generate a Secret Key assigned to a specific Processing Channel, and enter Mode, Secret API Key, and Channel ID under Super Admin Settings -> CheckOut Payment Settings or Company Login -> Settings -> System Settings -> CheckOut Payment Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates a Checkout.com payment session scoped to the configured Channel ID and Sandbox/Live environment. Upon card authorization and 3DS verification, Checkout.com confirms payment in real time and Dash SaaS updates the order ledger and fulfills the purchase.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Checkout Payment Add-On"] --> B["Save Mode, Secret API Key, and Processing Channel ID"]
  B --> C["Create Checkout.com Payment Session or Token"]
  C --> D["Customer Submits Card via Checkout Flow and 3DS2"]
  D --> E["Submit Authorized Request to Checkout.com NAS API"]
  E --> F{"Payment Approved and Captured?"}
  F -->|"Approved"| G["Reconcile Ledger and Unlock Plan, LMS, or Booking"]
  F -->|"Declined or 3DS Failed"| H["Log Response Summary Code and Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Checkout.com NAS Setup | Admin selects Sandbox/Live Mode and saves Secret API Key and Processing Channel ID | Stores mode-aware NAS credentials targeting api.sandbox.checkout.com or api.checkout.com | Displays saved confirmation and activates Checkout Payment across enabled modules |
| Payment Session / Hosted Page Initiation | Customer clicks Pay via Checkout Payment on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Calls Checkout.com Payments/Hosted Payments API with Bearer Secret Key, `processing_channel_id`, minor-unit amount, and currency | Presents Checkout.com payment flow and handles 3D Secure 2 authentication redirect when required |
| Real-Time Capture & Reconciliation | Checkout.com approves authorization and returns `approved: true` with action/payment ID | Logs Checkout.com `id` (`pay_...`) and `reference`, marks Dash SaaS transaction Paid, and triggers fulfillment | Updates tenant payment dashboard automatically and activates booking, course, or subscription |
| Channel Mismatch or Issuer Decline | Currency is unsupported by the assigned `processing_channel_id` or card issuer returns soft/hard decline | Captures Checkout.com `response_code` (e.g., `20005` Do Not Honor) without fulfilling order | Shows clear decline banner and preserves unpaid invoice state for retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States, Germany, France, Italy, Spain, Netherlands, United Kingdom, Australia, Canada, India, China

Supported Currency: USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and more.

### Benefits of CheckOut Payment Gateway


#### Secure Transactions

CheckOut Payment uses encrypted technology and fraud prevention systems to ensure safe and secure transactions, giving both merchants and customers peace of mind.

#### Multiple Payment Methods

Customers can pay using mobile money (EcoCash, OneMoney), Visa/Mastercard, and more, offering flexibility and convenience for various user preferences.

#### Automatic Payment Reconciliation

Payment statuses are automatically updated in systems like Dash SaaS, minimizing manual intervention and reducing administrative overhead.

#### Real-Time Payment Processing

Transactions are processed instantly, enabling fast payment confirmation and reducing delays in order fulfillment or service delivery.

### How to Access CheckOut Payment Add-On?

Ready to enhance your online payment capabilities with CheckOut Payment? Follow these simple steps to get started:

- Visit WorkDo Website: Go to https://www.workdo.io to access the WorkDo Dash platform.
- Navigate to Dash SaaS Add-Ons: Explore the “Dash SaaS Add-Ons” section to view all available integrations.
- Discover Checkout Add-On: Browse the Add-Ons list and locate “Checkout Payment Gateway.”
- Activate the Add-On: Click the “Activate” button next to the CheckOut Payment Add-On to enable it for your WorkDo Dash account.

Once activated, Checkout becomes available across supported modules based on permissions and settings.

### How Does CheckOut Payment Work?

Checkout.com integrates with Dash SaaS to offer a secure and scalable payment solution for businesses operating globally. By enabling the Checkout Payment Add-On and configuring API credentials, administrators can accept a variety of payment methods, including credit/debit cards, ACH, Apple Pay, Google Pay, and local alternatives. This integration supports both recurring subscription payments and one-time transactions, such as invoices and retainers, ensuring a seamless payment experience for users. Checkout.com’s robust security features, including PCI DSS compliance and advanced fraud protection, safeguard all transactions, while its intuitive interface simplifies payment management for businesses and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure CheckOut Payment API credentials for plan payments
- Enable or disable CheckOut Payment as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → CheckOut Payment Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure CheckOut Payment for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → CheckOut Payment Settings

#### Company-Level Capabilities:

- Configure CheckOut Payment API credentials
- Enable CheckOut Payment for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate a Key


#### 1. Generate API Key:

To integrate Checkout Payment with WorkDo Dash, obtain API credentials from your BlueSnap Merchant Portal:

##### 1. Register a Developer Account

- Visit the official Checkout.com site: https://www.checkout.com
- Sign up for a merchant account: https://www.checkout.com/docs/business-operations/use-the-dashboard/developers?utm_source=chatgpt.com

##### 2. Access Your API Credentials

- After logging in, navigate to Developers → Keys.
- Click on Create a new key.
- Select the type of key you want to create (e.g., Secret Key).
- Assign the key to the appropriate processing channel.
- Copy and securely store your Secret API Key and Processing Channel ID.

> [!NOTE]
> Note: For detailed information on generating and managing API keys, refer to Checkout.com’s official documentation: Generate and manage API keys in the Dashboard Checkout.com

#### 2. Configure CheckOut Payment Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up CheckOut Payment Gateway:

- Scroll down the page until you find the CheckOut Payment Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- Mode, Secret API Key and Channel ID.

- **UI Screenshot:** `checkout-dash1.webp` — checkout integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/checkout-dash/checkout-dash1.webp))

- **UI Screenshot:** `checkout-dash2.webp` — checkout integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/checkout-dash/checkout-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the CheckOut Payment Payment Gateway within your platform.

This process will enable you to seamlessly integrate CheckOut Payment as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The CheckOut Payment Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the CheckOut Payment Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 guide visuals display a three-field settings card (`Mode`, `Secret API Key`, `Channel ID`) nested under System Settings on the Company side. Crucially, the Checkout Payment documentation suffers from severe copy-paste contamination across four sections: Benefits erroneously cites 'mobile money (EcoCash, OneMoney)' from Paynow, Step 1 instructs admins to 'obtain API credentials from your BlueSnap Merchant Portal' and contains a raw `?utm_source=chatgpt.com` tracking parameter, Step 4 mentions 'Patnow Gateway', and Step 6 claims 'online payments in various cryptocurrencies'—while omitting `Public Key` (required for Checkout.com Frames/Flow client tokenization) and `Webhook Signature Key`.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `checkout-dash1.webp` | checkout integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/checkout-dash/checkout-dash1.webp) |
| 2 | 5. Enter Required Details: | `checkout-dash2.webp` | checkout integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/checkout-dash/checkout-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Checkout Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : Checkout Payment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Public Key (Frames/Flow Tokenization) & Cko-Signature Webhook Verification

Add Checkout.com's `Public Key` (enabling PCI SAQ-A Checkout Flow/Frames card tokenization) and `Webhook Signature Key` so inbound `payment_captured`, `payment_declined`, and `dispute_received` webhooks are verified via HMAC-SHA256 `Cko-Signature` headers.

### 6.2 [Architecture & API] Support Checkout.com NAS OAuth2 Client Credentials & Multi-Channel Currency Routing

Checkout.com's modern NAS API favors OAuth2 (`client_id`/`client_secret`) with scoped gateway/flow permissions alongside Processing Channel IDs bound per legal entity or currency. Support OAuth token refresh and map currencies to specific `processing_channel_id` values.

### 6.3 [Workflow & Automation] Implement Async Capture, Void, Partial Refund & 3DS2 Challenge Orchestration

Handle 3DS2 (`status: Pending` + `_links.redirect.href`) reliably for EU/UK PSD2 compliance, and wire `POST /payments/{id}/refunds` and `/voids` directly into Dash SaaS booking and spa gift card cancellation controls.

### 6.4 [UX & UI] Purge Copy-Paste Documentation Errors & Add Channel-Currency Validator

Remove erroneous EcoCash/BlueSnap/Patnow/cryptocurrency copy and ChatGPT UTM query strings from admin help guides, and validate `processing_channel_id` connectivity on Save.

### 6.5 [Master HRMS Integration] High-Volume Multinational Enterprise HRIS Billing & Entity-Isolated Channels

Connect Checkout.com's multi-channel NAS architecture into Master HRMS so global enterprises assign separate Processing Channel IDs per regional subsidiary, maximizing approval rates and automating multi-currency AR reconciliation.
