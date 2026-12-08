# Mollie — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-mollie/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Mollie – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Mollie in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-mollie/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Mollie |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 671 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Mollie Add-On, log into my.mollie.com to retrieve their API Key, Website Profile ID, and Partner ID, and enter all three in Super Admin or Company Payment Settings -> Mollie Gateway. When a tenant purchases a subscription plan or a customer pays an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS creates a Mollie payment via the Mollie Payments API, redirects the buyer to Mollie's hosted checkout to pay with cards, bank transfer, or European local rails, verifies the payment status via Mollie's API/webhook callback, and reconciles the Dash SaaS order or invoice automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Mollie Add-On"] --> B["Enter Mollie API Key, Profile ID & Partner ID in Settings"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Mollie Payments API with Profile ID & Redirect URL"]
  D --> E["Redirect Buyer to Mollie Hosted Checkout for EU/Global Methods"]
  E --> F["Mollie Posts Payment ID to Webhook & Dash Re-Fetches Status"]
  F -->|"paid"| G["Mark Invoice/Plan/Retainer Paid & Confirm Booking or Gift Card"]
  F -->|"failed / expired / canceled"| H["Preserve Unpaid State & Show Retry Option"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Mollie Credentials Setup | Admin inputs Mollie API Key, Profile ID, and Partner ID in Payment Settings -> Mollie Gateway and clicks Save | Stores Mollie credentials (test_ or live_ API key plus Profile/Partner identifiers) for the active scope | Displays saved confirmation and activates Mollie across eligible Dash SaaS checkout modules |
| Payment Creation & Hosted Redirect | Customer clicks Pay with Mollie on an Invoice, Retainer, Plan, Booking, LMS course, or Gift Card | Sends POST /v2/payments with decimal-formatted value/currency, description, redirectUrl, and webhookUrl | Redirects buyer to Mollie's hosted checkout URL showing active methods for that Profile ID |
| Webhook Status Fetch & Settlement | Buyer completes payment and Mollie triggers webhookUrl or returns browser to redirectUrl | Calls GET /v2/payments/{id} using Mollie API Key to verify authoritative status === 'paid' (preventing client spoof) | Updates invoice/retainer/plan status to Paid, activates service or Gift Card, and logs Mollie tr_ reference |
| Expired / Canceled Bank or Wallet Flow | Customer cancels on Mollie checkout or SEPA bank transfer expires unpaid | Detects status 'canceled' or 'expired' from Mollie API and leaves Dash SaaS entitlements unchanged | Displays cancellation banner and lets customer retry payment |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: European Union, United States, United Kingdom, Canada, Australia, Switzerland, Czech Republic, Poland, Sweden, Singapore

Supported Currency: EUR, USD, GBP, CAD, AUD, CHF, CZK, PLN, SEK, SGD

### Benefits Of Mollie Payment Gateway

- Seamless Payment Processing: Mollie provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards, bank transfers, and digital wallets, making it easy for customers to make payments.
- Multi-Currency Support: Mollie supports various currencies, which is especially valuable for businesses operating in multiple countries, allowing them to transact in local currencies.
- Local Payment Methods: Mollie offers support for popular local payment methods in Southeast Asia, catering to the preferences of customers in the region.
- Quick and Easy Integration: Mollie offers developer-friendly APIs and tools for easy integration into websites and mobile applications, reducing the technical complexity of payment processing.

### How To Access Mollie Add-On?

Ready to enhance your online payment capabilities with Mollie? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover Mollie: Navigate to the “Dash SaaS Add-Ons” section and locate the “Mollie Add-On”.
- Activate the Add-On: Click the “Activate” button next to the Mollie Add-On to enable it for your WorkDo Dash account.

### How Does Mollie Work?

Mollie serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and Mollie handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings (Plan Purchase By The Company):

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings (Invoices, Retainer, Etc. Payment):

“Company Settings” in the context of invoices, retainers, and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Configuring invoice templates and customization options.
- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

### How to Generate Key?


#### 1. Generate API Key :

- Access the Mollie admin portal by clicking this link: https://my.mollie.com/dashboard/login
- Log in to your Mollie account or create one if you don’t have an account yet.
- Obtain comprehensive information about Mollie.
- Proceed to generate your API key by visiting: https://docs.mollie.com/

#### 2. Configure Mollie Gateway In (Product Name) :

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up Mollie Gateway :

- Scroll down the page until you find the Mollie Gateway option.
- Click on the Mollie Gateway to access its configuration settings.

#### 5. Enter Required Details :

In the settings, provide the following essential details:

- Mollie API Key: Input your Mollie API Key.
- Mollie Profile ID: Enter Your Mollie Profile ID
- Mollie Partner ID: Enter Your Mollie Partner ID.

- **UI Screenshot:** `mollie-dash1.webp` — mollie payment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mollie-dash/mollie-dash1.webp))

