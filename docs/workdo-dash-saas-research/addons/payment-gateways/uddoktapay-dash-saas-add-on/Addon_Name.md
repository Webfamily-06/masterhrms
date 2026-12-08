# UddoktaPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | UddoktaPay |
| **Full Marketplace Title** | UddoktaPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | UddoktaPay Payment Gateway Integration for bKash Payments |
| **Slug / Product ID** | `uddoktapay-dash-saas-add-on` (WP ID: `19796`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #309 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 December 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/uddoktapay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/uddoktapay-payement-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=UddoktaPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 633 Words |

---

## 2. Core Add-On Function

UddoktaPay integrates a Bangladeshi self-hosted/merchant-controlled mobile financial services (MFS) payment automation gateway into WorkDo Dash SaaS, specializing in bKash, Nagad, Rocket, and local online banking alongside multi-currency options (BDT, USD, INR, GBP, EUR, AUD, CAD). Super Admins use UddoktaPay for one-time SaaS plan activation, while Companies collect payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Its built-in webhook confirmation engine automates Bangladesh's popular personal/agent MFS transfers without manual TrxID checking.

### Primary Roles & Actors
- **Super Admin (Bangladeshi SaaS Operator)**
- **Company Merchant Administrator (UddoktaPay Self-Hosted Instance Owner)**
- **Bangladeshi MFS Customer (bKash / Nagad / Rocket Payer)**
- **Webhook & Order Automation Coordinator**

### Key Functional Capabilities
- Custom instance configuration accepting UddoktaPay URL and UddoktaPay API Key under Super Admin and Company Settings
- Bangladeshi mobile banking acceptance led by bKash and local MFS wallets plus multi-currency checkout flexibility
- Built-in webhook confirmation automation (`Webhook` signal) delivering real-time payment updates back to Dash SaaS
- One-time Super Admin subscription plan billing isolated from Company Settings -> System Settings -> UddoktaPay Settings
- Multi-module Company collection across Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Webhook` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the UddoktaPay Add-On, log into their UddoktaPay portal (my.uddoktapay.com) to retrieve their merchant instance URL and API Key, and save UddoktaPay URL and UddoktaPay API Key under Super Admin Settings -> UddoktaPay Settings or Company Login -> Settings -> System Settings -> UddoktaPay Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS posts a checkout session to the tenant's UddoktaPay URL authenticated by the API Key and redirects the payer to complete bKash/MFS verification. Upon payment completion, UddoktaPay fires an automated webhook and returns the customer with an invoice ID, allowing Dash SaaS to verify payment and unlock the order.

```mermaid
flowchart TD
  A["Activate UddoktaPay and Save Custom URL and API Key"] --> B["POST Checkout Session to /api/checkout-v2"]
  B --> C["Redirect Customer to bKash or MFS Checkout Page"]
  C --> D["Payer Completes bKash/Nagad Payment and TrxID Match"]
  D --> E["UddoktaPay Fires Webhook and Redirects with invoice_id"]
  E --> F{"Verify Payment via /api/verify-payment?"}
  F -->|"COMPLETED"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"PENDING or ERROR"| H["Hold Order Pending Verification and Notify User"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| UddoktaPay Endpoint & Key Save | Admin enters custom UddoktaPay URL and UddoktaPay API Key and saves settings | Stores tenant-specific base URL and API Key and enables UddoktaPay in checkout routing | Displays saved confirmation and adds UddoktaPay payment option to enabled modules |
| Checkout V2 Redirect Creation | Customer clicks Pay via UddoktaPay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST {uddoktapay_url}/api/checkout-v2` with `RT-UDDOKTAPAY-API-KEY` header, metadata, webhook_url, and redirect_url | Receives `payment_url` and redirects payer cleanly to merchant's UddoktaPay bKash/MFS screen |
| Webhook & Verify-Payment Confirmation | Customer finishes bKash/Nagad payment and UddoktaPay sends webhook or redirects with `invoice_id` | Validates `RT-UDDOKTAPAY-API-KEY` header and calls `POST {uddoktapay_url}/api/verify-payment` to confirm `status === 'COMPLETED'` | Records sender number, payment method, and TrxID, transitions order to Paid, and fulfills booking or plan |
| Pending Manual MFS Queue or Unreachable Host | UddoktaPay returns `PENDING` for manual MFS review or merchant's custom UddoktaPay URL fails TLS/DNS | Retains order in Pending state without granting immediate plan or course access | Displays pending-verification message to customer and logs connectivity warning for admin |


---

## 5. Changelog & Version History

- **Published:** 26 December 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Uddokta Pay Updated |
| `v5.8` | January 28th 2025 | Added | Add-on : UddoktaPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce HTTPS SSRF Guards on Custom UddoktaPay URL & Authenticate Webhook Header**
   Validate that tenant-entered `UddoktaPay URL` resolves only to public HTTPS endpoints (blocking localhost/169.254.169.254 internal metadata SSRF vectors), and strictly verify the inbound `RT-UDDOKTAPAY-API-KEY` header via constant-time comparison before processing webhooks.

2. **[Architecture & API] Support Explicit Checkout V2 Pending vs Completed State & Sandbox Toggle**
   Add a Sandbox (`sandbox.uddoktapay.com`) vs Live mode toggle and distinguish UddoktaPay `PENDING` (manual MFS verification in queue) from `COMPLETED` so bookings/courses unlock automatically only when verified by `/api/verify-payment`.

3. **[Workflow & Automation] Add Configurable BDT Exchange Rate Snapshot for USD-Priced Dash Workspaces**
   Many Bangladeshi SaaS businesses price plans in USD while collecting BDT through UddoktaPay bKash/Nagad. Provide an automatic or admin-configured USD-to-BDT conversion rate snapshot persisted on every payment record for accurate reconciliation.

4. **[UX & UI] Add One-Click 'Test UddoktaPay Endpoint' & Display Sender MFS TrxID on Receipts**
   Add a connection validator button in UddoktaPay Settings that pings `/api/checkout-v2` syntax and store the verified bKash/Nagad `transaction_id` and masked `sender_number` directly on Dash SaaS customer receipts.

5. **[Master HRMS Integration] Bangladeshi SaaS HRIS Plan Billing & bKash/Nagad Employee Training Collections**
   Integrate UddoktaPay into Master HRMS for Bangladeshi SMEs to automate HRIS subscription collections, employee assessment/training payments via bKash/Nagad, and BDT accounting reconciliation with full TrxID audit trails.
