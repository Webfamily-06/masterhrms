# Double Entry — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/double-entry-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Double Entry – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage double-entry accounting and financial records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/double-entry-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DoubleEntry |
| **Documented Sections** | 30 |
| **Documentation Word Count** | 2383 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | HRM, Accounting, Account, POS, Sales, Inventory, Double Entry, Invoice, Retainer, Assets |
| **Detected UI Actions** | Create, Download, Generate, View, Pay |

---

## 2. End-to-End Functional Flow Explanation

Double Entry strictly depends on activating the core Accounting Add-On and establishing standard Chart of Accounts code ranges. During daily operations, whenever financial events execute in connected modules—such as posting a Sales/Purchase Invoice, processing HRM Pay Salary, settling a Retainer or Petty Cash expense, or closing a POS/vertical booking—the engine automatically posts balanced double-entry journal records in the background; accountants can also create manual multi-line entries in Ledger Summary (introduced in v7.9) where real-time Total Debit, Total Credit, and Balance Status checks enforce zero-imbalance entries before transitioning from Draft to Final. At month-end or year-end, finance teams validate ledger integrity via Trial Balance, generate date-stamped Balance Sheets and Profit & Loss statements, run year-end close automation, and export audit-ready schedules from the six-tab Reports hub.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Manual Journal Entry Composition | Accountant clicks Create in Ledger Summary and adds Account, Debit, and Credit line items | Continuously sums Debit and Credit columns and checks whether Total Debit minus Total Credit equals zero | Displays live Total Debit, Total Credit, and Balance Status indicator, preventing unbalanced submission |
| Cross-Module Auto-Posting | A connected module posts a transaction (e.g., HRM Pay Salary, Sales Invoice, Retainer Payment, Petty Cash, POS Order) | Maps the source transaction type to predefined Chart of Accounts code ranges and writes paired debit/credit ledger entries | Automatically persists a balanced journal entry referenced to the source transaction and updates account balances in real time |
| Journal Finalization | Accountant clicks finalize action on a Draft journal entry | Validates balance integrity and locks the entry from casual edits | Transitions journal entry status from Draft to Final and includes its lines in official Trial Balance and GL statements |
| Balance Sheet Generation | User clicks Generate Balance Sheet, picks a target date and Financial Year, and submits | Computes cumulative ending balances up to the selected date and classifies accounts into Assets, Liabilities, and Equity | Renders a structured point-in-time Balance Sheet statement alongside a How It Works calculation explanation |
| Profit & Loss and Multi-Report Querying | User sets From Date and To Date filters across Profit & Loss or the 6-tab Reports hub and clicks Generate | Aggregates income, expense, cash flow, and ledger movements within the bounded period | Displays Total Revenue, Total Expenses, and Net Profit/Loss summary cards or renders the selected report tab ready for export |



### Documented Lifecycle & Status Transitions
- status from draft to final when clicked

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Double Entry Add-On is a helpful tool that makes accounting easier by keeping track of all your transactions and automatically updating your financial reports. It works alongside the Accounting Add-On and helps you generate important documents like the Ledger Summary, Trial Balance, Balance Sheet, and Profit & Loss Statement. Whenever you make sales, purchases, payments, or payroll, the Add-On records these automatically, so you don’t have to worry about manual entries. It also works with other business areas like invoicing, stock management, retainer payments, and commissions, making sure your accounts stay balanced and your financial information stays accurate.

### How To Install The Add-On?

To Set Up the Double Entry Add-On, you can follow this link: Setup Add-On.

### How to use the Double Entry Add-On?

> [!NOTE]
> Note: This Add-On is built on top of the Accounting Add-On. Please ensure the Accounting Add-On is enabled before using the Double Entry Add-On.

#### Ledger Summary

- To create a new journal entry, click the “Create” button at the top of the ledger summary page. This opens the “Create Ledger Summary” form, where you can set the Journal Date, Reference Type, and Description for the entry.
- Within the form, click “Add Item” to add line items to the journal entry, specifying the Account, Description, Debit amount, and Credit amount for each line.
- As you enter amounts, the form automatically calculates the Total Debit, Total Credit, and Balance Status in real time, so you can confirm the entry is balanced before saving. Once the entry is complete and shows a “Balanced” status.
- The Ledger Summary Report provides a concise overview of all journal entries, summarising their transactions with debits and credits over a selected date range. This helps users understand account movements and balances at a glance.
- On the Ledger Summary page, you’ll find a complete list of all journal entries, including their reference, description, totals, and status.
- At the top of the page, there is a search bar where you can search for specific journal entries.
- There is also a filtering option; click the “Filters” button to expand the filter panel, where you can select a “Status” from the dropdown and choose a “Date Range.” After selecting your filters, click “Apply” to view the filtered results.
- The ledger summary displays all journal entries in a table format, showing the Journal #, Date, Entry Type (Automatic or Manual), Reference, Description, Total Debit, Total Credit, and Status for each entry. Click the arrow next to a journal number to expand it and view individual line items.

