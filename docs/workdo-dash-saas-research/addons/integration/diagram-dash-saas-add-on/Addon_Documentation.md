# Diagram — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/diagram-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Diagram – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create diagrams, flowcharts, and visual workflows in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/diagram-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Diagram |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 268 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Project |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

After installing the Diagram Add-On, users open the Manage Diagrams page and click Create. In the creation screen, they provide a diagram Name, select Assigned Users for team collaboration, add a Description, and design the diagram on the interactive drag-and-drop canvas—customizing page orientation, paper size, background color, grid spacing, shadows, guides, and connector arrow styles. Clicking Create persists the diagram into the Manage Diagrams table. Assigned team members can subsequently View, Edit, or Delete the diagram, or copy its unauthenticated public share link so external clients, executives, or trainees can inspect the rendered visual in their browser without needing an account.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["User Opens Manage Diagrams and Clicks Create"] --> B["Enter Diagram Name Description and Assigned Users"]
  B --> C["Design Flowchart or Mind Map on Drag-and-Drop Canvas"]
  C --> D["Customize Colors Grid Paper Size Orientation and Arrows"]
  D --> E["Save Diagram to Workspace Directory"]
  E --> F{"Collaboration or External Sharing"}
  F -->|"Internal Team"| G["Assigned Users View and Edit Diagram"]
  F -->|"External Viewer"| H["Open Public Frontend Share Link Without Login"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Diagram Creation & Metadata Binding | User fills diagram Name, Assigned Users, Description, constructs shapes on the canvas, and clicks Create | Serializes canvas graph/XML/JSON state alongside style preferences and user-assignment pivot records | Saves the diagram, closes the editor/modal, and lists the new entry in the Manage Diagrams table under No, Name, Assigned Users, and Description |
| Canvas Styling & Layout Adjustment | Author toggles background color, grid size, shadows, guides, arrow routing, or portrait/landscape paper size | Updates live canvas rendering state and re-layouts grid/page guides client-side | Immediately reflects visual styling changes on the interactive drawing board prior to persistence |
| Role-Scoped Team Editing | Assigned workspace user clicks Edit on an existing diagram row | Verifies user assignment permission and hydrates the drag-and-drop editor with the saved diagram state | Loads the full editable diagram and saves subsequent revisions back to the workspace record |
| Unauthenticated Public Sharing | External viewer opens the generated public share URL | Resolves public token/slug without requiring session authentication and serves a read-only rendered view | Displays the diagram cleanly on the frontend while blocking unauthorized edits |
| Diagram Deletion | Authorized user clicks Delete on a diagram record and confirms | Removes the diagram payload, user assignments, and invalidates its public share URL | Removes the row from the Manage Diagrams table and returns a 404/unavailable response for any previously shared link |


### Documented Data Table Schemas
- **Columns:** No, Name, Assigned Users, and Description


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

The Diagram Add-On is a smart diagramming tool designed to help users visualize ideas, create professional diagrams, and collaborate effectively within an organization. It allows you to create flowcharts, mind maps, and project plans using an easy drag-and-drop interface. The software enables real-time collaboration, public sharing without login requirements, and provides extensive customization options for creating polished, professional visuals. It’s ideal for planning, training, and strategic visualization needs.

### How To Install Add-On?

To Set Up the Diagrams Add-On you can follow this link: Setup Add-On.

#### Manage Diagrams

- To create a new diagram, click the “Create” button at the top of the Manage Diagrams page. Fill out the form by entering the name of the diagram. Select the users you want to assign the diagram to (these options come from users who have the role of user).
- Enter a description of the diagram. Create your diagram using the diagram tool provided with its easy drag-and-drop functionality.
- You can fully control how your diagram looks. Change the background colour, grid size, page size, shadows, and even the shape and direction of connection arrows. You can pick a portrait or landscape view, set up guides, and style the chart to match your needs.
- After completing all fields, click “Create” to save the new diagram.
- The list page shows all diagrams with columns including No, Name, Assigned Users, and Description. You can search for specific diagrams, export the data, or add new diagrams using the buttons at the top. For each diagram, you can View (click to show Diagram), Copy (click to copy Diagram), Edit, or Delete using the action buttons.

- **UI Screenshot:** `diagram-dash1.webp` — Diagram Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash1.webp))

- **UI Screenshot:** `diagram-dash2.webp` — Diagram Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash2.webp))

- **UI Screenshot:** `diagram-dash3.webp` — Diagram Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash3.webp))

- **UI Screenshot:** `diagram-dash4.webp` — Diagram Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 7 product images and 4 documentation screenshots, the add-on pairs a standard WorkDo CRUD index table (No, Name, Assigned Users, Description, Actions) with a rich full-width embedded diagramming canvas (draw.io / mxGraph-style toolbar, shape stencil palette, and right-hand page/style inspector for grid, paper size, portrait/landscape, shadows, and arrows). The documentation is concise, leaving out explicit version history, export format buttons, or per-user view-vs-edit role toggles on the assignment field.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Diagrams | `diagram-dash1.webp` | Diagram Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash1.webp) |
| 2 | Manage Diagrams | `diagram-dash2.webp` | Diagram Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash2.webp) |
| 3 | Manage Diagrams | `diagram-dash3.webp` | Diagram Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash3.webp) |
| 4 | Manage Diagrams | `diagram-dash4.webp` | Diagram Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/diagram-dash/diagram-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 May 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.4** (June 11th 2025) [Added]: Add-on : Diagram Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Expiring, Password-Protected, and Revocable Public Share Links

Unauthenticated public share links with permanent URLs risk leaking internal process flows or org charts if forwarded. Add share link expiration dates, optional PIN/passcode protection, instant link regeneration/revocation, and explicit View-Only vs Can-Edit permissions per assigned user.

### 6.2 [Workflow & Automation] Implement Revision History, Conflict Locking, and Multi-Format Export (SVG/PNG/PDF/Mermaid)

Team editing without optimistic concurrency control or snapshots risks overwriting teammates' edits. Introduce automatic version snapshots with diff/restore, live collaborator presence cursors, and clean exports to PNG, SVG, PDF, and Mermaid syntax.

### 6.3 [UX & UI] Provide Pre-Built Enterprise Template Library and Project Entity Linking

Blank canvases slow adoption. Bundle starter templates (Onboarding Flowchart, Org Chart, Approval Swimlane, Sprint Architecture, Incident Escalation) and allow attaching diagrams directly to Projects, Departments, or SOP Knowledge Base articles.

### 6.4 [Master HRMS Integration] Auto-Generate Live Interactive Org Charts and Approval Workflow Diagrams from HRMS Data

In Master HRMS, turn the diagram engine from a static manual tool into a data-bound visualizer that can auto-generate reporting-line Org Charts from live Employee/Department hierarchy and render visual Leave/Expense/Recruitment approval flowcharts directly from workflow rules.
