# CoinPayments — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | CoinPayments |
| **Full Marketplace Title** | CoinPayments – Dash SaaS Add-On |
| **SEO Positioning Headline** | CoinPayments Cryptocurrency Integration for 100+ Altcoins |
| **Slug / Product ID** | `coinpayments-dash-saas-add-on` (WP ID: `20424`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #301 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/coinpayments-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/coin-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/login/ |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 662 Words |

---

## 2. Core Add-On Function

CoinPayments equips WorkDo Dash SaaS with a multi-cryptocurrency payment gateway supporting over 175 digital assets—including Bitcoin, Ethereum, Litecoin, USDT, and USDC—for borderless merchants serving emerging and global markets. Priced at $29, it allows Super Admins to accept cryptocurrency payments for company SaaS plans while Companies accept crypto across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Laundry, and Events Management. Its automated deposit-address generation, multi-signature custody, and real-time blockchain monitoring streamline crypto acceptance without requiring merchants to run blockchain nodes.

### Primary Roles & Actors
- **Super Admin (Global Crypto-Enabled SaaS Operator)**
- **Company Merchant Administrator**
- **Cryptocurrency Payer (BTC / ETH / USDT / Altcoins)**
- **Treasury & Crypto Accounting Officer**

### Key Functional Capabilities
- Three-field configuration capturing CoinPayments Public Key, Private Key, and target Currency for Super Admin and Company levels
- Extensive acceptance across 175+ cryptocurrencies including Bitcoin, Ethereum, Litecoin, and stablecoins (USDT/USDC)
- Automated wallet deposit-address generation and blockchain confirmation tracking from initiation to settlement
- Multi-signature wallet custody and real-time transaction status monitoring tied into Dash SaaS Workflow signals
- Dual-tenant billing supporting Super Admin crypto plan purchases and Company Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Workflow` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a merchant account at coinpayments.net, retrieve their Public Key and Private Key from Account -> API Keys, and enter Public Key, Private Key, and Currency under Super Admin Settings -> Coin Payments Settings or Company Login -> Settings -> Coin Payments Settings (noting CoinPayments uses a unified live key model without a separate sandbox toggle). At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs an API call creating a crypto transaction, displaying a unique deposit wallet address, QR code, and exact coin amount. Once the payer broadcasts funds on-chain and CoinPayments confirms receipt, Dash SaaS updates order status and activates the subscription or service.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| CoinPayments Key Registration | Admin enters Public Key, Private Key, and default Currency in Coin Payments Settings and clicks Save | Persists API key pair and configured cryptocurrency ticker under the active tenant scope | Confirms gateway activation and enables CoinPayments checkout tab |
| Deposit Address & Rate Quote Generation | Customer chooses CoinPayments on a Plan, Booking, Beauty Spa Gift Card, or LMS checkout | Computes HMAC-SHA512 signature with Private Key and calls `cmd=create_transaction` converting fiat total to selected coin | Returns unique wallet address, QR code, exact crypto amount, and countdown timer to customer |
| Blockchain Confirmation & IPN Update | Customer broadcasts crypto transfer and network confirmations reach threshold | Receives CoinPayments IPN callback (`status >= 100` or `status === 2`), matches `txn_id`, and updates payment status | Transitions order from Pending to Paid, logs tx hash, and activates subscription or service |
| Invoice Expiration or Underpayment | Countdown expires without full on-chain deposit (`status < 0`) or network fee causes partial receipt | Records expired/cancelled status and preserves unpaid state in Dash SaaS | Alerts customer and admin that crypto window expired without fulfilling order |


---

## 5. Changelog & Version History

- **Published:** 19 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.7` | June 16th 2026 | Updated | Add-on : Coin Payments Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : Coin Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Merchant ID and IPN Secret with Mandatory HTTP_HMAC Verification**
   CoinPayments IPN security mandates validating the `merchant` field against your Merchant ID and verifying the `HTTP_HMAC` SHA-512 header computed with your `IPN Secret`. Add both fields to CoinPayments Settings and reject unverified IPNs.

2. **[Workflow & Automation] Implement Multi-State Crypto Lifecycle & Underpayment Exception Handling**
   Blockchain confirmations are asynchronous and non-instant. Introduce explicit Dash SaaS order states (`Awaiting Deposit`, `Mempool Detected`, `Confirmed`, `Underpaid`, `Expired`) so bookings hold temporary reservations during confirmation windows without premature cancellation.

3. **[UX & UI] Disambiguate Stablecoin Networks (USDT-TRC20 vs ERC20) & Support LTCT Testing**
   Add an explicit coin/network selector showing network tags (`USDT.TRC20`, `USDT.ERC20`, `USDC.POLY`) with clear gas-fee warnings to prevent permanent cross-chain loss, and expose CoinPayments' `LTCT` (Litecoin Testnet) test option in settings.

4. **[Architecture & API] Store Locked Fiat-to-Crypto FX Rate & On-Chain TxID in Accounting Ledger**
   Persist the exact fiat valuation, crypto quantity, exchange rate snapshot, CoinPayments fee, and blockchain transaction hash per invoice so finance teams can produce audit-ready crypto tax and capital-gains schedules.

5. **[Master HRMS Integration] Global Remote-Team Crypto Billing & GAAP Fiat-Equivalent Treasury Sync**
   Integrate CoinPayments stablecoin rails (USDC/USDT) into Master HRMS for borderless Web3/remote employers paying SaaS licenses or contractor training invoices, automatically translating settled crypto amounts into base fiat GAAP journal entries.
