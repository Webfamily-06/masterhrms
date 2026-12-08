# Job Search — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/job-search-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Job Search – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage job listings, applications, and recruitment processes in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/job-search-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Recruitment,JobSearch |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 700 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Search, Export, View, List View, Edit |

---

## 2. End-to-End Functional Flow Explanation

Because Job Search strictly depends on the Recruitment Add-On, HR first publishes job openings and configures pipeline stages in Recruitment. Employees intending to explore internal openings navigate to Edit Profile -> Job Seeker Information to configure their reusable candidate details once. Staff then open Manage Job Search, filter active postings by Job Type, Location, Department, or Status, inspect full role requirements via View, and click Apply—automatically pre-filling their saved profile details. Both employees (under Staff Login -> Manage Job Applications) and HR admins (under Company Login -> Manage Job Applications) subsequently filter and track submitted applications in List or GridView formats by Job, Stage/Status, and Tracking ID.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Recruitment Add-On & Publish Open Jobs"] --> B["Staff Configures Reusable Job Seeker Profile"]
  B --> C["Browse & Filter Openings by Type, Location, Dept & Status"]
  C --> D["Inspect Full Job Details, Salary Range & Requirements"]
  D --> E["Click Apply with Auto-Filled Staff Profile Details"]
  E --> F["Submit Application into Recruitment Pipeline with Tracking ID"]
  F --> G["Staff & HR Track Application Progress via List/Grid Filters"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Job Seeker Profile Configuration | Staff member opens Edit Profile -> Job Seeker Information, enters personal and location details, and saves. | Persists reusable internal-applicant metadata linked to the authenticated employee user ID. | Profile saves successfully and becomes the default auto-fill source for all subsequent internal job applications. |
| Multi-Facet Job Discovery | Company admin or Staff member selects Job Type, Location, Department, and Status filters and clicks Apply (or Reset). | Queries active job postings from the Recruitment Add-On matching selected criteria and deadline/visibility parameters. | Job Search table refreshes showing filtered rows (Code, Title, Type, Location, Department, Salary Range, Status, Deadline); Reset restores unfiltered catalog. |
| Internal Job Application Submission | Staff member clicks Apply in the Actions column of a job row, optionally modifies pre-filled Job Seeker details, and submits. | Creates a candidate application record inside Recruitment's pipeline with generated Tracking ID and links it to the staff account. | Application registers under both Company Login and Staff Login Manage Job Applications tables with immediate stage tracking. |
| Application Tracking & View Toggling | HR or Staff filters Manage Job Applications by Job/Stage and clicks List View to switch to GridView. | Retrieves matching applications joined with Recruitment stage metadata and switches presentation layout. | Displays Tracking ID, Name, Email, Job, Source, and Application Date with up-to-date Recruitment pipeline status. |


### Documented Data Table Schemas
- **Columns:** Code, Title, Type, Location, Department, Salary Range, Status, and Deadline
- **Columns:** Tracking ID, Name, Email, Job, Source, and Application Date
- **Columns:** Tracking ID, Name, Email, Job, Source, and Application Date


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Job Search Add-On enables organizations to manage job postings and applications through an integrated recruitment system. This Add-On depends on the Recruitment Add-On and allows administrators to view and manage job listings, track applications through different stages, and monitor candidate progress. Staff members can configure their job seeker profiles and apply for available positions directly through the platform. The system provides comprehensive tracking from job posting to application management with detailed filtering and reporting capabilities.

> [!NOTE]
> Note: This Add-On is dependent on the Recruitment Add-On, so you need to purchase it first.

### How To Install The Add-On?

To Set Up the Job Search Add-On, you can follow this link: Setup Add-On.

### How to Use The Job Search Add-On?


#### Company Login – Manage Job Search

- The Job Search Add-On depends on the Recruitment Add-On and will only function when the Recruitment Add-On is active. All job data comes from the Manage Job Add-On within the Recruitment system.
- To view available jobs, use the filter options at the top of the page including Job type, Location, Department, Status fields. Click “Apply” to activate your filters or “Reset” to clear all filter selections. You can also use the Search button to find specific jobs or Export button to download job listings data.
- The list page displays all job postings in a table format with columns for Code, Title, Type, Location, Department, Salary Range, Status, and Deadline. In the Actions column, you can Copy job postings after the job status is set to post, or click View to access comprehensive job details.

- **UI Screenshot:** `jobsearch-dash1.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash1.webp))

- When you click View in the Actions column, a detailed page opens showing Job Details, Job Status, Job Description, Job Requirements, Benefits, Required Skills, Terms & Conditions, Job Summary and Requisition.

- **UI Screenshot:** `jobsearch-dash2.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash2.webp))

#### Company Login – Manage Job Applications

