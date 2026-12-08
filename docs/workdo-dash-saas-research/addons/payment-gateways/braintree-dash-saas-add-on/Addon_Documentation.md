# Braintree — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/braintree-payment-gateway-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Braintree – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Braintree integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/braintree-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Braintree |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 751 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Braintree Add-On, sign up via Braintree Sandbox or Production portal to retrieve their Merchant ID, Public Key, and Private Key under API Settings, and save them under Super Admin Settings -> Braintree Settings or Company Login -> Settings -> Braintree Settings. When a company purchases a Dash SaaS plan or an end customer pays for a booking, spa gift card, event, or LMS course, the backend generates a client authorization token and renders Braintree's payment UI for card or PayPal selection. Upon payment-method nonce submission, Dash SaaS executes a server-side sale transaction via Braintree API, confirms real-time settlement status, and provisions the plan or service entitlement.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Braintree and Save Merchant ID, Public, and Private Keys"] --> B["Request Braintree Client Token on Checkout Load"]
  B --> C["Customer Enters Card or Authorizes PayPal Wallet"]
  C --> D["Receive Payment Method Nonce from Client UI"]
  D --> E["Server Submits Braintree Transaction Sale"]
  E --> F{"Braintree Processor Approved?"}
  F -->|"Settling or Authorized"| G["Confirm Plan, LMS, Event, or Spa Gift Card"]
  F -->|"Declined"| H["Show Processor Decline Reason and Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Credential Storage | Admin enters Merchant ID, Public Key, and Private Key in Braintree Settings and clicks Save | Persists API key triad to tenant settings store and activates Braintree in available checkout methods | Displays saved notification and exposes Braintree tab in Super Admin Plan or Company module checkouts |
| Client Token Initialization | User opens checkout modal and selects Braintree as payment method | Backend authenticates with Braintree SDK using Merchant ID and Private Key to mint a scoped Client Token | Mounts Braintree Drop-in UI displaying card inputs and PayPal/digital wallet buttons |
| Nonce Capture & Transaction Sale | Customer authorizes PayPal or submits card fields and clicks Pay | Client SDK returns one-time payment_method_nonce; server invokes Braintree Transaction.sale() with submitForSettlement=true | Returns transaction ID, updates order status to Paid in real time, and sends confirmation to customer |
| Subscription Plan Activation | Successful Braintree settlement on Super Admin plan purchase flow | Logs paid order under Super Admin plan ledger and assigns selected package tier to the company tenant | Refreshes tenant workspace with newly unlocked plan limits and add-on entitlements |
| AVS/CVV or Fraud Decline | Braintree gateway rejects sale due to CVV mismatch, processor decline, or risk threshold | Captures gatewayRejectionReason and processorResponseCode without altering order fulfillment state | Displays actionable card/wallet error message while preserving checkout form context |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, Canada, Australia, Singapore, Hong Kong SAR, Malaysia, New Zealand, and All European Countries

Supported Currencies: USD, EUR, GBP, CAD, AUD, NZD, HKD, CHF, NOK, SEK, JPY, ZAR, and More

### Benefits of Braintree Payment Gateway


#### Comprehensive Payment Security

Braintree safeguards every transaction with advanced encryption and industry-leading security features, ensuring that all payments processed through the platform remain fully protected and secure from unauthorized access.

#### Wide Range of Payment Methods

Customers can choose from multiple payment options, including credit and debit cards, bank transfers, and digital wallets, giving businesses the flexibility to accommodate diverse customer preferences and deliver a convenient checkout experience.

#### Global Payment Accessibility

With support across the United States, Europe, Asia Pacific, and beyond, Braintree enables businesses to accept payments from customers worldwide, removing geographical barriers and opening doors to a truly international customer base.

#### Seamless & Intuitive User Experience

Braintree’s smooth and well-designed payment flow minimizes friction at checkout, reducing drop-offs and ensuring customers can complete their transactions quickly and effortlessly every time.

#### Consistent Uptime & Reliable Support

Braintree delivers dependable system availability and responsive customer support, ensuring that payment operations remain uninterrupted and businesses can always count on a stable and trustworthy gateway experience.

### How to Access Braintree Add-On?

- Visit the WorkDo Dash website: Go to https://workdo.io/ to access the WorkDo Dash platform.
- Navigate to Dash SaaS Add-Ons: Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
- Discover Braintree Add-On: Browse the list of available Add-Ons and find the “Braintree Payment Gateway.”
- Activate the Add-On: Click the “Activate” button next to the Braintree Add-On to enable it for your WorkDo Dash account.

### How does Braintree Works?

Braintree integration in Dash SaaS enables businesses to accept online payments directly within their platform by connecting their Braintree account through the settings panel. Once integrated, users can offer customers a variety of payment options such as cards, bank transfers, and more, all processed securely via Braintree’s encrypted gateway. Transactions are automatically tracked and recorded within Dash SaaS, providing real-time visibility and simplifying financial management. The integration requires minimal setup and ensures a smooth, reliable, and secure payment experience for both businesses and their customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Braintree API credentials for plan payments
- Enable or disable Braintree as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Braintree Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Braintree for receiving payments from customers across multiple modules.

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

Company Login → Settings → Braintree Settings

#### Company-Level Capabilities:

- Configure Braintree API credentials
- Enable Braintree for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate Braintree API Credentials?

To integrate Braintree with WorkDo Dash, obtain API credentials from your Braintree Portal:

#### 1. Register an Account

- Visit the official Braintree Portal:
- Signup URL: https://apply.Braintreegateway.com/signup/sandbox
- Log in URL: https://sandbox.Braintreegateway.com/login
- Sign up for an account.

#### 2. Access Your API Credentials

- After logging in, navigate to your settings from the header menu.
- Locate the “API” section.
- Obtain your Merchant ID, Public Key, and Private Key.

#### 3. Configure Braintree Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 4. Set Up Braintree Gateway :

- Scroll down the page until you find the Braintree Gateway option.
- Click on the Braintree Gateway to access its configuration settings.

#### 5. Enter Required Details :

- In the Braintree settings, provide the following essential details :
- Braintree Merchant ID
- Braintree Public Key
- Braintree Private Key

- **UI Screenshot:** `braintree-dash1.webp` — braintree ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/braintree-dash/braintree-dash1.webp))

