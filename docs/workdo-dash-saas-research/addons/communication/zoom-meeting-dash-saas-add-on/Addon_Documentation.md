# Zoom Meeting — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zoom-meeting-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Zoom Meeting – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to schedule and manage online meetings with Zoom in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/zoom-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZoomMeeting |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 718 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Google Calendar, Zoom |
| **Detected UI Actions** | Save Changes, Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in System Settings > Zoom Meeting Settings, where an administrator toggles Enable Zoom Integration, enters the Zoom Account ID, Client ID, and Client Secret following the embedded Setup Instructions, and clicks Save Changes (optionally enabling Google Calendar or Outlook Calendar sync toggles if those add-ons are active). In daily operation, users navigate to Manage Zoom Meetings—where the system validates active API configuration and renders a warning banner if unconfigured—then click Create to fill Title, Password, Start Time, Duration, Description, Invitees, and video/waiting-room/recording toggles. Upon submission, Dash SaaS authenticates via Zoom OAuth, calls the Zoom Create Meeting API, stores the returned Host Start URL and Participant Join URL, pushes the event to linked calendars, and exposes role-appropriate Start/Join/View/Edit/Delete controls in both the Meetings List table and Calendar View.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Zoom Integration & Save Account ID, Client ID, Secret"] --> B["Check API Configuration Gate on Manage Zoom Meetings"]
  B --> C["Open Create Form: Title, Invitees, Duration, Password & Media Toggles"]
  C --> D["Authenticate via Zoom OAuth & Call Create Meeting API"]
  D --> E["Persist Host Start URL & Participant Join URL"]
  E --> F["Sync Event to Google Calendar & Outlook Calendar Add-Ons"]
  E --> G["Display in List View & Month/Week/Day Calendar Views"]
  G --> H["Host Clicks Start URL / Invitees Click Join URL"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zoom API Configuration | Admin toggles Enable Zoom Integration, fills Account ID, Client ID, and Client Secret, and clicks Save Changes | Persists Zoom OAuth credentials in workspace settings and activates the Zoom integration flag for downstream meeting screens | Confirms settings saved and clears the unconfigured warning banner across the Manage Zoom Meetings module |
| Pre-Creation Configuration Guard | User opens Manage Zoom Meetings when Zoom API credentials are missing or integration toggle is disabled | Evaluates stored Zoom configuration completeness and toggle state prior to rendering creation controls | Displays a prominent warning banner at the top of the page preventing broken meeting creation until setup is completed |
| Meeting Creation & URL Generation | User submits the Create Zoom Meeting form with Title, Duration, Invitees, Password, and Waiting Room/Recording toggles | Requests an OAuth access token from Zoom, posts meeting payload to Zoom REST API, stores returned Start/Join URLs, and dispatches calendar sync hooks if Google/Outlook Calendar toggles are enabled | Adds the scheduled meeting row to the list table and calendar grid, and makes the Join link automatically visible in every invited user's portal |
| Calendar Navigation & Date Inspection | User switches between Month, Week, Day, and Today controls or clicks a specific calendar date | Queries scheduled meeting records for the selected date window and filters events matching the highlighted day | Highlights the selected date and renders that day's scheduled Zoom meetings with quick Start/Join/View actions |
| Meeting Modification or Cancellation | Host clicks Edit or Delete on an existing meeting row in Manage Zoom Meetings | Invokes Zoom PATCH or DELETE meeting endpoints to synchronize time/security changes or cancel the remote room before updating local records | Updates or removes the meeting record in both List and Calendar views and revokes obsolete Join links |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Zoom Meeting Integration system is a comprehensive video conferencing management platform that seamlessly connects your business operations with Zoom’s video conferencing services. This system allows you to configure Zoom API credentials through system settings and create, manage, and schedule Zoom meetings directly from your software platform. The integration enables automatic meeting creation, user invitation management, and calendar-based meeting visualization. Users can join meetings directly through the system when logged in, and administrators can track meeting participation, duration, and status through comprehensive reporting and calendar views.

### How To Install Add-On?

To Set Up the Zoom Meeting Add-On, you can follow this link: Setup Add-On.

#### Integration With Multiple Add-Ons

- If the Add-Ons like Google Calendar and Outlook Calendar are enabled, and if you enable the toggle button given for Zoom meeting, then the meeting that has been created will be visible on Google Calendar and Outlook Calendar.

- Google Calendar
- Outlook Calendar

### How To Use Zoom Meeting Add-On?


#### Setting configuration

- To activate this Add-On, navigate to the settings page and find the Zoom Meeting Settings section. Toggle Enable Zoom Integration to allow meetings to be created via Zoom.
- Once enabled, enter your Zoom Client ID, Client Secret, and Account ID in the fields provided.
- To help you generate these credentials, the settings page includes a “Setup Instructions” guide with the following steps:
- After entering all required details, click the Save Changes button to apply the updates and start using Zoom for your meetings.

- **UI Screenshot:** `zoom-meeting-dash1.webp` — Zoom Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash1.webp))

