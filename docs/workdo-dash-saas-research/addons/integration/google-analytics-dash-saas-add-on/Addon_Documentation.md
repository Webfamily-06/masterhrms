# Google Analytics — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-analytics-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Analytics – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Google Analytics integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/google-analytics-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleAnalytics |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 1438 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Account, Project, Sales, Workspace, Super Admin, Lead |
| **Detected UI Actions** | Generate, Create, Search, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup requires external Google Cloud provisioning before platform activation: the Super Admin creates a GA4 property, enables the Google Analytics Data API in Google Cloud Console, creates a Service Account, downloads its `.json` private key, grants that Service Account Viewer access under GA4 Property Access Management, and verifies the PHP `bcmath` extension is enabled on the server. Inside WorkDo Dash SaaS, the Super Admin logs in, navigates to Settings > Google Analytics Settings, enters the Pixel/Property ID, and uploads the `.json` credentials file. Once saved, clicking the Google Analytics sidebar item pulls live GA4 Data API reports into five structured sections: Real-Time Overview, Generate, Drive Sales, Understand Web And App Traffic, and Final Overview.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable GA4 Data API and Create GCP Service Account"] --> B["Grant Service Account Viewer Access in GA4"]
  B --> C["Verify Server PHP bcmath Extension"]
  C --> D["Super Admin Uploads JSON Key and Pixel ID in Settings"]
  D --> E["Open Sidebar Google Analytics Module"]
  E --> F["Backend Queries GA4 Data API via Service Account JWT"]
  F --> G["Render 5 Interactive Traffic Sales and Demographic Dashboards"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Credential & Server Prerequisite Validation | Super Admin enters Pixel/Property ID and uploads the GCP Service Account `.json` file in Settings | Stores the JSON key file, parses service account email/private key, and relies on server `bcmath` extension for Google API client crypto/numeric operations | Activates the GA4 connection and unlocks the Google Analytics sidebar navigation module for Super Admin |
| Real-Time Overview Hydration | Super Admin opens Real-Time Overview | Executes GA4 Real-Time and 7/28-day report API calls aggregating active users by country, last-30-minute views, 7-day sessions, and event counts | Renders the global visitor map, live KPI stat cards, 7-day session trendline, and categorized events table |
| Acquisition & Audience Drill-Down | Super Admin switches to the Generate section | Queries GA4 dimensions for acquisition source, city, audience cohort (new vs returning), and device category (desktop/mobile/tablet) | Populates the New Users timeline chart alongside segmented tables for Source, City, and Audience breakdowns |
| E-Commerce & Promotion Analysis | Super Admin navigates through Drive Sales (Overview, E-commerce Purchases, Promotions) | Fetches GA4 monetization metrics including total revenue, purchase counts, ARPU, order coupons, item views, and promotion attribution | Displays revenue KPI cards, item view timelines, and promotion performance tables |
| Retention, Demographics & Page Analytics | Super Admin views Understand Web And App Traffic and Final Overview subpages (Demographic Details, Events, Pages & Screens) | Requests engagement time, stickiness ratios, language distribution, country timelines, channel groups, and 28-day page/screen view counts | Renders User Stickiness chart, language pie chart, demographic timeline/tables, and 28-day Pages & Screens charts |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Google Analytics Add-On allows users to integrate powerful tracking and reporting tools directly into their workspace. With this integration, users can monitor website traffic, user behavior, conversion rates, and other essential metrics without needing to leave the platform. It provides detailed insights into visitor interactions, helping users make informed decisions based on real-time data. Whether tracking campaign performance or understanding audience demographics, this Add-On simplifies data access and visualization through intuitive dashboards and reporting tools.

### How to Install the Add-On?

To set up the Google Analytics Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On only has access to Super Admin, which means only Super Admin can use this Add-On.

#### How to use the Google Analytics Add-On?

- Once you complete the purchase of the Google Analytics Add-On, log in to the super admin panel of your platform to begin the configuration process.
- Navigate to the Settings page from the side menu and locate the Google Analytics Settings section under integrations.
- Google Analytics Settings section in the Enter Pixel ID for tracking and analytics.
- Upload the .json credentials file that you previously downloaded from your Google Cloud Console to authorize the connection.
- The steps of how to generate the Google JSON file are mentioned below, you can follow them and generate the file easily.

- **UI Screenshot:** `google-analytics-dash1.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash1.webp))

#### Accessing The Google Analytics Add-On

- After successfully setting up your credentials and pixel ID, use the sidebar navigation to find and click on the Google Analytics Add-On.
- You will now see multiple sections organized under:

- **UI Screenshot:** `google-analytics-dash2.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash2.webp))

#### Real-Time Overview Section

