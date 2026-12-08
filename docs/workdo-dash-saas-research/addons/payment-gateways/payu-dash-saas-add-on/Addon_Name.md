# PayU — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PayU |
| **Full Marketplace Title** | PayU – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayU Payment Gateway Integration with EMI and UPI Support |
| **Slug / Product ID** | `payu-dash-saas-add-on` (WP ID: `15693`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #252 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 8 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/payu-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payu-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayU |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 25 Sections · 756 Words |

---

## 2. Core Add-On Function

PayU integrates a PCI-DSS compliant, multi-method payment gateway into WorkDo Dash SaaS with deep optimization for India (UPI, EMI, Net Banking, domestic wallets, saved cards via docs.payu.in) alongside global currency support across USD, EUR, GBP, and INR. Super Admins configure PayU to collect company subscription plan payments, while Companies deploy it for Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry payments. Its real-time transaction confirmation and dashboard refund/dispute tooling help high-volume Indian and cross-border merchants minimize checkout drop-offs.

### Primary Roles & Actors
- **Super Admin (Platform Subscription Billing)**
- **Company Administrator (Indian / Global Merchant)**
- **Customer Paying via UPI, EMI, Net Banking, or Cards**
- **Finance Operations Specialist (Refund & Dispute Handler)**

### Key Functional Capabilities
- Comprehensive PayU Settings configuration storing Mode (Sandbox/Live), Merchant ID, Salt Key, Client ID, and Client Secret
- Diverse payment acceptance spanning UPI, credit/debit cards, EMI installments, Net Banking, and digital wallets
- Accelerated repeat checkout with saved-card tokenization and low-friction UPI collection flows
- Real-time transaction status confirmation synced back to Dash SaaS order and plan records
- Cross-module payment collection across Plans, Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS, Parking, and Laundry
- Post-payment refund and chargeback dispute management surfaced through the PayU merchant portal

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Setup begins by registering on the PayU Developer Portal (docs.payu.in) to obtain Merchant Key/ID, Salt Key, Client ID, and Client Secret in Sandbox or Live mode, then saving those fields under Super Admin Settings -> PayU Settings or Company Login -> Settings -> PayU Settings. At checkout for a SaaS plan, booking, spa gift card, or LMS course, Dash SaaS generates a cryptographically hashed PayU payment request and directs the customer to pay via UPI, EMI, Net Banking, wallets, or saved cards. Once PayU confirms authorization in real time, the callback updates the Dash SaaS payment status, unlocks the service or plan, and records the transaction for downstream refund or dispute tracking.

```mermaid
flowchart TD
  A["Activate PayU Add-On"] --> B["Configure Mode, Merchant ID, Salt, Client ID, and Secret"]
  B --> C["Customer Selects PayU at Plan or Service Checkout"]
  C --> D["Compute SHA-512 Request Hash and Open PayU Checkout"]
  D --> E["Payer Completes UPI, EMI, Net Banking, or Card Auth"]
  E --> F{"Verify Reverse SHA-512 Hash and Status?"}
  F -->|"Success"| G["Update Order Status and Activate Plan or Booking"]
  F -->|"Failed or Pending"| H["Log Failure Code and Allow Retry or Refund Sync"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PayU API Configuration | Admin enters Mode, Merchant ID, Salt Key, Client ID, and Client Secret and submits PayU Settings | Stores mode-aware credentials and enables PayU adapter for the active Super Admin or Company tenant | Confirms settings save and renders PayU as an available checkout gateway |
| Checkout Hash Generation | Customer chooses PayU for a Plan, Booking, Beauty Spa Gift Card, or LMS payment | Generates unique txnid and calculates SHA-512 signature over Merchant Key, txnid, amount, productinfo, customer details, and Salt Key | Launches PayU checkout modal/redirect showing UPI, EMI, Net Banking, wallet, and card options |
| Instant Payment Callback Verification | PayU posts transaction result to success/failure callback URL after UPI or card completion | Validates reverse SHA-512 hash using Salt Key and records mihpayid against the Dash SaaS order | Marks order Paid instantly, triggers booking/LMS fulfillment, and displays payment confirmation |
| Post-Payment Refund Handling | Merchant initiates a refund or resolves a dispute via the PayU dashboard | PayU processes refund against mihpayid and transitions settlement status externally | Credits customer's original UPI/card source while requiring status alignment in merchant accounting |
| Failed or Dropped UPI Session | Customer declines UPI collect request or session times out on bank ACS screen | Records failed status code and preserves unpaid invoice/booking lock | Shows decline banner in Dash SaaS with one-click retry option |


---

## 5. Changelog & Version History

- **Published:** 15 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : PayU Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : PayU Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Separate PayU India (Bolt/UPI) from PayU GPO (Europe/US) Adapters**
   PayU India (payu.in, using Key + Salt SHA-512) and PayU GPO (Europe/LatAm, using OAuth Client ID + Client Secret) have fundamentally different APIs and endpoints. Split region selection cleanly in PayU Settings so admins only enter relevant credentials and requests hit the exact regional API host.

2. **[Security & Compliance] Add Mandatory Server-to-Server verify_payment Reconciliation for UPI**
   Browser redirects frequently drop on mobile UPI apps in India. Implement PayU's server-to-server verify_payment API polling and signed S2S webhook listener so stuck 'User Dropped' UPI payments reconcile accurately without double-charging or missed enrollments.

3. **[Workflow & Automation] Embed In-App PayU Refund API & EMI Configuration Controls**
   Instead of forcing finance teams into the external PayU portal for refunds, invoke PayU's cancel_refund_transaction API directly from Dash SaaS Booking/LMS cancellation screens, and expose EMI tenure eligibility settings for high-ticket LMS courses.

4. **[UX & UI] Support UPI Intent Deep-Links and Dynamic QR Codes on Checkout**
   Render instant UPI QR codes on desktop and native UPI Intent app switches (GPay, PhonePe, Paytm) on mobile checkouts to cut Indian payment completion time below 15 seconds.

5. **[Master HRMS Integration] Indian Enterprise LMS Fees, Employee Advance Recovery & GST Ledger Sync**
   Integrate PayU UPI AutoPay/eNACH and EMI options into Master HRMS for Indian tenant HRIS subscriptions, employee loan/advance repayments, and GST-compliant e-invoice reconciliation with HSN/SAC tax breakdown.
