# PayTR — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PayTR |
| **Full Marketplace Title** | PayTR – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayTR Payment Gateway Integration for Turkish Merchants |
| **Slug / Product ID** | `paytr-dash-saas-add-on` (WP ID: `3488`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #183 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 17 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paytr-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-paytr/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayTR |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 500 Words |

---

## 2. Core Add-On Function

Integrates Turkey's PayTR payment gateway into WorkDo Dash SaaS to enable Turkish merchants to accept Turkish Lira (TRY/TL) payments via local cards, bank transfers, and digital wallets. Uniquely among regional gateways in this batch, its configuration explicitly captures PayTR Mode (Sandbox/Live), Merchant ID, Merchant Key, and Merchant Salt—providing the cryptographic material required for PayTR Direkt/iFrame HMAC token signing across Plans, Invoices, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Turkish Finance / Billing Specialist**
- **Turkish Customer / Student**

### Key Functional Capabilities
- Dedicated Turkish market billing in Turkish Lira (TRY/TL) with local card, bank transfer, and digital wallet acceptance
- Full four-field cryptographic credential configuration: PayTR Mode (Sandbox/Live), Merchant ID, Merchant Key, and Merchant Salt
- Integration grounded in PayTR's Direkt / iFrame API architecture for secure tokenized payment sessions
- Super Admin subscription plan checkout alongside Company invoice templates, retainers, tax compliance, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Real-time transaction tracking and signed callback verification preventing tampered payment confirmations

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the PayTR Add-On, log into paytr.com to obtain their Merchant ID, Merchant Key, and Merchant Salt (guided by dev.paytr.com/en/direkt-api), and configure them alongside Sandbox or Live mode under Settings -> PayTR Gateway for Super Admin or Company scope. At checkout for a plan, invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS generates a base64 HMAC-SHA256 paytr_token using Merchant ID, Merchant Key, and Merchant Salt, initializes PayTR's payment session in kurus (TRY * 100), validates PayTR's signed callback hash upon card/3DS completion, responds 'OK', and updates the Dash SaaS order or invoice automatically.

```mermaid
flowchart TD
  A["Activate PayTR Add-On"] --> B["Configure Mode, Merchant ID, Merchant Key & Merchant Salt"]
  B --> C["User Initiates TRY Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Computes HMAC-SHA256 PayTR Token & User Basket"]
  D --> E["Render PayTR Hosted/iFrame Checkout with 3D Secure"]
  E --> F{"Verify PayTR Callback Hash with Merchant Salt & Key"}
  F -->|"Valid & Status Success"| G["Return OK, Mark TRY Order Paid & Activate Entitlement"]
  F -->|"Hash Invalid or Failed"| H["Reject Callback & Keep Order Unpaid"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PayTR Cryptographic Setup | Admin selects Sandbox or Live mode, enters Merchant ID, Merchant Key, and Merchant Salt, and clicks Save | Stores credentials and HMAC salt securely for Super Admin or Company scope and enables PayTR | Displays saved confirmation and surfaces PayTR on Turkish Lira checkout screens |
| Tokenized Session Initialization | Customer chooses PayTR on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Encodes user_basket, converts TRY amount to kurus (x100), signs paytr_token with Merchant Salt + Key, and calls PayTR get-token API | Opens PayTR 3D Secure card/bank checkout frame with localized Turkish payment options |
| Signed Callback Verification | PayTR posts payment result (merchant_oid, status, total_amount, hash) to Dash SaaS notification URL | Recomputes base64 HMAC-SHA256 using merchant_oid + merchant_salt + status + total_amount and verifies constant-time equality | Returns plain-text 'OK' to PayTR, marks invoice/plan/booking Paid, and triggers receipt generation |
| 3DS Failure or Invalid Hash | Cardholder fails Turkish bank 3DS SMS verification or callback fails HMAC check | Logs failed_reason_code/failed_reason_msg and rejects entitlement activation | Displays Turkish/localized decline reason to buyer while preserving unpaid order |


---

## 5. Changelog & Version History

- **Published:** 21 July 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : PayTR Updated |
| `v2.0` | Jul 25th 2023 | Added | Payment Gateway Add-on : PayTR Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Expose Turkish Credit Card Installment (Taksit) Controls & Callback URL Copy Widget**
   Add configurable no_installment and max_installment (1–12 months) selectors in Company Settings for Turkish Bonus/World/Axess/Maximum cards, plus a read-only copyable Callback URL box admins must paste into PayTR's Merchant Panel.

2. **[Architecture & API] Enforce Accurate Client IP Resolution & Idempotent merchant_oid Handling**
   PayTR strictly validates user_ip and rejects non-alphanumeric merchant_oid strings; ensure reverse-proxy X-Forwarded-For sanitization, alphanumeric-only merchant_oid generation, and idempotent 'OK' responses when PayTR retries callbacks.

3. **[Security & Compliance] Restrict PayTR Callback Endpoint & Add PayTR Return/Refund API**
   Log and alert on HMAC hash mismatches, enforce TLS 1.2+, and wire PayTR's /odeme/iade refund API so Turkish admins can execute partial/full TRY refunds directly from Dash SaaS bookings and invoices.

4. **[Workflow & Automation] Support PayTR Link API & Card Storage (CAPI) for Recurring SaaS Plans**
   Integrate PayTR's stored-card tokenization (utoken/ctoken) so Turkish companies on Dash SaaS can auto-renew monthly TRY plans and recurring retainers seamlessly.

5. **[Master HRMS Integration] Connect PayTR TRY Collections with Turkish e-Fatura & KDV Tax Reporting**
   In Master HRMS for Turkish employers, export PayTR installment commission differentials and verified payment references into Turkish KDV (VAT) ledgers and GIB e-Fatura / e-Arşiv reconciliation feeds.
