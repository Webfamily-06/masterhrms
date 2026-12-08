# Whereby Meeting — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whereby-meeting-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Whereby Meeting – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Whereby Meeting integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/whereby-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WherebyMeeting |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 479 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Save Changes, Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings -> Whereby Meeting Settings where the administrator flips the Enable Whereby Integration toggle on, enters their Whereby API Key (guided by the page's inline key-retrieval instructions), and clicks Save Changes. Inside Manage Whereby Meetings, hosts click Create to enter a meeting title, description, start time, duration in minutes, host, and selected participants; saving invokes Whereby's Meetings REST API to provision a browser room with distinct Host URL and open-access Join URL. Assigned participants automatically see the meeting in their login panel, and users can switch between List and Grid views, search/filter meetings, click Start Meeting or Join Meeting to launch instantly in the browser (with screen sharing, chat, and breakout rooms), or open the View Meeting Details panel to inspect metadata and copy either the Host URL or Join URL.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Whereby API Activation | Admin flips the Enable Whereby Integration toggle ON, pastes the Whereby API Key, and clicks Save Changes | Persists API key in tenant settings and enables Whereby room provisioning via api.whereby.dev/v1/meetings | Displays confirmation and activates meeting creation inside Manage Whereby Meetings |
| Room Provisioning & Participant Scoping | Host submits the Create Whereby Meeting form with Title, Description, Start Time, Duration, Host, and Participants | Calls Whereby POST /meetings with endDate (computed from Start Time + Duration) and fields=['hostRoomUrl'], storing returned roomUrl and hostRoomUrl alongside participant ACLs | Adds meeting to List/Grid view and makes it visible exclusively in the login panels of the assigned participants and host |
| Meeting Details Inspection & URL Copy | User clicks View in the Actions column of a scheduled Whereby meeting | Loads meeting metadata, computed start/end window, host info, participant list, and provisioned room URLs | Opens the Meeting Details panel displaying all attributes plus dedicated one-click Copy buttons for both Join URL and Host URL |
| Instant Browser Room Launch | Host clicks Start Meeting or attendee clicks Join Meeting (or opens a copied Join URL) | Redirects to hostRoomUrl (host privileges) or roomUrl (open browser guest entry with no downloads or login required) | Launches Whereby's WebRTC room immediately with video, audio, screen sharing, chat, and breakout rooms |
| Room Expiry After Scheduled End Time | Participant attempts to open a Whereby room URL after Start Time + Duration has elapsed | Whereby's API automatically expires temporary meeting rooms once endDate passes | Displays Whereby's expired-room notice unless the host edits/extends the meeting end time or provisions a new session |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Whereby Meeting Add-On helps you easily create and manage online meetings from within your platform by connecting it to your Whereby account. After installing the Add-On, you simply enable the integration and add your API key to get started. You can then schedule meetings by setting details like title, time, duration, participants, and host. All meetings are organized in a single dashboard where you can view, search, filter, join, start, edit, or delete them, making meeting management simple and efficient.

### How to Install the Add-On?

To install the Whereby Meeting Add-On, you can follow this link: Setup Add-On

### How to Use the Whereby Meeting Add-On?


#### Setting Management

Once you have purchased and installed the Add-On, follow the steps below to configure it before you begin creating meetings.

- Navigate to Settings from the sidebar and click on Whereby Meeting Settings.
- On the Whereby Meeting Settings page, you will find the Enable Whereby Integration toggle at the top. Make sure to turn it on to allow meetings to be created via Whereby.
- Below the toggle, you will find the API Credentials section, where you need to enter your Whereby API Key. If you are unsure how to get your API key, the page itself provides a handy reference guide on the right side. You can follow these steps directly from the settings page:
- Once you have entered the API key, click Save Changes to apply the configuration. Your Whereby integration is now active and ready to use.

- **UI Screenshot:** `whereby-meeting-dash1.webp` — Whereby Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash1.webp))

#### Manage Whereby Meetings

