# Video Hub — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/video-hub-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Video Hub – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to organize, manage, and share videos in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/video-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VideoHub |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 445 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, View |

---

## 2. End-to-End Functional Flow Explanation

Content creators open Manage Video Hub and click Create, entering the Video Title, choosing an enabled Add-On from the module dropdown—which dynamically loads a dependent sub-dropdown of matching sub-items (e.g., specific Projects, Item Types, or Portfolio items)—and uploading a Thumbnail Image alongside the Video file (or video link) and description. Once published, videos are browsable in Video Hub using Grid View or searchable/sortable List View, and automatically appear inside the linked ERP module via a contextual 'View Video' button on that item. Clicking any video opens the Video Detail screen where viewers stream the video, read context notes, and collaborate via the integrated comments thread.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Click Create in Manage Video Hub & Enter Video Title"] --> B["Select Enabled ERP Add-On from Dynamic Module Dropdown"]
  B --> C["Select Associated Sub-Item from Dependent Sub-Dropdown"]
  C --> D["Upload Thumbnail Image & Video File or Link"]
  D --> E["Publish to Dual Grid View & Searchable List View Library"]
  E --> F["Auto-Inject Contextual View Video Button in Linked Module"]
  F --> G["Viewer Launches Video Detail Page & Streams Content"]
  G --> H["Post & Review Interactive Discussion Comments"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dynamic Sub-Item Dropdown Resolution | User selects an enabled Add-On (e.g., Project, Item, Portfolio) in the Create Video form | Fires an AJAX lookup querying active sub-records/categories belonging to the selected Add-On | Dynamically renders and populates the dependent sub-dropdown with accurate module sub-items |
| Video & Thumbnail Upload | User uploads Thumbnail Image and Video file (or enters video URL) and submits Create | Validates media MIME types/sizes, stores thumbnail and video assets, and binds foreign module + sub-item keys | Adds the video to Grid and List views with its associated Add-On badge and makes it available inside the linked module |
| Contextual Module Playback Injection | Staff member views a record in a linked module (e.g., a Portfolio or Project item) | Checks Video Hub associations matching the current module and sub-item ID | Displays a 'View Video' button directly on that module record for immediate context-specific video playback |
| Video Detail & Comment Interaction | Viewer clicks a video card/row to open Detail view and posts a comment | Loads video player stream and existing thread, then persists the new user-attributed comment | Renders playback controls, full description, and appends the live comment to the discussion thread |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Video Hub is a powerful tool designed to help users upload, organize, and manage videos linked to different enabled Add-Ons within the system. It offers flexible options to add videos either by uploading the video file along with a thumbnail image or by providing a custom video link with a thumbnail. Users can easily filter videos by Add-Ons and related sub-items, view detailed video information, and interact through comments. The platform supports managing video details including titles, descriptions, and thumbnails, making video management simple and efficient.

### How To Install the Add-On?

To Set Up the Video Hub Add-On, you can follow this link: Setup Add-On.

### How to Use the Video Hub Add-On?


#### Manage Video Hub

- Click the “Create” button to add a new video, and enter the Title of the video.
- Select an Add-On from the dropdown that shows only enabled Add-Ons.
- After selecting an Add-On, a sub-dropdown appears with relevant sub-items.
- In the Upload Video section, upload a Thumbnail Image and the Video file.
- In the Custom Video Link section, upload a Thumbnail Image and enter a Custom Video Link. No video file can be uploaded here.
- Enter the Description of the video.

- **UI Screenshot:** `video-hub-dash1.webp` — video-hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash1.webp))

- The list page displays a table of the video’s Thumbnail, Title, Module, Upload Date, and Action columns. Use the search bar to find a specific video, and toggle between list view and grid view using the icons.
- Click the Filters button to filter by Module first, which then reveals the Sub Module dropdown, followed by the Parts dropdown once a Sub Module is selected. Click Apply to filter or Clear to reset.
- In the Action column, you can use the view option to preview the video, the edit option to update its details, or the delete option to permanently remove it from the system.
- When you click the view option opens the Video Details page, which displays the video player along with the title, module, upload date, and description.
- On the right, the Comments section shows the total comment count, an input box to add a new comment with an option to attach a file, and a list of existing comments with reply and view-replies options for each.

- **UI Screenshot:** `video-hub-dash2.webp` — video-hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash2.webp))

- **UI Screenshot:** `video-hub-dash3.webp` — video-hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash3.webp))

- **UI Screenshot:** `video-hub-dash4.webp` — video-hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash4.webp))

#### Module Linking Usage

- The module dropdown in the Create form links each video to a specific enabled Add-On.
- This connection helps the system show related videos within that Add-On’s section.
- For example, if a video is linked to the Portfolio module, the View Video button will appear in the Portfolio section for that specific item.
- This allows context-specific video references, making video access relevant to where it’s needed.
- Videos are organized based on these selections and can be browsed or filtered accordingly.

- **UI Screenshot:** `video-hub-dash5.webp` — video-hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 5 documentation screenshots (updated through v8.3 for responsive UI and RTL), the interface features a Grid/List toggleable gallery displaying video thumbnail cards and a sortable table (Title, Associated Add-On, Description, Actions), a two-stage dynamic module/sub-item Create modal with image/video dropzones, and a dedicated Detail view pairing the video player with a comments feed.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Video Hub | `video-hub-dash1.webp` | video-hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash1.webp) |
| 2 | Manage Video Hub | `video-hub-dash2.webp` | video-hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash2.webp) |
| 3 | Manage Video Hub | `video-hub-dash3.webp` | video-hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash3.webp) |
| 4 | Manage Video Hub | `video-hub-dash4.webp` | video-hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash4.webp) |
| 5 | Module Linking Usage | `video-hub-dash5.webp` | video-hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/video-hub-dash/video-hub-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 16 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Video Hub Add-on : Video Hub Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Video Hub Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Video Hub Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Adaptive HLS Video Transcoding, CDN Streaming & Upload Chunking

Replace raw direct-to-server MP4 uploads (which hit PHP post_max_size limits and buffer poorly on mobile) with resumable chunked uploads to cloud object storage (S3/R2/Cloudflare Stream) and automatic HLS adaptive bitrate transcoding.

### 6.2 [Master HRMS Integration] Mandatory LMS Compliance Completion Tracking & Onboarding Playlists

Track per-employee video watch progress (percentage watched, completion timestamp) and allow Master HRMS Onboarding and Compliance teams to assign required video playlists (e.g., POSH, Safety, IT Security) with quiz gates.

### 6.3 [UX & UI] AI Auto-Captions, Searchable Transcripts & Timestamped Chapters

Auto-generate WebVTT closed captions (for accessibility and multilingual workforces), searchable full-text transcripts, and clickable timestamp comments (e.g., '@02:15 Payroll step') inside the Comments thread.

### 6.4 [Security & Compliance] Role-Scoped Video Access Control & Signed Expiring Stream URLs

Ensure uploaded training and internal SOP videos are never stored under open public URLs; enforce module/role ACL checks via signed expiring stream tokens and optional playback watermarks.
