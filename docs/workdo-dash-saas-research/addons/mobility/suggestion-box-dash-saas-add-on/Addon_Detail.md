# Suggestion Box — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/suggestion-box-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Suggestion Box – Dash SaaS Add-On
- **Headline (H1):** Employee Suggestion Box Software for Staff Feedback
- **Category:** Mobility | **Price:** Free (Regular $29) | **Sales:** 319 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SuggestionBox
- **Add-On Documentation Link:** https://workdo.io/documents/suggestion-box-integration-in-dash-saas/

### Product Summary
The Suggestion Box Add-On is a digital platform where employees can submit ideas to improve the company and help drive innovation. Employees can also track their submissions and vote on suggestions from others. Admin reviews all ideas, provides feedback, and accepts or rejects them while keeping everyone updated on progress and outcomes.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Designed for Better Suggestions:

- Category Selection
- Anonymous Submissions
- Voting System
- View Tracking
- Admin Response Panel
- Status Workflow
- Status History Log
- Category Management

**Section Visuals:** `suggestion-box-dash-features.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash-features.webp))

### 2.2 Submit and Support Ideas

The Suggestion Box Add-On gives every employee a simple place to share ideas and back the ones they like. A suggestion is created with a title, a category, and a description and can be submitted anonymously when a name should stay hidden. Each suggestion appears as a card showing its status, date, vote count, and view count, so progress stays visible to everyone.

- Create a suggestion with title, category, and description fields.
- The option to submit ideas anonymously has been enabled.
- Vote on colleagues’ suggestions (no self-vote) allowed.
- Manage, edit, delete new submissions; view stats.

**Section Visuals:** `suggestion-box-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash2.webp))

### 2.3 Admin Review and Response

Administrators manage everything from a dedicated dashboard built for quick decisions. Summary cards show the count of suggestions in each stage, and a single table lists every submission with its key details. Admins can search, filter, and export the data, then respond directly to any suggestion to share a decision or feedback.

- View status cards summarizing all suggestions.
- Table view with search, filter, and export options.
- Update status and respond to suggestions directly.
- Automatic history log on status changes.

**Section Visuals:** `suggestion-box-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash3.webp))

### 2.4 Track Status and Categories

The Add-On keeps a clear record of how each idea moves forward and how suggestions are organized. Every status change is logged, so the full journey of an idea can be reviewed at any time. Categories can be created and styled to keep submissions sorted and easy to scan across the platform.

- Track suggestions through defined workflow stages.
- View full status change history logs.
- Create categories with name, color, and order.
- Category colors are displayed on the suggestion cards visually.

**Section Visuals:** `suggestion-box-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 8 product screenshots and 7 doc screenshots, Suggestion Box (launched July 2026 alongside Notice Board) features a polished dual-persona layout: employees get an engaging card grid accented with category color badges, vote pills, and a 'My Suggestions' tab, while admins get a 6-card KPI summary header, searchable/exportable data table, clean Admin Response dialog, and dedicated Status Histories and Categories management tables.

