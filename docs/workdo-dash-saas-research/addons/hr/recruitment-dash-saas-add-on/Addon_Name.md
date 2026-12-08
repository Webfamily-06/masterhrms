# Recruitment — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Recruitment |
| **Full Marketplace Title** | Recruitment – Dash SaaS Add-On |
| **SEO Positioning Headline** | Recruitment Management Software for Hiring Pipelines |
| **Slug / Product ID** | `recruitment-dash-saas-add-on` (WP ID: `2922`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #12 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 205 sales · 5/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/recruitment-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/recruitment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Recruitment |
| **Captured Media Assets** | 8 Product Images · 32 Documentation Screenshots |
| **Documentation Depth** | 28 Sections · 4443 Words |

---

## 2. Core Add-On Function

Recruitment serves as WorkDo Dash SaaS's end-to-end Applicant Tracking System (ATS) and pre-boarding orchestration engine, spanning branded career-site publishing, structured candidate screening, multi-round interview coordination, offer lifecycle management, and automated conversion of hired applicants into core HRM employee records. For high-volume or multi-branch organizations, it eliminates spreadsheet hiring pipelines by centralizing custom intake questionnaires, interviewer scorecards, skill assessments, and role-based onboarding checklists in one workspace.

### Primary Roles & Actors
- **HR Manager / Talent Acquisition Lead**
- **Recruiter / Hiring Coordinator**
- **Hiring Manager / Technical Interviewer**
- **External Job Candidate**
- **Onboarding Buddy / IT & Facilities Coordinator**

### Key Functional Capabilities
- Dual dashboards: Company & HR Dashboard (4 KPI cards, Interview Schedule calendar, Candidate Status doughnut chart, Career Page copy-link) and personalized My Recruitment Dashboard with Attention Required pending-feedback alerts.
- Configurable System Setup Hub for Job Types, Candidate Sources, Interview Types, Job Locations (including Remote Work flags), Reusable Onboarding Checklists, and Career Portal CMS (Brand Settings, About Company, Application Tips, What Happens Next).
- Detailed Job Posting engine linked to HRM Branches with experience/salary bands, application deadlines, dynamic Custom Questions (Text, Textarea, Select, Radio, Checkbox), and toggled visibility for personal fields and document uploads (photo, resume, cover letter).
- Multi-round Interview Sequence management with physical/virtual scheduling, multi-interviewer HRM employee assignment, standardized 1-5 competency feedback (Technical Skills, Communication, Cultural Fit, Overall Rating, Recommendation), and gated Candidate Assessments for Hire/Strong Hire candidates.
- Template-based Employment Offer Generator with dynamic placeholders (salary, bonus, equity, benefits, start/expiry dates), approval tracking, email dispatch/PDF download, and one-click conversion of accepted offers into HRM Employees.
- Structured Candidate Onboarding linking hired candidates to role-assigned Checklist Items (Documentation, IT Setup, Training, HR, Facilities) with due-day offsets and an assigned HRM Buddy Employee.

### Cross-Module Ecosystem Touchpoints
`HRM` · `Contract` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Administrators begin in System Setup by configuring Job Types, Candidate Sources, Interview Types, Onboarding Checklists, Job Locations, Custom Questions, and Career Portal branding (Brand Settings, About Company, Application Tips, What Happens Next). Recruiters then create Job Postings mapped to HRM Branches, attach relevant Custom Questions and required document fields, and publish openings to the public career portal. Applicants apply via the career page (or are added manually in Manage Candidate), receiving a unique Tracking ID. Recruiters define sequential Interview Rounds per job, schedule multi-interviewer sessions pulled from HRM Employees, and collect 1-5 structured ratings via Manage Interview Feedback; candidates earning Hire or Strong Hire recommendations unlock Candidate Assessments. Approved finalists receive templated Employment Offers that transition candidates from Interview to Offer and, upon acceptance and conversion, to Hired while provisioning an HRM Employee record and launching Candidate Onboarding with a Checklist and HRM Buddy.

```mermaid
flowchart TD
  A["Configure System Setup, Custom Questions & Portal Branding"] --> B["Publish Job Posting Mapped to HRM Branch"]
  B --> C["Capture Candidate Applications & Tracking IDs"]
  C --> D["Schedule Multi-Round Interviews with HRM Panelists"]
  D --> E{"Interview Feedback: Hire or Strong Hire?"}
  E -->|"Yes"| F["Conduct Candidate Assessment & Generate Approval-Gated Offer"]
  E -->|"No"| G["Update Candidate Status to Rejected"]
  F --> H["Accept Offer, Convert to HRM Employee & Launch Buddy Onboarding"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Job Posting Publication | Recruiter selects 'Use Existing System', binds HRM Branch, attaches Custom Questions, and submits a Job Posting. | Validates salary/experience bounds and deadline, persists posting metadata, and binds selected location and custom question schemas to the public career route. | Job appears in Manage Job Posting table (Code, Title, Type, Location, Branch, Salary Range, Status, Deadline) and publishes live on the branded frontend career portal with location filtering. |
| Candidate Application Intake | Applicant submits the branded career portal form or recruiter clicks Submit in Manage Candidate. | Validates required dynamic custom questions and uploaded files (profile photo, resume, cover letter), generates a unique Tracking ID, and links the chosen Candidate Source. | Candidate record is indexed in Manage Candidate, Company Dashboard KPI counts increment, and the portal displays the configured 'What Happens Next' confirmation steps. |
| Interview Scheduling & Feedback Gating | Recruiter schedules an interview round with multiple HRM interviewers; an interviewer later opens Manage Interview Feedback. | Populates calendar events for selected panelists; filters the feedback Interview dropdown to completed interviews only and records 1-5 competency scores plus hiring Recommendation. | Upcoming slot renders on both Company Dashboard and User Dashboard ('My Interviews'), 'Attention Required' flags pending feedback, and Hire/Strong Hire recommendations unlock the candidate in Manage Candidate Assessment. |
| Offer Dispatch & Lifecycle Transition | HR generates an Employment Offer with salary/bonus/equity/expiry fields and clicks Send Offer Letter. | Renders dynamic placeholders into the offer template, tracks internal approval status, dispatches offer email/PDF, and transitions the candidate record. | Candidate stage moves from 'Interview' to 'Offer', offer row displays Approval Status and Expiration Date, and Download Offer Letter becomes available. |
| Offer Acceptance & HRM Conversion | Recruiter marks offer accepted and triggers one-click Convert to Employee, then initiates Candidate Onboarding. | Transitions candidate status from 'Offer' to 'Hired', provisions a core HRM Employee profile from candidate/offer attributes, and instantiates Checklist Items with due days and Buddy Employee assignment. | Employee appears in HRM directory, Total Onboarded KPI updates, and Manage Candidate Onboarding displays task progress timeline for HR, IT Setup, and Facilities roles. |


### Documented State Transitions
- status from “Interview” to “Offer” stage
- status from “Offer” to “Hired” upon successful conversion

---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Recruitment Add-on : Recruitment Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Recruitment Add-on : Recruitment Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Recruitment Add-on : Recruitment Updated |
| `v6.8` | October 9th 2025 | Updated | Add-on : Recruitment Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : Recruitment Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Recruitment Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Recruitment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Resume Parsing, Deduplication & Stage-Triggered Notifications**
   Add AI/NLP resume parsing on portal upload to auto-fill experience, skills, and contact fields, detect duplicate applicants by email/phone across postings, and trigger automated candidate emails or WhatsApp alerts on every pipeline stage transition instead of manual updates.

2. **[UX & UI] Unified Kanban Applicant Pipeline & Self-Service Interview Slot Booking**
   Introduce a drag-and-drop Kanban board per Job Posting with inline scorecard drawers and calendar availability sync (Google/Microsoft 365) so candidates can self-select interview slots without multi-email back-and-forth.

3. **[Security & Compliance] GDPR/EEO Consent Ledger, Blind Screening Mode & E-Signature Offers**
   Replace generic Gender/DOB intake toggles with jurisdiction-aware EEO/GDPR retention consent logs, anonymized resume review mode to mitigate hiring bias, and legally binding e-signatures with cryptographic audit trails on Employment Offers.

4. **[Architecture & API] Job Board Syndication Webhooks & Public Tracking Portal API**
   Expose structured XML/JSON feeds and OAuth connectors for LinkedIn, Indeed, and Glassdoor syndication alongside a secure token-based Candidate Self-Service Status Portal keyed by Tracking ID.

5. **[Master HRMS Integration] Headcount Requisition Budget Gate & Zero-Loss Pre-Boarding Sync**
   Tie Job Postings directly to Master HRMS approved headcount budgets and Org Chart vacancies, and automatically pass accepted compensation (base, bonus, equity), tax documents, and IT provisioning checklists directly into Master HRMS Payroll and Asset Allocation upon start date.
