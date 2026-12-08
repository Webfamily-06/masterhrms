# Find Google Leads — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Find Google Leads |
| **Full Marketplace Title** | Find Google Leads – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Maps Lead Generation for Local Business Prospecting |
| **Slug / Product ID** | `find-google-leads-dash-saas-add-on` (WP ID: `10815`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #99 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 49 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 March 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/find-google-leads-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/find-google-leads-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FindGoogleLeads |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 418 Words |

---

## 2. Core Add-On Function

The Find Google Leads Add-On integrates Google Places/Maps search capabilities directly into WorkDo Dash SaaS's CRM module, allowing local B2B sales teams to discover geographic business prospects by keyword, address, and radius without manual web scraping. It persists reusable search batches and provides one-click conversion of promising business listings directly into configured CRM pipelines and stages.

### Primary Roles & Actors
- **Sales Development Representative (SDR)**
- **Local Business Development Manager**
- **CRM Administrator**
- **Marketing Prospecting Specialist**

### Key Functional Capabilities
- Strict CRM Add-On integration configuring Google Cloud API Key, search Radius, default target CRM Pipeline, and target Lead Stage inside Settings
- Saved geographic prospecting searches defined by Title, target business Keyword, and Address location
- Centralized Google Leads dashboard storing historical search batches with View and Delete management actions
- Detailed business listing drill-down displaying fetched contact and business metadata for each saved search
- One-click Convert action transforming a Google prospect into a CRM Lead via an editable modal (Subject, auto-fetched Username, Email, Phone, Website, Follow-up Date) routed straight into the configured CRM Pipeline

### Cross-Module Ecosystem Touchpoints
`CRM` · `Lead`

---

## 3. High-Level Add-On Flow

Prerequisite setup requires enabling the CRM Add-On first. Administrators generate an API Key via Google Cloud Console, then open Settings -> Find Google Leads to configure the API Key, default Search Radius, default CRM Pipeline, and target Stage. Sales reps navigate to Find Google Leads in the left sidebar and click the Search button to run a new local search by entering a Search Title, business Keyword, and Address. Results persist as saved search batches on the dashboard; reps click View on any search to inspect discovered local businesses, delete irrelevant hits, or click Convert on qualified targets. The Convert form pre-fills available fields (editable Username alongside Subject, Email, Phone, Website, and Follow-up Date) and, on Save, inserts the prospect directly into the configured WorkDo CRM pipeline.

```mermaid
flowchart TD
  A["Enable CRM and Save Google API Key, Radius and Pipeline"] --> B["Run New Search with Title, Keyword and Address"]
  B --> C["Query Google Places API and Save Search Batch"]
  C --> D["Open Saved Search View to Review Business Listings"]
  D --> E{"Lead Qualification"}
  E -->|"Irrelevant"| F["Delete Listing from Batch"]
  E -->|"Qualified"| G["Click Convert, Edit Details and Set Follow-Up Date"]
  G --> H["Auto-Insert Lead into Target CRM Pipeline"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Google API & Pipeline Configuration | Admin enters Google API Key, Radius, Pipeline, and Stage in Settings and saves | Stores Google Places API credentials and binds default CRM destination pipeline/stage for future lead conversions | Activates the Find Google Leads sidebar module ready for geographic search queries |
| Geographic Prospect Search | SDR clicks Search and submits Title, Keyword, and Address | Geocodes Address, invokes Google Places API within configured Radius for Keyword, and saves the search batch | Adds the saved search to the Find Google Leads dashboard listing with View and Delete actions |
| Batch Drill-Down Inspection | Rep clicks View on a saved search batch | Loads stored Google business records associated with that search ID | Displays business details alongside per-row Convert and Delete buttons |
| CRM Lead Conversion | Rep clicks Convert on a Google lead, edits Subject/Username/Email/Phone/Website/Follow-up Date, and saves | Validates lead inputs and creates a CRM Lead assigned to the configured Pipeline and Stage | Automatically adds the prospect to the CRM pipeline and schedules its follow-up date |


---

## 5. Changelog & Version History

- **Published:** 19 March 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Find Google Leads Add-on : Find Google Leads Updated |
| `v3.8` | April 3rd 2024 | Added | Add-on : Find Google Leads Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Deduplication Against Existing CRM Leads and Bulk Multi-Select Conversion**
   Cross-check fetched Google Place IDs, phone numbers, and domains against existing CRM Leads/Accounts to flag duplicates visually, and add checkbox bulk Convert to CRM with round-robin SDR assignment.

2. **[Architecture & API] Google Places API (New) Migration, Pagination, and Quota Cost Guardrails**
   Migrate to Google Places API (New) with field-mask minimization (`places.displayName`, `places.nationalPhoneNumber`, `places.websiteUri`), paginated next-page fetching beyond the 20-result cap, and monthly tenant API call budget caps.

3. **[UX & UI] Interactive Map Pin View with Rating/Review-Count Qualification Filters**
   Render fetched local businesses on an interactive map alongside filters for Google Star Rating, review count, business operational status, and website presence so reps rapidly spot high-value prospects.

4. **[Security & Compliance] API Key Server-Side Restriction and Cold-Outreach Compliance Tagging**
   Encrypt stored Google API keys, guide admins on IP/API restriction, and tag converted leads with Google Public Listing source provenance plus regional opt-out/DNC checks before cold outreach.

5. **[Master HRMS Integration] Field Sales Territory Staffing and SDR Prospecting Activity Metrics**
   Link saved geographic search radii and converted lead volumes to Master HRMS SDR performance scorecards and regional territory capacity planning.
