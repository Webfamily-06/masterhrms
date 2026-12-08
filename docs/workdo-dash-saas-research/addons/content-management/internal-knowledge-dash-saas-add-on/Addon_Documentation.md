# Internal Knowledge (KB) — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/internal-knowledge-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Internal Knowledge – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, organize, and manage knowledge articles in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/internal-knowledge-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Internalknowledge |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1091 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | Create, View, Edit, Delete, Search, Grid View |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in System Setup > Brand Setting, where the administrator uploads the Site Logo (Dark Mode) and configures the KB Site Title, then creates foundational categories in Manage Books by specifying Book Title, assigned Users, and Description. Knowledge authors navigate to Manage Articles or My Articles, click Create, choose a parent Book from the dropdown, enter Title and Overview, pick the article Type via radio button (Document or Mind Map), and compose either rich-text content or an interactive multi-node Mind Map diagram. Employees discover resources through Search, Type/Book Filters, List/Grid View toggles, or direct URLs copied via Copy Books Link / Copy Link actions.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| KB Brand Customization | Admin uploads Site Logo (Dark Mode) and saves Site Title under Brand Settings | Stores logo media asset and title metadata in KB brand configuration | Applies custom logo and site title across the Internal Knowledge Base header and shared book views |
| Knowledge Book Creation & Access Binding | Manager creates a Book with Title, assigned Users, and Description | Inserts Book taxonomy record and maps user assignment visibility relationships | Displays the Book in Manage Books table (Title, Users, Description, Actions) and makes it selectable in Article creation dropdowns |
| Dual-Mode Article Authoring | Author toggles Type radio button between Document and Mind Map on Create Article form | Dynamically switches the content editor payload schema between HTML rich text and interactive node-graph JSON | Loads either the Rich Text Editor or the drag-and-drop Mindmap Creator canvas, saving the article under the chosen Book |
| Search, Multi-Filter & View Toggle | Employee searches by title, filters by Type or Book, and clicks Apply or switches between List View and Grid View | Executes filtered query on Manage Articles / My Articles and re-hydrates card or table projection | Displays matching articles with Title, Overview, Book badge, Type indicator (Document/Mind Map), and View/Edit/Delete actions |
| Direct Book Link Sharing | User clicks Copy Books Link (catalog) or row-level Copy Link on a specific Book | Generates direct shareable route URL for the knowledge portal or target book | Copies link to clipboard with confirmation feedback for instant sharing in chat or onboarding emails |


### Documented Data Table Schemas
- **Columns:** Title, Overview, Book, Type, and Actions
- **Columns:** article title, description content, book title, and article type indicator
- **Columns:** Title, Overview, Book, Type, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Internal Knowledge Add-On helps you create a central place to store and organize company information. Content is organized into Books, which act like folders, and Articles, which hold the actual content inside each book, written as regular documents or mind maps. You can assign specific users to each book so only the right people have access. With easy search, filters, and the option to duplicate articles, your team can quickly find and manage the information they need in one place.

### How To Install The Add-On?

To Set Up the Internal Knowledge Add-On, you can follow this link: Setup Add-On.

### How to Use The Internal Knowledge Add-On?


#### Manage Books

- To create a new book, click the “Create” button on the book page. Enter the book title which will serve as the main identifier and organizational category for related articles. Select multiple users from your organization who will have access to this book and its contents. Add an optional description that explains the book’s purpose, scope, or contents to help users understand what type of information they’ll find within.
- The Manage Books page displays a table of the book’s Title, Users, and Description columns, along with an Action column. Use the search bar to find a specific book by its title.
- Click the Filters button to filter the book list using the user dropdown options, then click Apply to filter the data or Clear to reset it. Use the Copy Books Link button at the top to copy a shareable link to the entire Books list.
- In the Action column, you can use the Copy Link button to copy a direct link to that specific book, the View button to see the book’s full details, the Edit button to update the book’s details, and the Delete button to permanently remove it from the system.
- When you click the View button, the Book Details page opens, showing full information about the selected book. At the top, you’ll see the book’s title and description. Use the back arrow in the top right to return to the Manage Books list. The Assigned Users section shows all users assigned to that book.
- The Articles section lists all articles included in the book. Click any article title to open it. Each article also shows its content type (Document or Mind Map) and the associated company or author name.

- **UI Screenshot:** `internal-knowledge-kb-dash1.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash1.webp))

#### Manage Articles

- To create a new article, click the “Create” button on the Manage Articles page. Select a Book from the dropdown (comes from the Manage Books section). Enter a Title. Enter an Overview describing the article.
- Select a Type (Document or Mind Map) by using the radio button. Then enter the Content for the article using the rich text editor. Click “Create” to save the article or “Cancel” to discard it.
- The Manage Articles page displays a table of your articles with columns for Title, Overview, Book, Type, and Actions. Use the Search bar to find a specific article by title, and toggle between list view and grid view using the icons.
- Click the Filters button to filter articles by Type or Book using the dropdowns, then click Apply to filter the data or Clear to reset it.
- In the Actions column, you can use the Copy Link option to copy a direct link to that article, Duplicate to create a copy of it, View to see the article’s full details, Edit to update the article, or Delete to permanently remove it.
- When you click the Duplicate option, a new window opens showing a copy of the article’s information. The Book, Title, Description, Type, and Content are already filled in for you. You can change any of these details if needed, then click “Duplicate” to save it as a brand-new article, or click “Cancel” if you don’t want to create the copy.

- **UI Screenshot:** `internal-knowledge-kb-dash2.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash2.webp))

