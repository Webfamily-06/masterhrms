# CoinGate — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | CoinGate |
| **Full Marketplace Title** | CoinGate – Dash SaaS Add-On |
| **SEO Positioning Headline** | CoinGate Cryptocurrency Payment Integration for 70+ Coins |
| **Slug / Product ID** | `coingate-dash-saas-add-on` (WP ID: `2946`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #147 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 25 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/coingate-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-coingate/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Coingate |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 645 Words |

---

## 2. Core Add-On Function

Enables WorkDo Dash SaaS Super Admins and Companies to accept Bitcoin, Ethereum, Litecoin, Bitcoin Cash, Dogecoin, USDC, and 70+ cryptocurrencies through CoinGate's borderless crypto payment gateway. Featuring Sandbox/Live environment selection, automated blockchain confirmation tracking, and optional automatic crypto-to-fiat conversion (EUR, USD, or BTC), it eliminates banking barriers for global subscription plans, Bookings, Beauty Spa Gift Cards, LMS courses, Parking, and Laundry payments.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Treasury / Crypto Finance Manager**
- **Global Crypto-Paying Customer**

### Key Functional Capabilities
- Acceptance of 70+ cryptocurrencies including BTC, ETH, LTC, BCH, DOGE, and USDC via CoinGate's hosted crypto checkout
- Optional automatic crypto-to-fiat conversion into EUR, USD, or BTC to insulate merchants from exchange-rate volatility
- Automated blockchain confirmation monitoring and hosted payment status verification
- Built-in CoinGate Mode switcher supporting both Sandbox testing and Live production via a single Auth Token
- Dual-tier configuration supporting Super Admin one-time Plan purchases and Company-side Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the CoinGate Add-On, sign up at CoinGate.com, and create a New API Key (Auth Token) under API -> API Credentials. In Dash SaaS Payment Settings (Super Admin or Company Login -> Settings -> CoinGate Settings), they choose CoinGate Mode (Sandbox or Live), paste their Auth Token, and save. When a customer selects CoinGate at checkout for a plan, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS creates a CoinGate order and redirects the buyer to CoinGate's hosted invoice page. The customer picks a cryptocurrency and transfers funds from their wallet; CoinGate monitors blockchain confirmations, optionally settles to fiat, and updates Dash SaaS so the order and service entitlement are finalized.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Auth Token & Mode Configuration | Admin selects Sandbox or Live mode, enters CoinGate Auth Token, and clicks Save | Routes API base URL to api-sandbox.coingate.com or api.coingate.com and stores bearer Auth Token | Confirms activation and displays CoinGate as a checkout option in enabled modules |
| Crypto Order Creation | Customer submits checkout selecting CoinGate for a SaaS Plan, Booking, LMS course, or Beauty Spa Gift Card | Calls CoinGate POST /v2/orders with price_amount, price_currency, receive_currency, order_id, and callback_url | Redirects user to CoinGate payment_url displaying live crypto exchange rate lock, QR code, and countdown timer |
| Blockchain Confirmation Processing | Customer broadcasts crypto transaction and CoinGate advances order from confirming to paid | Receives CoinGate callback/poll confirmation and validates order status against stored Dash SaaS transaction ID | Marks Dash order Paid, activates tenant plan or customer booking/course/Gift Card, and logs crypto settlement metadata |
| Rate Window Expiry or Underpayment | Customer sends payment after CoinGate's 20-minute exchange rate lock expires or transfers less than required amount | CoinGate flags order as expired or underpaid; Dash SaaS prevents entitlement provisioning | Displays payment incomplete status and directs customer to CoinGate's refund/top-up flow |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : Coingate Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Handle Intermediate Crypto States (Confirming, Underpaid, Expired, Refunded)**
   Extend Dash SaaS order status beyond binary Paid/Unpaid to display 'Confirming on Blockchain' and 'Underpaid/Expired' states triggered by CoinGate webhooks so customers on slower chains (BTC/ETH) do not accidentally submit duplicate orders.

2. **[Security & Compliance] Verify CoinGate Callback Authenticity via Per-Order Token & Server Re-Fetch**
   Attach an unguessable HMAC token to each callback_url and always re-query GET /v2/orders/{id} using the server-side Auth Token before unlocking plans or Gift Cards, blocking spoofed callback POST payloads.

3. **[Architecture & API] Expose Receive Currency & Lightning Network Preferences in Settings**
   Allow Super Admins and Companies to configure their preferred receive_currency (EUR, USD, USDC, BTC, or DO_NOT_CONVERT) directly in CoinGate Settings rather than relying on hardcoded defaults.

4. **[UX & UI] Show Real-Time Exchange Rate & Settlement Audit Trail on Receipts**
   Store and display paid crypto currency, pay_amount, CoinGate order ID, and fiat conversion equivalent on generated Dash SaaS invoices/receipts for transparent accounting and tax audits.

5. **[Master HRMS Integration] Pair Crypto Treasury Collections with Global Contractor Stablecoin Ledgering**
   In Master HRMS, tag CoinGate USDC/BTC receipts with fair-market fiat valuation at confirmation timestamp so multi-currency treasury journals and global contractor payout liabilities stay IFRS/GAAP compliant.
