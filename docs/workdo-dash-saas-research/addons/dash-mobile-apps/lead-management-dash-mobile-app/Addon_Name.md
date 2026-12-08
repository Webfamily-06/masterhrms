# Lead Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Lead Management |
| **Full Marketplace Title** | Lead Management – Dash Mobile App |
| **SEO Positioning Headline** | Sales Pipeline and B2B Lead Management Mobile Application |
| **Slug / Product ID** | `lead-management-dash-mobile-app` (WP ID: `12744`) |
| **Primary Category** | Dash Mobile Apps (`dash-mobile-apps`) |
| **All Categories** | Dash Mobile Apps |
| **Catalog Popularity Rank** | #104 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 45 sales · 4.6/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 May 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/lead-management-dash-mobile-app/ |
| **Official Documentation** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/lead-management-app-dash/lead-management-app-dash.apk |
| **Captured Media Assets** | 8 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 952 Words |

---

## 2. Core Add-On Function

Provides a dedicated Flutter B2B lead-capture and pipeline-nurturing mobile companion ('LeadsGo') for WorkDo Dash SaaS's CRM Lead module, focused exclusively on top-of-funnel prospect velocity. It combines a visual leads-by-stage bar graph dashboard and recent-leads feed with stage-filtered lead management, comprehensive prospect profiles (email, phone, stage, follow-up date), per-lead follow-up task management, and chronological call/email/meeting/note activity timelines.

### Primary Roles & Actors
- **Business Development Representative (BDR / SDR)**
- **Field Lead Qualifier / Sales Rep**
- **CRM / Sales Pipeline Manager**
- **Mobile Build & Deployment Engineer (Flutter)**

### Key Functional Capabilities
- Real-time LeadsGo Mobile Dashboard displaying total Users, total Leads, an interactive Leads-by-Stage bar graph for bottleneck identification, and a Recently Created Leads quick-action list
- Dedicated Lead Management directory supporting creating, updating, tracking, and filtering leads by Pipeline Stage to focus rep effort on hot or neglected subsets
- Rich Lead Profile screen centralizing prospect email, phone number, current stage, scheduled follow-up date, creation timestamp, notes, and files
- Embedded Per-Lead Task Management enabling reps to create, assign, and track follow-up action items tied directly to individual prospects
- Chronological Lead Activity Tracking consolidating every call, email, meeting, and note interaction associated with a lead inside a single audit timeline

### Cross-Module Ecosystem Touchpoints
`Project` · `Assets`

---

## 3. High-Level Add-On Flow

Engineers first brand and compile the LeadsGo Flutter project following the shared Flutter setup guide (installing Flutter SDK, updating Android/iOS app icons, display names, package/bundle IDs, pointing `baseUrl` in `lib/utils/base_api/` to the WorkDo Dash SaaS backend, and building mobile packages). Upon signing in, BDRs land on the Dashboard to inspect total leads, total users, the Leads-by-Stage bar graph, and newly arrived leads. Switching to the Lead Management screen lets reps create new prospects (e.g., from trade shows or field visits), update lead info, and filter lists by Stage. Opening any prospect loads the Lead Profile displaying email, phone, stage, follow-up date, and creation date, from which reps create and assign follow-up Tasks and review or log chronological Activities (calls, emails, meetings, notes)—keeping the web CRM Lead pipeline synchronized continuously.

```mermaid
flowchart TD
  A["Build Branded LeadsGo Flutter App Linked to Tenant baseUrl"] --> B["BDR Logs In & Views KPI Counts + Leads-by-Stage Bar Graph"]
  B --> C["Browse Recently Created Leads or Filter All Leads by Stage"]
  C --> D["Create New Lead or Open Detailed Lead Profile"]
  D --> E["Inspect Email, Phone, Stage & Follow-Up Date"]
  E --> F["Create, Assign & Complete Lead-Specific Follow-Up Tasks"]
  E --> G["Log & Review Chronological Calls, Emails, Meetings & Notes"]
  F --> H["Advance Pipeline Stage & Sync Live with Web CRM Module"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Pipeline Stage Bar Graph Load | BDR opens the LeadsGo mobile dashboard | Fetches aggregate user count, total lead count, counts grouped by CRM lead stage, and latest created leads from backend API | Renders top KPI cards, a Leads-by-Stage bar chart highlighting pipeline bottlenecks, and a tap-to-open Recently Created Leads list |
| Stage-Based Lead Filtering & Creation | Rep selects a specific Stage filter chip/dropdown or submits the Create Lead form | Queries CRM leads filtered by `stage_id` or inserts a new lead record assigned to the active pipeline | Updates the scrollable lead list immediately to display matching stage prospects or appends the newly captured lead |
| Lead Profile & Follow-Up Task Binding | Rep opens a Lead Profile and creates/assigns a follow-up Task with due date | Persists a task linked to `lead_id` and assigned user ID in the CRM backend | Appends the task inside the Lead Profile's Task tab and makes it visible across web CRM and mobile task lists |
| Activity Timeline Logging | Rep records a call, email, meeting, or note against an active lead | Appends a timestamped activity entry linked to the lead and actor user | Updates the Lead Profile Activity stream chronologically so managers and teammates see complete engagement history |


---

## 5. Changelog & Version History

- **Published:** 06 May 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Improvements in Lead Management Mobile App : Lead Management Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add One-Tap Lead-to-Deal Conversion, Business Card OCR & Push Follow-Up Alarms**
   Reps can track follow-up dates and activities on mobile, yet lack camera-based business card / QR scanning for instant trade-show lead creation, local/push reminders when a lead's `follow-up date` arrives, and a one-tap 'Convert Lead to Deal' button matching the web CRM API.

2. **[Architecture & API] Merge Lead Management (LeadsGo) and Sales Mobile Apps Into One Unified Mobile CRM**
   Splitting B2B Lead nurturing (`lead-management-dash-mobile-app`) from Accounts/Opportunities/Quotes/Orders (`sales-dash-mobile-app`) forces sales reps to buy, brand, compile, and switch between two $39 apps to work a single prospect from Lead to Closed-Won Order. Consolidate both into a single CRM/Sales module inside a unified platform mobile app.

3. **[UX & UI] Enable Swipe-to-Call/WhatsApp with Automatic Call-Outcome Logging Prompt**
   Speed up BDR call blitzes by adding swipe-right quick actions on Lead list cards (Call, WhatsApp, Email) that automatically trigger a 2-tap 'Log Call Outcome & Next Follow-Up Date' sheet upon returning to the app.

4. **[Master HRMS Integration] Adapt Pipeline, Stage-Bar-Chart & Activity-Timeline Pattern for Mobile Candidate Sourcing & Recruiting**
   The LeadsGo mobile UX (Stage Bar Graph -> Filtered List -> Rich Profile with Follow-Up Date -> Tasks -> Call/Email/Interview Activity Timeline) maps 1:1 onto Recruitment Candidate Pipelining. In Master HRMS, repurpose this exact mobile UX architecture so Recruiters and Hiring Managers can triage applicants, log screening calls, and advance interview stages from their phones.
