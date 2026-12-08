# Zulip Chat — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zulip-chat-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Zulip Chat – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Zulip Chat integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/zulip-chat-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZulipChat |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 342 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Send, Create, Search, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings -> Zulip Chat Settings where the administrator enters the company's Zulip Organization URL and saves. Once saved, each workspace user navigating to the Zulip Chat sidebar view sees a one-time Zulip email/password login form; upon signing in, they gain embedded access to all organization channels, topic-based group discussions, and direct messages, with filters for All, Unread, Channels, or Users and instant search. Separately, administrators govern team onboarding via Manage Invitations—clicking Create to issue either bulk email invitations (with multiple addresses and post-join message) or reusable invite links assigned to specific roles and expiry dates, then tracking all pending invites in a 7-column audit table with Search, Resend, and Delete controls.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save Zulip Organization URL in System Settings"] --> B{"Select Zulip Action"}
  B -->|"Team Collaboration"| C["User Signs In with Zulip Email and Password"]
  C --> D["Access Embedded Topic Channels and Direct Messages"]
  D --> E["Filter by All Unread Channels Users or Search"]
  B -->|"Member Onboarding"| F["Open Manage Invitations and Click Create"]
  F --> G["Send Bulk Email Invites or Generate Reusable Link"]
  G --> H["Track Role Expiry Reusable Status Resend or Delete"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zulip Organization URL Binding | Admin enters the Zulip Organization URL under Settings -> Zulip Chat Settings and saves | Stores the tenant's Zulip realm endpoint and initializes the embedded Zulip authentication and API gateway | Activates the Zulip Chat login form and Manage Invitations module inside Dash SaaS |
| Member Embedded Login | Team member opens Zulip Chat and submits their Zulip email and password | Authenticates the user against the configured Zulip organization realm and establishes a persistent session context | Loads the embedded topic-based Zulip chat workspace populated exclusively with members and channels of the linked Zulip organization |
| Channel, Topic & Unread Filtering | User clicks All, Unread, Channels, or Users filter tabs or enters a keyword in the chat search bar | Filters active Zulip streams, topic threads, and direct-message rosters client/API-side | Narrows the conversation list immediately to unread items, specific channels, or matching colleagues |
| Bulk Email or Reusable Link Invitation | Admin clicks Create in Manage Invitations, chooses Email (multi-address) or Link mode, sets Role/Expiry/Reusable options, and submits | Calls Zulip Invitations API to dispatch email invites or mint a shareable invite link and logs metadata | Adds a new row to the Invitations table (Invited By, Invited Date, Expiry Date, Role, Email, Link, Reusable) |
| Invitation Resend or Revocation | Admin searches the Manage Invitations table and clicks Resend or Delete on an existing invite | Triggers Zulip API to re-dispatch the invitation email or revoke/invalidate the pending invite or reusable link | Confirms email resend or removes/invalidates the invite row immediately from the table |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Zulip Chat Add-On provides a smooth and seamless integration between Dash Saas and Zulip Chat. Now, users of the organization can directly access Zulip chat within the platform by adding the Zulip organizational URL. Also, this provides various different features. Users can access and authenticate very easily. No need for any external chat, users can chat and organize within the platform.

### How to install the Add-On?

To Set Up the Zulip Chat Add-On, you can follow this link: Setup Add-On.

### How to use the Zulip Chat Add-On?

- After successfully purchasing the Add-On, navigate to the settings page and click on the “Settings” button.
- In the Settings, scroll down and find out the “Zulip Chat Settings” settings.
- You need to enter the Zulip Organization URL.
- To find this URL.
- After generating the credentials, you can communicate with members and groups of the organization.

- **UI Screenshot:** `zulip-chat-dash1.webp` — zulip chat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash1.webp))

#### Zulip Chat

