# Blog & Article — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Blog & Article |
| **Full Marketplace Title** | Blog & Article – Dash SaaS Add-On |
| **SEO Positioning Headline** | Blog Management Software for Article Content Publishing |
| **Slug / Product ID** | `blog-article-dash-saas-add-on` (WP ID: `27954`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #194 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 16 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 September 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/blog-article-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/blog-article-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BlogAndArticle |
| **Captured Media Assets** | 11 Product Images · 36 Documentation Screenshots |
| **Documentation Depth** | 29 Sections · 3632 Words |

---

## 2. Core Add-On Function

The Blog & Article Add-On transforms WorkDo Dash SaaS into a branded editorial publishing hub and interactive community Q&A portal. It pairs a rich-text blog and long-form article CMS (supporting SEO metadata, multi-layer taxonomy filtering, video URLs, and draft/approval publishing controls) with authenticated reader accounts that post questions, threaded answers, likes, and saved content. Content teams monitor top-performing posts and community discussions from a QR-enabled analytics dashboard while growing subscriber lists and capturing visitor inquiries.

### Primary Roles & Actors
- **Content & Editorial Administrator**
- **Registered Author / Contributor**
- **Community Moderator**
- **Signed-In Reader / Community Member**
- **Anonymous Website Visitor**

### Key Functional Capabilities
- Content Performance Dashboard displaying QR Code & Copy Link launcher, KPI cards (Total Blogs, Total Articles, Total Questions, Total Authors), Highest Liked Blogs & Articles table, and Top Community Questions tracker
- Theme Setup & Multi-Page Website Customizer configuring Brand identity, rotating Homepage Hero Banners, Home/Blog/Article/Questions section copy, About Us (Story Timeline, Team, Mission & Vision, Values), Contact Us Google Map, Social Links, and Custom Pages
- Three-Axis Content Taxonomy under System Setup managing Is Active toggles for Topics (Popular Topics sidebar), Categories (filter dropdown), and Content Types
- Two-Step Blog & Article Authoring (Basic Details + SEO Meta Details) distinguishing Blog vs. Article formats, tags, social links, Draft/Published Post Status, Approval Status workflow, and Show on Display switches
- Interactive Community Q&A Hub & Author Directory enabling inline Show on Display curation, active-only author attribution cards, threaded user answers, likes, replies, and bookmarks
- Built-In Reader Authentication & Audience Capture providing Sign In/Sign Up, Forgot Password email recovery, user profile authoring dashboards, plus view-only Manage Contact Us and site-wide Manage Subscribers registries

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in Theme Setup to configure website branding, rotating hero banners, page descriptions, About Us story/team/values, Contact Us details, social links, and custom pages, followed by System Setup to activate Topics, Categories, and Content Types and onboarding active writers in Manage Authors. Editorial workflows operate in Manage Blogs & Articles through a two-step Basic Details and SEO Meta Details builder (choosing Blog or Article, Topic, Category, Content Type, tags, image/video, Post Status, and Approval Status) and in Manage Questions for curated Q&A discussions. On the live portal, anonymous visitors browse topic/category filters, read Q&A threads, submit Contact Us messages (captured in Manage Contact Us), or subscribe to the Stay in Touch newsletter (captured in Manage Subscribers), while authenticated members sign in via the built-in Authentication System to publish posts, post threaded answers, like, and bookmark content—all monitored via the Dashboard and backend User tracking.

```mermaid
flowchart TD
  A["Configure Theme Setup, Taxonomies & Active Authors"] --> B["Author Blog/Article (Basic + SEO Meta Steps)"]
  B --> C{"Approval & Display Review"}
  C -->|"Approved & Published"| D["Publish Live to Branded Content Portal"]
  C -->|"Draft / Rejected"| E["Return to Editorial Queue"]
  D --> F["Visitors Browse, Subscribe & Submit Contact Forms"]
  D --> G["Signed-In Users Post Q&A Answers, Likes & Saves"]
  G --> H["Track Top Likes/Views & Moderate via Dashboard"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Author Visibility Filtering | Admin toggles Is Active on Topics, Categories, Content Types, or Authors in System Setup / Manage Authors | Evaluates active status flags when hydrating public sidebar widgets, filter dropdowns, and post attribution cards | Displays only active topics in the Popular Topics sidebar, active categories/content types in filter menus, and active authors on published post cards |
| Two-Step Editorial Publishing & Curation | Editor completes Basic Details and Meta Details for a Blog/Article, sets Post Status/Approval Status, or toggles Show on Display | Saves rich text, tags, SEO meta tags, social links, and approval/display visibility states | Publishes approved posts to the live Blog or Article listings and highlights Show on Display items in featured/popular portal slots |
| Authenticated Reader Engagement | Registered user signs in (or completes Forgot Password reset) and submits a Question, threaded Answer reply, Like, or Save | Authenticates session credentials, stores threaded reply hierarchy or engagement counter increment, and logs activity against the backend User profile | Updates real-time Likes and Views counters on the post/question and refreshes Dashboard Highest Liked Blogs & Articles rankings |
| Lead & Newsletter Audience Capture | Visitor submits the Contact Us form or enters an email in the site-wide Stay in Touch newsletter bar | Validates contact payload or email address and inserts a read-only audit row into backend tables | Displays incoming records in view-only Manage Contact Us (View/Delete) and Manage Subscribers (Email, Subscribed At, Delete) lists |
| Multi-Facet Content Filtering | Administrator applies Topic, Category, Status, or Approval Status filters and clicks Apply or Clear | Executes compound query predicates across content records | Narrows Blogs & Articles, Questions, or Authors lists accurately with instant reset via Clear |


### Documented State Transitions
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- status from the dropdown, then click Apply to filter the data or Clear to reset it

---

## 5. Changelog & Version History

- **Published:** 26 September 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Blog & Article Updated |
| `v6.8` | October 9th 2025 | Added | Add-on : Blog & Article Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Scheduled Publishing, Revision History & Newsletter Campaign Dispatch**
   Posts currently support only immediate Draft/Published toggles and Manage Subscribers merely lists emails without an outbound mailer. Add scheduled future publish timestamps, editorial version diffs, and automated weekly digest broadcasts to active Subscribers when new Featured Articles go live.

2. **[Security & Compliance] Rich-Text XSS Sanitization, Q&A Spam Moderation & Double Opt-In**
   Because logged-in community users can author content, answers, and threaded comments directly on the public portal, enforce strict HTML sanitization against stored XSS, add Akismet/rate-limit spam queues for user-submitted Q&A replies, and implement GDPR-compliant double opt-in with one-click unsubscribe links for Manage Subscribers.

3. **[Architecture & API] Dynamic XML Sitemap, OpenGraph Cards & Full-Text Search Index**
   Step 2 collects SEO Meta Title/Keywords/Description per post and question, but lacks automated sitemap.xml, RSS feeds, and JSON-LD Article/QAPage schema markup. Auto-emit structured SEO markup and expose a fast full-text search API across posts and threaded answers.

4. **[UX & UI] Accepted-Answer Pinning & Inline Editorial Approval Notes**
   In the Q&A hub, allow question authors or moderators to mark one community answer as Accepted/Verified and pin it to the top of the thread; in Manage Blogs & Articles, add a reviewer feedback comment field when rejecting a contributor's draft.

5. **[Master HRMS Integration] Internal Employee Knowledge Base & Subject-Matter Expert (SME) Attribution**
   Support an optional Private/Internal visibility toggle turning Blog & Article + Q&A into a company intranet wiki inside Master HRMS, auto-syncing employee designations/departments as verified Authors and awarding L&D contribution recognition for answered internal questions.
