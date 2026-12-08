# Plaid — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/plaid-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Plaid – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to connect bank accounts and manage financial data with Plaid. |
| **Official Guide URL** | https://workdo.io/documents/plaid-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Plaid |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 552 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Accounting, Account |
| **Detected UI Actions** | Save Changes, Sync |

---

## 2. End-to-End Functional Flow Explanation

Plaid depends strictly on enabling the core Accounting Add-On first. Company administrators navigate to Company Settings -> Plaid Add-On to save their Plaid API credentials. Finance users then open Accounting -> Plaid Transactions; on initial load, an empty state prompts clicking Connect Bank, which opens the Synchronize with Plaid pop-up to pick a Start Date and End Date and launch Plaid's guided bank authentication flow. Once authenticated and synced via Plaid Sync, fetched transactions appear in a structured review table where automatically matched records carry a Synchronized indicator while unmatched entries are flagged for manual review, detail enrichment, and classification as Bank Transfer, Expense, or Revenue inside the Accounting ledger.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Accounting and Save Plaid API Credentials"] --> B["Open Accounting Plaid Transactions"]
  B --> C["Click Connect Bank and Pick Start/End Dates"]
  C --> D["Authenticate Institution via Plaid Link Flow"]
  D --> E["Fetch and Parse Bank Transactions"]
  E --> F{"Auto-Match Ledger Record"}
  F -->|"Matched"| G["Mark Synchronized in Accounting"]
  F -->|"Unmatched"| H["Review Manually and Categorize Transfer, Expense, or Revenue"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Settings Initialization | Company Admin saves Plaid API credentials in Settings -> Plaid Add-On | Stores Plaid client credentials and enables Plaid Link token initialization for the workspace | Activates the Plaid Transaction workspace under the Accounting sidebar menu |
| Bank Link & Date-Range Sync | User clicks Connect Bank, selects Start Date and End Date, and clicks Plaid Sync | Launches Plaid Link OAuth/credential verification, exchanges public token for access token, and fetches institution transactions for the requested window | Replaces the empty state with a structured transaction table populated with dates, descriptions, and amounts |
| Auto-Matching & Exception Flagging | Plaid transaction batch finishes importing | Compares imported bank entries against existing Accounting transactions by amount, date, and bank account | Tags matched entries as Synchronized and visually highlights unlinked transactions awaiting manual classification |
| Manual Enrichment & Categorization | Bookkeeper selects an unlinked transaction and classifies it as Bank Transfer, Expense, or Revenue | Validates required accounting fields and posts the corresponding categorized ledger record in Accounting | Transitions the transaction status to Synchronized and reflects the movement in financial reports |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Plaid Add-On is a financial technology integration that connects your bank account directly to your accounting system through a secure API. It simplifies financial management by automatically syncing and matching bank transactions with your existing accounting records, eliminating manual data entry. Transactions can be categorized under Bank Transfer, Expense, or Revenue for accurate financial tracking. In summary, the Plaid Add-On streamlines bank reconciliation and provides a centralized view of all your banking activity within the system.

> [!NOTE]
> Note: This Add-On is dependent on the Accounting Add-On, so you need to activate it first to access all Plaid features.

### How to Install the Add-On?

To Set Up the Plaid Add-On, you can follow this link: Setup Add-On.

### How To Use The Plaid Add-On?


#### Settings

To begin using the Plaid Add-On, you first need to configure it within the system settings:

- Go to the Company login page.
- Scroll down to the Settings section.
- Click on Plaid Add-On to open the configuration panel.

In the configuration form, you will be required to enter:

- Plaid Mode – Select the radio button for your preferred mode:
- Client ID – Your unique Client ID, provided by Plaid.
- Secret Key – Your Secret Key, available from your Plaid account dashboard.
- Select Country – Choose the country where the bank account is located.
- Select Language – Choose your preferred language for the interface.
- User Name – The name you want to associate with this Plaid configuration.
- User ID – A unique identifier assigned to the user.
- Once all fields are filled out, click Save Changes to apply your configuration.

- **UI Screenshot:** `plaid-dash1.webp` — plaid dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash1.webp))

