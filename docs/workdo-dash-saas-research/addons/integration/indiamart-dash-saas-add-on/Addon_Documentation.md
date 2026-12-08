# Indiamart — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/indiamart-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | IndiaMART Integration – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to connect IndiaMART leads and inquiries with WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/indiamart-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Indiamart |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 552 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | CRM, Sales, Workflow, Lead |
| **Detected UI Actions** | Filter, Generate, Search, Convert, Create |

---

## 2. End-to-End Functional Flow Explanation

Setup begins inside Settings > Indiamart Settings, where the CRM administrator enters the IndiaMART CRM Key generated from their IndiaMART Seller account. Dependent dropdowns dynamically fetch all pipelines from the WorkDo CRM Add-On and subsequently load the matching Lead Stages for the chosen pipeline. Once saved, sales reps open the Indiamart Management page, which fetches live buyer inquiries via the authenticated IndiaMART API and renders them in a searchable table (Subject, Name, Email, Phone). To qualify an inquiry, a rep clicks Convert to Lead, reviews the pre-populated buyer details in the modal, selects a responsible Assignee and Follow-Up Date, and submits—creating a tracked CRM Lead placed automatically into the configured Pipeline and Stage while marking the inquiry connected so it cannot be duplicated.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure IndiaMART CRM Key in System Settings"] --> B["Select Target CRM Pipeline and Dependent Lead Stage"]
  B --> C["Fetch Real-Time Buyer Inquiries via IndiaMART API"]
  C --> D["Inspect and Search Inquiries Table Subject Name Email Phone"]
  D --> E["Click Convert to Lead on Qualified Inquiry"]
  E --> F["Assign Sales Owner and Schedule Follow-Up Date in Modal"]
  F --> G["Insert CRM Lead and Mark Connection to Prevent Duplicates"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dependent CRM Settings Binding | Admin enters IndiaMART CRM Key and selects a CRM Pipeline in Settings > Indiamart Settings | Validates presence of CRM key and dynamically queries the CRM module to populate the dependent Lead Stages dropdown for that pipeline | Saves the integration mapping and flags missing or malformed configuration values with clear validation error messages |
| IndiaMART Inquiry Pull | Sales rep opens the Indiamart Management page | Calls IndiaMART CRM Pull API with the stored CRM key, validates the returned JSON payload, and logs API or malformed-response failures | Displays retrieved buyer inquiries in a searchable list table with Subject, Name, Email, and Phone columns |
| Inquiry Filtering & Lookup | Sales rep types a product keyword, buyer name, phone, or email in the Search bar | Filters the inquiry result set against displayed inquiry attributes | Immediately narrows the inquiry list to matching B2B buyer requests |
| Modal Lead Conversion | Rep clicks Convert to Lead on an inquiry row, picks an Assignee and Follow-Up Date, and submits | Checks duplicate connection tracking table, creates a new WorkDo CRM Lead under the configured Pipeline and Stage, attaches the follow-up task/date, and records the IndiaMART inquiry-to-lead link | Confirms successful conversion, surfaces the new lead inside the CRM module, and prevents duplicate re-conversion of the same inquiry |



### Documented Lifecycle & Status Transitions
- stage from your CRM Add-On

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Indiamart Integration system is a comprehensive lead management platform that seamlessly connects your CRM with Indiamart’s business directory services through automated data synchronization and lead conversion processes. This system consists of two main components: the System Settings module where you configure your Indiamart CRM integration parameters including API keys and pipeline settings, and the Indiamart Filter module where you can view, filter, and convert Indiamart inquiries into qualified CRM leads. The system requires proper configuration in System Settings before you can effectively manage and convert Indiamart data into your CRM pipeline. Once configured, users can filter Indiamart inquiries by date ranges, export data to CSV format, and convert inquiries into leads with automatic assignee allocation and follow-up scheduling.

### How To Install The Add-On?

To Set Up the Indiamart Add-On, you can follow this link: Setup Add-On.

### How To Use The Indiamart Add-On?


#### System Settings – Indiamart Configuration

- To set up Indiamart integration with your CRM system, navigate to the Settings module and locate the Indiamart Settings section. Click on the Indiamart Settings option to access the configuration form where you will establish the connection between Indiamart and your CRM system.
- Enter your CRM Key in the designated field – this is the generated CRM key that you received from Indiamart for API access. This key is essential for establishing secure communication between your system and Indiamart’s services. Next, use the Select Pipeline dropdown to choose the appropriate pipeline from your CRM Add-On.
- All available pipelines from your CRM system will appear in this dropdown, allowing you to select where Indiamart leads should be placed in your sales process.
- Finally, use the Select Stages dropdown to choose the appropriate lead stage from your CRM Add-On. All lead stages from your CRM system will be displayed in this dropdown, enabling you to specify which stage new Indiamart leads should be assigned when they are converted.
- This configuration is crucial and must be completed before you can use the Indiamart Add-On effectively. The pipeline and stage selections will determine how Indiamart inquiries are organized within your CRM workflow when they are converted to leads.
- To Generate the Credentials you can follow this link: https://seller.indiamart.com/leadmanager/crmapi

- **UI Screenshot:** `indiamart-dash1.webp` — indiamart ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash1.webp))

