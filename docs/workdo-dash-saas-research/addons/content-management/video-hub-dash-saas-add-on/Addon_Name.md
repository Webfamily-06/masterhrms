# Video Hub — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Video Hub |
| **Full Marketplace Title** | Video Hub – Dash SaaS Add-On |
| **SEO Positioning Headline** | Video Library Management Software for Business Content |
| **Slug / Product ID** | `video-hub-dash-saas-add-on` (WP ID: `4568`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #62 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 86 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 16 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/video-hub-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/video-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VideoHub |
| **Captured Media Assets** | 5 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 445 Words |

---

## 2. Core Add-On Function

Video Hub provides an internal video library and contextual micro-learning center inside WorkDo Dash SaaS, enabling teams to upload video files (with custom thumbnails) or link external videos and bind them directly to specific enabled modules and sub-items. By injecting a context-sensitive 'View Video' button inside linked add-ons (such as Product & Service, CRM, Projects, Business Process Mapping, Portfolio, and vCard), it delivers just-in-time walkthroughs, SOP tutorials, and product demos right where employees work. Dual Grid/List browsing and threaded viewer comments encourage interactive team learning.

### Primary Roles & Actors
- **HR Training & Onboarding Specialist**
- **Product / Operations Manager**
- **Project Lead & Content Creator**
- **Company Employees & Video Viewers**

### Key Functional Capabilities
- Flexible video publishing supporting local video file uploads with custom Thumbnail Images as well as linked video entries
- Two-level dynamic Module & Sub-Item linking: selecting an enabled Add-On dynamically populates a second dropdown of relevant sub-categories or records (e.g., Item Types, Projects, Portfolio entries)
- Contextual cross-module 'View Video' injection automatically surfacing linked videos inside the target module's screen (such as Portfolio, Projects, CRM, Product & Service, Business Process Mapping, vCard)
- Dual Grid View (thumbnail cards) and List View (searchable, sortable table showing video titles, associated Add-Ons, and descriptions)
- Interactive Video Detail workspace displaying full thumbnail/video playback, structured description, and a threaded Comments section for Q&A engagement

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Content creators open Manage Video Hub and click Create, entering the Video Title, choosing an enabled Add-On from the module dropdown—which dynamically loads a dependent sub-dropdown of matching sub-items (e.g., specific Projects, Item Types, or Portfolio items)—and uploading a Thumbnail Image alongside the Video file (or video link) and description. Once published, videos are browsable in Video Hub using Grid View or searchable/sortable List View, and automatically appear inside the linked ERP module via a contextual 'View Video' button on that item. Clicking any video opens the Video Detail screen where viewers stream the video, read context notes, and collaborate via the integrated comments thread.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dynamic Sub-Item Dropdown Resolution | User selects an enabled Add-On (e.g., Project, Item, Portfolio) in the Create Video form | Fires an AJAX lookup querying active sub-records/categories belonging to the selected Add-On | Dynamically renders and populates the dependent sub-dropdown with accurate module sub-items |
| Video & Thumbnail Upload | User uploads Thumbnail Image and Video file (or enters video URL) and submits Create | Validates media MIME types/sizes, stores thumbnail and video assets, and binds foreign module + sub-item keys | Adds the video to Grid and List views with its associated Add-On badge and makes it available inside the linked module |
| Contextual Module Playback Injection | Staff member views a record in a linked module (e.g., a Portfolio or Project item) | Checks Video Hub associations matching the current module and sub-item ID | Displays a 'View Video' button directly on that module record for immediate context-specific video playback |
| Video Detail & Comment Interaction | Viewer clicks a video card/row to open Detail view and posts a comment | Loads video player stream and existing thread, then persists the new user-attributed comment | Renders playback controls, full description, and appends the live comment to the discussion thread |


---

## 5. Changelog & Version History

- **Published:** 16 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Video Hub Add-on : Video Hub Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Video Hub Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Video Hub Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Adaptive HLS Video Transcoding, CDN Streaming & Upload Chunking**
   Replace raw direct-to-server MP4 uploads (which hit PHP post_max_size limits and buffer poorly on mobile) with resumable chunked uploads to cloud object storage (S3/R2/Cloudflare Stream) and automatic HLS adaptive bitrate transcoding.

2. **[Master HRMS Integration] Mandatory LMS Compliance Completion Tracking & Onboarding Playlists**
   Track per-employee video watch progress (percentage watched, completion timestamp) and allow Master HRMS Onboarding and Compliance teams to assign required video playlists (e.g., POSH, Safety, IT Security) with quiz gates.

3. **[UX & UI] AI Auto-Captions, Searchable Transcripts & Timestamped Chapters**
   Auto-generate WebVTT closed captions (for accessibility and multilingual workforces), searchable full-text transcripts, and clickable timestamp comments (e.g., '@02:15 Payroll step') inside the Comments thread.

4. **[Security & Compliance] Role-Scoped Video Access Control & Signed Expiring Stream URLs**
   Ensure uploaded training and internal SOP videos are never stored under open public URLs; enforce module/role ACL checks via signed expiring stream tokens and optional playback watermarks.
