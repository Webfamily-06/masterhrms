# Social Media Analytics — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/social-media-analytics-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Social Media Analytics – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track social media performance, engagement, and audience insights. |
| **Official Guide URL** | https://workdo.io/documents/social-media-analytics-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SocialMediaAnalytics |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 650 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Project, System Setup |
| **Detected UI Actions** | Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Setup takes place inside System Setup across three dedicated credential panels: Facebook Settings (Facebook Client ID and Access Token), Instagram Settings (Instagram Client ID, Facebook Client ID, and Instagram Access Token), and YouTube Settings (Google Client ID, Google Client Secret, copying the auto-generated Google Redirect URI into Google Cloud Console, and completing Google OAuth until the green-dot Connected to Google badge appears). Once saved and authorized, analysts navigate to three dedicated views—Manage Instagram Analytics, Manage Facebook Analytics, and Manage YouTube Analytics. Each view queries the corresponding Meta Graph Insights or YouTube Analytics API to render top-level KPI summary cards, side-by-side demographic/device/geographic breakdowns, and time-series growth charts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open System Setup Analytics Credentials"] --> B["Save Facebook and Instagram Graph Tokens"]
  B --> C["Configure Google OAuth and Copy Redirect URI"]
  C --> D["Complete Google Auth Connected Green Indicator"]
  D --> E["Open Instagram Facebook or YouTube Analytics Page"]
  E --> F["Fetch Live Platform Insights via APIs"]
  F --> G["Render KPI Cards Demographic Splits and Growth Charts"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Meta Platform Credential Storage | Admin fills Facebook Client ID/Access Token or Instagram Client ID/Facebook Client ID/Access Token and clicks Save Changes | Validates required credential fields and stores Meta API keys for Facebook Page and Instagram Business insights queries | Confirms saved settings and enables data retrieval on Manage Facebook Analytics and Manage Instagram Analytics |
| Google OAuth Handshake for YouTube | Admin copies Redirect URI into Google Cloud Console, enters Google Client ID/Secret, and clicks Authenticate with Google | Executes OAuth 2.0 authorization code flow requesting YouTube Analytics read scopes and persists access/refresh tokens | Updates Google Authentication status indicator to a green dot with the Connected to Google message |
| Instagram Analytics Dashboard Render | User opens Manage Instagram Analytics | Queries Instagram Graph API for account metrics, media type counts, story/save/share totals, and historical series | Populates top KPI cards, Additional Metrics block, and renders the Audience Growth and Posts charts |
| Facebook Analytics Dashboard Render | User opens Manage Facebook Analytics | Fetches Page Insights (fans, reactions, messages, country/language splits, post types, and weekly/28-day clicks and impressions) | Renders KPI headers, side-by-side Top Countries and Top Languages panels, Post Types counts, and Clicks & Impressions comparisons |
| YouTube Analytics Dashboard Render | User opens Manage YouTube Analytics | Calls YouTube Analytics & Data APIs using the stored Google OAuth token (refreshing if expired) for subscriber, demographic, device, and traffic-source datasets | Displays subscriber/engagement cards, Video Statistics Over Time, Daily Subscribers Gained, Gender/Device splits, and Traffic Sources by Country |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Social Media Analytics Add-On allows you to track and analyze your performance on Facebook, Instagram, and YouTube. After setting up your accounts with the necessary credentials, you can access detailed insights for each platform, including engagement metrics, audience growth, and content performance. The Add-On provides easy-to-read charts and data summaries, helping you monitor trends, interactions, and demographics across all your social media accounts in one place.

### How To Install The Add-On?

To Set Up the Social Media Analytics Add-On, you can follow this link: Setup Add-On.

### How to Use the Social Media Analytics Add-On?


#### System Setup

- Go to the System Setup page, where you will find three settings options: Facebook Settings, Instagram Settings, and YouTube Settings.

#### Facebook Settings

- In the Facebook Settings section, you need to enter your Facebook Client ID.
- You also need to enter your Facebook Access Token. After filling in both fields, click the Save Changes button to save your settings.

#### Instagram Settings

- In the Instagram Settings section, you need to enter your Instagram Client ID.
- You also need to enter your Facebook Client ID. Next, enter your Instagram Access Token. After filling in all three fields, click the Save Changes button to save your settings.

#### YouTube Settings

- In the YouTube Settings section, you need to enter your Google Client ID. You also need to enter your Google Client Secret.
- Next, enter your Google Redirect URI, and you can copy this URL by clicking the copy icon next to the field and adding it to your Google Console project.
- Under the Google Authentication section, you will see if you are connected to Google, indicated by a green dot and “Connected to Google” message.
- Click to authenticate with Google and get access to YouTube analytics as instructed below the authentication status.
- After entering all details, click the Save Changes button to save your settings.

- **UI Screenshot:** `social-media-analytics-dash1.webp` — social media analytics ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash1.webp))

