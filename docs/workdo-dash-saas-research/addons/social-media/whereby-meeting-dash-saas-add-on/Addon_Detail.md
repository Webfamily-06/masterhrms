# Whereby Meeting — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/whereby-meeting-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Whereby Meeting – Dash SaaS Add-On
- **Headline (H1):** Whereby Meeting Integration for No-Download Video Calls
- **Category:** Social Media | **Price:** $39 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=WherebyMeeting
- **Add-On Documentation Link:** https://workdo.io/documents/whereby-meeting-integration-in-dash-saas/

### Product Summary
Whereby allows anyone to join meetings without prior authorization, making it perfect for open discussions, quick collaborations, and hassle-free connections. Simply share the link, and participants can join instantly—no sign-ups or approvals required.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Effortless Virtual Meetings with Whereby

The Whereby Meeting Add-On for Dash SaaS enables users to host, join, and manage virtual meetings with ease, all without leaving the platform. Whether you're conducting internal team discussions, client meetings, or collaborative brainstorming sessions, this integration ensures a smooth and professional online meeting experience. Businesses can enhance communication and efficiency with a hassle-free, user-friendly solution.

**Section Visuals:** `whereby-meeting-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash2.webp))

### 2.2 Quick & Simple Meeting Setup

Scheduling a meeting is fast and straightforward. With just a few clicks, you can create a meeting, generate an invite link, and share it instantly with participants. The integration keeps everything well-organized, helping users plan ahead and avoid scheduling conflicts.

**Section Visuals:** `whereby-meeting-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash3.webp))

### 2.3 High-Quality Video & Collaboration Features

Whereby provides crystal-clear video and audio, ensuring seamless communication in every meeting. The Add-On includes essential interactive tools such as screen sharing, chat, and breakout rooms, making it easy to engage with attendees. Whether it's a team sync-up or a client presentation, these features deliver a collaborative and engaging meeting experience.

**Section Visuals:** `whereby-meeting-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash4.webp))

### 2.4 Open & Accessible Meetings

With Whereby, meetings are publicly accessible, allowing participants to join without the need for prior authorization. This makes it easy to host spontaneous discussions, quick check-ins, or open forums without any access barriers. Whether you're collaborating with a remote team or inviting external stakeholders, anyone with the meeting link can join instantly, ensuring a frictionless and efficient meeting experience.

**Section Visuals:** `whereby-meeting-dash5.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash5.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Illustrated with 8 product visuals and 3 documentation screenshots, Whereby Meeting offers a clean, modern meeting workflow: a concise Settings panel (toggle + API Key + helper guidance) and a well-organized Manage Whereby Meetings screen with List/Grid toggle, Search bar, Filters, and an informative View Meeting Details panel displaying both Host URL and Join URL with inline copy buttons. Highlighting both URLs inside the View panel is convenient for hosts, though exposing Host URL copy controls to non-host participants would present a privilege-leak risk if not role-gated.

