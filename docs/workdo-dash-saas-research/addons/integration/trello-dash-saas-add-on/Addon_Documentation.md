# Trello — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/trello-integration-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Trello – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Trello integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/trello-integration-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Trello |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 913 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, Projects |
| **Detected UI Actions** | Create, Edit, Delete, Assign, View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by obtaining a Trello API Key and Authentication Token from the Trello developer portal and saving both under Settings > Trello API Settings. Saving the credentials activates a dedicated Trello option in the Dash SaaS sidebar leading to Manage Trello Boards. From the Boards overview, users create new boards or click action icons inside any board entry to drill into Manage Lists, Manage Labels (name and color), or Manage Cards (Kanban view). Within the Kanban Board Cards screen, users click Create under any list column to add a card with Title, Start Date, Due Date, and assigned Members, or edit/delete existing cards. Because communication runs bidirectionally via the Trello REST API, cards or boards modified in Trello appear inside Dash SaaS and edits made in Dash SaaS reflect immediately in Trello.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save Trello API Key and Token in Settings"] --> B["Open Sidebar Trello / Manage Boards"]
  B --> C["Create Board or Select Existing Board"]
  C --> D["Configure Board Lists and Color Labels"]
  D --> E["Open Kanban Board Cards View"]
  E --> F["Create Edit or Delete Cards with Dates and Members"]
  F --> G["Bidirectional Real-Time Sync with Trello Cloud"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Trello API Credential Binding | Admin enters Trello API Key and API Token in Trello API Settings and clicks Save | Stores developer credentials and verifies connectivity against the Trello REST API to retrieve workspace boards | Activates the Trello sidebar navigation item and populates Manage Trello Boards with live board counts and Last Activity timestamps |
| Board, List & Label Management | User creates a new Board, adds a List inside a board, or creates a colored Label | Calls Trello REST endpoints (`POST /1/boards`, `/1/lists`, `/1/labels`) and refreshes parent board counters | Updates the Boards, Lists, or Labels tables immediately and mirrors the structure inside the connected Trello account |
| Kanban Card Creation | User clicks Create beneath a list column on Board Cards, enters Name, Start Date, Due Date, selects Members, and submits | Dispatches `POST /1/cards` with list ID, date parameters, and Trello member IDs | Renders the new card in the corresponding Kanban column in Dash SaaS and publishes it live on Trello |
| Card Editing & Deletion | User opens a card to modify details/due date/members or deletes an outdated card | Issues `PUT /1/cards/{id}` or `DELETE /1/cards/{id}` against Trello API | Reflects the updated or removed card state across both Dash SaaS Kanban view and external Trello boards |
| External Trello Sync-Back | Collaborator adds or moves cards directly in Trello web/mobile app and user refreshes Dash SaaS | Queries live Trello board/list/card state via API | Displays up-to-date card positions, counts, and Last Activity without duplicate manual entry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Trello Integration Add-On helps you connect your Trello account with the system so you can manage tasks and projects more easily. It lets you bring your Trello boards, lists, and cards into one place, so you don’t have to switch between different platforms to stay updated. Whether you’re handling daily tasks or planning big projects, this Add-On makes it easier to organize and work with your team. This documentation will guide you through the setup and explain how to use the features of the Trello Integration Add-On in a simple and clear way.

### How To Install The Add-On?

To Set Up the Trello Add-On you can follow this link: Setup Add-On.

### How To Use the Trello Add-On?

- After you buy the Trello Add-On, go to the Settings section of your platform where you’ll find an option to enter your Trello API Key and Trello API Token so that the platform can connect with your Trello account.
- To get your Trello key, you can simply watch this short YouTube video which explains it clearly:
- After you get the API key and token, copy them and paste them into the given fields on the platform.
- Once both details are filled in, click on Save to connect Trello with your platform.

- **UI Screenshot:** `trello-dash1.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash1.webp))

#### Trello on the Platform

- After the setup is done, you will see a new Trello option in the sidebar menu of your platform which will take you to a dedicated Trello page inside the system.

- **UI Screenshot:** `trello-dash2.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash2.webp))

#### Manage Boards

To create a new board, navigate to the Manage Trello Boards page. At the top, you will see the page action buttons. Click the Create button.

The Boards table displays the following columns:

- Board Name
- Lists (Count)
- Labels (Count)
- Last Activity
- Actions: This column contains the following action buttons:

Enter the following fields for a new board:

- Name: Enter the name of your board.
- Description: (Optional) Enter a description for your board.

Click Save to complete the process.

You can also use the Edit button to update the board details or the Delete button to remove the board whenever you want.

