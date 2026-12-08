# Jitsi Meet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/jitsi-meet-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Jitsi Meet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Jitsi Meet integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/jitsi-meet-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=JitsiMeet |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 911 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Create, Search, View, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Settings -> Jitsi Meet Settings, which presents two configuration forms: Jitsi JaaS (JaaS App ID, JaaS API Key, and JaaS Private Key obtained from jaas.8x8.vc) and Self-Host (custom server URL, auth, and policies), while Public Jitsi works immediately with zero credentials. Within the Jitsi Meet workspace, users navigate across standard Jitsi Meet Management, Jitsi JaaS Meet (gated by an account authorization check), and Jitsi Self-Hosted (gated by a server setup check). Clicking Create opens the scheduling modal to input meeting title, multi-select participants, start date/time, and duration; saving generates differentiated Start and Join URLs and adds the session to the searchable List/Grid table where hosts update meeting statuses (Scheduled/Started/Ended/Cancelled or Waiting/Active/Complete), view meeting details, launch directly via Join Meeting, or delete cancelled entries.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Select Mode Public JaaS or Self-Hosted"] --> B["Configure JaaS Keys or Self-Host Server in Settings"]
  B --> C{"Mode Authorized and Configured"}
  C -->|"No"| D["Show Setup Required Instruction Gate"]
  C -->|"Yes"| E["Click Create Set Title Participants Time Duration"]
  E --> F["Generate Start and Join URLs Save Meeting"]
  F --> G["Display in Searchable List or Grid Table"]
  G --> H["Update Status Join Meeting View or Delete"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| JaaS & Self-Hosted Credential Setup | Admin fills JaaS App ID, API Key, Private Key or Self-Host server settings under System Settings -> Jitsi Meet Settings and saves | Stores deployment-mode credentials (including RSA Private Key required for JaaS RS256 JWT signing) and clears unconfigured state flags | Saves configuration and unlocks Jitsi JaaS Meet and Jitsi Self-Hosted scheduling workspaces |
| Unconfigured Mode Guardrail | User opens Creating Jitsi JaaS Meet or Managing Jitsi Self-Hosted prior to completing Settings authorization | Pre-flight check detects missing JaaS authorization or empty Self-Hosted server configuration | Blocks creation and displays an explicit instruction banner (e.g., You haven't authorized your JaaS account / You haven't set up your Jitsi self-hosted configuration) |
| Meeting Scheduling & URL Generation | Organizer clicks Create, enters Title, selects multi-select Participants, sets Start Date/Time and Duration, and saves | Generates unique room slug plus host Start URL (signed with moderator JWT for JaaS/self-hosted) and participant Join URL, persisting the record with initial Scheduled or Waiting status | Adds the scheduled meeting row to the table (Title, Participants, Meeting Date/Time, Duration, Status, Action) and refreshes List/Grid view |
| Inline Status Transition | Host selects a new status from the Status column dropdown (Scheduled -> Started -> Ended or Cancelled) | Updates meeting lifecycle state in the database to reflect live room status | Immediately reflects the updated status badge across list and grid views for all participants |
| One-Click Join, View & Delete Actions | User clicks Join Meeting, View, or Delete in the Action column | Resolves the authenticated meeting room URL (with role-appropriate JWT if JaaS), opens the detail modal, or purges the scheduled meeting record | Navigates user straight into the live Jitsi audio/video room, opens full meeting info, or removes the cancelled meeting from the list |


### Documented Data Table Schemas
- **Columns:** Title, Participants, Meeting Date/Time, Duration, Status, and Action
- **Columns:** Title, Participants, Meeting Date/Time, Duration, Status (Waiting, Active, Complete), and Action


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Jitsi Meet is a comprehensive video conferencing software that allows you to create, manage, and host online meetings. The software provides flexible meeting solutions through different hosting options, including JaaS (Jitsi as a Service) and self-hosted configurations. You can schedule meetings, invite participants, track meeting status, and view meetings in both list and calendar formats. The system requires proper configuration through System Settings before you can create and manage meetings.

### How To Install the Add-On?

To Set Up the Jitsi Meet Add-On you can follow this link: Setup Add-On.

### How to use the Jitsi Meet Add-On?


#### System Settings

- Before using the Jitsi Meet functionality, you need to configure your meeting settings. The System Settings Section provides two configuration options for your meeting setup.
- To configure Jitsi Meet, navigate to System Settings and select Jitsi Meet Settings. You will see two configuration forms: Jitsi JaaS and Self-Host.
- For Jitsi JaaS configuration, fill in the JaaS App ID, JaaS API Key, and JaaS Private Key fields. These credentials connect your system to Jitsi’s cloud service.
- To generate your JaaS credentials, you can follow this link https://jaas.8×8.vc/
- For Self Host configuration, enable the Self Host toggle and complete the Self Host field that appears when the mode is activated. This option allows you to use your own Jitsi server.
- To learn how to configure and set up a self-hosted Jitsi server, refer to this guide and follow the steps provided: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-quickstart/

- **UI Screenshot:** `jitsi-meet1.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet1.webp))

#### Jitsi Meet Management

- To create a new meeting, click the “Create” button at the top of the page. Enter the meeting title, select users from the multi-select dropdown for Participants, set the start date and time, and specify the duration in minutes. After saving the meeting, the system automatically generates a Start URL action for the host and a Join meeting action for all Participants.
- The list page displays all meetings in a table format with columns for Title, Participants, Meeting Date/Time, Duration, Status, and Action. Use the toggle between list view and grid view.
- The Status column displays a dropdown menu with status options including Scheduled, Started, Ended, and Cancelled.
- In the Action column of the table, you can view detailed information about a meeting or delete a meeting. Join meeting (by clicking this action, you navigate to the meeting)
- To filter your meetings, click the “Filters” button to expand the available options. You can use the Status dropdown (Scheduled, Started, Ended, and Cancelled) or the Participants dropdown (comes from the user section). Choose a date range. Click the “Apply” button to activate the filters, or choose “Clear” to reset all filters and start over.
- When you select a specific user, the system displays all meetings that include that user as an invitee. For each of these meetings, the Join URL is shown, allowing the user to quickly access their meeting link. This view also shows the status and details of each meeting the user is associated with.
- The Start URL is intended for the meeting host to start the session, while the Join URL is provided to all invited participants. Both URLs are generated automatically when the meeting is created and can be copied or shared as needed.

- **UI Screenshot:** `jitsi-meet2.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet2.webp))

