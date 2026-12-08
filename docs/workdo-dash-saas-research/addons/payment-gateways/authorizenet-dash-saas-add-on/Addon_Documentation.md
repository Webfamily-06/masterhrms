# AuthorizeNet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/authorize-net-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Authorize.Net – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Authorize.Net payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/authorize-net-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AuthorizeNet |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 614 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the AuthorizeNet Add-On (introduced v3.4), administrators log into their Authorize.Net Merchant Interface to generate an API Login ID and Transaction Key (referencing developer.authorize.net). Under Settings -> Payment Settings -> AuthorizeNet Gateway in Super Admin or Company scope, they choose Sandbox or Live mode, enter Merchant Login ID and Merchant Transaction Key, and save. When a tenant purchases a subscription plan or a customer pays a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS submits an authorized payment request to Authorize.Net's API/hosted checkout, evaluates the transaction response code, records the Authorize.Net transId in Dash SaaS, and activates the plan or customer service.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Authorize.Net Add-On"] --> B["Configure Sandbox/Live Mode, Login ID & Transaction Key"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Submits Payment Transaction / Hosted Form Request"]
  D --> E["Authorize.Net Performs AVS, CVV, Fraud Filter & Card Authorization"]
  E --> F{"Response Code 1 Approved?"}
  F -->|"Approved"| G["Save transId, Mark Paid & Activate Plan, Retainer, or Booking"]
  F -->|"Declined / Held for Review"| H["Log Reason Code & Prompt Card Retry or Fraud Review"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Authorize.Net Merchant Setup | Admin selects Sandbox or Live mode, inputs Merchant Login ID and Merchant Transaction Key, and clicks Save | Stores merchantAuthentication credentials and binds apitest.authorize.net or api.authorize.net endpoints | Displays saved confirmation and adds Authorize.Net as a checkout option across enabled modules |
| Transaction Authorization | Customer submits card checkout via Authorize.Net for a Plan, Retainer, Booking, LMS course, or Gift Card | Transmits authCaptureTransaction (or Accept Hosted token) request with order total, currency, and billing metadata | Authorize.Net evaluates AVS/CVV/AFDS rules and returns responseCode (1=Approved, 2=Declined, 3=Error, 4=Held for Review) |
| Approved Settlement Sync | Authorize.Net returns responseCode 1 with transId and authCode | Persists transId into Dash SaaS Account/order tables and updates subscription or service entitlement | Marks order/retainer Paid, unlocks tenant plan or confirms booking/Gift Card, and displays approval receipt |
| AFDS Fraud Hold or AVS/CVV Decline | Authorize.Net returns responseCode 2 (Declined) or 4 (Held for Review) | Aborts immediate fulfillment, records AVS/CVV error message, and flags held transactions for merchant review | Displays clear payment decline or review-pending notice without activating plan or booking |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States, Canada, Eurozone, United Kingdom, Switzerland, Denmark, Norway, Poland, Sweden, Australia (via AU MSP).

Supported Currency: USD, CAD, EUR, GBP, CHF, DKK, NOK, PLN, SEK, AUD.

### Benefits of AuthorizeNet Payment Gateway

Secure Transactions: Prioritize security with AuthorizeNet’s advanced features, ensuring the safety of online payments.

Payment Versatility: AuthorizeNet supports multiple payment methods, allowing customers to choose the most convenient.

Global Trust: Leveraging AuthorizeNet’s strong reputation and proven track record fosters trust in online transactions.

Convenience and Reliability: Enjoy a seamless integration process, user-friendly interface, and dependable customer support, enhancing the overall payment experience.

### How to Access AuthorizeNet Add-On?

Ready to enhance your online payment capabilities with AuthorizeNet? Follow these simple steps to get started:

Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.

Discover AuthorizeNet: Navigate to the “Dash SaaS Add-Ons” section and locate the “AuthorizeNet Add-On”.

Activate the Add-On: Click the “Activate” button next to the AuthorizeNet Add-On to enable it for your WorkDo Dash account.

### How AuthorizeNet Works?

AuthorizeNet operates as a trusted payment gateway seamlessly integrated with your online platform. Customers have the flexibility to choose their preferred payment method, and Authorize.net securely processes transactions with utmost security and reliability. The platform’s intuitive interface and dedicated customer support further elevate the payment experience, solidifying its position as the preferred choice for merchants seeking seamless transaction processing.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers, and payments refer to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Event Management
- Parking Slot Bookings
- Hotel & Room Management (Holidayz)
- More+

### How to Generate Key?


#### 1. Generate API Key:

- Log in to your AuthorizeNet account or create one if you don’t have an account yet.
- Obtain comprehensive information about AuthorizeNet.
- Proceed to generate your API key by visiting: https://developer.authorize.net/api/reference/index.html#payment-transactions

#### 2. Configure AuthorizeNet Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up AuthorizeNet Gateway:

- Scroll down the page until you find the AuthorizeNet Gateway option.
- Click on the AuthorizeNet Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- AuthorizeNet Mode (Sandbox or Live)
- Merchant Login ID: Input your AuthorizeNet Merchant ID.
- Merchant Transaction Key: Enter your AuthorizeNet Merchant Transaction Key.

- **UI Screenshot:** `authorizenet-dash1.webp` — authorizenet integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/authorizenet-dash/authorizenet-dash1.webp))