- **UI Screenshot:** `trello-dash3.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash3.webp))

#### Manage Lists

To create a list, navigate to the Manage Trello Boards page. Inside each board card, you will see the List icon/button. Click it to open the Board Lists page.

The Lists table displays the following columns:

- Name
- Cards (Preview/Count)
- Actions: This column contains the following action buttons:

At the top of this page, you will see the page action buttons. Click the Create button to open the Create List form.

Enter the following fields:

- Name: Enter the name of the list.

Click Create. Your list will be added successfully.

You can also use the Edit button to update the list name or the Delete button to remove the list whenever you want.

- **UI Screenshot:** `trello-dash4.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash4.webp))

#### Manage Labels

To create a label, navigate to the Manage Trello Boards page. Inside each board card, you will see the Label icon/button. Click it to open the Board Labels page.

The Labels table displays the following columns:

- Name
- Color
- Actions: This column contains the following action buttons:

At the top of this page, you will see the page action buttons. Click the Create button to open the Create Label form.

Enter the following fields:

- Name: Enter the name of the label.
- Color: Choose a color for the label.

Click Create. Your label will be created.

You can also use the Edit button to update the label details or the Delete button to remove the label whenever you want.

- **UI Screenshot:** `trello-dash5.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash5.webp))

#### Manage Cards

To create cards, navigate to the Manage Trello Boards page. Inside each board card, you will see the Trello icon/button. Click it to open the Board Cards page.

Under every list, there is a Create button you can click to add a new card.

Enter the following fields:

- Name: Enter the card’s title.
- Start Date: Select a start date for the task.
- Due Date: Select a due date for the task.
- Members: Assign members from the dropdown list.
- Labels: Choose applicable labels.
- Description: Add a detailed description.

After the card is created, it will show up under that list. If you want to make any changes to a card, you can click the Edit button, update the information, and then save your changes.

If a card is no longer needed, you can click the Delete button to remove it from the list.

To see all the details about a card, you can click the View button which will open a page showing the board name, list name, card title, description, start date, due date, labels, and assigned members.

Manage Comments

You can also view and add comments to a card when you open it in view mode.

- Comment Text: Enter your comment or update note.

This is helpful for adding updates or notes. You can also Edit and Delete your comments using the respective action buttons.

Move Cards Between Lists

You can easily move a card from one list to another by dragging it with your mouse and dropping it into the new list where it belongs, which helps you stay organized as tasks move forward.

- **UI Screenshot:** `trello-dash6.webp` — trello ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash6.webp))

#### Trello and the Platform Work Together in Real Time

- Any changes you make in Trello, such as adding or updating cards, will automatically appear inside your platform so you don’t have to do it twice.
- The same way, if you make any changes or create new boards, lists, or cards from within the platform, they will show up in your Trello account as well.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 10 product screenshots and 6 documentation images, Trello delivers a clean multi-level project UI: a Manage Boards index (displaying Board Name, Lists count, Labels count, Last Activity, and 3 quick-drill icon buttons for Lists, Labels, and Kanban Cards), dedicated Lists and Labels CRUD tables, and a visual Kanban Board Cards screen with per-column Create buttons. Notably, drag-and-drop card movement across columns, checklists, comments, and file attachments are not documented in the current card form.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use the Trello Add-On? | `trello-dash1.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash1.webp) |
| 2 | Trello on the Platform | `trello-dash2.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash2.webp) |
| 3 | Manage Boards | `trello-dash3.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash3.webp) |
| 4 | Manage Lists | `trello-dash4.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash4.webp) |
| 5 | Manage Labels | `trello-dash5.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash5.webp) |
| 6 | Manage Cards | `trello-dash6.webp` | trello | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/trello-dash/trello-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : Trello Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Add Interactive Drag-and-Drop Kanban Column Transitions, Checklists, and Card Comments

The documented card form covers only Name, Start Date, Due Date, and Members, without drag-and-drop list transitions or rich card collaboration. Implement optimistic drag-and-drop card reordering (`PUT /1/cards/{id}` `idList`/`pos`), checklist progress bars, comment threads, and label pills directly on Kanban cards.

### 6.2 [Architecture & API] Register Trello Webhooks for True Push Updates Instead of Pull-Only Refreshing

Relying purely on REST fetches on page load causes stale views and high API latency when multiple team members edit Trello simultaneously. Register Trello Webhook callbacks (`POST /1/webhooks`) to push live card moves and edits into Master HRMS over WebSockets/SSE.

### 6.3 [Security & Compliance] Replace Shared Static API Key/Token with Per-User OAuth 1.0a/Atlassian Auth and Board Allowlisting

A single workspace Trello API token exposes every private board belonging to the token owner to all Dash SaaS users. Implement per-user OAuth authorization or explicit admin-curated board visibility mappings.

### 6.4 [Master HRMS Integration] Connect Trello Onboarding & Recruiting Boards to Master HRMS Employee Lifecycle

Enable Master HRMS to map Trello boards to Employee Onboarding checklists or Hiring Pipelines—auto-creating an onboarding card assigned to IT/HR/Manager when a candidate accepts an offer, and syncing card completion back to HRMS onboarding progress.
