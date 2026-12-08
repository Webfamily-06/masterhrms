# Notice Board — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/notice-board-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Notice Board – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Manage announcements, acknowledgements, comments, and employee updates in one place. |
| **Official Guide URL** | https://workdo.io/documents/notice-board-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=NoticeBoard |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1375 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Super Admin |
| **Detected UI Actions** | Create, Search, Filter, Publish, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Communications managers open Notice Board and click Create, entering Title, rich-text Description, optional file/image Attachments, Start Date, optional Expiry Date, Priority (Normal, Urgent, or Critical), Allow Comments setting, and Target Audience (All, Department, Role, or Specific Users)—enabling 'Require Acknowledgement' when Priority is Critical. Newly created notices save as Draft (visible only to creators and managers). Inside Manage Notices, managers can edit drafts, pin important items, or click the green Publish checkmark; the system validates that Start Date is today or earlier and Expiry Date has not passed before transitioning status to Published. Immediately upon publishing, targeted employees see the notice on their Board with unread 'New' badges (opening marks it read), and Critical notices push an instant Pusher pop-up alert offering Read More or irreversible 'I Acknowledge' confirmation. Employees engage via threaded comments if enabled, while managers track read/acknowledgement progress, let Expiry Dates automatically hide expired posts, or click Deactivate to remove a notice early while keeping it in Manage Notices for compliance records.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Critical Priority Conditional Toggle | Admin changes Priority dropdown to Critical on the Create Notice form | Evaluates priority enum and unlocks the 'Require Acknowledgement' switch (disabled/hidden for Normal and Urgent) | Displays the Require Acknowledgement toggle so admins can enforce formal employee read confirmation |
| Publish Window Pre-Check & Real-Time Broadcast | Manager clicks the green Publish button on a Draft notice and confirms in the modal | Validates Start Date <= today and Expiry Date (if set) > today; transitions status to Published; if Critical and Pusher is configured, broadcasts real-time event to targeted audience channels | Publishes the notice to targeted employees' boards and triggers an instant Critical pop-up dialog once per session for unread recipients |
| Irreversible Critical Acknowledgement | Employee clicks 'I Acknowledge' on the Critical pop-up alert or the orange banner on the Notice Detail page | Inserts an immutable timestamped user-notice acknowledgement record and marks the notice as read | Turns the orange acknowledgement banner permanently green ('You have acknowledged this notice'), removes pending state, and updates manager progress tracking |
| Manual Deactivation vs Automatic Expiry | Manager clicks Deactivate on a Published notice and confirms | Transitions status from Published to Deactivated (distinguishing manual early pull-down from automatic Expiry Date hiding where status remains Published) | Immediately removes the notice from employees' Boards while retaining the complete record, comments, and acknowledgement trail in Manage Notices |
| Automatic Read Receipt & Threaded Commenting | Employee opens a notice with a 'New' badge and posts a comment or reply | Records read timestamp removing unread state, validates Allow Comments flag, and appends nested comment/reply with author name and timestamp | Clears the 'New' badge, increments comment counter, and renders threaded Reply / Hide replies controls |



### Documented Lifecycle & Status Transitions
- status changes to “Deactivated” )

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Notice Board Add-On in Dash SaaS is a digital bulletin system where administrators and managers share important updates with employees. Employees can read announcements, leave comments when allowed, and confirm acknowledgement on critical notices. Messages are shown only to the intended audience and are available for a specific time period once the expiry date passes, the notice automatically stops appearing on the Board. Critical notices trigger real-time pop-up alerts to targeted users and can require formal acknowledgement to confirm the message has been read and understood.

### How To Install The Add-On?

To Set Up the Notice Board Add-On, you can follow this link: Setup Add-On.

### How To Use The Notice Board Add-On?


#### Notice Board

- To add a new notice, click the “Create” button on the Notices Board page. A Create Notice form opens. Enter the Title and the Description, which is the full notice content and supports rich text such as bold, lists, and links.
- Use the Attachments field and the Browse button to optionally attach files or images. Set the Start Date and optionally an Expiry Date. Choose the Priority: Normal, Urgent, or Critical. Critical notices send real-time alerts to users.
- Choose the Target Audience: All, Department, Role, or Specific Users. Selecting All sends the notice to every user and requires no further selection. Selecting Department, Role, or Specific Users reveals an additional selector below where you choose the exact recipients; for example, choosing Role displays a Select Roles dropdown where you pick the role the notice is for. Turn the Allow Comments toggle ON to let users comment on this notice.
- The Require Acknowledgement toggle is only available for Critical notices. When ON, users must click “I Acknowledge” to confirm they have read the notice.
- Click ‘Create’ to save the notice or ‘Cancel’ to discard it. A newly created notice is saved as a Draft, which means it is saved but not visible to anyone yet; only the creator and managers can see it.