- **UI Screenshot:** `braintree-dash2.webp` — braintree ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/braintree-dash/braintree-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the Braintree Payment Gateway within your Dash SaaS platform.

This detailed documentation overviews Braintree Payment Integration, its benefits, and the integration process. By integrating Braintree, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Braintree Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Braintree Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product showcase screenshots and 2 guide visuals outline a standard Settings -> Braintree Settings configuration panel capturing Merchant ID, Public Key, and Private Key alongside an enable switch, plus checkout views showing Braintree's clean Drop-in payment interface. Notably, the settings UI documentation skips an explicit Sandbox/Production mode selector and omits currency-specific Merchant Account ID fields, even though Braintree's own signup guide differentiates sandbox and production portals. The intro text also swaps the labels for Supported Countries and Supported Currencies, indicating editorial oversight in storefront copy.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details : | `braintree-dash1.webp` | braintree | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/braintree-dash/braintree-dash1.webp) |
| 2 | 5. Enter Required Details : | `braintree-dash2.webp` | braintree | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/braintree-dash/braintree-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Braintree Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Braintree Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Environment Selector and Per-Currency Merchant Account ID Mapping

Braintree requires a distinct Merchant Account ID (distinct from Merchant ID) for each settlement currency (e.g., USD vs EUR vs GBP). Add a Sandbox/Production toggle and a currency-to-MerchantAccountId mapping table so multi-currency companies do not fail with currency-mismatch errors.

### 6.2 [Workflow & Automation] Upgrade Super Admin One-Time Plans to Braintree Vault & Subscriptions API

Dash SaaS currently treats Braintree plan payments as one-time purchases. Leverage Braintree's Payment Method Vault and Recurring Billing Subscriptions API with subscription_charged_successfully/unsuccessfully webhooks to automate SaaS plan renewals and dunning.

### 6.3 [Security & Compliance] Mandate 3D Secure 2 (SCA) and Webhook Signature Verification

Enable Braintree 3D Secure 2 (verifyCard) automatically for European EEA/UK cards to satisfy PSD2 Strong Customer Authentication, and verify Braintree bt_signature/bt_payload webhooks for chargeback dispute alerts (dispute_opened/won/lost).

### 6.4 [UX & UI] Expose Venmo, Apple Pay, and Google Pay Toggles in Drop-in Config

Allow Company Admins to individually enable PayPal Pay Later, Venmo (US), Apple Pay, and Google Pay inside Braintree Settings and auto-verify domain association files for Apple Pay directly from the admin panel.

### 6.5 [Master HRMS Integration] Unified Global Multi-Entity HRIS Subscription & Training Billing

Bind Braintree Merchant Account IDs to Master HRMS legal entities so multinational HR deployments can bill regional subsidiaries, collect external academy/LMS tuition via PayPal or cards, and reconcile settlement batches automatically by entity currency.
