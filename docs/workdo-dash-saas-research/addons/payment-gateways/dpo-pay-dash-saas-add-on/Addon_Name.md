# DPO Pay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | DPO Pay |
| **Full Marketplace Title** | DPO Pay – Dash SaaS Add-On |
| **SEO Positioning Headline** | DPO Pay Payment Gateway Integration for African Merchants |
| **Slug / Product ID** | `dpo-pay-dash-saas-add-on` (WP ID: `16035`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #244 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 9 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 23 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/dpo-pay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/dpo-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DPOPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 680 Words |

---

## 2. Core Add-On Function

DPO Pay (Direct Pay Online) integrates Pan-African multi-currency payment processing into WorkDo Dash SaaS, enabling merchants operating across Kenya, Tanzania, Uganda, South Africa, Rwanda, Ethiopia, and Zambia to accept KES, ZAR, TZS, and international card or mobile-money payments. It operates under a dual-tenant governance model where Super Admins collect company SaaS subscription plan payments and Company tenants collect downstream customer payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry modules. By embedding encrypted checkout directly into Dash SaaS workflows with rapid regional settlement, it eliminates cross-border collection friction for African service enterprises.

### Primary Roles & Actors
- **Super Admin (SaaS Plan Billing Manager)**
- **Company Administrator (Tenant Payment Configurator)**
- **African Service Customer / LMS Learner**
- **Finance & Reconciliation Officer**

### Key Functional Capabilities
- Dedicated API Key Settings panel supporting Company Token and Service Type credentials obtained from dpogroup.com
- Dual-scope gateway activation separating Super Admin subscription plan billing from Company operational payment collection
- Embedded, end-to-end encrypted in-platform payment experience avoiding disruptive third-party checkout redirects
- Multi-currency African payment acceptance spanning KES, ZAR, TZS, and regional currencies across East and Southern Africa
- Cross-module payment collection covering Plans, Bookings, Beauty Spa Management (plus Gift Cards in v8.2), LMS Course Purchases, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Setup begins by activating the DPO Pay Add-On in WorkDo Dash SaaS and retrieving a Company Token and Service Type from the DPO Group merchant portal, which are entered independently under Super Admin Settings -> DPO Pay Settings (for tenant plan upgrades) or Company Login -> Settings -> DPO Pay Settings (for customer modules). During core operations, when a tenant purchases a SaaS plan or an end customer checks out for a Booking, Beauty Spa Gift Card, or LMS course, selecting DPO Pay initializes an encrypted transaction token and collects payment details directly in the checkout flow. Upon DPO authorization and settlement verification, Dash SaaS records the payment against the originating module, activates the subscription or booking entitlement, and updates tenant financial records.

```mermaid
flowchart TD
  A["Activate DPO Pay Add-On"] --> B["Configure Company Token and Service Type"]
  B --> C["Select DPO Pay at Plan or Module Checkout"]
  C --> D["Encrypt Payload and Request DPO Transaction Token"]
  D --> E["Customer Completes Embedded African Card or Mobile Payment"]
  E --> F{"DPO VerifyToken Approved?"}
  F -->|"Yes"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"No"| H["Display Failure Toast and Retain Unpaid State"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gateway Credential Configuration | Super Admin or Company Admin saves Company Token and Service Type under DPO Pay Settings | Validates non-empty credential strings, persists tenant-scoped gateway configuration, and toggles module availability flag | Displays settings-saved confirmation and exposes DPO Pay as an active payment tab across enabled checkout modals |
| Checkout Initiation | Customer selects DPO Pay on a Booking, Beauty Spa Gift Card, LMS Course, or SaaS Plan invoice | Packages order amount, ISO currency (KES/ZAR/TZS), Service Type, and Company Token to generate a DPO payment session | Renders encrypted DPO Pay embedded payment interface inside the Dash SaaS checkout container |
| Authorization & Verification | Customer submits encrypted card or mobile-money authorization within DPO Pay | DPO processes regional acquiring authorization and returns transaction token callback for server-side verification | Transitions transaction state to Paid, generates payment receipt record, and confirms booking or course enrollment |
| SaaS Plan Provisioning | Company Admin completes plan upgrade checkout through Super Admin DPO Pay gateway | Reconciles verified DPO settlement against target plan tier and updates tenant subscription quota | Unlocks upgraded workspace modules immediately and appends paid plan order to Super Admin billing history |
| Failed or Declined Payment Handling | DPO returns insufficient funds, invalid Service Type, or authorization timeout | Logs declined response code without mutating booking confirmation or plan expiration date | Renders inline error alert allowing the customer to retry payment or switch to another enabled gateway |


---

## 5. Changelog & Version History

- **Published:** 23 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : DPOPay Updated |
| `v4.5` | August 7th 2024 | Added | Add-on : DPO Pay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Sandbox/Live Toggle and ServiceType Mapping per Vertical**
   DPO Pay configuration currently exposes only a single Company Token and Service Type with no Sandbox vs Production environment switch. Add an explicit environment toggle (secure.3gdirectpay.com vs sandbox) and allow mapping distinct DPO Service Types to Bookings, LMS, and Beauty Spa categories so settlement reports reconcile cleanly by business line.

2. **[Security & Compliance] Implement Mandatory Server-Side verifyToken Polling and Push Webhooks**
   Prevent spoofed return URLs by enforcing server-side XML/REST verifyToken validation on every callback and registering DPO Push Notification (PTL/webhook) listeners to reconcile delayed East African mobile-money confirmations (M-Pesa/Airtel Money) automatically.

3. **[Workflow & Automation] Enforce African Currency & PTL Expiration Guards**
   Pre-validate workspace currency (KES, ZAR, TZS, UGX, RWF, ZMW) against the DPO merchant account's enabled currencies before calling createToken, and configure Payment Time Limit (PTL) timeouts so abandoned booking or parking slots automatically release.

4. **[UX & UI] Add Live Credential Ping and Fix Swapped Regional Metadata**
   Include a 'Test DPO Connection' button in DPO Pay Settings that verifies the Company Token and Service Type against DPO's test endpoint before saving, and correct inverted Countries/Currencies labels and stray cryptocurrency text in admin help copy.

5. **[Master HRMS Integration] Multi-Currency African HR Training, Recruitment & Contractor Ledger Sync**
   Integrate DPO Pay into Master HRMS's regional treasury layer so African subsidiaries can collect external training/certification fees, recruitment assessment fees, or tenant HRIS subscriptions in KES/ZAR/TZS while automatically posting FX-normalized journal entries to the HRMS general ledger.
