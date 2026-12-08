# Notice Board — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Notice Board |
| **Full Marketplace Title** | Notice Board – Dash SaaS Add-On |
| **SEO Positioning Headline** | Digital Notice Board Software for Company Announcements |
| **Slug / Product ID** | `notice-board-dash-saas-add-on` (WP ID: `36869`) |
| **Primary Category** | Mobility (`mobility`) |
| **All Categories** | Mobility |
| **Catalog Popularity Rank** | #4 of 328 |
| **Price** | **Free** (was $29) |
| **Sales & Rating** | 334 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2026 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/notice-board-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/notice-board-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=NoticeBoard |
| **Captured Media Assets** | 8 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1375 Words |

---

## 2. Core Add-On Function

Serves as WorkDo Dash SaaS's internal digital bulletin board and compliance announcement hub, enabling administrators and managers to broadcast targeted rich-text organizational updates to all staff or specific departments, roles, and individuals. With a strict Draft -> Published -> Deactivated lifecycle, three priority tiers (Normal, Urgent, Critical), Pusher-powered instant pop-up alerts, irreversible acknowledgement tracking for Critical notices, pinning, and threaded commenting, it guarantees high-stakes internal announcements are both delivered and verifiably read.

### Primary Roles & Actors
- **Company Administrator / HR Communications Lead**
- **Department Manager**
- **Targeted Employee / Workspace User**

### Key Functional Capabilities
- Rich-text notice composer supporting formatted descriptions (bold, lists, links), multi-file/image attachments, Start Date and optional Expiry Date visibility windows, Priority levels (Normal, Urgent, Critical), Allow Comments toggle, and Critical-only 'Require Acknowledgement' toggle
- Granular Target Audience segmentation across All users, specific Departments, specific Roles, or individually picked Users
- Controlled lifecycle state machine on Manage Notices (List/Grid view, search, Priority/Audience/Status/Date filters): Draft (editable, hidden from employees), Published (live, Deactivate-only, Publish date-window guardrails), and Deactivated (retained for audit record-keeping, immediately hidden from board)
- Real-time Critical Notice pop-up modal powered by Pusher displaying title, summary, Read More, and one-click 'I Acknowledge' (shown once per session per unread critical notice)
- Irreversible acknowledgement compliance workflow: orange pending banner transitioning permanently to a green 'You have acknowledged this notice' confirmation on click, alongside automatic read tracking (clearing 'New' badge on view), pinning, and threaded Comments with Replies

### Cross-Module Ecosystem Touchpoints
`Super Admin`

---

## 3. High-Level Add-On Flow

Communications managers open Notice Board and click Create, entering Title, rich-text Description, optional file/image Attachments, Start Date, optional Expiry Date, Priority (Normal, Urgent, or Critical), Allow Comments setting, and Target Audience (All, Department, Role, or Specific Users)—enabling 'Require Acknowledgement' when Priority is Critical. Newly created notices save as Draft (visible only to creators and managers). Inside Manage Notices, managers can edit drafts, pin important items, or click the green Publish checkmark; the system validates that Start Date is today or earlier and Expiry Date has not passed before transitioning status to Published. Immediately upon publishing, targeted employees see the notice on their Board with unread 'New' badges (opening marks it read), and Critical notices push an instant Pusher pop-up alert offering Read More or irreversible 'I Acknowledge' confirmation. Employees engage via threaded comments if enabled, while managers track read/acknowledgement progress, let Expiry Dates automatically hide expired posts, or click Deactivate to remove a notice early while keeping it in Manage Notices for compliance records.