- **UI Screenshot:** `notice-board-dash1.webp` — Notice Board detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash1.webp))

- To open the Notice Board, go to the Notice Board section from the main menu. You land on the Board page, which shows all published notices that are visible to you. At the top of the page, you can see quick stats: Total, Critical, Pinned, and Drafts counts.
- The Board groups notices into sections: Drafts (visible only to the creator and managers), Pinned Notices, and All Notices. Use the All Priorities dropdown on the top right to filter notices by Priority (Normal, Urgent, or Critical).
- When you open the Board, notices you have not read yet show a green “New” badge. Click Read More on any notice card to open the full notice. Simply opening the full notice automatically marks it as read; no button is needed.
- If a notice does not require acknowledgement, you can also click the Mark as Read checkmark button directly on the card.

- **UI Screenshot:** `notice-board-dash2.webp` — Notice Board detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash2.webp))

#### Manage Notices

- When you click the “Manage Notice” button, you’ll navigate to the manage notice page, which shows a full list or grid of all notices you manage.
- The Manage Notice page displays all lists with column details such as Title, Target Audience, Start Date, Expiry Date, Allow Comment, Priority, Status, and Action.
- Use the Search bar to find notices by title. Apply Filter Dropdowns (Priority, Target Audience, Status, and Date Range) to narrow results. Then click ‘Apply’ to activate filters or ‘Clear’ to reset them. Use the List or Grid view toggle to change the layout.
- The actions available per notice depend on its status: Publish (Draft only), Deactivate (Published only), Pin/Unpin (any status), View (any status), Edit (Draft only), and Delete (Draft only).
- Pinned notices always appear at the top of the Board, above all others. Click the Pin option on any notice to pin it, and click the same option (it turns orange when pinned) to unpin it.
- Only Draft notices can be deleted. Published notices must be Deactivated first, and even then they stay in the system for records. Click Delete, then confirm; the notice is permanently removed.

- **UI Screenshot:** `notice-board-dash3.webp` — Notice Board detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash3.webp))

##### Notice Detail Page

- Clicking View on any notice opens the full detail page. The page has a back arrow at the top right to return to the previous page.
- The main area shows: A priority colour strip across the top of the notice card. The notice badges (such as Pinned, Urgent, and Published), the notice title, the “Posted by” name, and the posted date.
- The acknowledgement banner is shown only when acknowledgement is required and you have not yet acknowledged. The full notice description. Attachments to view or download.
- The Comments section, shown when comments are enabled, with a comment count. Each comment shows the author’s name, timestamp, and message, along with Reply and Hide replies links. Your own comments and replies are marked with a “You” tag so you can easily identify them. A delete icon appears on comments that can be removed.
- If the notice creator enabled Allow Comments, open the full notice and scroll down to the Comments section. Type your comment in the text box and click Post Comment. Managers can Reply to a comment (one level deep).
- You can delete your own comment, and managers can delete any comment. You cannot comment on your own notices, and you cannot reply to your own comments.
- The right sidebar is visible to managers only and contains two panels: Notice Info – shows Status, Priority, Target, Start Date, Expiry, Comments (Enabled or disabled), Acknowledgement (Required or Not required), and Pinned (Yes or No).
- Read Statistics section; managers with the right permission can see: The Read count (how many targeted users have opened it) and the Not Read count (how many have not opened it yet). The Acknowledged count (how many have clicked “I Acknowledge”, for critical notices).
- Read Rate % and Acknowledgement Rate % progress bars. A list of users who have read it, each with a timestamp, and a list of users who have not read it yet.

- **UI Screenshot:** `notice-board-dash4.webp` — Notice Board detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash4.webp))

##### Publishing a Notice

- A notice in Draft status is invisible to everyone except the creator and managers. To make it live, go to ‘Notice Board’ or ‘Manage Notices’ using the gear icon on the Board page.
- Find the draft notice and click the green checkmark Publish button, then confirm in the pop-up. The notice is now Published.
- Before publishing, the Start Date must be today or earlier; you cannot publish a notice whose start date is in the future. The Expiry Date, if set, must not have already passed; an already-expired notice cannot be published.
- Once published, the notice appears on the Board for all targeted users. If it is a Critical notice, a real-time pop-up alert is sent to targeted users instantly (this requires Pusher to be configured at the Super Admin site).
- A published notice can no longer be edited or deleted; it can only be Deactivated or Pinned/Unpinned.

