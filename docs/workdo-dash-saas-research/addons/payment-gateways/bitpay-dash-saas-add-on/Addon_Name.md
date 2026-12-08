# BitPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | BitPay |
| **Full Marketplace Title** | BitPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | BitPay Cryptocurrency Payment Integration with Fiat Payouts |
| **Slug / Product ID** | `bitpay-dash-saas-add-on` (WP ID: `20842`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #317 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 March 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/bitpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/bitpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BitPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 717 Words |

---

## 2. Core Add-On Function

BitPay connects WorkDo Dash SaaS with an enterprise custodial cryptocurrency payment processor serving 200+ countries that accepts major cryptocurrencies and USD-pegged stablecoins (BTC, BCH, ETH, DOGE, LTC, SHIB, XRP, USDC, USDT, DAI, GUSD) while shielding merchants from volatility via locked real-time FX conversion and fiat bank payouts in USD, EUR, GBP, AUD, CAD, CHF, MXN, NZD, and ZAR. Priced at $29, it serves Super Admin plan purchases and Company collections across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Laundry, and Events Management. Its irreversible crypto settlement eliminates chargeback fraud for international digital and service businesses.

### Primary Roles & Actors
- **Super Admin (Borderless SaaS Operator)**
- **Company Merchant Administrator (Fiat-Settled Crypto Accepter)**
- **Crypto & Stablecoin Customer (Web3 / Payment Protocol Wallet User)**
- **Treasury & Payout Reconciliation Manager**

### Key Functional Capabilities
- Compact two-control configuration capturing BitPay Mode (Test/Live) and BitPay Access Token across Super Admin and Company Settings
- Multi-crypto and stablecoin acceptance (BTC, ETH, LTC, BCH, DOGE, XRP, SHIB, USDC, USDT, DAI, GUSD) with zero chargeback risk
- Real-time FX rate locking and automatic fiat settlement into AUD, EUR, GBP, MXN, NZD, USD, CAD, ZAR, and CHF bank accounts
- Super Admin crypto plan purchase activation synced in real time with tenant subscription tiers
- Company-side collection across Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the BitPay Add-On, generate a BitPay Access Token in their BitPay merchant dashboard (test.bitpay.com or bitpay.com), and save BitPay Mode and BitPay Access Token under Super Admin Settings -> BitPay Settings or Company Login -> Settings -> BitPay Settings. When a customer selects BitPay at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS calls BitPay's Invoices API with the fiat price and Access Token, generating a rate-locked BitPay invoice supporting Bitcoin, Ethereum, and stablecoins. As the customer broadcasts payment from a compatible wallet, BitPay locks the fiat payout rate, sends IPN confirmation updates, and Dash SaaS marks the order Paid and unlocks the service.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| BitPay Token Configuration | Admin selects Test/Live BitPay Mode and saves BitPay Access Token in BitPay Settings | Persists mode-scoped token pointing to test.bitpay.com or bitpay.com and activates BitPay checkout | Displays saved confirmation and adds BitPay option across enabled modules |
| Rate-Locked Invoice Generation | Customer clicks Pay via BitPay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Posts fiat amount, currency, orderId, and notificationURL with Access Token to BitPay `POST /invoices` | Redirects or opens BitPay invoice modal displaying supported coins, locked 15-minute FX quote, and Payment Protocol QR |
| IPN Status Verification & Fulfillment | Customer completes wallet transfer and BitPay sends IPN (`paid`, `confirmed`, `complete`) | Server verifies invoice state independently via `GET /invoices/{invoiceId}` confirming target transaction speed threshold | Updates Dash SaaS payment status to Paid, records BitPay invoice ID and fiat settlement value, and fulfills order |
| Invoice Expiration or Over/Underpayment Exception | 15-minute BitPay quote expires or customer sends incorrect crypto amount (`paidPartial`/`paidOver`) | Logs BitPay exceptionStatus without prematurely activating plan or booking | Displays clear status notice directing user to BitPay's automated refund/resolution flow |


---

## 5. Changelog & Version History

- **Published:** 04 March 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : BitPay Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : BitPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandate Server-Side GET /invoices/{id} Re-Fetch on Every IPN & Support Merchant Facade Pairing**
   BitPay IPNs are intentionally unsigned notifications meant only as triggers to re-fetch truth from BitPay's API. Always validate every IPN via `GET /invoices/{id}` before fulfilling orders, and add optional ECDSA `X-Identity`/`X-Signature` Merchant Facade pairing for elevated security and refund API access.

2. **[Workflow & Automation] Expose Configurable transactionSpeed (high/medium/low) & Extended Exception Webhooks**
   Allow admins to configure BitPay `transactionSpeed` (`high` for low-risk LMS/bookings vs `medium`/`low` for high-value SaaS annual plans) and listen for `extendedNotifications` (`invoice_paidInFull`, `invoice_failedToConfirm`, `invoice_refundComplete`).

3. **[UX & UI] Fix Broken Documentation Link & Display Locked Fiat Settlement Details in Orders**
   Repair the blank BitPay API token guide link in Step 1 (`https://developer.bitpay.com/docs/create-api-token`), add a 'Test BitPay Token' button, and display the locked crypto coin, exchange rate, and guaranteed fiat payout currency on every receipt.

4. **[Architecture & API] Handle BitPay Multi-State Invoice Lifecycle & Automated Crypto Refund Requests**
   Model BitPay's full 6-state invoice lifecycle (`new`, `paid`, `confirmed`, `complete`, `expired`, `invalid`) in Dash SaaS rather than binary paid/unpaid, and integrate BitPay's Refund API (`/invoices/{id}/refunds`) for cancelled bookings.

5. **[Master HRMS Integration] Chargeback-Free Global SaaS Billing & Automated Treasury Fiat Settlement**
   Integrate BitPay into Master HRMS so global remote-first tenants can settle annual HRIS subscriptions in USDC/BTC while the HRMS operator receives guaranteed USD/EUR/GBP fiat bank payouts with automated reconciliation journals.