### Complete Product Image & Screenshot Inventory (8 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `suggestion-box-dash-banner.webp` | Suggestion Box | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash-banner.webp) |
| 2 | `feature` | `suggestion-box-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash1.webp) |
| 3 | `feature` | `suggestion-box-dash-features.webp` | Designed for Better Suggestions: | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash-features.webp) |
| 4 | `feature` | `suggestion-box-dash2.webp` | Submit and Support Ideas | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash2.webp) |
| 5 | `feature` | `suggestion-box-dash3.webp` | Admin Review and Response | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash3.webp) |
| 6 | `feature` | `suggestion-box-dash4.webp` | Track Status and Categories | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash4.webp) |
| 7 | `screenshot` | `suggestion-box-dash5.webp` | Suggestion Box | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash5.webp) |
| 8 | `screenshot` | `suggestion-box-dash6.webp` | Suggestion Box | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/suggestion-box-dash/suggestion-box-dash6.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Employee Submission & Anonymity Masking | Employee submits Create Suggestion form with Title, Category, Description, and Anonymous toggle ON | Creates suggestion in 'New' status, stores internal creator ownership for 'My Suggestions' edit rights while flagging public display as Anonymous | Renders a new category-colored suggestion card displaying 'Anonymous' as submitter and enables Edit/Delete buttons inside the author's My Suggestions view |
| Peer Voting & Self-Vote Enforcement | Employee clicks the vote button on a colleague's suggestion vs their own suggestion | Checks `voter_id !== submitter_id` and uniqueness of prior vote; increments vote counter and records voter ID for 'Voted By' transparency | Increments the card's vote counter immediately for valid peer votes, or blocks/disables voting on the user's own idea |
| View Tracking & Suggestion Detail Inspection | User opens the View Suggestion detail page | Logs unique view attribution in Viewed By table and loads Basic Information, Voted By list, Viewed By list, and any Admin Response | Updates view count metrics and renders full transparency panels including administrator feedback |
| Admin Decision & Automatic Status History Logging | Admin clicks Response on a suggestion row, chooses a new Status (e.g., Under Review -> Accepted or Rejected or Complete), writes feedback, and saves | Updates suggestion status and admin response text, automatically inserts a Status History audit row (Suggestion, Changed By, Old Status, New Status), and locks submitter Edit/Delete once no longer 'New' | Updates Admin Dashboard KPI status cards, appends the transition to Manage Status Histories, and surfaces the Admin Response on the employee's view |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Daniel Novak** (2026-07-03) : Suggestion Box encourages valuable employee feedback in a simple way
- **Daniel Novak** (2026-07-03) : Suggestion Box encourages valuable employee feedback in a simple way


---

## 6. Related Add-Ons Featured on Page

- **WizzChat Messenger** (`wizzchat-messenger-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/wizzchat-messenger-dash-saas-add-on/)
- **Bulk SMS** (`bulk-sms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/bulk-sms-dash-saas-add-on/)
- **Mercado Pago** (`mercado-pago-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/mercado-pago-dash-saas-add-on/)
- **Inventory** (`inventory-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/inventory-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce True Anonymity Protection (Block Admin De-Anonymization & Remove Delete on Status Histories) (`Security & Compliance`)
Two trust hazards appear in the design: (1) Showing 'Viewed By' / internal author pointers without strict separation risks exposing who submitted an Anonymous whistleblowing/critical suggestion, and (2) Manage Status Histories allows deleting audit records. Ensure Anonymous submissions mask submitter identity from standard reviewers (using salted owner hashes for 'My Suggestions' access) and make Status Histories read-only/immutable.

### 2. Add Threaded Peer Discussion, Duplicate Idea Merging & Reward/Recognition Triggers (`Workflow & Automation`)
Employees can currently vote but cannot comment to refine an idea, nor can admins merge duplicate suggestions without losing accumulated votes. Add moderated peer comments, a 'Merge Duplicate (Transfer Votes)' tool, and automated HRM Award/Spot-Bonus triggers when an accepted suggestion reaches 'Complete' status.

### 3. Add Trending/Top-Voted Sorting and Department/Category Analytics Charts (`UX & UI`)
As suggestion counts scale into hundreds, chronological tables bury high-impact proposals. Add 'Most Voted', 'Trending This Week', and 'Recently Implemented' sort tabs plus a leadership analytics view showing adoption rate and average days-to-decision by category.

### 4. Unify with Employee Engagement Surveys, Recognition Badges & RoadMap Central (`Master HRMS Integration`)
In Master HRMS, link Suggestion Box directly to Employee Engagement KPIs—granting 'Innovator' profile badges to employees whose ideas are implemented and allowing one-click promotion of Accepted company-wide suggestions onto the internal HR/IT Roadmap.
