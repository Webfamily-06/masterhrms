# QuickBooks — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/quickbooks-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | QuickBooks – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage QuickBooks integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/quickbooks-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=QuickBooks |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 472 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Accounting, Account, Sales, Inventory, Invoice, Assets |
| **Detected UI Actions** | Generate, View, Sync |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on the Company login by navigating to Settings -> System Settings -> QuickBooks Add-On and entering QuickBooks API credentials to authorize the secure bridge. Once connected, operational invoicing stays inside WorkDo Dash SaaS: every new sales invoice created triggers an automatic outbound push to the connected QuickBooks dashboard for centralized bookkeeping and tax preparation. In parallel, accountants open the Manage QuickBooks Accounts dashboard to review synchronized Chart of Accounts balances across Assets, Liabilities, Equity, and Expenses, inspect Sync Status indicators, refresh account data, or edit mapped account details without switching applications.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Company System Settings"] --> B["Enter QuickBooks API Credentials and Connect"]
  B --> C["Fetch QuickBooks Chart of Accounts"]
  C --> D["Monitor Account Balances and Sync Status"]
  B --> E["Create Sales Invoice in WorkDo Dash SaaS"]
  E --> F["Auto-Push Invoice Payload to QuickBooks Online"]
  F --> G["Reconcile AR, Tax and Cash Flow in QuickBooks"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| API Credential Verification | Admin enters QuickBooks API credentials under System Settings and saves | Authenticates OAuth/API credentials against QuickBooks Online and binds the company realm to the tenant workspace | Activates QuickBooks synchronization status and unlocks the Manage QuickBooks Accounts page |
| Outbound Invoice Synchronization | Billing clerk creates a new Sales Invoice in Dash SaaS | Serializes invoice header, customer, line items, and tax amounts and dispatches an API create call to QuickBooks | Creates the corresponding invoice on the QuickBooks dashboard and updates sync tracking status |
| Chart of Accounts Inspection & Refresh | Accountant opens Manage QuickBooks Accounts or triggers a refresh action | Fetches account metadata (Name, Category, Type, Sub Type, Current Balance, Status) from QuickBooks API | Renders the categorized accounts table (Assets, Liabilities, Equity, Expenses) with color-coded Sync Status indicators |
| Sync Error Highlighting | An account or invoice sync fails due to expired token or mapping mismatch | Captures API error response and marks the affected record's Sync Status as requiring attention | Flags the row visually on Manage QuickBooks Accounts so finance staff can refresh or edit account details |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Integrating QuickBooks with Dash SaaS revolutionizes financial management by providing a seamless experience in handling accounting and business operations. Through automated data synchronization, users eliminate manual entry tasks, ensuring accuracy and saving valuable time. This integration extends to various financial transactions, including invoicing and payment reconciliation, facilitating effortless maintenance of up-to-date and precise financial records. Moreover, QuickBooks integration enhances visibility and transparency, offering real-time insights into key financial metrics like revenue, expenses, and cash flow. With easy synchronization of invoices and charts of accounts between Dash SaaS and QuickBooks, businesses can efficiently manage their finances, make informed decisions, and drive growth effectively.

### How to Install the Add-On?

To Set Up the QuickBooks Add-On, you can follow this link: Setup Add-On.

#### 1. Setting Up the QuickBooks Add-On

To start using the QuickBooks Add-On, you need to configure it through the system settings:

- Go to the Company login page.
- Scroll down to the Settings section.
- Click on System Settings.
- Scroll through the available Add-Ons until you find QuickBooks Add-On.
- Click on QuickBooks Add-On to open the configuration panel.

In the configuration form, you’ll need to complete the following steps:

- Enable Integration – Use the toggle button to activate or deactivate the QuickBooks integration.
- Select QuickBooks Mode – Choose between:
  - Sandbox – For testing and trial purposes.
  - Live – For using QuickBooks with real data.
  - Enter Required Credentials:
- Generate Access Token – Click the “Generate Token” button to create the required token for authorization.

Once all fields are filled in correctly, click Save to complete the setup.

- To generate the API Credentials you can follow this link: https://quickbooks.intuit.com/au/learn-and-support/user-guide/

- **UI Screenshot:** `quick-books1.webp` — quickbooks ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books1.webp))

