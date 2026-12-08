# Xendit — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/xendit-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Xendit – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept payments and manage transactions with Xendit in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/xendit-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Xendit |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 624 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate, Create |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the Xendit Add-On, administrators sign into the Xendit Dashboard to generate their API Key and Webhook/Callback Token (per Xendit's API Key guide). They navigate to Settings -> Xendit Settings under Super Admin or Company scope, enter Xendit Key and Xendit Token, and save. During checkout for a subscription plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Xendit to create a hosted invoice/payment session in the tenant's ASEAN currency, routes the buyer to select a local bank transfer, e-wallet, or card, verifies completion via Xendit's callback/API response, and activates the purchased plan or service automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Xendit Add-On in Dash SaaS"] --> B["Enter Xendit Key & Xendit Token in Settings"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Xendit Hosted Invoice in IDR/PHP/VND/MYR/THB/USD"]
  D --> E["Customer Pays via SEA E-Wallet, Virtual Account, QR, or Card"]
  E --> F{"Xendit Callback Token & Payment Status Verified?"}
  F -->|"PAID / SETTLED"| G["Update Dash Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"EXPIRED / FAILED"| H["Keep Order Pending & Prompt New Invoice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Xendit Credential Registration | Admin inputs Xendit Key and Xendit Token in Settings -> Xendit Settings and clicks Save | Stores Xendit secret API key and verification token scoped to Super Admin or Company tenant | Displays configuration saved notice and enables Xendit across configured ASEAN billing modules |
| Xendit Invoice Generation | Customer chooses Xendit on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card checkout | Calls Xendit POST /v2/invoices with external_id, amount, currency (IDR/PHP/THB/MYR/VND/USD), and redirect URLs | Redirects buyer to Xendit Checkout showing localized Virtual Accounts, QRIS/PromptPay, e-wallets, and cards |
| Callback & Status Settlement | Buyer pays via e-wallet or bank virtual account and Xendit sends invoice callback | Validates Xendit x-callback-token against stored Xendit Token and reconciles PAID status with external_id | Marks order/retainer Paid, unlocks subscription plan or confirms booking/Gift Card, and logs receipt |
| Invoice Expiry | Virtual Account or retail outlet payment code expires before customer transfers funds | Receives EXPIRED webhook or timeout without provisioning Dash SaaS entitlements | Updates checkout state to Expired and invites customer to regenerate a fresh payment link |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Indonesia , Philippines , Vietnam , Thailand , Malaysia

Supported Currencies: Indonesian Rupiah (IDR), Philippine Peso (PHP), United States Dollar (USD), Vietnamese Dong (VND), Malaysian Ringgit (MYR), Thai Baht (THB)

### Benefits Of Using Xendit Payment Gateway

- Seamless Payment Processing: Xendit provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards, bank transfers, and digital wallets, making it easy for customers to make payments.
- Multi-Currency Support: Xendit supports various currencies, which is especially valuable for businesses operating in multiple countries, allowing them to transact in local currencies.
- Local Payment Methods: Xendit offers support for popular local payment methods in Southeast Asia, catering to the preferences of customers in the region.
- Quick and Easy Integration: Xendit offers developer-friendly APIs and tools for easy integration into websites and mobile applications, reducing the technical complexity of payment processing.

### How To Access Xendit Add-On?

Ready to enhance your online payment capabilities with Xendit? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover Xendit: Navigate to the Dash SaaS Add-Ons section and locate the Xendit Add-On

### How Does Xendit Work?

Xendit serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and Xendit handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports:

### How to Generate the API Key?


#### 1. Generate API Key:

- Log in to your Xendit account or create one if you don’t have an account yet.
- Obtain comprehensive information about Xendit.
- To generate the Xendit API Key and Xendit Token, you can follow this: https://help.xendit.co/hc/en-us/articles/16516398053273-What-is-API-Key-and-How-Do-I-Create-Them

#### 2. Configure Xendit Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Xendit Settings

- Within the settings page, locate and select the “Xendit Settings” option.

#### 4. Set Up Xendit Gateway:

- Scroll down the page until you find the Xendit Settings option.
- Click on the Xendit Settings to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Xendit Key.
- Xendit Token.

- **UI Screenshot:** `xendit-dash1.webp` — xendit payment gateways ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xendit-dash/xendit-dash1.webp))

- **UI Screenshot:** `xendit-dash2.webp` — xendit payment gateways ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xendit-dash/xendit-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Xendit Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Xendit Payment Integration, its benefits, and the integration process. By integrating Xendit, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their own payment processes.

> [!NOTE]
> Note: The Xendit Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Xendit Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 documentation screenshots, Xendit Settings lives in the Payment Settings list with two credential fields (Xendit Key and Xendit Token) and an enable toggle. Notably, it lacks an explicit Test/Live environment switch—relying on Xendit's xnd_development_ vs. xnd_production_ key prefixes—and does not expose ASEAN payment channel filtering or virtual account expiry controls.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `xendit-dash1.webp` | xendit payment gateways | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xendit-dash/xendit-dash1.webp) |
| 2 | 5. Enter Required Details: | `xendit-dash2.webp` | xendit payment gateways | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xendit-dash/xendit-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 October 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v3.0** (November 20th 2023) [Added]: Payment Gateway Add-on : Xendit Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Strict x-callback-token Verification & Separate Test/Live Key Vaults

Explicitly enforce constant-time comparison of the HTTP header x-callback-token against the configured Xendit Token on all invoice callbacks, and provide isolated Development vs. Production key fields to prevent test-key leakage.

### 6.2 [UX & UI] Surface Country-Specific ASEAN Rails (QRIS, GCash, OVO, PromptPay, FPX) & Expiry Countdown

Allow Company Admins to configure allowed payment_methods and invoice_duration (e.g., 24h for BCA/Mandiri Virtual Accounts or 7-Eleven PH) and show pending Virtual Account instructions cleanly inside customer invoice portals.

### 6.3 [Architecture & API] Support Xendit XenPlatform Sub-Accounts & Split Rules for Multi-Tenant Franchises

Pass the for-user-id header and split_rule_id for multi-branch spa/hotel tenants on Dash SaaS so customer payments automatically split platform commissions from branch revenue at settlement time.

### 6.4 [Workflow & Automation] Add Xendit Recurring Plans API & Zero-Decimal Currency Safeguards

Integrate Xendit Recurring API for automated SaaS plan renewals via tokenized cards/e-wallets and enforce zero-decimal rounding rules for IDR and VND to prevent API rejection.

### 6.5 [Master HRMS Integration] Leverage Xendit Payouts (Disbursements) for ASEAN Multi-Country Payroll

In Master HRMS, pair inbound Xendit billing with Xendit Payouts API v2 to disburse monthly salaries and reimbursements to Indonesian, Philippine, Thai, Malaysian, and Vietnamese employee bank accounts and e-wallets.
