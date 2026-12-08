# CoinGate — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-coingate/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | CoinGate – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept cryptocurrency payments through CoinGate in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-coingate/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Coingate |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 645 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Track, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the CoinGate Add-On, sign up at CoinGate.com, and create a New API Key (Auth Token) under API -> API Credentials. In Dash SaaS Payment Settings (Super Admin or Company Login -> Settings -> CoinGate Settings), they choose CoinGate Mode (Sandbox or Live), paste their Auth Token, and save. When a customer selects CoinGate at checkout for a plan, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS creates a CoinGate order and redirects the buyer to CoinGate's hosted invoice page. The customer picks a cryptocurrency and transfers funds from their wallet; CoinGate monitors blockchain confirmations, optionally settles to fiat, and updates Dash SaaS so the order and service entitlement are finalized.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate CoinGate Add-On"] --> B["Select Sandbox/Live Mode & Enter CoinGate Auth Token"]
  B --> C["Buyer Selects CoinGate on Plan, LMS, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Creates CoinGate Order & Redirects to Hosted Crypto Invoice"]
  D --> E["Buyer Picks Coin BTC/ETH/USDC & Sends On-Chain or Lightning Payment"]
  E --> F{"CoinGate Blockchain Confirmation & Callback"}
  F -->|"Paid / Confirmed"| G["Optional Fiat Settlement & Activate Plan/Service in Dash SaaS"]
  F -->|"Expired / Underpaid / Invalid"| H["Keep Order Unpaid & Log Partial or Expired Crypto Status"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Auth Token & Mode Configuration | Admin selects Sandbox or Live mode, enters CoinGate Auth Token, and clicks Save | Routes API base URL to api-sandbox.coingate.com or api.coingate.com and stores bearer Auth Token | Confirms activation and displays CoinGate as a checkout option in enabled modules |
| Crypto Order Creation | Customer submits checkout selecting CoinGate for a SaaS Plan, Booking, LMS course, or Beauty Spa Gift Card | Calls CoinGate POST /v2/orders with price_amount, price_currency, receive_currency, order_id, and callback_url | Redirects user to CoinGate payment_url displaying live crypto exchange rate lock, QR code, and countdown timer |
| Blockchain Confirmation Processing | Customer broadcasts crypto transaction and CoinGate advances order from confirming to paid | Receives CoinGate callback/poll confirmation and validates order status against stored Dash SaaS transaction ID | Marks Dash order Paid, activates tenant plan or customer booking/course/Gift Card, and logs crypto settlement metadata |
| Rate Window Expiry or Underpayment | Customer sends payment after CoinGate's 20-minute exchange rate lock expires or transfers less than required amount | CoinGate flags order as expired or underpaid; Dash SaaS prevents entitlement provisioning | Displays payment incomplete status and directs customer to CoinGate's refund/top-up flow |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Currencies: BTC, ETH, LTC, BCH, DOGE, USD, and many more.

Supported Countries: Germany, the United Kingdom, India, Canada, Australia, Brazil, and more.

### Benefits of CoinGate Payment Gateway

1. Accept Cryptocurrency Payments: CoinGate enables businesses to accept Bitcoin, Ethereum, Litecoin, Dogecoin, and 70+ other cryptocurrencies, making it ideal for serving a global and crypto-friendly audience.

2. Automatic Fiat Conversion: Payments received in cryptocurrency can be automatically converted into EUR, USD, or BTC, helping businesses avoid crypto market volatility while still offering digital currency payments.

3. Global Reach with No Borders: Using blockchain technology, CoinGate removes traditional banking limitations, allowing customers worldwide to pay without currency or geographic restrictions.

4. Quick and Easy Integration: CoinGate provides developer-friendly APIs and a hosted checkout flow, making integration into WorkDo Dash fast and reliable.

### How to Access the CoinGate Add-On

Follow these steps to enable CoinGate in your WorkDo Dash account:

1. Visit WorkDo Website: Go to https://workdo.io/ and explore the Dash SaaS Add-Ons marketplace.
2. Find CoinGate: Navigate to the Dash SaaS Add-Ons section and locate the CoinGate Add-On.
3. Activate the Add-On: Click the Activate button next to the CoinGate Add-On to enable it for your account.

### How CoinGate Works

CoinGate integrates with WorkDo Dash using a secure crypto payment flow. Customers select their preferred cryptocurrency at checkout, and CoinGate manages blockchain confirmations and payment verification.

Key Highlights of the CoinGate Integration

- Payments are redirected to CoinGate’s secure hosted checkout page
- Customers can pay using multiple cryptocurrencies
- Blockchain confirmations are handled automatically
- Optional automatic crypto-to-fiat conversion
- Payment status is synchronized with WorkDo Dash modules
- Centralized handling of plans, invoices, retainers, and service payments
- Secure callbacks ensure reliable success and failure handling

This ensures a modern, secure, and flexible payment experience for both businesses and customers.

### Super Admin Settings

(Plan Purchase by the Company)

Super Admin Settings are accessible only to the highest-level administrator and are used for company subscription plan payments.

Super Admin Capabilities

- Purchase or upgrade company subscription plans
- Configure CoinGate credentials for plan payments
- Enable or disable CoinGate for subscription checkout

Configuration Path

Super Admin Login → Settings → CoinGate Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure CoinGate for accepting customer payments across supported modules.

Configuration Path

Company Login → Settings → CoinGate Settings

Company-Level Capabilities

- Configure CoinGate payment credentials
- Accept crypto and fiat payments from customers
- Automatically verify and confirm transactions
- Track payment status per module
- Manage retainers and module-based payments

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Laundry Management
- Event Management
- Parking Management
- Hotel & Room Management
- More+

### How to Generate CoinGate API Credentials


#### 1. Generate API Key

- Sign up at CoinGate.com for a merchant account
- Log in to your CoinGate dashboard
- Navigate to API → API Credentials
- Click New API Key
- Configure required permissions
- Copy the Auth Token

#### 2. Configure CoinGate Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up CoinGate Gateway:

- Scroll down the page until you find the CoinGate Gateway option.
- Click on the CoinGate Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- CoinGate mode (sandbox or Live).
- Auth Token.

- **UI Screenshot:** `coingate-dash1.webp` — coingate ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coingate-dash/coingate-dash1.webp))

