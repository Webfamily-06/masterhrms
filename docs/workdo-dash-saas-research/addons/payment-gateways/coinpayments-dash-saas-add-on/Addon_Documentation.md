# CoinPayments — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/coin-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Coin Payment – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Coin integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/coin-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/login/ |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 662 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, Workflow, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a merchant account at coinpayments.net, retrieve their Public Key and Private Key from Account -> API Keys, and enter Public Key, Private Key, and Currency under Super Admin Settings -> Coin Payments Settings or Company Login -> Settings -> Coin Payments Settings (noting CoinPayments uses a unified live key model without a separate sandbox toggle). At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs an API call creating a crypto transaction, displaying a unique deposit wallet address, QR code, and exact coin amount. Once the payer broadcasts funds on-chain and CoinPayments confirms receipt, Dash SaaS updates order status and activates the subscription or service.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate CoinPayments and Save Public Key, Private Key, and Coin"] --> B["Sign HMAC-SHA512 create_transaction API Call"]
  B --> C["Display Unique Deposit Address, Amount, and Timer"]
  C --> D["Customer Broadcasts Crypto Payment On-Chain"]
  D --> E["CoinPayments Monitors Blockchain Confirmations"]
  E --> F{"IPN Status Complete (Code 100 or 2)?"}
  F -->|"Confirmed"| G["Unlock Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Expired or Underpaid"| H["Mark Timed Out and Hold Fulfillment"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| CoinPayments Key Registration | Admin enters Public Key, Private Key, and default Currency in Coin Payments Settings and clicks Save | Persists API key pair and configured cryptocurrency ticker under the active tenant scope | Confirms gateway activation and enables CoinPayments checkout tab |
| Deposit Address & Rate Quote Generation | Customer chooses CoinPayments on a Plan, Booking, Beauty Spa Gift Card, or LMS checkout | Computes HMAC-SHA512 signature with Private Key and calls `cmd=create_transaction` converting fiat total to selected coin | Returns unique wallet address, QR code, exact crypto amount, and countdown timer to customer |
| Blockchain Confirmation & IPN Update | Customer broadcasts crypto transfer and network confirmations reach threshold | Receives CoinPayments IPN callback (`status >= 100` or `status === 2`), matches `txn_id`, and updates payment status | Transitions order from Pending to Paid, logs tx hash, and activates subscription or service |
| Invoice Expiration or Underpayment | Countdown expires without full on-chain deposit (`status < 0`) or network fee causes partial receipt | Records expired/cancelled status and preserves unpaid state in Dash SaaS | Alerts customer and admin that crypto window expired without fulfilling order |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country : Algeria, American Samoa, Bangladesh, Belarus, Bosnia and Herzegovina, Cambodia, Cuba, Democratic Republic of the Congo, Djibouti, Eritrea, and More

Supported Currency : DZD, USD, BDT, BYN, BAM, KHR, CUP, and More

### Benefits of Coin Payments Gateway


#### Extensive Cryptocurrency Support

Coin Payments enables businesses to accept payments in over 175 cryptocurrencies, including Bitcoin, Ethereum, Litecoin, and popular stablecoins such as USDT and USDC, providing exceptional payment flexibility for a truly global customer base.

#### Real-Time Transaction Monitoring

Every payment initiated through Coin Payments is tracked and updated instantly, giving merchants complete visibility from transaction initiation through to final confirmation, enabling faster order management and eliminating unnecessary delays.

#### Simple & Accessible Configuration

Coin Payments comes with an intuitive configuration panel that allows administrators to set up merchant credentials, manage supported currencies, and adjust gateway settings with minimal technical effort, making it accessible even without advanced development knowledge.

#### Established Security & Trustworthiness

As a well-established cryptocurrency payment platform, Coin Payments incorporates robust security features, including secure wallet storage and multi-signature support, giving both merchants and customers full confidence in the integrity of every transaction.

#### Fully Automated Payment Processing

Once integrated, Coin Payments handles the entire payment workflow automatically, from generating wallet addresses to confirming payment receipts, significantly reducing manual workload, minimizing errors, and improving overall operational efficiency.

### How to Access Coin Payments Add-On?

1. Visit WorkDo Website:
2. Navigate to Dash SaaS Add-Ons
3. Discover Coin Payment Add-On
4. Activate the Add-On:

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Coin Payments API credentials for plan payments
- Enable or disable Coin Payments as a payment gateway

Super Admin Login → Settings → Coin Payments Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Coin Payments for receiving payments from customers across multiple modules.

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

Company Login → Settings → Coin Payments Settings

#### Company-Level Capabilities:

- Configure Coin Payments API credentials
- Enable Coin Payments for selected modules
- Accept cryptocurrency payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate Coin Payments API Keys?

To integrate Coin Payments into your (Product Name), follow the steps below:

#### Generate API Key:

To integrate Coin Payments with WorkDo Dash, you need to obtain API credentials from your Coin Payments merchant dashboard. Follow these steps:

##### 1. Register a Developer Account

- Visit the official Coin Payments site: https://www.coinpayments.net
- Sign up for a merchant account.

##### 2. Access Your Sandbox Credentials

- After logging in, navigate to Account → API Keys.
- Copy the Public Key and Private Key provided.

> [!NOTE]
> Note : Coin Payments does not have a sandbox/live toggle. Transactions are handled based on your account and the provided credentials.

#### Configure Coin Payments Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### Set Up Coin Payments Gateway:

- Scroll down the page until you find the Coin Payments Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### Enter Required Details:

- In the settings, provide the following essential details:
- Public Key and Private Key, Currency.

- **UI Screenshot:** `coin-dash1.webp` — coin ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coin-dash/coin-dash1.webp))

