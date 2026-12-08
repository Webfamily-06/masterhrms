# Performance — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Performance |
| **Full Marketplace Title** | Performance – Dash SaaS Add-On |
| **SEO Positioning Headline** | Employee Performance Management Software for Appraisals |
| **Slug / Product ID** | `performance-dash-saas-add-on` (WP ID: `2919`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #29 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 153 sales · 4.9/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/performance-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/performance-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Performance |
| **Captured Media Assets** | 6 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 784 Words |

---

## 2. Core Add-On Function

Performance delivers classic formal appraisal and goal-tracking capabilities built directly on top of the HRM Add-On. It gives HR leaders and line managers a structured cadence to define standardized KPI indicators, assign time-bound individual employee goals, configure recurring review cycles, and execute documented performance evaluations capturing quantitative ratings alongside qualitative pros and cons.

### Primary Roles & Actors
- **HR Administrator**
- **Department / Line Manager (Reviewer)**
- **Employee (Reviewee)**
- **Executive Leadership**

### Key Functional Capabilities
- System Setup taxonomies for Indicator Categories and Goal Types with Active/Inactive lifecycle governance.
- Centralized Performance Indicators catalog linking categories to explicit measurement Units and Target Values.
- Employee Goals tracking bound to HRM Employees with Start/End Dates, Target benchmarks, live Progress updates, and status tracking across List and Grid views.
- Configurable Review Cycles supporting Monthly, Quarterly, Semi-annual, and Annual evaluation frequencies.
- Scheduled Employee Reviews pairing an HRM Reviewee with an assigned Reviewer and Review Cycle.
- Dedicated Conduct Review interface capturing structured performance ratings alongside documented strengths (pros) and improvement areas (cons).

### Cross-Module Ecosystem Touchpoints
`HRM` · `System Setup`

---

## 3. High-Level Add-On Flow

After activating the prerequisite HRM Add-On, HR administrators populate System Setup by creating Indicator Categories and Goal Types. They then define reusable Performance Indicators specifying category, measurement unit, and target value, and establish organizational Review Cycles (Monthly, Quarterly, Semi-annual, or Annual). Managers create Employee Goals mapped to HRM employees with targets, timelines, and progress tracking. When an appraisal window opens, HR or managers schedule Employee Reviews pairing each employee with a designated reviewer and cycle; reviewers open the Conduct Review page to score ratings and document pros/cons, updating the review status and central appraisal ledger.

```mermaid
flowchart TD
  A["Activate HRM Add-On & Define Indicator Categories and Goal Types"] --> B["Configure Performance Indicators with Units & Target Values"]
  B --> C["Create Review Cycles (Monthly, Quarterly, Semi-Annual, Annual)"]
  C --> D["Assign Time-Bound Employee Goals to HRM Staff"]
  D --> E["Schedule Employee Review Pairing Reviewee, Reviewer & Cycle"]
  E --> F["Execute Conduct Review with Ratings, Pros & Cons"]
  F --> G["Publish Completed Appraisal Record to Performance Ledger"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Indicator Setup | HR Admin creates Indicator Categories, Goal Types, and Performance Indicators with target units and values. | Validates unique names and Active status flags, storing taxonomy records for downstream dropdown population. | Active categories and goal types immediately populate dropdowns in Performance Indicators and Employee Goals forms; records render in searchable CRUD tables. |
| Employee Goal Assignment | Manager selects an HRM employee, Goal Type, Start/End dates, Target, and initial Progress on Manage Employee Goals. | Binds goal to the HRM employee foreign key, validates date ranges, and calculates visual progress indicator state. | Goal entry appears in List and Grid views displaying Title, Employee, Goal Type, Target, Progress bar, dates, and status badge. |
| Review Cycle & Appraisal Scheduling | HR creates a Review Cycle and schedules an Employee Review selecting Reviewee, Reviewer, Cycle, and Review Date. | Links two HRM employee records (reviewee and reviewer) to the active Review Cycle and initializes review status as pending. | Scheduled review appears in Manage Employee Reviews table with Conduct Review action enabled for the assigned reviewer. |
| Conducting Formal Appraisal | Reviewer opens the Conduct Review page, enters performance ratings, writes pros/cons feedback, and submits. | Aggregates overall rating value, persists qualitative strengths and improvement commentary, and transitions review status to Completed. | Appraisal row updates with computed Rating and Completed status, becoming available for historical View inspection. |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Performance Add-on : Performance Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Performance Add-on : Performance Updated |
| `v7.8` | July 6th 2026 | Updated | Add-on : Performance Updated |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Performance Indicator Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Performance Indicator Added |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Performance Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] 360-Degree Multi-Rater, Self-Appraisal & Automated Cycle Rollouts**
   Extend the single-reviewer model to support employee self-assessments, peer nominations, skip-level sign-off, and automated bulk review generation when a Review Cycle start date arrives, complete with overdue escalation reminders.

2. **[UX & UI] 9-Box Talent Grid & Calibration Dashboard**
   Add a manager calibration matrix and 9-box Performance-vs-Potential scatter view so HR and executives can normalize rating inflation across departments before finalizing appraisal outcomes.

3. **[Architecture & API] Weighted OKR Alignment & Real-Time KPI Data Binding**
   Allow Performance Indicators to support weighted scoring formulas and bind dynamically to live ERP/HRMS metrics (e.g., attendance punctuality, project delivery rate, sales quota attainment) rather than manual static progress entry.

4. **[Security & Compliance] Employee Acknowledgment Sign-Off & Immutable Appraisal Snapshots**
   Require timestamped digital acknowledgment (with optional employee rebuttal comment) after manager review release, and lock finalized review records against silent post-hoc edits via an append-only audit trail.

5. **[Master HRMS Integration] Direct Link to Compensation Merit Cycles, PIPs & Training Plans**
   Connect finalized Master HRMS appraisal ratings directly to annual merit increase/bonus eligibility bands in Payroll, trigger Performance Improvement Plans (PIPs) below threshold scores, and auto-recommend Training/LMS courses for documented 'cons' skill gaps.
