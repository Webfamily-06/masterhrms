# Recurring Invoice/Bill — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Recurring Invoice/Bill |
| **Full Marketplace Title** | Recurring Invoice/Bill – Dash SaaS Add-On |
| **SEO Positioning Headline** | Recurring Invoice and Bill Software for Subscription Billing |
| **Slug / Product ID** | `recurring-invoice-bill-dash-saas-add-on` (WP ID: `11523`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #32 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 138 sales · 4.8/5 (13 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 April 2024 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/recurring-invoice-bill-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/recurring-invoice-bills-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RecurringInvoiceBill |
| **Captured Media Assets** | 9 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 968 Words |

---

## 2. Core Add-On Function

The Recurring Invoice/Bill Add-On automates repetitive accounts receivable and accounts payable billing cycles in WorkDo Dash SaaS by cloning configured sales invoices and purchase bills on scheduled cadences. Through dual-tier Super Admin and Company governance backed by a daily server cron job, it eliminates manual monthly re-keying for retainers, subscriptions, rent, and recurring supplier contracts.

### Primary Roles & Actors
- **Super Admin / Platform DevOps Engineer**
- **Company Administrator**
- **Accounts Receivable Billing Clerk**
- **Accounts Payable Specialist**

### Key Functional Capabilities
- Dual-panel administrative control requiring feature activation in both the SaaS Admin Panel and tenant Company Panel
- Guided daily server cron job instruction panel enabling automated background execution across sales and purchase schedules
- Inline recurrence configuration embedded directly inside standard Sales Invoice and Purchase Invoice creation and edit screens
- Rich preset recurrence cadences (Every 1–4 Days, Every 1–4 Weeks, Every 1+ Months) plus Custom interval fields
- Flexible termination controls allowing either a fixed Number of Cycles count or an Unlimited Cycles toggle for ongoing subscriptions
- Seamless preservation of line items, tax rates, customers, and vendors on each automatically generated billing cycle

### Cross-Module Ecosystem Touchpoints
`Sales` · `Invoice` · `Bill` · `Super Admin`

---

## 3. High-Level Add-On Flow

Deployment requires a two-level enablement sequence: first, the Super Admin opens Admin Panel Settings to toggle on Enable Recurring Sales & Purchase Invoices, configures the documented daily server cron job, and saves changes; second, each tenant Company Admin enables the corresponding Company Panel toggle (confirming with the Super Admin that the cron job is active). Once activated, finance staff open any standard Sales Invoice or Purchase Invoice create/edit form and configure the embedded Recurring Sales Invoice? or Recurring Purchase Invoice? section—choosing a preset frequency (daily, weekly, monthly) or Custom cadence, and specifying either a finite Number of Cycles or toggling Unlimited Cycles. Each day, the scheduled cron job evaluates due schedules, automatically spawns new child sales invoices or vendor purchase bills until cycle limits expire, and feeds them into standard receivables/payables ledgers.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dual-Panel Governance Check | Super Admin and Company Admin toggle Enable Recurring Sales & Purchase Invoices and click Save Changes | Persists platform-wide and tenant-scoped feature flags gating recurrence UI fields | Reveals the Recurring Sales Invoice? and Recurring Purchase Invoice? configuration panels inside invoice and purchase forms |
| Dynamic Recurrence Form Expansion | User changes Recurring Frequency dropdown from No to a preset interval or Custom | Evaluates selected cadence type on the client to toggle conditional input visibility | Displays Number of Cycles and Unlimited Cycles fields for preset frequencies, or expands Custom interval fields when Custom is picked |
| Scheduled Daily Cron Execution | Server daily cron job invokes the recurring invoice/bill processor | Scans active templates across enabled companies where next-run date matches today and remaining cycles > 0 (or unlimited) | Clones line items, totals, and party metadata into new Sales Invoice or Purchase Invoice records and decrements remaining cycles |
| Schedule Completion | Generated cycle count reaches the configured Number of Cycles | Marks the recurring schedule completed so subsequent cron runs skip it | Halts further automated invoice/bill generation while preserving full history of generated documents |


---

## 5. Changelog & Version History

- **Published:** 04 April 2024 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.8` | April 3rd 2024 | Added | Add-on : Recurring Invoice/Bill Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Idempotent Queue Scheduler with Execution Logs and Retry Dead-Lettering**
   Replace reliance on a raw single-shot daily server cron script with an idempotent job scheduler (keyed by template_id + cycle_number) and a dedicated Recurring Schedule Monitoring UI showing last run, next run date, failure reasons, and safe manual retry.

2. **[Workflow & Automation] Auto-Send, Auto-Charge, and Pre-Generation Approval Controls**
   Let tenants choose per recurring profile whether generated invoices save as Draft for review, auto-finalize and email the customer PDF, or trigger automatic tokenized payment capture via Stripe/ACH with dunning retries.

3. **[UX & UI] Dedicated Recurring Profiles Hub with Pause, Skip, and Proration**
   Provide a dedicated Recurring Templates list page displaying active subscriptions, projected monthly recurring revenue (MRR) / committed vendor spend, and one-click Pause, Resume, Skip Next Cycle, or mid-cycle price escalation actions.

4. **[Security & Compliance] Per-Tenant Tax Rate Recalculation and Audit Trail on Auto-Spawns**
   Revalidate active tax rates, customer credit status, and sequential fiscal invoice numbering at generation time rather than blindly cloning stale template fields, logging system-generated vs user-edited provenance.

5. **[Master HRMS Integration] Recurring Contractor Retainers and Benefits Vendor Bill Sync**
   Link recurring purchase bills to Master HRMS external contractor agreements, SaaS seat licenses, and health/insurance vendor invoices so employee headcount changes automatically suggest updated recurring bill quantities.
