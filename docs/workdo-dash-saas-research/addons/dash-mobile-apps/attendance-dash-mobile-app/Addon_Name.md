# Attendance — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Attendance |
| **Full Marketplace Title** | Attendance – Dash Mobile App |
| **SEO Positioning Headline** | Mobile Time Tracking and Employee Attendance Application |
| **Slug / Product ID** | `attendance-dash-mobile-app` (WP ID: `11721`) |
| **Primary Category** | Dash Mobile Apps (`dash-mobile-apps`) |
| **All Categories** | Dash Mobile Apps |
| **Catalog Popularity Rank** | #38 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 129 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 10 April 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/attendance-dash-mobile-app/ |
| **Official Documentation** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/attendance-app-dash/attendance-app-dash.apk |
| **Captured Media Assets** | 8 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 952 Words |

---

## 2. Core Add-On Function

Serves as the native Flutter Android and iOS employee self-service companion to WorkDo Dash SaaS's HRM and Attendance modules, replacing manual paper registers and desktop-only clock-ins with fast mobile time capture. It empowers on-site, remote, and field employees to perform multiple daily check-ins and check-outs (positioned for GPS geofencing and biometric/face validation), submit and track leave requests with live leave balances, read instant HR announcements, and manage their own profiles while feeding clean attendance logs directly into web HR and payroll.

### Primary Roles & Actors
- **On-Site / Field / Remote Employee**
- **HR Manager / Attendance Administrator**
- **Leave Approver / Line Manager**
- **Mobile Build & Deployment Engineer (Flutter)**

### Key Functional Capabilities
- One-tap mobile Check-In and Check-Out supporting multiple punches per day, shift/break/overtime alignment, and GPS/biometric verification positioning for fraud-resistant time capture
- Integrated Leave Management enabling employees to view live leave balances and leave history, submit new leave requests, and receive approval status updates on mobile
- Instant HR Announcements feed delivering company-wide news, department alerts, and attendance reminders directly to employee devices
- Self-service Profile & Settings management allowing employees to edit personal details, contact info, passwords, and workspace preferences synced to the backend
- Cross-platform Flutter codebase (Android APK/AAB and iOS Runner) configurable for white-label enterprise deployment (custom app icon, app name, bundle/package ID, and tenant API `baseUrl`)

### Cross-Module Ecosystem Touchpoints
`Project` · `Assets`

---

## 3. High-Level Add-On Flow

Deployment begins with a developer following the Flutter App Setup & Installation Guide: installing the Flutter SDK and configuring Windows PATH (`flutter doctor`), generating Android `mipmap-*` and iOS `Assets.xcassets` icons, updating the app display name (`AndroidManifest.xml` and `info.plist`), refactoring Android `applicationId` (`build.gradle`) and iOS `Bundle Identifier` (Xcode `Runner.xcworkspace`), pointing `baseUrl` in `lib/utils/base_api/` to the WorkDo Dash SaaS server URL, and compiling release builds. At runtime, employees authenticate against their WorkDo tenant API to land on the attendance home screen. Throughout the workday, employees tap Check-In / Check-Out (multiple entries per day supported) to log attendance timestamps (with location/biometric validation where configured), browse real-time HR Announcements, inspect leave balances and submit Leave Requests for HR approval, and update profile or password settings—all synchronized back to WorkDo HRM and Payroll portals.

```mermaid
flowchart TD
  A["Configure Flutter SDK, Icons, Bundle ID & Tenant baseUrl"] --> B["Build & Distribute White-Label Android/iOS Attendance App"]
  B --> C["Employee Authenticates Against WorkDo Dash SaaS API"]
  C --> D{"Select Mobile HR Workflow"}
  D -->|"Time Capture"| E["Tap Check-In/Out with Shift & GPS/Bio Validation"]
  D -->|"Time Off"| F["Check Leave Balances & Submit Leave Request"]
  D -->|"Updates & Profile"| G["Read HR Announcements or Edit Profile/Password"]
  E --> H["Sync Attendance & Leave Data to Web HRM & Payroll"]
  F --> H
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Mobile Session Authentication | Employee launches the white-labeled Flutter app and logs in with workspace credentials | Calls configured `baseUrl` authentication endpoint, validates credentials and active employee status, and caches bearer session token locally | Opens the employee dashboard showing current shift/punch state, leave balance summary, and recent announcements |
| Multi-Punch Check-In / Check-Out Execution | Employee taps Check-In or Check-Out inside the Attendance screen | Captures device timestamp (and optional GPS coordinates/biometric verification), POSTs punch payload to the WorkDo HRM attendance API, and calculates elapsed work duration | Flips live punch button state (Clocked In / Clocked Out), appends the punch to daily attendance logs, and updates the web HR attendance portal in real time |
| Mobile Leave Request Submission | Employee selects leave type, date range, and reason in Leave Management and taps Submit | Validates remaining leave balance and date bounds via backend API and creates a Pending leave application | Displays the newly submitted request in mobile Leave History with Pending status and routes it to the HR/Manager approval queue |
| HR Announcement Sync & Profile Edit | HR publishes an announcement on the web portal, or employee updates contact info/password in Settings | Fetches unread HR announcements via API or persists validated profile/password mutations back to the user record | Renders instant company/department updates in the employee's mobile feed or confirms profile update success |


---

## 5. Changelog & Version History

- **Published:** 10 April 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Biometric Attendance Add-on : Biometric Attendance Updated |
| `v8.2` | September 9th 2026 | Updated | Improvements in Attendance Mobile App : Attendance Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Biometric Attendance Add-on : Biometric Attendance Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Implement Server-Verified Geofencing, Mock-Location Detection & Device Binding**
   While marketing copy highlights fraud-resistant GPS geofencing and face/bio verification, client-side Flutter coordinates can easily be spoofed with fake-GPS apps without server-side attestation. Add Android Play Integrity / iOS App Attest checks, mock-location rejection, optional liveness-checked selfie capture, and per-employee device-ID binding with admin reset controls.

2. **[Architecture & API] Replace Manual Source Editing with Multi-Tenant Dynamic Workspace Discovery & Offline Queueing**
   Forcing every SaaS tenant to install Flutter SDK, edit `lib/utils/base_api/baseUrl`, rename bundle IDs, and compile separate store binaries is unsustainable for SaaS scale. Ship a single signed store app with company workspace domain/QR login (or CI/CD Fastlane white-label pipelines), plus an encrypted SQLite offline punch queue that reconciles monotonic timestamps when field workers regain connectivity.

3. **[Workflow & Automation] Add Manager Push-Approval Actions, Punch Regularization & Shift-Start Geofence Reminders**
   Field employees frequently forget to punch out, and managers need to approve leave/regularization requests on the go. Add local/push notifications 5 minutes before shift start/end, an in-app 'Request Missed Punch Correction' flow with reason/evidence, and one-swipe Manager Leave/Overtime approvals.

4. **[Master HRMS Integration] Unify All Five Separate Flutter Apps Into One Modular Master HRMS Super-App**
   Maintaining five disconnected WorkDo mobile apps (Attendance, Project Management, Sales, Lead Management, Support Ticket) forces employees to install and log into multiple apps. In Master HRMS, build a single unified mobile companion whose navigation tabs dynamically activate based on each employee's RBAC permissions (Attendance, Leave, Payslips, Rotas, Approvals, HR Tickets, Projects, Notices).
