# BitPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/bitpay-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | BitPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage BitPay integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/bitpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BitPay |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 717 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the BitPay Add-On, generate a BitPay Access Token in their BitPay merchant dashboard (test.bitpay.com or bitpay.com), and save BitPay Mode and BitPay Access Token under Super Admin Settings -> BitPay Settings or Company Login -> Settings -> BitPay Settings. When a customer selects BitPay at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS calls BitPay's Invoices API with the fiat price and Access Token, generating a rate-locked BitPay invoice supporting Bitcoin, Ethereum, and stablecoins. As the customer broadcasts payment from a compatible wallet, BitPay locks the fiat payout rate, sends IPN confirmation updates, and Dash SaaS marks the order Paid and unlocks the service.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate BitPay and Save Mode and Access Token"] --> B["Create Fiat-Priced Invoice via BitPay Invoices API"]
  B --> C["Customer Selects Coin or Stablecoin and Pays QR"]
  C --> D["BitPay Locks Real-Time FX Rate for Fiat Payout"]
  D --> E["BitPay Dispatches Paid and Confirmed IPN Events"]
  E --> F{"Server GET Invoice API Confirmed or Complete?"}
  F -->|"Confirmed"| G["Unlock Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Expired or Invalid"| H["Keep Order Unpaid and Notify Merchant"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| BitPay Token Configuration | Admin selects Test/Live BitPay Mode and saves BitPay Access Token in BitPay Settings | Persists mode-scoped token pointing to test.bitpay.com or bitpay.com and activates BitPay checkout | Displays saved confirmation and adds BitPay option across enabled modules |
| Rate-Locked Invoice Generation | Customer clicks Pay via BitPay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Posts fiat amount, currency, orderId, and notificationURL with Access Token to BitPay `POST /invoices` | Redirects or opens BitPay invoice modal displaying supported coins, locked 15-minute FX quote, and Payment Protocol QR |
| IPN Status Verification & Fulfillment | Customer completes wallet transfer and BitPay sends IPN (`paid`, `confirmed`, `complete`) | Server verifies invoice state independently via `GET /invoices/{invoiceId}` confirming target transaction speed threshold | Updates Dash SaaS payment status to Paid, records BitPay invoice ID and fiat settlement value, and fulfills order |
| Invoice Expiration or Over/Underpayment Exception | 15-minute BitPay quote expires or customer sends incorrect crypto amount (`paidPartial`/`paidOver`) | Logs BitPay exceptionStatus without prematurely activating plan or booking | Displays clear status notice directing user to BitPay's automated refund/resolution flow |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Austria, Belgium, Finland, France, Germany, United Kingdom, and More

Supported Currencies: AUD (Australian Dollar), EUR (Euro), GBP (Pound Sterling), MXN (Mexican Peso), NZD (New Zealand Dollar), USD (US Dollar), CAD (Canadian Dollar), ZAR (South African Rand), CHF (Swiss Franc)

### Benefits of BitPay Payment Gateway


#### Broad Cryptocurrency Acceptance

BitPay enables businesses to receive payments in Bitcoin, Ethereum, and a range of other leading digital currencies, opening up a whole new avenue of payment flexibility for both merchants and customers.

#### Instant Automated Processing

Every transaction is handled automatically with real-time conversion rates applied at the moment of payment, eliminating manual effort and ensuring accurate and timely payment processing without delays.

#### Chargeback-Free Security

Unlike traditional payment methods, BitPay significantly reduces chargeback risks by leveraging the irreversible nature of cryptocurrency transactions, providing merchants with a more secure and fraud-resistant payment environment.

#### Borderless Global Payments

With BitPay, businesses can accept payments from customers anywhere in the world without geographical restrictions, currency barriers, or unnecessary processing delays, making it ideal for internationally operating businesses.

### How to Access BitPay Add-On?

Ready to enhance your online payment capabilities with BitPay? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Navigate to Dash SaaS Add-Ons Explore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover BitPay: Navigate to the “Dash SaaS Add-Ons” section and locate the “BitPay Add-On”.
4. Activate the Add-On: Click the “Activate” button next to the BitPay Add-On to enable it for your WorkDo Dash account.

Once activated, BitPay becomes available across supported modules based on permissions and settings.

### How does BitPay work?

BitPay operates as a versatile payment gateway that seamlessly integrates with your online platform. Customers can choose their preferred payment method, and BitPay securely manages the payment transaction with a strong focus on security and dependability. The platform is designed with a user-friendly interface and is backed by a responsive customer support team, ensuring a reliable and smooth payment experience, and making it a trusted and favored choice for both merchants and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure BitPay credentials for plan payments
- Enable or disable BitPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → BitPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure BitPay for receiving payments from customers across multiple modules.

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

Company Login → Settings → BitPay Settings

#### Company-Level Capabilities:

- Configure BitPay credentials
- Enable BitPay for selected modules
- Accept cryptocurrency payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate BitPay API Keys?

To integrate BitPay into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your BitPay account or create one if you don’t have an account yet.
- Obtain comprehensive information about BitPay.
- To learn how to generate the secret key, you can follow this link:

#### 2. Configure BitPay Gateway in (Product Name):

- Log in to your Dash SaaS account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up BitPay Gateway:

- Scroll down the page until you find the BitPay Payment Gateway option.
- Click on the BitPay Payment Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Select BitPay Mode.
- Add the BitPay Access Token.

- **UI Screenshot:** `bitpay-dash1.webp` — BitPay Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bitpay-dash/bitpay-dash1.webp))

