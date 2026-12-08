# Recurring Invoice/Bill — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/recurring-invoice-bills-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Recurring Invoice & Bills – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage recurring invoices and bills in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/recurring-invoice-bills-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RecurringInvoiceBill |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 968 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Sales, Invoice, Bill, Super Admin |
| **Detected UI Actions** | Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Deployment requires a two-level enablement sequence: first, the Super Admin opens Admin Panel Settings to toggle on Enable Recurring Sales & Purchase Invoices, configures the documented daily server cron job, and saves changes; second, each tenant Company Admin enables the corresponding Company Panel toggle (confirming with the Super Admin that the cron job is active). Once activated, finance staff open any standard Sales Invoice or Purchase Invoice create/edit form and configure the embedded Recurring Sales Invoice? or Recurring Purchase Invoice? section—choosing a preset frequency (daily, weekly, monthly) or Custom cadence, and specifying either a finite Number of Cycles or toggling Unlimited Cycles. Each day, the scheduled cron job evaluates due schedules, automatically spawns new child sales invoices or vendor purchase bills until cycle limits expire, and feeds them into standard receivables/payables ledgers.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Super Admin Enables Feature and Daily Server Cron"] --> B["Company Admin Enables Tenant Recurring Toggle"]
  B --> C["Create Sales or Purchase Invoice Template"]
  C --> D["Set Preset or Custom Frequency and Cycle Limit"]
  D --> E["Daily Cron Job Evaluates Due Schedules"]
  E --> F["Auto-Generate Child Invoice or Purchase Bill"]
  F --> G{"Remaining Cycles Left"}
  G -->|"Yes"| E
  G -->|"Done"| H["Complete Recurrence Schedule"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dual-Panel Governance Check | Super Admin and Company Admin toggle Enable Recurring Sales & Purchase Invoices and click Save Changes | Persists platform-wide and tenant-scoped feature flags gating recurrence UI fields | Reveals the Recurring Sales Invoice? and Recurring Purchase Invoice? configuration panels inside invoice and purchase forms |
| Dynamic Recurrence Form Expansion | User changes Recurring Frequency dropdown from No to a preset interval or Custom | Evaluates selected cadence type on the client to toggle conditional input visibility | Displays Number of Cycles and Unlimited Cycles fields for preset frequencies, or expands Custom interval fields when Custom is picked |
| Scheduled Daily Cron Execution | Server daily cron job invokes the recurring invoice/bill processor | Scans active templates across enabled companies where next-run date matches today and remaining cycles > 0 (or unlimited) | Clones line items, totals, and party metadata into new Sales Invoice or Purchase Invoice records and decrements remaining cycles |
| Schedule Completion | Generated cycle count reaches the configured Number of Cycles | Marks the recurring schedule completed so subsequent cron runs skip it | Halts further automated invoice/bill generation while preserving full history of generated documents |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Recurring Invoice/Bill Add-On automates the process of creating recurring sales and purchase invoices. After enabling the feature in both the Admin and Company panels and setting up a cron job to run daily, you can configure invoices to be automatically generated at custom intervals (e.g., daily, weekly, monthly). You can also set whether the recurrence lasts for a specified number of cycles or continues indefinitely, streamlining invoicing and reducing the need for repetitive administrative tasks.

### How to Install the Add-On?

To Set Up the Recurring Invoice/Bill Add-On, you can follow this link: Setup Add-On.

### How To Use The Recurring Invoice/Bill Add-On?


#### Settings Management


##### Admin Panel Settings

- Access the Settings Page, navigate to the Recurring Sales & Purchase Invoice Settings section in your admin panel. The page heading will display “Recurring Sales & Purchase Invoice Settings”.
- Locate the toggle switch labeled “Enable Recurring Sales & Purchase Invoices” on the left side of the page. The description beneath it states, “Allow automatic generation of recurring sales and purchase invoices globally.” Click the toggle to turn it ON.
- This is the most critical technical step. Under the “Recurring Sales Invoice & Purchase Invoice Cronjob Instruction” section, you’ll find detailed instructions. If you would like to create automatically Recurring Sales invoices and purchase invoices, you need to set a cron job that runs every day.
- After enabling the toggle and ensuring the cron job setup is underway, click the “Save Changes” button located in the top right corner of the page. This action will save your configuration and activate the recurring functionality.
- Once saved, the system will be ready to automatically generate recurring invoices. The cron job will run daily at midnight, checking for any sales invoices or purchase invoices that need to be duplicated based on the intervals you’ve set.

- **UI Screenshot:** `recurring-invoice-bill-dash1.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash1.webp))

##### Company Panel Settings

- Go to the company panel settings and find the section for recurring invoices and purchases. You’ll get to see the Recurring sales & purchase invoice settings section.
- Click the toggle switch to “Enable Recurring Sales & Purchase Invoice” on the right side.
- Once the cron job is properly configured according to the provided instructions, click “Save Changes” to apply the settings and activate the recurring functionality across your entire system.
- Before using this feature, contact your Super Admin to configure the required cron job. This technical setup is essential for automatic invoice creation to work properly.

- **UI Screenshot:** `recurring-invoice-bill-dash2.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash2.webp))

#### Invoice and Purchase Creation


##### Recurring Sales Invoice

