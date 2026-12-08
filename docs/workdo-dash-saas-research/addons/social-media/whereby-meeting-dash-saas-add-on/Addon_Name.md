# Whereby Meeting — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Whereby Meeting |
| **Full Marketplace Title** | Whereby Meeting – Dash SaaS Add-On |
| **SEO Positioning Headline** | Whereby Meeting Integration for No-Download Video Calls |
| **Slug / Product ID** | `whereby-meeting-dash-saas-add-on` (WP ID: `20571`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #313 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 February 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/whereby-meeting-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/whereby-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WherebyMeeting |
| **Captured Media Assets** | 8 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 479 Words |

---

## 2. Core Add-On Function

The Whereby Meeting Add-On integrates Whereby's browser-native, zero-download video conferencing API into WorkDo Dash SaaS to enable instant, friction-free virtual meetings with screen sharing, chat, and breakout rooms. Configured with a single Whereby API Key, it lets hosts schedule meetings with descriptions, durations, and assigned workspace participants—restricting portal visibility exclusively to selected invitees while producing both a Host URL and an open-access Join URL that external or internal attendees can enter in any browser without downloads or sign-ups. Updated through v7.4 (3 sales), it prioritizes effortless client calls and rapid internal huddles.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Meeting Host / Organizer**
- **Assigned Workspace Participants**
- **External Open-Access Guests (Clients, Candidates, Partners)**

### Key Functional Capabilities
- Simple API setup under Settings -> Whereby Meeting Settings using an Enable Whereby Integration toggle, Whereby API Key field, inline key-generation helper, and Save Changes
- Meeting creation workflow capturing Title, Description, Start Time, Duration (minutes), assigned Host, and dropdown-selected Participants
- Scoped participant visibility ensuring only explicitly assigned workspace users see the scheduled meeting inside their Dash login panel, while Join URLs allow open no-signup browser entry
- Manage Whereby Meetings workspace featuring List and Grid view toggles, keyword Search bar, additional Filters, and quick actions (Start Meeting, Join Meeting, View, Edit, Delete)
- Rich Meeting Details View panel displaying Title, Start/End Time, Host, Status, Description, Participants, and both Host URL and Join URL with dedicated copy buttons

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup begins in Settings -> Whereby Meeting Settings where the administrator flips the Enable Whereby Integration toggle on, enters their Whereby API Key (guided by the page's inline key-retrieval instructions), and clicks Save Changes. Inside Manage Whereby Meetings, hosts click Create to enter a meeting title, description, start time, duration in minutes, host, and selected participants; saving invokes Whereby's Meetings REST API to provision a browser room with distinct Host URL and open-access Join URL. Assigned participants automatically see the meeting in their login panel, and users can switch between List and Grid views, search/filter meetings, click Start Meeting or Join Meeting to launch instantly in the browser (with screen sharing, chat, and breakout rooms), or open the View Meeting Details panel to inspect metadata and copy either the Host URL or Join URL.

```mermaid
flowchart TD
  A["Enable Whereby Toggle and Save API Key"] --> B["Click Create on Manage Whereby Meetings"]
  B --> C["Enter Title Description Start Time Duration Host Users"]
  C --> D["Call Whereby API to Provision Browser Room"]
  D --> E["Store Host URL and Open Join URL"]
  E --> F["Scope Meeting Visibility to Assigned Users Login Panel"]
  F --> G["Browse List or Grid Search Filter and View Details"]
  G --> H["Launch Browser Room via Start or Join URL"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Whereby API Activation | Admin flips the Enable Whereby Integration toggle ON, pastes the Whereby API Key, and clicks Save Changes | Persists API key in tenant settings and enables Whereby room provisioning via api.whereby.dev/v1/meetings | Displays confirmation and activates meeting creation inside Manage Whereby Meetings |
| Room Provisioning & Participant Scoping | Host submits the Create Whereby Meeting form with Title, Description, Start Time, Duration, Host, and Participants | Calls Whereby POST /meetings with endDate (computed from Start Time + Duration) and fields=['hostRoomUrl'], storing returned roomUrl and hostRoomUrl alongside participant ACLs | Adds meeting to List/Grid view and makes it visible exclusively in the login panels of the assigned participants and host |
| Meeting Details Inspection & URL Copy | User clicks View in the Actions column of a scheduled Whereby meeting | Loads meeting metadata, computed start/end window, host info, participant list, and provisioned room URLs | Opens the Meeting Details panel displaying all attributes plus dedicated one-click Copy buttons for both Join URL and Host URL |
| Instant Browser Room Launch | Host clicks Start Meeting or attendee clicks Join Meeting (or opens a copied Join URL) | Redirects to hostRoomUrl (host privileges) or roomUrl (open browser guest entry with no downloads or login required) | Launches Whereby's WebRTC room immediately with video, audio, screen sharing, chat, and breakout rooms |
| Room Expiry After Scheduled End Time | Participant attempts to open a Whereby room URL after Start Time + Duration has elapsed | Whereby's API automatically expires temporary meeting rooms once endDate passes | Displays Whereby's expired-room notice unless the host edits/extends the meeting end time or provisions a new session |


---

## 5. Changelog & Version History

- **Published:** 24 February 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Whereby Meeting Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : Whereby Meeting Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Role-Gate Host URL Visibility & Optional Locked-Room Waiting Lobby**
   Because Whereby rooms are open-access by default (no sign-up required), strictly hide the Host URL and Copy Host URL button from non-host participants in the View panel, and expose Whereby's isLocked room flag during creation so sensitive HR or client meetings require explicit host knock-to-enter approval.

2. **[UX & UI] Embedded Whereby Web Component (<whereby-embed>) Inside Workspace**
   Utilize Whereby Embedded's official web component / iframe SDK so participants can join video calls directly inside Dash SaaS while viewing CRM deals, project tasks, or candidate resumes side-by-side without losing tab context.

3. **[Architecture & API] Automated Room End-Time Grace Buffer & Cloud Recording Retrieval**
   Automatically append a configurable grace buffer (e.g., +30 minutes) to Whereby's endDate API parameter so active calls are never abruptly terminated if they run 5 minutes over, and integrate Whereby's Recording API to attach post-meeting MP4 recordings to the View panel.

4. **[Workflow & Automation] Auto-Email Join URL to External Guests & Pre-Meeting Reminders**
   Add an External Guest Emails input alongside internal workspace participants so Whereby's zero-download advantage shines for external clients and job candidates, complete with automated .ICS calendar invitations and 10-minute reminder alerts.

5. **[Master HRMS Integration] Zero-Friction Candidate Screening Rooms & Breakout Assessment Centers**
   Leverage Whereby's no-download open Join URLs and built-in Breakout Rooms inside Master HRMS Recruitment for high-volume candidate screening calls (eliminating app-install drop-offs) and multi-panel virtual Assessment Centers where candidates rotate seamlessly between evaluator breakout rooms.
