# Google Meet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-meet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Meet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to schedule and manage virtual meetings with Google Meet in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-meet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleMeet |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 730 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Google Calendar, Google Meet |
| **Detected UI Actions** | Save Changes, Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Integration starts in System Settings > Google Meet Settings, where the administrator toggles Enable Google Meet Integration, copies the displayed Authorised Redirect URI into Google Cloud Console to generate OAuth credentials, enters the Client ID, Client Secret, and Calendar ID (defaulting to 'primary'), saves changes, and completes Google OAuth authentication. On Manage Google Meetings, the system validates active OAuth status (showing a warning banner if unauthenticated). Once connected, a host clicks Create, fills in Title, Description, Start Date/Time, Duration in minutes, Status (Scheduled, Started, Ended, Cancelled), and Participants, and saves. The backend invokes Google's Calendar/Meet API to generate a conference link with distinct host Start and participant Join URLs, optionally syncing the event to Google Calendar and Outlook Calendar if their sync toggles are enabled. All invited participants immediately see the scheduled meeting with a one-click Join Meeting button upon logging into their dashboard.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Copy Redirect URI & Configure Google Cloud OAuth Credentials"] --> B["Save Client ID, Secret & Calendar ID in System Settings"]
  B --> C["Complete Google OAuth2 Authentication"]
  C --> D{"OAuth Configured & Valid?"}
  D -->|"No"| E["Display Setup Warning Banner & Block Creation"]
  D -->|"Yes"| F["Create Meeting: Title, Time, Duration, Status & Participants"]
  F --> G["Call Google API to Generate Host Start & Participant Join URLs"]
  G --> H["Sync to Google/Outlook Calendar & Show Join Button to Invitees"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pre-Flight OAuth Readiness Check | Host navigates to Manage Google Meetings or clicks Create before completing Google OAuth setup | Verifies presence of Client ID, Client Secret, Calendar ID, and valid OAuth access/refresh token state | Displays a prominent warning banner guiding the user to complete Google Meet Settings authentication before allowing meeting creation |
| OAuth2 Credential Persistence | Admin enables Google Meet toggle, pastes Client ID, Client Secret, and Calendar ID ('primary'), and clicks Save Changes | Stores OAuth configuration for the tenant and prepares the OAuth consent handshake using the configured Authorised Redirect URI | Confirms settings saved and enables Google account authorization |
| Meeting Provisioning & URL Generation | Host submits the Create Google Meeting form with participants, start time, duration, and status | Calls Google Calendar API with `conferenceDataVersion=1` to create a Google Meet conference, extracts host Start URL and participant Join URL, and dispatches optional sync hooks to Google Calendar and Outlook Calendar | Appends the meeting to Manage Google Meetings with participant avatars, Scheduled status badge, and live Start/Join links |
| Participant Visibility & One-Click Join | An invited user logs into WorkDo Dash SaaS and opens the Google Meetings list | Filters meetings where the user is listed as host or participant and maps appropriate URL permissions (Start vs Join) | Renders the meeting row with an active Join Meeting button launching the generated Google Meet session |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Google Meet Integration Add-On lets you create, schedule, and manage Google Meet video conferences directly from the platform. Once you connect your Google account through a simple one-time setup, you can schedule meetings, invite participants, assign a host, and track every meeting’s status, all without leaving the system. This makes it easy to organize virtual meetings, keep everyone informed, and manage your video calls in one place, without needing to switch between different tools.

### How To Install Add-On?

To Set Up the Google Meet Add-On, you can follow this link: Setup Add-On.

#### Integration with Multiple Add-Ons

- If the Add-Ons like Google Calendar and Outlook Calendar are enabled, and if you enable the toggle button given for Google Meet, then the meeting that has been created will be visible on Google Calendar and Outlook Calendar.

- Outlook Calendar
- Google Calendar

### How To Use Google Meet Add-On?


#### System Settings

- To activate this Add-On, navigate to the Settings page and find the Google Meet Settings section. Toggle Enable Google Meet Integration to allow meetings to be created via Google Meet.
- Before creating your OAuth credentials in Google Cloud Console, copy the redirect URL shown on this page and add it under the “Authorised redirect URIs” section while setting up your credentials.
- Once enabled, enter your Client ID, Client Secret, and Calendar ID. The Calendar ID tells the system which calendar to sync meetings with, and it’s set to “primary” by default, referring to your main Google Calendar.
- To help you generate the Client ID and Client Secret, the settings page includes a “Setup Instructions” guide with the following steps:
- After entering all required details, click the Save Changes button. Once your credentials are saved, click Authenticate to complete the OAuth connection with Google. The Authentication Status section will update to reflect whether your account is connected.

- **UI Screenshot:** `google-meet-dash1.webp` — Google Meet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash1.webp))

