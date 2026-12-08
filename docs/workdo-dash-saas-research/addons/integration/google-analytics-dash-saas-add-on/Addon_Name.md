# Google Analytics — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Analytics |
| **Full Marketplace Title** | Google Analytics – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Analytics Integration for Website Traffic Reports |
| **Slug / Product ID** | `google-analytics-dash-saas-add-on` (WP ID: `21925`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #163 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 23 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 April 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-analytics-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-analytics-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleAnalytics |
| **Captured Media Assets** | 7 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 1438 Words |

---

## 2. Core Add-On Function

Embeds live Google Analytics 4 (GA4) Data API telemetry directly into the WorkDo Dash SaaS Super Admin panel so platform operators can monitor global website traffic, real-time visitor geography, user acquisition channels, e-commerce revenue/promotions, engagement stickiness, and page/screen views without leaving the platform. Restricted exclusively to Super Admin (23 sales, $49), it transforms SaaS marketing and storefront monitoring into an integrated executive analytics cockpit.

### Primary Roles & Actors
- **SaaS Platform Super Admin**
- **Growth & Digital Marketing Lead**
- **Cloud / Google Analytics Administrator**

### Key Functional Capabilities
- Super Admin-scoped GA4 Data API integration configured via Pixel/Property ID and uploaded Google Cloud Service Account `.json` key file (requiring PHP `bcmath` extension)
- Real-Time Overview dashboard with 28-day country choropleth map, live active users, 30-minute view count, 7-day sessions chart, and triggered events table
- Generate (Acquisition) analytics showing new users over time, total sessions, active users, New Users by Source, Active Users by City, and Active Users by Audience (new, returning, desktop)
- Drive Sales (E-Commerce) reporting tracking total revenue, e-commerce purchases, average revenue per user, coupon-influenced purchases, item list views timeline, and promotion effectiveness
- Understand Web & App Traffic and Final Overview sections presenting average engagement time, User Stickiness retention chart, language pie chart, country demographic timelines, channel groups, views by page title, events timeline, and 28-day Pages & Screens charts

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Sales` · `Workspace` · `Super Admin` · `Lead`

---

## 3. High-Level Add-On Flow

Setup requires external Google Cloud provisioning before platform activation: the Super Admin creates a GA4 property, enables the Google Analytics Data API in Google Cloud Console, creates a Service Account, downloads its `.json` private key, grants that Service Account Viewer access under GA4 Property Access Management, and verifies the PHP `bcmath` extension is enabled on the server. Inside WorkDo Dash SaaS, the Super Admin logs in, navigates to Settings > Google Analytics Settings, enters the Pixel/Property ID, and uploads the `.json` credentials file. Once saved, clicking the Google Analytics sidebar item pulls live GA4 Data API reports into five structured sections: Real-Time Overview, Generate, Drive Sales, Understand Web And App Traffic, and Final Overview.

```mermaid
flowchart TD
  A["Enable GA4 Data API and Create GCP Service Account"] --> B["Grant Service Account Viewer Access in GA4"]
  B --> C["Verify Server PHP bcmath Extension"]
  C --> D["Super Admin Uploads JSON Key and Pixel ID in Settings"]
  D --> E["Open Sidebar Google Analytics Module"]
  E --> F["Backend Queries GA4 Data API via Service Account JWT"]
  F --> G["Render 5 Interactive Traffic Sales and Demographic Dashboards"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Credential & Server Prerequisite Validation | Super Admin enters Pixel/Property ID and uploads the GCP Service Account `.json` file in Settings | Stores the JSON key file, parses service account email/private key, and relies on server `bcmath` extension for Google API client crypto/numeric operations | Activates the GA4 connection and unlocks the Google Analytics sidebar navigation module for Super Admin |
| Real-Time Overview Hydration | Super Admin opens Real-Time Overview | Executes GA4 Real-Time and 7/28-day report API calls aggregating active users by country, last-30-minute views, 7-day sessions, and event counts | Renders the global visitor map, live KPI stat cards, 7-day session trendline, and categorized events table |
| Acquisition & Audience Drill-Down | Super Admin switches to the Generate section | Queries GA4 dimensions for acquisition source, city, audience cohort (new vs returning), and device category (desktop/mobile/tablet) | Populates the New Users timeline chart alongside segmented tables for Source, City, and Audience breakdowns |
| E-Commerce & Promotion Analysis | Super Admin navigates through Drive Sales (Overview, E-commerce Purchases, Promotions) | Fetches GA4 monetization metrics including total revenue, purchase counts, ARPU, order coupons, item views, and promotion attribution | Displays revenue KPI cards, item view timelines, and promotion performance tables |
| Retention, Demographics & Page Analytics | Super Admin views Understand Web And App Traffic and Final Overview subpages (Demographic Details, Events, Pages & Screens) | Requests engagement time, stickiness ratios, language distribution, country timelines, channel groups, and 28-day page/screen view counts | Renders User Stickiness chart, language pie chart, demographic timeline/tables, and 28-day Pages & Screens charts |


---

## 5. Changelog & Version History

- **Published:** 21 April 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

_No separate line-item matched in the Dash SaaS master changelog; see product Published / Last Update timestamps above._

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Replace Raw Service Account JSON Upload with OAuth 2.0 + Encrypted Secret Vault**
   Uploading long-lived GCP Service Account private keys onto web app disk is a high-risk credential pattern. Support Google OAuth 2.0 consent (analytics.readonly scope) or encrypted KMS secret storage with automated key health verification and zero plaintext JSON files under web-accessible storage.

2. **[Architecture & API] Introduce Multi-Tenant Workspace Property Isolation and Response Caching**
   Restricting analytics strictly to Super Admin prevents individual tenant companies from tracking their own career portals or storefronts, while uncached live GA4 queries quickly burn GA4 Data API token quotas. Support per-tenant GA4 properties with Redis/TTL caching (e.g., 60s for real-time, 15m for 28-day reports) and date-range pickers.

3. **[UX & UI] Add Interactive Date-Range Controls, Export (CSV/PDF), and Setup Diagnostics**
   Current screens hardcode fixed 7-day and 28-day windows and rely on manual CLI `php -m | grep bcmath` checks. Build an inline pre-flight readiness check in Settings, interactive date-range comparison selectors (e.g., vs previous period), and scheduled executive PDF digests.

4. **[Master HRMS Integration] Instrument Master HRMS Public Career Portals to Track Recruitment Funnel Attribution**
   Connect GA4 directly to Master HRMS's public job boards and candidate application flows so HR leaders can see which channels (LinkedIn, Indeed, referrals), cities, and devices drive job views, application starts, and completed hires—bridging marketing traffic directly to ATS conversion rates.