- **UI Screenshot:** `authorizenet-dash2.webp` — authorizenet integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/authorizenet-dash/authorizenet-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the AuthorizeNet Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of AuthorizeNet Payment Integration, its benefits, and the integration process. By integrating AuthorizeNet, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The AuthorizeNet Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the AuthorizeNet Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation images, AuthorizeNet Settings exposes Mode (Sandbox/Live), Merchant Login ID, and Merchant Transaction Key. Crucially, it lacks a Public Client Key field (required for PCI SAQ-A Accept.js client-side card tokenization) and a Signature Key field (required for SHA-512 webhook verification), suggesting either direct server-side PAN posting (higher PCI SAQ-D scope) or basic Accept Hosted without webhook sync.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `authorizenet-dash1.webp` | authorizenet integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/authorizenet-dash/authorizenet-dash1.webp) |
| 2 | 5. Enter Required Details: | `authorizenet-dash2.webp` | authorizenet integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/authorizenet-dash/authorizenet-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 30 January 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Authorize.Net Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Public Client Key for Accept.js / Accept Hosted Tokenization (Reduce PCI to SAQ-A)

Add a Public Client Key input and tokenize card details in the browser via Authorize.Net Accept.js (opaqueData) or Accept Hosted iFrame so raw PAN/CVV numbers never touch the Dash SaaS server.

### 6.2 [Architecture & API] Add Signature Key & Handle Held-for-Review (Code 4) Webhook Transitions

Add Authorize.Net's Signature Key in Settings and verify the X-ANET-Signature HMAC-SHA512 header on net.authorize.payment.fraud.approved, void.created, and refund.created webhooks so AFDS-held transactions reconcile automatically.

### 6.3 [Workflow & Automation] Integrate ARB (Automated Recurring Billing) & CIM Customer Profiles

Leverage Authorize.Net Customer Information Manager (CIM) payment profiles and ARB subscriptions to automate recurring USD/CAD SaaS tenant plans and saved-card retainer billing plus eCheck (ACH) support.

### 6.4 [UX & UI] Enable Smart Void vs. Refund Actions Based on Batch Settlement Status

Authorize.Net requires voidTransaction before daily batch cutoff and refundTransaction (with last 4 digits) after settlement; expose a unified Cancel/Refund button in Dash SaaS that checks getTransactionDetails automatically.

### 6.5 [Master HRMS Integration] Support US/Canadian ACH eCheck Collections & Automated Merchant Batch Reconciliation

In Master HRMS for North American clients, pair Authorize.Net eCheck/card receipts with GetSettledBatchList API reconciliation so daily merchant deposits match GL bank feeds to the penny.
