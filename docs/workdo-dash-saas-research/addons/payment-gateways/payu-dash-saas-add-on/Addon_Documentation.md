# PayU — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payu-payment-gateway-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayU – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage PayU payment gateway in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payu-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayU |
| **Documented Sections** | 25 |
| **Documentation Word Count** | 756 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Refund, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by registering on the PayU Developer Portal (docs.payu.in) to obtain Merchant Key/ID, Salt Key, Client ID, and Client Secret in Sandbox or Live mode, then saving those fields under Super Admin Settings -> PayU Settings or Company Login -> Settings -> PayU Settings. At checkout for a SaaS plan, booking, spa gift card, or LMS course, Dash SaaS generates a cryptographically hashed PayU payment request and directs the customer to pay via UPI, EMI, Net Banking, wallets, or saved cards. Once PayU confirms authorization in real time, the callback updates the Dash SaaS payment status, unlocks the service or plan, and records the transaction for downstream refund or dispute tracking.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayU Add-On"] --> B["Configure Mode, Merchant ID, Salt, Client ID, and Secret"]
  B --> C["Customer Selects PayU at Plan or Service Checkout"]
  C --> D["Compute SHA-512 Request Hash and Open PayU Checkout"]
  D --> E["Payer Completes UPI, EMI, Net Banking, or Card Auth"]
  E --> F{"Verify Reverse SHA-512 Hash and Status?"}
  F -->|"Success"| G["Update Order Status and Activate Plan or Booking"]
  F -->|"Failed or Pending"| H["Log Failure Code and Allow Retry or Refund Sync"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PayU API Configuration | Admin enters Mode, Merchant ID, Salt Key, Client ID, and Client Secret and submits PayU Settings | Stores mode-aware credentials and enables PayU adapter for the active Super Admin or Company tenant | Confirms settings save and renders PayU as an available checkout gateway |
| Checkout Hash Generation | Customer chooses PayU for a Plan, Booking, Beauty Spa Gift Card, or LMS payment | Generates unique txnid and calculates SHA-512 signature over Merchant Key, txnid, amount, productinfo, customer details, and Salt Key | Launches PayU checkout modal/redirect showing UPI, EMI, Net Banking, wallet, and card options |
| Instant Payment Callback Verification | PayU posts transaction result to success/failure callback URL after UPI or card completion | Validates reverse SHA-512 hash using Salt Key and records mihpayid against the Dash SaaS order | Marks order Paid instantly, triggers booking/LMS fulfillment, and displays payment confirmation |
| Post-Payment Refund Handling | Merchant initiates a refund or resolves a dispute via the PayU dashboard | PayU processes refund against mihpayid and transitions settlement status externally | Credits customer's original UPI/card source while requiring status alignment in merchant accounting |
| Failed or Dropped UPI Session | Customer declines UPI collect request or session times out on bank ACS screen | Records failed status code and preserves unpaid invoice/booking lock | Shows decline banner in Dash SaaS with one-click retry option |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States of America, Germany, France, United Kingdom, India

Supported Currency: USD, EUR, GBP, INR and more.

### Benefits of PayU Payment Gateway


#### Broad Payment Method Availability

PayU gives customers the freedom to pay using credit and debit cards, net banking, UPI, or digital wallets, ensuring every customer has access to a payment option that suits their preference and improves their overall checkout experience.

#### Accelerated Checkout Flow

With saved card functionality and fast UPI payment flows, PayU significantly reduces the time taken to complete a transaction, lowering cart abandonment rates and delivering a quicker, more satisfying experience for every customer.

#### Instant Transaction Status Updates

PayU provides real-time confirmation for every successful or failed transaction, keeping both merchants and customers immediately informed and eliminating any uncertainty during the payment process.

#### PCI-DSS Compliant Security

PayU meets PCI-DSS compliance standards and applies strong encryption to every transaction, ensuring a secure and trustworthy payment environment that helps businesses build lasting customer confidence.

#### Effortless Refund & Dispute Management

Merchants can handle refunds and chargebacks directly from within their PayU dashboard, streamlining post-payment processes and reducing the administrative effort involved in resolving transaction disputes.

### How to Access PayU Add-On?

Visit the WorkDo Dash website: Go to https://workdo.io/ to access the WorkDo Dash platform.

1. Navigate to Dash SaaS Add-Ons:Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
2. Discover PayU Add-On:Browse the list of available Add-Ons and find the “PayU Payment Gateway.”
3. Activate the Add-On:Click the “Activate” button next to the PayU Add-On to enable it for your WorkDo Dash account.

### How does PayU Work?

PayU serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and PayU handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure PayU API credentials for plan payments
- Enable or disable PayU as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → PayU Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure PayU for receiving payments from customers across multiple modules.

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

Company Login → Settings → PayU Settings

#### Company-Level Capabilities:

- Configure PayU API credentials
- Enable PayU for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate the API Key?


#### 1. Generate API Key:

To integrate PayU with WorkDo Dash, you need to obtain API credentials from the PayU developer portal. Follow these steps:

##### 1. Register a Developer Account

- Visit the official PayU Developer Portal: https://docs.payu.in
- Sign up for a test (sandbox) or live merchant account as needed

##### 2. Access Your Sandbox Credentials

- After logging in, go to the Dashboard
- Copy the provided Merchant Key and Salt Key under sandbox mode.

##### 3. For Live Credentials

- Contact PayU support or generate from your production account dashboard.

> [!NOTE]
> Note: Use sandbox credentials for testing purposes only. For real transactions, switch to Live mode and obtain production credentials from the PayU team.

#### 2. Configure PayU Gateway:

- Log in to your account with admin credentials.
- Navigate to the settings page.

#### 3. Set Up PayU Gateway:

- Scroll down the page until you find the PayU Gateway option.
- Click on the PayU Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Mode, Merchant ID, Salt Key, C lient ID, Client Secret

- **UI Screenshot:** `payu-dash1.webp` — payu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payu-dash/payu-dash1.webp))