- **UI Screenshot:** `internal-knowledge-kb-dash3.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash3.webp))

- Articles are directly connected to the Book section, meaning you must have at least one book created before you can add articles. The book assignment determines which users will have access to view and interact with your article content.
- The list page shows all articles with columns for article title, description content, book title, and article type indicator. You can Add new articles, or use Grid View for alternative display formatting.
- In the actions column, you can Copy which opens the document or mind map for viewing, Duplicate to create a copy of the article for modification or reuse, Show to view the complete article document or mind map, Edit article content and settings, or Delete articles when no longer required.

- **UI Screenshot:** `internal-knowledge-kb-dash4.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash4.webp))

#### My Articles

- To create a new article, click the “Create” button on the Manage My Articles page. Select a Book from the dropdown (comes from the Manage Books section). Enter a Title, and Overview describing the article.
- Select a Type (Document or Mind Map) by using the radio button. Then enter the Content for the article using the rich text editor. Click “Create” to save the article or “Cancel” to discard it.
- The Manage My Articles page displays a table of your articles with columns for Title, Overview, Book, Type, and Actions. Use the Search bar to find a specific article by title, and toggle between list view and grid view using the icons.
- Click the Filters button to filter articles by Type or Book using the dropdowns, then click Apply to filter the data or Clear to reset it.
- In the Actions column, you can use the Copy Link option to copy a direct link to that article, Duplicate to create a copy of it, View to see the article’s full details, Edit to update the article, or Delete to permanently remove it.
- When you click the Duplicate option, a new window opens showing a copy of the article’s information. The Book, Title, Description, Type, and Content are already filled in for you. You can change any of these details if needed, then click “Duplicate” to save it as a brand-new article, or click “Cancel” if you don’t want to create the copy.

- **UI Screenshot:** `internal-knowledge-kb-dash5.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash5.webp))

#### System Setup


##### Brand Setting

- In the Brand Settings section, you configure your application’s basic branding elements. Upload your Site Logo (Dark Mode) that will appear in the header section of your application, add a Favicon that will appear in browser tabs, and enter your Footer Text, which typically includes copyright information.
- You also need to set your Site Title, which is the name of your application that will be displayed throughout the system. These branding details will be visible across your entire application and help establish your company’s visual identity.

- **UI Screenshot:** `internal-knowledge-kb-dash6.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash6.webp))

- **UI Screenshot:** `internal-knowledge-kb-dash7.webp` — internal knowledge ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across an extensive 14 product screenshots and 7 documentation screenshots (polished in v8.0 and v8.3 for UI, responsiveness, and RTL), the UI spans a Brand Settings form, a Manage Books data table with user filters and Copy Link actions, List and Grid views for Manage Articles and My Articles with clear Document/Mind Map type pills, and a canvas-based interactive Mindmap workspace.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Books | `internal-knowledge-kb-dash1.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash1.webp) |
| 2 | Manage Articles | `internal-knowledge-kb-dash2.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash2.webp) |
| 3 | Manage Articles | `internal-knowledge-kb-dash3.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash3.webp) |
| 4 | Manage Articles | `internal-knowledge-kb-dash4.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash4.webp) |
| 5 | My Articles | `internal-knowledge-kb-dash5.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash5.webp) |
| 6 | Brand Setting | `internal-knowledge-kb-dash6.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash6.webp) |
| 7 | Brand Setting | `internal-knowledge-kb-dash7.webp` | internal knowledge | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/internal-knowledge-kb-dash/internal-knowledge-kb-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Internal Knowledge (KB) Add-on : Internal Knowledge (KB) Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Internal Knowledge Add-on : Internal Knowledge Updated
- **v2.8** (October 6th 2023) [Added]: Add-on : Internal Knowledge (KB) Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Department-Scoped Onboarding Playbooks & AI RAG Policy Assistant

Auto-assign Knowledge Books by Master HRMS Department, Location, and Role (e.g., India vs US Leave Policy Books) and index all approved articles into a permission-aware RAG search assistant inside Employee Self-Service to answer HR policy questions with citations.

### 6.2 [Workflow & Automation] Article Review Cycles, Stale Content Alerts & Draft/Publish States

Add Draft/Published/Archived editorial lifecycle states plus a 'Next Review Date' owner schedule (e.g., every 180 days) so outdated HR handbooks and SOPs automatically alert owners before employees rely on obsolete rules.

### 6.3 [UX & UI] Full-Text Content Search, Article Helpfulness Feedback & TOC Navigation

Upgrade title-only search to instant full-text search across article bodies and mindmap node labels, auto-generate sticky Table-of-Contents sidebars on long Document articles, and capture 'Was this helpful?' votes to identify documentation gaps.

### 6.4 [Security & Compliance] Authenticated Access Enforcement on Shared Book Links & Revision Audit

Allow toggling whether Copy Book Link URLs require workspace authentication (preventing accidental public leakage of internal HR salary bands or IT runbooks) and maintain full edit revision history per article.