- **UI Screenshot:** `mollie-dash2.webp` — mollie payment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mollie-dash/mollie-dash2.webp))

#### 6. Save Your Settings :

- After entering the necessary details, save the settings to activate the Mollie Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Mollie Payment Integration, its benefits, and the integration process. By integrating Mollie, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their own payment processes.

> [!NOTE]
> Note: The Mollie Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Mollie Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 2 doc images, Mollie's settings UI uniquely includes three fields—Mollie API Key, Mollie Profile ID, and Mollie Partner ID—without a dedicated Test/Live toggle (relying on test_ vs. live_ key prefix). Notably, the vendor documentation contains a copy-paste geographic defect stating 'Mollie offers support for popular local payment methods in Southeast Asia' instead of Europe (iDEAL, Bancontact, SEPA, Klarna).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details : | `mollie-dash1.webp` | mollie payment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mollie-dash/mollie-dash1.webp) |
| 2 | 5. Enter Required Details : | `mollie-dash2.webp` | mollie payment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mollie-dash/mollie-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v1.3** (Jun 30th 2023) [Added]: Payment Gateway Add-on : Mollie Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Expose European Local Payment Rails (iDEAL, Bancontact, SEPA, Klarna, TWINT) & Fix Copy

Replace the erroneous 'Southeast Asia' copy in docs/UI and query Mollie's Methods API dynamically per checkout currency/locale so European buyers see native iDEAL (NL), Bancontact (BE), Giropay/SOFORT (DE), Przelewy24/BLIK (PL), and TWINT (CH) badges.

### 6.2 [Workflow & Automation] Implement Mollie Mandates & Subscriptions for SEPA Direct Debit Plan Renewals

Use Mollie Customers + First-Payment Mandates (sequenceType: first -> recurring) so European SaaS tenants can authorize iDEAL/Bancontact/card once and renew monthly WorkDo plans automatically via SEPA Direct Debit.

### 6.3 [Architecture & API] Support Mollie Connect OAuth & Split Settlements Using Partner ID

The UI already collects Mollie Partner ID; wire it into Mollie Connect OAuth onboarding and applicationFee routing so multi-tenant SaaS marketplaces can onboard sub-merchants cleanly and collect platform fees.

### 6.4 [Security & Compliance] Handle Asynchronous 'pending' SEPA Transfers & Chargeback Webhooks

Handle Mollie's intermediate 'pending' and post-settlement 'charged_back'/'refunded' webhook states cleanly via server-to-server GET /v2/payments/{id} lookups so SEPA transfers never falsely appear failed and chargebacks auto-flag accounts.

### 6.5 [Master HRMS Integration] Sync Mollie Settlements API with EU VAT & Multi-Entity GL Reconciliation

In Master HRMS for European entities, consume Mollie's Settlements API (/v2/settlements) to break out gross receipts, Mollie processing fees, refunds, and chargebacks into automated EUR/CHF/PLN bank-reconciliation journals.
