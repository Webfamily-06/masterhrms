# BTCPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/btcpay-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | BTCPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage BTCPay integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/btcpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BTCPay |
| **Documented Sections** | 28 |
| **Documentation Word Count** | 902 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Project, Invoice, Super Admin, LMS |
| **Detected UI Actions** | Generate, Create |

---

## 2. End-to-End Functional Flow Explanation

Administrators deploy or access their BTCPay Server instance (btcpayserver.org), create a Store, and generate a scoped API Key (`CanCreateInvoice`, `CanViewInvoice`) under Account -> Manage API Keys while copying their Server URL and Store ID. These details are saved under Super Admin Settings -> BTCPay Settings or Company Login -> Settings -> BTCPay Settings, with optional Store Webhooks pointed to Dash SaaS's Notify URL. At checkout for a plan, invoice, booking, or spa gift card, Dash SaaS creates a BTCPay invoice via API and redirects the payer to the self-hosted BTCPay checkout page; upon payment and return/webhook notification, Dash SaaS queries BTCPay's API using Server URL, API Key, and Store ID to verify settlement and unlock the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save BTCPay Server URL, Store ID, and Scoped API Key"] --> B["Create Invoice via BTCPay Greenfield API"]
  B --> C["Redirect Payer to Self-Hosted BTC or Lightning Invoice"]
  C --> D["Payer Sends On-Chain Bitcoin or Lightning Payment"]
  D --> E["BTCPay Fires Webhook and Redirects to Return URL"]
  E --> F{"Greenfield API Invoice Status Settled?"}
  F -->|"Settled"| G["Confirm Plan, Invoice, Booking, or Spa Gift Card"]
  F -->|"Expired or Invalid"| H["Keep Order Unpaid and Show Expiry Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Self-Hosted Store Binding | Admin enters BTCPay Server URL, Store ID, and API Key in BTCPay Settings and saves | Stores custom server base URL, Store ID, and token credentials for the active Super Admin or Company tenant | Confirms configuration save and activates BTCPay across enabled billing modules |
| Greenfield Invoice Creation | Customer clicks Pay with BTCPay on a Plan, Invoice, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST /api/v1/stores/{storeId}/invoices` authenticated with `Authorization: token {apiKey}` and fiat amount/currency | Receives BTCPay `checkoutLink` and redirects customer to the merchant's self-hosted Bitcoin/Lightning invoice screen |
| Webhook & API Verification | Customer completes Bitcoin or Lightning transfer and triggers Notify URL webhook or Return URL redirect | Calls `GET /api/v1/stores/{storeId}/invoices/{invoiceId}` verifying `status === 'Settled'` and matching metadata | Marks Dash SaaS invoice, booking, or subscription Paid and records BTCPay invoice ID |
| Invoice Expiration or Unreachable Node | 15-minute BTCPay FX rate window expires unpaid or merchant's self-hosted BTCPay server is offline | Handles `InvoiceExpired` state or HTTP connection timeout without mutating booking/plan status | Shows clear timeout/unavailable alert prompting customer to generate a fresh invoice or pick another method |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States, Germany, France, Italy, Spain, Netherlands, United Kingdom, Australia, Canada, Brazil, Hong Kong, and all other countries (no geographical restrictions)

Supported Currency: USD, EUR, GBP, JPY, CAD, AUD, and more.

### Benefits of BTCPay Payment Gateway


#### Unrestricted Global Accessibility

As a self-hosted and open-source payment gateway, BTCPay Server can be deployed and used in any country worldwide without dependence on third-party services or compliance with specific regional payment regulations.

#### Complete Privacy & Security Control

BTCPay gives merchants full ownership of their private keys and transaction data, eliminating exposure to external security vulnerabilities and ensuring a highly private and self-sovereign payment environment.

#### Zero Fees & Cost Efficiency

BTCPay Server operates without any transaction fees or subscription costs, making it one of the most cost-effective solutions available for businesses looking to accept cryptocurrency payments without ongoing overhead.

#### Multi-Cryptocurrency Flexibility

BTCPay supports a range of cryptocurrencies, including Bitcoin, Litecoin, and Dash, and integrates smoothly with popular e-commerce platforms and point-of-sale systems, giving businesses exceptional payment flexibility.

#### Community-Driven Continuous Development

As an actively maintained open-source project, BTCPay benefits from contributions by a global developer community, ensuring the platform evolves consistently with regular improvements, security updates, and reliable long-term support.

### How to Access BTCPay Add-On?

1. Visit the WorkDo Dash Website:Go to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons:Explore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover BTCPay Add-On:Browse the Add-Ons list and locate “BTCPay Payment Gateway.”
4. Activate the Add-On:Click on the Activate button to enable BTCPay for your WorkDo Dash account.

Once activated, BTCPay becomes available across supported modules based on permissions and settings.

### How Does BTCPay Work?

BTCPay integration enables users to accept cryptocurrency payments directly through a self-hosted, secure, and open-source payment gateway. This integration allows businesses to process Bitcoin and other supported cryptocurrencies without relying on third-party intermediaries, giving full control over transactions and funds. Users can manage wallet settings, monitor payment statuses in real-time, and customize payment options to suit their needs. The setup is designed to be straightforward, enabling quick deployment and seamless handling of crypto payments within the platform. Key features include enhanced privacy, zero transaction fees, and support for multiple cryptocurrencies.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure BTCPay API credentials for plan payments
- Enable or disable BTCPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → BTCPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure BTCPay for receiving payments from customers across multiple modules.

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

Company Login → Settings → BTCPay Settings

#### Company-Level Capabilities:

- Configure BTCPay API credentials
- Enable BTCPay for selected modules
- Accept cryptocurrency payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate BTCPay API Keys?


#### Generate API Key:

To integrate BTCPay with WorkDo Dash, obtain your credentials from your BTCPay Server:

##### 1. Register or Access Your BTCPay Server

- Set up your own BTCPay server or use a third-party hosted server.
- Visit: https://btcpayserver.org/

##### 2. Create a Store

- Navigate to the dashboard and create a store that will handle payments.

##### 3. Generate an API Key

- Go to Account → Manage API Keys.
- Click Create New API Key.
- Choose appropriate permissions such as CanCreateInvoice and CanViewInvoice.
- Associate the API Key with your store.

##### 4. Copy and Save

- Copy your API Key as the Public Key.
- Copy your Store ID from the store details page.
- The BTCPay Server URL is the base domain of your instance.

> [!NOTE]
> Note: BTCPay uses secure token-based authentication with granular API permissions.

#### Security and Verification

All BTCPay payments are processed via secure, crypto-native workflows and API verification. It’s essential to:

- Notify URL: Optionally configure Webhooks in your BTCPay store to notify your application about payment events.
- Return URL: After completing a transaction, the user is redirected to a return URL configured in the WorkDo Dash system.
- Transaction Verification: The system verifies the transaction status by calling BTCPay’s API using the Server URL, API Key, and Store ID.

> [!NOTE]
> Note: For detailed information on invoice creation, payment detection, and callback setup, refer to the official BTCPay Developer Docs: https://docs.btcpayserver.org/Development/

#### Configure BTCPay Payment Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### Set Up BTCPay Payment Gateway:

- Scroll down the page until you find the BTCPay Payment Gateway option.
- Click on the BTCPay Payment Gateway to access its configuration settings.

#### Enter Required Details:

- In the settings, provide the following essential details:
- Public Key, Store ID, Server URL.

- **UI Screenshot:** `btc-pay-dash1.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/btc-pay-dash/btc-pay-dash1.webp))

