# Training — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Training |
| **Full Marketplace Title** | Training – Dash SaaS Add-On |
| **SEO Positioning Headline** | Employee Training Management Software for Staff Development |
| **Slug / Product ID** | `training-dash-saas-add-on` (WP ID: `2921`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #42 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 123 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/training-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/training-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Training |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 714 Words |

---

## 2. Core Add-On Function

Training manages instructor-led corporate learning and workforce development programs tied tightly to HRM's organizational hierarchy (Branches, Departments, Employees) and Accounting's expense ledger. It provides HR and L&D coordinators a structured toolset to classify training categories, maintain an internal/external trainer directory, schedule capacity-bounded sessions with budgets, assign post-session training tasks to employees, and gather 1-5 star qualitative feedback.

### Primary Roles & Actors
- **HR / Learning & Development Coordinator**
- **Internal or External Trainer**
- **Assigned Employee / Trainee**
- **Department Manager**
- **Finance / Accounting Reviewer**

### Key Functional Capabilities
- Branch- and Department-scoped Training Type taxonomy supporting technical, compliance, soft-skill, and leadership classifications.
- Centralized Trainer Management Hub storing internal and external instructor contact info, years of experience, expertise, qualifications, and branch/department mapping.
- End-to-end Training Session scheduling with date/time pickers, max participant limits, physical/virtual location, direct training cost capture linked to Accounting, and lifecycle status (Scheduled, Ongoing, Completed, Cancelled).
- Drill-down Training Tasks module launched per training session to assign actionable deliverables and due dates to HRM employees.
- Granular Task Feedback system enabling 1-5 star ratings and commentary per task in a searchable grid view.

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `System Setup`

---

## 3. High-Level Add-On Flow

With the prerequisite HRM Add-On active, L&D administrators first establish Training Types mapped to HRM Branches and Departments, and register internal or external instructors in Manage Trainer with qualifications and expertise. Next, coordinators create programs in Manage Training List by choosing the Training Type, Trainer, schedule dates/times, max participants, location, cost (linked to Accounting for expense visibility), and initial Scheduled status. From any training record, administrators drill into Manage Training Tasks to assign follow-up exercises with due dates to specific HRM employees, and finally collect 1-5 star ratings and written evaluations under Manage Task Feedbacks as the session progresses through Ongoing to Completed.

```mermaid
flowchart TD
  A["Activate HRM Add-On & Define Branch/Dept Training Types"] --> B["Register Internal & External Trainers with Qualifications"]
  B --> C["Schedule Training Session with Capacity, Location & Cost"]
  C --> D["Link Session Cost to Accounting & Track Status Lifecycle"]
  D --> E["Drill Into Training Tasks & Assign Deliverables to HRM Staff"]
  E --> F["Collect 1-5 Star Task Feedback & Comments"]
  F --> G["Close Training Session as Completed"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Training Taxonomy & Trainer Setup | Coordinator creates a Training Type and registers a Trainer linked to an HRM Branch and Department. | Validates branch/department foreign keys from HRM and stores instructor credentials and expertise tags. | New Training Types and Trainers become selectable in the Training creation modal dropdowns and searchable in their respective management tables. |
| Training Session Creation & Costing | Admin submits Manage Training List form with Trainer, start/end date-time, max participants, location, cost, and Scheduled status. | Persists training record, enforces date/time validity, and associates training cost metadata with the Accounting expense context. | Training row appears in Manage Training List (Title, Type, Trainer, Dates, Status, Branch, Location) with contextual Tasks, Edit, and Delete actions. |
| Task Assignment Drill-Down | Admin clicks the Tasks action button on a training row and creates a Training Task assigned to an HRM Employee. | Scopes task creation to the parent training ID and binds the assignee from the active HRM employee roster with a target Due Date. | Task renders in the scoped Training Tasks list (Title, Assigned To, Due Date, Status) with a Feedbacks action button. |
| Feedback Capture | Reviewer or participant clicks Feedbacks on a task, selects a 1-5 star rating, enters comments, and submits. | Associates user identity, timestamp, star score, and comment text with the target task record. | Feedback card immediately appears in the searchable Task Feedback grid showing user name, date, star rating, and commentary. |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Training Add-on : Training Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Training Add-on : Training Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Training Add-on : Training Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Training Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Session Attendance Tracking, Waitlists & Automated Recertification**
   Add per-session attendee enrollment/waitlist rosters enforcing the 'maximum participants' cap, QR/check-in attendance sheets, and automated renewal alerts for recurring compliance trainings (e.g., annual safety or HIPAA certifications).

2. **[UX & UI] Employee Self-Nomination Catalog & Manager Approval Queue**
   Provide an employee-facing training calendar where staff can request seats in upcoming workshops, routing through their line manager and L&D budget approver before confirming enrollment.

3. **[Architecture & API] Unified L&D Bridge Between Instructor-Led Training and LMS Courses**
   Merge instructor-led sessions (Training) and self-paced e-learning (LMS) into a single blended-learning catalog API with shared competency tags, pre-work quizzes, and post-training Kirkpatrick evaluation surveys.

4. **[Security & Compliance] Auditable Compliance Transcripts & Mandatory Training Escalations**
   Generate tamper-evident compliance completion certificates with expiry dates and automatic escalation notices to HR and department heads when mandatory regulatory training passes its due date.

5. **[Master HRMS Integration] Skills Matrix Auto-Update, Training Budget Ledger & Leave/Shift Conflict Check**
   Automatically append completed trainings and competencies to the employee's Master HRMS Skills Matrix, check Attendance/Shift/Leave schedules to prevent booking conflicts, and post actual trainer/venue invoices directly to departmental L&D budgets.
