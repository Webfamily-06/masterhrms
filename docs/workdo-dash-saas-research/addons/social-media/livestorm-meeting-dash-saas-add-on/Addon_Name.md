# Livestorm Meeting — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Livestorm Meeting |
| **Full Marketplace Title** | Livestorm Meeting – Dash SaaS Add-On |
| **SEO Positioning Headline** | Livestorm Webinar Integration for Registration Tracking |
| **Slug / Product ID** | `livestorm-meeting-dash-saas-add-on` (WP ID: `20326`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #310 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 February 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/livestorm-meeting-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/livestorm-meeting-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LivestormMeeting |
| **Captured Media Assets** | 12 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 588 Words |

---

## 2. Core Add-On Function

The Livestorm Meeting Add-On integrates Livestorm's browser-based webinar and virtual event platform into WorkDo Dash SaaS via a Livestorm API Token, introducing a structured two-tier Event-to-Session management model. Unlike standard ad-hoc video call tools, it lets marketing, HR, and training teams organize top-level Livestorm Events (with assigned owners, invited participants, and lifecycle statuses) alongside granular child Sessions tracking exact scheduled start timestamps, duration (H:M:S), attendee counts, and interactive webinar capabilities (screen sharing, chat, polls, password protection). Launched in v5.9 (3 sales), it brings webinar registration and multi-session tracking into the ERP workspace.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Webinar / Event Owner**
- **Marketing & L&D Training Organizer**
- **Invited Workspace Users & Webinar Attendees**

### Key Functional Capabilities
- Rapid single-token configuration inside System Settings -> Livestorm Meeting with a master enable toggle, Livestorm API Token field, and Credentials Generation Guide
- Two-level event hierarchy separating Manage Livestorm Meetings (parent Events with title, invited Users dropdown, and Owner email assignment) from Manage Livestorm Sessions (child sessions with session title, scheduled start date/time, duration in H:M:S, and attendee count)
- Granular Event status filtering across Not Scheduled, Not Started, Scheduled, and Upcoming states combined with User-based dropdown filtering and Apply/Clear controls
- Dedicated Session management table displaying Session Name, Attendees count, Estimated Started At timestamp, and Duration (hours, minutes, seconds) with Status filters (Upcoming, Live, Ended, Cancelled) and an active filter count badge
- Access to Livestorm's native interactive webinar features including HD audio/video, screen sharing, chat, live polls, and password-protected sessions

### Cross-Module Ecosystem Touchpoints
`Workflow`

---

## 3. High-Level Add-On Flow

Setup begins in System Settings -> Livestorm Meeting where the administrator enables the integration toggle, pastes their Livestorm API Token (following the Credentials Generation Guide), and saves changes. During operations, organizers first open Manage Livestorm Meetings and click Create to define a parent Livestorm Event—entering the event title, selecting invited users from the User Management dropdown, and assigning an Owner email address—then use keyword search plus Status (Not Scheduled/Not Started/Scheduled/Upcoming) and User filters (Apply/Clear) to monitor their event portfolio. Next, under Manage Livestorm Sessions, organizers click Create to schedule individual live sessions under an event with session title and start date/time, and monitor all sessions in a structured table showing Session Name, Attendees count, Estimated Started At, Duration (H:M:S), and Status (Upcoming/Live/Ended/Cancelled) complete with an active filter count badge.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Livestorm API Token Activation | Admin turns on the Livestorm integration toggle, enters the Livestorm API Token, and clicks Save Changes | Stores the API bearer token in tenant settings and authorizes outbound REST requests against api.livestorm.co/v1 | Confirms active connection and unlocks Manage Livestorm Meetings and Manage Livestorm Sessions |
| Parent Event Creation | Organizer clicks Create on Manage Livestorm Meetings, fills Event Title, selects Users and Owner email, and submits | Calls Livestorm POST /events endpoint with owner_id and event settings, then links selected workspace invitees locally | Creates the event on Livestorm and adds it to the searchable Events table with owner info, participant count, and initial status |
| Child Session Scheduling | Organizer clicks Create on Manage Livestorm Sessions, specifies Session Title and scheduled start date/time, and submits | Invokes Livestorm POST /events/{id}/sessions API to provision a concrete scheduled webinar slot | Populates the Sessions table displaying Session Name, Attendees count, Estimated Started At timestamp, H:M:S Duration, and Upcoming status |
| Multi-Criteria Filter with Active Count Badge | User selects Status (e.g., Live, Ended, Cancelled) or User filter dropdowns and clicks Apply (or Clear) | Applies compound status/owner predicates to the events or sessions query and tallies active filter criteria | Displays filtered rows and renders a numeric active filter count badge on the filter button (cleared upon clicking Clear) |
| Owner Email Mismatch or Token Scope Failure | Organizer selects an Owner email not registered as an active team member inside the linked Livestorm organization | Livestorm API rejects event creation with HTTP 422 invalid owner_id; system catches API validation error | Prevents orphaned local record creation and requires selecting a verified Livestorm team member email as Owner |


---

## 5. Changelog & Version History

- **Published:** 12 February 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v5.9` | February 19th 2025 | Added | Add-on : Livestorm Meeting Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Livestorm Webhook Ingestion for Registration, Attendance & Replay Sync**
   Subscribe to Livestorm webhooks (people.registered, session.started, session.ended) to automatically update session statuses (Upcoming -> Live -> Ended), pull individual attendee join/leave durations, and attach post-webinar replay video links inside Dash SaaS.

2. **[Workflow & Automation] Automated CRM Lead Capture & Post-Webinar Follow-Up Triggers**
   Sync external Livestorm webinar registrants directly into Dash CRM Leads tagged with attendance status (Attended vs No-Show) and poll engagement score so sales/marketing teams can trigger tailored follow-up workflows.

3. **[UX & UI] Drill-Down Attendee Roster, Copy Registration URL & Timezone Selector**
   Add a click-through Session Detail drawer displaying the full registrant/attendee roster with attendance percentage, a one-click Copy Registration Page URL button, and explicit timezone pickers when creating sessions.

4. **[Security & Compliance] Automated Owner Email Validation & Scoped API Key Rotation**
   Query Livestorm's GET /users endpoint dynamically to populate the Owner dropdown exclusively with verified Livestorm hosts (preventing 422 failures), encrypt the API token at rest, and expose password-protection toggles directly in the Dash Create Session modal.

5. **[Master HRMS Integration] Company-Wide Town Halls, Campus Recruitment Webinars & Compliance Training Sessions**
   Integrate Livestorm's Event -> Session architecture into Master HRMS to run recurring Employee Onboarding Cohorts, multi-session Compliance Training Webinars (automatically marking LMS course completion based on Livestorm attendee watch-duration), and virtual Campus Recruiting info sessions.