- **UI Screenshot:** `double-entry-dash1.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash1.webp))

#### Trial Balance

- The Trial Balance report compiles the ending balances of all the accounts to ensure that total debits equal total credits. It includes data from all transactions such as invoices, bills, payments, revenue entries, Vendor Payment, and Bank Transfer, etc…
- The trial balance data is automatically generated from all your business transactions across all Add-Ons that are connected with the Account system.
- When you create invoices, record payments, make purchases, or perform any financial transaction in connected Add-Ons, journal entries are automatically created in the background.
- The trial balance pulls data from these automatically generated journal entries and displays the current balances of all your accounts.
- In the Trial Balance section, you can view a consolidated list of all your account balances, ensuring that total debits match total credits.
- At the top of the page, the report header displays the selected reporting period alongside the report title.
- The page displays two summary cards showing the Total Debit and Total Credit amounts prominently. When your books are balanced, these two amounts will be equal, confirming the accuracy of your financial records.
- Below the summary cards, the trial balance displays all accounts in a table format with four columns: Account Code, Account Name, Debit, and Credit. Each account shows its current balance in either the debit or credit column.
- At the bottom of the table, you’ll see the TOTAL row, which sums up all debit and credit amounts. This is where you can quickly verify that your total debits equal total credits, confirming your books are balanced.
- Like other sections, this report can be downloaded as a PDF for documentation or reviewed periodically to maintain financial accuracy. Simply click the “Download PDF” button at the top right.

- **UI Screenshot:** `double-entry-dash2.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash2.webp))

#### Balance Sheet

- When you open the Balance Sheets page, you’ll see the balance sheet for the most recent period. To generate a new balance sheet, simply click the “Generate Balance Sheet” button at the top right corner.
- First, select the balance sheet date. And Add a Financial Year. This is the date for which you want to see your financial position (like month-end or year-end).
- Below, this details you’ll see a section called “How it works” that explains what the system will do when generating the balance sheet.
- In the How it works section, you’ll see the details, like the system will calculate balances for all accounts up to the selected date. Accounts will be automatically sorted into Assets, Liabilities, and Equity.
- The system will check that your balance sheet is balanced (Assets = Liabilities + Equity). You can review and finalise the balance sheet after generation. Click the “Generate” button to create the balance sheet.
- After you click Generate, you’ll see the balance sheet details page. At the top, there are three matrix cards showing your Total Assets, Total Liabilities, and Total Equity.
- Below these boxes, you’ll see the complete balance sheet divided into two sides: “Liabilities & Equity” on the left and “Assets” on the right.
- On the Assets side, accounts are grouped into categories like Current Assets (cash, accounts receivable, inventory), Other Assets (like tax receivable), and Fixed Assets (equipment, buildings). Each account shows its code number and current balance.
- On the Liabilities & Equity side, you’ll see Current Liabilities (accounts payable, taxes owed), Long-term Liabilities (long-term loans), and Equity (retained earnings). Each shows its code number and balance.
- At the top of the balance sheet, there’s a date dropdown. If you have multiple balance sheets, you can click this to switch between different dates.
- At the top, you’ll find several action buttons, including “Add Note,” which allows you to add a note by entering the note title or content, or simply by clicking the “Add Note” button.
- “Compare,” which allows you to select a balance sheet from the dropdown and compare it with another, but this option is only available if both balance sheets are finalized. “Download PDF,” which enables you to download the balance sheet as a PDF file; and “Finalise,” which changes the status from draft to final when clicked.
- On the right side, you can see two status badges: one shows if the balance sheet is balanced, and another shows if it’s in draft or finalised status.
- When a balance sheet is in Draft status, you can make changes, add notes, or delete it. Once you click Finalise, it becomes permanent, and you cannot change or delete it anymore.
- A finalised balance sheet is your official record. You can use finalised balance sheets to compare different time periods.
- At the top right corner, you’ll find the “All Balance Sheets” button. Clicking it will take you to a comprehensive list of all your previously created balance sheets. Each row displays the date, financial year, total assets, total liabilities, total equity, balance status (Yes/No), the current status (Draft/Finalised), and available action buttons.
- In the list page at the top, there’s a search box where you can search by financial year. Next to it, there’s a filter dropdown to filter by status. After selecting your filter, click “Apply” to see the results or “Clear” to remove the filter.
- Available actions you can use view to see the balance sheet, download pdf to download the balance sheet file as a PDF, or finalise to convert the draft status into the finalised, or delete to remove the existing balance sheet record.
- By clicking the “View Comparisons” button, you’ll be directed to the Balance Sheet Comparisons page, where the system displays your entire comparison history in an easily accessible, clickable format.
- Next, click the Year-End Close button to end your financial year and close your books. You will need to enter the financial year you wish to close and select the closing date.
- Below the details, you’ll find an important warning stating that this action will close all revenue and expense accounts, transfer your profit or loss to retained earnings, create opening balances for the next year, and cannot be undone; click the Close Year button to complete the year-end closing.
- After year-end close finishes, the system automatically handles all the closing processes and sets up the new year.
- Important: You can only close each financial year once, and you cannot undo it. Make sure all your transactions for the year are entered and correct before closing.
- During the year-end close, the system first checks if the year has already been closed to avoid any mistakes. Then, it reviews your income and expense accounts to see their balances.
- It generates a special journal entry that resets all income and expense accounts to zero, carries them forward to the new year, and transfers the profit or loss into the Retained Earnings account.
- After posting this entry, the system calculates the opening balances for the new year based on where your accounts ended, creating new records for all your balance sheet accounts, like assets, liabilities, and equity. Finally, it updates your chart of accounts with these new balances, ensuring everything is ready for the start of the new financial year.
- Choose toggle between Horizontal and Vertical view to see the balance sheet in different formats.