- **UI Screenshot:** `coin-dash2.webp` — coin ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coin-dash/coin-dash2.webp))

#### Save Your Settings:

- After entering the necessary details, save the settings to activate the Coin Payments Payment Gateway within your platform.

This process will enable you to seamlessly integrate Coin Payments as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note : The Coin Payments Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Coin Payments Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a three-field Coin Payments Settings panel (Public Key, Private Key, Currency) replicated across Super Admin and Company Settings. Documentation audit identifies two major operational defects: Step 4 retains a copy-paste reference to 'Patnow Gateway', and Step 5 completely omits `Merchant ID` and `IPN Secret`—fields strictly required by CoinPayments to authenticate asynchronous IPN callbacks securely—while failing to explain Litecoin Testnet (`LTCT`) for safe zero-value testing.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `coin-dash1.webp` | coin | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coin-dash/coin-dash1.webp) |
| 2 | Enter Required Details: | `coin-dash2.webp` | coin | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coin-dash/coin-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.7** (June 16th 2026) [Updated]: Add-on : Coin Payments Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : Coin Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Merchant ID and IPN Secret with Mandatory HTTP_HMAC Verification

CoinPayments IPN security mandates validating the `merchant` field against your Merchant ID and verifying the `HTTP_HMAC` SHA-512 header computed with your `IPN Secret`. Add both fields to CoinPayments Settings and reject unverified IPNs.

### 6.2 [Workflow & Automation] Implement Multi-State Crypto Lifecycle & Underpayment Exception Handling

Blockchain confirmations are asynchronous and non-instant. Introduce explicit Dash SaaS order states (`Awaiting Deposit`, `Mempool Detected`, `Confirmed`, `Underpaid`, `Expired`) so bookings hold temporary reservations during confirmation windows without premature cancellation.

### 6.3 [UX & UI] Disambiguate Stablecoin Networks (USDT-TRC20 vs ERC20) & Support LTCT Testing

Add an explicit coin/network selector showing network tags (`USDT.TRC20`, `USDT.ERC20`, `USDC.POLY`) with clear gas-fee warnings to prevent permanent cross-chain loss, and expose CoinPayments' `LTCT` (Litecoin Testnet) test option in settings.

### 6.4 [Architecture & API] Store Locked Fiat-to-Crypto FX Rate & On-Chain TxID in Accounting Ledger

Persist the exact fiat valuation, crypto quantity, exchange rate snapshot, CoinPayments fee, and blockchain transaction hash per invoice so finance teams can produce audit-ready crypto tax and capital-gains schedules.

### 6.5 [Master HRMS Integration] Global Remote-Team Crypto Billing & GAAP Fiat-Equivalent Treasury Sync

Integrate CoinPayments stablecoin rails (USDC/USDT) into Master HRMS for borderless Web3/remote employers paying SaaS licenses or contractor training invoices, automatically translating settled crypto amounts into base fiat GAAP journal entries.
