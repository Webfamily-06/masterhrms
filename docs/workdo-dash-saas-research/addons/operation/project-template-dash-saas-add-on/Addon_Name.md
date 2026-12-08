# Project Template — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Project Template |
| **Full Marketplace Title** | Project Template – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Project Management Template Software for Delivery Teams |
| **Slug / Product ID** | `project-template-dash-saas-add-on` (WP ID: `4801`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #31 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 140 sales · 4.7/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/project-template-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/project-template-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ProjectTemplate |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 926 Words |

---

## 2. Core Add-On Function

Extends WorkDo Dash SaaS's Project Add-On by turning proven, completed projects into reusable, standardized blueprints complete with milestones, cost budgets, prioritized tasks, bug-tracking templates, and team/client rosters. It eliminates repetitive manual project setup for agencies, consulting firms, and delivery teams while preserving task-to-milestone relationships, stage workflows, and financial estimates upon conversion into live projects.

### Primary Roles & Actors
- **Project Management Office (PMO) Lead**
- **Delivery / Project Manager**
- **Assigned Team Member**
- **Invited Project Client**

### Key Functional Capabilities
- Bidirectional project standardization: convert completed Project Add-On engagements into reusable templates and instantiate templates back into live active projects via 'Convert to project'
- Searchable template registry with status filters (Ongoing, Onhold, Finished), date-range filters, pagination, and tabular metadata (Name, Team Avatars, Budget, Start/End Dates, Status)
- Template Detail workspace with four KPI overview cards (including Total Tasks), color-coded Project Details panel, and role-permissioned Team Members and Clients assignment/invitation panels
- Milestone Management supporting Title, currency Cost tracking, Start/End dates, Summary, 0–100% progress slider with progress bars, and overdue date highlighting
- Structured Tasks Management with High/Medium/Low priority badges, multi-user avatar assignments, duration date-range pickers, milestone linkage, and custom-colored stage workflows
- Embedded Bug Reports Management allowing pre-configured QA checklists or defect templates categorized by priority, multi-user assignees, and customizable Bug Stages

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `Workflow`

---

## 3. High-Level Add-On Flow

Prerequisites require purchasing and activating the core Project Add-On. Delivery leads begin by converting an existing project into a Project Template (selecting structural components to retain) or managing listed templates on the Project Template directory page via search, status, and date filters. Clicking View opens the Template Details dashboard where managers inspect overview cards, edit core metadata (status, dates, budget, description), invite or remove Team Members and Clients with confirmation dialogs, and refine nested blueprints: Milestones (title, cost, dates, progress slider), Tasks (priority, duration, milestone link, multi-user assignees, workflow stage), and Bug Reports (priority, assignees, bug stages). When a new client engagement starts, the manager clicks 'Convert to project' from the template list, instantiating a fresh live project in the Project Add-On with all preserved milestones, tasks, bug structures, and relational links intact.

```mermaid
flowchart TD
  A["Ensure Core Project Add-On Active"] --> B["Convert Completed Project into Reusable Template"]
  B --> C["Browse & Filter Templates by Status & Date Range"]
  C --> D["Open Template Details Overview & Manage Team/Clients"]
  D --> E["Configure Milestones with Cost, Dates & Progress Bars"]
  E --> F["Define Template Tasks & Bug Reports with Stages & Priorities"]
  F --> G["Trigger Convert to Project Action"]
  G --> H["Instantiate Live Project Preserving Relationships & Budgets"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Template Listing & Filtering | PMO user searches by keyword or filters templates by Status (Ongoing, Onhold, Finished) and Date Range | Executes paginated filtered query across template records joining assigned user avatars and budget fields | Renders updated Table View rows displaying Name, Users avatars, Budget, Start/End Dates, Status badge, and Convert/View/Edit/Delete actions |
| Team & Client Roster Mutation | Manager adds members via multi-select dropdown, invites a client, or removes an existing participant on Template Details | Checks role-based permission visibility, prompts confirmation dialog for removals, and updates template-user/client pivot tables | Refreshes Team Members and Clients sections with updated avatar badges and enforces scoped access permissions |
| Milestone Creation & Progress Editing | Manager submits a Milestone with Title, Cost, Start/End Dates, and adjusts the 0–100% progress slider during editing | Validates required title, currency cost, and date bounds, computes overdue flags against current date, and stores progress percentage | Displays milestone row with inline visual progress bar, cost readout, and overdue date highlighting when past end date |
| Task & Bug Stage Workflow Configuration | Manager creates a template Task or Bug Report with Priority (High/Medium/Low), multi-user assignment, duration, milestone link, and Stage | Validates required title and relational foreign keys (milestone_id, stage_id, assignee IDs) and persists entity | Appends record to the Task or Bug Report table with color-coded Priority and Stage badges and assigned user avatars |
| Template-to-Project Conversion | Project Manager clicks 'Convert to project' on a template row | Clones template header, team/client rosters, milestones, tasks, and bug items inside a transactional write preserving milestone-to-task linkages | Creates a new active project inside the core Project Add-On and confirms successful instantiation without altering the source template |


### Documented State Transitions
- stage from the Bug Stages dropdown

---

## 5. Changelog & Version History

- **Published:** 19 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Project Template Add-on : Project Template Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Project Template Add-on : Project Template Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : Project Template Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Project Template Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Use Relative Date Offsets (Day 0 + N Days) Instead of Static Calendar Dates**
   Template milestones and tasks currently store fixed Start/End calendar dates from the original completed project, causing immediate 'overdue date highlighting' on templates and requiring manual date edits after conversion. Replace absolute dates in templates with relative offsets (e.g., Kickoff + 5 business days) and prompt for a single Target Kickoff Date during 'Convert to project' to auto-recalculate every milestone and task schedule.

2. **[Architecture & API] Support Template Versioning, Placeholder Roles, and Selective Cloning Checkboxes**
   Storing named individuals and clients directly inside a template creates stale assignments and accidental client exposure if cloned carelessly. Allow role-based placeholder slots (e.g., 'Lead Developer', 'QA Engineer') mapped to real users at conversion time, and maintain immutable template versions (v1.0, v1.1) with audit history.

3. **[UX & UI] Add Dependency Gantt Preview and Conversion Wizard**
   Converting a template currently happens via a single row button without previewing cost rollups or stripping sample bugs/progress percentages. Provide a guided conversion modal showing total milestone budget, task count, option to reset milestone progress to 0%, and option to exclude sample bug reports.

4. **[Master HRMS Integration] Reuse Project Template Engine for Structured HR Onboarding & Offboarding Playbooks**
   The milestone + multi-assignee task + stage blueprint pattern maps directly to Master HRMS employee lifecycle checklists (Pre-boarding, Day 1 IT Setup, 30-60-90 Day Goals, Offboarding Asset Clearance). Extending templates with HRM role placeholders (Reporting Manager, IT Admin, Payroll Specialist) unifies project delivery and HR workflow templates.
