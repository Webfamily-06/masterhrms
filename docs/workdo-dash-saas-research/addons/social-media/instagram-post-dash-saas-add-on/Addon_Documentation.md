# Instagram Post — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/instagram-post-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Instagram Post – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Instagram Post integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/instagram-post-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InstagramPost |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 380 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins inside Settings -> Instagram Post Settings where the administrator enters three Meta credentials: Instagram Client ID, Facebook Client ID, and Instagram Access Token (reflecting Instagram Graph API's dependency on a linked Facebook Page). Once saved, content creators open the Instagram Post add-on from the sidebar to compose or update posts in two documented ways—starting with link-based media plus caption, alongside direct media upload—and either publish immediately or activate the Post Time button to schedule release for a later date/time. After publication via Instagram's two-step Graph API container-and-publish flow, marketers monitor the live post inside the portal, read user comments, and reply directly to followers without opening the Instagram app.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save IG Client ID FB Client ID and Token in Settings"] --> B["Navigate to Instagram Post in Sidebar"]
  B --> C["Select Media Input Mode Link or Upload"]
  C --> D["Enter Caption and Media Asset Details"]
  D --> E{"Enable Post Time Scheduling"}
  E -->|"No"| F["Create IG Media Container and Publish Live"]
  E -->|"Yes"| G["Queue Scheduled Publication Job"]
  F --> H["View Post Comments and Reply Inside Portal"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Instagram Post Settings Configuration | Admin inputs Instagram Client ID, Facebook Client ID, and Instagram Access Token in Instagram Post Settings and saves | Stores the three Meta Graph identifiers required to address the linked Instagram Business account | Confirms saved configuration and enables publishing actions in the Instagram Post sidebar workspace |
| Link-Based or Media Post Creation | Creator enters a caption, provides a media URL link (or uploads an asset), and submits with Post Time disabled | Calls Instagram Graph API to create a media container (/{ig-user-id}/media) and publishes it (/{ig-user-id}/media_publish) | Publishes the post live to the Instagram feed and lists it in the portal's post activity dashboard |
| Scheduled Post Queuing | Creator toggles the Post Time scheduling button ON, selects a target timestamp, and saves the post | Persists the post payload in a scheduled queue until the configured cron/scheduler window executes the Graph API publish call | Displays the post with a Scheduled status in Dash SaaS pending automated publication |
| In-Portal Comment Moderation | Community manager opens comments on a published Instagram post and submits a reply | Retrieves comments via /{media-id}/comments and dispatches a POST to /{comment-id}/replies using the Instagram Access Token | Renders the reply immediately inside Dash SaaS and posts it publicly under the Instagram comment thread |
| Media Specification or Container Failure | User submits an incompatible image aspect ratio, inaccessible external media URL, or non-JPEG format rejected by Meta's container ingestion | Instagram Graph API returns container creation error (e.g., 9004 / 2207026 media fetch failed); system catches error | Publish fails and requires the user to supply a publicly reachable JPEG/MP4 compliant with Instagram aspect ratio constraints |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Instagram Post Integration in Dash SaaS offers businesses a powerful tool to manage, schedule, and analyze their Instagram content directly from the platform. This integration simplifies the process of creating and publishing posts, allowing users to seamlessly connect with their audience on Instagram without leaving the interface. With features that enable advanced scheduling, real-time engagement monitoring, and performance analytics, users can streamline their social media strategy and enhance their Instagram presence. This detailed documentation provides comprehensive instructions on setting up and using the Instagram Post Integration, ensuring a smooth and efficient experience for businesses looking to optimize their Instagram content management and engagement efforts.

### How to Install the Add-On?

To Set Up the Instagram Post Add-On you can follow this link: Setup Add-On.

### How to Use the Instagram Post Add-On?

- After activating the Add-On, go to the Settings page of Dash SaaS and find an Instagram Post Settings.
- Add the required credentials like Instagram Client ID, Facebook Client ID, and Instagram Access Token.
- Once you do that go to the sidebar and find the Instagram Post Add-On.
- Here you can update the post in two ways. The first way is through a link. Add the caption, link of the post, and at last there is a button for post time, if you enable that button the post will be updated at the same time, and if you disable this button you can schedule the post by selecting date, time, and default timezone. Once you do this, the post will be updated or scheduled accordingly.
- The second way is posting through images. Just add the caption, choose the image from the file, and then select the time, or post it immediately if you want.
- The posts you add through the portal, it will be directly updated on Instagram , and the posts of the instagram will also be visible in the portal.
- Once you create the posts, you can also manage them with the help of Manage Post Section. Here you can see all your instagram posts, view them whenever you want. If you click on the view button, you can view the image and the caption. You can also reply to the comments, and add new comments from here.
- To Generate the API Credentials follow this link: https://workdo.io/documents/how-to-generate-token-of-meta/

- **UI Screenshot:** `instagram-post-dash1.webp` — Instagram Post Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash1.webp))

