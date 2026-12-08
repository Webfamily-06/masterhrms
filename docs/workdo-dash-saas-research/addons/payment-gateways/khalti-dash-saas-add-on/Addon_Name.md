# Khalti — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Khalti |
| **Full Marketplace Title** | Khalti – Dash SaaS Add-On |
| **SEO Positioning Headline** | Khalti Payment Gateway Integration for Nepali Business |
| **Slug / Product ID** | `khalti-dash-saas-add-on` (WP ID: `7681`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #271 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 6 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 December 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/khalti-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-khalti/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Khalti |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 658 Words |

---

## 2. Core Add-On Function

Khalti integrates one of Nepal's premier digital wallets and local payment gateways into WorkDo Dash SaaS, enabling Nepali businesses to transact seamlessly in Nepalese Rupees (NPR) via Khalti Wallet, E-banking, SCT cards, and local bank networks. Beyond Super Admin SaaS plan checkout, Khalti is explicitly wired on the Company side for Invoices and Retainer billing in addition to Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS Course Purchases, and Laundry Management. This makes Khalti particularly strong for Nepali B2B service agencies, schools, and retainer-based firms collecting advance and milestone payments.

### Primary Roles & Actors
- **Super Admin (Nepali SaaS Platform Operator)**
- **Company Billing & Retainer Administrator**
- **Nepali Customer (Khalti Wallet / E-Banking / SCT Payer)**
- **Accounts Receivable Clerk**

### Key Functional Capabilities
- Khalti Public Key and Secret Key configuration independently managed in Super Admin and Company Settings
- Local Nepali payment rail support including Khalti Digital Wallet, E-banking, SCT debit cards, and regionally preferred channels
- Dedicated Company-side Invoice and Retainer collection workflows alongside Bookings, Beauty Spa (plus v8.2 Gift Cards), LMS, and Laundry
- Real-time Super Admin one-time subscription plan activation with synchronized billing history
- Built-in Khalti fraud prevention and encrypted transaction authentication tailored for Nepal (NPR)

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Khalti Add-On, retrieve their Public Key and Secret Key from the Khalti merchant dashboard (khalti.com/payment-gateway/), and save them under Super Admin Settings -> Khalti Settings or Company Login -> Settings -> Khalti Settings. When a customer pays a SaaS plan, sales invoice, retainer advance, booking, spa gift card, or LMS course, Dash SaaS initiates a Khalti payment session in NPR. The payer authenticates via Khalti Wallet MPIN/OTP, E-banking, or SCT card; upon callback, Dash SaaS verifies the transaction using the Secret Key, marks the Invoice/Retainer/Booking as Paid, and updates company receivables.

```mermaid
flowchart TD
  A["Activate Khalti Add-On"] --> B["Save Khalti Public Key and Secret Key"]
  B --> C["Customer Selects Khalti on Plan, Invoice, or Retainer"]
  C --> D["Initiate Khalti Checkout Session in NPR"]
  D --> E["Payer Authenticates via Wallet, E-Banking, or SCT Card"]
  E --> F{"Server-Side Khalti Verification Passed?"}
  F -->|"Completed"| G["Post Payment to Invoice, Retainer, Plan, or LMS"]
  F -->|"Failed or Pending"| H["Retain Unpaid Balance and Notify Payer"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Khalti Key Configuration | Super Admin or Company Admin saves Khalti Public Key and Secret Key | Persists tenant-level keys and registers Khalti across Plan, Invoice, Retainer, and service checkout screens | Displays saved confirmation and activates Khalti payment button for customer checkouts |
| Invoice & Retainer Checkout Initiation | Client clicks Pay via Khalti on a Dash SaaS Invoice, Retainer, Booking, or Beauty Spa Gift Card | Converts NPR amount to paisa units, attaches order/invoice metadata, and initializes Khalti checkout flow | Opens Khalti payment portal displaying Khalti Wallet, E-banking, and SCT card tabs |
| Server-Side Payment Verification | Customer completes Khalti OTP/MPIN authorization and returns to Dash SaaS callback | Backend verifies transaction token/pidx and exact NPR amount against Khalti API using Secret Key | Marks Invoice or Retainer as Paid (or partially paid), logs transaction ID, and issues payment receipt |
| Plan Upgrade Fulfillment | Company Admin pays platform subscription via Super Admin Khalti gateway | Verifies Khalti settlement and updates company subscription package and expiry timestamp | Activates upgraded plan features immediately and records receipt in Plan Order history |
| Verification Mismatch or Cancelled Wallet Auth | Payer cancels OTP or verification lookup returns non-Completed status or mismatched paisa amount | Rejects fulfillment and logs discrepancy alert for fraud review | Displays transaction-unverified error while keeping invoice/retainer balance open |


---

## 5. Changelog & Version History

- **Published:** 29 December 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Khalti Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Khalti Payment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Migrate from Legacy Public/Secret Widget to Khalti ePayment API v2 (pidx)**
   Khalti deprecated its legacy Public-Key Web Checkout in favor of ePayment API v2 (`/api/v2/epayment/initiate/` and `/api/v2/epayment/lookup/`). Upgrade the adapter to support API v2 with a dedicated Sandbox (`a.khalti.com`) vs Production (`khalti.com`) switch.

2. **[Security & Compliance] Enforce Strict Paisa Integer Conversion and Server Lookup Validation**
   Always multiply NPR amounts by 100 into integer paisa, verify `status === 'Completed'` AND `total_amount === expectedPaisa` via server-side `/epayment/lookup/`, and reject any callback relying solely on query-string parameters.

3. **[Workflow & Automation] Add Scheduled Re-Query Job for Abandoned Mobile Wallet Redirects**
   Nepali mobile users frequently close the browser after approving payment inside the Khalti app. Poll pending `pidx` records for 30 minutes via background worker so paid Invoices and Retainers auto-reconcile without manual finance tickets.

4. **[UX & UI] Support Partial Retainer/Invoice Payments & Khalti Fee Transparency**
   Allow customers paying large Dash SaaS Invoices or Retainers via Khalti to make split installment payments within Nepal Rastra Bank (NRB) per-transaction wallet limits and clearly display applicable NPR transaction caps at checkout.

5. **[Master HRMS Integration] Nepali Employee Training Billing, Advance Recovery & IRD Ledger Integration**
   Integrate Khalti ePayment v2 into Master HRMS for Nepali employers to collect LMS exam/certification fees, reconcile employee salary-advance repayments, and emit Nepal IRD-compliant VAT receipts linked to the HRMS accounting ledger.
