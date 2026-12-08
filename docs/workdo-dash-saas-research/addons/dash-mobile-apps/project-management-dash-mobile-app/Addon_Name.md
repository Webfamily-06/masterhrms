# Project Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Project Management |
| **Full Marketplace Title** | Project Management – Dash Mobile App |
| **SEO Positioning Headline** | Advanced Task Tracking and Team Collaboration Application |
| **Slug / Product ID** | `project-management-dash-mobile-app` (WP ID: `12396`) |
| **Primary Category** | Dash Mobile Apps (`dash-mobile-apps`) |
| **All Categories** | Dash Mobile Apps |
| **Catalog Popularity Rank** | #69 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 73 sales · 4.5/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 April 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/project-management-dash-mobile-app/ |
| **Official Documentation** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/project-management-app-dash/project-management-app-dash.apk |
| **Captured Media Assets** | 8 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 952 Words |

---

## 2. Core Add-On Function

Delivers a native Flutter mobile PMO and Agile task-tracking companion for WorkDo Dash SaaS's Project Management module, allowing delivery managers and team members to monitor project health and progress away from their desks. It aggregates live project, task, bug, and user counts with visual status pie charts, supports creating and browsing ongoing/on-hold/finished projects, drills into milestones and visual taskboards, and includes RTL layout and self-service account management.

### Primary Roles & Actors
- **Project Manager / Delivery Lead**
- **Agile Team Member / Developer**
- **QA / Bug Tracker Contributor**
- **Mobile Build & Deployment Engineer (Flutter)**

### Key Functional Capabilities
- Command-center mobile Dashboard summarizing total Projects, Tasks, Bugs, and Users alongside a live project-status pie chart and personal actionable task list
- Comprehensive Projects directory segmented by status (Ongoing, On-Hold, Finished) with in-app creation of new projects and high-level summary cards
- Project Detail drill-down exposing project milestones, visual Taskboard organized by workflow stage columns, deliverables, and collaborative workspace context
- Real-time mobile task tracking supporting agile progress monitoring, time/milestone visibility, and team coordination
- Built-in Account Settings screen supporting profile editing, password changes, RTL language direction toggle, and app-store compliant Account Deletion

### Cross-Module Ecosystem Touchpoints
`Project` · `Assets`

---

## 3. High-Level Add-On Flow

Technical administrators white-label and compile the Flutter app using the standard Flutter Installation Guide—setting up Flutter SDK, swapping Android/iOS launch icons, editing `AndroidManifest.xml`/`info.plist` app names and `build.gradle`/Xcode bundle identifiers, configuring the WorkDo Dash SaaS server URL inside `lib/utils/base_api/`, and building Android/iOS packages. Once installed, users authenticate into the Project Management command center to inspect top KPI counters (projects, tasks, bugs, users), project distribution pie charts, and pending task lists. Navigating to the Projects tab lets managers filter Ongoing, On-Hold, and Finished projects or create a new project directly from mobile. Tapping any project opens Project Details to review milestones and open the visual Taskboard to track and advance tasks by stage, while the Settings tab allows profile updates, password resets, RTL switching, or account deletion—synchronizing continuously with the web Project module.

```mermaid
flowchart TD
  A["Configure Flutter Branding, Package ID & API baseUrl"] --> B["Deploy App & Authenticate into Mobile PMO Dashboard"]
  B --> C["Inspect KPI Counts, Project Pie Chart & Task List"]
  C --> D{"Select Mobile PMO Screen"}
  D -->|"Projects"| E["Filter Ongoing/On-Hold/Finished or Create Project"]
  D -->|"Project Detail"| F["View Milestones & Stage-Based Taskboard"]
  D -->|"Settings"| G["Edit Profile, Change Password, Toggle RTL or Delete Account"]
  E --> H["Sync Project & Task Updates with Web Project Add-On"]
  F --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PMO Dashboard Telemetry Load | Authenticated user opens the mobile app home screen | Calls Project Management REST endpoints to aggregate totals for projects, tasks, bugs, and assigned users plus status breakdowns | Renders four metric counters, an interactive project-status pie chart, and the user's prioritized task list |
| Mobile Project Listing & Creation | Project Manager switches between Ongoing, On-Hold, and Finished filters or submits the Create Project mobile form | Filters project list payload or POSTs new project attributes to the backend workspace | Refreshes the project cards immediately and reflects newly created projects across web and mobile clients |
| Project Detail & Taskboard Drill-Down | Team member taps a project card and switches to Milestones or Taskboard views | Fetches milestone schedules, bug summaries, and stage-grouped task cards for the selected project ID | Displays milestone progress items and a stage-categorized mobile taskboard for live task monitoring |
| Account Management & RTL Direction Switch | User edits profile details, toggles RTL support, or confirms Delete Account on the Settings screen | Persists profile updates or executes soft/hard account deletion on backend, and dynamically flips Flutter `TextDirection` locale layout for RTL | Immediately re-renders screens in right-to-left layout (for Arabic/Hebrew locales) or completes secure account update/deactivation |


---

## 5. Changelog & Version History

- **Published:** 26 April 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Improvements in Project Management Mobile App : Project Management Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Add Mobile Touch Drag-and-Drop on Taskboards, Inline Task Comments, Checklists & File Camera Upload**
   Field teams and managers reviewing taskboards on mobile need fast one-handed interaction: long-press drag-and-drop between task stages, quick `@mention` comment threads, photo upload straight from device camera for site/bug proof, and a one-tap Timesheet timer start/stop button per task.

2. **[Workflow & Automation] Enable Deep-Linked Push Notifications for Task Assignments, Bug Mentions & Overdue Milestones**
   Without real-time FCM/APNs push alerts that deep-link straight to a specific Task or Bug detail view, mobile project tracking becomes purely reactive. Trigger configurable push notifications whenever a task is assigned, moved to QA, commented on, or approaching deadline.

3. **[Architecture & API] Add Offline Read Caching, Optimistic Stage Updates & CI/CD Parameterized Flavors**
   Like the other Dash Mobile Apps, requiring manual IDE search-and-replace of `baseUrl` and `applicationId` slows releases across versions (v8.2+). Parameterize builds via `--dart-define` / Flutter flavors and add local Drift/SQLite caching so users can review project briefs and tasks during flights or poor connectivity.

4. **[Master HRMS Integration] Connect Mobile Project Time Logs & Utilization Directly to HRM Timesheets & Overtime**
   In Master HRMS, link mobile Project task hours directly into employee Attendance & Timesheet approvals so billable project effort logged on mobile automatically reconciles against daily attendance hours, cost centers, and project-bonus calculations.
