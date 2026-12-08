# Jitsi Meet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Jitsi Meet |
| **Full Marketplace Title** | Jitsi Meet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Jitsi Meet Integration for Self-Hosted Video Conferencing |
| **Slug / Product ID** | `jitsi-meet-dash-saas-add-on` (WP ID: `24472`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #275 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 03 July 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/jitsi-meet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/jitsi-meet-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=JitsiMeet |
| **Captured Media Assets** | 10 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 911 Words |

---

## 2. Core Add-On Function

The Jitsi Meet Add-On embeds flexible, open-source video conferencing management directly into WorkDo Dash SaaS with three distinct deployment models: instant zero-setup Public Jitsi Meet, enterprise cloud Jitsi as a Service (JaaS by 8x8), and privacy-first Self-Hosted Jitsi servers. It manages the full meeting lifecycle—scheduling, multi-user participant selection, automated Start/Join URL generation, List/Grid views, search, and explicit status tracking—while enforcing authorization gates before JaaS or Self-Hosted rooms can be scheduled. Launched in v6.5 (6 sales), it gives compliance-sensitive and cost-conscious enterprises full control over video infrastructure without mandatory Zoom/Teams seat licenses.

### Primary Roles & Actors
- **Workspace System Administrator**
- **IT / Self-Hosted Jitsi Infrastructure Engineer**
- **Meeting Organizer / Host**
- **Invited Internal Users / Meeting Participants**

### Key Functional Capabilities
- Tri-mode conferencing architecture supporting Public Jitsi Meet (no setup), Cloud Jitsi JaaS (configured via JaaS App ID, JaaS API Key, and JaaS Private Key), and Self-Hosted Jitsi server integration
- Pre-flight authorization guardrails surfacing explicit setup prompts when JaaS authorization or Self-Hosted server configuration has not yet been completed
- Structured meeting creation capturing Title, multi-select Participants from workspace users, Start Date/Time, and Duration in minutes, with automated Start and Join URL generation
- Dedicated management tables across modes displaying Title, Participants, Meeting Date/Time, Duration, Status, and Action columns with List/Grid view toggles and keyword Search
- Distinct lifecycle status controls: Scheduled/Started/Ended/Cancelled dropdowns for standard & Self-Hosted meetings, and Waiting/Active/Complete states for Jitsi JaaS meetings, plus View, Join Meeting, and Delete actions

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup begins in System Settings -> Jitsi Meet Settings, which presents two configuration forms: Jitsi JaaS (JaaS App ID, JaaS API Key, and JaaS Private Key obtained from jaas.8x8.vc) and Self-Host (custom server URL, auth, and policies), while Public Jitsi works immediately with zero credentials. Within the Jitsi Meet workspace, users navigate across standard Jitsi Meet Management, Jitsi JaaS Meet (gated by an account authorization check), and Jitsi Self-Hosted (gated by a server setup check). Clicking Create opens the scheduling modal to input meeting title, multi-select participants, start date/time, and duration; saving generates differentiated Start and Join URLs and adds the session to the searchable List/Grid table where hosts update meeting statuses (Scheduled/Started/Ended/Cancelled or Waiting/Active/Complete), view meeting details, launch directly via Join Meeting, or delete cancelled entries.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| JaaS & Self-Hosted Credential Setup | Admin fills JaaS App ID, API Key, Private Key or Self-Host server settings under System Settings -> Jitsi Meet Settings and saves | Stores deployment-mode credentials (including RSA Private Key required for JaaS RS256 JWT signing) and clears unconfigured state flags | Saves configuration and unlocks Jitsi JaaS Meet and Jitsi Self-Hosted scheduling workspaces |
| Unconfigured Mode Guardrail | User opens Creating Jitsi JaaS Meet or Managing Jitsi Self-Hosted prior to completing Settings authorization | Pre-flight check detects missing JaaS authorization or empty Self-Hosted server configuration | Blocks creation and displays an explicit instruction banner (e.g., You haven't authorized your JaaS account / You haven't set up your Jitsi self-hosted configuration) |
| Meeting Scheduling & URL Generation | Organizer clicks Create, enters Title, selects multi-select Participants, sets Start Date/Time and Duration, and saves | Generates unique room slug plus host Start URL (signed with moderator JWT for JaaS/self-hosted) and participant Join URL, persisting the record with initial Scheduled or Waiting status | Adds the scheduled meeting row to the table (Title, Participants, Meeting Date/Time, Duration, Status, Action) and refreshes List/Grid view |
| Inline Status Transition | Host selects a new status from the Status column dropdown (Scheduled -> Started -> Ended or Cancelled) | Updates meeting lifecycle state in the database to reflect live room status | Immediately reflects the updated status badge across list and grid views for all participants |
| One-Click Join, View & Delete Actions | User clicks Join Meeting, View, or Delete in the Action column | Resolves the authenticated meeting room URL (with role-appropriate JWT if JaaS), opens the detail modal, or purges the scheduled meeting record | Navigates user straight into the live Jitsi audio/video room, opens full meeting info, or removes the cancelled meeting from the list |


---

## 5. Changelog & Version History

- **Published:** 03 July 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.5` | July 14th 2025 | Added | Add-on : Jitsi Meet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Unify Status Taxonomy, Add Edit Action & Embedded Jitsi IFrame Mode**
   Standardize meeting statuses cleanly across Public, JaaS, and Self-Hosted views, add a missing Edit/Reschedule action to the Action column, and offer an optional in-portal embedded Jitsi Meet IFrame view so users do not get bounced out to external tabs.

2. **[Security & Compliance] Short-Lived Per-User RS256 JWT Tokens & Waiting Lobby Enforcement**
   Generate per-click, short-lived RS256 JWT tokens binding each logged-in user's exact display name, avatar, and moderator boolean (true only for host) for JaaS and Prosody-backed Self-Hosted servers, preventing shared Join URLs from granting unauthorized moderator rights or allowing anonymous room bombing.

3. **[Architecture & API] JaaS Webhook Listener for Automated Status & Attendance Sync**
   Ingest JaaS/Jitsi participant-joined, participant-left, and room-destroyed webhooks to transition statuses automatically (Scheduled -> Active -> Ended) and record exact participant attendance durations instead of relying on manual dropdown changes.

4. **[Workflow & Automation] Calendar (.ICS) Invites, External Guest Emails & Pre-Meeting Reminders**
   Currently the participant picker only selects existing workspace users; add external email guest invitations (vital for job interviews and client demos), automated .ICS calendar attachment emails, and 15-minute pre-meeting reminder notifications.

5. **[Master HRMS Integration] Privacy-First Self-Hosted Interviews, 1:1 Reviews & Grievance Hearings**
   Integrate Self-Hosted/JaaS Jitsi Meet natively into Master HRMS Recruitment Interviews, Performance Appraisal 1:1s, and Confidential HR Grievance Hearings so organizations in regulated sectors (healthcare, government, banking) can host auto-provisioned, data-sovereign video sessions directly from applicant or employee profiles.
