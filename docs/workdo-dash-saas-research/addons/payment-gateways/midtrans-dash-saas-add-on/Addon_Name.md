# Midtrans — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Midtrans |
| **Full Marketplace Title** | Midtrans – Dash SaaS Add-On |
| **SEO Positioning Headline** | Midtrans Payment Gateway Integration for Indonesia |
| **Slug / Product ID** | `midtrans-dash-saas-add-on` (WP ID: `4624`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #184 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 17 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 October 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/midtrans-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/midtrans-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Midtrans |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 604 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Midtrans (GoTo Financial), Indonesia's premier payment gateway for Indonesian Rupiah (IDR) transactions across credit/debit cards, bank virtual accounts, digital wallets, and local Indonesian rails. Configured with Midtrans Environment (Sandbox/Live) and Midtrans Secret Key, it enables Super Admins to collect tenant plan purchases and Companies to process retainers, bookings, Beauty Spa Gift Cards, LMS courses, parking, and laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Indonesian Finance Administrator**
- **Indonesian Customer / Learner**

### Key Functional Capabilities
- Purpose-built Indonesian Rupiah (IDR) acceptance tailored for Indonesia's banking and e-wallet ecosystem
- Environment switcher supporting Midtrans Sandbox and Live modes paired with Midtrans Secret Key authentication
- Multi-method checkout across credit/debit cards, bank transfers, digital wallets, and Indonesian local payment options with built-in fraud prevention
- Dual-tier billing covering Super Admin subscription plan purchases and Company retainers, bookings, Beauty Spa Gift Cards, LMS, parking, and laundry
- Real-time transaction tracking and automated Dash SaaS payment confirmation

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Midtrans Add-On, sign in to the Midtrans Merchant Administration Portal (MAP) to copy their Server/Secret Key, and enter Midtrans Environment (Sandbox/Live) and Midtrans Secret Key under Settings -> Midtrans Gateway for Super Admin or Company scope. When a user checks out a plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes a Midtrans Snap/hosted transaction in IDR, lets the customer choose GoPay, QRIS, Indonesian bank Virtual Account, or card, verifies completion via Midtrans status/callback, and updates Dash SaaS Account and module records.

```mermaid
flowchart TD
  A["Activate Midtrans Add-On"] --> B["Select Sandbox/Live Environment & Enter Midtrans Secret Key"]
  B --> C["User Initiates IDR Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Midtrans Snap API for Transaction Token/Redirect"]
  D --> E["Customer Pays via GoPay, QRIS, Bank Virtual Account, or Card"]
  E --> F{"Midtrans Settlement / Capture Verification"}
  F -->|"settlement / capture"| G["Confirm IDR Payment & Activate Plan, Booking, or Gift Card"]
  F -->|"pending / deny / expire"| H["Hold Entitlement & Display Pending VA or Failure Notice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Midtrans Environment Setup | Admin selects Sandbox or Live environment, enters Midtrans Secret Key, and clicks Save | Routes requests to app.sandbox.midtrans.com or app.midtrans.com and stores Basic-Auth Server Key | Displays saved confirmation and surfaces Midtrans across active IDR checkout modules |
| Snap Token / Redirect Generation | Customer clicks Pay with Midtrans on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Formats integer IDR gross_amount (zero-decimal) and posts transaction_details to Midtrans Snap API | Opens Midtrans Snap payment interface displaying GoPay, QRIS, BCA/BNI/BRI/Mandiri Virtual Accounts, and cards |
| Payment Settlement Confirmation | Customer completes QRIS/GoPay scan or Virtual Account transfer and Midtrans emits settlement notification | Verifies transaction_status ('settlement' or 'capture' with fraud_status === 'accept') against order_id | Marks order/retainer Paid, unlocks plan or confirms booking/Gift Card, and generates receipt |
| Pending Virtual Account / Challenge Review | Customer chooses Bank Virtual Account/Alfamart (pending) or Midtrans FDS flags card as challenge | Retains Pending status without premature entitlement activation until settlement webhook arrives | Shows VA number/payment instructions or review notice with automatic status refresh once settled |


---

## 5. Changelog & Version History

- **Published:** 17 October 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v3.0` | November 20th 2023 | Added | Payment Gateway Add-on : Midtrans Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Verify SHA-512 signature_key on Midtrans HTTP Notification Webhooks**
   Implement a dedicated Midtrans HTTP notification webhook verifying `SHA512(order_id + status_code + gross_amount + ServerKey)` and explicitly evaluating both `transaction_status` and `fraud_status` ('accept' vs 'challenge') before granting entitlements.

2. **[UX & UI] Add Midtrans Client Key for Inline Snap.js Modal & Fix Razorpay Copy Typo**
   Add a Midtrans Client Key field so Dash SaaS can launch Midtrans Snap.js in-page (avoiding mobile redirect drop-offs for GoPay/QRIS deep links) and correct the erroneous 'Razorpay' reference in Feature 1.

3. **[Workflow & Automation] Support Asynchronous Pending States for Indonesian Virtual Accounts & Indomaret/Alfamart**
   Persist generated BCA/Mandiri/BRI/BNI VA numbers and Alfamart/Indomaret payment codes inside the customer's Dash SaaS invoice detail view with countdown timers and automatic webhook-driven activation upon payment.

4. **[Architecture & API] Enforce Zero-Decimal IDR Formatting & Expose Midtrans Core/Refunds API**
   Guarantee integer IDR rounding (Midtrans rejects fractional decimals in IDR), enforce unique order_id retries on abandoned Snap sessions, and integrate Midtrans Direct Refund API for booking/spa cancellations.

5. **[Master HRMS Integration] Connect Midtrans Settlements with Indonesian PPN (VAT) & GoTo Iris Disbursements**
   In Master HRMS for Indonesian entities, reconcile Midtrans IDR payouts with Indonesian 11%/12% PPN tax invoices and optionally pair with Midtrans Iris Payouts for domestic employee payroll and reimbursement transfers.
