# Suggestion Box — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/suggestion-box-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Suggestion Box – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Employee suggestion platform with idea tracking, voting, feedback, and transparent workflow management. |
| **Official Guide URL** | https://workdo.io/documents/suggestion-box-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SuggestionBox |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 981 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Workflow |
| **Detected UI Actions** | Search, Filter, Export, Create, Submit, Edit, Delete, View, Track |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on Manage Categories where admins define color-coded, ordered suggestion themes (e.g., Workplace Culture, Engineering, Customer Service, Operations). When employees log into their dashboard and open Suggestion Box, they browse existing ideas in the card feed, upvote colleagues' proposals (self-voting is prohibited), or click Create to submit a new idea with Title, Category, Description, and optional Anonymous flag. Under My Suggestions, submitters can refine or delete their submission while it remains in 'New' status. Administrators review incoming proposals on the Admin Dashboard via status summary cards and the searchable/exportable data table, inspect full context (Voted By, Viewed By, description), and open the Admin Response window to write an official response and transition Status across New, Under Review, Accepted, Rejected, or Complete. Every status transition automatically writes an entry into Status Histories and immediately reflects the updated status badge and admin response back to the employee.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Configures Ordered Color-Coded Suggestion Categories"] --> B["Employee Submits Named or Anonymous Idea as Status New"]
  B --> C["Peers Browse Feed, View Details & Upvote No Self-Voting"]
  C --> D["Submitter Can Edit/Delete Only While Status Remains New"]
  D --> E["Admin Reviews KPI Dashboard, Votes & Views"]
  E --> F["Admin Posts Official Response & Changes Status"]
  F --> G["Auto-Log Old-to-New Transition in Status Histories"]
  G --> H["Employee Tracks Live Progress & Reads Admin Decision"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Employee Submission & Anonymity Masking | Employee submits Create Suggestion form with Title, Category, Description, and Anonymous toggle ON | Creates suggestion in 'New' status, stores internal creator ownership for 'My Suggestions' edit rights while flagging public display as Anonymous | Renders a new category-colored suggestion card displaying 'Anonymous' as submitter and enables Edit/Delete buttons inside the author's My Suggestions view |
| Peer Voting & Self-Vote Enforcement | Employee clicks the vote button on a colleague's suggestion vs their own suggestion | Checks `voter_id !== submitter_id` and uniqueness of prior vote; increments vote counter and records voter ID for 'Voted By' transparency | Increments the card's vote counter immediately for valid peer votes, or blocks/disables voting on the user's own idea |
| View Tracking & Suggestion Detail Inspection | User opens the View Suggestion detail page | Logs unique view attribution in Viewed By table and loads Basic Information, Voted By list, Viewed By list, and any Admin Response | Updates view count metrics and renders full transparency panels including administrator feedback |
| Admin Decision & Automatic Status History Logging | Admin clicks Response on a suggestion row, chooses a new Status (e.g., Under Review -> Accepted or Rejected or Complete), writes feedback, and saves | Updates suggestion status and admin response text, automatically inserts a Status History audit row (Suggestion, Changed By, Old Status, New Status), and locks submitter Edit/Delete once no longer 'New' | Updates Admin Dashboard KPI status cards, appends the transition to Manage Status Histories, and surfaces the Admin Response on the employee's view |


### Documented Data Table Schemas
- **Columns:** Title, Submitted By, Votes, Views, Date, Category, Status, and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown (New, Under Review, Accepted, Rejected, or Complete)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Suggestion Box Add-On is a centralized platform that enables employees to share ideas, engage with suggestions through voting, and track their progress in a transparent workflow. Administrators can review, respond to, and manage all submissions through a dedicated dashboard, ensuring every idea is properly evaluated. The system improves communication between employees and management by organizing suggestions, tracking engagement, and providing visibility into feedback and responses throughout the process.

In short, the flow works like this:

Employee has an idea → Submits a suggestion → Admin reviews → Decision made → Employee gets an update

### How To Install The Add-On?

To set up the Suggestion Box Add-On, you can follow this link: Setup Add-On.

### How To Use The Suggestion Box Add-On?


#### Admin Dashboard

- The Admin Dashboard gives the Admin a quick summary of all suggestions through status cards: Total Suggestions, New, Accepted, Under Review, Complete, and Rejected.
- The table below lists every suggestion with columns for Title, Submitted By, Votes, Views, Date, Category, Status, and Actions. Use the Search suggestions bar to find specific records and apply Filter Dropdowns (status, category, date range) to narrow results. Then click ‘Apply’ to activate filters or ‘Clear’ to reset them. Use Export to export the data to Excel, PDF, or CSV.
- In the Actions column, use the response button to reply to a suggestion and the view button to open its full details.
- When you click the response button in the Actions column, to open the Admin Response window. Choose the new Status from the dropdown (New, Under Review, Accepted, Rejected, or Complete). Write your Response to explain the decision or provide feedback. Then click Update to save.

- **UI Screenshot:** `suggestion-box-dash1.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash1.webp))

#### Suggestions

- To add a new Suggestion, click the “Create” button to open the Create Suggestion form and enter a Title, choose a category from the dropdown (comes from the manage category section), and write a Description of your idea. Tick Submit anonymously if you want to hide your name from the suggestion. Click Create to submit.
- The Suggestions page shows every suggestion as a card. Each card displays the status badge, the submission date, the title, the description, the submitter’s name (or Anonymous), the vote count, and the view count.
- Use the Search bar to find specific suggestions and apply Filter Dropdowns (category, status) to narrow results. Then click ‘Apply’ to activate filters or ‘Clear’ to reset them.
- Employees can vote to like or support other employees’ suggestions. You cannot vote on your own ideas.
- Note : Employees can only edit or delete their own New suggestions. You cannot vote on your own ideas. Anonymous suggestions hide your name. All suggestions get reviewed by management. You get notified of status changes.

- **UI Screenshot:** `suggestion-box-dash2.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash2.webp))