- **UI Screenshot:** `coingate-dash2.webp` — coingate ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coingate-dash/coingate-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the CoinGate Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of CoinGate Payment Integration, its benefits, and the integration process. By integrating CoinGate, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The CoinGate Add-On is a paid feature. By activating it within your WorkDo Dash SaaS platform, you enable a trusted and modern cryptocurrency payment solution designed for global usage and crypto-first markets.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 doc images, the CoinGate settings panel cleanly exposes a Sandbox/Live mode radio toggle and an Auth Token field under Payment Settings. Checkout redirects seamlessly to CoinGate's hosted QR-and-wallet selection interface, keeping private key handling and exchange rate locks completely off the Dash SaaS UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `coingate-dash1.webp` | coingate | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coingate-dash/coingate-dash1.webp) |
| 2 | 5. Enter Required Details: | `coingate-dash2.webp` | coingate | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coingate-dash/coingate-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Coingate Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Handle Intermediate Crypto States (Confirming, Underpaid, Expired, Refunded)

Extend Dash SaaS order status beyond binary Paid/Unpaid to display 'Confirming on Blockchain' and 'Underpaid/Expired' states triggered by CoinGate webhooks so customers on slower chains (BTC/ETH) do not accidentally submit duplicate orders.

### 6.2 [Security & Compliance] Verify CoinGate Callback Authenticity via Per-Order Token & Server Re-Fetch

Attach an unguessable HMAC token to each callback_url and always re-query GET /v2/orders/{id} using the server-side Auth Token before unlocking plans or Gift Cards, blocking spoofed callback POST payloads.

### 6.3 [Architecture & API] Expose Receive Currency & Lightning Network Preferences in Settings

Allow Super Admins and Companies to configure their preferred receive_currency (EUR, USD, USDC, BTC, or DO_NOT_CONVERT) directly in CoinGate Settings rather than relying on hardcoded defaults.

### 6.4 [UX & UI] Show Real-Time Exchange Rate & Settlement Audit Trail on Receipts

Store and display paid crypto currency, pay_amount, CoinGate order ID, and fiat conversion equivalent on generated Dash SaaS invoices/receipts for transparent accounting and tax audits.

### 6.5 [Master HRMS Integration] Pair Crypto Treasury Collections with Global Contractor Stablecoin Ledgering

In Master HRMS, tag CoinGate USDC/BTC receipts with fair-market fiat valuation at confirmation timestamp so multi-currency treasury journals and global contractor payout liabilities stay IFRS/GAAP compliant.