- This section provides a visual map showing active users by country based on data from the last 28 days, helping you understand your global reach.
- Alongside the map, you’ll see metrics for the number of currently active users and a real-time count of views from the last 30 minutes.
- A chart is available displaying Google Analytics sessions tracked over the last 7 days for short-term performance insights.
- You’ll also find a complete list that displays events triggered, categorized by their event name.

- **UI Screenshot:** `google-analytics-dash3.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash3.webp))

#### Generate Section

- In the Overview subpage, you’ll find a chart showing new users over time, and you can view metrics for total new users, total sessions, and currently active users on your platform.
- A list labeled New Users by Source helps identify how many users have arrived from different platforms and campaigns.
- A separate list titled Active Users by City presents geographic segmentation based on recent user activity.
- Another key report, Active Users by Audience, lets you identify user categories like new users, returning users, total session counts, and the number of users on desktop devices.
- The Audience subpage contains a time-based chart showing how various audiences are interacting with your platform, along with a summary of audience data collected over the past 28 days.
- In the Landing Page subpage, you can review session activity over time for your landing pages, followed by a detailed list of individual session entries.
- The User Acquisition subpage displays a timeline chart of total users by their First User Primary Channel Group and includes a list of corresponding user entries categorized by the same channel group.
- Lastly, the User Acquisition Cohorts page provides a similar view, specifically focused on new users, offering both a chart and a list segmented by the default channel group.

- **UI Screenshot:** `google-analytics-dash4.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash4.webp))

#### Drive Sales Section

- In the Overview subpage, you can monitor your store’s performance by viewing metrics such as total revenue, total ecommerce purchases, and average revenue per user.
- Below this, several detailed reports help you analyze item purchases categorized by item name, purchases influenced by order coupons, and purchases segmented by item list name.
- The E-commerce Purchases page shows how frequently items were viewed, presented as a timeline chart, followed by a detailed list of item names and corresponding view counts.
- In the Promotions page, you can examine how effective your promotions were by reviewing a chart of items viewed under specific promotions and a list containing detailed promotional item data.
- The Purchase & Checkout Journey page gives you insights into your users’ path to purchase by displaying session counts for key ecommerce actions such as product views, add-to-cart events, checkout initiations, and completed purchases.
- The Transactions page presents a graph illustrating purchase revenue over time, categorized by transaction ID, and a table listing the exact transactions included.

- **UI Screenshot:** `google-analytics-dash5.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash5.webp))

#### Understand Web And App Traffic Section

- The Overview page here shows your average engagement time per user, total engaged sessions, and a live count of active users currently on your platform.
- It also provides top-level insights like the most active countries and cities, the most triggered events, and your highest-performing pages.
- Additional visual data includes a User Stickiness chart showing user retention trends, and a pie chart that segments active users based on language preferences.
- The Demographic Details page displays a timeline chart of active users segmented by country and a table showing demographic metrics per country.
- The Pages & Screens page offers a graph that tracks views by page path and screen class over time, followed by a list view of that data.

- **UI Screenshot:** `google-analytics-dash6.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash6.webp))

#### Final Overview Section

- The Overview subpage under this section shows the number of currently active users and new users gained, along with a list of new users categorized by their channel group.
- You’ll also find a list displaying views broken down by page title for deeper content-level analysis.
- The Events subpage provides a visual timeline of event counts by event name, and a complete list of those events sorted accordingly.
- The final Pages & Screens page presents a 28-day view chart of page and screen visits, followed by the associated list view.

- **UI Screenshot:** `google-analytics-dash7.webp` — Google Analytics Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash7.webp))

### How To Set Up Google Analytics Data API And Enable Access


#### Step 1: Create A Google Analytics Account

1. Visit: Google Analytics
2. Click on “Start Measuring” to begin the account creation process.
3. Set up an account name and property (e.g., “WorkDo”).
4. Configure data sharing settings and finish setup.

#### Step 2: Enable Google Analytics Data API

1. Go to Google Cloud Console.
2. Select or create a project.
3. Navigate to APIs & Services > Library.
4. Search for Google Analytics Data API.
5. Click Enable.

#### Step 3: Create and Configure a Service Account

1. In Google Cloud Console, go to IAM & Admin > Service Accounts.
2. Click Create Service Account.
3. Enter a name (e.g., WorkDo-under-access), and click Create and Continue.
4. Assign roles (you can skip this if only Viewer access is needed on GA).
5. Finish creation.
6. Generate a .json key file and save it securely. This contains your credentials.

#### Step 4: Grant Access to the Service Account in GA4

1. Open Google Analytics.
2. Go to your GA4 property (e.g., “WorkDo”).
3. Click Admin (bottom left corner).
4. Under Property, click Property Access Management.
5. Click the blue plus (+) button and select Add Users.
6. Open your .json credentials file and copy the value for “client_email”. It looks like:
7. Grant it at least the Viewer role (or Analyst for extended access).
8. Click Add to complete.

