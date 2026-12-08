# Notes — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/notes-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Notes – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, organize, and manage notes in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/notes-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Notes |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 660 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, Assign, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Any user with role permission opens the Notes section from the sidebar, where their workspace is cleanly split into two responsive card grids: Personal Notes and Shared Notes. Clicking the prominent Create/Add button opens the note form where the user enters a Title, selects a Color swatch for visual grouping, chooses Type (Personal for private visibility, or Shared—triggering recipient user selection), writes the Description, and optionally checks 'Is Pinned' to lock the card to the top of the layout. Saving immediately renders the color-accented card in the appropriate section, where users and shared collaborators scan previews, edit content, toggle pins, or delete outdated notes.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["User Logs In with Role-Scoped Notes Access"] --> B["View Split Grid: Personal Notes & Shared Notes"]
  B --> C["Click Create & Enter Title, Color Label & Description"]
  C --> D{"Select Note Visibility Type"}
  D -->|"Personal"| E["Restrict Visibility Strictly to Creator"]
  D -->|"Shared"| F["Assign Target Workspace Users for Collaboration"]
  E --> G["Optionally Toggle Is Pinned to Fix Card at Top"]
  F --> G
  G --> H["Render Color-Coded Card in Responsive Grid with Edit/Delete"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Visibility Type Conditional Assignment | User switches Note Type from Personal to Shared inside the Create Note form | Reveals mandatory collaborator multi-select user picker bound to workspace users | Enables selecting specific team members who will see the card inside their Shared Notes section |
| Pinned Ordering Persistence | User enables 'Is Pinned' when creating or editing a note | Sets `is_pinned = true` and orders query results by `is_pinned DESC, updated_at DESC` | Anchors the note card permanently at the top of the Personal or Shared grid regardless of newer notes created later |
| Role-Scoped Grid Hydration | Employee opens the Notes page after logging in | Queries private notes owned by `auth_user_id` separately from shared notes where `auth_user_id` is in the assigned collaborator pivot | Renders two cleanly separated card sections (Personal Notes and Shared Notes) showing color borders, titles, and description previews |
| Note Update & Deletion | Authorized owner edits note text/color/sharing or clicks Delete on a card | Verifies role/ownership permission and updates or soft/hard deletes the record | Immediately reflects changes across the creator's and (for shared notes) collaborators' card grids |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Notes software is a comprehensive note-taking and sharing platform designed to help individuals and teams organize their thoughts, ideas, and information efficiently. This system allows users to create, manage, and share notes with customizable colors and types. The software supports both personal note-taking for individual use and shared notes for team collaboration. Users can organize their notes visually through a card-based interface, making it easy to quickly scan and access important information. Whether you’re taking personal notes for daily tasks or sharing important information with team members, this software provides the tools needed to keep your notes organized and accessible.

### How to Install the Add-On?

To Set Up the Notes Add-On, you can follow this link: Setup Add-On.

### How to use the Notes Add-On?


#### Notes Management

- To create a new note, click the “Create” button located on the notes page. This will open the note creation form where you need to fill in several important details.
- Start by entering the Title for your note, which should clearly describe the content or purpose of the note. Next, select a Color to help visually organize and categorize your notes – this makes it easier to quickly identify different types of notes at a glance.
- Choose the Type of note you want to create from the available options: Personal or Shared. If you select Personal, the note will only be visible to you.
- You can mark your note as Is Pinned to keep it at the top of your notes list. Pinned notes remain fixed in position regardless of when they were created or modified, ensuring that your most important or frequently accessed notes are always visible and easy to find.
- Use the Is Favorite option to mark notes that are particularly important or that you reference often. Favorited notes can be filtered and viewed separately, allowing you to quickly access your most valued content without searching through all your notes.
- However, if you select Shared, an additional field called “Assign to” will appear, where you need to select users from the dropdown menu who should have access to this shared note. This dropdown connects to your user management system.
- Finally, add a Description that contains the actual content of your note – this is where you write the detailed information, ideas, or instructions you want to capture.

- **UI Screenshot:** `notes-dash1.webp` — Notes Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash1.webp))