##### Deactivating a Notice

- To manually stop showing a published notice before its Expiry Date, click the Deactivate button on the notice and confirm the popup.
- The notice moves to Deactivated status and disappears from the Board immediately.
- Deactivated notices are not deleted; they remain in the Manage Notices list for record-keeping.
- The difference between Expiry Date and Deactivate: the Expiry Date is automatic (the system hides the notice when the date passes and it still shows as “Published” ), while Deactivate is manual (you click the button to stop it early or immediately, and the status changes to “Deactivated” ).

##### Acknowledging a Notice (When Required)

- Some Critical notices require you to formally confirm that you have read and understood them.
- On the notice card you will see “Acknowledgment required” with an Acknowledge button. When you open the full notice, an orange banner appears at the top.
- Click “I Acknowledge”; the banner turns green and shows “You have acknowledged this notice.” Once acknowledged, it cannot be undone.

##### Critical Notice

- When a Critical priority notice is published, a pop-up alert automatically appears on screen for all targeted users who have not read it yet.
- The alert shows the notice title and a short description, with a Read More button and an I Acknowledge button.
- Users can dismiss it or click through to read the full notice. The pop-up only appears once per session per unread critical notice.

- **UI Screenshot:** `notice-board-dash5.webp` — Notice Board detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** With 8 product images and 5 doc screenshots, Notice Board exhibits a crisp, modern UI added in v7.8 (July 2026) and polished for RTL in v8.4. Employee Boards feature top quick-count metrics and notice cards adorned with 'New' badges, priority color strips, Pinned/Urgent/Published pills, and 'Acknowledgement required' callouts; Notice Detail displays a bold top priority strip, orange-to-green acknowledgement banner, downloadable attachments, and threaded comments; Manage Notices supports List/Grid switching with status-aware action menus (Draft allows Edit/Publish; Published allows Deactivate).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Notice Board | `notice-board-dash1.webp` | Notice Board detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash1.webp) |
| 2 | Notice Board | `notice-board-dash2.webp` | Notice Board detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash2.webp) |
| 3 | Manage Notices | `notice-board-dash3.webp` | Notice Board detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash3.webp) |
| 4 | Notice Detail Page | `notice-board-dash4.webp` | Notice Board detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash4.webp) |
| 5 | Critical Notice | `notice-board-dash5.webp` | Notice Board detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notice-board-dash/notice-board-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2026 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Notice Board Add-on : Notice Board Updated
- **v7.8** (July 6th 2026) [Added]: Add-on : Notice Board Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Support True Future Scheduled Auto-Publishing & Automated Unacknowledged Reminders

Currently the system explicitly blocks publishing any notice whose Start Date is in the future, forcing admins to manually log in on the start date to click Publish. Introduce a 'Scheduled' status automatically promoted to Published by cron at the exact Start Date/Time, plus automated escalation nudges to employees who haven't acknowledged a Critical policy after 48 hours.

### 6.2 [Architecture & API] Add Fallback Transport When Pusher Is Unconfigured and Exportable Acknowledgement Audit CSV

Real-time Critical pop-ups currently depend strictly on external Pusher configuration. Implement WebSocket/SSE/polling fallback so Critical modal alerts still appear on next page load without Pusher, and provide a one-click CSV/PDF Compliance Report listing Every Targeted Employee vs Read Timestamp vs Acknowledged Timestamp.

### 6.3 [UX & UI] Add Comment Moderation, Emoji Reactions, and Post-Publish Typo Amendment History

Editing is locked strictly to Draft status—meaning a simple typo on a Published notice forces deactivating and reposting a duplicate notice, resetting read receipts. Allow controlled 'Amend Published Notice' edits with a visible 'Edited' version history log and optional re-acknowledgement trigger for material policy changes.

### 6.4 [Master HRMS Integration] Bind Critical Policy Acknowledgements to Employee Compliance Files & Multi-Location Targeting

Notice Board is one of WorkDo's highest-value free HR Mobility modules (334 installs). In Master HRMS, extend Target Audience to Branch/Location, Shift, Employment Type, and Manager Team, and automatically archive every Critical notice acknowledgement (e.g., Code of Conduct, Safety Protocol, Handbook Update) onto the employee's permanent Compliance Dossier.
