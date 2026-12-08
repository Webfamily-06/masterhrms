# Performance Indicator — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Performance Indicator |
| **Full Marketplace Title** | Performance Indicator – Dash SaaS Add-On |
| **SEO Positioning Headline** | KPI Tracking Software for Measuring Business Indicators |
| **Slug / Product ID** | `performance-indicator-dash-saas-add-on` (WP ID: `25002`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #164 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 23 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 July 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/performance-indicator-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/performance-indicator-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PerformanceIndicator |
| **Captured Media Assets** | 12 Product Images · 17 Documentation Screenshots |
| **Documentation Depth** | 34 Sections · 4457 Words |

---

## 2. Core Add-On Function

Performance Indicator is WorkDo Dash SaaS's high-engagement gamified KPI, challenge, and recognition engine—architecturally distinct from the traditional appraisal-focused Performance Add-On. It converts daily team and individual work into structured Challenges scored via a dual-currency economy (Team Points and Individual XP with configurable Points-to-XP conversion), empowering Team Leaders to distribute earned team XP pools across member tasks, automatically or manually unlocking Achievements, and surfacing rankings on Global Team and Individual Leaderboards.

### Primary Roles & Actors
- **Company Admin / HR Gamification Lead**
- **Team Leader**
- **Employee / Team Member**
- **Project Manager (Optional Project Linkage)**

### Key Functional Capabilities
- Role-adaptive dashboards: Admin Dashboard (8 KPI cards, Top-5 Teams Points bar chart, Top-5 Members XP bar chart, Month/Week/Day Challenge Calendar), Team Leader Dashboard (8 KPI cards including Contribution XP & Assigned Tasks, interactive calendar pop-ups), and Employee Dashboard (4 personal KPI cards, Active Tasks & Challenges).
- Comprehensive System Setup configuring Criterias, Difficulty Levels (Easy/Medium/Hard with default Individual XP & Team Points), Categories, Reward Types (Individual/Team/Both), and Additional Settings field visibility toggles plus Points-to-XP Conversion Rate (e.g., 1 Point = 10 XP).
- Manage Challenges supporting Team vs. Individual types, Project Add-On linkage, Difficulty Levels, Start/End dates, status transitions (Upcoming, In Progress, On Hold, Completed), and dedicated Score modals locking Edit/Delete once completed.
- Dual-currency Team XP Budget engine: scored Team Challenge Points convert automatically into a team XP pool; Team Leaders create linked Team Tasks while viewing live Total XP, Used XP, and Available XP budget gauges.
- Manage Achievements supporting Auto mode (automatic unlock on XP, Points, Level, or combined thresholds) and Manual mode (admin-verified awards), plus Global Team and Individual Leaderboards and Member Progress Overview separating Tasks XP vs. Challenges XP.

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `System Setup` · `Company Admin` · `Workflow`

---

## 3. High-Level Add-On Flow

Company Admins start in System Setup to define Criterias, Categories, Difficulty Levels (mapping Easy/Medium/Hard to XP and Points), Reward Types, field visibility toggles, and the Points-to-XP Conversion rate (noting conversion changes apply prospectively without mutating historical scores). Next, admins build Teams in Manage Teams with designated Team Leaders and Members, configure Auto or Manual Achievements, and launch Team or Individual Challenges optionally linked to Projects. As Challenges run (In Progress/On Hold), admins open the Score modal to award Points to Teams or XP directly to Individuals. Awarded Team Points convert into an XP budget that Team Leaders allocate by creating Team Tasks for members (guarded by Total/Used/Available XP limits). Completing tasks and challenges updates personal Progress Overviews (split between Tasks XP and Challenges XP), automatically unlocks qualifying Achievements, and recalculates Global Team and Individual Leaderboards in real time.

```mermaid
flowchart TD
  A["Configure Criteria, Difficulty Levels, Rewards & Points-to-XP Rate"] --> B["Create Teams with Leaders/Members & Define Achievements"]
  B --> C["Launch Team or Individual Challenges with Optional Project Link"]
  C --> D{"Challenge Type?"}
  D -->|"Team"| E["Admin Scores Team Points & Converts to Team XP Budget"]
  D -->|"Individual"| F["Admin Scores Direct Challenge XP to Member"]
  E --> G["Team Leader Creates Tasks Allocating Available XP to Members"]
  G --> H["Unlock Achievements, Update Progress & Rank Global Leaderboards"]
  F --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gamification Rules & Conversion Rate Update | Admin updates field visibility toggles or changes Points-to-XP Conversion (e.g., 1 Point = 10 XP) in Additional Settings. | Persists updated multiplier and UI display flags while grandfathering previously created challenges to protect historical XP integrity. | New challenges use the updated conversion formula immediately while existing challenges retain original XP calculations without retroactive leaderboard distortion. |
| Challenge Creation & Dynamic Reward Switching | Admin creates a Challenge and toggles Type between Individual and Team. | Dynamically binds reward currency to XP (Individual) or Points (Team), loads Difficulty Level defaults and optional Project Add-On reference, and initializes lifecycle state (Upcoming/In Progress/On Hold). | Challenge appears on Admin, Team Leader, and Member Performance Calendars and active challenge panels. |
| Challenge Scoring & Immutability Lock | Admin opens Score modal on an In Progress/On Hold challenge, assigns actual Points or XP per participant within max bounds, and clicks Save Score. | Validates earned <= max score, credits Team Points (converting into Team XP budget) or Member Challenges XP, checks Auto Achievement thresholds, and marks completed challenges immutable. | Completed challenge hides Edit/Delete actions (leaving View and Score only), updates Global Leaderboards, and triggers any qualifying Auto Achievements. |
| Team Leader XP Budget Allocation via Tasks | Team Leader creates a Team Task linked to a Team and Challenge and enters reward XP. | Computes Total XP, Used XP, and Available XP for that team-challenge pair to enforce budget ceiling before saving. | Task XP gauge updates live; upon task completion, the assigned member's Tasks XP total increments separately from Challenges XP on their Progress Overview. |
| Achievement Unlock & Dual Leaderboard Ranking | Member earns task/challenge XP or Admin verifies a Manual achievement. | Evaluates XP/Points/Level eligibility rules, assigns achievement badge, and re-sorts Team Leaderboard (by Total Points) and Individual Leaderboard (by Total XP). | Top-5 Teams and Top-5 Members dashboard bar charts refresh and Global Leaderboard rows update ranks, levels, and badges across List and Grid views. |


### Documented State Transitions
- Status from the dropdown (active or inactive), set the Start Date or End Date using the date picker, choose Chal
- Status from the dropdown (Upcoming, In Progress, On Hold),
- status changes to In Progress
- Status from the dropdown as Upcoming, In Progress, or On Hold
- status changes to In Progress

---

## 5. Changelog & Version History

- **Published:** 25 July 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Performance Indicator Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Performance Indicator Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Bridge Gamified XP with Formal Appraisals, Spot Bonuses & Tangible Reward Redemption**
   Integrate Performance Indicator seamlessly with Master HRMS Performance Appraisals (surfacing verified annual XP/Achievements as objective evidence during reviews) and add a Rewards Catalog / Payroll Spot-Bonus redemption workflow so earned XP converts into gift cards, extra PTO days, or payroll incentives.

2. **[Workflow & Automation] Automated Event-Driven Challenge Scoring from ERP & HR Actions**
   Add webhook/rule triggers so Challenges and XP award automatically upon verifiable system events—such as 30 days of on-time Biometric Attendance, completing an LMS course, closing CRM deals, or finishing Project tasks ahead of deadline—instead of relying solely on manual Admin Score modals.

3. **[Security & Compliance] Fairness Guardrails, Anti-Gaming Caps & Leader Distribution Audit**
   Prevent Team Leader favoritism or XP hoarding by enforcing configurable per-member task XP ceilings, requiring member acceptance/peer validation on high-XP tasks, and auditing all Team Leader XP distributions for HR equity reviews.

4. **[UX & UI] Seasonal/Quarterly Leaderboard Resets & Department-Scoped Leagues**
   Prevent all-time cumulative XP from permanently locking new hires at the bottom of the Global Leaderboard by adding Monthly/Quarterly Seasons, Department/Role-tier Leagues, and 'Most Improved' streak badges.

5. **[Architecture & API] Unify Naming & Domain Boundary with the Core Performance Add-On**
   Resolve the confusing naming collision between 'Performance' (formal KPIs & appraisals) and 'Performance Indicator' (gamified XP/Challenges/Leaderboards) by rebranding this engine as 'Workforce Gamification & Recognition' inside Master HRMS with a unified GraphQL/REST event bus.
