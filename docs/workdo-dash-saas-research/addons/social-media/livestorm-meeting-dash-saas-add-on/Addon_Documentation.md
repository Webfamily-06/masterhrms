# Livestorm Meeting — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/livestorm-meeting-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Livestorm Meeting – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Livestorm Meeting integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/livestorm-meeting-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LivestormMeeting |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 588 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Workflow |
| **Detected UI Actions** | Save Changes, Create, Edit, Delete, View, Filter |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Settings -> Livestorm Meeting where the administrator enables the integration toggle, pastes their Livestorm API Token (following the Credentials Generation Guide), and saves changes. During operations, organizers first open Manage Livestorm Meetings and click Create to define a parent Livestorm Event—entering the event title, selecting invited users from the User Management dropdown, and assigning an Owner email address—then use keyword search plus Status (Not Scheduled/Not Started/Scheduled/Upcoming) and User filters (Apply/Clear) to monitor their event portfolio. Next, under Manage Livestorm Sessions, organizers click Create to schedule individual live sessions under an event with session title and start date/time, and monitor all sessions in a structured table showing Session Name, Attendees count, Estimated Started At, Duration (H:M:S), and Status (Upcoming/Live/Ended/Cancelled) complete with an active filter count badge.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Toggle and Save Livestorm API Token"] --> B["Open Manage Livestorm Meetings Events"]
  B --> C["Create Event Set Title Owner Email Invited Users"]
  C --> D["Filter Events by Status and Owner User"]
  D --> E["Open Manage Livestorm Sessions"]
  E --> F["Create Child Session with Start Timestamp"]
  F --> G["Track Attendees Estimated Start Duration and Status"]
  G --> H["Host Interactive Webinar with Chat and Polls"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Livestorm API Token Activation | Admin turns on the Livestorm integration toggle, enters the Livestorm API Token, and clicks Save Changes | Stores the API bearer token in tenant settings and authorizes outbound REST requests against api.livestorm.co/v1 | Confirms active connection and unlocks Manage Livestorm Meetings and Manage Livestorm Sessions |
| Parent Event Creation | Organizer clicks Create on Manage Livestorm Meetings, fills Event Title, selects Users and Owner email, and submits | Calls Livestorm POST /events endpoint with owner_id and event settings, then links selected workspace invitees locally | Creates the event on Livestorm and adds it to the searchable Events table with owner info, participant count, and initial status |
| Child Session Scheduling | Organizer clicks Create on Manage Livestorm Sessions, specifies Session Title and scheduled start date/time, and submits | Invokes Livestorm POST /events/{id}/sessions API to provision a concrete scheduled webinar slot | Populates the Sessions table displaying Session Name, Attendees count, Estimated Started At timestamp, H:M:S Duration, and Upcoming status |
| Multi-Criteria Filter with Active Count Badge | User selects Status (e.g., Live, Ended, Cancelled) or User filter dropdowns and clicks Apply (or Clear) | Applies compound status/owner predicates to the events or sessions query and tallies active filter criteria | Displays filtered rows and renders a numeric active filter count badge on the filter button (cleared upon clicking Clear) |
| Owner Email Mismatch or Token Scope Failure | Organizer selects an Owner email not registered as an active team member inside the linked Livestorm organization | Livestorm API rejects event creation with HTTP 422 invalid owner_id; system catches API validation error | Prevents orphaned local record creation and requires selecting a verified Livestorm team member email as Owner |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction to Livestorm Meeting Add-On

The Livestorm Meeting Add-On enhances virtual collaboration by integrating seamlessly with Livestorm, a powerful video conferencing platform. This Add-On allows businesses to schedule, manage, and track online meetings directly from the platform, ensuring a smooth workflow without switching between multiple applications. With real-time synchronization, automated reminders, and easy access to meeting data, teams can improve efficiency and communication. Whether for client consultations, internal discussions, or webinars, this integration simplifies virtual meetings, making them more organized and productive.

### How to Install the Add-On?

To Set Up the Livestorm Add-On you can follow this link: Setup Add-On.

### How to use the Livestorm Meeting Add-On?


#### General Setting

- After installing the Add-On, go to the system settings page and click on system settings, and find Livestorm Meeting.
- To set up Livestorm Meeting integration, enable the integration toggle at the top of the section to allow Livestorm Meeting functionality within your system.
- Once enabled, enter your Livestorm API Token. This API token is required for integration and establishes the connection between your application and Livestorm.
- To learn how to generate the Livestorm token, you can follow this link: Livestorm Meeting Credentials Generation Guide
- Click the “Save Changes” button in the top right corner to save your configuration and activate the Livestorm Meeting integration.

- **UI Screenshot:** `livestorm-meeting-dash1.webp` — livestorm meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash1.webp))

