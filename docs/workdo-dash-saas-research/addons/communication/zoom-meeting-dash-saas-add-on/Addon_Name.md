# Zoom Meeting — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Zoom Meeting |
| **Full Marketplace Title** | Zoom Meeting – Dash SaaS Add-On |
| **SEO Positioning Headline** | Zoom Meeting Integration for Business Video Conferencing |
| **Slug / Product ID** | `zoom-meeting-dash-saas-add-on` (WP ID: `2928`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #41 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 124 sales · 4.8/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/zoom-meeting-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/zoom-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZoomMeeting |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 718 Words |

---

## 2. Core Add-On Function

Zoom Meeting integrates Zoom's Server-to-Server OAuth video conferencing API directly into WorkDo Dash SaaS, enabling teams to schedule, organize, launch, and join virtual meetings without leaving the ERP. Administrators configure organization-wide Zoom credentials once, after which staff can schedule password-protected meetings, invite internal users, and visualize schedules across both tabular and calendar interfaces. Its native bridge to Google Calendar and Outlook Calendar ensures video conferencing sessions stay visible across external enterprise calendars.

### Primary Roles & Actors
- **Company Administrator**
- **HR Recruiter / Interview Coordinator**
- **Project Manager / Team Lead**
- **Invited Employees & Meeting Participants**

### Key Functional Capabilities
- Centralized Zoom Server-to-Server OAuth API configuration using Account ID, Client ID, and Client Secret with inline Setup Instructions and an enable/disable master toggle
- Meeting scheduling form supporting custom Title, start date/time, Duration (minutes), agenda Description, optional Meeting Password, and multi-user participant selection
- Granular Zoom room security and media toggles during creation: Host Video, Participant Video, Waiting Room, and Cloud/Local Recording
- Automatic generation and role-aware display of Host Start URL versus Participant Join URL directly in invited users' dashboards
- Dual List View (with Search and Filters) and interactive Calendar View (Month, Week, Day, Today navigation) with cross-sync toggles for Google Calendar and Outlook Calendar add-ons

### Cross-Module Ecosystem Touchpoints
`Account` · `Google Calendar` · `Zoom`

---

## 3. High-Level Add-On Flow

Setup starts in System Settings > Zoom Meeting Settings, where an administrator toggles Enable Zoom Integration, enters the Zoom Account ID, Client ID, and Client Secret following the embedded Setup Instructions, and clicks Save Changes (optionally enabling Google Calendar or Outlook Calendar sync toggles if those add-ons are active). In daily operation, users navigate to Manage Zoom Meetings—where the system validates active API configuration and renders a warning banner if unconfigured—then click Create to fill Title, Password, Start Time, Duration, Description, Invitees, and video/waiting-room/recording toggles. Upon submission, Dash SaaS authenticates via Zoom OAuth, calls the Zoom Create Meeting API, stores the returned Host Start URL and Participant Join URL, pushes the event to linked calendars, and exposes role-appropriate Start/Join/View/Edit/Delete controls in both the Meetings List table and Calendar View.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Zoom API Configuration | Admin toggles Enable Zoom Integration, fills Account ID, Client ID, and Client Secret, and clicks Save Changes | Persists Zoom OAuth credentials in workspace settings and activates the Zoom integration flag for downstream meeting screens | Confirms settings saved and clears the unconfigured warning banner across the Manage Zoom Meetings module |
| Pre-Creation Configuration Guard | User opens Manage Zoom Meetings when Zoom API credentials are missing or integration toggle is disabled | Evaluates stored Zoom configuration completeness and toggle state prior to rendering creation controls | Displays a prominent warning banner at the top of the page preventing broken meeting creation until setup is completed |
| Meeting Creation & URL Generation | User submits the Create Zoom Meeting form with Title, Duration, Invitees, Password, and Waiting Room/Recording toggles | Requests an OAuth access token from Zoom, posts meeting payload to Zoom REST API, stores returned Start/Join URLs, and dispatches calendar sync hooks if Google/Outlook Calendar toggles are enabled | Adds the scheduled meeting row to the list table and calendar grid, and makes the Join link automatically visible in every invited user's portal |
| Calendar Navigation & Date Inspection | User switches between Month, Week, Day, and Today controls or clicks a specific calendar date | Queries scheduled meeting records for the selected date window and filters events matching the highlighted day | Highlights the selected date and renders that day's scheduled Zoom meetings with quick Start/Join/View actions |
| Meeting Modification or Cancellation | Host clicks Edit or Delete on an existing meeting row in Manage Zoom Meetings | Invokes Zoom PATCH or DELETE meeting endpoints to synchronize time/security changes or cancel the remote room before updating local records | Updates or removes the meeting record in both List and Calendar views and revokes obsolete Join links |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Zoom Meeting Add-on : Zoom Meeting Updated |
| `v7.8` | July 6th 2026 | Updated | Add-on : Zoom Meeting Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : ZoomMeeting Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Zoom Webhook Listener for Live Status, Attendance & Recordings**
   Implement verified Zoom Webhook endpoints (meeting.started, meeting.ended, meeting.participant_joined, recording.completed) so meeting statuses update automatically, actual participant attendance durations are logged, and cloud recording links attach directly to the meeting record.

2. **[Master HRMS Integration] Auto-Provision Interview & Appraisal Links from Recruitment and Performance**
   Expose an internal Video Conferencing Service hook in Master HRMS so scheduling a Candidate Interview, Onboarding Orientation, or 1-on-1 Performance Review automatically generates a Zoom meeting, attaches external candidate email invites (not just internal ERP users), and embeds ICS calendar invites.

3. **[Security & Compliance] Credential Test Button & Per-Host Multi-License Pool Support**
   Add a live 'Test Connection' OAuth handshake check in Settings and allow mapping multiple licensed Zoom host emails per workspace instead of a single shared Account ID host, avoiding Zoom's concurrent-meeting collision limit when two managers host simultaneous interviews.

4. **[UX & UI] Timezone-Aware Scheduling & External Guest Invitations**
   Support explicit IANA timezone selectors on the Create Meeting form (auto-converting to each invitee's profile timezone in Calendar View) and allow entering external email addresses for candidates, clients, and vendors alongside internal users.