- **UI Screenshot:** `jitsi-meet3.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet3.webp))

- **UI Screenshot:** `jitsi-meet4.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet4.webp))

- **UI Screenshot:** `jitsi-meet5.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet5.webp))

#### Creating Jitsi JaaS Meet

- Before using Jitsi JaaS Meet, you need to authorize your Jitsi JaaS account. If you haven’t authorized your account, you will see an instruction message: “You haven’t authorized your Jitsi JaaS account to create a Jitsi Meeting. Click the button below to authorize.” Complete the authorization process first.
- Once authorized, click the “Create” button to schedule a new meeting. Fill in the meeting title, select users from the multi-select dropdown, set the start date and time, and enter the duration in minutes.
- The list page shows all JaaS meetings with columns for Title, Participants, Meeting Date/Time, Duration, Status (Waiting, Active, Complete), and Action. Use Search to find specific data.
- Available actions include View to see meeting details, Delete to remove meetings, and Join meeting (by clicking this action, you navigate to the meeting).
- When you select a specific user in the system, you can view a list of all meetings that include that user as an invitee. For each of these meetings, the Join URL is displayed, allowing you to quickly access and share the link that the user can use to join the meeting. This makes it easy to track and manage meeting participation for individual users.

- **UI Screenshot:** `jitsi-meet6.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet6.webp))

