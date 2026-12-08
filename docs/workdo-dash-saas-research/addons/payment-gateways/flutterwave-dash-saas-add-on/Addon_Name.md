# Flutterwave — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Flutterwave |
| **Full Marketplace Title** | Flutterwave – Dash SaaS Add-On |
| **SEO Positioning Headline** | Flutterwave Payment Gateway Integration Across Africa |
| **Slug / Product ID** | `flutterwave-dash-saas-add-on` (WP ID: `2943`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #136 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 31 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/flutterwave-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-flutterwave/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Flutterwave |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 679 Words |

---

## 2. Core Add-On Function

Integrates Flutterwave into WorkDo Dash SaaS to deliver pan-African and international payment processing across Nigeria, Kenya, Ghana, South Africa, Uganda, and beyond in USD, EUR, GBP, NGN, GHS, and additional local currencies. It supports both recurring SaaS subscription plans for Super Admins and multi-method customer payments (cards, bank transfers, mobile money, and wallets) across Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking Slot Bookings, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **African Operations / Finance Manager**
- **End Customer / Subscriber**

### Key Functional Capabilities
- Unified Public Key and Secret Key setup across Super Admin and Company Settings panels
- Pan-African localized payment support covering credit/debit cards, bank transfers, M-Pesa/MTN/Airtel mobile money, and digital wallets
- Multi-currency transaction handling across NGN, GHS, KES, ZAR, UGX, USD, EUR, and GBP
- Hosted Flutterwave checkout redirect paired with real-time Flutterwave Transaction Verification API reconciliation
- Cross-module coverage spanning recurring Plans, Bookings, Beauty Spa Gift Cards, LMS, Parking Slot Bookings, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After activating the paid Flutterwave Add-On, administrators log into the Flutterwave Dashboard (Settings -> API) to copy their Public Key and Secret Key. They enter these credentials under Super Admin Settings for subscription plans or Company Settings (Settings -> Flutterwave Settings) for customer service modules. At checkout, Dash SaaS redirects the customer to Flutterwave's hosted payment page where they choose cards, bank transfer, mobile money, or digital wallets in their local currency. Once completed, Dash SaaS calls Flutterwave's Transaction Verification API to confirm payment status and amount before activating the subscription plan, booking, parking slot, LMS course, or Beauty Spa Gift Card.

```mermaid
flowchart TD
  A["Activate Flutterwave Add-On"] --> B["Configure Public Key & Secret Key in Super Admin or Company Settings"]
  B --> C["Customer Selects Flutterwave on Plan, Booking, Parking, or Spa Checkout"]
  C --> D["Redirect to Flutterwave Hosted Checkout Page"]
  D --> E["Customer Pays via Card, Mobile Money, Bank Transfer, or Wallet"]
  E --> F["Backend Calls Flutterwave Transaction Verification API"]
  F -->|"Verified & Currency Matched"| G["Record Payment & Activate Subscription, Booking, or Gift Card"]
  F -->|"Failed or Mismatched"| H["Reject Order & Notify Customer to Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| API Key Configuration | Admin inputs Flutterwave Public Key and Secret Key in Flutterwave Settings and clicks Save | Stores credentials for the active tenant or Super Admin scope and registers Flutterwave as an eligible payment method | Displays settings updated notification and exposes Flutterwave across configured checkout views |
| Hosted Checkout Redirect | Customer clicks Pay with Flutterwave on a Plan, Booking, Beauty Spa Gift Card, or Parking Slot Booking | Generates unique tx_ref, attaches local currency/customer metadata, and initializes Flutterwave hosted payment link | Redirects browser to Flutterwave hosted page displaying region-appropriate Mobile Money, card, and bank options |
| Real-Time Transaction Verification | Flutterwave returns transaction_id and tx_ref to the Dash SaaS callback endpoint | Executes GET /v3/transactions/{id}/verify with Secret Key, validating status='successful', currency, and charged_amount >= expected | Marks transaction Paid, activates subscription or confirms booking/parking slot/Gift Card, and emits receipt |
| Mobile Money Timeout / Failure | Customer fails to approve STK Push / USSD prompt on M-Pesa or MTN MoMo | Verification returns failed/pending status; Dash SaaS withholds entitlement activation | Shows clear decline message with option to retry using another mobile money network or card |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Flutterwave Updated |
| `v1.3` | Jun 30th 2023 | Added | Payment Gateway Add-on : Flutterwave Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add verif-hash Webhook Secret Validation for Async Mobile Money**
   Add a Webhook Secret Hash field in Flutterwave Settings and verify the verif-hash HTTP header on charge.completed webhooks so asynchronous M-Pesa, MTN MoMo, and Nigerian bank transfers reconcile reliably even if the customer closes their browser.

2. **[Architecture & API] Strictly Validate Currency & Charged Amount During Verification**
   Because Flutterwave supports dozens of African and global currencies, enforce server-side checks matching response.data.currency and response.data.amount against the internal Dash SaaS invoice record to defeat parameter-tampering currency downgrade attacks.

3. **[Workflow & Automation] Map Super Admin Plans to Flutterwave Payment Plans & Recurring Tokens**
   Sync Dash SaaS recurring subscription tiers with Flutterwave Payment Plans API so monthly/annual tenant renewals run automatically and sync cancellation/failed-charge events back to tenant access state.

4. **[UX & UI] Separate Test/Live Keys & Expose Country-Specific Payment Channel Controls**
   Add explicit Test vs. Live environment fields and allow Company Admins to toggle specific Flutterwave payment_options (card, mobilemoneykenya, mobilemoneyghana, ussd, banktransfer) per tenant country.

5. **[Master HRMS Integration] Enable Flutterwave Transfers for Pan-African Cross-Border Payroll**
   In Master HRMS, extend Flutterwave integration to outbound Transfers API so multi-country African employers can disburse salaries and field-agent stipends directly to local bank accounts and Mobile Money wallets across NGN, KES, GHS, UGX, and ZAR.
