# Zoho Meeting — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zoho-meeting-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Zoho Meeting – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Zoho Meeting integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/zoho-meeting-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZohoMeeting |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 680 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Save Changes, Create, Search, Edit, Delete, Filter, View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins under General Settings -> Zoho Meeting where the administrator flips the Zoho Meeting toggle on, clicks the Copy button on the auto-generated Redirect URI, registers that callback URL inside the Zoho API Console (following the Zoho Credentials Generation Guide), enters the Zoho Client ID and Client Secret, saves changes, and completes OAuth authorization (otherwise the module shows a Configuration Required screen). In Zoho Meeting Management, authorized organizers click Create to specify meeting title, host, multi-user participants, date/time, and duration. Dash SaaS calls Zoho Meeting's REST API to create the session, returning distinct Start URL (host) and Join URL (participants). Every invited user automatically sees the meeting in their Dash login panel—displayed in List or Grid view with host avatar, invitees, timestamps, and status—and can Search, Filter by status/date, View details, Edit, Delete, Start, or Join in one click.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zoho OAuth Setup & Redirect Copy | Admin enables Zoho Meeting toggle, clicks Copy on the auto-generated Redirect URI, enters Client ID and Secret, and clicks Save Changes | Persists Zoho OAuth client settings and prepares the OAuth 2.0 authorization redirect flow against Zoho Accounts | Saves credentials and guides admin to authorize the connected Zoho Meeting account |
| Authorization Guardrail Check | User opens Zoho Meeting Management before OAuth authorization completes or after token revocation | Checks presence and validity of the workspace's Zoho OAuth access/refresh tokens | Renders the Configuration Required prompt screen preventing failed API creation attempts |
| Meeting Scheduling & Role-Scoped Visibility | Organizer submits the Create Zoho Meeting form with Title, Host, multi-user Participants, Start Time, and Duration | Calls Zoho Meeting Create Session API, persists returned meeting key, Start URL, and Join URL, and associates participant user IDs | Appends the meeting to the List/Grid table (Title, Start Time, Duration, Host avatar, Participants, Status) and auto-exposes Join Meeting inside each invitee's login panel |
| Search, Status & Date Filtering | User enters keywords in the Search bar or applies Status and Date filters | Queries tenant Zoho meetings table matching text, status state, and date-range constraints scoped to user permissions | Re-renders filtered meetings in the active List or Grid view |
| Edit, Launch & Delete Actions | Host clicks Edit, Start Meeting, View, or Delete (or participant clicks Join Meeting) | Synchronizes updated time/title/participants to Zoho Meeting API on Edit, deletes remote session on Delete, or launches Start URL / Join URL | Updates/removes the meeting across Zoho and Dash SaaS or launches the live Zoho Meeting video session |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Zoho Meeting Add-On allows seamless integration for scheduling and managing online meetings directly within your system. It enables users to create meetings, assign hosts, and manage participants, all while providing an intuitive interface to customize meeting details. The Add-On also facilitates the authentication process through Zoho API credentials and ensures secure integration. Once set up, users can easily access, edit, and delete scheduled meetings, manage user invitations, and track meeting statuses. With filtering and search options, the Add-On ensures efficient management of meetings for both hosts and participants.

### How To Install Add-On?

To Set Up the Zoho Meeting Add-On, you can follow this link: Setup Add-On.

### How To Use the Zoho Meeting Add-On?


#### System Settings


##### Zoho Meeting Configuration

- After installing the Zoho Meeting Add-On, go to the general settings in the sidebar and find Zoho Meeting. To set up Zoho Meeting integration, enable Zoho Meeting by toggling the switch on. This allows meetings to be created directly via Zoho Meeting within your system.
- The system automatically displays a Redirect URI with a convenient “Copy” button. Copy this URL by clicking the copy button and add it to the “Authorized Redirect URIs” section in your Zoho API Console configuration.
- This callback URL is essential for the authorization process and must be configured correctly in your Zoho account for the integration to function properly.
- To generate the callback URL you can follow this link: Zoho Credentials Generation Guide
- Enter your Zoho Client ID or Zoho Client Secret, which is the secure authentication key paired with your Client ID for API access.
- This redirect URI is essential for the authorization process and must be configured correctly in your Zoho account for the integration to function properly. After entering the credentials, click “Save Changes” to complete the setup and authenticate with Zoho to finalize the integration.

- **UI Screenshot:** `zoho-meeting-dash1.webp` — Zoho Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash1.webp))

#### Zoho Meeting Management

