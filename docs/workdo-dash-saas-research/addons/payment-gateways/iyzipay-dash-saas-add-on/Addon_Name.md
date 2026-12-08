# iyzipay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | iyzipay |
| **Full Marketplace Title** | iyzipay – Dash SaaS Add-On |
| **SEO Positioning Headline** | Iyzipay Payment Gateway Integration with Card Instalments |
| **Slug / Product ID** | `iyzipay-dash-saas-add-on` (WP ID: `3178`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #189 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 16 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 June 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/iyzipay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-iyzipay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Iyzipay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 803 Words |

---

## 2. Core Add-On Function

Integrates Turkey's iyzico (Iyzipay) payment gateway into WorkDo Dash SaaS, supporting Turkish Lira (TRY default) plus USD, EUR, GBP, RUB, CHF, and NOK across Turkey, the US, Eurozone, UK, Russia, Switzerland, and Norway. Uniquely well-documented in this batch, it explicitly supports workspace-wise and module-wise Company configuration, iyzico Sandbox registration, card installment plans, hosted checkout forms, and refund workflows across Plans, Bookings, Beauty Spa Gift Cards, LMS, Parking, Laundry, and Hotel Management.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Workspace Finance Manager**
- **Turkish / Cross-Border Cardholder**

### Key Functional Capabilities
- Card installment (taksit) support alongside standard credit/debit card processing via iyzico's encrypted hosted checkout form
- Multi-currency support anchored in TRY (default) with merchant-enabled USD, EUR, GBP, RUB, CHF, and NOK acceptance
- Explicit Workspace-wise and Module-wise configuration isolation under Settings -> System Settings -> Iyzipay Settings
- Built-in Sandbox/Live mode toggle paired with Iyzipay API Key and Iyzipay Secret Key plus dedicated iyzico sandbox registration guidance
- Cross-module coverage spanning Super Admin Plans, Company Plan Subscriptions, Bookings, Beauty Spa Gift Cards, LMS, Hotel, Parking, and Laundry with Refund signal support

### Cross-Module Ecosystem Touchpoints
`Account` · `Workspace` · `Super Admin` · `Company Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After activating the Iyzipay Add-On, administrators register a test account on sandbox-merchant.iyzipay.com (or live iyzico portal) to retrieve their API Key and Secret Key. Super Admins configure global Iyzipay settings (Mode, API Key, Secret Key) under System Settings -> Iyzipay Settings to enable company plan subscriptions, while Company Admins configure workspace-wise keys under Settings -> System Settings -> Iyzipay Settings for customer-facing modules. At checkout for a plan, booking, LMS course, hotel reservation, or Beauty Spa Gift Card, Dash SaaS initializes an iyzico Checkout Form token, redirects the buyer to Iyzipay's hosted form (supporting Turkish installments), retrieves and verifies payment status upon callback, and activates the subscription or booking instantly.

```mermaid
flowchart TD
  A["Activate Iyzipay Add-On"] --> B["Configure Sandbox/Live Mode, API Key & Secret Key per Workspace"]
  B --> C["User Selects Iyzipay on Plan, Booking, Hotel, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Iyzipay CheckoutFormInitialize API"]
  D --> E["Redirect Buyer to iyzico Hosted Checkout Form with Installments"]
  E --> F["Callback Triggers Server Retrieve CheckoutForm Request with Token"]
  F -->|"paymentStatus SUCCESS"| G["Activate Plan, Confirm Booking/LMS/Gift Card & Store Payment ID"]
  F -->|"FAILURE / FRAUD BLOCK"| H["Display iyzico Error Message & Retain Unpaid Order"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Workspace-Wise Credential Setup | Super Admin or Company Admin sets Mode (Sandbox/Live), API Key, and Secret Key and clicks Save | Stores credentials scoped to global Super Admin or individual Company Workspace and binds sandbox/production iyzico base URL | Displays saved confirmation and activates Iyzipay across selected workspace modules |
| Checkout Form Initialization | Company Admin pays for Plan Subscription or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Submits buyer, billing/shipping address, basketItems, price, paidPrice, and currency (TRY/USD/EUR/etc.) to iyzico CheckoutFormInitialize | Renders or redirects to iyzico's hosted checkout form displaying card inputs and eligible Turkish installment options |
| Token Verification & Fulfillment | iyzico posts payment token to callbackUrl after 3DS verification | Executes server-side CheckoutFormRetrieve using API Key/Secret Key and confirms paymentStatus === 'SUCCESS' | Activates plan subscription or confirms booking/Gift Card, saves paymentTransactionId for future refunds, and issues receipt |
| Buyer Field Validation or Fraud Decline | Mandatory iyzico fields (e.g., identityNumber, buyer IP, billing city) are missing or iyzico fraud engine rejects card | Receives iyzico errorCode/errorMessage and aborts checkout initialization or capture | Displays failure banner to customer without activating entitlements |


---

## 5. Changelog & Version History

- **Published:** 26 June 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : Iyzipay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Persist paymentTransactionId & Expose Full/Partial iyzico Refund/Cancel UI**
   Iyzipay's Refund API requires per-item paymentTransactionId (distinct from paymentId) and distinguishes same-day Cancel vs. post-settlement Refund; store transaction line IDs and provide one-click Cancel/Refund actions in Dash SaaS Billing.

2. **[Security & Compliance] Verify iyzico IYZWSv2 Signature Headers & Support Webhook Reconciliation**
   Ensure all API requests use iyzico's current IYZWSv2 HMAC-SHA256 authorization scheme (migrating off legacy PKI v1) and verify X-IYZ-SIGNATURE-V3 on iyzico webhook notifications for delayed 3DS callbacks.

3. **[UX & UI] Collect Mandatory Turkish Buyer Fields Cleanly & Display Installment Breakdown**
   iyzico strictly requires buyer identityNumber (TCKN), GSM number, and billing address; capture these cleanly in Checkout forms instead of sending dummy placeholder values that trigger fraud rejections, and show paidPrice vs. installment interest on receipts.

4. **[Workflow & Automation] Integrate iyzico Subscription API for Automated TRY/EUR Plan Renewals**
   Connect WorkDo SaaS Plans to iyzico's native Subscription Pricing Plans API so recurring tenant renewals, retries, and upgrade proration run automatically.

5. **[Master HRMS Integration] Map Multi-Workspace iyzico Sub-Merchant Payouts to HRMS Cost Centers**
   In Master HRMS multi-branch Turkish deployments, leverage iyzico Marketplace Sub-Merchant settlement data to allocate revenue and gateway commissions cleanly across workspace cost centers.
