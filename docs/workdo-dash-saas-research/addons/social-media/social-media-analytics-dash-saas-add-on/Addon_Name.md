# Social Media Analytics — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Social Media Analytics |
| **Full Marketplace Title** | Social Media Analytics – Dash SaaS Add-On |
| **SEO Positioning Headline** | Social Media Analytics Integration for Engagement Reports |
| **Slug / Product ID** | `social-media-analytics-dash-saas-add-on` (WP ID: `22254`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #150 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 25 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 May 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/social-media-analytics-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/social-media-analytics-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SocialMediaAnalytics |
| **Captured Media Assets** | 7 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 650 Words |

---

## 2. Core Add-On Function

The Social Media Analytics Add-On acts as a unified cross-channel business intelligence hub inside WorkDo Dash SaaS, pulling live audience, reach, and engagement telemetry from Facebook, Instagram, and YouTube into three dedicated analytics dashboards. By connecting Meta Graph credentials alongside Google Cloud OAuth 2.0 authentication in System Setup, marketing leaders can inspect Facebook fan demographics and 7/28-day clicks and impressions, Instagram follower growth and saves/shares/stories, and YouTube watch growth, device splits, and traffic sources without exporting spreadsheets from three separate native studios. Launched in v6.3 (25 sales), it establishes executive reporting visibility for multi-channel brand teams.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Marketing Director / CMO**
- **Social Media Analyst**
- **Content Strategy & Growth Manager**

### Key Functional Capabilities
- Centralized three-platform credential onboarding under System Setup: Facebook Settings (Client ID, Access Token), Instagram Settings (Instagram Client ID, Facebook Client ID, Instagram Access Token), and YouTube Settings (Google Client ID, Client Secret, copyable Redirect URI with live Connected to Google green-dot OAuth status)
- Instagram Analytics dashboard surfacing Engagement, Total Followers, Total Comments, Total Posts/Photos/Videos, Additional Metrics (Likes, Saves, Shares, Views, Story Count, Tags), plus Audience Growth and Posts charts
- Facebook Analytics dashboard tracking Fans, Reactions, Comments, Message Count, side-by-side Top Countries and Top Languages breakdowns, Post Types distribution (Status, Photo, Video, Link), and 7-day vs 28-day Clicks & Impressions
- YouTube Analytics dashboard presenting Total Subscribers, Likes, Dislikes, Videos, Video Statistics Over Time, Daily Subscribers Gained, side-by-side Gender Distribution and Device Distribution, plus Traffic Sources and Subscribers Gained by Country
- Real-time API-driven KPI cards and multi-chart visualizations consolidating cross-network trend analysis inside Dash SaaS

### Cross-Module Ecosystem Touchpoints
`Project` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup takes place inside System Setup across three dedicated credential panels: Facebook Settings (Facebook Client ID and Access Token), Instagram Settings (Instagram Client ID, Facebook Client ID, and Instagram Access Token), and YouTube Settings (Google Client ID, Google Client Secret, copying the auto-generated Google Redirect URI into Google Cloud Console, and completing Google OAuth until the green-dot Connected to Google badge appears). Once saved and authorized, analysts navigate to three dedicated views—Manage Instagram Analytics, Manage Facebook Analytics, and Manage YouTube Analytics. Each view queries the corresponding Meta Graph Insights or YouTube Analytics API to render top-level KPI summary cards, side-by-side demographic/device/geographic breakdowns, and time-series growth charts.

```mermaid
flowchart TD
  A["Open System Setup Analytics Credentials"] --> B["Save Facebook and Instagram Graph Tokens"]
  B --> C["Configure Google OAuth and Copy Redirect URI"]
  C --> D["Complete Google Auth Connected Green Indicator"]
  D --> E["Open Instagram Facebook or YouTube Analytics Page"]
  E --> F["Fetch Live Platform Insights via APIs"]
  F --> G["Render KPI Cards Demographic Splits and Growth Charts"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Meta Platform Credential Storage | Admin fills Facebook Client ID/Access Token or Instagram Client ID/Facebook Client ID/Access Token and clicks Save Changes | Validates required credential fields and stores Meta API keys for Facebook Page and Instagram Business insights queries | Confirms saved settings and enables data retrieval on Manage Facebook Analytics and Manage Instagram Analytics |
| Google OAuth Handshake for YouTube | Admin copies Redirect URI into Google Cloud Console, enters Google Client ID/Secret, and clicks Authenticate with Google | Executes OAuth 2.0 authorization code flow requesting YouTube Analytics read scopes and persists access/refresh tokens | Updates Google Authentication status indicator to a green dot with the Connected to Google message |
| Instagram Analytics Dashboard Render | User opens Manage Instagram Analytics | Queries Instagram Graph API for account metrics, media type counts, story/save/share totals, and historical series | Populates top KPI cards, Additional Metrics block, and renders the Audience Growth and Posts charts |
| Facebook Analytics Dashboard Render | User opens Manage Facebook Analytics | Fetches Page Insights (fans, reactions, messages, country/language splits, post types, and weekly/28-day clicks and impressions) | Renders KPI headers, side-by-side Top Countries and Top Languages panels, Post Types counts, and Clicks & Impressions comparisons |
| YouTube Analytics Dashboard Render | User opens Manage YouTube Analytics | Calls YouTube Analytics & Data APIs using the stored Google OAuth token (refreshing if expired) for subscriber, demographic, device, and traffic-source datasets | Displays subscriber/engagement cards, Video Statistics Over Time, Daily Subscribers Gained, Gender/Device splits, and Traffic Sources by Country |


---

## 5. Changelog & Version History

- **Published:** 05 May 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.3` | May 14th 2025 | Added | Add-on : Social Media Analytics Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Scheduled Time-Series Snapshotting & API Cache Layer**
   Fetching live Meta and YouTube insights on every page load risks slow TTFB and API quota exhaustion (plus Meta limits historical windows); introduce a daily background ETL job storing normalized daily snapshots in a local analytics warehouse table for instant dashboard rendering and multi-year trend retention.

2. **[UX & UI] Unified Cross-Channel Executive Overview, Date-Range Comparison & Export**
   Add a blended All-Channels Executive Overview combining Facebook, Instagram, and YouTube KPIs side-by-side, along with custom date-range pickers (period-over-period delta percentages) and one-click branded PDF/CSV stakeholder report exports.

3. **[Workflow & Automation] Scheduled Weekly Digest & Engagement Anomaly Alerts**
   Allow marketing managers to subscribe to automated weekly PDF/email performance digests and configure threshold alerts (e.g., notify Slack/email when a video or post spikes 3x above baseline engagement or follower churn exceeds a threshold).

4. **[Security & Compliance] Centralized Credential Reuse Across Social Add-Ons & API Deprecation Guard**
   Prevent duplicate credential entry across Facebook Post, Instagram Post, YouTube Content Management, and Social Media Analytics by sharing one encrypted Connected Social Accounts vault, and monitor Meta/YouTube metric deprecations (e.g., YouTube public dislikes visibility changes and Meta Graph version upgrades) gracefully.

5. **[Master HRMS Integration] Employer-Brand Reach & Recruitment Channel Attribution (Add LinkedIn)**
   In Master HRMS, extend Social Media Analytics with LinkedIn Company Page insights and correlate employer-branding content engagement spikes directly against Careers portal traffic and Recruitment applicant volume to measure Talent Acquisition ROI.