#### Manage Livestorm Meetings

- To create a new Livestorm event, click the “Create” button in the top right corner of the page. This opens the Create Event form, where you can enter the event title.
- Select the users you want to invite to the event from the Users dropdown menu in the User section. Also, select an Owner from the list of available email addresses.
- To manage existing events, use the search bar to quickly find specific events. You can filter events by Status using the dropdown menu (Not Scheduled, Not Started, Scheduled, Upcoming, Live, and Ended).
- You can also filter by User using the dropdown(which comes from the user management section), then click “Apply” to view filtered results or “Clear” to reset the filters.
- The event list displays all your scheduled events with details including Owner Name, Event Title, Invites, Session Count, and Scheduling Status. Switch between list and grid view using the view toggle buttons.
- In the action column, you can perform various actions, such as view session,Edit and Delete.The View button is used to display all created sessions, the Edit button is used to modify event information, and the Delete button is used to permanently remove an event.

- **UI Screenshot:** `livestorm-meeting-dash2.webp` — livestorm meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash2.webp))

#### Manage Livestorm Sessions

- To add a new session to an event, click the “Create” button located in the top right corner. This will open a form where you can provide the session title and scheduled start date/time.
- Quickly locate specific sessions using the search bar by entering the session name. Filter sessions by their current Status through the dropdown options (Upcoming, Live, Ended, Cancelled, and Past Not Started)
- After selecting your filters, click “Apply” to display the filtered results or “Clear” to remove all filters. An active filter count badge appears on the filter button when filters are applied.
- The session table shows all your scheduled sessions with information such as Session Name, Attendees count, Estimated Started At timestamp, Duration (shown in hours, minutes, and seconds format), and current Status.
- You can perform actions like Join Session, View, Edit, and Delete on each session using the action buttons.You can use the action buttons to join Upcoming or Live sessions, view detailed session information, and delete Draft or Upcoming sessions when they are no longer required.

- **UI Screenshot:** `livestorm-meeting-dash3.webp` — livestorm meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 12 product visuals and 3 documentation screenshots, Livestorm Meeting provides one of the richest filterable table UIs among the video conferencing add-ons. Beyond the single-token General Settings pane, it separates top-level Events from child Sessions into two crisp tabular dashboards complete with owner avatars/emails, participant and attendee counts, H:M:S formatted durations, status dropdown filters, Apply/Clear filter bars, and a thoughtful active filter count badge. Notably missing are in-portal attendee registration lists (who attended vs no-showed), poll/Q&A export tabs, and public registration landing-page links.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | General Setting | `livestorm-meeting-dash1.webp` | livestorm meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash1.webp) |
| 2 | Manage Livestorm Meetings | `livestorm-meeting-dash2.webp` | livestorm meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash2.webp) |
| 3 | Manage Livestorm Sessions | `livestorm-meeting-dash3.webp` | livestorm meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/livestorm-meeting-dash/livestorm-meeting-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 February 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v5.9** (February 19th 2025) [Added]: Add-on : Livestorm Meeting Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Livestorm Webhook Ingestion for Registration, Attendance & Replay Sync

Subscribe to Livestorm webhooks (people.registered, session.started, session.ended) to automatically update session statuses (Upcoming -> Live -> Ended), pull individual attendee join/leave durations, and attach post-webinar replay video links inside Dash SaaS.

### 6.2 [Workflow & Automation] Automated CRM Lead Capture & Post-Webinar Follow-Up Triggers

Sync external Livestorm webinar registrants directly into Dash CRM Leads tagged with attendance status (Attended vs No-Show) and poll engagement score so sales/marketing teams can trigger tailored follow-up workflows.

### 6.3 [UX & UI] Drill-Down Attendee Roster, Copy Registration URL & Timezone Selector

Add a click-through Session Detail drawer displaying the full registrant/attendee roster with attendance percentage, a one-click Copy Registration Page URL button, and explicit timezone pickers when creating sessions.

### 6.4 [Security & Compliance] Automated Owner Email Validation & Scoped API Key Rotation

Query Livestorm's GET /users endpoint dynamically to populate the Owner dropdown exclusively with verified Livestorm hosts (preventing 422 failures), encrypt the API token at rest, and expose password-protection toggles directly in the Dash Create Session modal.

### 6.5 [Master HRMS Integration] Company-Wide Town Halls, Campus Recruitment Webinars & Compliance Training Sessions

Integrate Livestorm's Event -> Session architecture into Master HRMS to run recurring Employee Onboarding Cohorts, multi-session Compliance Training Webinars (automatically marking LMS course completion based on Livestorm attendee watch-duration), and virtual Campus Recruiting info sessions.
