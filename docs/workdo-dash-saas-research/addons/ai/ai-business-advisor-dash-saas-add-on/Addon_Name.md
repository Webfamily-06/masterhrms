# AI Business Advisor — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | AI Business Advisor |
| **Full Marketplace Title** | AI Business Advisor – Dash SaaS Add-On |
| **SEO Positioning Headline** | AI Business Advisor for Smarter Business Decisions |
| **Slug / Product ID** | `ai-business-advisor-dash-saas-add-on` (WP ID: `36865`) |
| **Primary Category** | AI (`ai`) |
| **All Categories** | AI |
| **Catalog Popularity Rank** | #1 of 328 |
| **Price** | **Free** (was $49) |
| **Sales & Rating** | 406 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2026 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/ai-business-advisor-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/ai-business-advisor-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIBusinessAdvisor |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 961 Words |

---

## 2. Core Add-On Function

AI Business Advisor is WorkDo Dash SaaS's flagship executive intelligence add-on (offered free at $0 with 406 installs) that synthesizes live cross-module telemetry from Accounting, HRM, CRM/Sales, Projects, POS, and Inventory into an automated daily business health checkup. Every morning at 06:00—or on demand via 'Generate Now'—it computes a weighted 0–100 Overall Health Score broken across five operational pillars (Financial, Team, Sales, Projects, Operations) and invokes the tenant's configured LLM (OpenAI, Anthropic, or Google) to deliver plain-language Insights, prioritized Recommendations, and urgent Alerts.

### Primary Roles & Actors
- **Superadmin (Global Rollout & Retention Governor)**
- **Company CEO / Managing Director**
- **CFO / Finance & Operations Lead**
- **CHRO / Department Head**

