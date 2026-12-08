# Find Google Leads — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/find-google-leads-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Find Google Leads – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to find and manage Google leads in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/find-google-leads-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FindGoogleLeads |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 418 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | CRM, Lead |
| **Detected UI Actions** | View, Search, Convert, Delete |

---

## 2. End-to-End Functional Flow Explanation

Prerequisite setup requires enabling the CRM Add-On first. Administrators generate an API Key via Google Cloud Console, then open Settings -> Find Google Leads to configure the API Key, default Search Radius, default CRM Pipeline, and target Stage. Sales reps navigate to Find Google Leads in the left sidebar and click the Search button to run a new local search by entering a Search Title, business Keyword, and Address. Results persist as saved search batches on the dashboard; reps click View on any search to inspect discovered local businesses, delete irrelevant hits, or click Convert on qualified targets. The Convert form pre-fills available fields (editable Username alongside Subject, Email, Phone, Website, and Follow-up Date) and, on Save, inserts the prospect directly into the configured WorkDo CRM pipeline.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Google API & Pipeline Configuration | Admin enters Google API Key, Radius, Pipeline, and Stage in Settings and saves | Stores Google Places API credentials and binds default CRM destination pipeline/stage for future lead conversions | Activates the Find Google Leads sidebar module ready for geographic search queries |
| Geographic Prospect Search | SDR clicks Search and submits Title, Keyword, and Address | Geocodes Address, invokes Google Places API within configured Radius for Keyword, and saves the search batch | Adds the saved search to the Find Google Leads dashboard listing with View and Delete actions |
| Batch Drill-Down Inspection | Rep clicks View on a saved search batch | Loads stored Google business records associated with that search ID | Displays business details alongside per-row Convert and Delete buttons |
| CRM Lead Conversion | Rep clicks Convert on a Google lead, edits Subject/Username/Email/Phone/Website/Follow-up Date, and saves | Validates lead inputs and creates a CRM Lead assigned to the configured Pipeline and Stage | Automatically adds the prospect to the CRM pipeline and schedules its follow-up date |


### Documented Data Table Schemas
- **Columns:** each lead, you will see two key options:


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Find Google Leads Add-On Integration revolutionizes lead management by providing essential input fields like API key, search radius, pipeline selection, and stage customization. This feature streamlines the process, eliminating manual data entry and simplifying the identification and tracking of potential customers. With seamless integration, users can effortlessly manage leads, ensuring prompt identification within their target area. It enables easy pipeline selection and customization of lead stages, facilitating efficient lead progression and management from initial contact to conversion.

### How To Install The Add-On?

To install the Find Google Leads Add-On you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the CRM Add-On, so you need to activate it first to access all Find Google Leads features.

### How To Use The Find Google Leads Add-On?

- After purchasing and enabling the Find Google Leads Add-On, navigate to the Settings page to begin configuration.
- In the settings, search for the “Find Google Leads” section where you’ll need to enter essential API credentials like API Key, Radius, Pipeline and Stages.
- If you’re unsure how to generate these credentials, a helpful link or guide will be provided in the interface.
- To generate the API Credentials you can follow this link Google Cloud Console

- **UI Screenshot:** `find-google-leads-dash1.webp` — find google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash1.webp))

#### Accessing the Add-On from Sidebar

- Once configuration is complete, locate Find Google Leads in the left-hand sidebar of the platform.
- This will open the dedicated page where you’ll see a dashboard listing previously fetched or saved leads pulled directly from Google.
- All saved searches can be easily managed, viewed or deleted anytime using the Action column.
- Clicking on View will show a detailed list of leads associated with that particular search, including contact and business information.

- **UI Screenshot:** `find-google-leads-dash2.webp` — find google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash2.webp))

#### Adding New Google Lead Searches

- Use the Search button at the top of the page to create new lead searches.
- You’ll need to enter the Title of the search, Keyword to specify the type of lead or business you’re targeting, and Address to define the location of the search
- After saving, these searches will appear both in your platform interface and in the linked Google Leads page.

- **UI Screenshot:** `find-google-leads-dash3.webp` — find google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash3.webp))

#### Converting Google Leads into CRM Leads

- In the Action column for each lead, you will see two key options:
  - Convert – This opens a form where you can convert a Google lead into a CRM Lead. Fill in: Subject, Username (auto-fetched, editable), Email, Phone, Website, Follow-up Date
  - Once saved, the lead is added to your CRM pipeline automatically.
  - Delete – This removes unwanted or irrelevant leads from your system.

- **UI Screenshot:** `find-google-leads-dash4.webp` — find google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product images and 4 documentation screenshots, Find Google Leads uses a clean, task-focused layout: a 4-field Settings panel (with a guided Google Cloud Console link), a saved-searches master table topped with a Search modal trigger, a nested business results table, and a compact Convert-to-CRM pop-up form, recently enhanced for responsive and RTL layouts in v8.4.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Find Google Leads Add-On? | `find-google-leads-dash1.webp` | find google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash1.webp) |
| 2 | Accessing the Add-On from Sidebar | `find-google-leads-dash2.webp` | find google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash2.webp) |
| 3 | Adding New Google Lead Searches | `find-google-leads-dash3.webp` | find google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash3.webp) |
| 4 | Converting Google Leads into CRM Leads | `find-google-leads-dash4.webp` | find google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/find-google-leads-dash/find-google-leads-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 March 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Find Google Leads Add-on : Find Google Leads Updated
- **v3.8** (April 3rd 2024) [Added]: Add-on : Find Google Leads Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Deduplication Against Existing CRM Leads and Bulk Multi-Select Conversion

Cross-check fetched Google Place IDs, phone numbers, and domains against existing CRM Leads/Accounts to flag duplicates visually, and add checkbox bulk Convert to CRM with round-robin SDR assignment.

### 6.2 [Architecture & API] Google Places API (New) Migration, Pagination, and Quota Cost Guardrails

Migrate to Google Places API (New) with field-mask minimization (`places.displayName`, `places.nationalPhoneNumber`, `places.websiteUri`), paginated next-page fetching beyond the 20-result cap, and monthly tenant API call budget caps.

### 6.3 [UX & UI] Interactive Map Pin View with Rating/Review-Count Qualification Filters

Render fetched local businesses on an interactive map alongside filters for Google Star Rating, review count, business operational status, and website presence so reps rapidly spot high-value prospects.

### 6.4 [Security & Compliance] API Key Server-Side Restriction and Cold-Outreach Compliance Tagging

Encrypt stored Google API keys, guide admins on IP/API restriction, and tag converted leads with Google Public Listing source provenance plus regional opt-out/DNC checks before cold outreach.

### 6.5 [Master HRMS Integration] Field Sales Territory Staffing and SDR Prospecting Activity Metrics

Link saved geographic search radii and converted lead volumes to Master HRMS SDR performance scorecards and regional territory capacity planning.