- **UI Screenshot:** `jitsi-meet7.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet7.webp))

#### Managing Jitsi Self-Hosted

- To use self-hosted Jitsi meetings, you must first configure your Jitsi server. If it isn’t set up, you’ll see the message: “You haven’t set up your Jitsi self-hosted configuration to create a meeting.” Complete the server setup in System Settings to enable meeting creation.
- After setup, click “Create” to schedule a meeting. Enter the title, select users from the multi-select field, choose start date and time, and set duration in minutes.
- The list page displays meetings with Title, Participants, Meeting Date/Time, Duration, Status (Scheduled, Started, Ended, and Cancelled), and Action columns. The search bar helps you find and download meeting information.
- Action options include View for meeting details, Delete to remove meetings, or join a meeting. By clicking this action, you navigate to the meeting.
- When you select a specific user in the system, you will see a list of all meetings that include that user as an invitee. For each of these meetings, the Join URL is displayed so you can easily access and share the link that the user can use to join the meeting.

- **UI Screenshot:** `jitsi-meet8.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 10 product screenshots and 8 documentation images, Jitsi Meet delivers one of the most structured conferencing interfaces in the suite. System Settings cleanly splits Jitsi JaaS and Self-Host credential forms, while the operational workspace features three sub-views (Standard/Public, JaaS, Self-Hosted) offering List/Grid layout toggles, top search bars, inline Status dropdowns, and clean 6-column tables (Title, Participants, Meeting Date/Time, Duration, Status, Action). Notice an inconsistency between status vocabularies across sub-views (Scheduled/Started/Ended/Cancelled in Public & Self-Hosted vs Waiting/Active/Complete in JaaS) and no embedded inline iframe room view or Edit action listed in the Action column.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `jitsi-meet1.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet1.webp) |
| 2 | Jitsi Meet Management | `jitsi-meet2.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet2.webp) |
| 3 | Jitsi Meet Management | `jitsi-meet3.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet3.webp) |
| 4 | Jitsi Meet Management | `jitsi-meet4.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet4.webp) |
| 5 | Jitsi Meet Management | `jitsi-meet5.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet5.webp) |
| 6 | Creating Jitsi JaaS Meet | `jitsi-meet6.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet6.webp) |
| 7 | Creating Jitsi JaaS Meet | `jitsi-meet7.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet7.webp) |
| 8 | Managing Jitsi Self-Hosted | `jitsi-meet8.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/jitsi-meet/jitsi-meet8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 03 July 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.5** (July 14th 2025) [Added]: Add-on : Jitsi Meet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Unify Status Taxonomy, Add Edit Action & Embedded Jitsi IFrame Mode

Standardize meeting statuses cleanly across Public, JaaS, and Self-Hosted views, add a missing Edit/Reschedule action to the Action column, and offer an optional in-portal embedded Jitsi Meet IFrame view so users do not get bounced out to external tabs.

### 6.2 [Security & Compliance] Short-Lived Per-User RS256 JWT Tokens & Waiting Lobby Enforcement

Generate per-click, short-lived RS256 JWT tokens binding each logged-in user's exact display name, avatar, and moderator boolean (true only for host) for JaaS and Prosody-backed Self-Hosted servers, preventing shared Join URLs from granting unauthorized moderator rights or allowing anonymous room bombing.

### 6.3 [Architecture & API] JaaS Webhook Listener for Automated Status & Attendance Sync

Ingest JaaS/Jitsi participant-joined, participant-left, and room-destroyed webhooks to transition statuses automatically (Scheduled -> Active -> Ended) and record exact participant attendance durations instead of relying on manual dropdown changes.

### 6.4 [Workflow & Automation] Calendar (.ICS) Invites, External Guest Emails & Pre-Meeting Reminders

Currently the participant picker only selects existing workspace users; add external email guest invitations (vital for job interviews and client demos), automated .ICS calendar attachment emails, and 15-minute pre-meeting reminder notifications.

### 6.5 [Master HRMS Integration] Privacy-First Self-Hosted Interviews, 1:1 Reviews & Grievance Hearings

Integrate Self-Hosted/JaaS Jitsi Meet natively into Master HRMS Recruitment Interviews, Performance Appraisal 1:1s, and Confidential HR Grievance Hearings so organizations in regulated sectors (healthcare, government, banking) can host auto-provisioned, data-sovereign video sessions directly from applicant or employee profiles.