#### Managing Plaid Transactions

- Once the Plaid Add-On is configured, you can connect your bank account and start syncing transactions. To access this, navigate to Accounting from the left sidebar, then click on Plaid Transaction.

##### Connecting Your Bank Account

- When you open the Plaid Transaction page for the first time, you will see a message saying “No bank transactions found.” To begin, follow these steps:
- Click the “Connect Bank” button in the center of the page.
- A Synchronize with Plaid pop-up will appear. Select a Start Date and an End Date using the calendar fields.
- Click the “Plaid Sync” button to proceed.
- A Connect Bank Account pop-up will appear. Click the Authenticate with Plaid button to begin the authentication process
- A Plaid pop-up will open, displaying a list of supported banking institutions such as Chase, Bank of America, Wells Fargo, Citibank, and others. Select your bank from the list, or use the search bar to find it.
- Enter your phone number in the provided field and click Continue to proceed. If you prefer, click Continue without a phone number to skip this step.
- Complete the remaining authentication steps as prompted by Plaid to authorize access to your bank account.
- Once authenticated, your transactions will automatically sync and appear in the Manage Plaid Transactions list page, displayed as a table with the Date, Transaction Name, Amount, Account, Status, and Action.
- In the Action column, you can use Add Detail to the transaction that was not linked, and a manual action is needed. Synchronized to the transaction has been automatically linked with your accounting records.
- Paid transactions can be recorded in three categories: Bank Transfer, Expense, and Revenue. Each category ensures that transactions are accurately tracked and properly organized for effective financial management.

- **UI Screenshot:** `plaid-dash2.webp` — plaid dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash2.webp))

- **UI Screenshot:** `plaid-dash3.webp` — plaid dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 5 product images and 3 documentation screenshots, Plaid is a focused two-screen extension: a compact credential panel inside Company Settings and a centered Connect Bank / Synchronize with Plaid date-picker modal leading into a structured bank-feed reconciliation table with status badges, recently polished for responsive and RTL views in v8.4.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings | `plaid-dash1.webp` | plaid dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash1.webp) |
| 2 | Connecting Your Bank Account | `plaid-dash2.webp` | plaid dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash2.webp) |
| 3 | Connecting Your Bank Account | `plaid-dash3.webp` | plaid dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/plaid-dash/plaid-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 July 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Plaid Add-on : Plaid Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Plaid Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Plaid Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Migrate to Plaid Transactions Sync Cursor API and Real-Time Webhooks

Replace manual Start/End Date pull pop-ups with Plaid's modern `/transactions/sync` cursor pagination and webhook listeners (`SYNC_UPDATES_AVAILABLE`, `ITEM_LOGIN_REQUIRED`) to eliminate duplicate imports, capture pending-to-posted mutations, and prompt seamless token re-authentication.

### 6.2 [Workflow & Automation] Rule-Based Auto-Categorization and Multi-Line Split Reconciliation

Add configurable bank-feed matching rules (e.g., matching merchant regexes to GL expense accounts/vendors) and allow splitting a single bank debit/credit across multiple invoices, taxes, or GL accounts.

### 6.3 [Security & Compliance] Encrypted Access Token Vaulting and Balance Discrepancy Audit

Encrypt stored Plaid `access_token` secrets with per-tenant KMS keys, enforce read-only scope minimization, and surface daily Plaid ledger-balance vs Accounting book-balance reconciliation checks to catch missing feed gaps.

### 6.4 [UX & UI] Multi-Bank Connection Manager with Health Status Indicators

Provide a dedicated Connected Bank Accounts panel showing institution logos, masked account numbers, live available/current balances, last-synced timestamps, and one-click Update Mode re-login when banks expire MFA consent.

### 6.5 [Master HRMS Integration] Automated Payroll Batch Clearing and Expense Payout Matching

Auto-match outgoing ACH payroll net-pay debits, tax remittance withdrawals, and employee expense reimbursement payouts from Plaid feeds directly against Master HRMS Payroll Run batch totals.
