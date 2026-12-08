# Sage — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sage |
| **Full Marketplace Title** | Sage – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sage Accounting Integration for Finance Department Sync |
| **Slug / Product ID** | `sage-dash-saas-add-on` (WP ID: `10021`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #156 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 24 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 February 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sage-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sage-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Sage |
| **Captured Media Assets** | 8 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 385 Words |

---

## 2. Core Add-On Function

The Sage Add-On integrates WorkDo Dash SaaS with Sage Accounting so organizations can bidirectionally manage Sage ledger accounts, bind every newly created invoice directly to an appropriate Sage ledger account, and automatically post completed invoice payments into Sage. It eliminates manual re-keying between operational project/billing teams in Dash SaaS and finance teams standardizing on Sage.

### Primary Roles & Actors
- **Finance Manager**
- **Accounts Receivable Billing Specialist**
- **Company System Administrator**
- **Sage Bookkeeper**

### Key Functional Capabilities
- Sage OAuth/API configuration in System Settings capturing Client ID, Client Secret, Callback URLs, Default Bank Account Type, and Authorization Token
- Dedicated Sage Ledger Accounts page listing existing Sage accounts with inline creation of new ledger accounts pushed straight to Sage
- Two-way Sync Data button pushing newly created Dash SaaS ledger accounts to Sage while pulling upstream Sage ledger changes
- Conditional Sage Ledger Account dropdown injected directly into the Invoice Creation form when the Sage Add-On is active
- Automated invoice payment entry posting in Sage immediately upon invoice payment completion when tracking is enabled

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Invoice`

---

## 3. High-Level Add-On Flow

Setup starts inside System Settings -> Sage where company administrators enter Client ID, Client Secret, Callback URLs, Default Bank Account Type, and Authorization Token to authenticate the Sage integration. Once saved, the Sage page activates to display existing Sage ledger accounts; finance users can click Create to add new ledger accounts or click Sync Data to push local creations to Sage and pull Sage updates back into Dash SaaS. During daily billing, creating an invoice reveals a conditional Sage Ledger Account dropdown linking the invoice to the right accounting ledger from inception. When the customer's payment completes in Dash SaaS, the integration automatically records the matching payment entry in Sage, eliminating duplicate manual payment entry.

```mermaid
flowchart TD
  A["Configure Sage Client ID, Secret, Callback and Token"] --> B["Activate Sage Ledger Accounts Page"]
  B --> C["Create New Ledger Accounts or Click Sync Data"]
  C --> D["Two-Way Ledger Account Sync with Sage"]
  D --> E["Create Invoice and Select Sage Ledger Dropdown"]
  E --> F["Complete Invoice Payment in Dash SaaS"]
  F --> G["Auto-Record Payment Entry in Sage Accounting"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sage OAuth & Settings Activation | Admin saves Client ID, Client Secret, Callback URL, Default Bank Account Type, and Authorization Token | Validates Sage API credentials and enables Sage integration hooks across Settings and Invoicing | Activates the Sage Ledger Accounts page and injects the Sage Ledger dropdown into Invoice forms |
| Bidirectional Ledger Account Sync | Accountant clicks Create or Sync Data on the Sage Ledger Accounts page | Pushes locally created ledger accounts to Sage API and fetches remote ledger updates from Sage | Updates the Sage Ledger Accounts table so both platforms share an identical ledger catalog |
| Invoice-to-Ledger Binding | Billing clerk creates a new invoice while Sage Add-On is active | Loads synced Sage ledger accounts into the conditional invoice dropdown and binds selected ledger ID to the invoice | Saves the invoice pre-mapped to the designated Sage ledger account without leaving Dash SaaS |
| Automatic Payment Posting | Invoice payment is marked completed with Sage payment tracking enabled | Dispatches payment amount, date, default bank account type, and linked ledger reference to Sage Accounting API | Creates the corresponding payment transaction inside Sage automatically, keeping receivables synchronized |


---

## 5. Changelog & Version History

- **Published:** 26 February 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.6` | February 26th 2024 | Added | Add-on : Sage Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Regional Sage API Variants (Sage Business Cloud, Intacct, 50) & Purchase Bills**
   Abstract the Sage connector behind regional adapters (Sage Business Cloud UK/EU/CA/US and Sage Intacct) and extend sync coverage beyond sales invoices/payments to Purchase Bills, Credit Notes, and Tax Rates.

2. **[Security & Compliance] Interactive OAuth 2.0 Consent Flow Instead of Manual Token Pasting**
   Replace manual pasting of short-lived Authorization Tokens in System Settings with a guided Connect with Sage OAuth 2.0 button handling automated encrypted access/refresh token renewal and token revocation.

3. **[Workflow & Automation] Partial Payment Tracking, Refund Reversals, and Sync Error Logs**
   Handle partial invoice installments, payment cancellations, and customer refunds cleanly in Sage, backed by a per-transaction Sync Status log and retry mechanism when Sage API calls fail.

4. **[UX & UI] Default Per-Product and Per-Customer Sage Ledger Rules**
   Allow administrators to pre-map default Sage ledger accounts per Product Category or Customer group so billing clerks do not have to manually pick a Sage ledger dropdown on every single invoice.

5. **[Master HRMS Integration] Sage Payroll Cost Journal and Contractor Remittance Bridge**
   Map Master HRMS salary earnings, employer statutory contributions, and contractor payout batches to Sage nominal ledger codes so HR payroll cycles close straight into Sage without CSV re-imports.