- To manage job applications, access the applications Add-On where you can filter by Job selections from the recruitment job posting Add-On, and Status options from the job stage Add-On in recruitment and Application Date. Use Apply to activate filters or Reset to clear selections.
- Click the “List View” button to switch to a GridView format that displays applications in a table with columns for Tracking ID, Name, Email, Job, Source, and Application Date.

- **UI Screenshot:** `jobsearch-dash3.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash3.webp))

#### Staff Login – Job Seeker Configuration

- Before applying for jobs, staff members must configure their job seeker profile. Navigate to Edit Profile then Job Seeker Information to access the configuration page.
- Fill out your personal information including Name, Email, Phone, and select your Gender from Male or Female options. Enter your location details by specifying Country, State, and City. Upload your Resume/CV and Cover Letter to complete your professional profile.

- **UI Screenshot:** `jobsearch-dash4.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash4.webp))

- This job seeker information will be automatically used when applying for jobs through the job search Add-On, though you can modify details during the application process if needed.

#### Staff Login- Manage Job Search

- Once your job seeker profile is configured, you can browse and apply for available positions. Access the job search section to view all posted job opportunities.
- Use the filter options to narrow your search by Job type, Location, Department, and Status then click Apply to activate filters or Reset to clear them. The Search helps you find specific positions or save job listings for reference.
- The job listings appear in a table showing Code, Title, Type, Location, Department, Salary Range, Status, and Deadline information. In the Actions column, click Apply to submit your application for any job.
- When you click View in the Actions column, a detailed page opens showing Job Details, Job Status, Job Description, Job Requirements, Benefits, Required Skills, Terms & Conditions, Job Summary and Requisition.

- **UI Screenshot:** `jobsearch-dash5.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash5.webp))

- When you click Apply, the system automatically fills in your information from the job seeker profile section, but you can modify any details before submitting your application.

- **UI Screenshot:** `jobsearch-dash6.webp` — job search ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash6.webp))

#### Staff Login – Manage Job Applications

- After applying for positions, you can track your applications through the application management section. Use filters for Job selections from the recruitment Add-On, and Stage options from the job stage Add-On to find specific applications and Application Date.
- Click the “List View” button to switch to a GridView format that displays applications in a table with columns for Tracking ID, Name, Email, Job, Source, and Application Date.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Across 6 documentation images and 6 product screenshots, Job Search presents a clean role-split experience: a top horizontal filter bar (Job Type, Location, Department, Status + Apply/Reset) above an 8-column jobs table, a comprehensive read-only Job Details view, a profile settings sub-tab for Job Seeker Information, and toggleable List/Grid application trackers. Note a minor UI quirk documented in the guide where clicking 'List View' switches to 'GridView' and vice versa.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Login – Manage Job Search | `jobsearch-dash1.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash1.webp) |
| 2 | Company Login – Manage Job Search | `jobsearch-dash2.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash2.webp) |
| 3 | Company Login – Manage Job Applications | `jobsearch-dash3.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash3.webp) |
| 4 | Staff Login – Job Seeker Configuration | `jobsearch-dash4.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash4.webp) |
| 5 | Staff Login- Manage Job Search | `jobsearch-dash5.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash5.webp) |
| 6 | Staff Login- Manage Job Search | `jobsearch-dash6.webp` | job search | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jobsearch-dash/jobsearch-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 July 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Job Search Add-on : Job Search Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Job Search Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Zero-Friction Auto-Hydration from HRM Employee Profile & Skills Matrix

Eliminate manual re-entry of Name, Email, Phone, Gender, and Location inside 'Job Seeker Information' by automatically hydrating from the employee's Master HRMS profile, tenure, current department, performance ratings, and completed LMS/Training certifications.

### 6.2 [Workflow & Automation] Internal-Only Posting Windows, Manager Visibility Controls & Saved Job Alerts

Support 'Internal First' posting windows visible only to staff before public career-site publication, configurable confidentiality rules (delaying current-manager notification until finalist stage), and automated email alerts for saved search criteria.

### 6.3 [UX & UI] AI Role-Fit Match Score, Bookmarking & Clear List/Grid Toggle Fix

Fix the inverted List View/GridView toggle labeling, add Save/Bookmark job lists, and display a transparent Skill Match percentage comparing the employee's competencies against each posting's Required Skills.

### 6.4 [Architecture & API] Employee Referral Submission Mode & External Job Board Aggregator API

Extend the Staff Job Search view with a 'Refer a Candidate' button (tracking referral bonus eligibility in Payroll) alongside optional external job-board syndication metrics referenced in marketing copy.

### 6.5 [Security & Compliance] Eligibility Guardrails & Audit Logging for Internal Transfers

Enforce configurable internal mobility policies (e.g., minimum 6-month tenure in current role or absence of active PIP before applying) with graceful policy explanations and immutable internal transfer audit trails.
