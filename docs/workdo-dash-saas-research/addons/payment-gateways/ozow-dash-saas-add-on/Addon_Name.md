# Ozow — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Ozow |
| **Full Marketplace Title** | Ozow – Dash SaaS Add-On |
| **SEO Positioning Headline** | Ozow Instant EFT Payment Integration for South Africa |
| **Slug / Product ID** | `ozow-dash-saas-add-on` (WP ID: `13494`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #249 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 8 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 May 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/ozow-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/ozow-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Ozow |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 662 Words |

---

## 2. Core Add-On Function

Ozow provides South African Instant EFT (electronic funds transfer) payment processing inside WorkDo Dash SaaS, tailored strictly for South African Rand (ZAR) commerce without requiring customers to hold credit cards. Super Admins deploy Ozow to collect SaaS plan purchases from South African tenants, while Companies enable it across Bookings, Beauty Spa Management (updated in v8.2 for Gift Cards), LMS Course Purchases, Parking, and Laundry workflows. By authenticating bank-to-bank transfers with instant settlement confirmation and automated Dash SaaS reconciliation, Ozow captures high-conversion local bank payers with minimal chargeback exposure.

### Primary Roles & Actors
- **Super Admin (South African SaaS Plan Operator)**
- **Company Finance Administrator**
- **South African Bank Customer (Instant EFT Payer)**
- **Module Operations Manager (Bookings / LMS / Spa)**

### Key Functional Capabilities
- Three-credential API configuration panel capturing Ozow Site Key, Private Key, and API Key at both Super Admin and Company levels
- Native South African Rand (ZAR) Instant EFT bank-to-bank checkout flow with real-time payment confirmation
- In-platform payment processing across Plans, Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry
- Built-in transaction tracking, fee visibility, and automated financial reconciliation inside Dash SaaS reporting
- Independent Super Admin (Settings -> Ozow Settings) and Company (Settings -> System Settings -> Ozow Settings) gateway isolation

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Ozow Add-On, register a merchant profile on ozow.com to obtain their Site Key, Private Key, and API Key, and persist these credentials under Super Admin Settings -> Ozow Settings or Company Login -> Settings -> System Settings -> Ozow Settings. During checkout for a subscription plan, booking, LMS course, or Beauty Spa Gift Card, the customer selects Ozow and authenticates an Instant EFT transfer through their South African bank account. Ozow validates the transfer in real time and dispatches confirmation back to Dash SaaS, which reconciles the ZAR payment, records transaction fees, and immediately activates the purchased plan or service booking.

```mermaid
flowchart TD
  A["Activate Ozow Add-On"] --> B["Save Site Key, Private Key, and API Key"]
  B --> C["Customer Chooses Ozow Instant EFT in ZAR"]
  C --> D["Generate SHA-512 HashCheck and Launch Ozow Flow"]
  D --> E["Payer Authorizes Bank-to-Bank Instant EFT"]
  E --> F{"Ozow Notify Webhook Verified?"}
  F -->|"Complete"| G["Reconcile ZAR Ledger and Fulfill Plan or Service"]
  F -->|"Cancelled or Error"| H["Keep Order Pending and Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Ozow Gateway Setup | Admin submits Site Key, Private Key, and API Key in Ozow Settings | Stores credentials under the active tenant scope and marks Ozow active in the payment gateway registry | Shows confirmation toast and renders the Ozow checkout option for ZAR-configured modules |
| Instant EFT Payload Signing | Customer clicks Pay with Ozow on a Plan, Booking, LMS, or Beauty Spa Gift Card checkout | Assembles TransactionReference, BankReference, ZAR Amount, SiteCode, and Private Key to compute Ozow SHA-512 HashCheck | Launches Ozow bank-selection payment flow without breaking the customer session |
| Bank Transfer Confirmation | Ozow receives instant clearing confirmation from the payer's South African bank | Verifies inbound NotifyUrl signature and queries Ozow transaction status API using API Key | Marks transaction Complete, updates Dash SaaS reconciliation reports, and unlocks the booking, course, or subscription |
| EFT Cancellation or Bank Timeout | Customer aborts bank OTP verification or bank session expires | Receives Cancelled/PendingInvestigation status and leaves invoice/booking unpaid | Redirects customer back with clear status banner and option to re-initiate Instant EFT |


---

## 5. Changelog & Version History

- **Published:** 24 May 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Ozow Updated |
| `v4.2` | May 27th 2024 | Added | Add-on : Ozow Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Cryptographic SHA-512 HashCheck Verification on NotifyUrl**
   Validate every inbound Ozow NotifyUrl webhook by recomputing the lowercase SHA-512 HashCheck using the stored Private Key and cross-checking TransactionId via Ozow's GetTransaction API (using the API Key) before marking any SaaS plan or booking Paid.

2. **[Architecture & API] Add Explicit IsTest Sandbox Flag and BankReference Sanitizer**
   Ozow settings currently omit a Sandbox/IsTest toggle. Add an explicit IsTest boolean flag and enforce Ozow's strict 20-character alphanumeric BankReference sanitization rule so South African bank statements display clean, traceable invoice numbers.

3. **[Workflow & Automation] Support Ozow Automated Refunds API and PendingInvestigation Polling**
   Instant EFT cannot be reversed like a card authorization; integrate Ozow's Refund API for cancelled Beauty Spa appointments or LMS drops, and run a scheduled poller for PendingInvestigation transactions caused by intermittent South African banking outages.

4. **[UX & UI] Add ZAR-Only Currency Guard and South African Bank Trust Indicators**
   Hide or disable Ozow automatically when workspace currency is not ZAR (preventing gateway rejection at checkout), display major South African bank icons (FNB, Standard Bank, Absa, Nedbank, Capitec), and correct misleading Bahrain/debit-card help text.

5. **[Master HRMS Integration] South African Benefit Copay, Training & SARS-Ready ZAR Reconciliation**
   Connect Ozow Instant EFT in Master HRMS to collect South African tenant HRIS subscriptions, employee training/upskilling copays, or company-store charges in ZAR with automated bank-reference matching into SARS-ready accounting journals.
