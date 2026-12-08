# Suggestion Box — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Suggestion Box |
| **Full Marketplace Title** | Suggestion Box – Dash SaaS Add-On |
| **SEO Positioning Headline** | Employee Suggestion Box Software for Staff Feedback |
| **Slug / Product ID** | `suggestion-box-dash-saas-add-on` (WP ID: `36868`) |
| **Primary Category** | Mobility (`mobility`) |
| **All Categories** | Mobility |
| **Catalog Popularity Rank** | #5 of 328 |
| **Price** | **Free** (was $29) |
| **Sales & Rating** | 319 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2026 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/suggestion-box-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/suggestion-box-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SuggestionBox |
| **Captured Media Assets** | 8 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 981 Words |

---

## 2. Core Add-On Function

Provides a transparent, gamified employee ideation and continuous-improvement portal within WorkDo Dash SaaS where staff can propose workplace improvements (named or anonymously), peer-vote on colleagues' ideas, and track transparent administrative decisions across a five-stage review workflow. Complete with view and voter audit logs, color-coded category organization, and an automatic immutable status-change history ledger, it closes the feedback loop between frontline employees and leadership.

### Primary Roles & Actors
- **Company Administrator / Innovation Reviewer**
- **Employee Idea Submitter**
- **Employee Peer Voter**

### Key Functional Capabilities
- Employee Suggestions card feed displaying status badge, date, title, description, submitter name (or 'Anonymous'), category color badge, vote/view counts, Search bar, and Category/Status filters
- Anonymous submission option paired with self-service 'My Suggestions' view allowing employees to Edit or Delete their own ideas exclusively while in 'New' status
- Fair peer-voting engine enabling employees to upvote colleagues' ideas while strictly blocking self-voting, plus transparent 'Voted By' and 'Viewed By' audit lists on View Suggestion
- Admin Dashboard featuring six KPI status cards (Total, New, Accepted, Under Review, Complete, Rejected), searchable/filterable/exportable suggestion table (Title, Submitted By, Votes, Views, Date, Category, Status, Actions), and an Admin Response modal to post official feedback and update status
- Automatic Status Histories ledger recording Suggestion, Changed By, Old Status, and New Status across all five stages (New -> Under Review -> Accepted / Rejected -> Complete)
- Manage Categories configuration (Name, Color reflected on suggestion cards, Display Order, Description, Active/Inactive Status)

### Cross-Module Ecosystem Touchpoints
`Workflow`

---

## 3. High-Level Add-On Flow

Setup begins on Manage Categories where admins define color-coded, ordered suggestion themes (e.g., Workplace Culture, Engineering, Customer Service, Operations). When employees log into their dashboard and open Suggestion Box, they browse existing ideas in the card feed, upvote colleagues' proposals (self-voting is prohibited), or click Create to submit a new idea with Title, Category, Description, and optional Anonymous flag. Under My Suggestions, submitters can refine or delete their submission while it remains in 'New' status. Administrators review incoming proposals on the Admin Dashboard via status summary cards and the searchable/exportable data table, inspect full context (Voted By, Viewed By, description), and open the Admin Response window to write an official response and transition Status across New, Under Review, Accepted, Rejected, or Complete. Every status transition automatically writes an entry into Status Histories and immediately reflects the updated status badge and admin response back to the employee.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Employee Submission & Anonymity Masking | Employee submits Create Suggestion form with Title, Category, Description, and Anonymous toggle ON | Creates suggestion in 'New' status, stores internal creator ownership for 'My Suggestions' edit rights while flagging public display as Anonymous | Renders a new category-colored suggestion card displaying 'Anonymous' as submitter and enables Edit/Delete buttons inside the author's My Suggestions view |
| Peer Voting & Self-Vote Enforcement | Employee clicks the vote button on a colleague's suggestion vs their own suggestion | Checks `voter_id !== submitter_id` and uniqueness of prior vote; increments vote counter and records voter ID for 'Voted By' transparency | Increments the card's vote counter immediately for valid peer votes, or blocks/disables voting on the user's own idea |
| View Tracking & Suggestion Detail Inspection | User opens the View Suggestion detail page | Logs unique view attribution in Viewed By table and loads Basic Information, Voted By list, Viewed By list, and any Admin Response | Updates view count metrics and renders full transparency panels including administrator feedback |
| Admin Decision & Automatic Status History Logging | Admin clicks Response on a suggestion row, chooses a new Status (e.g., Under Review -> Accepted or Rejected or Complete), writes feedback, and saves | Updates suggestion status and admin response text, automatically inserts a Status History audit row (Suggestion, Changed By, Old Status, New Status), and locks submitter Edit/Delete once no longer 'New' | Updates Admin Dashboard KPI status cards, appends the transition to Manage Status Histories, and surfaces the Admin Response on the employee's view |


### Documented State Transitions
- Status from the dropdown (New, Under Review, Accepted, Rejected, or Complete)

---

## 5. Changelog & Version History

- **Published:** 02 July 2026 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Suggestion Box Add-on : Suggestion Box Updated |
| `v7.8` | July 6th 2026 | Added | Add-on : Suggestion Box Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce True Anonymity Protection (Block Admin De-Anonymization & Remove Delete on Status Histories)**
   Two trust hazards appear in the design: (1) Showing 'Viewed By' / internal author pointers without strict separation risks exposing who submitted an Anonymous whistleblowing/critical suggestion, and (2) Manage Status Histories allows deleting audit records. Ensure Anonymous submissions mask submitter identity from standard reviewers (using salted owner hashes for 'My Suggestions' access) and make Status Histories read-only/immutable.

2. **[Workflow & Automation] Add Threaded Peer Discussion, Duplicate Idea Merging & Reward/Recognition Triggers**
   Employees can currently vote but cannot comment to refine an idea, nor can admins merge duplicate suggestions without losing accumulated votes. Add moderated peer comments, a 'Merge Duplicate (Transfer Votes)' tool, and automated HRM Award/Spot-Bonus triggers when an accepted suggestion reaches 'Complete' status.

3. **[UX & UI] Add Trending/Top-Voted Sorting and Department/Category Analytics Charts**
   As suggestion counts scale into hundreds, chronological tables bury high-impact proposals. Add 'Most Voted', 'Trending This Week', and 'Recently Implemented' sort tabs plus a leadership analytics view showing adoption rate and average days-to-decision by category.

4. **[Master HRMS Integration] Unify with Employee Engagement Surveys, Recognition Badges & RoadMap Central**
   In Master HRMS, link Suggestion Box directly to Employee Engagement KPIs—granting 'Innovator' profile badges to employees whose ideas are implemented and allowing one-click promotion of Accepted company-wide suggestions onto the internal HR/IT Roadmap.
