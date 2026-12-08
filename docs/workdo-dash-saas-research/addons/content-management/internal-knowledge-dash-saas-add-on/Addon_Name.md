# Internal Knowledge (KB) — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Internal Knowledge (KB) |
| **Full Marketplace Title** | Internal Knowledge (KB) – Dash SaaS Add-On |
| **SEO Positioning Headline** | Internal Knowledge Base Software for Team Documentation |
| **Slug / Product ID** | `internal-knowledge-dash-saas-add-on` (WP ID: `4283`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #45 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 119 sales · 4.9/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/internal-knowledge-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/internal-knowledge-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Internalknowledge |
| **Captured Media Assets** | 14 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1091 Words |

---

## 2. Core Add-On Function

Internal Knowledge (KB) provides a structured internal wiki and visual learning hub inside WorkDo Dash SaaS where organizations organize company policies, SOPs, training guides, and operational manuals into Books and Articles. Beyond traditional rich-text Document articles, it features an interactive drag-and-drop Mindmap Creator for visually breaking down complex workflows and concepts into connected node trees. With user-scoped book access, personal 'My Articles' views, shareable direct book links, and white-label Brand Settings, it reduces repetitive internal questions and accelerates staff onboarding.

### Primary Roles & Actors
- **HR & L&D Knowledge Manager**
- **Department Heads & Subject Matter Experts**
- **Company Employees (Knowledge Readers)**
- **Workspace Administrator (Brand Setup)**

### Key Functional Capabilities
- Hierarchical Knowledge Book organization grouping related articles under named Books with user assignment, descriptions, user-based filtering, and one-click Copy Book Link / Copy Books Link sharing
- Dual-format Knowledge Article authoring supporting both Rich Text 'Document' articles and interactive drag-and-drop 'Mind Map' node diagrams
- Dedicated 'Manage Articles' workspace and user-filtered 'My Articles' view featuring List View and Grid View toggles plus search and Type/Book dropdown filters
- Interactive Mindmap Creator enabling authors to build branching parent-child visual concept trees with drag-and-drop manipulation
- Dedicated System Setup > Brand Setting screen allowing admins to upload a Dark Mode Site Logo and configure the Knowledge Base Site Title

### Cross-Module Ecosystem Touchpoints
`System Setup`

---

## 3. High-Level Add-On Flow

Setup starts in System Setup > Brand Setting, where the administrator uploads the Site Logo (Dark Mode) and configures the KB Site Title, then creates foundational categories in Manage Books by specifying Book Title, assigned Users, and Description. Knowledge authors navigate to Manage Articles or My Articles, click Create, choose a parent Book from the dropdown, enter Title and Overview, pick the article Type via radio button (Document or Mind Map), and compose either rich-text content or an interactive multi-node Mind Map diagram. Employees discover resources through Search, Type/Book Filters, List/Grid View toggles, or direct URLs copied via Copy Books Link / Copy Link actions.

```mermaid
flowchart TD
  A["Configure KB Brand Settings: Site Title & Dark Mode Logo"] --> B["Create Knowledge Books with Title, Description & Assigned Users"]
  B --> C["Create Article under Book: Enter Title, Overview & Type"]
  C --> D{"Select Article Type"}
  D -->|"Document"| E["Author Formatted Content in Rich Text Editor"]
  D -->|"Mind Map"| F["Build Connected Parent-Child Nodes in Drag-and-Drop Mindmap"]
  E --> G["Browse via Manage Articles, My Articles, List/Grid & Filters"]
  F --> G
  G --> H["Share Knowledge via Copy Books Link or Direct Book Link"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| KB Brand Customization | Admin uploads Site Logo (Dark Mode) and saves Site Title under Brand Settings | Stores logo media asset and title metadata in KB brand configuration | Applies custom logo and site title across the Internal Knowledge Base header and shared book views |
| Knowledge Book Creation & Access Binding | Manager creates a Book with Title, assigned Users, and Description | Inserts Book taxonomy record and maps user assignment visibility relationships | Displays the Book in Manage Books table (Title, Users, Description, Actions) and makes it selectable in Article creation dropdowns |
| Dual-Mode Article Authoring | Author toggles Type radio button between Document and Mind Map on Create Article form | Dynamically switches the content editor payload schema between HTML rich text and interactive node-graph JSON | Loads either the Rich Text Editor or the drag-and-drop Mindmap Creator canvas, saving the article under the chosen Book |
| Search, Multi-Filter & View Toggle | Employee searches by title, filters by Type or Book, and clicks Apply or switches between List View and Grid View | Executes filtered query on Manage Articles / My Articles and re-hydrates card or table projection | Displays matching articles with Title, Overview, Book badge, Type indicator (Document/Mind Map), and View/Edit/Delete actions |
| Direct Book Link Sharing | User clicks Copy Books Link (catalog) or row-level Copy Link on a specific Book | Generates direct shareable route URL for the knowledge portal or target book | Copies link to clipboard with confirmation feedback for instant sharing in chat or onboarding emails |


---

## 5. Changelog & Version History

- **Published:** 06 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Internal Knowledge (KB) Add-on : Internal Knowledge (KB) Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Internal Knowledge Add-on : Internal Knowledge Updated |
| `v2.8` | October 6th 2023 | Added | Add-on : Internal Knowledge (KB) Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Department-Scoped Onboarding Playbooks & AI RAG Policy Assistant**
   Auto-assign Knowledge Books by Master HRMS Department, Location, and Role (e.g., India vs US Leave Policy Books) and index all approved articles into a permission-aware RAG search assistant inside Employee Self-Service to answer HR policy questions with citations.

2. **[Workflow & Automation] Article Review Cycles, Stale Content Alerts & Draft/Publish States**
   Add Draft/Published/Archived editorial lifecycle states plus a 'Next Review Date' owner schedule (e.g., every 180 days) so outdated HR handbooks and SOPs automatically alert owners before employees rely on obsolete rules.

3. **[UX & UI] Full-Text Content Search, Article Helpfulness Feedback & TOC Navigation**
   Upgrade title-only search to instant full-text search across article bodies and mindmap node labels, auto-generate sticky Table-of-Contents sidebars on long Document articles, and capture 'Was this helpful?' votes to identify documentation gaps.

4. **[Security & Compliance] Authenticated Access Enforcement on Shared Book Links & Revision Audit**
   Allow toggling whether Copy Book Link URLs require workspace authentication (preventing accidental public leakage of internal HR salary bands or IT runbooks) and maintain full edit revision history per article.