- Once your credentials are saved in the settings, the login form will appear. Use your Zulip email and password to log in once. After logging in, you will communicate with all organizations with connected groups and members.
- All users who are part of the Zulip organization can log in and start chatting directly from the dashboard.
- Users communicate in groups based on topics or send messages directly to members. Only members connected to your Zulip organization will be shown here.
- You can also filter communications by All, Unread, Channels, or Users, or use the search bar to find a group or user by name.
- To disconnect, click the “Disconnect from Zulip” button.
- To invite new members, click the “Send Invitation List” button.

- **UI Screenshot:** `zulip-chat-dash2.webp` — zulip chat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash2.webp))

- **UI Screenshot:** `zulip-chat-dash3.webp` — zulip chat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash3.webp))

### Manage Invitations

- To invite members to your Zulip organization, click the “Create” button. There are two ways to send invitations
- On the list page, you can see all sent invitations. The table shows columns like: Invited By, Invited Date, Expiry Date, Role, Email, Link, and Reusable.
- You can use the “Search” buttons to find Invitations records.
- Actions available are Resend and Delete.
- So, this is how you can integrate Zulip Chat with your platform.

- **UI Screenshot:** `zulip-chat-dash4.webp` — zulip chat ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 7 product screenshots and 4 documentation images, Zulip Chat spans three distinct UI surfaces: a minimal single-field Settings card (Zulip Organization URL), an embedded chat interface with top filter pills (All, Unread, Channels, Users), search bar, topic-threaded stream list, and direct-messaging pane, plus a crisp Manage Invitations table displaying 7 structured columns (Invited By, Invited Date, Expiry Date, Role, Email, Link, Reusable) with Search, Resend, and Delete controls. Requiring each user to re-enter Zulip email/password manually indicates a lack of SSO/SAML auto-provisioning.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Zulip Chat Add-On? | `zulip-chat-dash1.webp` | zulip chat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash1.webp) |
| 2 | Zulip Chat | `zulip-chat-dash2.webp` | zulip chat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash2.webp) |
| 3 | Zulip Chat | `zulip-chat-dash3.webp` | zulip chat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash3.webp) |
| 4 | Manage Invitations | `zulip-chat-dash4.webp` | zulip chat | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zulip-chat-dash/zulip-chat-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 08 April 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.2** (April 16th 2025) [Added]: Add-on : Zulip Chat Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] SSO/OAuth2 Auto-Login & Automated Offboarding Revocation

Eliminate the friction and credential sprawl of per-user Zulip email/password prompts by implementing OIDC/SAML SSO federation from Master HRMS to Zulip, and automatically deactivate a departing employee's Zulip account and revoke reusable invite links the moment their HRMS status changes to Terminated.

### 6.2 [Workflow & Automation] Auto-Provision Department Streams & Event-Driven Zulip Bot Alerts

The intro mentions linking Zulip with Team, Task, and Project Management, yet no automated Zulip event-bot bridge is documented; add a Zulip Bot Webhook bridge that automatically posts Project/Task/HRM updates into structured #stream > topic threads (e.g., #hiring > Candidate #104).

### 6.3 [Architecture & API] Zulip Event Queue Long-Polling & Unread Badge Counter in Global Navbar

Leverage Zulip's /api/v1/register and /api/v1/events real-time queue API to push live unread message badges directly onto the global Dash SaaS sidebar/navbar icon so users notice incoming DMs even while working in Payroll or Attendance screens.

### 6.4 [UX & UI] One-Click Copy Invite Link, Expiry Countdown Badges & Bulk CSV Inviter

Enhance Manage Invitations with inline Copy Link buttons for reusable links, color-coded Active/Expiring Soon/Expired badges, and a Select from Uninvited Employees picker so admins do not have to manually type corporate email addresses.

### 6.5 [Master HRMS Integration] Zero-Touch New-Hire Zulip Onboarding by Department & Role

Trigger Zulip invitation and default channel subscription automatically during Master HRMS Onboarding (Convert To Employee), placing new hires directly into their Department, Location, and Cohort onboarding streams with an automated welcome introduction.