#### Manage Zoom Meetings

- To create a new meeting, click the “Create” button on the Manage Zoom Meetings page to open the Create Zoom Meeting form. Enter a Title for the meeting, add a Meeting Password if needed, and select the Start Time.
- Enter the Duration in minutes, add a Description to provide context about the agenda, and toggle Host Video, Participant Video, Waiting Room, and Recording on or off as needed. Select Participants from the dropdown, or choose Host from the dropdown (which comes from the user management). Select the meeting Status by choosing one of the available radio button options (Scheduled, Started, Ended, or Cancelled).
- Before you can create a meeting, the system checks whether Zoom integration is properly configured and enabled. If it isn’t, a warning banner appears at the top of the Manage Zoom Meetings page, letting you know that Zoom Meeting Integration is not enabled and needs to be configured in Settings.
- In calendar view, navigate using the arrow buttons, the Today button, or the Month, Week, and Day view toggles. Clicking on a date highlights it and displays that day’s meetings in the panel on the right, showing “No meetings on this date” if none are scheduled.
- The Manage Zoom Meetings page displays all scheduled meetings in a table, showing the Title, Start Time, Duration, Host Name, Participants (shown as avatars), Status, and Actions for each meeting. The Status badge can be changed directly from the list using the dropdown next to it.
- Choose the meeting Status: Scheduled (the meeting is set for a future date/time), Started (the meeting is currently in progress), Ended (the meeting has concluded), or Cancelled (the meeting has been called off).
- Use the Search Zoom Meetings bar to find a specific meeting, and use the Filters section to narrow the list by Status or Date Range, then click “Apply” to filter or “Clear” to reset.
- The available actions depend on the meeting status: Scheduled meetings allow Join/Start Meeting, View, Edit, and Delete; Started meetings allow Join Meeting, View, and Delete; and Ended or Cancelled meetings allow only View and Delete.

- **UI Screenshot:** `zoom-meeting-dash2.webp` — Zoom Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash2.webp))

#### Enhanced User Management & Meeting Controls

- When you add a meeting, the invited users will automatically see the option to join the meeting when they log into the system, making it easy for participants to access the meeting without needing to remember separate meeting details.
- The meetings list page displays all scheduled meetings with columns showing Title, Invitees, Meeting Date/Time, Duration, URL (including both Start URL for hosts and Join URL for participants), Status, and available Actions.
- You can use the Search and Filters buttons to manage your meeting list effectively. For each record, you can use the action buttons to Start the meeting, Join the meeting, access detailed meeting information, Edit the record to update any details, or Delete to remove meetings from the system.

- **UI Screenshot:** `zoom-meeting-dash3.webp` — Zoom Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 6 product screenshots and 3 documentation screenshots (updated through v8.3 with responsive UI and RTL support), the UI comprises a Settings panel with embedded Setup Instructions, a Manage Zoom Meetings data table (Title, Invitees, Meeting Date/Time, Duration, Start/Join URLs, Status, and Actions with Search/Filter bar), a creation modal featuring toggle switches for Host Video/Participant Video/Waiting Room/Recording, and an interactive Month/Week/Day calendar pane.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting configuration | `zoom-meeting-dash1.webp` | Zoom Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash1.webp) |
| 2 | Manage Zoom Meetings | `zoom-meeting-dash2.webp` | Zoom Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash2.webp) |
| 3 | Enhanced User Management & Meeting Controls | `zoom-meeting-dash3.webp` | Zoom Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoom-meeting-dash/zoom-meeting-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Zoom Meeting Add-on : Zoom Meeting Updated
- **v7.8** (July 6th 2026) [Updated]: Add-on : Zoom Meeting Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : ZoomMeeting Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Zoom Webhook Listener for Live Status, Attendance & Recordings

Implement verified Zoom Webhook endpoints (meeting.started, meeting.ended, meeting.participant_joined, recording.completed) so meeting statuses update automatically, actual participant attendance durations are logged, and cloud recording links attach directly to the meeting record.

### 6.2 [Master HRMS Integration] Auto-Provision Interview & Appraisal Links from Recruitment and Performance

Expose an internal Video Conferencing Service hook in Master HRMS so scheduling a Candidate Interview, Onboarding Orientation, or 1-on-1 Performance Review automatically generates a Zoom meeting, attaches external candidate email invites (not just internal ERP users), and embeds ICS calendar invites.

### 6.3 [Security & Compliance] Credential Test Button & Per-Host Multi-License Pool Support

Add a live 'Test Connection' OAuth handshake check in Settings and allow mapping multiple licensed Zoom host emails per workspace instead of a single shared Account ID host, avoiding Zoom's concurrent-meeting collision limit when two managers host simultaneous interviews.

### 6.4 [UX & UI] Timezone-Aware Scheduling & External Guest Invitations

Support explicit IANA timezone selectors on the Create Meeting form (auto-converting to each invitee's profile timezone in Calendar View) and allow entering external email addresses for candidates, clients, and vendors alongside internal users.
