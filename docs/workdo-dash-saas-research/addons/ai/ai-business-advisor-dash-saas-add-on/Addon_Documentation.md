# AI Business Advisor — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/ai-business-advisor-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | AI Business Advisor – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | AI-powered business insights, recommendations, and real-time performance monitoring. |
| **Official Guide URL** | https://workdo.io/documents/ai-business-advisor-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIBusinessAdvisor |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 961 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Projects, Sales, Inventory, Superadmin |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

First, the platform Superadmin enables AI Business Advisor globally and sets the Data Retention window (1–365 days, default 90). Each tenant admin then configures Settings -> AI Agent by picking an AI Provider (OpenAI, Anthropic, or Google), specifying the exact model identifier, and entering a valid API key (all financial figures automatically adopt the company's Currency Symbol and Default Currency). Daily at 06:00 (or whenever a leader clicks Generate Now), the engine extracts cross-module metrics from Accounting, HRM, Sales/CRM, Projects, POS, and Inventory, computes the five weighted sub-scores and Overall Health Score, calls the configured LLM to synthesize Insights, Recommendations, and Alerts, compares today's score against yesterday's to tag the Trend (Improving/Stable/Declining), and stores the daily snapshot. Executives review the Health Score Dashboard, inspect historical dates via the Date Picker, Dismiss read Insights, Mark Done or Dismiss Recommendations, and Resolve Alerts with audit timestamps while a weekly job prunes expired records.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Superadmin Governance & Retention Enforcement | Superadmin toggles AI Business Advisor Off or updates Data Retention (Days) from 90 to a custom 1–365 day value. | Updates global feature flag checked by daily scheduler and adjusts weekly cleanup cron threshold. | When Off, all tenant runs halt immediately regardless of company AI keys; weekly maintenance deletes snapshots older than the retention horizon. |
| Tenant AI Agent Pre-Flight Validation | Daily 06:00 cron runs or executive clicks 'Generate Now' on the dashboard. | Checks presence of Provider, Model ID, and API key in Settings -> AI Agent and reads tenant Default Currency/Symbol. | Missing configuration gracefully skips the company and blocks Generate Now; valid setup dispatches aggregated metrics and currency context to the chosen LLM. |
| Daily Scoring & Trend Computation | LLM returns structured Insights, Recommendations, and Alerts alongside the 5 weighted sub-scores. | Persists daily analysis snapshot, compares today's Overall Score against yesterday's snapshot to classify Improving/Stable/Declining, and sorts outputs by severity/priority. | Dashboard displays 0–100 Health Score card, 5 pillar sub-scores, Trend badge, and updates the 7-day Score History chart. |
| Insight, Recommendation & Alert Resolution | Executive clicks Dismiss on an Insight, Mark Done/Dismiss on a Recommendation, or Resolve on an Alert. | Records action state and exact completion/resolution timestamp on the target advisory item. | Dismissed insights and resolved alerts move out of active triage lists; pending high-priority recommendations float cleanly to the top. |
| Historical Time-Travel Inspection | Leader selects a past analysis date using the top dashboard Date Picker. | Queries persisted snapshot for the requested date within the active retention window. | Score card, sub-scores, Insights, Recommendations, and Alerts reload to show the exact historical state of the business on that day. |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The AI Business Advisor Add-On gives every business a daily, AI-written checkup of how their company is performing. It automatically reviews real data from Accounting, HRM, CRM, Projects, POS, and Inventory, scores the overall health of the business out of 100, and uses your connected AI provider (OpenAI, Anthropic, or Google) to generate plain-language Insights, Recommendations, and Alerts. Instead of manually checking reports across many modules, you open one dashboard each morning and immediately know what is going well, what needs attention, and what to do next.

> [!NOTE]
> Note : AI Business Advisor requires a connected AI provider (OpenAI, Anthropic, or Google) with a valid API key configured in AI Agent Settings before any analysis can be generated. For complete and accurate business analysis, the Accounting, HRM, Projects, POS Add-Ons should be enabled, as AI Business Advisor analyzes data from these Add-On to generate the Business Health Score, Insights, Recommendations, and Alerts.

### How To Install The Add-On?

To Set Up the AI Business Advisor Add-On, you can follow this link: Setup Add-On.

### How to Use The AI Business Advisor Add-On?


#### Settings Configuration

- Superadmin can turn the entire AI Business Advisor Add-On On or Off for the whole platform from Superadmin Settings → AI Business Advisor.
- When the Add-On is switched Off at the superadmin level, no company will receive new analysis, even if their own AI Agent is configured correctly.
- The Data Retention (Days) field controls how long analysis history is kept before being automatically deleted, from 1 up to 365 days (default is 90 days).

- **UI Screenshot:** `ai-business-advisor-dash1.webp` — ai ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash1.webp))