- To add a new Whereby meeting, click the “Create” button on the page. Fill the details, including entering the Title, Description, setting the Start Time, adding Duration (minutes), select the Status (Scheduled, Started, Ended, or Cancelled).
- Select the participants from the dropdown. Only the users you assign here will see the meeting in their login panel. Select the host responsible for managing the meeting, and click Create to schedule the meeting.

- **UI Screenshot:** `whereby-meeting-dash2.webp` — Whereby Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash2.webp))

- In the list page, you’ll get to see all the created meetings displayed on the Manage Whereby Meetings page. The page also allows you to toggle between list view and grid view.
- You can also search for specific meetings using the Search Whereby Meetings bar and apply additional filters using the Filters option.
- In the Actions column, you can use Join meeting (Opens the meeting link directly), Start Meeting (Launches the meeting instantly).
- View (Opens the Meeting Details panel, which displays the meeting title, start and end time, host, status, description, participants, and both the Join URL and Host URL with copy options. You can also join or start the meeting from there.)
- Edit (Allows you to modify the meeting details), Delete (Permanently removes the meeting from the list).

> [!NOTE]
> Note: Meeting statuses are for quick reference: Scheduled, Started, Ended, and Cancelled. You can update the status of a meeting directly from the status dropdown in the list view.

- **UI Screenshot:** `whereby-meeting-dash3.webp` — Whereby Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 8 product visuals and 3 documentation screenshots, Whereby Meeting offers a clean, modern meeting workflow: a concise Settings panel (toggle + API Key + helper guidance) and a well-organized Manage Whereby Meetings screen with List/Grid toggle, Search bar, Filters, and an informative View Meeting Details panel displaying both Host URL and Join URL with inline copy buttons. Highlighting both URLs inside the View panel is convenient for hosts, though exposing Host URL copy controls to non-host participants would present a privilege-leak risk if not role-gated.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting Management | `whereby-meeting-dash1.webp` | Whereby Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash1.webp) |
| 2 | Manage Whereby Meetings | `whereby-meeting-dash2.webp` | Whereby Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash2.webp) |
| 3 | Manage Whereby Meetings | `whereby-meeting-dash3.webp` | Whereby Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whereby-meeting-dash/whereby-meeting-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 February 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Whereby Meeting Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : Whereby Meeting Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Role-Gate Host URL Visibility & Optional Locked-Room Waiting Lobby

Because Whereby rooms are open-access by default (no sign-up required), strictly hide the Host URL and Copy Host URL button from non-host participants in the View panel, and expose Whereby's isLocked room flag during creation so sensitive HR or client meetings require explicit host knock-to-enter approval.

### 6.2 [UX & UI] Embedded Whereby Web Component (<whereby-embed>) Inside Workspace

Utilize Whereby Embedded's official web component / iframe SDK so participants can join video calls directly inside Dash SaaS while viewing CRM deals, project tasks, or candidate resumes side-by-side without losing tab context.

### 6.3 [Architecture & API] Automated Room End-Time Grace Buffer & Cloud Recording Retrieval

Automatically append a configurable grace buffer (e.g., +30 minutes) to Whereby's endDate API parameter so active calls are never abruptly terminated if they run 5 minutes over, and integrate Whereby's Recording API to attach post-meeting MP4 recordings to the View panel.

### 6.4 [Workflow & Automation] Auto-Email Join URL to External Guests & Pre-Meeting Reminders

Add an External Guest Emails input alongside internal workspace participants so Whereby's zero-download advantage shines for external clients and job candidates, complete with automated .ICS calendar invitations and 10-minute reminder alerts.

### 6.5 [Master HRMS Integration] Zero-Friction Candidate Screening Rooms & Breakout Assessment Centers

Leverage Whereby's no-download open Join URLs and built-in Breakout Rooms inside Master HRMS Recruitment for high-volume candidate screening calls (eliminating app-install drop-offs) and multi-panel virtual Assessment Centers where candidates rotate seamlessly between evaluator breakout rooms.
