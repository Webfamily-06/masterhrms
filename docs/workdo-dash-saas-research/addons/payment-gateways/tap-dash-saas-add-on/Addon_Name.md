# Tap — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Tap |
| **Full Marketplace Title** | Tap – Dash SaaS Add-On |
| **SEO Positioning Headline** | Tap Payments Gateway Integration for Gulf Merchants |
| **Slug / Product ID** | `tap-dash-saas-add-on` (WP ID: `7581`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #170 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 21 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 December 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/tap-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-tap/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Tap |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 703 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Tap Payments, a premier GCC payment fintech serving Saudi Arabia, Kuwait, Bahrain, the UAE, and Qatar across nine currencies (AED, BHD, EUR, GBP, KWD, OMR, QAR, SAR, USD). Using a streamlined Tap Secret Key configuration, it handles Super Admin subscription plan purchases and Company customer collections across Retainers, Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **GCC Finance Manager**
- **Gulf Region Customer / Learner**

### Key Functional Capabilities
- Multi-country GCC coverage across Saudi Arabia, Kuwait, Bahrain, UAE, and Qatar with native support for AED, BHD, KWD, OMR, QAR, SAR plus USD, EUR, GBP
- Streamlined setup via Tap Secret Key in both Super Admin Settings and Company Payment Settings
- Dual-tier billing supporting one-time Super Admin tenant plan purchases and Company retainer, booking, LMS, and Beauty Spa Gift Card collections
- Secure encrypted transaction processing via Tap's Middle East payment rails and hosted checkout
- Real-time transaction tracking and instant status updates across supported Dash SaaS service modules

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the paid Tap Add-On and generate a Tap Secret Key from their Tap Payments merchant portal. Within Dash SaaS, Super Admins and Company Admins open Settings -> Payment Settings -> Tap Gateway, enter their Tap Secret Key, and save. When a tenant upgrades a plan or a Gulf customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card, they choose Tap, submit payment details via Tap's checkout experience, and Tap authorizes and confirms the charge in AED/SAR/KWD/BHD/QAR/OMR or major global currencies, updating Dash SaaS orders and confirming the service automatically.

```mermaid
flowchart TD
  A["Activate Tap Payments Add-On"] --> B["Enter Tap Secret Key in Super Admin or Company Payment Settings"]
  B --> C["User Selects Tap for Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Tap Charge Request in GCC or Global Currency"]
  D --> E["Customer Completes Regional GCC Card or Wallet Authorization on Tap"]
  E --> F{"Tap Charge Capture Verification"}
  F -->|"CAPTURED"| G["Update Dash SaaS Ledger & Activate Plan, Booking, or Gift Card"]
  F -->|"DECLINED / ABANDONED"| H["Keep Order Unpaid & Display Tap Decline Message"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Tap Secret Key Setup | Admin enters Tap Secret Key in Settings -> Payment Settings -> Tap Gateway and clicks Save | Persists sk_test_/sk_live_ bearer token for the active Super Admin or Company scope and activates Tap | Saves configuration and lists Tap as an active checkout option for enabled GCC currencies |
| Charge Creation & Redirect | Customer selects Tap on a Plan, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Calls Tap Charges API (/v2/charges) with amount, 3-decimal-aware currency (KWD/BHD/OMR), customer details, and redirect URL | Redirects customer to Tap's secure payment page for 3DS card or regional GCC debit authorization |
| Charge Verification & Fulfillment | Tap redirects back with tap_id after authorization | Queries GET /v2/charges/{tap_id} using Tap Secret Key to verify status === 'CAPTURED' | Marks Dash SaaS transaction Paid, confirms plan upgrade or service booking/Gift Card, and emits receipt |
| Authorization Failure | Customer fails 3DS OTP or Tap returns DECLINED/CANCELLED status | Logs gateway response code and leaves order or retainer unpaid | Displays decline notice prompting customer to retry or pick an alternative payment method |


---

## 5. Changelog & Version History

- **Published:** 28 December 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Tap Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Tap Payment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Enforce 3-Decimal Currency Precision for KWD, BHD & OMR**
   Kuwaiti Dinar (KWD), Bahraini Dinar (BHD), and Omani Riyal (OMR) use 3 decimal places (fils/baisa) unlike 2-decimal SAR/AED/USD; validate and format Tap Charge payloads dynamically by ISO-4217 exponent so Gulf transactions never fail rounding validation.

2. **[Security & Compliance] Verify Tap Webhook Hashstring Signatures & Separate Test/Live Vaults**
   Implement Tap's post URL webhook listener validating the HMAC-SHA256 hashstring header (id, amount, currency, gateway_reference, payment_reference, status, created) and separate Test (sk_test_) vs. Live (sk_live_) key fields with an explicit mode switch.

3. **[UX & UI] Expose Explicit GCC Local Payment Badges (mada, KNET, BENEFIT, Apple Pay)**
   Add Tap Publishable Key support for goSell/Card SDK v2 and dynamically surface country-specific rails (KNET in Kuwait, mada/STC Pay in Saudi Arabia, BENEFIT in Bahrain, Apple Pay) plus bilingual Arabic/English checkout.

4. **[Workflow & Automation] Add In-App Tap Refunds API & Split/Marketplace Settlement Support**
   Expose Tap Refunds API (/v2/refunds) directly inside Dash SaaS Booking and Spa views to automate cancellation refunds, and support Tap Destinations API for multi-branch Gulf franchises.

5. **[Master HRMS Integration] Reconcile Multi-Currency GCC Receipts with WPS & Corporate Treasury**
   In Master HRMS for Gulf enterprises, feed Tap captured charges with currency-specific fee breakdowns into multi-entity treasury accounts to support cash forecasting ahead of Saudi/UAE WPS payroll runs.