### Key Functional Capabilities
- Two-tier governance: Superadmin global kill-switch and configurable Data Retention (1–365 days, default 90 days) with automated weekly historical pruning, paired with tenant-level AI Agent Settings (OpenAI, Anthropic, Google, model ID, API key, automatic Default Currency synchronization).
- Automated daily 06:00 cron pipeline plus on-demand 'Generate Now' refresh aggregating live metrics across 6 core modules (Accounting, HRM, Sales/CRM, Projects, POS, Inventory).
- Weighted 0–100 Overall Business Health Score decomposed into 5 sub-scores (Financial, Team, Sales, Projects, Operations), day-over-day Trend badge (Improving, Stable, Declining), 7-day Score History line chart, and historical Date Picker.
- Severity-sorted Insights feed (Critical -> Warning -> Info -> Positive) with module tags, concrete currency-formatted numbers, and Dismiss action.
- Actionable Recommendations queue (High/Medium/Low priority, rationale, related module) with timestamped Mark Done and Dismiss workflows, alongside critical/warning Alerts with timestamped Resolve tracking.

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Projects` · `Sales` · `Inventory` · `Superadmin`

---

## 3. High-Level Add-On Flow

First, the platform Superadmin enables AI Business Advisor globally and sets the Data Retention window (1–365 days, default 90). Each tenant admin then configures Settings -> AI Agent by picking an AI Provider (OpenAI, Anthropic, or Google), specifying the exact model identifier, and entering a valid API key (all financial figures automatically adopt the company's Currency Symbol and Default Currency). Daily at 06:00 (or whenever a leader clicks Generate Now), the engine extracts cross-module metrics from Accounting, HRM, Sales/CRM, Projects, POS, and Inventory, computes the five weighted sub-scores and Overall Health Score, calls the configured LLM to synthesize Insights, Recommendations, and Alerts, compares today's score against yesterday's to tag the Trend (Improving/Stable/Declining), and stores the daily snapshot. Executives review the Health Score Dashboard, inspect historical dates via the Date Picker, Dismiss read Insights, Mark Done or Dismiss Recommendations, and Resolve Alerts with audit timestamps while a weekly job prunes expired records.

```mermaid
flowchart TD
  A["Superadmin Enables Advisor & Sets 1-365 Day Retention Policy"] --> B["Tenant Configures AI Provider (OpenAI/Anthropic/Google), Model & Key"]
  B --> C["Daily 06:00 Cron or On-Demand Generate Now Triggered"]
  C --> D{"AI Provider & Valid Key Configured?"}
  D -->|"No"| E["Skip Tenant Analysis & Disable Generate Now"]
  D -->|"Yes"| F["Aggregate Metrics Across Accounting, HRM, Sales, Projects, POS & Inventory"]
  F --> G["Compute 5 Sub-Scores, Overall Score & Invoke LLM Provider"]
  G --> H["Render Dashboard Trend & Actionable Insights, Recommendations & Alerts"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Superadmin Governance & Retention Enforcement | Superadmin toggles AI Business Advisor Off or updates Data Retention (Days) from 90 to a custom 1–365 day value. | Updates global feature flag checked by daily scheduler and adjusts weekly cleanup cron threshold. | When Off, all tenant runs halt immediately regardless of company AI keys; weekly maintenance deletes snapshots older than the retention horizon. |
| Tenant AI Agent Pre-Flight Validation | Daily 06:00 cron runs or executive clicks 'Generate Now' on the dashboard. | Checks presence of Provider, Model ID, and API key in Settings -> AI Agent and reads tenant Default Currency/Symbol. | Missing configuration gracefully skips the company and blocks Generate Now; valid setup dispatches aggregated metrics and currency context to the chosen LLM. |
| Daily Scoring & Trend Computation | LLM returns structured Insights, Recommendations, and Alerts alongside the 5 weighted sub-scores. | Persists daily analysis snapshot, compares today's Overall Score against yesterday's snapshot to classify Improving/Stable/Declining, and sorts outputs by severity/priority. | Dashboard displays 0–100 Health Score card, 5 pillar sub-scores, Trend badge, and updates the 7-day Score History chart. |
| Insight, Recommendation & Alert Resolution | Executive clicks Dismiss on an Insight, Mark Done/Dismiss on a Recommendation, or Resolve on an Alert. | Records action state and exact completion/resolution timestamp on the target advisory item. | Dismissed insights and resolved alerts move out of active triage lists; pending high-priority recommendations float cleanly to the top. |
| Historical Time-Travel Inspection | Leader selects a past analysis date using the top dashboard Date Picker. | Queries persisted snapshot for the requested date within the active retention window. | Score card, sub-scores, Insights, Recommendations, and Alerts reload to show the exact historical state of the business on that day. |


---

## 5. Changelog & Version History

- **Published:** 02 July 2026 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in AI Business Advisor Add-on : AI Business Advisor Updated |
| `v7.8` | July 6th 2026 | Added | Add-on : AI Business Advisor Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Deep People-Analytics 'Team' Sub-Score & HR Action Deep-Links**
   Expand the 'Team' sub-score inside Master HRMS to synthesize real-time absenteeism spikes, Biometric late-arrival trends, pending leave backlogs, high overtime red-flags from Team Workload, recruitment time-to-fill bottlenecks, and flight-risk indicators—with every HR Alert/Recommendation linking straight to the offending screen.

2. **[Security & Compliance] Zero-PII Anonymized Aggregation, Prompt-Injection Guards & Cost Quotas**
   Guarantee that only anonymized aggregate KPIs (never individual employee salaries, medical leave notes, or customer PII) are transmitted to third-party LLM APIs, enforce per-tenant 'Generate Now' rate limits/token budgets to prevent API bill shock, and support enterprise Azure OpenAI / local Ollama endpoints.

3. **[Workflow & Automation] Role-Scoped Executive Briefings, Digest Delivery & One-Click Task Spawning**
   Email or push Slack/WhatsApp morning executive summaries at 07:00 scoped by role (CFO sees Financial/Sales, CHRO sees Team/Hiring), and let clicking 'Act Now' on a Recommendation auto-create an assigned Task or HR workflow ticket rather than just checking 'Mark Done'.

4. **[Architecture & API] Transparent Sub-Score Weight Customization & Deterministic Fallback**
   Allow companies to customize the 5 sub-score weights (e.g., weighting 'Team' and 'Projects' higher for consulting agencies vs. 'Inventory' and 'POS' for retail), gracefully re-normalizing weights when optional modules aren't enabled, and surfacing deterministic health scores even if the external LLM API times out.

5. **[UX & UI] Interactive Drill-Down 'Why Did My Score Change?' Attribution Drawer**
   Make each of the 5 sub-scores and every data point on the 7-day (extendable to 30/90-day) trend chart clickable to show exact underlying metric deltas (e.g., Team Score -6 pts due to 14% spike in unapproved overtime) plus conversational follow-up Q&A grounded in that snapshot.