- **UI Screenshot:** `bitpay-dash2.webp` — BitPay Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bitpay-dash/bitpay-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the BitPay Payment Gateway within your (Product Name) platform.

This detailed documentation overviews BitPay Payment Integration, its benefits, and the integration process. By integrating BitPay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The BitPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the BitPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Across the 5 product images and 2 documentation visuals, BitPay features a clean two-field settings panel (`Select BitPay Mode` and `BitPay Access Token`) under both Super Admin and Company Settings. Inspection of the guide catches a broken/blank URL in Step 1 ('you can follow this link:' followed by nothing) and shows that the UI supports simple POS tokens but does not explain or expose BitPay's ECDSA secp256k1 cryptographic key-pair pairing required for the full Merchant facade (needed for programmatic refunds and payouts).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `bitpay-dash1.webp` | BitPay Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bitpay-dash/bitpay-dash1.webp) |
| 2 | 4. Enter Required Details: | `bitpay-dash2.webp` | BitPay Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bitpay-dash/bitpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 March 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : BitPay Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : BitPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandate Server-Side GET /invoices/{id} Re-Fetch on Every IPN & Support Merchant Facade Pairing

BitPay IPNs are intentionally unsigned notifications meant only as triggers to re-fetch truth from BitPay's API. Always validate every IPN via `GET /invoices/{id}` before fulfilling orders, and add optional ECDSA `X-Identity`/`X-Signature` Merchant Facade pairing for elevated security and refund API access.

### 6.2 [Workflow & Automation] Expose Configurable transactionSpeed (high/medium/low) & Extended Exception Webhooks

Allow admins to configure BitPay `transactionSpeed` (`high` for low-risk LMS/bookings vs `medium`/`low` for high-value SaaS annual plans) and listen for `extendedNotifications` (`invoice_paidInFull`, `invoice_failedToConfirm`, `invoice_refundComplete`).

### 6.3 [UX & UI] Fix Broken Documentation Link & Display Locked Fiat Settlement Details in Orders

Repair the blank BitPay API token guide link in Step 1 (`https://developer.bitpay.com/docs/create-api-token`), add a 'Test BitPay Token' button, and display the locked crypto coin, exchange rate, and guaranteed fiat payout currency on every receipt.

### 6.4 [Architecture & API] Handle BitPay Multi-State Invoice Lifecycle & Automated Crypto Refund Requests

Model BitPay's full 6-state invoice lifecycle (`new`, `paid`, `confirmed`, `complete`, `expired`, `invalid`) in Dash SaaS rather than binary paid/unpaid, and integrate BitPay's Refund API (`/invoices/{id}/refunds`) for cancelled bookings.

### 6.5 [Master HRMS Integration] Chargeback-Free Global SaaS Billing & Automated Treasury Fiat Settlement

Integrate BitPay into Master HRMS so global remote-first tenants can settle annual HRIS subscriptions in USDC/BTC while the HRMS operator receives guaranteed USD/EUR/GBP fiat bank payouts with automated reconciliation journals.