##### My Suggestions

- When you click the “My Suggestion” button, you can see the My Suggestions page, which shows the suggestions you have submitted, each with its current status, date, title, description, vote count, and view count.
- Suggestions with the New status display Edit and Delete option, so you can edit or delete your own new suggestions. Use the ‘Search my suggestions’ bar to find a specific entry, or click Back to return to the previous page.

- **UI Screenshot:** `suggestion-box-dash3.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash3.webp))

##### Viewing a Suggestion

- When you click a specific suggestion to view its details, the “View Suggestion” page displays the complete information for that individual suggestion. Basic Information lists Submitted By, Category, and Status. Engagement Stats show the Vote Count and Views Count.
- Voted By lists everyone who voted for the suggestion, and Viewed By lists everyone who viewed it. The description shows the full text of the idea. Submission Details show the Submission Date and Submission Type. Response Details (right panel) show the ‘Responded By’ and the ‘Response Date’.
- If the admin responds, the Admin Response section displays the administrator’s reply to the submitted suggestion.

- **UI Screenshot:** `suggestion-box-dash4.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash4.webp))

#### Status Histories

- The Manage Status Histories page records every status change made to a suggestion. Each row shows the Suggestion, who it was Changed By, the Old Status, the New Status, and Actions.
- Each suggestion goes through these stages: New (submitted), Under Review (being checked), Accepted (approved), Rejected (not approved), and Complete (done/implemented).
- Use the Search Status Histories bar and Filters to find specific entries, and use the Actions to view the suggestion status history or delete a record.

- **UI Screenshot:** `suggestion-box-dash5.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash5.webp))

#### Manage Categories

- To add a new category, click the Create button and fill in these fields, including entering the category Name, choosing a Color for the category, and entering the order in which the category appears. Use Toggle this on to make the category ‘Is Active’. Click Create to save the category.
- The Manage Categories page lists the categories that suggestions can be organized into. Each row shows the Name, Color, Display Order, Description, Status, and Actions.
- The category color shown here should also appear on the category cards in the “My Suggestions” grid section.
- Use the Search Categories bar to find a category and apply the Filter Dropdowns status (active/inactive) to narrow results. Then click ‘Apply’ to activate filters or ‘Clear’ to reset them.
- In the Actions column, use the Edit button to change a category’s details or the Delete button to remove it.

- **UI Screenshot:** `suggestion-box-dash6.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash6.webp))

