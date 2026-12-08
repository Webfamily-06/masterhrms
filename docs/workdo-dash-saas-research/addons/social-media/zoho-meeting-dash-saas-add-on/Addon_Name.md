# Zoho Meeting — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Zoho Meeting |
| **Full Marketplace Title** | Zoho Meeting – Dash SaaS Add-On |
| **SEO Positioning Headline** | Zoho Meeting Integration for Affordable Video Sessions |
| **Slug / Product ID** | `zoho-meeting-dash-saas-add-on` (WP ID: `20292`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #282 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 07 February 2025 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/zoho-meeting-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/zoho-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZohoMeeting |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 680 Words |

---

## 2. Core Add-On Function

The Zoho Meeting Add-On integrates Zoho's cloud video conferencing platform into WorkDo Dash SaaS using OAuth 2.0 credentials so teams can schedule, host, edit, and join affordable virtual meetings directly from their workspace. It differentiates hosts from invitees automatically—provisioning Start URLs for assigned hosts and Join URLs for invited participants—and surfaces scheduled meetings natively inside each invited user's Dash login panel without requiring manual link distribution. Released in v5.9 (5 sales, updated June 2026), it provides a full CRUD meeting manager tailored to Zoho-ecosystem businesses.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Zoho API Console Administrator**
- **Assigned Meeting Host**
- **Invited Workspace Participants**

### Key Functional Capabilities
- Streamlined OAuth 2.0 setup in General Settings featuring an enable toggle, auto-generated Redirect URI with one-click Copy button, Client ID, and Client Secret
- Pre-scheduling authorization guard displaying a Configuration Required prompt whenever the Zoho OAuth account has not yet been authorized
- Complete meeting CRUD lifecycle (Create, View, Edit, Delete, Start Meeting, Join Meeting) with Title, assigned Host (with avatar), multi-user Participants from User Management, Start Time, and Duration
- Role-aware URL provisioning delivering Start URLs to hosts and Join URLs to invited participants, with automatic visibility upon participant system login
- Customizable List and Grid view toggles paired with keyword Search and multi-criteria Status and Date filters

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup begins under General Settings -> Zoho Meeting where the administrator flips the Zoho Meeting toggle on, clicks the Copy button on the auto-generated Redirect URI, registers that callback URL inside the Zoho API Console (following the Zoho Credentials Generation Guide), enters the Zoho Client ID and Client Secret, saves changes, and completes OAuth authorization (otherwise the module shows a Configuration Required screen). In Zoho Meeting Management, authorized organizers click Create to specify meeting title, host, multi-user participants, date/time, and duration. Dash SaaS calls Zoho Meeting's REST API to create the session, returning distinct Start URL (host) and Join URL (participants). Every invited user automatically sees the meeting in their Dash login panel—displayed in List or Grid view with host avatar, invitees, timestamps, and status—and can Search, Filter by status/date, View details, Edit, Delete, Start, or Join in one click.

```mermaid
flowchart TD
  A["Enable Zoho Meeting Toggle and Copy Redirect URI"] --> B["Save Client ID Secret and Authorize Zoho OAuth"]
  B --> C{"Zoho Account Authorized"}
  C -->|"No"| D["Display Configuration Required Prompt"]
  C -->|"Yes"| E["Create Meeting Assign Host Participants Time Duration"]
  E --> F["Call Zoho Meeting API Generate Start and Join URLs"]
  F --> G["Auto-Surface Meeting in Invited Users Login Panel"]
  G --> H["Search Filter Edit Start or Join Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Zoho OAuth Setup & Redirect Copy | Admin enables Zoho Meeting toggle, clicks Copy on the auto-generated Redirect URI, enters Client ID and Secret, and clicks Save Changes | Persists Zoho OAuth client settings and prepares the OAuth 2.0 authorization redirect flow against Zoho Accounts | Saves credentials and guides admin to authorize the connected Zoho Meeting account |
| Authorization Guardrail Check | User opens Zoho Meeting Management before OAuth authorization completes or after token revocation | Checks presence and validity of the workspace's Zoho OAuth access/refresh tokens | Renders the Configuration Required prompt screen preventing failed API creation attempts |
| Meeting Scheduling & Role-Scoped Visibility | Organizer submits the Create Zoho Meeting form with Title, Host, multi-user Participants, Start Time, and Duration | Calls Zoho Meeting Create Session API, persists returned meeting key, Start URL, and Join URL, and associates participant user IDs | Appends the meeting to the List/Grid table (Title, Start Time, Duration, Host avatar, Participants, Status) and auto-exposes Join Meeting inside each invitee's login panel |
| Search, Status & Date Filtering | User enters keywords in the Search bar or applies Status and Date filters | Queries tenant Zoho meetings table matching text, status state, and date-range constraints scoped to user permissions | Re-renders filtered meetings in the active List or Grid view |
| Edit, Launch & Delete Actions | Host clicks Edit, Start Meeting, View, or Delete (or participant clicks Join Meeting) | Synchronizes updated time/title/participants to Zoho Meeting API on Edit, deletes remote session on Delete, or launches Start URL / Join URL | Updates/removes the meeting across Zoho and Dash SaaS or launches the live Zoho Meeting video session |


---

## 5. Changelog & Version History

- **Published:** 07 February 2025 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v5.9` | February 19th 2025 | Added | Add-on : Zoho Meeting Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Multi-Region Zoho Data Center Selector & Silent Token Auto-Refresh**
   Zoho strictly segregates OAuth and API hosts by region (.com, .eu, .in, .com.au, .jp); add a Zoho Region dropdown in General Settings so non-US tenants do not encounter invalid_client errors, plus proactive background refresh-token rotation so sessions never unexpectedly hit the Configuration Required wall.

2. **[Workflow & Automation] External Guest Invitations, Timezone Conversion & Zoho Cloud Recording Sync**
   Allow adding external attendee email addresses (beyond internal Dash users), convert meeting Start Times automatically into each participant's local timezone, and fetch Zoho Meeting cloud recording links back into the View Meeting Details modal once a session concludes.

3. **[UX & UI] Calendar View Toggle & Pre-Meeting Conflict Detection**
   Add a Monthly/Weekly Calendar view alongside List and Grid views, and warn organizers during scheduling if the selected Host or invited Participants already have an overlapping Zoho Meeting or approved Leave entry.

4. **[Security & Compliance] Host Start-URL Masking & Scoped Role-Based Deletion Controls**
   Ensure Start URLs (which contain privileged host join tokens) are rendered and returned by the API strictly to the assigned Host and Admins—never serialized into DOM or JSON payloads sent to standard participants.

5. **[Master HRMS Integration] One-Click Interview Scheduling & Training Classroom Sync**
   Wire Zoho Meeting into Master HRMS Recruitment and Training so hiring managers can launch a Zoho interview directly from the candidate pipeline (auto-emailing the Join URL to external applicants) and track employee attendance durations for mandatory L&D workshops.