- Access the Recurring Sales Invoice Section, create or edit a sales invoice, and locate the section titled “Recurring Sales Invoice?” This section allows you to configure automatic duplication of the invoice at specified intervals.
- To set the recurring frequency for your invoice, click on the “Recurring Frequency” from the dropdown menu. By default, it shows “No,” meaning the invoice won’t recur.
- You can select from options including No, Every 1 Day, Every 2 Days, Every 3 Days, Every 4 Days, Every 1 Week, Every 2 Weeks, Every 3 Weeks, Every 4 Weeks, Every 1 Month, Every 2 Months, Every 3 Months, Every 4 Months, and Custom to set your own frequency.
- When you select “Custom” from the Recurring Frequency dropdown, additional fields become available to provide more flexibility in setting your recurrence. The “Recurring Frequency” field will display “Custom” once selected.
- You can then specify the “Number of Cycles,” which determines how many times the recurrence will repeat. If you want the recurrence to be indefinite, you can toggle the “Unlimited Cycles” option ON.

- **UI Screenshot:** `recurring-invoice-bill-dash3.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash3.webp))

- Additionally, the “Count” field allows you to enter a numerical value that represents the interval quantity (e.g., 2, 5, etc.). The “Period” dropdown gives you options for the time unit, allowing you to choose whether the recurrence happens every specified number of “Day(s),” “Week(s),” “Month(s)” (the default selection), or “Year(s).” This setup ensures that you can customize your recurrence frequency to fit specific needs.
- For example, if you enter “1” in the Count field and select “Month(s)” in the Period field, the invoice will recur every 1 month. If you enter “3” in Count and select “Week(s),” it will recur every 3 weeks.

- **UI Screenshot:** `recurring-invoice-bill-dash4.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash4.webp))

##### Recurring Purchase Invoice

- Navigate to the purchase invoice to create or edit a purchase invoice, located in the section titled “Recurring Purchase Invoice?” This section allows you to configure automatic duplication of the invoice at specified intervals.
- To set the recurring frequency for an invoice, click on the “Recurring Frequency” from the dropdown menu. By default, it shows “No,” meaning the invoice will not recur.
- The available options include No, Every 1 Day, Every 2 Days, Every 3 Days, Every 4 Days, Every 1 Week, Every 2 Weeks, Every 3 Weeks, Every 4 Weeks, Every 1 Month, Every 2 Months, Every 3 Months, Every 4 Months, and Custom You can also choose the “Custom” option to create your own frequency.
- When you select any frequency other than “No” or “Custom,” two additional fields will appear. You can enter how many times you want the invoice to recur in the “Number of Cycles” field. For example, if you choose “Every 1 Day” and enter “1,” the invoice will generate once daily.
- If you want the invoice to continue recurring indefinitely, toggle the switch ON. This will deactivate the “Number of Cycles” field, and the invoice will keep generating until you manually disable the recurrence.

- **UI Screenshot:** `recurring-invoice-bill-dash5.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash5.webp))

- If you select “Custom” from the Recurring Frequency dropdown, you’ll see fields to customize the recurrence. You can set the number of cycles, toggle “Unlimited Cycles” for indefinite recurrence, and choose the interval quantity and time unit from the dropdown(days, weeks, months, or years).
- For example, if you enter “1” in the Count field and select “Month(s)” in the Period field, the invoice will recur every 1 month. If you enter “2” in Count and select “Week(s),” it will recur every 2 weeks.

- **UI Screenshot:** `recurring-invoice-bill-dash6.webp` — recurring invoice bills ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 9 product screenshots and 6 documentation images, this add-on is lightweight and non-intrusive—adding two dedicated toggle/cron-instruction settings screens (Admin and Company panels) and injecting compact progressive-disclosure recurrence panels directly into existing Sales Invoice and Purchase Invoice forms rather than creating a separate top-level sidebar app.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Admin Panel Settings | `recurring-invoice-bill-dash1.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash1.webp) |
| 2 | Company Panel Settings | `recurring-invoice-bill-dash2.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash2.webp) |
| 3 | Recurring Sales Invoice | `recurring-invoice-bill-dash3.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash3.webp) |
| 4 | Recurring Sales Invoice | `recurring-invoice-bill-dash4.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash4.webp) |
| 5 | Recurring Purchase Invoice | `recurring-invoice-bill-dash5.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash5.webp) |
| 6 | Recurring Purchase Invoice | `recurring-invoice-bill-dash6.webp` | recurring invoice bills | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/recurring-invoice-bill-dash/recurring-invoice-bill-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 April 2024 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.8** (April 3rd 2024) [Added]: Add-on : Recurring Invoice/Bill Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Idempotent Queue Scheduler with Execution Logs and Retry Dead-Lettering

Replace reliance on a raw single-shot daily server cron script with an idempotent job scheduler (keyed by template_id + cycle_number) and a dedicated Recurring Schedule Monitoring UI showing last run, next run date, failure reasons, and safe manual retry.

### 6.2 [Workflow & Automation] Auto-Send, Auto-Charge, and Pre-Generation Approval Controls

Let tenants choose per recurring profile whether generated invoices save as Draft for review, auto-finalize and email the customer PDF, or trigger automatic tokenized payment capture via Stripe/ACH with dunning retries.

### 6.3 [UX & UI] Dedicated Recurring Profiles Hub with Pause, Skip, and Proration

Provide a dedicated Recurring Templates list page displaying active subscriptions, projected monthly recurring revenue (MRR) / committed vendor spend, and one-click Pause, Resume, Skip Next Cycle, or mid-cycle price escalation actions.

### 6.4 [Security & Compliance] Per-Tenant Tax Rate Recalculation and Audit Trail on Auto-Spawns

Revalidate active tax rates, customer credit status, and sequential fiscal invoice numbering at generation time rather than blindly cloning stale template fields, logging system-generated vs user-edited provenance.

### 6.5 [Master HRMS Integration] Recurring Contractor Retainers and Benefits Vendor Bill Sync

Link recurring purchase bills to Master HRMS external contractor agreements, SaaS seat licenses, and health/insurance vendor invoices so employee headcount changes automatically suggest updated recurring bill quantities.
