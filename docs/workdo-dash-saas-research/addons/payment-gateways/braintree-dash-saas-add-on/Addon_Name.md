# Braintree — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Braintree |
| **Full Marketplace Title** | Braintree – Dash SaaS Add-On |
| **SEO Positioning Headline** | Braintree Payment Gateway Integration with PayPal Support |
| **Slug / Product ID** | `braintree-dash-saas-add-on` (WP ID: `15508`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #251 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/braintree-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/braintree-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Braintree |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 751 Words |

---

## 2. Core Add-On Function

Braintree (a PayPal service) equips WorkDo Dash SaaS with an enterprise-grade, multi-currency global payment gateway serving the United States, Canada, Europe, Australia, Singapore, Hong Kong, Malaysia, and New Zealand across USD, EUR, GBP, CAD, AUD, JPY, ZAR, and more. It allows Super Admins to process one-time platform plan purchases in real time while enabling Companies to collect payments via credit/debit cards, PayPal, and digital wallets across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Its primary business value is pairing PayPal's global checkout trust with multi-currency card acquiring in a single unified integration.

### Primary Roles & Actors
- **Super Admin (Global SaaS Plan Billing)**
- **Company Administrator (Multi-Currency Merchant)**
- **Global Customer / PayPal & Card Payer**
- **Accounting & Treasury Analyst**

### Key Functional Capabilities
- Braintree Merchant ID, Public Key, and Private Key credential management isolated between Super Admin and Company settings
- Multi-method payment acceptance covering credit/debit cards, PayPal wallet, digital wallets, and supported bank transfers
- Broad multi-currency processing spanning USD, EUR, GBP, CAD, AUD, NZD, HKD, CHF, NOK, SEK, JPY, and ZAR
- Real-time one-time Super Admin plan checkout with immediate plan activation and billing record synchronization
- Company-side checkout support for Bookings, Beauty Spa Management (plus Gift Cards in v8.2), LMS Course Purchases, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Braintree Add-On, sign up via Braintree Sandbox or Production portal to retrieve their Merchant ID, Public Key, and Private Key under API Settings, and save them under Super Admin Settings -> Braintree Settings or Company Login -> Settings -> Braintree Settings. When a company purchases a Dash SaaS plan or an end customer pays for a booking, spa gift card, event, or LMS course, the backend generates a client authorization token and renders Braintree's payment UI for card or PayPal selection. Upon payment-method nonce submission, Dash SaaS executes a server-side sale transaction via Braintree API, confirms real-time settlement status, and provisions the plan or service entitlement.

```mermaid
flowchart TD
  A["Activate Braintree and Save Merchant ID, Public, and Private Keys"] --> B["Request Braintree Client Token on Checkout Load"]
  B --> C["Customer Enters Card or Authorizes PayPal Wallet"]
  C --> D["Receive Payment Method Nonce from Client UI"]
  D --> E["Server Submits Braintree Transaction Sale"]
  E --> F{"Braintree Processor Approved?"}
  F -->|"Settling or Authorized"| G["Confirm Plan, LMS, Event, or Spa Gift Card"]
  F -->|"Declined"| H["Show Processor Decline Reason and Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Credential Storage | Admin enters Merchant ID, Public Key, and Private Key in Braintree Settings and clicks Save | Persists API key triad to tenant settings store and activates Braintree in available checkout methods | Displays saved notification and exposes Braintree tab in Super Admin Plan or Company module checkouts |
| Client Token Initialization | User opens checkout modal and selects Braintree as payment method | Backend authenticates with Braintree SDK using Merchant ID and Private Key to mint a scoped Client Token | Mounts Braintree Drop-in UI displaying card inputs and PayPal/digital wallet buttons |
| Nonce Capture & Transaction Sale | Customer authorizes PayPal or submits card fields and clicks Pay | Client SDK returns one-time payment_method_nonce; server invokes Braintree Transaction.sale() with submitForSettlement=true | Returns transaction ID, updates order status to Paid in real time, and sends confirmation to customer |
| Subscription Plan Activation | Successful Braintree settlement on Super Admin plan purchase flow | Logs paid order under Super Admin plan ledger and assigns selected package tier to the company tenant | Refreshes tenant workspace with newly unlocked plan limits and add-on entitlements |
| AVS/CVV or Fraud Decline | Braintree gateway rejects sale due to CVV mismatch, processor decline, or risk threshold | Captures gatewayRejectionReason and processorResponseCode without altering order fulfillment state | Displays actionable card/wallet error message while preserving checkout form context |


---

## 5. Changelog & Version History

- **Published:** 09 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Braintree Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Braintree Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Environment Selector and Per-Currency Merchant Account ID Mapping**
   Braintree requires a distinct Merchant Account ID (distinct from Merchant ID) for each settlement currency (e.g., USD vs EUR vs GBP). Add a Sandbox/Production toggle and a currency-to-MerchantAccountId mapping table so multi-currency companies do not fail with currency-mismatch errors.

2. **[Workflow & Automation] Upgrade Super Admin One-Time Plans to Braintree Vault & Subscriptions API**
   Dash SaaS currently treats Braintree plan payments as one-time purchases. Leverage Braintree's Payment Method Vault and Recurring Billing Subscriptions API with subscription_charged_successfully/unsuccessfully webhooks to automate SaaS plan renewals and dunning.

3. **[Security & Compliance] Mandate 3D Secure 2 (SCA) and Webhook Signature Verification**
   Enable Braintree 3D Secure 2 (verifyCard) automatically for European EEA/UK cards to satisfy PSD2 Strong Customer Authentication, and verify Braintree bt_signature/bt_payload webhooks for chargeback dispute alerts (dispute_opened/won/lost).

4. **[UX & UI] Expose Venmo, Apple Pay, and Google Pay Toggles in Drop-in Config**
   Allow Company Admins to individually enable PayPal Pay Later, Venmo (US), Apple Pay, and Google Pay inside Braintree Settings and auto-verify domain association files for Apple Pay directly from the admin panel.

5. **[Master HRMS Integration] Unified Global Multi-Entity HRIS Subscription & Training Billing**
   Bind Braintree Merchant Account IDs to Master HRMS legal entities so multinational HR deployments can bill regional subsidiaries, collect external academy/LMS tuition via PayPal or cards, and reconcile settlement batches automatically by entity currency.
