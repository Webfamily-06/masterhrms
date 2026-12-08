# toyyibPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | toyyibPay |
| **Full Marketplace Title** | toyyibPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | toyyibPay FPX Payment Integration for Malaysian SMEs |
| **Slug / Product ID** | `toyyib-pay-dash-saas-add-on` (WP ID: `3183`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #179 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 18 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 June 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/toyyib-pay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-toyyibpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Toyyibpay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 591 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Malaysia's toyyibPay payment gateway to facilitate low-cost local online banking payments via Malaysia's FPX network in Malaysian Ringgit (MYR). Configured with a Secret Key and Category Code, it allows Super Admins to collect Malaysian tenant plan fees and Companies to bill invoices, retainers, bookings, Beauty Spa services and Gift Cards, LMS courses, parking, and laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Malaysian SME Finance Clerk**
- **Malaysian Online Banking Customer**

### Key Functional Capabilities
- Native Malaysian Ringgit (MYR) billing powered by Malaysia's FPX online banking network
- Compact merchant configuration requiring only toyyibPay Secret Key and Category Code for bill categorization
- Super Admin one-time subscription plan collection alongside Company-side invoice template, retainer, tax, and service billing
- Broad vertical coverage spanning Plans, Invoices, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Encrypted bill creation and instant payment verification tailored for Malaysian SMEs

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the toyyibPay Add-On, log into toyyibpay.com to generate a User Secret Key and create a Bill Category Code (following toyyibpay.com/apireference/), and enter both under Settings -> toyyibPay Settings in Super Admin or Company scope. When a customer checks out a subscription plan, invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls toyyibPay's createBill endpoint using the Category Code and Secret Key, redirects the payer to toyyibPay's FPX banking page, receives payment completion status, and automatically confirms the order and service entitlement in Dash SaaS.

```mermaid
flowchart TD
  A["Activate toyyibPay Add-On"] --> B["Enter Secret Key & Category Code in Super Admin or Company Settings"]
  B --> C["User Initiates MYR Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls toyyibPay createBill API with Category Code"]
  D --> E["Redirect Customer to toyyibPay FPX Online Banking Portal"]
  E --> F{"FPX Bank Authorization & Status Callback"}
  F -->|"Status 1 Paid"| G["Record MYR Payment & Activate Plan, Invoice, or Booking"]
  F -->|"Status 2 Pending or 3 Failed"| H["Hold Entitlement & Display FPX Payment Notice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| toyyibPay Configuration | Admin enters toyyibPay Secret Key and Category Code in Settings -> toyyibPay Gateway and clicks Save | Stores userSecretKey and categoryCode for Super Admin or Company tenant and enables toyyibPay | Displays saved confirmation and adds toyyibPay as an FPX checkout option across enabled modules |
| FPX Bill Creation | Customer clicks Pay via toyyibPay on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Converts MYR total to sen (amount * 100) and invokes toyyibPay createBill API returning a BillCode | Redirects customer browser to https://toyyibpay.com/{BillCode} displaying Malaysian FPX bank options (Maybank2u, CIMB Clicks, Public Bank, etc.) |
| Payment Status Processing | Customer authorizes FPX bank transfer and toyyibPay redirects/posts status_id=1 with transaction_id | Verifies BillCode and paid status against stored Dash SaaS bill reference and updates Account records | Transitions invoice/retainer/plan to Paid, activates booking or Gift Card, and shows payment receipt |
| Pending or Failed FPX Transfer | Malaysian bank times out or returns status_id=2 (Pending) or status_id=3 (Fail) | Prevents entitlement provisioning and records FPX status code for reconciliation | Displays pending/failed FPX notice instructing customer not to double-pay until bank status clears |


---

## 5. Changelog & Version History

- **Published:** 26 June 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : Toyyibpay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Dev Sandbox Toggle (dev.toyyibpay.com) & Server-Side getBillTransactions Check**
   Add an explicit Sandbox/Live switch routing to dev.toyyibpay.com vs. toyyibpay.com, and call getBillTransactions server-side using the BillCode before activating plans rather than trusting client-side return URL query parameters.

2. **[Security & Compliance] Validate toyyibPay MD5 Callback Hash & Prevent Duplicate Bill Callbacks**
   Verify toyyibPay's callback hash (`md5(userSecretKey + status + order_id + refno + 'ok')`) on the server-to-server callback_url and enforce idempotency on refno so delayed FPX status retries never double-credit invoices.

3. **[UX & UI] Resolve Currency Discrepancy & Enforce MYR Sen Conversion Rules**
   The intro mentions USD while the Overview strictly scopes MYR; add a clear MYR-only guardrail (or explicit FX display) in checkout and expose configurable billPaymentChannel (FPX Only, Credit Card Only, or Both) plus FPX transaction fee pass-through toggle.

4. **[Workflow & Automation] Auto-Reconcile Pending FPX Status 2 Bills via Scheduled Polling**
   Malaysian FPX B2B/B2C transfers occasionally remain in status_id=2 (Pending) during bank maintenance windows; run a scheduled job querying getBillTransactions to auto-settle delayed approvals into Dash SaaS.

5. **[Master HRMS Integration] Align MYR Fee Deductions with Malaysian LHDN e-Invoicing & SST Accounting**
   In Master HRMS for Malaysian SMEs, post toyyibPay's flat MYR 1.00 FPX transaction charge separately from gross invoice revenue and link FPX refno directly to LHDN MyInvois e-Invoice payment proof fields.
