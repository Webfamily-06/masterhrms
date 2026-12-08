# NMI — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/nmi-payment-gateway-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | NMI – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage NMI payment gateway in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/nmi-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=NMI |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 748 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate, Create |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a sandbox or live account through docs.nmi.com, generate a Security Key under Settings -> Security Keys, and save the Merchants Security Key in Super Admin Settings -> NMI Settings or Company Login -> Settings -> NMI Settings. During checkout for a subscription plan, booking, spa gift card, or LMS course, the customer submits card or ACH details which Dash SaaS transmits to NMI's processing API authenticated by the Security Key. NMI runs real-time encryption, fraud screening, and acquirer authorization, returning an instant response that automatically updates the Dash SaaS transaction ledger and fulfills the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate NMI Add-On"] --> B["Enter Merchants Security Key in NMI Settings"]
  B --> C["Customer Selects NMI at Plan or Module Checkout"]
  C --> D["Submit Encrypted Card or ACH Payload to NMI API"]
  D --> E["NMI Fraud Screening and Acquirer Authorization"]
  E --> F{"NMI Response Code Equals 1?"}
  F -->|"Approved"| G["Auto-Reconcile Ledger and Activate Plan or Service"]
  F -->|"Declined or Error"| H["Record Response Text and Prompt Payment Update"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Security Key Registration | Admin enters Merchants Security Key in NMI Settings and saves configuration | Stores private API Security Key under tenant credentials and activates NMI checkout option | Displays confirmation notice and makes NMI selectable across enabled billing modules |
| Real-Time Card/ACH Sale | Customer submits payment on a SaaS Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Posts sale payload authenticated with Security Key to NMI gateway for real-time acquirer authorization | Parses NMI response code (1=Approved, 2=Declined, 3=Error), stores transactionid, and confirms order |
| Automated Status Reconciliation | NMI returns approved authorization response for a service booking or plan purchase | Writes transaction reference to Dash SaaS payment tables and flips booking/plan status to Paid | Updates tenant dashboard and delivers booking or subscription confirmation immediately |
| Gateway Rejection or Fraud Block | NMI declines card via AVS/CVV rule, velocity filter, or invalid Security Key | Logs NMI responsetext and response_code without unlocking target entitlement | Displays clear payment failure toast prompting customer to verify billing details |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States of America (USA), Germany, France, Italy, Spain, Netherlands, United Kingdom, Australia, Canada

Supported Currency: USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and more.

### Benefits of NMI Payment Gateway


#### Robust Transaction Security

NMI safeguards every payment with advanced encryption, tokenization, and PCI-compliant fraud prevention tools, ensuring that all transactions are processed in a fully secure and protected environment for both merchants and customers.

#### Versatile Payment Method Acceptance

NMI supports a broad range of payment options, including major credit and debit cards such as Visa and Mastercard, as well as ACH payments, giving businesses the flexibility to accommodate diverse customer payment preferences with ease.

#### Automated Payment Reconciliation

Payment statuses are automatically updated and recorded within the platform, reducing the need for manual tracking and ensuring that financial records remain consistently accurate and well-organized with minimal administrative effort.

#### Instant Real-Time Payment Processing

Every transaction is processed and confirmed in real time through NMI, enabling immediate payment verification and eliminating unnecessary delays in order fulfillment and service delivery for a smoother customer experience.

### How to Access NMI Add-On?

Ready to enhance your online payment capabilities with NMI? Follow these simple steps to get started:

1. Visit WorkDo Website:Visit the WorkDo Dash WebsiteGo to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover NMI Add-OnBrowse the Add-Ons list and locate “NMI Payment Gateway.”
4. Activate the Add-OnClick on the Activate button to enable NMI for your WorkDo Dash account.

Once activated, NMI becomes available across supported modules based on permissions and settings.

### How Does NMI Work?

NMI integrates with Dash SaaS to provide secure, efficient payment processing for both recurring subscriptions and one-time transactions. By activating the NMI Add-On and configuring API credentials, businesses can accept various payment methods, including credit/debit cards and ACH payments. This integration supports features like tokenization, fraud prevention, and PCI compliance, ensuring safe transactions. Administrators can manage payments through Dash’s settings, streamlining the billing process for SaaS platforms.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure NMI API credentials for plan payments
- Enable or disable NMI as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → NMI Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure NMI for receiving payments from customers across multiple modules.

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

Company Login → Settings → NMI Settings

#### Company-Level Capabilities:

- Configure NMI API credentials
- Enable NMI for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate NMI API Keys?


#### 1. Generate API Key:

To integrate NMI with WorkDo Dash, you need to obtain API credentials from the NMI developer portal. Follow these steps:

##### 1. Register a Developer Account

- Visit the official NMI Developer Portal: https://docs.nmi.com
- Sign up for a test (sandbox) or live merchant account as needed

##### 2. Access Your Sandbox Credentials

- After logging in, navigate to Settings -> Security Keys
- Create or retrieve your API Key and Security Key under the appropriate mode

> [!NOTE]
> Note: Use sandbox credentials for testing purposes only For real transactions, switch to Live mode and obtain production credentials from the NMI team.

#### 2. Configure NMI Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up NMI Gateway:

- Scroll down the page until you find the NMI Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- Merchants Security Key

- **UI Screenshot:** `nmi-dash1.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/nmi-dash/nmi-dash1.webp))

- **UI Screenshot:** `nmi-dash2.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/nmi-dash/nmi-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the NMI Payment Gateway within your platform.

This process will enable you to seamlessly integrate NMI as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The NMI Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the NMI Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product showcase images and 2 documentation visuals, NMI's configuration panel is minimal—asking solely for a Merchants Security Key and activation toggle in Payment Settings—while checkout renders card/ACH input fields for real-time processing. Inspection of the guide reveals multiple boilerplate artifacts (referencing 'Patnow Gateway' in Step 4 and 'various cryptocurrencies' in Step 6) and a critical omission of NMI's Collect.js Public Tokenization Key and Sandbox/Live mode indicator in the UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `nmi-dash1.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/nmi-dash/nmi-dash1.webp) |
| 2 | 5. Enter Required Details: | `nmi-dash2.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/nmi-dash/nmi-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : NMI Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : NMI (Network Merchant) Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandate NMI Collect.js Public Tokenization Key to Avoid PCI SAQ-D Scope

Accepting raw card data server-side with only a Merchants Security Key pushes the entire SaaS application into PCI-DSS SAQ-D scope. Add a Collect.js Public Tokenization Key field in NMI Settings so browsers tokenize cards directly with NMI into a one-time payment_token before hitting Dash SaaS.

### 6.2 [Workflow & Automation] Handle Asynchronous ACH Settlement & Return Webhooks

Unlike credit cards, NMI ACH bank transfers settle asynchronously over 2-5 business days and can bounce with R01/R02 return codes. Implement NMI Webhook signing key verification (`transaction.sale.success`, `check.return`) so ACH bookings/plans distinguish 'Pending Clearing' from 'Settled'.

### 6.3 [Architecture & API] Integrate NMI Customer Vault & Recurring Billing Subscriptions API

Support NMI's `customer_vault=add_customer` and `recurring=add_subscription` parameters so Super Admins can execute true automated monthly/annual SaaS plan renewals rather than manual recurring re-entry.

### 6.4 [UX & UI] Add Sandbox Test-Mode Indicator and Clean Up Copy-Paste Gateway Text

Add an explicit Sandbox/Live environment indicator with a key-validation test call (`Query API`) so admins immediately verify API permissions, and remove erroneous 'Patnow Gateway' and 'cryptocurrencies' strings from setup instructions.

### 6.5 [Master HRMS Integration] White-Label ISV Reseller Billing & Employer ACH Subscription Engine

Leverage NMI's white-label gateway architecture in Master HRMS to allow HR consulting partners and PEOs to connect their own merchant acquiring accounts, collect employer SaaS subscriptions via low-fee ACH, and reconcile multi-merchant settlement feeds.
