# Time Tracker — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/time-tracker-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Time Tracker Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track work hours, timesheets, and productivity in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/time-tracker-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TimeTracker |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 619 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Project, Projects, Workflow |
| **Detected UI Actions** | View, Delete |

---

## 2. End-to-End Functional Flow Explanation

Administrators first ensure the prerequisite Project Add-On is enabled, install ImageMagick on Linux hosts if needed for screenshot processing, and configure App Site URL and screenshot Tracking Interval (in minutes) under Time Tracker System Settings. Managers create Projects, define Tasks, and assign team members. Contributors download and install the companion desktop Time Tracker Application from the setup.txt link, log in via the configured App Site URL, choose an assigned Project and Task, enter a work description, and start the timer. While active, the tracker creates a live session record and uploads interval screenshots automatically; once stopped, managers review exact durations in the Time Tracker table, open the screenshot gallery per session, or permanently purge sessions and images.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Project Add-On & Configure Site URL and Screenshot Interval"] --> B["Create Projects, Tasks & Assign Contributors"]
  B --> C["Employee Installs & Logs Into Desktop Time Tracker App"]
  C --> D["Select Assigned Project/Task, Enter Note & Start Timer"]
  D --> E["Capture & Upload Interval Screenshots While Timer Runs"]
  E --> F["Stop Timer & Auto-Calculate Total Session Duration"]
  F --> G["Manager Audits Time Table & Views/Deletes Session Screenshots"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| System Settings Configuration | Admin sets App Site URL and Tracking Interval (minutes) in Time Tracker System Settings and saves. | Persists API base endpoint and screenshot cadence parameters queried by the desktop client during login/session handshake. | Desktop client authenticates against the configured tenant URL and schedules screenshot capture timers at the specified minute interval. |
| Live Session Start | Assigned contributor logs into the desktop app, picks an assigned Project and Task, enters a session description, and clicks Start. | Authenticates user permissions against Project assignments, opens a new tracking record with server start timestamp, and initializes interval capture. | Active tracking row appears in the web Time Tracker list with Name, Project, Task, and Start Time populated. |
| Automated Interval Screenshot Capture | Configured Tracking Interval elapses during an active tracking session. | Desktop agent grabs screen frame and transmits image payload to the server where ImageMagick processes and binds the image to the session ID. | Timestamped screenshot thumbnail appends to the session's visual gallery accessible via 'View Screenshot Images'. |
| Session Completion & Audit Review | User stops the desktop timer; manager subsequently clicks 'View Screenshot Images' or 'Delete' in the Action column. | Records End Time and computes Total Time delta; View retrieves linked screenshot blobs, while Delete performs cascading removal of both DB session row and all stored image files. | Table displays finalized End Time and Total Time; screenshot viewer modal displays session evidence or permanent deletion clears record and storage. |


### Documented Data Table Schemas
- **Columns:** Name, Project, Task, Start Time, End Time, Total Time, and Action


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Time Tracker is a powerful Add-On designed to monitor and manage employee work activities through automated screenshot capture and time logging. The system allows companies to create projects with assigned tasks, while users can track their work time with detailed records and visual proof through periodic screenshots. The Add-On includes both a web-based management interface and a desktop application for real-time tracking, providing complete visibility into work activities and productivity.

### How to Install the Add-On?

To Set Up the Time Tracker Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Project Add-On, so you need to activate it first.

#### Easy Setup Process

- The Time Tracker system requires the Project section as a parent Add-On to function properly. Companies must first create projects and assign users before time tracking can begin.
- After installing the Time Tracker Add-On, you will find a setup.txt file that contains the Time Tracker Application download link and complete setup instructions for installing the tracker application on user systems. The application is just for Ubuntu and Windows; it is not for IOS.
- If screenshots are not being captured while the tracker is running, install the required ImageMagick library. For Ubuntu Linux systems, run the command “sudo apt install imagemagick” in the terminal. For Windows systems, download and install ImageMagick from the official website at https://imagemagick.org/script/download.php#windows.

### How to use the Time Tracker Add-On?


#### System Settings

- After purchasing and installing the Time Tracker Add-On, go to the sidebar of your dashboard and search for it to start using it.
- To configure the Time Tracker system, navigate to the System Settings section. Here you can set up two important settings for the entire Add-On.
- First, configure the App Site URL by copying and entering the URL that users will need to access when logging into the Time Tracker Application on their systems. This ensures all users connect to the correct server.
- Next, set the Tracking Interval by defining the period in minutes for automatic screenshot capture once the tracker is started. This determines how frequently the system will take screenshots during active tracking sessions.

- **UI Screenshot:** `time-tracker-dash1.webp` — time tracker ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash1.webp))