- **UI Screenshot:** `double-entry-dash3.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash3.webp))

#### Profit & Loss Statement

- The Profit & Loss section provides a detailed breakdown of your income and expenses over a chosen period, helping you understand your net profit or loss.
- The profit and loss data is automatically generated from all your business transactions across all Add-Ons that are connected with the Account system. When you create invoices, record sales, pay bills, or record expenses, journal entries are automatically created in the background. The profit and loss statement uses these entries to show your financial performance.
- On the Profit & Loss page, the date range is displayed at the top, where you can select the “From Date” and “To Date” to generate reports. You can generate reports for any period: a week, month, quarter, or full year.
- The page displays three summary cards showing the Total Revenue, Total Expenses, and Net Profit. You can see the “net profit” or “net loss” easily; the amount will be calculated automatically.
- Below the summary cards, the report is divided into two sections: “Revenue” on the left and “Expenses” on the right.
- The Revenue section lists all your income accounts, showing how much money you earned from each source during the selected period. At the bottom, you’ll see “Total Revenue,” which sums up all income.
- The Expenses section lists all your expense accounts, showing how much money you spent in each category during the selected period. At the bottom, you’ll see “Total Expenses,” which sums up all spending.
- At the very bottom of the report, you’ll see “Net Profit,” which is calculated as: Total Revenue minus Total Expenses. If expenses are higher than revenue, you’ll see a “Net Loss”.
- You also have the option to download the report as a PDF or print it directly. Simply click the “Download PDF” or print icon button at the top right.

- **UI Screenshot:** `double-entry-dash4.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash4.webp))

#### Reports

