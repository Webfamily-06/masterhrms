# Monnify — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Monnify |
| **Full Marketplace Title** | Monnify – Dash SaaS Add-On |
| **SEO Positioning Headline** | Monnify Payment Gateway Integration for Nigerian Business |
| **Slug / Product ID** | `monnify-dash-saas-add-on` (WP ID: `19779`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #308 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 23 December 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/monnify-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/dash-saas-monnify-payment-gateway/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Monnify |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 678 Words |

---

## 2. Core Add-On Function

Monnify (powered by Moniepoint) brings Nigeria and Ghana's premier virtual-account, bank transfer, debit card, and USSD payment infrastructure into WorkDo Dash SaaS for Nigerian Naira (NGN) commerce. Super Admins deploy Monnify to collect one-time platform subscription plan payments, while Company tenants collect customer payments across LMS, Bookings, Beauty Spa Management (including v8.2 Gift Cards), Parking, Laundry, Events, and Hotel & Room Management. Its signature unique virtual account generation and instant transfer notifications solve Nigeria's high card-decline rates by making bank transfers effortless and automatically reconciled.

### Primary Roles & Actors
- **Super Admin (Nigerian / West African SaaS Operator)**
- **Company Merchant Administrator (Nigeria / Ghana)**
- **Nigerian Customer (Bank Transfer / USSD / Card Payer)**
- **Treasury & Bank Reconciliation Specialist**

### Key Functional Capabilities
- Settings panel capturing Enable Monnify toggle, Monnify Mode (Sandbox/Live), API Key, and Secret Key (with Contract Code generated in portal)
- Multi-channel Nigerian payment acceptance covering dynamic virtual-account bank transfers, debit cards, and USSD codes
- Real-time transaction status notifications eliminating manual bank-alert screenshot reconciliation
- Dual-tenant governance separating Super Admin one-time SaaS plan purchases from Company operational collections
- Broad module compatibility across Plans, LMS, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), Parking, Laundry, Events, and Hotel & Room Management

### Cross-Module Ecosystem Touchpoints
`Account` · `Contract` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register at the Monnify Admin Portal (app.monnify.com) to retrieve their API Key, Secret Key, and Contract Code, then configure Enable Monnify, Monnify Mode (Sandbox/Live), API Key, and Secret Key under Super Admin Settings -> Monnify Settings or Company Login -> Settings -> Monnify Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS authenticates via Monnify Basic Auth to obtain a Bearer token, initializes an NGN payment session, and displays Monnify's checkout options (dynamic bank transfer account, card, or USSD). When the transfer clears, Monnify sends an instant notification updating Dash SaaS payment status and activating the order.

```mermaid
flowchart TD
  A["Configure Monnify Mode, API Key, Secret Key, and Contract Code"] --> B["Exchange Basic Auth for Monnify Bearer Token"]
  B --> C["Initialize NGN Transaction via Monnify API"]
  C --> D["Customer Pays via Dynamic Virtual Account, USSD, or Card"]
  D --> E["Monnify Fires Transaction Webhook and Callback"]
  E --> F{"Verify monnify-signature and PAID Status?"}
  F -->|"PAID"| G["Confirm Plan, LMS, Booking, or Spa Gift Card"]
  F -->|"EXPIRED or FAILED"| H["Retain Unpaid Order and Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Monnify Credential Setup | Admin toggles Enable Monnify, selects Sandbox/Live mode, and saves API Key and Secret Key | Stores mode-aware Monnify credentials and targets sandbox.monnify.com or api.monnify.com endpoints | Displays saved notification and exposes Monnify across enabled NGN module checkouts |
| Transaction Initialization | Customer clicks Pay via Monnify on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Requests Bearer JWT via `/api/v1/auth/login` and calls `/api/v1/merchant/transactions/init-transaction` with NGN amount and payment methods | Opens Monnify checkout modal presenting a unique bank transfer account number, USSD string, and card entry |
| Instant Bank Transfer Confirmation | Payer transfers NGN from their Nigerian bank app to the generated dynamic virtual account | Monnify matches NIP transfer in real time, fires confirmation callback/webhook, and Dash SaaS verifies `/api/v2/transactions/{ref}` | Marks invoice/booking Paid immediately and dispatches confirmation receipt without manual review |
| Dynamic Account Expiry or Missing Contract Code | Transfer window expires unpaid or transaction initialization fails because Contract Code was omitted | Records expired/API error state without activating booking or plan upgrade | Shows clear error message allowing payer to generate a fresh virtual account or alert admin |


---

## 5. Changelog & Version History

- **Published:** 23 December 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Monnify Updated |
| `v5.6` | December 23rd 2024 | Added | Add-on : Monnify Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Expose Mandatory Contract Code Field & Support Ghana (GHS) Settlement**
   Add the missing `Contract Code` input explicitly into Step 5 of Monnify Settings (required by Monnify's `/init-transaction` and reserved-account endpoints), validate it on save, and add `GHS` currency support to match the documented Ghana market coverage.

2. **[Security & Compliance] Verify monnify-signature HMAC-SHA512 Webhooks & Re-Query Transaction v2 API**
   Compute HMAC-SHA512 over the raw webhook JSON body using the Monnify Secret Key to validate the `monnify-signature` header on `SUCCESSFUL_TRANSACTION` events, then cross-check exact `amountPaid` via `GET /api/v2/transactions/{encodedRef}` to defend against underpaid bank transfers.

3. **[Workflow & Automation] Issue Persistent Monnify Reserved Virtual Accounts per Company Tenant**
   Leverage Monnify's Reserved Accounts API (`/api/v2/bank-transfer/reserved-accounts`) to assign each Company tenant a permanent dedicated NUBAN account number so SaaS plan renewals and recurring retainers settle automatically whenever the company wires NGN.

4. **[UX & UI] Display Bank Transfer Countdown, One-Click Account Copy & USSD Dial Links**
   Surface a live dynamic-account expiry timer, copy-to-clipboard NUBAN button, and tappable `tel:*...#` USSD bank strings directly in checkout to maximize conversion on Nigerian mobile devices.

5. **[Master HRMS Integration] Dedicated Employee Virtual Accounts for Loan/Co-op Recovery & Nigerian HRIS Billing**
   Embed Monnify into Master HRMS for Nigerian enterprises to assign dedicated Monnify NUBAN accounts to employees for automated staff-loan/cooperative repayments and to collect tenant HRIS subscriptions with zero-touch NGN bank reconciliation.