##### Company Settings

- Before any analysis can run, go to Settings → AI Agent and select your AI Provider: OpenAI, Anthropic, or Google.
- Enter the Model name (for example, a GPT, Claude, or Gemini model identifier) and your API Key for the selected provider, then save.
- If the provider, model, or API key is missing, the daily analysis will be skipped automatically for that company, and Generate Now will not be able to run.
- All monetary figures written by the AI use the Currency Symbol and Default Currency configured in Settings, so the analysis always matches your business’s currency.

- **UI Screenshot:** `ai-business-advisor-dash2.webp` — ai ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash2.webp))

##### Daily Automated Analysis

- Every day at 06:00, the system automatically collects each company’s business metrics from Accounting, HRM, Sales, Projects, POS, and Inventory.
- It calculates the Health Scores, sends the metrics and scores to the company’s configured AI provider, and saves the returned Insights, Recommendations, and Alerts against that day.
- It then compares today’s Overall Score with yesterday’s to set the Trend as Improving, Stable, or Declining.
- Once a week, the system automatically removes analysis history older than the configured retention period to keep the database size under control.
- A company will only be processed once per day if analysis for today already exists, that company is skipped on the next run.

##### AI Business Advisor Dashboard

- AI Business Advisor Dashboard gives a company-wide overview of business health through a score card, a trend chart, and three result lists Insights, Recommendations, and Alerts.
- The Health Score card shows the Overall Score out of 100, along with five sub-scores: Financial, Team, Sales, Projects, and Operations. A Trend badge shows whether the business is Improving, Stable, or Declining compared to the previous day.
- The Score History chart plots the last 7 days of Overall Scores, so you can see at a glance whether the business is moving in the right direction over the week.
- Use the Date Picker at the top of the dashboard to view the health score, insights, and alerts for any previous analysis date, not only today.
- Click the Generate Now button to run a fresh analysis immediately instead of waiting for the next scheduled run. This is only available once per day; if today’s analysis already exists, the button will show a message instead of running again.

##### Insights

- The Insights list shows observations the AI has made about the business, written in plain language and backed by real numbers from your data — for example, a revenue increase, a drop in attendance, or a stalled sales pipeline.
- Each insight shows a Title, a Description with specific figures, a Severity (Positive, Info, Warning, or Critical), and the related Add-On (Account, HRM, Sales, Projects, POS, or Inventory).
- Insights are sorted automatically with Critical and Warning items shown before Info and Positive ones, so the most important items always appear first.
- Use the Dismiss action on an insight once you have read it and no longer need it on the dashboard. Dismissed insights are moved out of the active list.

##### Recommendations

- The Recommendations list shows specific actions the AI suggests you take, such as following up on overdue invoices or reviewing a stock shortage.
- Each recommendation shows the Recommendation text, the Reason it matters, a Priority (High, Medium, or Low), the related Module.
- Recommendations are sorted with Pending items first, then ranked by priority from High to Low.
- Use the Mark Done action once you have completed the suggested action, or Dismiss to clear a recommendation you do not plan to act on. Both actions record the date and time the recommendation was actioned.

##### Alerts