### How to Enable or Install the BCMath PHP Extension


#### 1. Create a Google Analytics Account:

- Go to: https://analytics.google.com/
- Click on “Start Measuring” to begin setting up your account.
- Enter your Account Name and Property Name (for example, “WorkDo”).
- Complete all steps in the setup wizard.

#### 2. Enable Google Analytics Data API

- Visit: https://console.cloud.google.com/
- Select an existing project or create a new one.
- Go to: APIs & Services → Library
- Search for: “Google Analytics Data API”
- Click: “Enable.”

#### 3. Create a Service Account

- In the Cloud Console, go to: IAM & Admin → Service Accounts
- Click: “Create Service Account.”
- Enter a name (e.g., lead-under-access), then click “Create and Continue.”
- (Optional) Assign a role. You can skip this if roles will be assigned directly in GA4.
- Click: “Done.”
- Create and download a .json key file. This contains your service account credentials.

#### 4. Grant Access to the Service Account in GA4

- Go to: https://analytics.google.com/
- Open your GA4 property (e.g., “Leads”).
- Click: “Admin” in the bottom-left corner.
- Under the “Property” column, click “Property Access Management.”
- Click: the blue plus (+) icon and choose “Add Users.”
- Open your .json file and copy the “client_email” value. It looks like this: your-service-account-name@your-project-id.iam.gserviceaccount.com.
- Paste that email in the Add users field.
- Grant at least the “Viewer” role (or “Analyst” for full reporting access).
- Click: “Add.”

#### Enable or Install BCMath PHP Extension

- For Ubuntu/Debian (Linux):

#### For macOS (with Homebrew):

- Run: brew install php

#### For Windows:

- Open your php.ini file.
- Find the following line: extension=bcmath
- Remove the semicolon so it looks like this: extension=bcmath
- Save the file.
- Restart your web server (Apache, Nginx, etc.)

#### To verify BCMath is enabled:

- Run the following command in your terminal or command line: php -m | grep bcmath
- If “bcmath” appears in the output, the extension is enabled.


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 7 documentation images, this is one of the most visually dense analytics add-ons in the Integration batch, featuring a multi-section sidebar/subpage hierarchy (5 major reporting groups with nested subpages), world choropleth maps, multi-series time-series charts, pie charts, KPI summary cards, and companion sortable data tables. Note that the official guide duplicates the 4-step GA4 setup section twice and explicitly flags a hard Super Admin-only access boundary.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Google Analytics Add-On? | `google-analytics-dash1.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash1.webp) |
| 2 | Accessing The Google Analytics Add-On | `google-analytics-dash2.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash2.webp) |
| 3 | Real-Time Overview Section | `google-analytics-dash3.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash3.webp) |
| 4 | Generate Section | `google-analytics-dash4.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash4.webp) |
| 5 | Drive Sales Section | `google-analytics-dash5.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash5.webp) |
| 6 | Understand Web And App Traffic Section | `google-analytics-dash6.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash6.webp) |
| 7 | Final Overview Section | `google-analytics-dash7.webp` | Google Analytics Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-analytics-dash/google-analytics-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 April 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 0


---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Replace Raw Service Account JSON Upload with OAuth 2.0 + Encrypted Secret Vault

Uploading long-lived GCP Service Account private keys onto web app disk is a high-risk credential pattern. Support Google OAuth 2.0 consent (analytics.readonly scope) or encrypted KMS secret storage with automated key health verification and zero plaintext JSON files under web-accessible storage.

### 6.2 [Architecture & API] Introduce Multi-Tenant Workspace Property Isolation and Response Caching

Restricting analytics strictly to Super Admin prevents individual tenant companies from tracking their own career portals or storefronts, while uncached live GA4 queries quickly burn GA4 Data API token quotas. Support per-tenant GA4 properties with Redis/TTL caching (e.g., 60s for real-time, 15m for 28-day reports) and date-range pickers.

### 6.3 [UX & UI] Add Interactive Date-Range Controls, Export (CSV/PDF), and Setup Diagnostics

Current screens hardcode fixed 7-day and 28-day windows and rely on manual CLI `php -m | grep bcmath` checks. Build an inline pre-flight readiness check in Settings, interactive date-range comparison selectors (e.g., vs previous period), and scheduled executive PDF digests.

### 6.4 [Master HRMS Integration] Instrument Master HRMS Public Career Portals to Track Recruitment Funnel Attribution

Connect GA4 directly to Master HRMS's public job boards and candidate application flows so HR leaders can see which channels (LinkedIn, Indeed, referrals), cities, and devices drive job views, application starts, and completed hires—bridging marketing traffic directly to ATS conversion rates.
