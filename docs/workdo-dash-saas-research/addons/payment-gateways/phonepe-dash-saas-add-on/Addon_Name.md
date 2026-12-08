# PhonePe — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PhonePe |
| **Full Marketplace Title** | PhonePe – Dash SaaS Add-On |
| **SEO Positioning Headline** | PhonePe UPI Payment Gateway Integration for Merchants |
| **Slug / Product ID** | `phonepe-dash-saas-add-on` (WP ID: `7748`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #211 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 13 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 January 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/phonepe-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/phonepe-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PhonePe |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 665 Words |

---

## 2. Core Add-On Function

Integrates India's dominant UPI payment platform, PhonePe, into WorkDo Dash SaaS with regional currency support across India, the UAE, Singapore, and Sri Lanka (INR, AED, SGD, LKR). Supporting UPI, cards, wallets, and net banking for Super Admin plan purchases and Company-side retainers, bookings, Beauty Spa Gift Cards, LMS courses, parking, and laundry, it delivers real-time payment status tracking and dashboard reporting.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Indian Finance & Operations Manager**
- **UPI / Mobile Customer**

### Key Functional Capabilities
- Direct PhonePe UPI, wallet, credit/debit card, and net banking acceptance tailored for high-frequency Indian mobile checkout
- Multi-corridor currency coverage spanning INR, AED, SGD, and LKR across India, UAE, Singapore, and Sri Lanka
- Sandbox/Live environment mode switching alongside Client ID and Client Secret credential configuration
- Dual Super Admin plan-purchase checkout and Company retainer, booking, Beauty Spa Gift Card, LMS, parking, and laundry payment support
- Real-time payment tracking, transaction history access, and financial reporting inside the Dash SaaS dashboard

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the PhonePe Add-On and onboard their business account at business.phonepe.com. In Dash SaaS Payment Settings -> PhonePe Gateway (Super Admin or Company scope), they select PhonePe Mode (Sandbox or Live), enter Client ID and Client Secret (reflecting PhonePe's v2 OAuth client-credentials flow, though Step 1 of the doc still references legacy MID and Salt Key), and save. At checkout for a plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS acquires an auth token / initiates a PhonePe pay session, presents UPI/card/wallet checkout, verifies payment completion via PhonePe's Status API/callback, and confirms the order in real time.

```mermaid
flowchart TD
  A["Activate PhonePe Add-On"] --> B["Configure Sandbox/Live Mode, Client ID & Client Secret"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Authenticates with PhonePe OAuth & Creates Pay Request"]
  D --> E["Customer Completes UPI Intent/QR, PhonePe Wallet, Card, or Net Banking"]
  E --> F{"PhonePe Order Status API Verification"}
  F -->|"COMPLETED / PAYMENT_SUCCESS"| G["Update Dash Dashboard Ledger & Confirm Plan or Service"]
  F -->|"PENDING / FAILED"| H["Hold Entitlement & Trigger Status Recheck or Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PhonePe Credential Configuration | Admin selects Sandbox or Live mode, inputs Client ID and Client Secret, and clicks Save | Stores PhonePe OAuth credentials and binds Sandbox (api-preprod.phonepe.com) or Production endpoints | Displays saved confirmation and activates PhonePe on eligible checkout screens |
| UPI / Checkout Session Creation | Customer chooses PhonePe on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Converts amount to paise (x100), requests PhonePe OAuth bearer token (v2) or signed payload, and generates checkout redirect/iframe URL | Launches PhonePe Standard Checkout displaying UPI QR, UPI app intent, PhonePe Wallet, cards, and net banking |
| Status Reconciliation & Confirmation | Customer approves UPI PIN in PhonePe/GPay/Paytm and browser returns to callback URL | Calls PhonePe Order Status API with merchantOrderId to confirm COMPLETED status and verify exact paise amount | Marks transaction Paid, activates subscription plan or confirms booking/Gift Card, and populates payment history report |
| UPI Timeout / Pending Bank Response | NPCI UPI switch delays confirmation or customer rejects UPI collect request | Receives PENDING or FAILED state and withholds service activation until terminal status is verified | Displays pending/failed banner instructing buyer to check status or retry |


---

## 5. Changelog & Version History

- **Published:** 01 January 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : PhonePe Payment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Resolve PhonePe PG v1 vs. v2 Credential Mismatch & Add Client Version Field**
   PhonePe PG v2 OAuth strictly requires `client_id`, `client_secret`, AND `client_version` to mint bearer tokens; add the missing Client Version input, reconcile Step 1 documentation away from deprecated MID/Salt Key instructions, and cache OAuth tokens until expiry.

2. **[Security & Compliance] Implement PhonePe v2 S2S Callback SHA-256 Authorization Verification**
   Add Webhook Username and Password fields in PhonePe Settings and validate the `Authorization: SHA256(username:password)` header on PhonePe server-to-server callbacks to reconcile delayed NPCI UPI transactions safely.

3. **[Workflow & Automation] Add Scheduled Reconciliation Poller for UPI PENDING Transactions & Refund API**
   Follow PhonePe's mandated reconciliation schedule (polling Order Status API at 20s, 30s, 60s, and 5m intervals for PENDING UPI payments) and wire PhonePe's v2 Refund API for Beauty Spa/Booking cancellations.

4. **[UX & UI] Embed PhonePe PayPage iFrame Modal & Clarify UPI International Corridors**
   Use PhonePe's PayPage JS iFrame (`window.PhonePeCheckout.transact`) to keep users inside Dash SaaS as promised by the 'Convenience' doc claim, and add clear UPI International eligibility notices for AED/SGD/LKR.

5. **[Master HRMS Integration] Auto-Tag UPI Merchant UTRs & Support PhonePe UPI AutoPay for HRMS SaaS Billing**
   In Master HRMS, persist PhonePe transactionId and NPCI UTR numbers into GST accounting journals and enable PhonePe Recurring/AutoPay mandates for automated monthly HR SaaS plan renewals.
