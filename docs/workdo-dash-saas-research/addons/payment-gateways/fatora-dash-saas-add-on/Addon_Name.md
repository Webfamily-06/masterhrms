# Fatora — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fatora |
| **Full Marketplace Title** | Fatora – Dash SaaS Add-On |
| **SEO Positioning Headline** | Fatora Payment Gateway Integration for Qatari Business |
| **Slug / Product ID** | `fatora-dash-saas-add-on` (WP ID: `15696`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #213 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 13 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fatora-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/fatora-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fatora |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 700 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Fatora, a Qatari-born Middle East and international payment gateway targeting Qatar, the UAE, Saudi Arabia, Kuwait, Bahrain, Oman, Turkey, Malaysia, the US, UK, EU, and Australia. Configured with a single Fatora API Key, it enables Super Admins to collect tenant plan subscriptions and Companies to process retainers, bookings, Beauty Spa Gift Cards, LMS courses, parking, and laundry with automated payment reconciliation.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Qatari / GCC Finance Manager**
- **Middle East & International Customer**

### Key Functional Capabilities
- Qatari and broader GCC/international merchant reach across 14 listed markets including Qatar, UAE, Saudi Arabia, Kuwait, Bahrain, Oman, EU, US, UK, Australia, Malaysia, and Turkey
- Ultra-simple single-field Fatora API Key setup across Super Admin and Company Payment Settings
- Real-time hosted checkout processing with automatic payment status reconciliation in Dash SaaS
- Dual-tier billing covering Super Admin plan upgrades and Company retainers, deposits, bookings, Beauty Spa Gift Cards, LMS, parking, and laundry
- Encrypted checkout session handling lowering administrative reconciliation overhead

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Fatora Add-On (introduced v4.4, updated v5.7 and v8.2), register a developer/merchant account at fatora.io/en to generate their API Key, and paste the Fatora API Key under Settings -> Payment Settings -> Fatora Gateway in Super Admin or Company Settings. When a tenant purchases a subscription plan or a customer checks out a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Fatora's Checkout API with the API Key, redirects the customer to Fatora's hosted payment page, verifies transaction confirmation via Fatora's verify endpoint upon return, and updates Dash SaaS payment and booking records automatically.

```mermaid
flowchart TD
  A["Activate Fatora Add-On"] --> B["Enter Fatora API Key in Super Admin or Company Payment Settings"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Fatora Checkout API with API Key & Order Ref"]
  D --> E["Redirect Customer to Fatora Hosted Payment Page"]
  E --> F["Backend Verifies Payment via Fatora Verify API on Callback"]
  F -->|"SUCCESS"| G["Reconcile Dash Order/Retainer & Activate Plan or Booking"]
  F -->|"FAILED / CANCELLED"| H["Keep Order Unpaid & Display Fatora Checkout Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Fatora API Key Configuration | Admin enters Fatora API Key in Payment Settings and clicks Save | Stores api_key header credential scoped to Super Admin or Company tenant and activates Fatora | Displays saved confirmation and reveals Fatora as a checkout option across enabled modules |
| Hosted Checkout Generation | Customer chooses Fatora on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v1/payments/checkout with amount, currency, order_id, client details, success_url, and failure_url | Redirects buyer to Fatora hosted payment URL supporting cards and regional Qatari/GCC methods |
| Verify API Reconciliation | Fatora completes charge and redirects customer to success_url with transaction_id and order_id | Calls Fatora POST /v1/payments/verify with api_key to confirm status === 'SUCCESS' and verify settled amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or booking/Gift Card, and logs Fatora transaction ID |
| Failure Redirect | Customer cancels or card fails 3DS and Fatora routes to failure_url | Logs failed response code without modifying subscription or booking status | Displays clear payment failure message with option to retry |


---

## 5. Changelog & Version History

- **Published:** 15 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Fatora Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Fatora Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Add Native QAR (Qatari Riyal) & NAPS/QPay Support Plus Scrub Erroneous Copy**
   Explicitly add QAR (plus SAR/AED/KWD/BHD/OMR) to supported currency validators so Qatari merchants can bill in QAR via NAPS/QPay and Apple Pay, and remove copy-pasted Zimbabwean EcoCash/Zimswitch/Patnow/cryptocurrency text from docs and UI labels.

2. **[Architecture & API] Introduce Explicit Test/Live Mode Switch & Server-Side Verify Guardrails**
   Fatora uses distinct test API keys vs. production keys; add separate Sandbox and Live API Key fields with an environment selector and enforce mandatory /v1/payments/verify server checks before activating plans.

3. **[Security & Compliance] Add Fatora Webhook Listener & Secret Header Validation for Dropped Redirects**
   Register a server-to-server Fatora webhook callback to finalize transactions asynchronously whenever mobile browsers drop the success_url redirect after 3DS OTP.

4. **[Workflow & Automation] Integrate Fatora Refund API & Recurring Payment Links**
   Wire Fatora's refund endpoint into Dash SaaS Bookings/Spa orders for one-click cancellations and leverage Fatora's recurring invoice links for Qatari SaaS plan renewals.

5. **[Master HRMS Integration] Tie QAR Payment Proofs to Qatari WPS Treasury & Bilingual Arabic/English Receipts**
   In Master HRMS for Qatari firms, generate bilingual Arabic/English receipts stamped with Fatora payment IDs and feed QAR cash inflows into treasury dashboards aligned with QCB Wage Protection System (WPS) payroll liquidity.
