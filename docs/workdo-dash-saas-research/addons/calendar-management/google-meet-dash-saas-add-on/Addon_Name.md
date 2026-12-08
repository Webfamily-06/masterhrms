# Google Meet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Meet |
| **Full Marketplace Title** | Google Meet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Meet Integration for Workspace Video Meetings |
| **Slug / Product ID** | `google-meet-dash-saas-add-on` (WP ID: `3993`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #52 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 105 sales · 5/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-meet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-meet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleMeet |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 730 Words |

---

## 2. Core Add-On Function

Embeds Google Meet video conferencing orchestration directly inside WorkDo Dash SaaS via Google Cloud OAuth 2.0 and the Google Calendar API. It enables hosts to schedule video meetings with multi-user workspace invitations, automatically provisions distinct Start URLs for hosts and Join URLs for participants, tracks meeting lifecycle states, and optionally synchronizes scheduled conferences into both Google Calendar and Outlook Calendar.

### Primary Roles & Actors
- **Company Administrator (OAuth Configurator)**
- **Meeting Host / Manager**
- **Invited Participant (Staff / Client / User)**

### Key Functional Capabilities
- System Settings OAuth 2.0 integration panel capturing Client ID, Client Secret, Calendar ID (default 'primary'), copyable Authorised Redirect URI, and step-by-step Google Cloud Console setup guide
- Pre-flight configuration and OAuth authentication guard that displays a warning banner on the Manage Google Meetings page if credentials or Google sign-in are incomplete
- Meeting creation workflow with Title, Description, Start Time, Duration (minutes), Host assignment, multi-user Participant picker, and explicit lifecycle status radio buttons (Scheduled, Started, Ended, Cancelled)
- Automatic provisioning of Host Start URLs and Participant Join URLs surfaced directly as Join Meeting action buttons when invited users log into the platform
- Cross-calendar synchronization toggles automatically mirroring created Google Meet sessions onto enabled Google Calendar and Outlook Calendar add-ons
- Searchable and filterable Manage Google Meetings table displaying Title, Start Time, Duration, Host Name, Participant avatars, Status, and Join/View/Edit/Delete actions

### Cross-Module Ecosystem Touchpoints
`Account` · `Google Calendar` · `Google Meet`

---

## 3. High-Level Add-On Flow

Integration starts in System Settings > Google Meet Settings, where the administrator toggles Enable Google Meet Integration, copies the displayed Authorised Redirect URI into Google Cloud Console to generate OAuth credentials, enters the Client ID, Client Secret, and Calendar ID (defaulting to 'primary'), saves changes, and completes Google OAuth authentication. On Manage Google Meetings, the system validates active OAuth status (showing a warning banner if unauthenticated). Once connected, a host clicks Create, fills in Title, Description, Start Date/Time, Duration in minutes, Status (Scheduled, Started, Ended, Cancelled), and Participants, and saves. The backend invokes Google's Calendar/Meet API to generate a conference link with distinct host Start and participant Join URLs, optionally syncing the event to Google Calendar and Outlook Calendar if their sync toggles are enabled. All invited participants immediately see the scheduled meeting with a one-click Join Meeting button upon logging into their dashboard.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Pre-Flight OAuth Readiness Check | Host navigates to Manage Google Meetings or clicks Create before completing Google OAuth setup | Verifies presence of Client ID, Client Secret, Calendar ID, and valid OAuth access/refresh token state | Displays a prominent warning banner guiding the user to complete Google Meet Settings authentication before allowing meeting creation |
| OAuth2 Credential Persistence | Admin enables Google Meet toggle, pastes Client ID, Client Secret, and Calendar ID ('primary'), and clicks Save Changes | Stores OAuth configuration for the tenant and prepares the OAuth consent handshake using the configured Authorised Redirect URI | Confirms settings saved and enables Google account authorization |
| Meeting Provisioning & URL Generation | Host submits the Create Google Meeting form with participants, start time, duration, and status | Calls Google Calendar API with `conferenceDataVersion=1` to create a Google Meet conference, extracts host Start URL and participant Join URL, and dispatches optional sync hooks to Google Calendar and Outlook Calendar | Appends the meeting to Manage Google Meetings with participant avatars, Scheduled status badge, and live Start/Join links |
| Participant Visibility & One-Click Join | An invited user logs into WorkDo Dash SaaS and opens the Google Meetings list | Filters meetings where the user is listed as host or participant and maps appropriate URL permissions (Start vs Join) | Renders the meeting row with an active Join Meeting button launching the generated Google Meet session |


---

## 5. Changelog & Version History

- **Published:** 29 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Google Meet Add-on : Google Meet Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Google Meet Add-on : Google Meet Updated |
| `v7.8` | July 6th 2026 | Updated | Add-on : Google Meet Updated |
| `v2.9` | October 12th 2023 | Added | Add-on : Google Meet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automate Status Transitions and Support Recurring Meetings & External Guest Emails**
   Requiring hosts to manually pick Scheduled/Started/Ended/Cancelled via radio buttons leads to stale statuses, and inviting only internal platform users excludes external clients or job candidates. Automatically derive Started/Ended states from start time + duration (or Google Meet Workspace Events API), allow external attendee email addresses, and support RRULE recurring series.

2. **[Security & Compliance] Implement Per-Host OAuth Token Isolation and Automatic Refresh-Token Health Alerts**
   A single workspace-wide OAuth token makes every meeting owned by one admin account, breaking host controls (waiting room, recording ownership) for other managers and silently failing when tokens expire or are revoked. Support per-user Google OAuth connections with encrypted refresh tokens and proactive re-auth notifications.

3. **[Architecture & API] Propagate Meeting Reschedules and Cancellations to Google Calendar & Invitees**
   Editing start time or cancelling a meeting in WorkDo must PATCH/DELETE the upstream Google Calendar conference event and dispatch calendar cancellation notices rather than only mutating local database status.

4. **[Master HRMS Integration] Embed One-Click Video Conferencing into Recruitment Interviews, 1:1 Check-Ins & Training Sessions**
   In Master HRMS, expose Google Meet as a pluggable Video Provider inside Recruitment Interview Scheduling, Performance 1:1 Reviews, and LMS Live Webinars—automatically attaching generated Join URLs to candidate emails and capturing attendance/recording links back on the HR record.
