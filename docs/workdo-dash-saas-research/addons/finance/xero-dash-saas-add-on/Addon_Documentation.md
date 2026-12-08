# Xero — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/xero-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Xero – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Xero integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/xero-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Xero |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 635 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Accounting, Account, Sales, Inventory, Invoice, Bill, Workflow |
| **Detected UI Actions** | View, Sync |

---

## 2. End-to-End Functional Flow Explanation

Administrators enable Xero by navigating to Company Settings -> Xero Add-On and entering required Xero API credentials. Finance teams then open Accounting -> Chart Of Accounts and click the Xero button to review Xero accounts (Code, Name, Type, Reporting Code, Tax Type, Payments Enabled) and align them line-by-line with the Dash SaaS Chart of Accounts. During day-to-day operations, creating or updating a Sales Invoice, Purchase Bill, Payment, Credit Note, or Debit Note automatically synchronizes the transaction—along with associated Customer contacts, Product items, and Xero tax mappings—to Xero. If a network hiccup or validation error leaves any record in Not Synced status, staff open the transaction detail view and click the Sync to Xero retry button until the status badge updates to Synced.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Xero API Credentials in Company Settings"] --> B["Open Chart of Accounts Xero Mapping Table"]
  B --> C["Align Accounts, Reporting Codes and Tax Types"]
  C --> D["Create Invoice, Bill, Payment, or Credit/Debit Note"]
  D --> E["Auto-Sync Transaction, Contacts and Inventory to Xero"]
  E --> F{"Sync Result"}
  F -->|"Success"| G["Display Synced Status Badge"]
  F -->|"Failure / Not Synced"| H["Open Record and Click Manual Sync to Xero Retry"]
  H --> E
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Xero Account Discovery & Mapping | Accountant navigates to Accounting -> Chart Of Accounts -> Xero and clicks per-row Sync | Pulls Xero accounts (Code, Name, Type, Status, Reporting Code, Tax Type, Payments Enabled) and maps selected rows into Dash SaaS Chart of Accounts | Renders the Xero accounts table and marks mapped accounts synchronized |
| Cascading Sales Invoice Sync | User creates or updates a Sales Invoice in Dash SaaS | Upserts matching Customer Contact and Product Inventory items in Xero, maps line tax rates to Xero Tax Types, and posts the invoice | Transitions invoice sync status to Synced in both Dash SaaS and Xero |
| Payables, Payments & Notes Sync | Finance staff posts a Purchase Bill, Customer/Vendor Payment, Credit Note, or Debit Note | Dispatches entity-specific Xero API payload linking payments and credit/debit adjustments to their parent Xero invoices/bills | Reflects updated balances, refunds, and settlements in real time inside Xero |
| Manual Retry Recovery | User opens a Not Synced or errored record and clicks Sync to Xero in the action bar | Re-executes the outbound Xero API synchronization payload immediately and validates HTTP response | Displays a success notification and updates the status badge from Not Synced to Synced |


### Documented Data Table Schemas
- **Columns:** Code, Name, Type, Status, Reporting Code, Tax Type, Payments Enabled and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Xero Add-On allows you to seamlessly connect your system with Xero, a powerful cloud-based accounting platform. This integration helps automate the transfer of financial data, including invoices, payments, and other essential records, directly to your Xero account. By setting up the Xero Add-On, businesses can reduce manual data entry, ensure real-time financial updates, and maintain accurate bookkeeping across all operations. Whether you’re managing sales, tracking expenses, or generating reports, this integration provides a more efficient way to handle your accounting tasks within a single, connected workflow.

### How to Install the Add-On?

To Set Up the Xero Add-On, you can follow this link: Setup Add-On.

### Setting Up the Xero Add-On

To configure the Xero Add-On in your system:

- 1.Navigate to the Settings page on company login
- 2.Find and click on Xero Add-On from the available integrations
- 3.In the configuration panel, configure the following settings:
- 4.Required Configuration Fields:
  - Enable Xero Integration – Toggle to activate/deactivate the integration
  - Environment – Choose between Sandbox or Live
  - Client ID – Your Xero application’s Client ID
  - Client Secret – Your Xero application’s Client Secret Key
  - Default Sales Account – Select the default Xero account for sales transactions
  - Default Purchase Account – Select the default Xero account for purchase transactions
- 5.Click Save to store your configuration settings
- 6.Connecting to Xero:
  - Click the Connect to Xero button in the settings panel
  - You’ll be redirected to Xero’s authorization page
  - Log in with your Xero account credentials
  - Select the Xero organization you want to connect
  - Authorize the application to access your Xero data

- **UI Screenshot:** `xero-dash1.webp` — xero ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash1.webp))

