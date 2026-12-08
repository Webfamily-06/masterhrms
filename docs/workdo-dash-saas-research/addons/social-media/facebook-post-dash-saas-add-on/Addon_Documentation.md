# Facebook Post — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/facebook-post-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Facebook Post – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Facebook Post integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/facebook-post-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FacebookPost |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 530 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings -> System Settings -> Facebook Post where the administrator enters the Facebook Client ID and Facebook Access Token obtained from a Meta App linked to the target Facebook Page. From the dedicated Facebook Post sidebar module, marketers create content using one of three composer modes: Feed (message + link), Image (either URL link or uploaded file + caption), or Video (video upload + caption), and optionally enable the Post Time toggle to pick a scheduled publish timestamp instead of posting immediately. Submitting invokes Meta's Page Graph API to publish or schedule the content; once live, the post appears in the Facebook Post management view where staff inspect engagement details, read user comments, post direct replies, or delete outdated posts.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Facebook API Credential Binding | Admin inputs Facebook Client ID and Facebook Access Token under System Settings -> Facebook Post and saves | Persists Meta Graph credentials for the workspace to authorize Page publishing and comment retrieval calls | Confirms credential storage and activates API operations inside the Facebook Post sidebar module |
| Multi-Format Post Creation | Marketer selects Feed, Image (Link or File), or Video mode, fills caption/media fields, and submits | Validates media source and invokes the corresponding Facebook Page Graph API endpoint (/feed, /photos, or /videos) with immediate or scheduled publish parameters | Creates or schedules the Facebook post and appends it to the portal's managed posts list |
| Scheduled Publishing Toggle | User toggles the Post Time switch ON while composing a post and chooses a future date/time | Sets published=false and passes scheduled_publish_time (or schedules local cron dispatch) to Meta's API | Marks the post as scheduled rather than immediately visible on the live Facebook Page |
| Live Comment Inspection & Reply | Community manager opens a live post's comment view, types a reply to a user comment, and submits | Fetches comment threads from Graph API and posts a reply edge against the specific comment ID as the connected Page | Appends the Page reply inline inside Dash SaaS and publishes it immediately on the Facebook post |
| Post Deletion | User clicks Delete on a managed Facebook post record | Sends an HTTP DELETE request to the Graph API post object ID and removes the local reference | Removes the post from both the Facebook Page and the Dash SaaS post listing |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Facebook Post Integration allows businesses to seamlessly manage and schedule their social media content directly from the Dash platform. This integration simplifies the process of creating, publishing, and tracking Facebook posts, enabling users to engage with their audience more effectively. With features designed to optimize post management, users can schedule posts in advance, monitor engagement, and gather insights on performance, all within the Dash interface. This detailed documentation provides step-by-step guidance on setting up and utilizing the Facebook Post Integration, ensuring a smooth and efficient experience for users looking to enhance their social media presence and streamline content management.

### How to Install the Add-On?

To Set Up the Facebook Post Add-On, you can follow this link: Setup Add-On

### How to use the Facebook Post Add-On?

- After activating the Add-On, go to the system settings page of Dash SaaS and find out Facebook Post.
- Add the required credentials, like Facebook Client ID and Facebook Access Token.

- **UI Screenshot:** `facebook-post-dash1.webp` — facebook post ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash1.webp))

- Once you do that, search for the Facebook Post Add-On in the Sidebar.
- Here you can create posts in three ways.
- The first option to create a post through feed, here you just have to add a message, the link of the post, and lastly, there is a button for post time. If you enable that button, the post will be updated at the same time, and if you disable this button, you can schedule the post by selecting date, time, and default timezone. Once you do this, the post will be updated or scheduled accordingly.
- Then comes the option of posting an image, here you will see two options first is for a link, and the second is for an image. If you choose the option for the link, you can add the link of the image, and if you choose the image option, you can upload the image through your files.
- At last, there is a button for the post time. If you enable this button, the post will be updated at the same time, and if you disable this button, you can schedule the post by selecting the date, time, and default timezone. Once you do this, the post will be updated or scheduled accordingly.
- Then comes the option of posting a video, where you will see two options: the first is for a link and the second is for an image. If you choose the option for the link, you can add the link to the video, and if you choose the image option, you can upload the video from your files. Here also, you can schedule or post the video immediately.

- **UI Screenshot:** `facebook-post-dash2.webp` — facebook post ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash2.webp))

- The posts you add through the portal, it will be directly updated on Facebook, and the posts of the facebook will also be visible in the portal.

- **UI Screenshot:** `facebook-post-dash3.webp` — facebook post ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash3.webp))

- Once you create the posts, you can also manage them with the help of the Manage Post Section. Here you can see all your Facebook posts, view or delete them whenever you want. If you click on the view button, you can view the image/video and the caption. You can also reply to the comments and add new comments from here.

- **UI Screenshot:** `facebook-post-dash4.webp` — facebook post ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash4.webp))

- To Generate the API Credentials follow this link: https://workdo.io/documents/how-to-generate-token-of-meta/


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 6 product images and 4 documentation screenshots, the add-on pairs a compact System Settings credential card (Client ID + Access Token) with a dedicated sidebar Facebook Post workspace. The composer cleanly segments creation into three selectable media modes (Feed, Image with Link vs File radio/tab toggle, and Video) paired with an on/off Post Time scheduling control, while the management view lists posts with action controls for viewing details, replying to comments, and deleting posts. Multi-page switching, visual content calendar grids, and approval draft workflows are not depicted.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Facebook Post Add-On? | `facebook-post-dash1.webp` | facebook post | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash1.webp) |
| 2 | How to use the Facebook Post Add-On? | `facebook-post-dash2.webp` | facebook post | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash2.webp) |
| 3 | How to use the Facebook Post Add-On? | `facebook-post-dash3.webp` | facebook post | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash3.webp) |
| 4 | How to use the Facebook Post Add-On? | `facebook-post-dash4.webp` | facebook post | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facebook-post-dash/facebook-post-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 March 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.5** (May 13th 2026) [Updated]: Add-on : Facebook Post Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Facebook Post Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Editorial Approval Pipeline & Visual Content Calendar

Introduce Draft -> Pending Brand Approval -> Scheduled -> Published states with a monthly drag-and-drop social calendar so junior marketers can draft campaigns while managers approve posts before Graph API dispatch.

### 6.2 [Architecture & API] OAuth Page Picker, Long-Lived Token Auto-Refresh & Carousel Support

Replace manual Access Token pasting with Facebook Login OAuth that lists all managed Pages (supporting multi-brand workspaces), auto-exchanges short-lived tokens for non-expiring Page tokens, and supports multi-photo carousel and Reels publishing.

### 6.3 [UX & UI] Live Facebook Feed Preview & Comment Sentiment/Unreplied Filter

Embed a pixel-accurate mobile/desktop Facebook post preview inside the composer (flagging oversized image aspect ratios or 10-minute minimum Meta scheduling windows) and add an Unreplied Comments badge filter so moderators never miss customer questions.

### 6.4 [Security & Compliance] Scoped Publish Permissions & Audit Trail for Deleted Posts

Enforce granular RBAC separating Draft Creators, Publishers, and Moderators, and maintain an immutable audit log recording which user published, replied to, or deleted public company Facebook posts.

### 6.5 [Master HRMS Integration] Automated Employer Branding & Job Vacancy Auto-Publishing

Connect Facebook Post with Master HRMS Recruitment and Employee Recognition modules so newly published job openings (with branded vacancy cards and apply links) or approved company culture milestones/awards can be one-click scheduled to the company's Facebook Page.
