# Insurance Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Insurance Management |
| **Full Marketplace Title** | Insurance Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Insurance Policy Management Software for Broker Agencies |
| **Slug / Product ID** | `insurance-management-dash-saas-add-on` (WP ID: `10277`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #122 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 38 sales · 4.6/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 March 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/insurance-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/insurance-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InsuranceManagement |
| **Captured Media Assets** | 23 Product Images · 17 Documentation Screenshots |
| **Documentation Depth** | 19 Sections · 3008 Words |

---

## 2. Core Add-On Function

The Insurance Management add-on is an enterprise brokerage and carrier operations suite covering policy product design, client policy issuance, installment-based premium invoicing, claims settlement, risk assessment, underwriting decisions, reinsurance treaties and recoveries, regulatory compliance, customer support, marketing campaigns, and fraud investigation. By linking policy installments to automated Invoices and tying bank accounts from the Accounting module to both premium collection and claim payouts, it delivers full financial and regulatory governance from underwriting to settlement.

### Primary Roles & Actors
- **Insurance Broker / Policy Agent**
- **Underwriter & Risk Analyst**
- **Claims Adjuster & Fraud Investigator**
- **Compliance & Finance Officer**

### Key Functional Capabilities
- Insurance Dashboard displaying 4 KPI cards (Total Policies, Approved Policies, etc.), dual policy/invoice Insurance Calendar, Insurance Overview status pie chart (Approved/Draft/etc.), and recent tables
- Policy Product catalog combining Policy Types (with custom codes), Min/Max Duration, Fixed/Percentage Agent Commission, ProductService Taxes, and claim limits
- Client Insurance issuance bound to Client-role and Agent-role users, automated installment-to-Invoice conversion with bank-linked Add Payment modals, and Claim Insurance eligibility triggers
- Enterprise Governance suite: Risk Assessments (High/Medium/Low), Underwriting Requests (Approved/Rejected decisions), Reinsurance Agreements (% coverage & premium share), and Reinsurance Claims (Pending/Settled reimbursement tracking)
- Assurance & Growth modules: Compliance Records (Completed/Pending with evidence uploads), Regulatory Documents (Valid/Expired expiry tracking), Customer Support tickets (Open/In Progress/Closed), Marketing Campaigns, and Staff-assigned Fraud Detection investigations (Open/Investigated/Resolved)

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Invoice` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Brokers configure System Setup (Compliance Types, Issue Types) and build the Policy catalog under Policy Types and Policies (setting term bounds, tax rates, and Fixed/Percentage commissions). Agents then issue client Insurance records linking Client and Agent users, triggering optional Underwriting Requests, Risk Assessments, and Reinsurance Agreements defining reinsurer risk/premium splits. Policy installments convert automatically into Premium Invoices where finance records collections against bank accounts; if an insured event occurs, eligible policies expose a Claim Insurance action flowing through Insurance Claim Management (with bank payout settlement), parallel Reinsurance Claims for carrier reimbursement, and Fraud Detection alerts investigated by assigned staff. Throughout policy tenure, Compliance Records, expiring Regulatory Documents, Customer Support cases, and budgeted Marketing Campaigns keep operations audit-ready.

```mermaid
flowchart TD
  A["Setup Compliance/Issue Types, Policy Types & Commission/Tax Policies"] --> B["Assess Risk, Complete Underwriting & Issue Client Policy"]
  B --> C["Attach Reinsurance Agreements & Regulatory Compliance Docs"]
  B --> D["Convert Policy Installments to Invoices & Collect Bank Payments"]
  B --> E["Trigger Claim Insurance & Screen via Fraud Detection"]
  E --> F["Settle Client Claim Payout & Submit Reinsurance Reimbursement"]
  B --> G["Manage Support Cases, Campaigns & Dashboard Expiry Calendar"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Policy Creation & Tax/Commission Binding | Product admin creates a Policy specifying Policy Type, Min/Max Duration, Fixed/Percentage Commission, and ProductService Tax | Validates duration bounds, links core tax definitions, and registers the policy template for client issuance | Displays the policy in Policy Management and makes it selectable under dependent Policy Type -> Policy dropdowns when issuing client Insurance |
| Installment-to-Invoice Payment Processing | Accountant opens a converted installment Invoice, clicks Add Payment, selects date and Bank Account, and submits | Links the receipt to the Accounting module bank account, updates Paid/Unpaid invoice status, and reflects settlement on the parent Insurance record | Transitions invoice status to Paid and updates the Insurance Dashboard calendar and recent invoice feeds |
| Conditional Claim Eligibility & Settlement | Adjuster opens Insurance Details via clickable ID, clicks eligible Claim Insurance button, and later records claim payout via Add Payment | Verifies active policy Claim Status eligibility, generates a Claim ID tied to client/agent/policy/installment snapshots, and posts editable settlement payout against a selected bank account | Creates the claim in Insurance Claim Management, updates Claim & Payment Status, and enables linked Reinsurance Claim reimbursement tracking |
| Underwriting, Compliance & Fraud Escalation | Underwriter submits an Approved/Rejected decision, Compliance Officer uploads expiring Regulatory Documents, or Staff logs a Fraud Detection alert | Persists risk levels (High/Medium/Low), validity states (Valid/Expired), and investigation lifecycle (Open -> Investigated -> Resolved) | Updates governance tables with assigned staff accountability and exposes alert/expiry tracking across active policies |


### Documented State Transitions
- Status from the available options: Active or Expired to indicate the current state of the agreement
- Status from the available options: Pending or Settled to indicate the current processing state
- Status from the available options: Completed or Pending to indicate the current state of compliance
- Status from the available options: Valid or Expired to indicate the current validity of the document
- Status from the available options: Open, Closed, or In Progress to indicate the current state of the support cas
- Status from the available options: Active, Complete, or Cancelled to indicate the current state of the marketing
- Status from Open, Investigated, or Resolved options to indicate the current state of the fraud investigation

---

## 5. Changelog & Version History

- **Published:** 01 March 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Insurance Management Add-on : Insurance Management Updated |
| `v6.5` | July 14th 2025 | Updated | Add-on : Insurance Management Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Insurance Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Enforce Underwriting & Fraud-Hold Gates on Policy Issuance and Claim Payouts**
   Connect Underwriting Decisions and Fraud Detection statuses programmatically so a Rejected underwriting request blocks policy approval and an Open High-level Fraud Alert freezes Claim Add Payment until marked Resolved.

2. **[Architecture & API] Automated Reinsurance Recovery Math & Policy Renewal Quotation Engine**
   Automatically calculate Reinsurance Claim Reimbursement Amounts using the active Reinsurance Agreement Coverage Percentage (preventing manual entry errors), and trigger automated 60/30-day renewal notices before policy Expiry Date.

3. **[Security & Compliance] Immutable Claim/Invoice Ledger, KYC Vault & Automated Regulatory Expiry Alerts**
   Disable hard Delete on issued Invoices and settled Claims in favor of void/reversal audit records, encrypt uploaded compliance documents, and emit escalation alerts ahead of Regulatory Document Expiry Dates.

4. **[Master HRMS Integration] Licensed Broker/Agent Credential Tracking & Policy Commission Payroll Feed**
   Bind Agent-role users, Underwriters, and Fraud Investigators to Master HRMS profiles so expiring insurance broker licenses restrict policy binding and earned Fixed/Percentage policy commissions flow automatically into payroll.

5. **[UX & UI] Self-Service Policyholder Portal for Certificates, Installments & FNOL Claims**
   Provide Client-role users a dedicated portal to download policy schedules/certificates, pay upcoming installment invoices online, and submit First Notice of Loss (FNOL) claims with photo evidence.