#### Indiamart Management

- Once your Indiamart settings are properly configured in Settings, you can access the Indiamart Add-On to view and manage inquiries from Indiamart. This Add-On depends on the Settings configuration and will use the pipeline and stage settings you established there.
- The list page displays all Indiamart inquiries with columns showing Subject, Name, Email, and Phone information. You can use the Search to find specific Indiamart inquiry data.
- To convert an Indiamart inquiry into a CRM lead, click the “Convert to Lead” action button for the desired inquiry. This will open a modal window that is automatically populated with the relevant inquiry data from Indiamart.

- **UI Screenshot:** `indiamart-dash2.webp` — indiamart ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash2.webp))

- In this modal, you need to select an assignee who will be responsible for following up on the lead and specify a follow-up date for scheduling future contact. Once you have filled in the required assignee and follow-up date details, click the “Create” button to complete the conversion.
- The system will successfully convert the inquiry into a lead in your CRM using the pipeline and stage settings you configured in Settings, and the new lead data will be displayed in your CRM system.

- **UI Screenshot:** `indiamart-dash3.webp` — indiamart ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 6 product screenshots and 3 documentation images, the add-on comprises a compact 3-field Settings panel (CRM Key, Pipeline dropdown, dependent Stage dropdown) and a focused single-screen Indiamart Management inquiry table (Subject, Name, Email, Phone, Action) paired with a pre-filled Convert to Lead modal. Notice that key B2B IndiaMART fields like Product Name, City/State, Query Time, and Buyer Company Name are not surfaced as dedicated table columns in the documented listing.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings – Indiamart Configuration | `indiamart-dash1.webp` | indiamart | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash1.webp) |
| 2 | Indiamart Management | `indiamart-dash2.webp` | indiamart | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash2.webp) |
| 3 | Indiamart Management | `indiamart-dash3.webp` | indiamart | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/indiamart-dash/indiamart-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 27 January 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.4** (January 31st 2024) [Added]: Add-on : Indiamart Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Replace On-Demand Page Pulls with Scheduled Cron Polling respecting IndiaMART Rate Limits

IndiaMART's CRM Pull API enforces strict rate limits (e.g., max 1 call every 5 minutes and daily call caps) and date-range windows. Pulling live on every page open risks API throttling/lockouts. Implement a background scheduler polling every 5–15 minutes into a local `indiamart_inquiries` staging table using `UNIQUE_QUERY_ID` deduplication.

### 6.2 [Workflow & Automation] Support Auto-Conversion Rules and Round-Robin Territory Assignment

Manual inquiry-by-inquiry modal conversion delays first response—critical in IndiaMART where buyers contact multiple suppliers simultaneously. Add optional auto-convert rules with round-robin or geography/product-based sales rep routing and instant WhatsApp/SMS acknowledgement.

### 6.3 [UX & UI] Expose Rich IndiaMART Metadata (Product, City/State, Query Message, Call Type) and Date Filter

Expand the inquiry list and detail drawer to display `QUERY_PRODUCT_NAME`, `SENDER_COMPANY`, `SENDER_CITY/STATE`, `QUERY_TYPE` (Direct/BuyLead/Call), and full buyer message text, plus a date-range sync picker.

### 6.4 [Master HRMS Integration] Tie B2B Lead Response SLA and Conversion Metrics to Sales Staff Incentive & Commission Payroll

For Indian B2B organizations running Master HRMS alongside CRM, feed IndiaMART lead-to-deal conversion speed and closed-won revenue per assigned employee directly into HRMS sales KPI scorecards and variable commission payroll runs.