- The notes are displayed in a grid format with two distinct sections: Personal Notes and Shared Notes. Each section shows your notes as cards displaying the Title and Description, making it easy to quickly scan through your notes and find what you need. If a note is marked as Is Pinned, a pin icon will be displayed on the note card, indicating that it’s pinned to the top of the list. Similarly, if a note is marked as Is Favorite, a star icon will appear on the card, helping you quickly identify your favorite notes at a glance.

- **UI Screenshot:** `notes-dash2.webp` — Notes Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash2.webp))

- Available actions for each note include Edit to modify the note’s title, color, type, assigned users, or description, and Delete to permanently remove notes you no longer need. The card-based layout provides a clean and organized way to view all your notes while keeping personal and shared notes clearly separated for better organization.

- **UI Screenshot:** `notes-dash3.webp` — Notes Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash3.webp))

#### User Login

- Users have dedicated login access that allows them to interact with the Notes Add-On based on their assigned roles and permissions.
- Users can create and manage notes by entering a Title, selecting a Color, choosing a Type (Personal or Shared), and entering a Description. If a note is marked as Shared, users must also assign it to specific individuals using the Assign To dropdown, which pulls from the user list.
- Within the Notes section, the interface is divided into two parts: Personal Notes and Shared Notes. Notes are displayed in a clear card view, showing the Title and Description for easy browsing. Users can quickly perform actions such as Edit to update note content or Delete to remove unnecessary notes.

- **UI Screenshot:** `notes-dash4.webp` — Notes Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 6 product images and 4 doc screenshots, Notes adopts a familiar Google Keep-style two-zone card grid: a clean header with a prominent Add button above separate Personal Notes and Shared Notes sections filled with color-coded cards displaying titles, preview excerpts, pin indicators, and concise Edit/Delete icons.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Notes Management | `notes-dash1.webp` | Notes Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash1.webp) |
| 2 | Notes Management | `notes-dash2.webp` | Notes Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash2.webp) |
| 3 | Notes Management | `notes-dash3.webp` | Notes Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash3.webp) |
| 4 | User Login | `notes-dash4.webp` | Notes Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/notes-dash/notes-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.6** (May 29th 2026) [Updated]: Add-on : Note Updated
- **v5.6** (December 23rd 2024) [Updated]: Add-on : Notes Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : Notes Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Add Rich-Text/Checklist Formatting, Tagging, Full-Text Search & Archiving

Plain text descriptions with only a Color picker quickly become unmanageable once users accumulate dozens of notes—and the signals show no Search or Filter controls at all. Add instant keyword search, color/tag filtering, interactive to-do checkboxes inside note cards, Markdown/rich-text formatting, and an Archive state separate from Delete.

### 6.2 [Workflow & Automation] Enable Entity-Linked Contextual Notes & Read-Only vs Co-Edit Sharing Permissions

Notes currently float disconnected from core ERP entities and share with binary all-or-nothing access. Allow linking any note directly to an Employee, Project, Lead, or Ticket, distinguish View-Only vs Can-Edit collaborator rights on Shared Notes, and add one-click 'Convert Note to Task/Reminder'.

### 6.3 [Security & Compliance] Prevent Accidental Sensitive Data Retention & Support Collaborator Audit Trail

Shared notes edited by multiple users lack revision history or last-edited attribution, making it impossible to recover accidentally overwritten instructions. Store lightweight version snapshots with editor timestamps and prevent unauthorized non-owners from deleting shared team notes.

### 6.4 [Master HRMS Integration] Power Manager Private 1:1 Coaching Notes & Employee Handover Scratchpads

In Master HRMS, embed this lightweight Personal vs Shared note pattern directly inside the Employee Profile & Manager Hub—giving managers private pinned coaching notes ('Personal') alongside transparent performance prep notes ('Shared' with the employee) and exit handover notes shared with successors.
