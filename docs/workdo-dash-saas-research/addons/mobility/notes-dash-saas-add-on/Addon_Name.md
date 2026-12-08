# Notes — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Notes |
| **Full Marketplace Title** | Notes – Dash SaaS Add-On |
| **SEO Positioning Headline** | Business Notes Software for Team Knowledge Capture |
| **Slug / Product ID** | `notes-dash-saas-add-on` (WP ID: `2929`) |
| **Primary Category** | Mobility (`mobility`) |
| **All Categories** | Mobility |
| **Catalog Popularity Rank** | #33 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 136 sales · 4.7/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/notes-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/notes-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Notes |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 660 Words |

---

## 2. Core Add-On Function

Provides a lightweight personal diary and team sticky-note workspace inside WorkDo Dash SaaS, enabling individual employees and collaborators to capture quick thoughts, meeting jottings, and shared reference snippets in a clean color-coded card grid. With clear separation between Personal Notes and Shared Notes, role-governed user access, and top-of-board pinning, it keeps everyday operational reminders organized without leaving the ERP workspace.

### Primary Roles & Actors
- **Company Administrator / Manager**
- **Individual Staff Member (Personal Notes Owner)**
- **Collaborating Team Member (Shared Notes Viewer/Contributor)**

### Key Functional Capabilities
- Fast note creation capturing Title, visual categorization Color label, Type (Personal vs Shared), user assignment (for Shared notes), Description, and 'Is Pinned' priority flag
- Dual-section responsive card-style grid layout strictly separating Personal Notes (private to creator) from Shared Notes (visible to selected team members)
- Persistent note pinning ('Is Pinned') keeping critical notes anchored at the top of the grid regardless of creation or modification timestamps
- Role-permissioned User Login Panel giving employees scoped access to create, edit, assign, and delete their notes according to workspace RBAC

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Any user with role permission opens the Notes section from the sidebar, where their workspace is cleanly split into two responsive card grids: Personal Notes and Shared Notes. Clicking the prominent Create/Add button opens the note form where the user enters a Title, selects a Color swatch for visual grouping, chooses Type (Personal for private visibility, or Shared—triggering recipient user selection), writes the Description, and optionally checks 'Is Pinned' to lock the card to the top of the layout. Saving immediately renders the color-accented card in the appropriate section, where users and shared collaborators scan previews, edit content, toggle pins, or delete outdated notes.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Visibility Type Conditional Assignment | User switches Note Type from Personal to Shared inside the Create Note form | Reveals mandatory collaborator multi-select user picker bound to workspace users | Enables selecting specific team members who will see the card inside their Shared Notes section |
| Pinned Ordering Persistence | User enables 'Is Pinned' when creating or editing a note | Sets `is_pinned = true` and orders query results by `is_pinned DESC, updated_at DESC` | Anchors the note card permanently at the top of the Personal or Shared grid regardless of newer notes created later |
| Role-Scoped Grid Hydration | Employee opens the Notes page after logging in | Queries private notes owned by `auth_user_id` separately from shared notes where `auth_user_id` is in the assigned collaborator pivot | Renders two cleanly separated card sections (Personal Notes and Shared Notes) showing color borders, titles, and description previews |
| Note Update & Deletion | Authorized owner edits note text/color/sharing or clicks Delete on a card | Verifies role/ownership permission and updates or soft/hard deletes the record | Immediately reflects changes across the creator's and (for shared notes) collaborators' card grids |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Note Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : Notes Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Notes Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Add Rich-Text/Checklist Formatting, Tagging, Full-Text Search & Archiving**
   Plain text descriptions with only a Color picker quickly become unmanageable once users accumulate dozens of notes—and the signals show no Search or Filter controls at all. Add instant keyword search, color/tag filtering, interactive to-do checkboxes inside note cards, Markdown/rich-text formatting, and an Archive state separate from Delete.

2. **[Workflow & Automation] Enable Entity-Linked Contextual Notes & Read-Only vs Co-Edit Sharing Permissions**
   Notes currently float disconnected from core ERP entities and share with binary all-or-nothing access. Allow linking any note directly to an Employee, Project, Lead, or Ticket, distinguish View-Only vs Can-Edit collaborator rights on Shared Notes, and add one-click 'Convert Note to Task/Reminder'.

3. **[Security & Compliance] Prevent Accidental Sensitive Data Retention & Support Collaborator Audit Trail**
   Shared notes edited by multiple users lack revision history or last-edited attribution, making it impossible to recover accidentally overwritten instructions. Store lightweight version snapshots with editor timestamps and prevent unauthorized non-owners from deleting shared team notes.

4. **[Master HRMS Integration] Power Manager Private 1:1 Coaching Notes & Employee Handover Scratchpads**
   In Master HRMS, embed this lightweight Personal vs Shared note pattern directly inside the Employee Profile & Manager Hub—giving managers private pinned coaching notes ('Personal') alongside transparent performance prep notes ('Shared' with the employee) and exit handover notes shared with successors.