### Managing Xero Accounts

- The list page shows all Xero Accounts with columns for Code, Name, Type, Status, Reporting Code, Tax Type, Payments Enabled and Actions
- Available actions include synced button using this button you can one by one field can with Accounting Chart Of Accounts

Access the account management interface through:

- Navigate to Accounting → Chart Of Accounts from the main menu, then click the Xero button
- View all accounts synced from your Xero organization

Account Management Features:

- Sync All Accounts – Synchronize all Xero accounts to your local chart of accounts
- Individual Account Sync – Sync specific accounts using the sync button
- Account Mapping – Automatically maps Xero account types to local account categories
- Account Status Tracking – Monitor sync status and account details

The system automatically creates corresponding entries in your local chart of accounts with proper account type mapping based on Xero’s account classifications.

- **UI Screenshot:** `xero-dash2.webp` — xero ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash2.webp))

### Automated Data Synchronization

Sales Invoice Synchronization

- Sales invoices are automatically synced to Xero when created or updated
- Customer contacts are automatically created/updated in Xero
- Product items are synchronized with Xero inventory
- Tax calculations are mapped to appropriate Xero tax types

Purchase Invoice Synchronization

- Purchase invoices sync automatically to Xero as bills
- Vendor contacts are created/updated in Xero
- Expense accounts are properly mapped

Payment Synchronization

- Customer payments automatically mark Xero invoices as paid
- Vendor payments are recorded against Xero bills
- Bank account mapping ensures proper payment allocation

Credit & Debit Notes

- Credit notes are automatically created in Xero
- Debit notes sync as appropriate Xero transactions
- Proper account allocation and tax handling

### Manual / Retry Synchronization

This manual option is available for all syncable entities: Sales Invoices, Purchase Bills, Payments, CreditNotes, and Debit Notes

If a record fails to sync automatically (e.g., an invoice status remains “Not Synced” or shows an error):

- 1.Open the Record: Navigate to the detailed view of the specific Invoice, Bill, Payment, or Credit/Debit Note.
- 2.Locate the Button: Look for the “Sync to Xero” (or similar icon) button, typically found in the action bar or next to the status label.
- 3.Click to Retry: Pressing this button will manually trigger the synchronization process immediately.
- 4.Verify: Wait for the success message or check the status column to ensure it now reads “Synced”.

- **UI Screenshot:** `xero-dash3.webp` — xero ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 6 product images and 3 documentation screenshots, Xero embeds seamlessly into existing accounting pages rather than building a siloed app: it contributes a Settings credential card, a Xero sub-table directly inside Chart of Accounts with detailed Xero-native columns (Reporting Code, Tax Type, Payments Enabled), and contextual Sync to Xero retry buttons plus Synced/Not Synced status pills on invoice, bill, payment, and note screens.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting Up the Xero Add-On | `xero-dash1.webp` | xero | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash1.webp) |
| 2 | Managing Xero Accounts | `xero-dash2.webp` | xero | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash2.webp) |
| 3 | Manual / Retry Synchronization | `xero-dash3.webp` | xero | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/xero-dash/xero-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 February 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.6** (February 26th 2024) [Added]: Add-on : Xero Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Xero Rate-Limit Queueing (60 Calls/Min) and Bulk Retry Dashboard

Route all Xero API calls through a tenant-aware token-bucket queue respecting Xero's 60 req/min and 5,000 req/day limits, accompanied by a central Failed Syncs Console supporting bulk retry instead of opening failed invoices one by one.

### 6.2 [Workflow & Automation] Inbound Xero Webhook Sync for Bank-Feed Payments and Contact Edits

Subscribe to Xero HMAC-signed Webhooks so invoices marked Paid via Xero's native bank feeds automatically settle their counterpart Sales Invoices and Retainers inside WorkDo Dash SaaS.

### 6.3 [Security & Compliance] Multi-Organization Xero Tenant Selector and Detailed Error Diagnostics

Support OAuth 2.0 PKCE multi-tenant org selection cleanly during setup and display exact Xero ValidationException field messages (e.g., invalid TaxType or archived AccountCode) directly beside Not Synced records.

### 6.4 [UX & UI] Batch Chart of Accounts Auto-Mapper and Dry-Run Preview

Replace manual one-by-one Chart of Accounts syncing with a smart auto-matcher by Account Code/Name plus a bulk Sync Selected action and pre-sync diff preview.

### 6.5 [Master HRMS Integration] Xero Payroll & Tracking Category Synchronization

Map Master HRMS Departments and Branches to Xero Tracking Categories and push finalized payroll journals, employee expense claims, and contractor bills directly into Xero with full departmental P&L attribution.
