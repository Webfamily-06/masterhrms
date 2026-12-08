# Paynow — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Paynow |
| **Full Marketplace Title** | Paynow – Dash SaaS Add-On |
| **SEO Positioning Headline** | Paynow Payment Gateway Integration for Zimbabwean Business |
| **Slug / Product ID** | `paynow-dash-saas-add-on` (WP ID: `15507`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #307 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paynow-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/paynow-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paynow |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 710 Words |

---

## 2. Core Add-On Function

Paynow integrates Zimbabwe's leading localized payment gateway into WorkDo Dash SaaS, supporting Zimbabwe's unique mobile-money and dual-currency economy via EcoCash, OneMoney, Visa, Mastercard, and Zimswitch in ZWL and USD. Super Admins configure Paynow for one-time platform plan purchases, while Company tenants collect payments across LMS, Bookings, Beauty Spa Management (including v8.2 Gift Cards), Parking, Laundry, Events, and Hotel & Room Management. Real-time confirmation and automated reconciliation remove manual mobile-money screenshot verification for Zimbabwean businesses.

### Primary Roles & Actors
- **Super Admin (Zimbabwean SaaS Platform Operator)**
- **Company Merchant Administrator (Zimbabwe)**
- **Zimbabwean Customer (EcoCash / OneMoney / Zimswitch / Card Payer)**
- **Merchant Reconciliation Clerk**

### Key Functional Capabilities
- Four-control Paynow Settings form capturing Enable Paynow toggle, Paynow Mode (Sandbox/Live), Integration ID, and Integration Key
- Localized Zimbabwean payment acceptance covering EcoCash, OneMoney, Zimswitch, Visa, and Mastercard
- Dual-currency Zimbabwe support configured for USD and local currency (ZWL documented)
- Real-time payment confirmation with automated Dash SaaS reconciliation across eight operational modules
- Dual-scope billing spanning Super Admin plan purchases and Company Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, Parking, Laundry, Events, and Hotel & Room Management

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Paynow Add-On, generate an Integration ID and Integration Key via the Paynow Developer Portal (developers.paynow.co.zw), and enter them alongside the Enable toggle and Sandbox/Live Mode under Super Admin Settings -> Paynow Settings or Company Login -> Settings -> Paynow Settings. When a customer selects Paynow at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS hashes the request using the Integration Key, calls Paynow's initiate endpoint, and redirects the payer to complete EcoCash, OneMoney, Zimswitch, or card authorization. Paynow posts status updates to Dash SaaS's result URL and exposes a poll URL, enabling real-time reconciliation and immediate order confirmation.

```mermaid
flowchart TD
  A["Enable Paynow and Save Mode, Integration ID, and Key"] --> B["Compute SHA-512 Hash and Initiate Paynow Transaction"]
  B --> C["Receive browserurl and pollurl from Paynow"]
  C --> D["Customer Pays via EcoCash, OneMoney, Zimswitch, or Card"]
  D --> E["Receive resulturl Callback or Query pollurl"]
  E --> F{"Verified Hash and Status Paid?"}
  F -->|"Paid"| G["Reconcile Ledger and Confirm Plan, LMS, or Booking"]
  F -->|"Cancelled or Failed"| H["Keep Order Unpaid and Offer Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Paynow Gateway Configuration | Admin enables Paynow toggle, picks Sandbox/Live mode, and saves Integration ID and Integration Key | Stores mode-aware Paynow credentials under tenant configuration and enables Paynow checkout routing | Confirms settings save and surfaces Paynow across all enabled Zimbabwean modules |
| Transaction Initiation & URL Generation | Customer clicks Pay via Paynow on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Computes uppercase SHA-512 hash over form fields + Integration Key and posts to `/interface/initiatetransaction` | Receives `browserurl` and `pollurl`, persisting `pollurl` and redirecting customer to Paynow checkout |
| Result Callback & Poll Verification | Customer completes EcoCash/OneMoney/Zimswitch payment and Paynow posts to `resulturl` | Validates SHA-512 hash on callback payload (or polls `pollurl`), verifies `status === 'Paid'`, and records Paynow reference | Updates Dash SaaS ledger automatically and activates booking, hotel reservation, or subscription plan |
| Mobile Network Drop or Declined Push | EcoCash/OneMoney USSD session times out or user cancels on Paynow portal | Poll status returns `Cancelled` or `Failed`; order remains unpaid | Shows clear decline toast on return URL allowing customer to retry mobile money or card |


---

## 5. Changelog & Version History

- **Published:** 09 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Paynow Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Paynow Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Separate Dual-Currency Integration IDs (USD vs ZWG/ZiG) per Tenant**
   Paynow Zimbabwe issues distinct Integration ID/Key pairs per settlement currency, and Zimbabwe replaced ZWL with Zimbabwe Gold (`ZWG`/ZiG) in 2024. Allow configuring both a USD Integration ID/Key and a ZWG Integration ID/Key routed automatically by invoice currency.

2. **[UX & UI] Add Paynow Express Checkout (Remote Mobile STK Push) for EcoCash & OneMoney**
   Implement Paynow's `/interface/remotetransaction` Express Checkout endpoint so customers can enter their EcoCash or OneMoney phone number directly inside Dash SaaS and approve an instant USSD push without leaving the page.

3. **[Security & Compliance] Enforce Uppercase SHA-512 Hash Validation & Persistent pollurl Reconciliation**
   Verify Paynow's SHA-512 signature on every `resulturl` POST and run a resilient background worker polling stored `pollurl` endpoints for 15 minutes to catch delayed EcoCash/Zimswitch settlements cleanly.

4. **[Workflow & Automation] Enforce Paynow Sandbox Test-Email Rules & Add Pre-Flight Credential Test**
   Paynow Sandbox mode requires `authemail` to match the merchant's registered developer email or returns cryptic initiation errors. Auto-inject the configured test email in Sandbox mode and provide a one-click sandbox initiation test in settings.

5. **[Master HRMS Integration] Zimbabwean Dual-Currency HRIS Billing & RBZ-Aligned Financial Ledger Sync**
   Integrate Paynow into Master HRMS for Zimbabwean organizations managing dual-currency USD/ZWG operations so HRIS subscriptions, employee training fees, and EcoCash/OneMoney collections post cleanly to currency-segregated ledgers.
