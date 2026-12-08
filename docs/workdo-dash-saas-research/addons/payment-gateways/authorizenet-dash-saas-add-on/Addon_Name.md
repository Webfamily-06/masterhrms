# AuthorizeNet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | AuthorizeNet |
| **Full Marketplace Title** | AuthorizeNet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Authorize.Net Payment Gateway Integration for Merchants |
| **Slug / Product ID** | `authorizenet-dash-saas-add-on` (WP ID: `9214`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #212 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 13 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 30 January 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/authorizenet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/authorize-net-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AuthorizeNet |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 614 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Authorize.Net (a Visa solution), an established enterprise payment gateway serving the United States, Canada, the Eurozone, the UK, Switzerland, Denmark, Norway, Poland, Sweden, and Australia (via AU MSP) across ten currencies (USD, CAD, EUR, GBP, CHF, DKK, NOK, PLN, SEK, AUD). Configured with Sandbox/Live Mode, Merchant Login ID, and Merchant Transaction Key, it supports Super Admin plan purchases and Company retainer, booking, Beauty Spa Gift Card, LMS, parking, and laundry collections.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **North American / European Finance Controller**
- **Card / Digital Wallet Customer**

### Key Functional Capabilities
- Ten-currency enterprise processing across USD, CAD, EUR, GBP, CHF, DKK, NOK, PLN, SEK, and AUD spanning North America, Europe, and Australia
- Sandbox and Live environment switching paired with Merchant Login ID and Merchant Transaction Key authentication
- Enterprise-grade fraud protection tools and reliable card/wallet payment processing backed by Visa's Authorize.Net infrastructure
- Dual Super Admin plan billing and Company retainer, deposit, tax, and customer service collections across Plans, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Real-time authorization and immediate order confirmation within Dash SaaS billing screens

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the AuthorizeNet Add-On (introduced v3.4), administrators log into their Authorize.Net Merchant Interface to generate an API Login ID and Transaction Key (referencing developer.authorize.net). Under Settings -> Payment Settings -> AuthorizeNet Gateway in Super Admin or Company scope, they choose Sandbox or Live mode, enter Merchant Login ID and Merchant Transaction Key, and save. When a tenant purchases a subscription plan or a customer pays a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS submits an authorized payment request to Authorize.Net's API/hosted checkout, evaluates the transaction response code, records the Authorize.Net transId in Dash SaaS, and activates the plan or customer service.

```mermaid
flowchart TD
  A["Activate Authorize.Net Add-On"] --> B["Configure Sandbox/Live Mode, Login ID & Transaction Key"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Submits Payment Transaction / Hosted Form Request"]
  D --> E["Authorize.Net Performs AVS, CVV, Fraud Filter & Card Authorization"]
  E --> F{"Response Code 1 Approved?"}
  F -->|"Approved"| G["Save transId, Mark Paid & Activate Plan, Retainer, or Booking"]
  F -->|"Declined / Held for Review"| H["Log Reason Code & Prompt Card Retry or Fraud Review"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Authorize.Net Merchant Setup | Admin selects Sandbox or Live mode, inputs Merchant Login ID and Merchant Transaction Key, and clicks Save | Stores merchantAuthentication credentials and binds apitest.authorize.net or api.authorize.net endpoints | Displays saved confirmation and adds Authorize.Net as a checkout option across enabled modules |
| Transaction Authorization | Customer submits card checkout via Authorize.Net for a Plan, Retainer, Booking, LMS course, or Gift Card | Transmits authCaptureTransaction (or Accept Hosted token) request with order total, currency, and billing metadata | Authorize.Net evaluates AVS/CVV/AFDS rules and returns responseCode (1=Approved, 2=Declined, 3=Error, 4=Held for Review) |
| Approved Settlement Sync | Authorize.Net returns responseCode 1 with transId and authCode | Persists transId into Dash SaaS Account/order tables and updates subscription or service entitlement | Marks order/retainer Paid, unlocks tenant plan or confirms booking/Gift Card, and displays approval receipt |
| AFDS Fraud Hold or AVS/CVV Decline | Authorize.Net returns responseCode 2 (Declined) or 4 (Held for Review) | Aborts immediate fulfillment, records AVS/CVV error message, and flags held transactions for merchant review | Displays clear payment decline or review-pending notice without activating plan or booking |


---

## 5. Changelog & Version History

- **Published:** 30 January 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Authorize.Net Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Public Client Key for Accept.js / Accept Hosted Tokenization (Reduce PCI to SAQ-A)**
   Add a Public Client Key input and tokenize card details in the browser via Authorize.Net Accept.js (opaqueData) or Accept Hosted iFrame so raw PAN/CVV numbers never touch the Dash SaaS server.

2. **[Architecture & API] Add Signature Key & Handle Held-for-Review (Code 4) Webhook Transitions**
   Add Authorize.Net's Signature Key in Settings and verify the X-ANET-Signature HMAC-SHA512 header on net.authorize.payment.fraud.approved, void.created, and refund.created webhooks so AFDS-held transactions reconcile automatically.

3. **[Workflow & Automation] Integrate ARB (Automated Recurring Billing) & CIM Customer Profiles**
   Leverage Authorize.Net Customer Information Manager (CIM) payment profiles and ARB subscriptions to automate recurring USD/CAD SaaS tenant plans and saved-card retainer billing plus eCheck (ACH) support.

4. **[UX & UI] Enable Smart Void vs. Refund Actions Based on Batch Settlement Status**
   Authorize.Net requires voidTransaction before daily batch cutoff and refundTransaction (with last 4 digits) after settlement; expose a unified Cancel/Refund button in Dash SaaS that checks getTransactionDetails automatically.

5. **[Master HRMS Integration] Support US/Canadian ACH eCheck Collections & Automated Merchant Batch Reconciliation**
   In Master HRMS for North American clients, pair Authorize.Net eCheck/card receipts with GetSettledBatchList API reconciliation so daily merchant deposits match GL bank feeds to the penny.