```mermaid
flowchart TD
  A["Create Draft Notice: Rich Text, Files, Dates, Priority & Audience"] --> B{"Validate Start Date & Expiry on Publish"}
  B -->|"Invalid"| C["Block Publish with Date Error"]
  B -->|"Valid"| D["Publish Notice to Targeted Employee Boards"]
  D --> E{"Priority == Critical?"}
  E -->|"Yes"| F["Push Pusher Pop-Up & Require Irreversible Acknowledge"]
  E -->|"No"| G["Show New Badge, Auto-Mark Read & Allow Comments"]
  F --> H["Track Acknowledgements & Auto-Expire or Manual Deactivate"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Critical Priority Conditional Toggle | Admin changes Priority dropdown to Critical on the Create Notice form | Evaluates priority enum and unlocks the 'Require Acknowledgement' switch (disabled/hidden for Normal and Urgent) | Displays the Require Acknowledgement toggle so admins can enforce formal employee read confirmation |
| Publish Window Pre-Check & Real-Time Broadcast | Manager clicks the green Publish button on a Draft notice and confirms in the modal | Validates Start Date <= today and Expiry Date (if set) > today; transitions status to Published; if Critical and Pusher is configured, broadcasts real-time event to targeted audience channels | Publishes the notice to targeted employees' boards and triggers an instant Critical pop-up dialog once per session for unread recipients |
| Irreversible Critical Acknowledgement | Employee clicks 'I Acknowledge' on the Critical pop-up alert or the orange banner on the Notice Detail page | Inserts an immutable timestamped user-notice acknowledgement record and marks the notice as read | Turns the orange acknowledgement banner permanently green ('You have acknowledged this notice'), removes pending state, and updates manager progress tracking |
| Manual Deactivation vs Automatic Expiry | Manager clicks Deactivate on a Published notice and confirms | Transitions status from Published to Deactivated (distinguishing manual early pull-down from automatic Expiry Date hiding where status remains Published) | Immediately removes the notice from employees' Boards while retaining the complete record, comments, and acknowledgement trail in Manage Notices |
| Automatic Read Receipt & Threaded Commenting | Employee opens a notice with a 'New' badge and posts a comment or reply | Records read timestamp removing unread state, validates Allow Comments flag, and appends nested comment/reply with author name and timestamp | Clears the 'New' badge, increments comment counter, and renders threaded Reply / Hide replies controls |


### Documented State Transitions
- status changes to “Deactivated” )

---

## 5. Changelog & Version History

- **Published:** 02 July 2026 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Notice Board Add-on : Notice Board Updated |
| `v7.8` | July 6th 2026 | Added | Add-on : Notice Board Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Support True Future Scheduled Auto-Publishing & Automated Unacknowledged Reminders**
   Currently the system explicitly blocks publishing any notice whose Start Date is in the future, forcing admins to manually log in on the start date to click Publish. Introduce a 'Scheduled' status automatically promoted to Published by cron at the exact Start Date/Time, plus automated escalation nudges to employees who haven't acknowledged a Critical policy after 48 hours.

2. **[Architecture & API] Add Fallback Transport When Pusher Is Unconfigured and Exportable Acknowledgement Audit CSV**
   Real-time Critical pop-ups currently depend strictly on external Pusher configuration. Implement WebSocket/SSE/polling fallback so Critical modal alerts still appear on next page load without Pusher, and provide a one-click CSV/PDF Compliance Report listing Every Targeted Employee vs Read Timestamp vs Acknowledged Timestamp.

3. **[UX & UI] Add Comment Moderation, Emoji Reactions, and Post-Publish Typo Amendment History**
   Editing is locked strictly to Draft status—meaning a simple typo on a Published notice forces deactivating and reposting a duplicate notice, resetting read receipts. Allow controlled 'Amend Published Notice' edits with a visible 'Edited' version history log and optional re-acknowledgement trigger for material policy changes.

4. **[Master HRMS Integration] Bind Critical Policy Acknowledgements to Employee Compliance Files & Multi-Location Targeting**
   Notice Board is one of WorkDo's highest-value free HR Mobility modules (334 installs). In Master HRMS, extend Target Audience to Branch/Location, Shift, Employment Type, and Manager Team, and automatically archive every Critical notice acknowledgement (e.g., Code of Conduct, Safety Protocol, Handbook Update) onto the employee's permanent Compliance Dossier.
