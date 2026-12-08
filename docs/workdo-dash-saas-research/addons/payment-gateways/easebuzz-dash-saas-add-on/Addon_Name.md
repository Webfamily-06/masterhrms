# Easebuzz — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Easebuzz |
| **Full Marketplace Title** | Easebuzz – Dash SaaS Add-On |
| **SEO Positioning Headline** | Easebuzz Payment Gateway Integration for Indian Business |
| **Slug / Product ID** | `easebuzz-dash-saas-add-on` (WP ID: `14719`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #294 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 June 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/easebuzz-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/easebuzz-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Easebuzz |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 660 Words |

---

## 2. Core Add-On Function

Easebuzz brings an Indian-first, multi-currency payment gateway (supporting INR alongside 30+ global currencies such as USD, EUR, GBP, CAD, and AUD) into WorkDo Dash SaaS, delivering UPI, cards, net banking, digital wallets, card tokenization, and real-time Decision Manager fraud screening. A single unified API credential pattern serves Super Admin subscription billing as well as Company collections across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, Laundry, and Sales invoicing. By offloading sensitive card handling to Easebuzz's PCI-compliant servers, Indian SaaS operators reduce compliance overhead while boosting checkout conversion.

### Primary Roles & Actors
- **Super Admin (Indian SaaS Subscription Billing)**
- **Company Sales & Operations Administrator**
- **Indian / Cross-Border Customer (UPI / Net Banking / Card Payer)**
- **Risk & Finance Reconciliation Manager**

### Key Functional Capabilities
- Three-field Easebuzz configuration storing Merchant Key, Salt Key, and Easebuzz Environment Name (`test`/`prod`) across Super Admin and Company roles
- Broad Indian and international payment acceptance covering UPI, credit/debit cards, net banking, and digital wallets
- Real-time fraud screening (Decision Manager) and PCI-compliant server-hosted card tokenization for faster repeat checkouts
- Dual-scope billing supporting Super Admin recurring/plan payments and Company invoice/sales collections
- Cross-module payment collection spanning Plans, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a merchant account at easebuzz.in, copy their Merchant Key and Salt Key from Settings -> API Keys, and enter Merchant Key, Salt Key, and Easebuzz Environment Name under Super Admin Settings -> Easebuzz Settings or Company Login -> Settings -> Easebuzz Settings. When a customer checks out for a SaaS plan, sales invoice, booking, spa gift card, or LMS course, Dash SaaS hashes the transaction payload with the Salt Key, calls Easebuzz's `initiateLink` API to obtain an access key, and opens Easebuzz's PCI-hosted checkout for UPI, cards, or net banking. Following real-time fraud screening and bank authorization, Easebuzz returns a signed callback that updates Dash SaaS payment status and unlocks the order.

```mermaid
flowchart TD
  A["Activate Easebuzz Add-On"] --> B["Save Merchant Key, Salt Key, and Environment Name"]
  B --> C["Generate SHA-512 Hash and Call initiateLink API"]
  C --> D["Open PCI-Hosted Easebuzz Checkout (UPI, Card, NetBanking)"]
  D --> E["Decision Manager Fraud Check and Bank Authorization"]
  E --> F{"Reverse SHA-512 Hash Valid and Status Success?"}
  F -->|"Success"| G["Reconcile Sales, Plan, Booking, or Spa Gift Card"]
  F -->|"Failed or Dropped"| H["Keep Unpaid and Trigger Retry Prompt"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Easebuzz Credential Setup | Admin enters Merchant Key, Salt Key, and Easebuzz Environment Name and clicks Save | Persists tenant gateway config and maps environment string to Easebuzz testpay.easebuzz.in or pay.easebuzz.in host | Confirms gateway activation and exposes Easebuzz tab on checkout screens |
| Access Key & Hash Generation | Customer clicks Pay via Easebuzz on a Plan, Booking, Beauty Spa Gift Card, LMS, or Sales invoice | Computes SHA-512 forward hash using Merchant Key, txnid, amount, customer info, and Salt Key, then calls `payment/initiateLink` | Receives Easebuzz access key and launches EaseCheckout iframe or redirect page |
| Callback Signature & Status Confirmation | Customer completes UPI, net banking, or card payment and Easebuzz posts transaction response | Recomputes reverse SHA-512 hash using Salt Key, confirms `status === 'success'`, and logs `easepayid` | Marks order Paid in Dash SaaS, issues confirmation receipt, and activates booking or plan |
| Environment Typo or Fraud Block | Admin mistypes Environment Name or Easebuzz Decision Manager blocks high-risk transaction | Catches Easebuzz hash/endpoint failure or fraud decline status without modifying invoice balance | Displays checkout failure alert and logs diagnostic code for merchant review |


---

## 5. Changelog & Version History

- **Published:** 25 June 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Easebuzz Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Easebuzz Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Replace Free-Text Environment Name with Strict Sandbox/Production Selector**
   Convert `Easebuzz Environment Name` from an error-prone text box into a strict dropdown (`test` Sandbox vs `prod` Production) with an inline 'Verify Easebuzz Keys' test action, and fix the stray Bahrain/debit-card doc copy.

2. **[Security & Compliance] Mandate Reverse SHA-512 Verification Plus Transaction API V2 Server Re-Query**
   Always verify the reverse SHA-512 hash (`salt|status|...|key`) on both browser redirects and Easebuzz S2S webhooks, then confirm high-value transactions via Easebuzz Transaction API V2 (`/transaction/v2/retrieve`) to eliminate spoofed callbacks.

3. **[Workflow & Automation] Enable Easebuzz Split Payments & eNACH/UPI AutoPay Mandates**
   Support Easebuzz `split_payments` (`sub_merchant_id`) for multi-branch Beauty Spa or franchise LMS revenue splits, and integrate Easebuzz AutoDebit (UPI AutoPay / eNACH) so Super Admin SaaS plans renew automatically.

4. **[Architecture & API] Expose In-App Easebuzz Refund V2 API & Webhook Event Ledger**
   Wire Easebuzz Refund API V2 (`POST /transaction/v2/refund`) directly into Dash SaaS booking/order detail panels with an immutable webhook ledger tracking `easepayid`, bank reference (`bank_ref_num`), and settlement UTR.

5. **[Master HRMS Integration] Indian Payroll-Linked Fee Collection, Training Billing & GST/TDS Automation**
   Integrate Easebuzz (including InstaCollect virtual accounts and UPI AutoPay) into Master HRMS to collect Indian corporate HRIS subscriptions, employee certification fees, and loan repayments with automated GST e-invoice and TDS reconciliation.