#### Google Meet Management

- To create a new meeting, click the “Create” button on the Manage Google Meetings page to open the Create Google Meeting form. Enter a Title for the meeting, add a Description to provide context about the agenda, and select the Start Time.
- Enter the Duration in minutes, and select the meeting Status by choosing one of the available radio button options (Scheduled, Started, Ended, or Cancelled), select Participants from the dropdown, or choose Host from the dropdown (which comes from the user management). Click “Create” to save the meeting, or “Cancel” to discard your changes.
- Before you can create a meeting, the system checks whether Google Meet integration is properly configured and authenticated. If it isn’t, a warning banner appears at the top of the Manage Google Meetings page, letting you know that the integration is not enabled and needs to be configured in Settings.
- The Manage Google Meetings page displays all scheduled meetings in a table, showing the Title, Start Time, Duration, Host Name, Participants (shown as avatars), Status, and Actions for each meeting. The Status badge can be changed directly from the list using the dropdown next to it.
- Choose the meeting Status: Scheduled (the meeting is set for a future date/time), Started (the meeting is currently in progress), Ended (the meeting has concluded), or Cancelled (the meeting has been called off).
- Use the Search Google Meetings bar to find a specific meeting, and use the Filters section to narrow the list by Status or Date Range, then click “Apply” to filter or “Clear” to reset. Toggle between list and calendar view using the icons near the top right.
- The available actions depend on the meeting status: Scheduled meetings allow Join Meeting, View, Edit, and Delete; Started meetings allow Join Meeting, View, and Delete; and Ended or Cancelled meetings allow only View and Delete.

- **UI Screenshot:** `google-meet-dash2.webp` — Google Meet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash2.webp))

#### User Management

- When you create a meeting, all invited users will automatically see the option to join the meeting when they log into the system, making it easy for participants to access meetings without needing separate invitations or meeting details.
- The meetings list page displays all scheduled meetings with columns showing Title, Start Time, Duration, Host Name, Participants, Status, and available Actions.
- You can use the Search and Filters buttons to manage your meeting list effectively. For each record, you can use the action buttons such as the Join Meeting Button to Join URL for users, View for accessing detailed meeting information, Edit the record to update any details, or Delete for removing meetings from the system.

- **UI Screenshot:** `google-meet-dash3.webp` — Google Meet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product images and 3 doc screenshots, the UI is focused and utilitarian: a guided System Settings form with a copyable redirect URI box and embedded instructions, a warning banner alert on unconfigured states, a clean Create Meeting modal featuring radio buttons for meeting status and multi-select user pickers, and a responsive RTL-ready list table displaying participant avatar stacks and inline Join/View/Edit/Delete actions.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `google-meet-dash1.webp` | Google Meet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash1.webp) |
| 2 | Google Meet Management | `google-meet-dash2.webp` | Google Meet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash2.webp) |
| 3 | User Management | `google-meet-dash3.webp` | Google Meet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-meet-dash/google-meet-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Google Meet Add-on : Google Meet Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Google Meet Add-on : Google Meet Updated
- **v7.8** (July 6th 2026) [Updated]: Add-on : Google Meet Updated
- **v2.9** (October 12th 2023) [Added]: Add-on : Google Meet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automate Status Transitions and Support Recurring Meetings & External Guest Emails

Requiring hosts to manually pick Scheduled/Started/Ended/Cancelled via radio buttons leads to stale statuses, and inviting only internal platform users excludes external clients or job candidates. Automatically derive Started/Ended states from start time + duration (or Google Meet Workspace Events API), allow external attendee email addresses, and support RRULE recurring series.

### 6.2 [Security & Compliance] Implement Per-Host OAuth Token Isolation and Automatic Refresh-Token Health Alerts

A single workspace-wide OAuth token makes every meeting owned by one admin account, breaking host controls (waiting room, recording ownership) for other managers and silently failing when tokens expire or are revoked. Support per-user Google OAuth connections with encrypted refresh tokens and proactive re-auth notifications.

### 6.3 [Architecture & API] Propagate Meeting Reschedules and Cancellations to Google Calendar & Invitees

Editing start time or cancelling a meeting in WorkDo must PATCH/DELETE the upstream Google Calendar conference event and dispatch calendar cancellation notices rather than only mutating local database status.

### 6.4 [Master HRMS Integration] Embed One-Click Video Conferencing into Recruitment Interviews, 1:1 Check-Ins & Training Sessions

In Master HRMS, expose Google Meet as a pluggable Video Provider inside Recruitment Interview Scheduling, Performance 1:1 Reviews, and LMS Live Webinars—automatically attaching generated Join URLs to candidate emails and capturing attendance/recording links back on the HR record.