- **UI Screenshot:** `instagram-post-dash2.webp` — Instagram Post Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash2.webp))

- **UI Screenshot:** `instagram-post-dash3.webp` — Instagram Post Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash3.webp))

- **UI Screenshot:** `instagram-post-dash4.webp` — Instagram Post Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 6 product visuals and 4 documentation screenshots, the UI closely mirrors the Facebook Post layout: a concise Settings panel holding three credential inputs (Instagram Client ID, Facebook Client ID, Instagram Access Token) paired with a sidebar Instagram Post workspace featuring a clean post composer (caption field, media link/upload selector, Post Time switch), a published/scheduled post grid or table, and an inline comment-viewing and reply drawer. Multi-image Carousels, Reels cover selectors, hashtag libraries, and Instagram visual grid previews are not shown.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to Use the Instagram Post Add-On? | `instagram-post-dash1.webp` | Instagram Post Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash1.webp) |
| 2 | How to Use the Instagram Post Add-On? | `instagram-post-dash2.webp` | Instagram Post Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash2.webp) |
| 3 | How to Use the Instagram Post Add-On? | `instagram-post-dash3.webp` | Instagram Post Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash3.webp) |
| 4 | How to Use the Instagram Post Add-On? | `instagram-post-dash4.webp` | Instagram Post Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instagram-post-dash/instagram-post-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : Instagram Post Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Aspect-Ratio Cropper, Instagram 3x3 Feed Grid Preview & Reels/Carousel Support

Because Instagram strictly rejects invalid aspect ratios (outside 4:5 to 1.91:1) and non-JPEG images, embed an automatic client-side image cropper/converter, support multi-slide Carousels and Reels with custom cover frames, and render a visual 3x3 Instagram profile grid preview before publishing.

### 6.2 [Architecture & API] Asynchronous Media Container Status Polling & Public CDN Staging

Instagram's Graph API requires uploaded images/videos to be fetched from a publicly accessible HTTPS URL and requires polling container status_code (IN_PROGRESS -> FINISHED) for videos/Reels; add automated S3/R2 signed-URL staging and background container polling with clear failure diagnostics.

### 6.3 [Workflow & Automation] Cross-Posting Sync with Facebook Post & First-Comment Hashtag Automation

Allow marketers to author once and cross-schedule tailored variants to both Instagram Post and Facebook Post simultaneously, plus an automated First Comment field for clean hashtag groups and saved caption templates.

### 6.4 [Security & Compliance] OAuth Account Discovery & Comment Hide/Moderation Controls

Replace error-prone manual entry of three separate Meta IDs/tokens with guided Meta OAuth discovery that auto-resolves the paired Facebook Page and Instagram Business Account ID, and add comment Hide/Delete moderation actions with audit logs for brand safety.

### 6.5 [Master HRMS Integration] Employee Advocacy & Employer-Brand Culture Feed

Integrate Instagram Post with Master HRMS Events, Awards, and Careers so HR marketing teams can turn approved internal company events, diversity spotlights, and open roles into visual Instagram carousels and Reels with built-in employee photo-consent verification.
