# Pesapal — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Pesapal |
| **Full Marketplace Title** | Pesapal – Dash SaaS Add-On |
| **SEO Positioning Headline** | Pesapal Payment Gateway Integration for East Africa |
| **Slug / Product ID** | `pesapal-dash-saas-add-on` (WP ID: `20388`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #284 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 13 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/pesapal-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/pesapal-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Pesapal |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 681 Words |

---

## 2. Core Add-On Function

Pesapal connects WorkDo Dash SaaS with East and Southern Africa's flagship multi-channel payment gateway serving Kenya, Tanzania, Uganda, Rwanda, Malawi, Zambia, South Africa, and Zimbabwe across KES, UGX, TZS, and related regional currencies. It empowers Super Admins to collect SaaS plan payments and Companies to accept Mobile Money (M-Pesa, Airtel Money, MTN MoMo), Visa, Mastercard, and bank transfers across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry. Priced at $29, it addresses mobile-money-dominated East African markets with OAuth-authenticated real-time checkout and automated reconciliation.

### Primary Roles & Actors
- **Super Admin (East African SaaS Operator)**
- **Company Merchant Administrator**
- **East African Customer (M-Pesa / Airtel Money / Card Payer)**
- **Regional Finance & Settlement Analyst**

### Key Functional Capabilities
- OAuth-based Consumer Key and Consumer Secret Key configuration with Mode selector (Sandbox/Live) for Super Admin and Company levels
- Regional omnichannel acceptance spanning East African Mobile Money services, Visa, Mastercard, and bank transfers
- Multi-country East and Southern African currency reach including KES, UGX, and TZS (documented with typo 'TZA')
- Real-time payment processing with automated transaction status syncing into Dash SaaS financial records
- Multi-module checkout coverage across Plans, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a merchant account at pesapal.com, obtain their Consumer Key and Consumer Secret from API Credentials, and configure Mode, Consumer Key, and Consumer Secret Key under Super Admin Settings -> Pesapal Settings or Company Login -> Settings -> Pesapal Settings. When a customer selects Pesapal at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS exchanges the Consumer Key and Secret for an OAuth Bearer token, submits an order request, and renders Pesapal's checkout interface for M-Pesa, Airtel Money, or card payment. Once Pesapal confirms payment, Dash SaaS verifies transaction status, updates the ledger automatically, and provisions the service or plan.

```mermaid
flowchart TD
  A["Activate Pesapal and Save Mode, Consumer Key, and Secret"] --> B["Authenticate via Pesapal OAuth RequestToken"]
  B --> C["Submit Order Request with IPN Notification ID"]
  C --> D["Customer Pays via M-Pesa, Airtel Money, or Card"]
  D --> E["Receive Pesapal IPN Callback and Query Status"]
  E --> F{"Transaction Status Completed?"}
  F -->|"Yes"| G["Reconcile Ledger and Activate Plan or Booking"]
  F -->|"No"| H["Retain Pending Status and Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Pesapal OAuth Configuration | Admin selects Sandbox or Live Mode and saves Consumer Key and Consumer Secret Key | Stores credentials in tenant settings and switches Pesapal base URL between cybqa.pesapal.com and pay.pesapal.com | Confirms settings save and exposes Pesapal as an active checkout option |
| Token Acquisition & Order Submission | Customer chooses Pesapal for a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls `/api/Auth/RequestToken` for JWT bearer token and posts order payload to `/api/Transactions/SubmitOrderRequest` | Returns Pesapal `redirect_url` and `order_tracking_id`, displaying Pesapal Mobile Money/Card checkout frame |
| IPN Callback & Status Verification | Customer approves M-Pesa STK push or card 3DS challenge and Pesapal triggers IPN/callback | Server queries `/api/Transactions/GetTransactionStatus?orderTrackingId=...` to verify payment_status_code | Updates order status to Paid automatically, records confirmation code, and fulfills booking or plan |
| Mobile Money Timeout or Cancellation | M-Pesa prompt expires or customer cancels payment on Pesapal hosted page | Status query returns FAILED or INVALID; order remains unpaid in Dash SaaS | Displays failure banner on redirect and allows customer to re-attempt Mobile Money or switch to card |


---

## 5. Changelog & Version History

- **Published:** 13 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Pesapal Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Pesapal Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Automate Pesapal API 3.0 IPN URL Registration (RegisterIPN) & Persist ipn_id**
   Pesapal API 3.0 requires a registered `notification_id` (IPN ID) on every `SubmitOrderRequest`. Automatically invoke `POST /api/URLSetup/RegisterIPN` when admins save credentials, store the returned `ipn_id` per tenant, and display its active registration badge in settings.

2. **[Workflow & Automation] Cache 5-Minute JWT Bearer Tokens & Poll Unconfirmed M-Pesa Orders**
   Cache Pesapal's short-lived OAuth bearer token per tenant to avoid redundant auth calls during checkout spikes, and schedule a background `GetTransactionStatus` sweep for orders still pending after 2 minutes when telecom callbacks lag.

3. **[UX & UI] Fix TZA->TZS Currency Typo, Pre-fill Customer MSISDN & Clean Copy-Paste Text**
   Correct `TZA` to ISO-4217 `TZS`, map all eight regional currencies (`KES`, `UGX`, `TZS`, `RWF`, `MWK`, `ZMW`, `ZAR`, `USD`), pre-fill the payer's phone number into `billing_address.phone_number` for one-tap M-Pesa prompts, and strip stray Patnow/crypto text.

4. **[Security & Compliance] Enforce Strict orderTrackingId & MerchantReference Idempotency Verification**
   Validate that the `OrderMerchantReference` and `amount` returned by `GetTransactionStatus` match the exact Dash SaaS invoice/booking and enforce idempotency locks so duplicate Pesapal IPN retries never double-credit plans or gift cards.

5. **[Master HRMS Integration] East African HRIS Subscription Billing & M-Pesa Training/Welfare Ledger Sync**
   Connect Pesapal 3.0 to Master HRMS so East African HR deployments can collect tenant subscription fees and employee LMS/certification payments via M-Pesa/Airtel Money with automated KES/UGX/TZS accounting reconciliation.