- In the Report section, you can see detailed reports of your business transactions and account activities.
- On the Reports page, there are six tabs at the top: Journal Entry, General Ledger, Account Statement, Account Balance, Cash Flow, and Expense Report. You can click on any tab to switch between different reports.
- On each report page, there is a filtering option where you can select the date range using the “From Date” and “To Date” fields. Some reports also have additional filters like status or account type.
- After selecting your filters, click the “Generate” button to display the report. You can click “Clear” to remove all filters.
- You can download any report as a PDF or print it directly using the buttons at the top right.
- The Journal Entry Report displays all journal entries with Journal, Date, Reference, Description, Total Debit, Total Credit, and Status, allowing filtering by status (Posted, Draft, or All Status), and includes expandable details for each entry showing Account Code, Account Name, Description, Debit, and Credit amounts.
- The General Ledger Report displays all transactions for a specific account, including dates, descriptions, debit/credit amounts, and running balance, with options to select the account and date range for the report.
- The Account Statement Report is similar to the General Ledger but formatted as a statement, making it useful for account reconciliation.
- The Account Balance Report shows the current balances of all accounts as of a specific date, with options to filter by account type (Assets, Liabilities, Equity, Revenue, Expenses), show or hide zero balances, and display subtotals by account type along with a Grand Total at the bottom.
- The Cash Flow Report shows cash movements for a selected period, highlighting Beginning Cash, Net Cash Flow, and Ending Cash, with sections for Operating, Investing, and Financing Activities, and a Net Increase/Decrease in Cash at the bottom.
- The Expense Report lists all expense accounts with amounts sorted from highest to lowest, showing Total Expenses at the bottom, and includes data only from posted journal entries, excluding draft entries.

- **UI Screenshot:** `double-entry-dash5.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash5.webp))

- **UI Screenshot:** `double-entry-dash6.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash6.webp))

- **UI Screenshot:** `double-entry-dash7.webp` — double entry ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash7.webp))

#### Below is the Chart of Accounts, which explains how it should be used:

The Add-On uses standard account code ranges:

| Account Code Range | Account Type | Financial Statement Section |
| --- | --- | --- |
| 1000–1399 | Current Assets | Assets |
| 1400–1599 | Other Assets | Assets |
| 1600–1999 | Fixed Assets | Assets |
| 2000–2499 | Current Liabilities | Liabilities |
| 2500–2999 | Long-term Liabilities | Liabilities |
| 3000–3999 | Equity | Equity |
| 4000–4999 | Revenue | Income Statement Only |
| 5000–5999 | Expenses | Income Statement Only |

| Account Code | Account Name | Type | Typical Use Case |
| --- | --- | --- | --- |
| 1000-1999 ASSETS |  |  |  |
| 1005 | Petty Cash | Assets | Petty cash fund |
| 1100 | Accounts Receivable | Assets | Customer invoices owed |
| 1200 | Inventory | Asset | Stock/inventory balance |
| 1500 | Tax Receivable | Asset | Recoverable input VAT/taxes |
| 2000-2999 LIABILITIES |  |  |  |
| 2000 | Accounts Payable | Liability | Vendor invoices owed |
| 2210 | VAT Payable | Liability | Output VAT collected |
| 2350 | Customer Deposits | Liability | Retainer/advance payments |
| 2400 | Payroll Liabilities | Liability | Employee commission owed |
| 4000-4999 REVENUE |  |  |  |
| 4100 | Sales Revenue | Revenue | Product sales |
| 4200 | Service Revenue | Revenue | Service income |
| 4300 | Other Income | Revenue | Miscellaneous income |
| 5000-5999 EXPENSES |  |  |  |
| 5100 | Cost of Goods Sold | Expense | Inventory cost of sales |
| 5200 | Salaries Expense | Expense | Employee payroll |
| 5220 | Sales Commission Expense | Expense | Agent commissions |
| 5305 | Dairy Cattle Expense | Expense | Dairy operations |
| 5306 | Catering Expense | Expense | Catering costs |
| 5310 | Office Supplies | Expense | Office materials (legal) |
| 5330 | Travel | Expense | Travel expenses (legal) |
| 5420 | Professional Fees | Expense | Legal/professional costs |
| 5430 | Depreciation Expense | Expense | Warranty repairs |
| 5510 | Bank Charges | Expense | Transfer fees |
| 5800 | Miscellaneous Expense | Expense | Fleet, laundry, legal misc |

| Account Code | Account Name |
| --- | --- |
| 1005 | Petty Cash |
| 1010 | Bank Account – Main |
| 1100 | Accounts Receivable |
| 1200 | Inventory |
| 1500 | Tax Receivable |
| 2000 | Accounts Payable |
| 2210 | VAT Payable |
| 2350 | Customer Deposits |
| 2400 | Payroll Liabilities |
| 3200 | Retained Earnings |
| 4100 | Sales Revenue |
| 4200 | Service Revenue |
| 4300 | Other Income |
| 5100 | Cost of Goods Sold |
| 5200 | Salaries Expense |
| 5220 | Sales Commission Expense |
| 5305 | Dairy Cattle Expense |
| 5306 | Catering Expense |
| 5310 | Office Supplies |
| 5330 | Travel Expense |
| 5420 | Professional Fees |
| 5430 | Depreciation Expense |
| 5510 | Bank Charges |
| 5800 | Miscellaneous Expense |