#### Employee Side Login

Once an employee logs in, they can access the Suggestion Box directly from their dashboard. The module provides a simple and transparent way to submit ideas, track their progress, and engage with suggestions submitted by colleagues.

The employee can browse all submitted suggestions that are visible to employees. Users can view suggestion details, support valuable ideas through voting, and stay informed about ongoing improvement initiatives within the organization.

Track the current status of each suggestion (such as New, Under Review, Accepted, Rejected, or Implemented). View responses or feedback provided by administrators and reviewers. Monitor the progress of suggestions from submission through final decision. This ensures employees have complete visibility into their submitted ideas and can easily follow the review process without needing to contact administrators directly.

- **UI Screenshot:** `suggestion-box-dash7.webp` — Suggestion Box detail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** With 8 product screenshots and 7 doc screenshots, Suggestion Box (launched July 2026 alongside Notice Board) features a polished dual-persona layout: employees get an engaging card grid accented with category color badges, vote pills, and a 'My Suggestions' tab, while admins get a 6-card KPI summary header, searchable/exportable data table, clean Admin Response dialog, and dedicated Status Histories and Categories management tables.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Admin Dashboard | `suggestion-box-dash1.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash1.webp) |
| 2 | Suggestions | `suggestion-box-dash2.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash2.webp) |
| 3 | My Suggestions | `suggestion-box-dash3.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash3.webp) |
| 4 | Viewing a Suggestion | `suggestion-box-dash4.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash4.webp) |
| 5 | Status Histories | `suggestion-box-dash5.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash5.webp) |
| 6 | Manage Categories | `suggestion-box-dash6.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash6.webp) |
| 7 | Employee Side Login | `suggestion-box-dash7.webp` | Suggestion Box detail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/suggestion-box-dash/suggestion-box-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2026 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Suggestion Box Add-on : Suggestion Box Updated
- **v7.8** (July 6th 2026) [Added]: Add-on : Suggestion Box Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce True Anonymity Protection (Block Admin De-Anonymization & Remove Delete on Status Histories)

Two trust hazards appear in the design: (1) Showing 'Viewed By' / internal author pointers without strict separation risks exposing who submitted an Anonymous whistleblowing/critical suggestion, and (2) Manage Status Histories allows deleting audit records. Ensure Anonymous submissions mask submitter identity from standard reviewers (using salted owner hashes for 'My Suggestions' access) and make Status Histories read-only/immutable.

### 6.2 [Workflow & Automation] Add Threaded Peer Discussion, Duplicate Idea Merging & Reward/Recognition Triggers

Employees can currently vote but cannot comment to refine an idea, nor can admins merge duplicate suggestions without losing accumulated votes. Add moderated peer comments, a 'Merge Duplicate (Transfer Votes)' tool, and automated HRM Award/Spot-Bonus triggers when an accepted suggestion reaches 'Complete' status.

### 6.3 [UX & UI] Add Trending/Top-Voted Sorting and Department/Category Analytics Charts

As suggestion counts scale into hundreds, chronological tables bury high-impact proposals. Add 'Most Voted', 'Trending This Week', and 'Recently Implemented' sort tabs plus a leadership analytics view showing adoption rate and average days-to-decision by category.

### 6.4 [Master HRMS Integration] Unify with Employee Engagement Surveys, Recognition Badges & RoadMap Central

In Master HRMS, link Suggestion Box directly to Employee Engagement KPIs—granting 'Innovator' profile badges to employees whose ideas are implemented and allowing one-click promotion of Accepted company-wide suggestions onto the internal HR/IT Roadmap.
