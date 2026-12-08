# Job Search — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Job Search |
| **Full Marketplace Title** | Job Search – Dash SaaS Add-On |
| **SEO Positioning Headline** | Job Search Portal Software for Online Candidate Applications |
| **Slug / Product ID** | `job-search-dash-saas-add-on` (WP ID: `15818`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #120 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 39 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 July 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/job-search-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/job-search-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Recruitment,JobSearch |
| **Captured Media Assets** | 6 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 700 Words |

---

## 2. Core Add-On Function

Job Search layers an internal employee mobility and centralized job-browsing portal directly onto the Recruitment Add-On. It gives company administrators unified filtering across open postings and applications while empowering existing staff members to build a reusable Job Seeker profile under their user profile and apply internally for open roles with full application-status visibility.

### Primary Roles & Actors
- **Internal Employee / Staff Job Seeker**
- **HR / Internal Mobility Administrator**
- **Hiring Manager / Recruiter**

### Key Functional Capabilities
- Direct read/write integration with the Recruitment Add-On, sourcing live job postings from Manage Job and application stages from Recruitment job stages.
- Dedicated Staff 'Job Seeker Configuration' inside Edit Profile capturing reusable Name, Email, Phone, Gender, Country, State, and City data.
- Multi-facet Job Search filtering for both Company and Staff logins by Job Type, Location, Department, and Status with Apply/Reset controls and keyword search.
- Structured Job Listing table (Code, Title, Type, Location, Department, Salary Range, Status, Deadline) with rich Job Details inspection (Description, Requirements, Benefits, Skills, Terms & Conditions).
- One-click internal Apply flow pre-populating the staff member's Job Seeker Information (still editable per application) and dual List/Grid application tracking by Tracking ID, Job, Source, and Application Date.

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Because Job Search strictly depends on the Recruitment Add-On, HR first publishes job openings and configures pipeline stages in Recruitment. Employees intending to explore internal openings navigate to Edit Profile -> Job Seeker Information to configure their reusable candidate details once. Staff then open Manage Job Search, filter active postings by Job Type, Location, Department, or Status, inspect full role requirements via View, and click Apply—automatically pre-filling their saved profile details. Both employees (under Staff Login -> Manage Job Applications) and HR admins (under Company Login -> Manage Job Applications) subsequently filter and track submitted applications in List or GridView formats by Job, Stage/Status, and Tracking ID.

```mermaid
flowchart TD
  A["Activate Recruitment Add-On & Publish Open Jobs"] --> B["Staff Configures Reusable Job Seeker Profile"]
  B --> C["Browse & Filter Openings by Type, Location, Dept & Status"]
  C --> D["Inspect Full Job Details, Salary Range & Requirements"]
  D --> E["Click Apply with Auto-Filled Staff Profile Details"]
  E --> F["Submit Application into Recruitment Pipeline with Tracking ID"]
  F --> G["Staff & HR Track Application Progress via List/Grid Filters"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Job Seeker Profile Configuration | Staff member opens Edit Profile -> Job Seeker Information, enters personal and location details, and saves. | Persists reusable internal-applicant metadata linked to the authenticated employee user ID. | Profile saves successfully and becomes the default auto-fill source for all subsequent internal job applications. |
| Multi-Facet Job Discovery | Company admin or Staff member selects Job Type, Location, Department, and Status filters and clicks Apply (or Reset). | Queries active job postings from the Recruitment Add-On matching selected criteria and deadline/visibility parameters. | Job Search table refreshes showing filtered rows (Code, Title, Type, Location, Department, Salary Range, Status, Deadline); Reset restores unfiltered catalog. |
| Internal Job Application Submission | Staff member clicks Apply in the Actions column of a job row, optionally modifies pre-filled Job Seeker details, and submits. | Creates a candidate application record inside Recruitment's pipeline with generated Tracking ID and links it to the staff account. | Application registers under both Company Login and Staff Login Manage Job Applications tables with immediate stage tracking. |
| Application Tracking & View Toggling | HR or Staff filters Manage Job Applications by Job/Stage and clicks List View to switch to GridView. | Retrieves matching applications joined with Recruitment stage metadata and switches presentation layout. | Displays Tracking ID, Name, Email, Job, Source, and Application Date with up-to-date Recruitment pipeline status. |


---

## 5. Changelog & Version History

- **Published:** 19 July 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Job Search Add-on : Job Search Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Job Search Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Zero-Friction Auto-Hydration from HRM Employee Profile & Skills Matrix**
   Eliminate manual re-entry of Name, Email, Phone, Gender, and Location inside 'Job Seeker Information' by automatically hydrating from the employee's Master HRMS profile, tenure, current department, performance ratings, and completed LMS/Training certifications.

2. **[Workflow & Automation] Internal-Only Posting Windows, Manager Visibility Controls & Saved Job Alerts**
   Support 'Internal First' posting windows visible only to staff before public career-site publication, configurable confidentiality rules (delaying current-manager notification until finalist stage), and automated email alerts for saved search criteria.

3. **[UX & UI] AI Role-Fit Match Score, Bookmarking & Clear List/Grid Toggle Fix**
   Fix the inverted List View/GridView toggle labeling, add Save/Bookmark job lists, and display a transparent Skill Match percentage comparing the employee's competencies against each posting's Required Skills.

4. **[Architecture & API] Employee Referral Submission Mode & External Job Board Aggregator API**
   Extend the Staff Job Search view with a 'Refer a Candidate' button (tracking referral bonus eligibility in Payroll) alongside optional external job-board syndication metrics referenced in marketing copy.

5. **[Security & Compliance] Eligibility Guardrails & Audit Logging for Internal Transfers**
   Enforce configurable internal mobility policies (e.g., minimum 6-month tenure in current role or absence of active PIP before applying) with graceful policy explanations and immutable internal transfer audit trails.
