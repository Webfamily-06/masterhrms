# Facebook Post — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Facebook Post |
| **Full Marketplace Title** | Facebook Post – Dash SaaS Add-On |
| **SEO Positioning Headline** | Facebook Post Scheduling Integration for Page Publishing |
| **Slug / Product ID** | `facebook-post-dash-saas-add-on` (WP ID: `21223`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #145 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 27 sales · 4.5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 March 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/facebook-post-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/facebook-post-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FacebookPost |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 530 Words |

---

## 2. Core Add-On Function

The Facebook Post Add-On transforms WorkDo Dash SaaS into a centralized Facebook Page publishing and community-engagement studio powered by the Meta Graph API. Marketers and operations teams can compose text/link feed updates, image posts (via external link or direct file upload), and video posts, publish immediately or schedule future release times, and monitor, reply to, or delete live comments without leaving the ERP portal. Updated through v7.5 (27 sales), it consolidates outbound Facebook Page marketing alongside internal business workflows.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Social Media Manager**
- **Content Creator / Digital Marketer**
- **Community Engagement Moderator**

### Key Functional Capabilities
- Meta Graph API Facebook Page authentication configured in System Settings via Facebook Client ID and Facebook Access Token
- Three distinct post creation workflows: Feed posts (message + URL link), Image posts (via remote image URL or local file upload), and Video posts with captions
- Dual publishing cadence controlled by an inline Post Time toggle supporting instant publication or scheduled future publishing
- In-portal post lifecycle management allowing teams to view published post details, inspect audience engagement, and delete posts directly from Dash SaaS
- Bidirectional comment moderation enabling staff to view incoming Facebook user comments and post replies without switching to Meta Business Suite

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Setup begins in Settings -> System Settings -> Facebook Post where the administrator enters the Facebook Client ID and Facebook Access Token obtained from a Meta App linked to the target Facebook Page. From the dedicated Facebook Post sidebar module, marketers create content using one of three composer modes: Feed (message + link), Image (either URL link or uploaded file + caption), or Video (video upload + caption), and optionally enable the Post Time toggle to pick a scheduled publish timestamp instead of posting immediately. Submitting invokes Meta's Page Graph API to publish or schedule the content; once live, the post appears in the Facebook Post management view where staff inspect engagement details, read user comments, post direct replies, or delete outdated posts.

```mermaid
flowchart TD
  A["Save Facebook Client ID and Token in Settings"] --> B["Open Facebook Post Module in Sidebar"]
  B --> C["Choose Mode Feed Image or Video"]
  C --> D["Add Caption Media URL or File Upload"]
  D --> E{"Enable Scheduled Post Time"}
  E -->|"No"| F["Publish Immediately via Meta Graph API"]
  E -->|"Yes"| G["Queue Scheduled Publish Timestamp on Page"]
  F --> H["Monitor Post Details Reply to Comments or Delete"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Facebook API Credential Binding | Admin inputs Facebook Client ID and Facebook Access Token under System Settings -> Facebook Post and saves | Persists Meta Graph credentials for the workspace to authorize Page publishing and comment retrieval calls | Confirms credential storage and activates API operations inside the Facebook Post sidebar module |
| Multi-Format Post Creation | Marketer selects Feed, Image (Link or File), or Video mode, fills caption/media fields, and submits | Validates media source and invokes the corresponding Facebook Page Graph API endpoint (/feed, /photos, or /videos) with immediate or scheduled publish parameters | Creates or schedules the Facebook post and appends it to the portal's managed posts list |
| Scheduled Publishing Toggle | User toggles the Post Time switch ON while composing a post and chooses a future date/time | Sets published=false and passes scheduled_publish_time (or schedules local cron dispatch) to Meta's API | Marks the post as scheduled rather than immediately visible on the live Facebook Page |
| Live Comment Inspection & Reply | Community manager opens a live post's comment view, types a reply to a user comment, and submits | Fetches comment threads from Graph API and posts a reply edge against the specific comment ID as the connected Page | Appends the Page reply inline inside Dash SaaS and publishes it immediately on the Facebook post |
| Post Deletion | User clicks Delete on a managed Facebook post record | Sends an HTTP DELETE request to the Graph API post object ID and removes the local reference | Removes the post from both the Facebook Page and the Dash SaaS post listing |


---

## 5. Changelog & Version History

- **Published:** 18 March 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.5` | May 13th 2026 | Updated | Add-on : Facebook Post Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Facebook Post Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Editorial Approval Pipeline & Visual Content Calendar**
   Introduce Draft -> Pending Brand Approval -> Scheduled -> Published states with a monthly drag-and-drop social calendar so junior marketers can draft campaigns while managers approve posts before Graph API dispatch.

2. **[Architecture & API] OAuth Page Picker, Long-Lived Token Auto-Refresh & Carousel Support**
   Replace manual Access Token pasting with Facebook Login OAuth that lists all managed Pages (supporting multi-brand workspaces), auto-exchanges short-lived tokens for non-expiring Page tokens, and supports multi-photo carousel and Reels publishing.

3. **[UX & UI] Live Facebook Feed Preview & Comment Sentiment/Unreplied Filter**
   Embed a pixel-accurate mobile/desktop Facebook post preview inside the composer (flagging oversized image aspect ratios or 10-minute minimum Meta scheduling windows) and add an Unreplied Comments badge filter so moderators never miss customer questions.

4. **[Security & Compliance] Scoped Publish Permissions & Audit Trail for Deleted Posts**
   Enforce granular RBAC separating Draft Creators, Publishers, and Moderators, and maintain an immutable audit log recording which user published, replied to, or deleted public company Facebook posts.

5. **[Master HRMS Integration] Automated Employer Branding & Job Vacancy Auto-Publishing**
   Connect Facebook Post with Master HRMS Recruitment and Employee Recognition modules so newly published job openings (with branded vacancy cards and apply links) or approved company culture milestones/awards can be one-click scheduled to the company's Facebook Page.