- Alerts The Alerts list highlights urgent issues that need immediate attention, such as a large number of overdue invoices or a sharp decline in sales conversion.
- Each alert shows a Title, a Message explaining the risk, a Severity (Warning or Critical), and the related Module.
- Alerts are sorted with Critical items shown before Warning items, and unresolved alerts are shown before resolved ones.
- Use the Resolve action once the underlying issue has been fixed. The alert is then marked Resolved with a timestamp and moved out of the active list.

- **UI Screenshot:** `ai-business-advisor-dash3.webp` — ai ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash3.webp))

##### Health Score Breakdown

The Overall Score is calculated from five weighted sub-scores. Each sub-score reflects a different part of the business, as shown below.

| Sub-Score | Weight | What It Measures |
| --- | --- | --- |
| Financial | 30% | Profit margin, revenue growth, and overdue invoices |
| Sales | 25% | Lead conversion rate, pipeline value, and inactive leads |
| Team | 20% | Attendance rate, pending leave requests, and new hires |
| Projects | 15% | Task completion rate and number of delayed projects |
| Operations | 10% | POS revenue growth, out-of-stock items, and low stock items |


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Across 3 documentation screenshots and 5 product images, AI Business Advisor delivers a crisp, modern executive cockpit: a prominent Overall Health Score dial/card paired with 5 pillar sub-scores (Financial, Team, Sales, Projects, Operations), a Trend badge, a 7-day Score History chart, a top Date Picker + Generate Now toolbar, and three severity-coded triage lists (Insights, Recommendations, Alerts) with one-click action buttons.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `ai-business-advisor-dash1.webp` | ai | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash1.webp) |
| 2 | Company Settings | `ai-business-advisor-dash2.webp` | ai | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash2.webp) |
| 3 | Alerts | `ai-business-advisor-dash3.webp` | ai | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-business-advisor-dash/ai-business-advisor-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2026 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in AI Business Advisor Add-on : AI Business Advisor Updated
- **v7.8** (July 6th 2026) [Added]: Add-on : AI Business Advisor Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Deep People-Analytics 'Team' Sub-Score & HR Action Deep-Links

Expand the 'Team' sub-score inside Master HRMS to synthesize real-time absenteeism spikes, Biometric late-arrival trends, pending leave backlogs, high overtime red-flags from Team Workload, recruitment time-to-fill bottlenecks, and flight-risk indicators—with every HR Alert/Recommendation linking straight to the offending screen.

### 6.2 [Security & Compliance] Zero-PII Anonymized Aggregation, Prompt-Injection Guards & Cost Quotas

Guarantee that only anonymized aggregate KPIs (never individual employee salaries, medical leave notes, or customer PII) are transmitted to third-party LLM APIs, enforce per-tenant 'Generate Now' rate limits/token budgets to prevent API bill shock, and support enterprise Azure OpenAI / local Ollama endpoints.

### 6.3 [Workflow & Automation] Role-Scoped Executive Briefings, Digest Delivery & One-Click Task Spawning

Email or push Slack/WhatsApp morning executive summaries at 07:00 scoped by role (CFO sees Financial/Sales, CHRO sees Team/Hiring), and let clicking 'Act Now' on a Recommendation auto-create an assigned Task or HR workflow ticket rather than just checking 'Mark Done'.

### 6.4 [Architecture & API] Transparent Sub-Score Weight Customization & Deterministic Fallback

Allow companies to customize the 5 sub-score weights (e.g., weighting 'Team' and 'Projects' higher for consulting agencies vs. 'Inventory' and 'POS' for retail), gracefully re-normalizing weights when optional modules aren't enabled, and surfacing deterministic health scores even if the external LLM API times out.

### 6.5 [UX & UI] Interactive Drill-Down 'Why Did My Score Change?' Attribution Drawer

Make each of the 5 sub-scores and every data point on the 7-day (extendable to 30/90-day) trend chart clickable to show exact underlying metric deltas (e.g., Team Score -6 pts due to 14% spike in unapproved overtime) plus conversational follow-up Q&A grounded in that snapshot.
