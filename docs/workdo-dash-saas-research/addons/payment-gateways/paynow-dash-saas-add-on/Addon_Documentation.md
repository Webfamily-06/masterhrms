# Paynow — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/paynow-payment-gateway-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Paynow – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Paynow payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/paynow-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paynow |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 710 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Paynow Add-On, generate an Integration ID and Integration Key via the Paynow Developer Portal (developers.paynow.co.zw), and enter them alongside the Enable toggle and Sandbox/Live Mode under Super Admin Settings -> Paynow Settings or Company Login -> Settings -> Paynow Settings. When a customer selects Paynow at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS hashes the request using the Integration Key, calls Paynow's initiate endpoint, and redirects the payer to complete EcoCash, OneMoney, Zimswitch, or card authorization. Paynow posts status updates to Dash SaaS's result URL and exposes a poll URL, enabling real-time reconciliation and immediate order confirmation.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Paynow and Save Mode, Integration ID, and Key"] --> B["Compute SHA-512 Hash and Initiate Paynow Transaction"]
  B --> C["Receive browserurl and pollurl from Paynow"]
  C --> D["Customer Pays via EcoCash, OneMoney, Zimswitch, or Card"]
  D --> E["Receive resulturl Callback or Query pollurl"]
  E --> F{"Verified Hash and Status Paid?"}
  F -->|"Paid"| G["Reconcile Ledger and Confirm Plan, LMS, or Booking"]
  F -->|"Cancelled or Failed"| H["Keep Order Unpaid and Offer Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Paynow Gateway Configuration | Admin enables Paynow toggle, picks Sandbox/Live mode, and saves Integration ID and Integration Key | Stores mode-aware Paynow credentials under tenant configuration and enables Paynow checkout routing | Confirms settings save and surfaces Paynow across all enabled Zimbabwean modules |
| Transaction Initiation & URL Generation | Customer clicks Pay via Paynow on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Computes uppercase SHA-512 hash over form fields + Integration Key and posts to `/interface/initiatetransaction` | Receives `browserurl` and `pollurl`, persisting `pollurl` and redirecting customer to Paynow checkout |
| Result Callback & Poll Verification | Customer completes EcoCash/OneMoney/Zimswitch payment and Paynow posts to `resulturl` | Validates SHA-512 hash on callback payload (or polls `pollurl`), verifies `status === 'Paid'`, and records Paynow reference | Updates Dash SaaS ledger automatically and activates booking, hotel reservation, or subscription plan |
| Mobile Network Drop or Declined Push | EcoCash/OneMoney USSD session times out or user cancels on Paynow portal | Poll status returns `Cancelled` or `Failed`; order remains unpaid | Shows clear decline toast on return URL allowing customer to retry mobile money or card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country Zimbabwe

SSupported Currency Zimbabwean Dollar (ZWL), United States Dollar (USD)

### Benefits of Paynow Payment Gateway


#### Secure & Encrypted Transactions

Paynow leverages advanced encryption and fraud prevention mechanisms to protect every transaction, ensuring a safe and trustworthy payment environment for both merchants and customers.

#### Diverse Payment Method Support

Paynow is seamlessly integrated with multiple WorkDo Dash modules such as Plan, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management, allowing From mobile money options like EcoCash and OneMoney to Visa/Mastercard, Zimswitch, PayGo, and InnBucks, Paynow accommodates a wide range of payment preferences, making it accessible and convenient for all types of users.

#### Real-Time Payment Processing

Transactions through Paynow are processed instantly, enabling immediate payment confirmation and eliminating unnecessary delays in service delivery or order fulfillment.

#### Automatic Payment Reconciliation

Payment statuses are automatically synced and updated within the platform, reducing the need for manual follow-ups and keeping financial records accurate and up to date.

#### Broad Module Compatibility

Paynow works seamlessly across various WorkDo Dash modules, providing a unified and consistent payment experience whether customers are booking services, purchasing courses, or managing subscriptions.

#### Simple Setup & Configuration

Super Admins and Companies can configure Paynow directly from their settings panel with minimal effort, requiring no advanced technical knowledge to get started.

### How to Access Paynow Add-On?

Ready to enhance your online payment capabilities with Paynow? Follow these simple steps to get started:

1. Visit the WorkDo Dash WebsiteGo to https://www.workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover Paynow Add-OnBrowse the Add-Ons list and locate “Paynow Payment Gateway.”
4. Activate the Add-OnClick on the Activate button to enable Paynow for your WorkDo Dash account.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Paynow API keys for plan payments
- Enable or disable Paynow as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Paynow Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Paynow for receiving payments from customers across multiple modules.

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

Company Login → Settings → Paynow Settings

#### Company-Level Capabilities:

- Configure Paynow API keys
- Enable Paynow for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Paynow API Keys?

To integrate Paynow seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Keys

- Visit the Paynow Developer Portal: https://developers.paynow.co.zw/docs/integration_generation.html
- Log in or create a Paynow account.
- Learn more about Paynow features and API usage.
- Generate your API keys by following the official documentation: https://developers.paynow.co.zw/docs/integration_generation.html

You will receive:

- Integration ID – Used for client-side integration
- Integration Key – Used for server-side payment verification

#### Configure Paynow Gateway in (Product Name)


##### 2. Login to Admin Panel

Log in to your (Product Name) account using administrator credentials.

##### 3. Access Paynow Settings

Navigate to the Settings section and select Paynow Settings.

##### 4. Open Paynow Gateway Settings

Scroll down to find the Paynow Payment Gateway option and click to configure it.

##### 5. Enter Required Details

Provide the following details carefully:

- Enable Paynow – Toggle to activate the gateway
- Paynow Mode – Select Sandbox or Live mode
- Integration ID – Enter your Paynow Integration ID
- Integration Key – Enter your Paynow Integration Key
- Merchant Email – Enter your Merchant Email (required for Sandbox mode)

- **UI Screenshot:** `paynow-dash1.webp` — Paynow Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paynow-dash/paynow-dash1.webp))

