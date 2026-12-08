# Double Entry — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Double Entry |
| **Full Marketplace Title** | Double Entry – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Accounting Module with Double Entry General Ledgers |
| **Slug / Product ID** | `double-entry-dash-saas-add-on` (WP ID: `4803`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #8 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 288 sales · 4.8/5 (21 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 October 2023 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/double-entry-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/double-entry-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DoubleEntry |
| **Captured Media Assets** | 9 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 30 Sections · 2383 Words |

---

## 2. Core Add-On Function

Double Entry upgrades WorkDo Dash SaaS's core Accounting module into a compliant double-entry general ledger engine that automatically records balanced debit/credit journal entries from over fifteen connected operational add-ons and supports manual journal adjustments. It guarantees accounting equation integrity through automated Trial Balances, point-in-time Balance Sheets, Profit & Loss statements, year-end close automation, and a six-tab financial reporting center.

### Primary Roles & Actors
- **Chief Accountant**
- **Senior Bookkeeper**
- **Finance Controller**
- **External Financial Auditor**
- **Payroll Accountant**

### Key Functional Capabilities
- Manual and automated Ledger Summary journal entry management with multi-line debit/credit items and live real-time balance validation before posting
- Event-driven automatic journal generation across 16+ connected modules including Sales/Purchase Invoices & Returns, Vendor/Customer Payments, Credit/Debit Notes, HRM Pay Salary, Retainers, Petty Cash, POS, Commissions, Fleet, Legal, Hotel, Gym, Spa, Catering, Dairy, and Parking
- Automated Trial Balance verification compiling ending account balances across all connected add-ons to prove total debits equal total credits
- Point-in-time Balance Sheet generator that computes cumulative Assets, Liabilities, and Equity as of any chosen date and financial year
- Dynamic Profit & Loss Statement summarizing Total Revenue, Total Expenses, and automatically computed Net Profit or Net Loss over arbitrary From/To date ranges
- Six-tab Financial Reporting Center offering filterable Journal Entry, General Ledger, Account Statement, Account Balance, Cash Flow, and Expense Report exports

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `POS` · `Sales` · `Inventory` · `Double Entry` · `Invoice` · `Retainer` · `Assets`

---

## 3. High-Level Add-On Flow

Double Entry strictly depends on activating the core Accounting Add-On and establishing standard Chart of Accounts code ranges. During daily operations, whenever financial events execute in connected modules—such as posting a Sales/Purchase Invoice, processing HRM Pay Salary, settling a Retainer or Petty Cash expense, or closing a POS/vertical booking—the engine automatically posts balanced double-entry journal records in the background; accountants can also create manual multi-line entries in Ledger Summary (introduced in v7.9) where real-time Total Debit, Total Credit, and Balance Status checks enforce zero-imbalance entries before transitioning from Draft to Final. At month-end or year-end, finance teams validate ledger integrity via Trial Balance, generate date-stamped Balance Sheets and Profit & Loss statements, run year-end close automation, and export audit-ready schedules from the six-tab Reports hub.

```mermaid
flowchart TD
  A["Enable Accounting and Chart of Accounts"] --> B["Operational Events Across 16+ Modules"]
  A --> C["Create Manual Multi-Line Journal Entry"]
  B --> D["Auto-Post Balanced Debit and Credit Lines"]
  C --> E["Validate Total Debit Equals Total Credit"]
  E --> F["Finalize Journal from Draft to Final"]
  D --> G["Compile Automated Trial Balance"]
  F --> G
  G --> H["Generate Balance Sheet, P and L, and 6 GL Reports"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Manual Journal Entry Composition | Accountant clicks Create in Ledger Summary and adds Account, Debit, and Credit line items | Continuously sums Debit and Credit columns and checks whether Total Debit minus Total Credit equals zero | Displays live Total Debit, Total Credit, and Balance Status indicator, preventing unbalanced submission |
| Cross-Module Auto-Posting | A connected module posts a transaction (e.g., HRM Pay Salary, Sales Invoice, Retainer Payment, Petty Cash, POS Order) | Maps the source transaction type to predefined Chart of Accounts code ranges and writes paired debit/credit ledger entries | Automatically persists a balanced journal entry referenced to the source transaction and updates account balances in real time |
| Journal Finalization | Accountant clicks finalize action on a Draft journal entry | Validates balance integrity and locks the entry from casual edits | Transitions journal entry status from Draft to Final and includes its lines in official Trial Balance and GL statements |
| Balance Sheet Generation | User clicks Generate Balance Sheet, picks a target date and Financial Year, and submits | Computes cumulative ending balances up to the selected date and classifies accounts into Assets, Liabilities, and Equity | Renders a structured point-in-time Balance Sheet statement alongside a How It Works calculation explanation |
| Profit & Loss and Multi-Report Querying | User sets From Date and To Date filters across Profit & Loss or the 6-tab Reports hub and clicks Generate | Aggregates income, expense, cash flow, and ledger movements within the bounded period | Displays Total Revenue, Total Expenses, and Net Profit/Loss summary cards or renders the selected report tab ready for export |


### Documented State Transitions
- status from draft to final when clicked

---

## 5. Changelog & Version History

- **Published:** 19 October 2023 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in Double Entry Add-on : Double Entry Updated |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Double Entry Add-on : Double Entry Updated |
| `v7.9` | July 23rd 2026 | Added | Manual journal entry option added in Double Entry Add-on : Double Entry Added |
| `v6.4` | June 11th 2025 | Updated | Add-on : Double Entry Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Double Entry Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Double Entry Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Immutable Ledger Lock Periods and Reversing Entries**
   Enforce hard fiscal period closing locks so finalized months/years cannot be mutated retroactively, requiring formal timestamped reversing/adjusting journal entries with dual-control approval and full GAAP/IFRS audit trails.

2. **[Architecture & API] Configurable Account Mapping Rules Engine for Connected Modules**
   Replace fixed account code-range mappings for the 16+ connected modules with a tenant-configurable posting-rule matrix supporting multi-entity, multi-currency FX revaluation, and cost-center/department dimensional tagging.

3. **[Workflow & Automation] Recurring Accrual Journals and Auto-Reversing Deferrals**
   Support scheduled monthly accrual, prepaid amortization, and payroll accrual journal templates that automatically post at period-end and generate reversing entries on day 1 of the next accounting period.

4. **[UX & UI] Interactive Drill-Down From Financial Statements to Source Vouchers**
   Make every account line on the Trial Balance, Balance Sheet, and Profit & Loss clickable to drill straight into its General Ledger transactions and onward to the originating invoice, payslip, or petty cash record.

5. **[Master HRMS Integration] Granular Payroll Cost-Center Splitting into General Ledger**
   Split HRM Pay Salary auto-journals by department, branch, and statutory component (gross wages, employer tax, pension, deductions, net payable) rather than posting a single monolithic payroll debit/credit entry.
