# Trello — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Trello |
| **Full Marketplace Title** | Trello – Dash SaaS Add-On |
| **SEO Positioning Headline** | Trello Integration for Visual Kanban Project Boards |
| **Slug / Product ID** | `trello-dash-saas-add-on` (WP ID: `21305`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #254 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/trello-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/trello-integration-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Trello |
| **Captured Media Assets** | 10 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 913 Words |

---

## 2. Core Add-On Function

Integrates Trello's visual Kanban project boards directly into WorkDo Dash SaaS via Trello API Key and Authentication Token, enabling teams to manage Boards, Lists, colour-coded Labels, and Cards (with start/due dates and assigned members) with real-time bidirectional synchronization. Priced at $39 (8 sales), it lets agencies and operations teams run visual Kanban workflows without toggling between Trello and their primary ERP workspace.

### Primary Roles & Actors
- **Project Manager**
- **Workspace Administrator**
- **Team Member / Task Assignee**
- **Operations / Delivery Coordinator**

### Key Functional Capabilities
- Trello API Settings setup binding Trello Developer API Key and Authentication Token to unlock a dedicated sidebar Trello module
- Manage Boards view listing boards with Board Name, Lists (Count), Labels (Count), Last Activity, and quick-navigation icons to Lists, Labels, and Cards
- Manage Lists CRUD table per board displaying Name, Cards (Preview/Count), and row Actions
- Manage Labels CRUD table per board displaying Name, Color swatches, and row Actions for task categorization and prioritization
- Structured Kanban Board Cards workspace supporting per-list card creation, viewing, editing, and deletion with Name, Start Date, Due Date, and Members assignment—synchronized bidirectionally in real time with Trello

### Cross-Module Ecosystem Touchpoints
`Account` · `Projects`

---

## 3. High-Level Add-On Flow

Setup begins by obtaining a Trello API Key and Authentication Token from the Trello developer portal and saving both under Settings > Trello API Settings. Saving the credentials activates a dedicated Trello option in the Dash SaaS sidebar leading to Manage Trello Boards. From the Boards overview, users create new boards or click action icons inside any board entry to drill into Manage Lists, Manage Labels (name and color), or Manage Cards (Kanban view). Within the Kanban Board Cards screen, users click Create under any list column to add a card with Title, Start Date, Due Date, and assigned Members, or edit/delete existing cards. Because communication runs bidirectionally via the Trello REST API, cards or boards modified in Trello appear inside Dash SaaS and edits made in Dash SaaS reflect immediately in Trello.

```mermaid
flowchart TD
  A["Save Trello API Key and Token in Settings"] --> B["Open Sidebar Trello / Manage Boards"]
  B --> C["Create Board or Select Existing Board"]
  C --> D["Configure Board Lists and Color Labels"]
  D --> E["Open Kanban Board Cards View"]
  E --> F["Create Edit or Delete Cards with Dates and Members"]
  F --> G["Bidirectional Real-Time Sync with Trello Cloud"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Trello API Credential Binding | Admin enters Trello API Key and API Token in Trello API Settings and clicks Save | Stores developer credentials and verifies connectivity against the Trello REST API to retrieve workspace boards | Activates the Trello sidebar navigation item and populates Manage Trello Boards with live board counts and Last Activity timestamps |
| Board, List & Label Management | User creates a new Board, adds a List inside a board, or creates a colored Label | Calls Trello REST endpoints (`POST /1/boards`, `/1/lists`, `/1/labels`) and refreshes parent board counters | Updates the Boards, Lists, or Labels tables immediately and mirrors the structure inside the connected Trello account |
| Kanban Card Creation | User clicks Create beneath a list column on Board Cards, enters Name, Start Date, Due Date, selects Members, and submits | Dispatches `POST /1/cards` with list ID, date parameters, and Trello member IDs | Renders the new card in the corresponding Kanban column in Dash SaaS and publishes it live on Trello |
| Card Editing & Deletion | User opens a card to modify details/due date/members or deletes an outdated card | Issues `PUT /1/cards/{id}` or `DELETE /1/cards/{id}` against Trello API | Reflects the updated or removed card state across both Dash SaaS Kanban view and external Trello boards |
| External Trello Sync-Back | Collaborator adds or moves cards directly in Trello web/mobile app and user refreshes Dash SaaS | Queries live Trello board/list/card state via API | Displays up-to-date card positions, counts, and Last Activity without duplicate manual entry |


---

## 5. Changelog & Version History

- **Published:** 21 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.1` | March 21st 2025 | Added | Add-on : Trello Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Add Interactive Drag-and-Drop Kanban Column Transitions, Checklists, and Card Comments**
   The documented card form covers only Name, Start Date, Due Date, and Members, without drag-and-drop list transitions or rich card collaboration. Implement optimistic drag-and-drop card reordering (`PUT /1/cards/{id}` `idList`/`pos`), checklist progress bars, comment threads, and label pills directly on Kanban cards.

2. **[Architecture & API] Register Trello Webhooks for True Push Updates Instead of Pull-Only Refreshing**
   Relying purely on REST fetches on page load causes stale views and high API latency when multiple team members edit Trello simultaneously. Register Trello Webhook callbacks (`POST /1/webhooks`) to push live card moves and edits into Master HRMS over WebSockets/SSE.

3. **[Security & Compliance] Replace Shared Static API Key/Token with Per-User OAuth 1.0a/Atlassian Auth and Board Allowlisting**
   A single workspace Trello API token exposes every private board belonging to the token owner to all Dash SaaS users. Implement per-user OAuth authorization or explicit admin-curated board visibility mappings.

4. **[Master HRMS Integration] Connect Trello Onboarding & Recruiting Boards to Master HRMS Employee Lifecycle**
   Enable Master HRMS to map Trello boards to Employee Onboarding checklists or Hiring Pipelines—auto-creating an onboarding card assigned to IT/HR/Manager when a candidate accepts an offer, and syncing card completion back to HRMS onboarding progress.