- **UI Screenshot:** `paynow-dash2.webp` — Paynow Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paynow-dash/paynow-dash2.webp))

##### 6. Save Settings

Click Save to apply the configuration. Paynow will now be active across all enabled modules.

This documentation provides a complete overview of the Paynow Payment Gateway integration, covering its key benefits and step-by-step setup process. By integrating Paynow, businesses operating in Zimbabwe can offer customers a reliable, flexible, and secure payment experience while keeping their financial workflows efficient and organized.

> [!NOTE]
> Note: The information provided in this documentation is intended for guidance purposes. Please ensure your Paynow account and API credentials are handled securely to guarantee smooth and proper payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 guide visuals show a well-structured four-control Paynow Settings panel (Enable toggle, Sandbox/Live Mode dropdown, Integration ID, Integration Key) under both Super Admin and Company Settings. Minor copy-editing artifacts appear in the docs ('SSupported Currency' and truncated 'allowing From' sentence), and while the form captures a single Integration ID/Key pair, Zimbabwean merchants actually receive separate Paynow Integration IDs for USD versus local-currency settlement accounts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `paynow-dash1.webp` | Paynow Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paynow-dash/paynow-dash1.webp) |
| 2 | 5. Enter Required Details | `paynow-dash2.webp` | Paynow Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paynow-dash/paynow-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Paynow Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Paynow Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Separate Dual-Currency Integration IDs (USD vs ZWG/ZiG) per Tenant

Paynow Zimbabwe issues distinct Integration ID/Key pairs per settlement currency, and Zimbabwe replaced ZWL with Zimbabwe Gold (`ZWG`/ZiG) in 2024. Allow configuring both a USD Integration ID/Key and a ZWG Integration ID/Key routed automatically by invoice currency.

### 6.2 [UX & UI] Add Paynow Express Checkout (Remote Mobile STK Push) for EcoCash & OneMoney

Implement Paynow's `/interface/remotetransaction` Express Checkout endpoint so customers can enter their EcoCash or OneMoney phone number directly inside Dash SaaS and approve an instant USSD push without leaving the page.

### 6.3 [Security & Compliance] Enforce Uppercase SHA-512 Hash Validation & Persistent pollurl Reconciliation

Verify Paynow's SHA-512 signature on every `resulturl` POST and run a resilient background worker polling stored `pollurl` endpoints for 15 minutes to catch delayed EcoCash/Zimswitch settlements cleanly.

### 6.4 [Workflow & Automation] Enforce Paynow Sandbox Test-Email Rules & Add Pre-Flight Credential Test

Paynow Sandbox mode requires `authemail` to match the merchant's registered developer email or returns cryptic initiation errors. Auto-inject the configured test email in Sandbox mode and provide a one-click sandbox initiation test in settings.

### 6.5 [Master HRMS Integration] Zimbabwean Dual-Currency HRIS Billing & RBZ-Aligned Financial Ledger Sync

Integrate Paynow into Master HRMS for Zimbabwean organizations managing dual-currency USD/ZWG operations so HRIS subscriptions, employee training fees, and EcoCash/OneMoney collections post cleanly to currency-segregated ledgers.
