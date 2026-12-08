# BTCPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | BTCPay |
| **Full Marketplace Title** | BTCPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | BTCPay Server Integration for Self-Hosted Bitcoin Payments |
| **Slug / Product ID** | `btcpay-dash-saas-add-on` (WP ID: `20570`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #302 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/btcpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/btcpay-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BTCPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 28 Sections · 902 Words |

---

## 2. Core Add-On Function

BTCPay Server integrates a self-hosted, open-source, zero-fee, and non-custodial Bitcoin and cryptocurrency payment processor into WorkDo Dash SaaS with no geographical restrictions. Priced at $29, it allows privacy-conscious Super Admins and Company tenants to accept Bitcoin, Litecoin, and Dash directly into their own wallets across Plans, Invoices, Projects, Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry. Unlike custodial processors, BTCPay gives merchants complete private-key sovereignty, zero middleman fees, and granular API token permissions.

### Primary Roles & Actors
- **Super Admin (Self-Sovereign SaaS Operator)**
- **Company Technical / Merchant Administrator (BTCPay Host)**
- **Bitcoin / Lightning Network Customer**
- **Project & Invoice Finance Manager**

### Key Functional Capabilities
- Self-hosted Greenfield API integration storing BTCPay Server URL, Store ID, and granularly scoped API Key (`CanCreateInvoice`, `CanViewInvoice`)
- Zero transaction fees, zero subscription overhead, and complete non-custodial private-key ownership
- Unrestricted global operation supporting fiat pricing (USD, EUR, GBP, JPY, CAD, AUD) settled in Bitcoin, Litecoin, or Dash
- Explicit Webhook (Notify URL), Return URL redirect, and server-side Greenfield API transaction verification workflow
- Cross-module payment collection covering Plans, Invoices, Projects, Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Invoice` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators deploy or access their BTCPay Server instance (btcpayserver.org), create a Store, and generate a scoped API Key (`CanCreateInvoice`, `CanViewInvoice`) under Account -> Manage API Keys while copying their Server URL and Store ID. These details are saved under Super Admin Settings -> BTCPay Settings or Company Login -> Settings -> BTCPay Settings, with optional Store Webhooks pointed to Dash SaaS's Notify URL. At checkout for a plan, invoice, booking, or spa gift card, Dash SaaS creates a BTCPay invoice via API and redirects the payer to the self-hosted BTCPay checkout page; upon payment and return/webhook notification, Dash SaaS queries BTCPay's API using Server URL, API Key, and Store ID to verify settlement and unlock the order.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Self-Hosted Store Binding | Admin enters BTCPay Server URL, Store ID, and API Key in BTCPay Settings and saves | Stores custom server base URL, Store ID, and token credentials for the active Super Admin or Company tenant | Confirms configuration save and activates BTCPay across enabled billing modules |
| Greenfield Invoice Creation | Customer clicks Pay with BTCPay on a Plan, Invoice, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST /api/v1/stores/{storeId}/invoices` authenticated with `Authorization: token {apiKey}` and fiat amount/currency | Receives BTCPay `checkoutLink` and redirects customer to the merchant's self-hosted Bitcoin/Lightning invoice screen |
| Webhook & API Verification | Customer completes Bitcoin or Lightning transfer and triggers Notify URL webhook or Return URL redirect | Calls `GET /api/v1/stores/{storeId}/invoices/{invoiceId}` verifying `status === 'Settled'` and matching metadata | Marks Dash SaaS invoice, booking, or subscription Paid and records BTCPay invoice ID |
| Invoice Expiration or Unreachable Node | 15-minute BTCPay FX rate window expires unpaid or merchant's self-hosted BTCPay server is offline | Handles `InvoiceExpired` state or HTTP connection timeout without mutating booking/plan status | Shows clear timeout/unavailable alert prompting customer to generate a fresh invoice or pick another method |


---

## 5. Changelog & Version History

- **Published:** 24 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : BTCPay Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : BTCPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce HTTPS SSRF Protection on Server URL & Verify BTCPay-Sig Webhooks**
   Because Company Admins supply arbitrary `BTCPay Server URL` endpoints, strictly block private/loopback RFC1918 IP ranges and non-HTTPS schemes to prevent tenant SSRF attacks, rename 'Public Key' to 'Greenfield API Token', and add a `Webhook Secret` field validating `BTCPay-Sig` (`sha256=...`) headers.

2. **[Workflow & Automation] Differentiate Lightning Instant Settlement vs On-Chain Processing States**
   Handle `InvoiceProcessing` (0-conf mempool detected) distinctly from `InvoiceSettled` (confirmed or instant Lightning BOLT11) so time-sensitive Bookings/LMS enrollments unlock instantly over Lightning while holding high-value SaaS plans until required on-chain confirmations.

3. **[Architecture & API] Integrate BTCPay Pull Payments for Automated Self-Custodial Refunds**
   Add optional `btcpay.store.cancreatepullpayments` support so cancelling a Booking or Beauty Spa Gift Card generates a claimable BTCPay Pull Payment refund link automatically without requiring manual wallet payouts.

4. **[UX & UI] Add Live Greenfield Connectivity & Permission Scope Checker in Settings**
   Provide a 'Test BTCPay Server' button that queries `/api/v1/api-keys/current` and `/api/v1/stores/{storeId}` to confirm the self-hosted node is reachable, TLS is valid, and `CanCreateInvoice`/`CanViewInvoice` scopes are granted.

5. **[Master HRMS Integration] Zero-Fee Sovereign HRIS Billing & Lightning Micro-Payments for Global Teams**
   Embed BTCPay Server into Master HRMS for privacy-first global enterprises to accept zero-fee SaaS subscriptions and instant Lightning micro-payments for modular LMS certifications, while logging locked fiat cost-basis per invoice.
