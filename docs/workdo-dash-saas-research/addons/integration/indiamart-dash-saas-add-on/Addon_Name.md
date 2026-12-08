# Indiamart — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Indiamart |
| **Full Marketplace Title** | Indiamart – Dash SaaS Add-On |
| **SEO Positioning Headline** | IndiaMART Lead Integration for B2B Enquiry Capture |
| **Slug / Product ID** | `indiamart-dash-saas-add-on` (WP ID: `9099`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #241 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 9 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 January 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/indiamart-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/indiamart-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Indiamart |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 552 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS CRM directly to IndiaMART's B2B directory CRM Pull API so Indian manufacturers, wholesalers, and B2B distributors can automatically ingest buyer inquiries, prevent duplicate entries, and convert inquiries into qualified CRM leads with pre-configured pipelines, stages, owners, and scheduled follow-ups. Priced at $49 (9 sales), it eliminates manual copy-pasting from the IndiaMART seller portal and accelerates lead response velocity.

### Primary Roles & Actors
- **Sales Operations / CRM Admin**
- **Inside Sales / B2B Telecalling Representative**
- **Sales Manager**

### Key Functional Capabilities
- System Settings > Indiamart Settings setup binding the IndiaMART generated CRM Key to dynamic dependent CRM Pipeline and Lead Stage dropdowns
- Authenticated real-time IndiaMART CRM API inquiry retrieval with JSON response validation and error logging
- Searchable Indiamart Management inquiry inbox displaying Subject, Name, Email, and Phone columns
- One-click Convert to Lead modal pre-filled with buyer inquiry fields where sales reps assign an owner and set a follow-up date
- Built-in connection tracking to prevent converting the same IndiaMART inquiry into duplicate CRM leads

### Cross-Module Ecosystem Touchpoints
`CRM` · `Sales` · `Workflow` · `Lead`

---

## 3. High-Level Add-On Flow

Setup begins inside Settings > Indiamart Settings, where the CRM administrator enters the IndiaMART CRM Key generated from their IndiaMART Seller account. Dependent dropdowns dynamically fetch all pipelines from the WorkDo CRM Add-On and subsequently load the matching Lead Stages for the chosen pipeline. Once saved, sales reps open the Indiamart Management page, which fetches live buyer inquiries via the authenticated IndiaMART API and renders them in a searchable table (Subject, Name, Email, Phone). To qualify an inquiry, a rep clicks Convert to Lead, reviews the pre-populated buyer details in the modal, selects a responsible Assignee and Follow-Up Date, and submits—creating a tracked CRM Lead placed automatically into the configured Pipeline and Stage while marking the inquiry connected so it cannot be duplicated.

```mermaid
flowchart TD
  A["Configure IndiaMART CRM Key in System Settings"] --> B["Select Target CRM Pipeline and Dependent Lead Stage"]
  B --> C["Fetch Real-Time Buyer Inquiries via IndiaMART API"]
  C --> D["Inspect and Search Inquiries Table Subject Name Email Phone"]
  D --> E["Click Convert to Lead on Qualified Inquiry"]
  E --> F["Assign Sales Owner and Schedule Follow-Up Date in Modal"]
  F --> G["Insert CRM Lead and Mark Connection to Prevent Duplicates"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dependent CRM Settings Binding | Admin enters IndiaMART CRM Key and selects a CRM Pipeline in Settings > Indiamart Settings | Validates presence of CRM key and dynamically queries the CRM module to populate the dependent Lead Stages dropdown for that pipeline | Saves the integration mapping and flags missing or malformed configuration values with clear validation error messages |
| IndiaMART Inquiry Pull | Sales rep opens the Indiamart Management page | Calls IndiaMART CRM Pull API with the stored CRM key, validates the returned JSON payload, and logs API or malformed-response failures | Displays retrieved buyer inquiries in a searchable list table with Subject, Name, Email, and Phone columns |
| Inquiry Filtering & Lookup | Sales rep types a product keyword, buyer name, phone, or email in the Search bar | Filters the inquiry result set against displayed inquiry attributes | Immediately narrows the inquiry list to matching B2B buyer requests |
| Modal Lead Conversion | Rep clicks Convert to Lead on an inquiry row, picks an Assignee and Follow-Up Date, and submits | Checks duplicate connection tracking table, creates a new WorkDo CRM Lead under the configured Pipeline and Stage, attaches the follow-up task/date, and records the IndiaMART inquiry-to-lead link | Confirms successful conversion, surfaces the new lead inside the CRM module, and prevents duplicate re-conversion of the same inquiry |


### Documented State Transitions
- stage from your CRM Add-On

---

## 5. Changelog & Version History

- **Published:** 27 January 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.4` | January 31st 2024 | Added | Add-on : Indiamart Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Replace On-Demand Page Pulls with Scheduled Cron Polling respecting IndiaMART Rate Limits**
   IndiaMART's CRM Pull API enforces strict rate limits (e.g., max 1 call every 5 minutes and daily call caps) and date-range windows. Pulling live on every page open risks API throttling/lockouts. Implement a background scheduler polling every 5–15 minutes into a local `indiamart_inquiries` staging table using `UNIQUE_QUERY_ID` deduplication.

2. **[Workflow & Automation] Support Auto-Conversion Rules and Round-Robin Territory Assignment**
   Manual inquiry-by-inquiry modal conversion delays first response—critical in IndiaMART where buyers contact multiple suppliers simultaneously. Add optional auto-convert rules with round-robin or geography/product-based sales rep routing and instant WhatsApp/SMS acknowledgement.

3. **[UX & UI] Expose Rich IndiaMART Metadata (Product, City/State, Query Message, Call Type) and Date Filter**
   Expand the inquiry list and detail drawer to display `QUERY_PRODUCT_NAME`, `SENDER_COMPANY`, `SENDER_CITY/STATE`, `QUERY_TYPE` (Direct/BuyLead/Call), and full buyer message text, plus a date-range sync picker.

4. **[Master HRMS Integration] Tie B2B Lead Response SLA and Conversion Metrics to Sales Staff Incentive & Commission Payroll**
   For Indian B2B organizations running Master HRMS alongside CRM, feed IndiaMART lead-to-deal conversion speed and closed-won revenue per assigned employee directly into HRMS sales KPI scorecards and variable commission payroll runs.
