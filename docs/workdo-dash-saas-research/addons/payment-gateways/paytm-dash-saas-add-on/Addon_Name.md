# Paytm — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Paytm |
| **Full Marketplace Title** | Paytm – Dash SaaS Add-On |
| **SEO Positioning Headline** | Paytm Payment Gateway Integration for Indian Businesses |
| **Slug / Product ID** | `paytm-dash-saas-add-on` (WP ID: `2944`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #173 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 20 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paytm-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-paytm/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paytm |
| **Captured Media Assets** | 4 Product Images · 1 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 570 Words |

---

## 2. Core Add-On Function

Integrates India's ubiquitous Paytm payment ecosystem into WorkDo Dash SaaS, supporting India, the United States, Eurozone countries, and Kuwait (INR, USD, EUR, KWD, plus Paytm's 95+ international currency capability). Utilizing Merchant ID, Merchant Key, and Industry Type credentials, it enables Super Admins and Companies to collect one-time plan payments and plan-linked service fees via UPI, Paytm Wallet, cards, net banking, Paytm Postpaid (BNPL), and EMI.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Indian Billing / Accounts Officer**
- **End Customer / Subscriber**

### Key Functional Capabilities
- Access to India's vast urban and rural Paytm consumer base across UPI, Paytm Wallet, credit/debit cards, net banking, Paytm Postpaid (BNPL), and EMI
- Domestic INR collections paired with international acceptance across USD, EUR, KWD and Paytm's broader 95-currency international gateway
- Dual Super Admin and Company configuration using Merchant ID, Merchant Key, and Industry Type
- Built-in tax, coupon, and discount computation during Company Plan-module checkout plus v8.2 Beauty Spa Gift Card support
- Fast direct merchant bank settlements with real-time transaction status tracking and fraud protection

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Administrators activate the Paytm Add-On, sign in at dashboard.paytm.com under Developer Settings -> API Keys to choose Staging or Production credentials, and copy their Merchant ID, Merchant Key, and Industry Type. They configure these credentials in Super Admin Login -> Settings -> Paytm Settings or Company Login -> Settings -> Paytm Settings and save. When a user pays for a SaaS subscription plan, company service, or Beauty Spa Gift Card, Dash SaaS calculates taxes, coupons, and discounts, signs a Paytm payment request, redirects/launches Paytm checkout (UPI/Wallet/Card/BNPL/EMI), verifies the callback transaction status, and updates the order ledger with real-time payment confirmation.

```mermaid
flowchart TD
  A["Activate Paytm Add-On"] --> B["Configure Merchant ID, Merchant Key & Industry Type in Settings"]
  B --> C["User Initiates Plan or Service Checkout with Tax & Coupon Calc"]
  C --> D["Dash SaaS Generates Signed Paytm Transaction Token"]
  D --> E["Customer Pays via UPI, Paytm Wallet, Card, Postpaid BNPL, or EMI"]
  E --> F{"Paytm Checksum & Order Status Verification"}
  F -->|"TXN_SUCCESS"| G["Activate Plan or Confirm Gift Card/Service & Log Transaction"]
  F -->|"TXN_FAILURE / PENDING"| H["Halt Activation & Show Payment Status Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Paytm Credential Configuration | Admin enters Merchant ID, Merchant Key, and Industry Type in Paytm Settings and clicks Save | Stores Paytm merchant credentials in Super Admin or Company settings storage and activates the gateway | Displays saved confirmation and surfaces Paytm on eligible Plan and Gift Card checkout pages |
| Checksum & Checkout Initiation | User selects Paytm at checkout after applying optional coupons and tax rules | Generates unique ORDER_ID, computes Paytm checksum signature using Merchant Key, and opens Paytm payment flow | Presents Paytm payment screen with UPI apps, Paytm Wallet, Net Banking, Postpaid, and EMI tabs |
| Transaction Verification | Paytm returns signed callback response after customer completes UPI or wallet payment | Verifies Paytm checksum hash and confirms TXN_SUCCESS status against Paytm Transaction Status API | Marks Dash SaaS order Paid, activates tenant plan or Gift Card, and writes transaction ID into payment history |
| Pending / Declined UPI or Wallet Transfer | UPI payment times out or Paytm returns TXN_FAILURE / PENDING | Prevents plan/service activation and preserves pending transaction reference for status re-check | Displays failure/pending alert so user can retry or verify bank debit status |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Paytm Updated |
| `v1.3` | Jun 30th 2023 | Added | Payment Gateway Add-on : Paytm Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Explicit Staging/Production Mode, Website & Channel ID Configuration**
   Paytm's Initiate Transaction API requires explicit Website (`WEBSTAGING` vs. `DEFAULT`), Channel ID (`WEB`/`WAP`), and Staging vs. Production host URLs; expose these fields in Paytm Settings instead of hardcoding defaults that break production cutovers.

2. **[Security & Compliance] Mandate Server-to-Server Order Status API Verification & Webhook Checksums**
   Validate CHECKSUMHASH via Paytm's official AES/SHA-256 checksum library AND execute a server-to-server call to Paytm's /v3/order/status endpoint before marking plans Paid, plus add a webhook handler for delayed UPI PENDING->SUCCESS transitions.

3. **[Workflow & Automation] Adopt Paytm Subscriptions API (UPI AutoPay / Card SI) for SaaS Renewals**
   Enable recurring mandates via Paytm Subscriptions API so Indian SaaS tenants automatically renew monthly/annual WorkDo plans in compliance with RBI e-Mandate pre-debit notification rules.

4. **[UX & UI] Upgrade to Paytm JS Checkout Modal & Expand Company Module Coverage**
   Embed Paytm's JS Checkout overlay for zero-redirect UPI QR scanning and bring module parity across Invoices, Bookings, LMS, and Hotel Management alongside existing Plan and Beauty Spa Gift Card flows.

5. **[Master HRMS Integration] Integrate Paytm Payouts & GST-Compliant Tax Receipts for Indian Employers**
   In Master HRMS, pair inbound Paytm collections (capturing merchant GSTIN and settlement UTRs) with Paytm Payouts API to disburse employee travel advances, meal allowances, and contractor payouts instantly to UPI/bank accounts.
