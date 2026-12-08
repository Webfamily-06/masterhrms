# Sage — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sage-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sage – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Sage integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sage-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Sage |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 385 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Accounting, Account, Invoice |
| **Detected UI Actions** | Create, Sync |

---

## 2. End-to-End Functional Flow Explanation

Setup starts inside System Settings -> Sage where company administrators enter Client ID, Client Secret, Callback URLs, Default Bank Account Type, and Authorization Token to authenticate the Sage integration. Once saved, the Sage page activates to display existing Sage ledger accounts; finance users can click Create to add new ledger accounts or click Sync Data to push local creations to Sage and pull Sage updates back into Dash SaaS. During daily billing, creating an invoice reveals a conditional Sage Ledger Account dropdown linking the invoice to the right accounting ledger from inception. When the customer's payment completes in Dash SaaS, the integration automatically records the matching payment entry in Sage, eliminating duplicate manual payment entry.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Sage Client ID, Secret, Callback and Token"] --> B["Activate Sage Ledger Accounts Page"]
  B --> C["Create New Ledger Accounts or Click Sync Data"]
  C --> D["Two-Way Ledger Account Sync with Sage"]
  D --> E["Create Invoice and Select Sage Ledger Dropdown"]
  E --> F["Complete Invoice Payment in Dash SaaS"]
  F --> G["Auto-Record Payment Entry in Sage Accounting"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Sage OAuth & Settings Activation | Admin saves Client ID, Client Secret, Callback URL, Default Bank Account Type, and Authorization Token | Validates Sage API credentials and enables Sage integration hooks across Settings and Invoicing | Activates the Sage Ledger Accounts page and injects the Sage Ledger dropdown into Invoice forms |
| Bidirectional Ledger Account Sync | Accountant clicks Create or Sync Data on the Sage Ledger Accounts page | Pushes locally created ledger accounts to Sage API and fetches remote ledger updates from Sage | Updates the Sage Ledger Accounts table so both platforms share an identical ledger catalog |
| Invoice-to-Ledger Binding | Billing clerk creates a new invoice while Sage Add-On is active | Loads synced Sage ledger accounts into the conditional invoice dropdown and binds selected ledger ID to the invoice | Saves the invoice pre-mapped to the designated Sage ledger account without leaving Dash SaaS |
| Automatic Payment Posting | Invoice payment is marked completed with Sage payment tracking enabled | Dispatches payment amount, date, default bank account type, and linked ledger reference to Sage Accounting API | Creates the corresponding payment transaction inside Sage automatically, keeping receivables synchronized |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Integrating Sage revolutionizes financial management by providing a seamless experience in handling accounting and business operations. Through automated data synchronization, users eliminate manual entry tasks, ensuring accuracy and saving valuable time. This integration extends to various financial transactions, including invoicing and payment reconciliation, facilitating effortless maintenance of up-to-date and precise financial records. Moreover, Sage integration enhances visibility and transparency, offering real-time insights into key financial metrics like revenue, expenses, and cash flow. With easy synchronization of invoices and charts of accounts between Dash SaaS and Sage, businesses can efficiently manage their finances, make informed decisions, and drive growth effectively.

### How To Install the Add-On?

To install the Sage Add-On you can follow this link: Setup Add-On.

### How To Use the Sage Add-On?

- After enabling the Add-On, go to the System Settings page and look for the Sage section.
- You will be required to enter key credentials, including:
  - 1. Client ID
  - 2. Client Secret
  - 3. Callback URLs
  - 4. Default Bank Account Type
  - 5. Authorization Token (can be refreshed or generated anytime)
- To generate these credentials, use this link: https://www.sage.com/en-gb/sage-business-cloud/sage-accounting/
- After saving the credentials, you’ll find Sage Add-On in the sidebar of your platform.

- **UI Screenshot:** `sage-dash1.webp` — Google Drive Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash1.webp))

#### Managing Ledger Accounts and Syncing Data

- In the Sage Add-On section, you will see a list of ledger accounts already created in your Sage account.
- You can create new ledger accounts using the Create button.
- Next to the Create button, you’ll find a Sync Data button that syncs your accounts between Dash SaaS and Sage.
- When you click Sync, the platform will push created accounts to Sage and fetch updates from Sage as well.
- Any changes made on either system will be reflected on the other after syncing, maintaining accuracy across platforms.
- Then comes the refresh token button, if you click on that button you can also refresh the token easily.

- **UI Screenshot:** `sage-dash2.webp` — Google Drive Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash2.webp))

#### Invoice Creation and Payment Tracking

- Once the Add-On is active, while creating an invoice, you can select a Sage ledger account from a dropdown menu.
- This ensures that your invoice is linked directly to an appropriate Sage account at the time of creation.
- When the invoice payment is completed, the system will automatically record a payment entry in Sage.
- This removes the need for double-entry and ensures that both systems always reflect the latest transaction status.

- **UI Screenshot:** `sage-dash3.webp` — Google Drive Dash Saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 8 product screenshots and 3 documentation screenshots, Sage provides a focused three-touchpoint UI: a five-field credential setup panel in System Settings, a clean Sage Ledger Accounts table topped with adjacent Create and Sync Data action buttons, and a lightweight conditional Sage Ledger dropdown embedded inside the existing Invoice Creation form.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use the Sage Add-On? | `sage-dash1.webp` | Google Drive Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash1.webp) |
| 2 | Managing Ledger Accounts and Syncing Data | `sage-dash2.webp` | Google Drive Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash2.webp) |
| 3 | Invoice Creation and Payment Tracking | `sage-dash3.webp` | Google Drive Dash Saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sage-dash/sage-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 February 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.6** (February 26th 2024) [Added]: Add-on : Sage Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Regional Sage API Variants (Sage Business Cloud, Intacct, 50) & Purchase Bills

Abstract the Sage connector behind regional adapters (Sage Business Cloud UK/EU/CA/US and Sage Intacct) and extend sync coverage beyond sales invoices/payments to Purchase Bills, Credit Notes, and Tax Rates.

### 6.2 [Security & Compliance] Interactive OAuth 2.0 Consent Flow Instead of Manual Token Pasting

Replace manual pasting of short-lived Authorization Tokens in System Settings with a guided Connect with Sage OAuth 2.0 button handling automated encrypted access/refresh token renewal and token revocation.

### 6.3 [Workflow & Automation] Partial Payment Tracking, Refund Reversals, and Sync Error Logs

Handle partial invoice installments, payment cancellations, and customer refunds cleanly in Sage, backed by a per-transaction Sync Status log and retry mechanism when Sage API calls fail.

### 6.4 [UX & UI] Default Per-Product and Per-Customer Sage Ledger Rules

Allow administrators to pre-map default Sage ledger accounts per Product Category or Customer group so billing clerks do not have to manually pick a Sage ledger dropdown on every single invoice.

### 6.5 [Master HRMS Integration] Sage Payroll Cost Journal and Contractor Remittance Bridge

Map Master HRMS salary earnings, employer statutory contributions, and contractor payout batches to Sage nominal ledger codes so HR payroll cycles close straight into Sage without CSV re-imports.