#### Time Tracker Management

- To view all tracking records, access the Time Tracker section, which displays a detailed list of all tracking sessions. The list page shows all tracker records in a table format with columns including Name, Project, Task, Start Time, End Time, Total Time, and Action.
- The name column shows the text entered when the tracking session was started. The Project column displays the name of the associated project, while the Task column shows the specific task being tracked. The Start Time and End Time columns show when the tracker was activated and stopped, respectively.
- The Total Time column calculates the duration between start and end times automatically. In the Action column, you can perform two main functions: View Screenshot Images and Delete.

- **UI Screenshot:** `time-tracker-dash2.webp` — time tracker ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash2.webp))

- When you click “View Screenshot Images” in the Action column, the system displays all screenshots that were captured during that specific tracking session based on the interval set in System Settings. Each screenshot can be deleted as needed while viewing them.
- When you click “Delete” in the Action column, it removes the entire tracker session record along with all associated screenshots, permanently, from the system.

- **UI Screenshot:** `time-tracker-dash3.webp` — time tracker ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash3.webp))

#### Workflow Explanation

- The typical workflow starts when a company creates a project with multiple tasks and assigns users to it. When assigned users log into the Time Tracker Application, they see their assigned tasks from the project.
- Users enter a description and start the tracker, which creates a new record in the Time Tracker section. Screenshots are then captured automatically at the intervals set in System Settings and can be viewed or deleted through the View Screenshot Images section.

- **UI Screenshot:** `time-tracker-dash4.webp` — time tracker ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Across 4 documentation images and 7 product screenshots, the web console is cleanly minimalist: a two-field System Settings panel (App Site URL, Tracking Interval) and a single tabular audit view (`Name`, `Project`, `Task`, `Start Time`, `End Time`, `Total Time`, `Action`) paired with an overlay modal gallery for inspecting captured screenshots. Most operational UX lives inside the external desktop companion app rather than an in-browser timer.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `time-tracker-dash1.webp` | time tracker | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash1.webp) |
| 2 | Time Tracker Management | `time-tracker-dash2.webp` | time tracker | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash2.webp) |
| 3 | Time Tracker Management | `time-tracker-dash3.webp` | time tracker | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash3.webp) |
| 4 | Workflow Explanation | `time-tracker-dash4.webp` | time tracker | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/time-tracker-dash/time-tracker-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 February 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Time Tracker Add-on : Time Tracker Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Time Tracker Add-on : Time Tracker Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Time Tracker Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Privacy-Safe Screenshot Blurring, Consent Indicators & Retention TTL

Add configurable PII/sensitive-window blurring, explicit on-screen capture notifications with employee opt-out deletion rights for personal windows, and automated storage retention policies (e.g., purge raw screenshots after 30/90 days) to meet GDPR and workplace surveillance laws.

### 6.2 [Workflow & Automation] Idle-Time Detection, Offline Queueing & Manual Adjustment Approval

Detect prolonged keyboard/mouse inactivity to pause runaway timers automatically, cache logs/screenshots locally during internet outages with seamless sync on reconnect, and allow employees to submit audited manual time corrections requiring manager approval.

### 6.3 [Architecture & API] Eliminate Server-Side ImageMagick Dependency & Add Browser/Mobile Timers

Move image compression (WebP) client-side in the desktop agent and store captures in tenant-isolated S3/R2 object storage with signed URLs rather than requiring OS-level ImageMagick installs, while adding a lightweight in-browser timer for non-screenshot roles.

### 6.4 [UX & UI] Billable vs Non-Billable Tagging, Activity Timeline & Summary Rollups

Add visual daily timeline bars, billable/non-billable rate flags, project/user date-range filtering, and CSV/PDF client timesheet exports directly from the Time Tracker table.

### 6.5 [Master HRMS Integration] Bi-Directional Sync with Timesheets, Attendance, Payroll & Client Invoicing

Automatically roll verified tracked sessions into Master HRMS Timesheets and Attendance hours (feeding hourly payroll & overtime rules) and let Finance convert approved billable task hours directly into client invoices.