#### General

- Purchase Invoice
- Purchase Returns Invoice
- Sales Invoice
- Sales Returns Invoice
- Warehouse Stock Transfer

#### Account

- Vendor Payment
- Customer Payment
- Credit Note
- Debit Note
- Bank Transfer

#### HRM

- Pay Salary

#### Retainer

- Retainer Payment
- Retainer to Sales Invoice

#### Petty Cash Management

- Petty Cash

#### POS

- POS Order

#### Sales Agent

- Commission Payment
- Commission Adjustment

#### Legal Case Management

- Case Expense
- Fee Receive

#### Hotel Room Management

- Room Booking Payment

#### Commission

- Commission Payment

#### Beauty Spa Management

- Booking

#### Fleet

- Fleet Booking
- Fleet Expense

#### Catering Management

- Catering Order
- Catering Expense

#### Dairy & Cattle Management

- Payment
- Expense Tracking

#### Gym Management

- Membership Plan Payment

#### Parking Management

- Parking Booking Payment

#### Vehicle Inspection Management

- Vehicle Booking Payment

#### Laundry Management

- Laundry Payment
- Laundry Expense

#### Medical Lab Management

- Medical Order Payment

#### Warranty

- Warranty Claim

#### Events Management

- Event Booking Payment


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 9 product images and 7 documentation screenshots, Double Entry organizes accounting workflows into five dedicated left-nav views—Ledger Summary, Trial Balance, Balance Sheet, Profit & Loss, and a six-tab Reports center (Journal Entry, General Ledger, Account Statement, Account Balance, Cash Flow, Expense Report). Forms feature dynamic repeatable line-item builders with live balance totals, statements pair top date-range pickers with 3-card KPI headers, and v8.3–v8.5 updates specifically enhanced responsive table behavior and RTL layouts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Ledger Summary | `double-entry-dash1.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash1.webp) |
| 2 | Trial Balance | `double-entry-dash2.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash2.webp) |
| 3 | Balance Sheet | `double-entry-dash3.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash3.webp) |
| 4 | Profit & Loss Statement | `double-entry-dash4.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash4.webp) |
| 5 | Reports | `double-entry-dash5.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash5.webp) |
| 6 | Reports | `double-entry-dash6.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash6.webp) |
| 7 | Reports | `double-entry-dash7.webp` | double entry | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/double-entry-dash/double-entry-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 October 2023 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 6
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Double Entry Add-on : Double Entry Updated
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Double Entry Add-on : Double Entry Updated
- **v7.9** (July 23rd 2026) [Added]: Manual journal entry option added in Double Entry Add-on : Double Entry Added
- **v6.4** (June 11th 2025) [Updated]: Add-on : Double Entry Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Double Entry Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Double Entry Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Immutable Ledger Lock Periods and Reversing Entries

Enforce hard fiscal period closing locks so finalized months/years cannot be mutated retroactively, requiring formal timestamped reversing/adjusting journal entries with dual-control approval and full GAAP/IFRS audit trails.

### 6.2 [Architecture & API] Configurable Account Mapping Rules Engine for Connected Modules

Replace fixed account code-range mappings for the 16+ connected modules with a tenant-configurable posting-rule matrix supporting multi-entity, multi-currency FX revaluation, and cost-center/department dimensional tagging.

### 6.3 [Workflow & Automation] Recurring Accrual Journals and Auto-Reversing Deferrals

Support scheduled monthly accrual, prepaid amortization, and payroll accrual journal templates that automatically post at period-end and generate reversing entries on day 1 of the next accounting period.

### 6.4 [UX & UI] Interactive Drill-Down From Financial Statements to Source Vouchers

Make every account line on the Trial Balance, Balance Sheet, and Profit & Loss clickable to drill straight into its General Ledger transactions and onward to the originating invoice, payslip, or petty cash record.

### 6.5 [Master HRMS Integration] Granular Payroll Cost-Center Splitting into General Ledger

Split HRM Pay Salary auto-journals by department, branch, and statutory component (gross wages, employer tax, pension, deductions, net payable) rather than posting a single monolithic payroll debit/credit entry.