### Complete Product Image & Screenshot Inventory (8 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `whereby-meeting-dash-banner.webp` | Whereby Meeting | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash-banner.webp) |
| 2 | `feature` | `whereby-meeting-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash1.webp) |
| 3 | `feature` | `whereby-meeting-dash2.webp` | Effortless Virtual Meetings with Whereby | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash2.webp) |
| 4 | `feature` | `whereby-meeting-dash3.webp` | Quick & Simple Meeting Setup | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash3.webp) |
| 5 | `feature` | `whereby-meeting-dash4.webp` | High-Quality Video & Collaboration Features | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash4.webp) |
| 6 | `feature` | `whereby-meeting-dash5.webp` | Open & Accessible Meetings | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash5.webp) |
| 7 | `screenshot` | `whereby-meeting-dash6.webp` | Whereby Meeting | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash6.webp) |
| 8 | `screenshot` | `whereby-meeting-dash7.webp` | Whereby Meeting | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/whereby-meeting-dash/whereby-meeting-dash7.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Whereby API Activation | Admin flips the Enable Whereby Integration toggle ON, pastes the Whereby API Key, and clicks Save Changes | Persists API key in tenant settings and enables Whereby room provisioning via api.whereby.dev/v1/meetings | Displays confirmation and activates meeting creation inside Manage Whereby Meetings |
| Room Provisioning & Participant Scoping | Host submits the Create Whereby Meeting form with Title, Description, Start Time, Duration, Host, and Participants | Calls Whereby POST /meetings with endDate (computed from Start Time + Duration) and fields=['hostRoomUrl'], storing returned roomUrl and hostRoomUrl alongside participant ACLs | Adds meeting to List/Grid view and makes it visible exclusively in the login panels of the assigned participants and host |
| Meeting Details Inspection & URL Copy | User clicks View in the Actions column of a scheduled Whereby meeting | Loads meeting metadata, computed start/end window, host info, participant list, and provisioned room URLs | Opens the Meeting Details panel displaying all attributes plus dedicated one-click Copy buttons for both Join URL and Host URL |
| Instant Browser Room Launch | Host clicks Start Meeting or attendee clicks Join Meeting (or opens a copied Join URL) | Redirects to hostRoomUrl (host privileges) or roomUrl (open browser guest entry with no downloads or login required) | Launches Whereby's WebRTC room immediately with video, audio, screen sharing, chat, and breakout rooms |
| Room Expiry After Scheduled End Time | Participant attempts to open a Whereby room URL after Start Time + Duration has elapsed | Whereby's API automatically expires temporary meeting rooms once endDate passes | Displays Whereby's expired-room notice unless the host edits/extends the meeting end time or provisions a new session |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Lamis Al-Rahimi** (2025-09-27) : Trusted by our entire organization now
- **Lamis Al-Rahimi** (2025-09-27) : Trusted by our entire organization now


---

## 6. Related Add-Ons Featured on Page

- **Razorpay** (`razorpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/razorpay-dash-saas-add-on/)
- **Beauty Spa Management** (`beauty-spa-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/beauty-spa-management-dash-saas-add-on/)
- **Whatsender** (`whatsender-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/whatsender-dash-saas-add-on/)
- **Society Management** (`society-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/society-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Role-Gate Host URL Visibility & Optional Locked-Room Waiting Lobby (`Security & Compliance`)
Because Whereby rooms are open-access by default (no sign-up required), strictly hide the Host URL and Copy Host URL button from non-host participants in the View panel, and expose Whereby's isLocked room flag during creation so sensitive HR or client meetings require explicit host knock-to-enter approval.

### 2. Embedded Whereby Web Component (<whereby-embed>) Inside Workspace (`UX & UI`)
Utilize Whereby Embedded's official web component / iframe SDK so participants can join video calls directly inside Dash SaaS while viewing CRM deals, project tasks, or candidate resumes side-by-side without losing tab context.

### 3. Automated Room End-Time Grace Buffer & Cloud Recording Retrieval (`Architecture & API`)
Automatically append a configurable grace buffer (e.g., +30 minutes) to Whereby's endDate API parameter so active calls are never abruptly terminated if they run 5 minutes over, and integrate Whereby's Recording API to attach post-meeting MP4 recordings to the View panel.

### 4. Auto-Email Join URL to External Guests & Pre-Meeting Reminders (`Workflow & Automation`)
Add an External Guest Emails input alongside internal workspace participants so Whereby's zero-download advantage shines for external clients and job candidates, complete with automated .ICS calendar invitations and 10-minute reminder alerts.

### 5. Zero-Friction Candidate Screening Rooms & Breakout Assessment Centers (`Master HRMS Integration`)
Leverage Whereby's no-download open Join URLs and built-in Breakout Rooms inside Master HRMS Recruitment for high-volume candidate screening calls (eliminating app-install drop-offs) and multi-panel virtual Assessment Centers where candidates rotate seamlessly between evaluator breakout rooms.