- **UI Screenshot:** `btc-pay-dash2.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/btc-pay-dash/btc-pay-dash2.webp))

#### Save Your Settings:

- After entering the necessary details, save the settings to activate the BTCPay Payment Gateway within your platform.

This process will enable you to seamlessly integrate BTCPay as a Payment Gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The BTCPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the BTCPay Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment Gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation visuals, BTCPay provides one of the more technically detailed guides in the batch—explicitly walking through Store creation, granular API key permissions (`CanCreateInvoice`, `CanViewInvoice`), Notify URL webhooks, Return URLs, and API-based transaction verification. However, labeling the API Key as 'Public Key' in Step 4 is misleading (Greenfield API keys are bearer secrets!), and the settings form lacks a Webhook Secret input and SSRF host validation for custom Server URLs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `btc-pay-dash1.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/btc-pay-dash/btc-pay-dash1.webp) |
| 2 | Enter Required Details: | `btc-pay-dash2.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/btc-pay-dash/btc-pay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : BTCPay Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : BTCPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce HTTPS SSRF Protection on Server URL & Verify BTCPay-Sig Webhooks

Because Company Admins supply arbitrary `BTCPay Server URL` endpoints, strictly block private/loopback RFC1918 IP ranges and non-HTTPS schemes to prevent tenant SSRF attacks, rename 'Public Key' to 'Greenfield API Token', and add a `Webhook Secret` field validating `BTCPay-Sig` (`sha256=...`) headers.

### 6.2 [Workflow & Automation] Differentiate Lightning Instant Settlement vs On-Chain Processing States

Handle `InvoiceProcessing` (0-conf mempool detected) distinctly from `InvoiceSettled` (confirmed or instant Lightning BOLT11) so time-sensitive Bookings/LMS enrollments unlock instantly over Lightning while holding high-value SaaS plans until required on-chain confirmations.

### 6.3 [Architecture & API] Integrate BTCPay Pull Payments for Automated Self-Custodial Refunds

Add optional `btcpay.store.cancreatepullpayments` support so cancelling a Booking or Beauty Spa Gift Card generates a claimable BTCPay Pull Payment refund link automatically without requiring manual wallet payouts.

### 6.4 [UX & UI] Add Live Greenfield Connectivity & Permission Scope Checker in Settings

Provide a 'Test BTCPay Server' button that queries `/api/v1/api-keys/current` and `/api/v1/stores/{storeId}` to confirm the self-hosted node is reachable, TLS is valid, and `CanCreateInvoice`/`CanViewInvoice` scopes are granted.

### 6.5 [Master HRMS Integration] Zero-Fee Sovereign HRIS Billing & Lightning Micro-Payments for Global Teams

Embed BTCPay Server into Master HRMS for privacy-first global enterprises to accept zero-fee SaaS subscriptions and instant Lightning micro-payments for modular LMS certifications, while logging locked fiat cost-basis per invoice.