#### Instagram Analytics

- On the Manage Instagram Analytics page, you will see your engagement, total followers, and total comments displayed at the top.
- Below that, you can view your total posts, total photos, and total videos
- In the Additional Metrics section, you will find total likes, total saves, total shares, total views, story count, and total tags.
- Below the metrics, you will see two charts: the Audience Growth chart and the Posts chart.
- Further down the page, you can see Total Instagram Story Insights shown in a chart with impressions, reach, replies, taps back, taps forward, and exits.
- Next to it, you will find Story Metrics displayed as a list showing total impressions, total reach, total taps forward, total taps back, total replies, total exits, and average impressions per story.
- At the bottom of the page, you can see the Engaged Audience by Country section.

- **UI Screenshot:** `social-media-analytics-dash2.webp` — social media analytics ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash2.webp))

#### Facebook Analytics

- On the Manage Facebook Analytics page, you will see your fans, reactions, comments, and message count displayed at the top.
- Below that, you will find two sections side by side: Top Countries and Top Languages.
- In the Post Types section, you can view the number of status, photo, video, and link posts.
- Further down, the Clicks & Impressions section shows weekly total clicks, 28-day total clicks, weekly total impressions, and 28-day total impressions.
- Below that, you will see the Total Page Actions chart. Next, you can view the Facebook Page Impressions chart. At the bottom of the page, you will find the Audience Growth Over Time chart.

- **UI Screenshot:** `social-media-analytics-dash3.webp` — social media analytics ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash3.webp))

#### YouTube Analytics

- On the Manage YouTube Analytics page, you will see your total subscribers, total likes, and total dislikes displayed at the top. Below that, you can view your total videos, total comments, and total views.
- Further down, you will find the Video Statistics Over Time section. Next, you can see the Daily Subscribers Gained section.
- Below that, there are two sections side by side: Gender Distribution and Device Distribution.
- At the bottom of the page, you will find two more sections: Traffic Sources and Subscribers Gained by Country.

- **UI Screenshot:** `social-media-analytics-dash3.webp` — social media analytics ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 7 product images and 3 documentation screenshots, the add-on features a crisp 3-tab System Setup screen (notably including a copy-URI button and green Connected to Google status pill for OAuth clarity) and three rich, read-only BI dashboards. Each analytics page follows a structured top-down visual hierarchy: top KPI summary cards, secondary breakdown strips (e.g., Additional Metrics or side-by-side Top Countries / Top Languages and Gender / Device Distribution cards), and bottom time-series charts. Custom date-range pickers, cross-network blended executive summary views, and PDF/CSV report exports are not documented.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | YouTube Settings | `social-media-analytics-dash1.webp` | social media analytics | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash1.webp) |
| 2 | Instagram Analytics | `social-media-analytics-dash2.webp` | social media analytics | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash2.webp) |
| 3 | Facebook Analytics | `social-media-analytics-dash3.webp` | social media analytics | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/social-media-analytics-dash/social-media-analytics-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 05 May 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.3** (May 14th 2025) [Added]: Add-on : Social Media Analytics Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Scheduled Time-Series Snapshotting & API Cache Layer

Fetching live Meta and YouTube insights on every page load risks slow TTFB and API quota exhaustion (plus Meta limits historical windows); introduce a daily background ETL job storing normalized daily snapshots in a local analytics warehouse table for instant dashboard rendering and multi-year trend retention.

### 6.2 [UX & UI] Unified Cross-Channel Executive Overview, Date-Range Comparison & Export

Add a blended All-Channels Executive Overview combining Facebook, Instagram, and YouTube KPIs side-by-side, along with custom date-range pickers (period-over-period delta percentages) and one-click branded PDF/CSV stakeholder report exports.

### 6.3 [Workflow & Automation] Scheduled Weekly Digest & Engagement Anomaly Alerts

Allow marketing managers to subscribe to automated weekly PDF/email performance digests and configure threshold alerts (e.g., notify Slack/email when a video or post spikes 3x above baseline engagement or follower churn exceeds a threshold).

### 6.4 [Security & Compliance] Centralized Credential Reuse Across Social Add-Ons & API Deprecation Guard

Prevent duplicate credential entry across Facebook Post, Instagram Post, YouTube Content Management, and Social Media Analytics by sharing one encrypted Connected Social Accounts vault, and monitor Meta/YouTube metric deprecations (e.g., YouTube public dislikes visibility changes and Meta Graph version upgrades) gracefully.

### 6.5 [Master HRMS Integration] Employer-Brand Reach & Recruitment Channel Attribution (Add LinkedIn)

In Master HRMS, extend Social Media Analytics with LinkedIn Company Page insights and correlate employer-branding content engagement spikes directly against Careers portal traffic and Recruitment applicant volume to measure Talent Acquisition ROI.