- Before creating meetings, the system will check if your Zoho account is properly authorized. If authorization is required, you will see a page “Configuration Required.” Click the ‘Configure Zoho Meeting Settings’ button to complete the account linking process.
- To create a new Zoho Meeting, click the “Create” button in the top right corner of the page. Fill up the Zoho meeting create form, where you can enter the title, select the multi-user from the dropdown (which comes from the user management base), choose the host from the dropdown (which comes from the user management base), set your preferred start date/time, and enter the meeting duration.
- The list page displays all your scheduled meetings with a table of columns, including Title, Start Time, Duration, Host name with avatar, Participants, and Status. switching between list and grid view using the view toggle buttons.
- Use the search bar at the top to quickly find specific meetings by entering keywords and clicking the “Search” button. You can filter meetings by Status using the dropdown menu, or filter by Date Range, then click “Apply” to view filtered results or “Clear” to reset the filters.
- In the action column, you can use the view to see the meeting details. The Edit allows you to modify meeting information and is only available for Scheduled meetings. The Start Meeting opens the start URL and is visible only for the host in Scheduled or Started meetings. The Join Meeting icon opens the join URL and is visible for participants on Scheduled or Started meetings. Use the Delete icon to remove any meeting from the system.

- **UI Screenshot:** `zoho-meeting-dash2.webp` — Zoho Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash2.webp))

- **UI Screenshot:** `zoho-meeting-dash3.webp` — Zoho Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash3.webp))

#### User Management

- When you add a meeting, all invited users will automatically see the option to join the meeting when they log into the system, making it easy for participants to access meetings without needing separate invitations or meeting details.
- The meetings list page displays all scheduled meetings with columns showing Title, Invitees, Meeting Date/Time, Duration, URL (displaying both Start URL for hosts and Join URL for participants), Status, and available Actions.
- You can use the Search and Filter to manage your meeting list effectively. Available actions include,Join Meeting, Start Meeting, View for accessing meeting details, Edit for modify existing meeting details and Delete for removing meetings.

- **UI Screenshot:** `zoho-meeting-dash4.webp` — Zoho Meeting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Documented via 6 product screenshots and 4 documentation images, Zoho Meeting offers a polished dual-view meeting management UI. The General Settings panel highlights a copyable Redirect URI field alongside Client ID/Secret inputs, while the main workspace switches smoothly between List and Grid views displaying host avatars, invitee badges, distinct Start/Join URL controls, keyword search, and Status/Date filters. Notably, Zoho regional data-center selection (zoho.com vs zoho.eu vs zoho.in vs zoho.com.au) is not explicitly mentioned in the documented setup fields, which is a frequent real-world friction point with Zoho OAuth.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Zoho Meeting Configuration | `zoho-meeting-dash1.webp` | Zoho Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash1.webp) |
| 2 | Zoho Meeting Management | `zoho-meeting-dash2.webp` | Zoho Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash2.webp) |
| 3 | Zoho Meeting Management | `zoho-meeting-dash3.webp` | Zoho Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash3.webp) |
| 4 | User Management | `zoho-meeting-dash4.webp` | Zoho Meeting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zoho-meeting-dash/zoho-meeting-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 07 February 2025 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 1
- **v5.9** (February 19th 2025) [Added]: Add-on : Zoho Meeting Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Multi-Region Zoho Data Center Selector & Silent Token Auto-Refresh

Zoho strictly segregates OAuth and API hosts by region (.com, .eu, .in, .com.au, .jp); add a Zoho Region dropdown in General Settings so non-US tenants do not encounter invalid_client errors, plus proactive background refresh-token rotation so sessions never unexpectedly hit the Configuration Required wall.

### 6.2 [Workflow & Automation] External Guest Invitations, Timezone Conversion & Zoho Cloud Recording Sync

Allow adding external attendee email addresses (beyond internal Dash users), convert meeting Start Times automatically into each participant's local timezone, and fetch Zoho Meeting cloud recording links back into the View Meeting Details modal once a session concludes.

### 6.3 [UX & UI] Calendar View Toggle & Pre-Meeting Conflict Detection

Add a Monthly/Weekly Calendar view alongside List and Grid views, and warn organizers during scheduling if the selected Host or invited Participants already have an overlapping Zoho Meeting or approved Leave entry.

### 6.4 [Security & Compliance] Host Start-URL Masking & Scoped Role-Based Deletion Controls

Ensure Start URLs (which contain privileged host join tokens) are rendered and returned by the API strictly to the assigned Host and Admins—never serialized into DOM or JSON payloads sent to standard participants.

### 6.5 [Master HRMS Integration] One-Click Interview Scheduling & Training Classroom Sync

Wire Zoho Meeting into Master HRMS Recruitment and Training so hiring managers can launch a Zoho interview directly from the candidate pipeline (auto-emailing the Join URL to external applicants) and track employee attendance durations for mandatory L&D workshops.
