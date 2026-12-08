# Marketing Plan — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Marketing Plan |
| **Full Marketplace Title** | Marketing Plan – Dash SaaS Add-On |
| **SEO Positioning Headline** | Marketing Plan Software for Channel and Budget Planning |
| **Slug / Product ID** | `marketing-plan-dash-saas-add-on` (WP ID: `14529`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #102 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 47 sales · 4.8/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 June 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/marketing-plan-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/marketing-plan-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Planning,MarketingPlan |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 968 Words |

---

## 2. Core Add-On Function

Marketing Plan extends the Planning Add-On into a collaborative marketing strategy workspace where go-to-market teams capture business summaries, company descriptions, target market profiles, marketing channels, initiatives, team roles, and campaign budgets under active strategic Challenges. It centralizes cross-functional marketing briefs alongside multimedia presentations, attachments, and stage-based workflow tracking.

### Primary Roles & Actors
- **Chief Marketing Officer / Marketing Director**
- **Growth / Campaign Strategist**
- **Brand & Content Manager**
- **Cross-Functional Sales / Product Reviewer**

### Key Functional Capabilities
- Strict dependency on Planning Add-On, inheriting System Setup Statuses, Stages, and active deadline-gated Challenges.
- Structured marketing strategy intake capturing Business Summary, Company Description, Team & Roles, Business Initiatives, Target Market, Marketing Channels, Budget, Thumbnail Image, and explanatory Video upload.
- Green-highlighted General overview and expandable/collapsible Marketing Plan Detail sections with per-section inline Edit controls and supporting Attachments.
- Multi-perspective portfolio management across tabular List View, visual card Grid View, drag-and-drop stage Kanban View, and blue-header Challenge-grouped Tree View.
- Print-ready layouts and collaborative review workflows for stakeholder sign-off.

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

After installing and configuring the prerequisite Planning Add-On (including active Challenges, Stages, and Statuses), marketing managers create a Marketing Plan linked to a non-expired Challenge. They upload a thumbnail and optional video briefing, assign participating team members and roles, attach research files, and populate structured strategy sections (Business Summary, Company Description, Business Initiatives, Target Market, Marketing Channels, and Budget). Teams refine individual sections via the expandable View Marketing Plan Details page, drag plan cards across Kanban stages as campaigns move from draft to approval, and inspect challenge-level campaign alignment in Tree View.

```mermaid
flowchart TD
  A["Verify Active Planning Add-On & Non-Expired Challenge"] --> B["Create Marketing Plan with Thumbnail, Video & Team Roles"]
  B --> C["Populate Target Market, Channels, Initiatives & Budget"]
  C --> D["Upload Supporting Market Research & Creative Attachments"]
  D --> E["Review & Inline-Edit Expandable Strategy Sections"]
  E --> F["Drag Plan Across Kanban Stages & Inspect Challenge Tree"]
  F --> G["Print Approved Marketing Strategy Brief"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Marketing Plan Creation & Challenge Gate | Marketing user clicks Create, selects a Challenge, uploads thumbnail/video/attachments, and enters target market, channels, and budget. | Verifies Planning Challenge has not passed its End Date, validates media uploads, and binds System Setup Status/Stage and assigned User Roles. | Plan saves into the List View table (Thumbnail, Creativity Name, Status, Stage, Challenge, Assigned Users) and renders across Grid, Kanban, and Tree views. |
| Expandable Section Inspection & Inline Edit | Reviewer clicks View on a Marketing Plan and expands Business Summary, Attachments, Team, Business Initiative, or Target Market. | Loads sectioned document fields and authorizes targeted partial updates when the user invokes section-specific Edit actions. | Green General header and collapsible accordions render cleanly; inline edits persist immediately without reloading the full intake form. |
| Kanban Stage Progression | Marketing director drags a Marketing Plan card from one stage column to the next in Kanban View. | Updates plan Stage ID against Planning System Setup stages and recalculates per-column totals. | Board column badge counts adjust instantaneously and List/Grid/Tree status indicators synchronize. |
| Challenge-Based Tree Expansion | User toggles Tree View and clicks the expand arrow on a blue Challenge header bar. | Queries all Marketing Plans linked to that Challenge ID and prepares compact visual cards. | Displays plan count on the blue header and expands child plan cards underneath with quick View/Edit/Delete actions. |


### Documented State Transitions
- status from the system setup options and choose the appropriate stage from the available system setup stages

---

## 5. Changelog & Version History

- **Published:** 19 June 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Marketing Plan Add-on : Marketing Plan Updated |
| `v4.3` | June 19th 2024 | Added | Add-on : Marketing Plan Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Structured Channel Budget Allocator & Visual Media Calendar**
   Replace free-text Marketing Channels and Budget fields with a structured channel line-item table (Paid Search, Social, Events, Employer Brand) tracking planned spend, target CPA/MQLs, and campaign flight dates on a calendar.

2. **[Architecture & API] Live CRM Lead-Source & Accounting Spend Attribution Sync**
   Connect Marketing Plan budgets and channels to CRM Lead/Deal UTM tracking and Accounting Expense ledgers so actual spend vs. pipeline ROI updates automatically inside each plan.

3. **[Workflow & Automation] Threaded Stakeholder Comments, Budget Sign-Off & Asset Checklists**
   Add multi-stage Finance/CMO approval locks before a Marketing Plan moves to the 'Execution' Kanban column, plus automated generation of creative deliverable tasks in Projects/Taskly.

4. **[Master HRMS Integration] Employer Branding & Recruitment Marketing Campaign Alignment**
   Enable HR Talent Marketing teams in Master HRMS to link Recruitment Career Portal campaigns and candidate source budgets (LinkedIn, campus events, job fairs) to Marketing Plans, measuring cost-per-hire directly alongside candidate source analytics.

5. **[Security & Compliance] Clean UI Terminology, Role-Scoped Budget Visibility & Audit History**
   Fix copy inconsistencies ('Creativity Name' -> 'Marketing Plan Title'), restrict sensitive campaign budgets/launch plans to assigned roles prior to embargo dates, and log revision timestamps on budget edits.
