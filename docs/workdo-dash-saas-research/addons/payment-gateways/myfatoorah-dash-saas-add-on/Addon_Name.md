# MyFatoorah — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | MyFatoorah |
| **Full Marketplace Title** | MyFatoorah – Dash SaaS Add-On |
| **SEO Positioning Headline** | MyFatoorah Payment Gateway Integration for Gulf Markets |
| **Slug / Product ID** | `myfatoorah-dash-saas-add-on` (WP ID: `16083`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #191 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 16 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/myfatoorah-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/myfatoorah-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MyFatoorah |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 631 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to MyFatoorah, one of the Gulf's most versatile multi-method payment aggregators serving Kuwait, Saudi Arabia, Bahrain, the UAE, Qatar, Egypt, Oman, Jordan, and India across nine regional currencies (KWD, SAR, BHD, AED, QAR, EGP, OMR, JOD, INR). Configured with Sandbox/Live mode, API Key, and Country selector, it lets merchants accept KNET, mada, BENEFIT, QPay, STC Pay, Apple Pay, Google Pay, and cards across Plans, Invoices, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **GCC Multi-Country Finance Manager**
- **Gulf / MENA / Indian Customer**

### Key Functional Capabilities
- Nine-country GCC/MENA/India footprint covering KWD, SAR, BHD, AED, QAR, EGP, OMR, JOD, and INR via Country-based API routing
- Comprehensive Gulf payment wallet and local debit acceptance: KNET, Benefit, QPay, STC Pay, Apple Pay, Google Pay, cards, and bank transfers
- Three-field configuration supporting MyFatoorah Mode (Sandbox/Live), API Key, and Country selector
- Automated invoice generation, real-time payment updates, and confirmation across Plans, Invoices, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Dual Super Admin subscription plan billing and Company customer payment settings

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the MyFatoorah Add-On (launched v4.5), administrators log into myfatoorah.com to generate their API Token. In Dash SaaS Payment Settings -> MyFatoorah Gateway (Super Admin or Company scope), they select Sandbox or Live mode, paste the MyFatoorah API Key, choose their MyFatoorah Country (routing to api-sa/api-qa/api-eg/api.myfatoorah.com), and save. When a tenant buys a plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls MyFatoorah's SendPayment/ExecutePayment API, redirects to MyFatoorah's multi-method checkout (KNET/STC Pay/Benefit/QPay/Apple Pay/Cards), verifies payment status via GetPaymentStatus, and activates the order immediately.

```mermaid
flowchart TD
  A["Activate MyFatoorah Add-On"] --> B["Configure Sandbox/Live Mode, API Key & Country Endpoint"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Country-Routed MyFatoorah SendPayment API"]
  D --> E["Buyer Pays via KNET, STC Pay, Benefit, QPay, Apple Pay, or Card"]
  E --> F["Backend Calls MyFatoorah GetPaymentStatus API with PaymentId"]
  F -->|"InvoiceStatus Paid"| G["Reconcile Dash Invoice/Plan & Activate Booking or Gift Card"]
  F -->|"Failed / Pending"| H["Keep Unpaid State & Surface MyFatoorah Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Country-Routed Gateway Setup | Admin selects Sandbox/Live mode, enters MyFatoorah API Key, chooses Country (KW/SA/AE/QA/EG/BH/OM/JO/IN), and clicks Save | Maps Country selection to regional MyFatoorah API v2 base URL (e.g., api-sa.myfatoorah.com for KSA, api-qa for Qatar) and stores Bearer token | Confirms settings saved and activates MyFatoorah across configured checkout modules |
| Multi-Method Checkout Creation | Customer chooses MyFatoorah on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Invokes MyFatoorah /v2/SendPayment or /v2/ExecutePayment with DisplayCurrencyIso, InvoiceValue, CallBackUrl, and ErrorUrl | Redirects buyer to MyFatoorah hosted checkout displaying country-appropriate KNET, STC Pay, Benefit, QPay, Apple Pay, Google Pay, and cards |
| Payment Status Reconciliation | MyFatoorah redirects buyer back with paymentId query parameter | Queries POST /v2/GetPaymentStatus with KeyType='PaymentId' to confirm InvoiceStatus === 'Paid' and verify amount | Updates Dash SaaS ledger, upgrades tenant plan or confirms booking/Gift Card, and records MyFatoorah InvoiceId |
| ErrorUrl Redirect / Gateway Decline | KNET/STC Pay/card authorization fails and MyFatoorah routes buyer to ErrorUrl | Queries GetPaymentStatus to log exact TransactionError reason without activating service | Displays localized decline banner and allows customer to switch to another Gulf payment method |


---

## 5. Changelog & Version History

- **Published:** 24 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v4.5` | August 7th 2024 | Added | Add-on : MyFatoorah Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Implement MyFatoorah Webhook V2 Signature Validation (MyFatoorah-Signature)**
   Add a Webhook Secret Key field in MyFatoorah Settings and verify the HMAC-SHA256 MyFatoorah-Signature header on TransactionsStatusChanged webhooks so mobile STC Pay, Apple Pay, and KNET payments reconcile reliably even on dropped redirects.

2. **[UX & UI] Render Native Method Selector via InitiatePayment & Embedded Apple/Google Pay**
   Call /v2/InitiatePayment during Dash SaaS checkout rendering to display native KNET, mada, STC Pay, Benefit, QPay, and Apple Pay logos directly on the Dash invoice/booking screen instead of a single generic MyFatoorah radio button.

3. **[Architecture & API] Add MyFatoorah MakeRefund API & Multi-Vendor SupplierCode Splitting**
   Integrate /v2/MakeRefund for instant Booking/Spa/LMS refunds (respecting KNET refund constraints) and expose SupplierCode mapping for multi-branch Gulf franchises using MyFatoorah Multi-Vendor settlements.

4. **[Workflow & Automation] Support MyFatoorah Recurring Payments for GCC SaaS Plan Renewals**
   Enable MyFatoorah's RecurringModel (Monthly/Yearly) and card tokenization so Super Admins can automate recurring SAR/AED/KWD tenant plan billing.

5. **[Master HRMS Integration] Reconcile Multi-Country GCC Receipts with Country-Specific VAT & Treasury**
   In Master HRMS multi-subsidiary Gulf organizations, route MyFatoorah settlement reports per Country cluster into entity-specific VAT ledgers (15% KSA ZATCA, 5% UAE/Oman, 10% Bahrain, 0% Kuwait).