- **UI Screenshot:** `payu-dash2.webp` — payu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payu-dash/payu-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the PayU Payment Gateway within your platform.
- This detailed documentation overviews PayU Payment Integration, its benefits, and the integration process. By integrating PayU, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayU Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayU Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 documentation views depict a multi-field PayU Settings form (Mode selector, Merchant ID, Salt Key, Client ID, Client Secret) accessible from both Super Admin and Company Settings, paired with PayU's multi-tab checkout interface featuring UPI, cards, net banking, and wallets. Notably, the settings field list mixes PayU India (Merchant ID + Salt Key) and PayU GPO/OAuth (Client ID + Client Secret) credentials without clarifying which fields are required per region, and includes a spacing typo ('C lient ID') in the guide.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `payu-dash1.webp` | payu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payu-dash/payu-dash1.webp) |
| 2 | 4. Enter Required Details: | `payu-dash2.webp` | payu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payu-dash/payu-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : PayU Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : PayU Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Separate PayU India (Bolt/UPI) from PayU GPO (Europe/US) Adapters

PayU India (payu.in, using Key + Salt SHA-512) and PayU GPO (Europe/LatAm, using OAuth Client ID + Client Secret) have fundamentally different APIs and endpoints. Split region selection cleanly in PayU Settings so admins only enter relevant credentials and requests hit the exact regional API host.

### 6.2 [Security & Compliance] Add Mandatory Server-to-Server verify_payment Reconciliation for UPI

Browser redirects frequently drop on mobile UPI apps in India. Implement PayU's server-to-server verify_payment API polling and signed S2S webhook listener so stuck 'User Dropped' UPI payments reconcile accurately without double-charging or missed enrollments.

### 6.3 [Workflow & Automation] Embed In-App PayU Refund API & EMI Configuration Controls

Instead of forcing finance teams into the external PayU portal for refunds, invoke PayU's cancel_refund_transaction API directly from Dash SaaS Booking/LMS cancellation screens, and expose EMI tenure eligibility settings for high-ticket LMS courses.

### 6.4 [UX & UI] Support UPI Intent Deep-Links and Dynamic QR Codes on Checkout

Render instant UPI QR codes on desktop and native UPI Intent app switches (GPay, PhonePe, Paytm) on mobile checkouts to cut Indian payment completion time below 15 seconds.

### 6.5 [Master HRMS Integration] Indian Enterprise LMS Fees, Employee Advance Recovery & GST Ledger Sync

Integrate PayU UPI AutoPay/eNACH and EMI options into Master HRMS for Indian tenant HRIS subscriptions, employee loan/advance repayments, and GST-compliant e-invoice reconciliation with HSN/SAC tax breakdown.