#### 2. Syncing Invoices from the System to QuickBooks

Once integration is successful:

- Every time you create an invoice in your system, it will automatically be pushed to your QuickBooks dashboard.
- This ensures that all financial records are centrally available in QuickBooks for accounting and tax purposes.

- **UI Screenshot:** `quick-books2.webp` — quickbooks ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books2.webp))

- **UI Screenshot:** `quick-books3.webp` — quickbooks ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books3.webp))

#### 3. Managing QuickBooks Accounts

The Manage QuickBooks Accounts page provides a comprehensive view of all synchronized accounts from your QuickBooks environment. This interface allows you to efficiently monitor and manage your financial accounts directly within Dash SaaS.

- Account Overview – View all QuickBooks accounts including Account Name, Category, Account Type, Sub Type, Current Balance, Status, and Sync Status.
- Sync Status Indicators – Easily identify which accounts are successfully synced or require attention.
- Actions – Perform quick actions such as refreshing account data or editing account details directly from the dashboard.

##### Account Categories Include:

- Assets – Such as Accounts Receivable, Inventory Assets, and Undeposited Funds
- Liabilities – Including Accounts Payable and various payable accounts
- Equity – Such as Opening Balance Equity
- Expenses – Like Repair & Maintenance accounts
- Revenue – For tracking income and sales

This centralized management interface ensures that your financial data remains accurate, up-to-date, and accessible, enabling better financial oversight and decision-making across your organization.

- **UI Screenshot:** `quick-books4.webp` — quickbooks ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 4 documentation screenshots, QuickBooks uses a streamlined two-view UI: an API credentials form embedded in System Settings and a clean Manage QuickBooks Accounts data table displaying structured account hierarchies, live balances, Sync Status badges, and inline refresh/edit controls, recently updated for responsive and RTL layouts in v8.4.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 1. Setting Up the QuickBooks Add-On | `quick-books1.webp` | quickbooks | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books1.webp) |
| 2 | 2. Syncing Invoices from the System to QuickBooks | `quick-books2.webp` | quickbooks | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books2.webp) |
| 3 | 2. Syncing Invoices from the System to QuickBooks | `quick-books3.webp` | quickbooks | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books3.webp) |
| 4 | Account Categories Include: | `quick-books4.webp` | quickbooks | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quickbooks-dash/quick-books4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 February 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in QuickBooks Add-on : QuickBooks Updated
- **v3.6** (February 26th 2024) [Added]: Add-on : QuickBooks Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Bidirectional Payment, Bill, and Credit Note Sync via QBO Webhooks

Expand beyond one-way invoice push by adding QuickBooks Online webhook listeners and CDC (Change Data Capture) polling so customer payments recorded in QuickBooks, vendor bills, and credit memos stay bidirectionally synchronized.

### 6.2 [Security & Compliance] Automated OAuth 2.0 Refresh Token Rotation and Expiry Alerts

Implement background OAuth 2.0 refresh-token rotation with encrypted vault storage and proactive admin notifications before QuickBooks' 100-day refresh token expires to prevent silent sync outages.

### 6.3 [Workflow & Automation] Visual Field & Tax Code Mapping Matrix with Retry Queue

Provide a dedicated mapping screen matching Dash SaaS customers, SKUs, and tax rates to QBO TaxCodeRefs/ItemRefs, backed by an exponential-backoff retry queue and a Failed Syncs inspector.

### 6.4 [UX & UI] Per-Invoice Sync Badge and Deep-Link to QuickBooks Transaction

Display a live Synced/Failed badge, last-synced timestamp, and direct Open in QuickBooks URL on every WorkDo Invoice detail page alongside a manual Re-Sync button.

### 6.5 [Master HRMS Integration] Automated Payroll Journal Summary Push to QuickBooks

Push finalized Master HRMS Payroll Run journal summaries (gross wages, employer payroll taxes, benefit liabilities, and net payroll clearing by QuickBooks Class/Department) directly into QuickBooks Online.
