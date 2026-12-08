# Time Tracker — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Time Tracker |
| **Full Marketplace Title** | Time Tracker – Dash SaaS Add-On |
| **SEO Positioning Headline** | Time Tracking Software with Live Timers for Billable Work |
| **Slug / Product ID** | `time-tracker-dash-saas-add-on` (WP ID: `9257`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #58 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 97 sales · 4.7/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 February 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/time-tracker-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/time-tracker-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TimeTracker |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 619 Words |

---

## 2. Core Add-On Function

Time Tracker provides live desktop work-session logging and automated interval screenshot capture tied directly to WorkDo Dash SaaS's Project Add-On. Designed for distributed, remote, and agency/billable teams, it pairs a downloadable companion desktop tracker app with a central web audit console so managers can verify active task execution, calculate exact session durations, and inspect periodic visual proof-of-work screenshots.

### Primary Roles & Actors
- **Remote Employee / Project Contributor**
- **Project Manager / Team Lead**
- **Company / IT Administrator**
- **Client Billing / Operations Reviewer**

### Key Functional Capabilities
- Hard integration with the Project Add-On, surfacing only each authenticated user's assigned Projects and Tasks inside the desktop tracker client.
- Central System Settings configuration for App Site URL (desktop app login endpoint) and Tracking Interval (minutes between automatic screenshot captures).
- Companion desktop application (distributed via setup.txt package link) enabling start/stop live timers with custom work descriptions.
- Automated periodic screenshot capture during active sessions (backed by server/host ImageMagick processing) stored securely per session.
- Web Time Tracker Management table displaying Name, Project, Task, Start Time, End Time, auto-calculated Total Time, plus View Screenshot Images gallery and cascading Delete actions.

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `Workflow`

---

## 3. High-Level Add-On Flow

Administrators first ensure the prerequisite Project Add-On is enabled, install ImageMagick on Linux hosts if needed for screenshot processing, and configure App Site URL and screenshot Tracking Interval (in minutes) under Time Tracker System Settings. Managers create Projects, define Tasks, and assign team members. Contributors download and install the companion desktop Time Tracker Application from the setup.txt link, log in via the configured App Site URL, choose an assigned Project and Task, enter a work description, and start the timer. While active, the tracker creates a live session record and uploads interval screenshots automatically; once stopped, managers review exact durations in the Time Tracker table, open the screenshot gallery per session, or permanently purge sessions and images.

```mermaid
flowchart TD
  A["Activate Project Add-On & Configure Site URL and Screenshot Interval"] --> B["Create Projects, Tasks & Assign Contributors"]
  B --> C["Employee Installs & Logs Into Desktop Time Tracker App"]
  C --> D["Select Assigned Project/Task, Enter Note & Start Timer"]
  D --> E["Capture & Upload Interval Screenshots While Timer Runs"]
  E --> F["Stop Timer & Auto-Calculate Total Session Duration"]
  F --> G["Manager Audits Time Table & Views/Deletes Session Screenshots"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| System Settings Configuration | Admin sets App Site URL and Tracking Interval (minutes) in Time Tracker System Settings and saves. | Persists API base endpoint and screenshot cadence parameters queried by the desktop client during login/session handshake. | Desktop client authenticates against the configured tenant URL and schedules screenshot capture timers at the specified minute interval. |
| Live Session Start | Assigned contributor logs into the desktop app, picks an assigned Project and Task, enters a session description, and clicks Start. | Authenticates user permissions against Project assignments, opens a new tracking record with server start timestamp, and initializes interval capture. | Active tracking row appears in the web Time Tracker list with Name, Project, Task, and Start Time populated. |
| Automated Interval Screenshot Capture | Configured Tracking Interval elapses during an active tracking session. | Desktop agent grabs screen frame and transmits image payload to the server where ImageMagick processes and binds the image to the session ID. | Timestamped screenshot thumbnail appends to the session's visual gallery accessible via 'View Screenshot Images'. |
| Session Completion & Audit Review | User stops the desktop timer; manager subsequently clicks 'View Screenshot Images' or 'Delete' in the Action column. | Records End Time and computes Total Time delta; View retrieves linked screenshot blobs, while Delete performs cascading removal of both DB session row and all stored image files. | Table displays finalized End Time and Total Time; screenshot viewer modal displays session evidence or permanent deletion clears record and storage. |


---

## 5. Changelog & Version History

- **Published:** 01 February 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Time Tracker Add-on : Time Tracker Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Time Tracker Add-on : Time Tracker Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Time Tracker Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Privacy-Safe Screenshot Blurring, Consent Indicators & Retention TTL**
   Add configurable PII/sensitive-window blurring, explicit on-screen capture notifications with employee opt-out deletion rights for personal windows, and automated storage retention policies (e.g., purge raw screenshots after 30/90 days) to meet GDPR and workplace surveillance laws.

2. **[Workflow & Automation] Idle-Time Detection, Offline Queueing & Manual Adjustment Approval**
   Detect prolonged keyboard/mouse inactivity to pause runaway timers automatically, cache logs/screenshots locally during internet outages with seamless sync on reconnect, and allow employees to submit audited manual time corrections requiring manager approval.

3. **[Architecture & API] Eliminate Server-Side ImageMagick Dependency & Add Browser/Mobile Timers**
   Move image compression (WebP) client-side in the desktop agent and store captures in tenant-isolated S3/R2 object storage with signed URLs rather than requiring OS-level ImageMagick installs, while adding a lightweight in-browser timer for non-screenshot roles.

4. **[UX & UI] Billable vs Non-Billable Tagging, Activity Timeline & Summary Rollups**
   Add visual daily timeline bars, billable/non-billable rate flags, project/user date-range filtering, and CSV/PDF client timesheet exports directly from the Time Tracker table.

5. **[Master HRMS Integration] Bi-Directional Sync with Timesheets, Attendance, Payroll & Client Invoicing**
   Automatically roll verified tracked sessions into Master HRMS Timesheets and Attendance hours (feeding hourly payroll & overtime rules) and let Finance convert approved billable task hours directly into client invoices.
