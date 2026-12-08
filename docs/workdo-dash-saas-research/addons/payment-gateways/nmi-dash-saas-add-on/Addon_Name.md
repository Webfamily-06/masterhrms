# NMI — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | NMI |
| **Full Marketplace Title** | NMI – Dash SaaS Add-On |
| **SEO Positioning Headline** | NMI White-Label Payment Gateway Integration for Platforms |
| **Slug / Product ID** | `nmi-dash-saas-add-on` (WP ID: `15721`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #260 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 7 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/nmi-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/nmi-payment-gateway-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=NMI |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 748 Words |

---

## 2. Core Add-On Function

NMI (Network Merchants Inc.) equips WorkDo Dash SaaS with a white-label, processor-agnostic payment gateway widely adopted across the United States, Canada, the UK, Europe, and Australia supporting USD, EUR, GBP, AUD, CAD, JPY, INR, and CNY. It enables Super Admins to process SaaS subscription plan payments and Companies to accept Visa, Mastercard, debit cards, and ACH bank payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry modules. Its tokenization, PCI fraud controls, and multi-acquirer flexibility make it ideal for SaaS operators and ISV resellers bringing their own merchant acquiring accounts.

### Primary Roles & Actors
- **Super Admin (White-Label SaaS / ISV Operator)**
- **Company Merchant Administrator**
- **North American / European Card or ACH Payer**
- **Risk & Compliance Administrator**

### Key Functional Capabilities
- Merchant Security Key configuration via NMI Settings at both Super Admin and Company levels
- Multi-method acceptance covering major credit/debit cards (Visa, Mastercard) and ACH electronic bank transfers
- Real-time transaction authorization with automated payment status reconciliation inside Dash SaaS
- PCI-compliant encryption, tokenization, and fraud prevention infrastructure backed by NMI's gateway network
- Dual-role payment collection covering SaaS Plans, Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a sandbox or live account through docs.nmi.com, generate a Security Key under Settings -> Security Keys, and save the Merchants Security Key in Super Admin Settings -> NMI Settings or Company Login -> Settings -> NMI Settings. During checkout for a subscription plan, booking, spa gift card, or LMS course, the customer submits card or ACH details which Dash SaaS transmits to NMI's processing API authenticated by the Security Key. NMI runs real-time encryption, fraud screening, and acquirer authorization, returning an instant response that automatically updates the Dash SaaS transaction ledger and fulfills the order.

```mermaid
flowchart TD
  A["Activate NMI Add-On"] --> B["Enter Merchants Security Key in NMI Settings"]
  B --> C["Customer Selects NMI at Plan or Module Checkout"]
  C --> D["Submit Encrypted Card or ACH Payload to NMI API"]
  D --> E["NMI Fraud Screening and Acquirer Authorization"]
  E --> F{"NMI Response Code Equals 1?"}
  F -->|"Approved"| G["Auto-Reconcile Ledger and Activate Plan or Service"]
  F -->|"Declined or Error"| H["Record Response Text and Prompt Payment Update"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Security Key Registration | Admin enters Merchants Security Key in NMI Settings and saves configuration | Stores private API Security Key under tenant credentials and activates NMI checkout option | Displays confirmation notice and makes NMI selectable across enabled billing modules |
| Real-Time Card/ACH Sale | Customer submits payment on a SaaS Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Posts sale payload authenticated with Security Key to NMI gateway for real-time acquirer authorization | Parses NMI response code (1=Approved, 2=Declined, 3=Error), stores transactionid, and confirms order |
| Automated Status Reconciliation | NMI returns approved authorization response for a service booking or plan purchase | Writes transaction reference to Dash SaaS payment tables and flips booking/plan status to Paid | Updates tenant dashboard and delivers booking or subscription confirmation immediately |
| Gateway Rejection or Fraud Block | NMI declines card via AVS/CVV rule, velocity filter, or invalid Security Key | Logs NMI responsetext and response_code without unlocking target entitlement | Displays clear payment failure toast prompting customer to verify billing details |


---

## 5. Changelog & Version History

- **Published:** 15 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : NMI Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : NMI (Network Merchant) Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandate NMI Collect.js Public Tokenization Key to Avoid PCI SAQ-D Scope**
   Accepting raw card data server-side with only a Merchants Security Key pushes the entire SaaS application into PCI-DSS SAQ-D scope. Add a Collect.js Public Tokenization Key field in NMI Settings so browsers tokenize cards directly with NMI into a one-time payment_token before hitting Dash SaaS.

2. **[Workflow & Automation] Handle Asynchronous ACH Settlement & Return Webhooks**
   Unlike credit cards, NMI ACH bank transfers settle asynchronously over 2-5 business days and can bounce with R01/R02 return codes. Implement NMI Webhook signing key verification (`transaction.sale.success`, `check.return`) so ACH bookings/plans distinguish 'Pending Clearing' from 'Settled'.

3. **[Architecture & API] Integrate NMI Customer Vault & Recurring Billing Subscriptions API**
   Support NMI's `customer_vault=add_customer` and `recurring=add_subscription` parameters so Super Admins can execute true automated monthly/annual SaaS plan renewals rather than manual recurring re-entry.

4. **[UX & UI] Add Sandbox Test-Mode Indicator and Clean Up Copy-Paste Gateway Text**
   Add an explicit Sandbox/Live environment indicator with a key-validation test call (`Query API`) so admins immediately verify API permissions, and remove erroneous 'Patnow Gateway' and 'cryptocurrencies' strings from setup instructions.

5. **[Master HRMS Integration] White-Label ISV Reseller Billing & Employer ACH Subscription Engine**
   Leverage NMI's white-label gateway architecture in Master HRMS to allow HR consulting partners and PEOs to connect their own merchant acquiring accounts, collect employer SaaS subscriptions via low-fee ACH, and reconcile multi-merchant settlement feeds.
