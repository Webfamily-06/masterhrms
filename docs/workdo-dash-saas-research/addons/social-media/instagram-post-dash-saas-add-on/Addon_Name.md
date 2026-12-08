# Instagram Post — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Instagram Post |
| **Full Marketplace Title** | Instagram Post – Dash SaaS Add-On |
| **SEO Positioning Headline** | Instagram Post Scheduling Integration for Content Teams |
| **Slug / Product ID** | `instagram-post-dash-saas-add-on` (WP ID: `21222`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #158 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 24 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/instagram-post-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/instagram-post-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InstagramPost |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 380 Words |

---

## 2. Core Add-On Function

The Instagram Post Add-On equips marketing teams inside WorkDo Dash SaaS with direct Instagram Graph API publishing, scheduling, and comment-engagement capabilities from a single portal. By linking an Instagram Professional account through its Instagram Client ID, Facebook Client ID, and Instagram Access Token, content creators can publish or schedule posts via media link or direct upload with captions and respond to audience comments without leaving Dash SaaS. Released in v6.1 (24 sales), it complements Facebook Post to standardize social publishing workflows inside the ERP.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Social Media Manager**
- **Brand Content Creator**
- **Community Moderator**

### Key Functional Capabilities
- Instagram Graph API credential configuration inside Settings -> Instagram Post Settings requiring Instagram Client ID, Facebook Client ID, and Instagram Access Token
- Dedicated Instagram Post sidebar module supporting two content publishing modes (including external media URL link-based publishing alongside file-based posting) with custom captions
- Flexible instant vs scheduled publishing controlled via a Post Time toggle button inside the post composer
- In-portal audience engagement allowing teams to view incoming Instagram post comments and publish replies directly from Dash SaaS
- Centralized activity tracking of created, scheduled, and published Instagram posts eliminating constant switching to the mobile Instagram app

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Setup begins inside Settings -> Instagram Post Settings where the administrator enters three Meta credentials: Instagram Client ID, Facebook Client ID, and Instagram Access Token (reflecting Instagram Graph API's dependency on a linked Facebook Page). Once saved, content creators open the Instagram Post add-on from the sidebar to compose or update posts in two documented ways—starting with link-based media plus caption, alongside direct media upload—and either publish immediately or activate the Post Time button to schedule release for a later date/time. After publication via Instagram's two-step Graph API container-and-publish flow, marketers monitor the live post inside the portal, read user comments, and reply directly to followers without opening the Instagram app.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Instagram Post Settings Configuration | Admin inputs Instagram Client ID, Facebook Client ID, and Instagram Access Token in Instagram Post Settings and saves | Stores the three Meta Graph identifiers required to address the linked Instagram Business account | Confirms saved configuration and enables publishing actions in the Instagram Post sidebar workspace |
| Link-Based or Media Post Creation | Creator enters a caption, provides a media URL link (or uploads an asset), and submits with Post Time disabled | Calls Instagram Graph API to create a media container (/{ig-user-id}/media) and publishes it (/{ig-user-id}/media_publish) | Publishes the post live to the Instagram feed and lists it in the portal's post activity dashboard |
| Scheduled Post Queuing | Creator toggles the Post Time scheduling button ON, selects a target timestamp, and saves the post | Persists the post payload in a scheduled queue until the configured cron/scheduler window executes the Graph API publish call | Displays the post with a Scheduled status in Dash SaaS pending automated publication |
| In-Portal Comment Moderation | Community manager opens comments on a published Instagram post and submits a reply | Retrieves comments via /{media-id}/comments and dispatches a POST to /{comment-id}/replies using the Instagram Access Token | Renders the reply immediately inside Dash SaaS and posts it publicly under the Instagram comment thread |
| Media Specification or Container Failure | User submits an incompatible image aspect ratio, inaccessible external media URL, or non-JPEG format rejected by Meta's container ingestion | Instagram Graph API returns container creation error (e.g., 9004 / 2207026 media fetch failed); system catches error | Publish fails and requires the user to supply a publicly reachable JPEG/MP4 compliant with Instagram aspect ratio constraints |


---

## 5. Changelog & Version History

- **Published:** 18 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.1` | March 21st 2025 | Added | Add-on : Instagram Post Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Aspect-Ratio Cropper, Instagram 3x3 Feed Grid Preview & Reels/Carousel Support**
   Because Instagram strictly rejects invalid aspect ratios (outside 4:5 to 1.91:1) and non-JPEG images, embed an automatic client-side image cropper/converter, support multi-slide Carousels and Reels with custom cover frames, and render a visual 3x3 Instagram profile grid preview before publishing.

2. **[Architecture & API] Asynchronous Media Container Status Polling & Public CDN Staging**
   Instagram's Graph API requires uploaded images/videos to be fetched from a publicly accessible HTTPS URL and requires polling container status_code (IN_PROGRESS -> FINISHED) for videos/Reels; add automated S3/R2 signed-URL staging and background container polling with clear failure diagnostics.

3. **[Workflow & Automation] Cross-Posting Sync with Facebook Post & First-Comment Hashtag Automation**
   Allow marketers to author once and cross-schedule tailored variants to both Instagram Post and Facebook Post simultaneously, plus an automated First Comment field for clean hashtag groups and saved caption templates.

4. **[Security & Compliance] OAuth Account Discovery & Comment Hide/Moderation Controls**
   Replace error-prone manual entry of three separate Meta IDs/tokens with guided Meta OAuth discovery that auto-resolves the paired Facebook Page and Instagram Business Account ID, and add comment Hide/Delete moderation actions with audit logs for brand safety.

5. **[Master HRMS Integration] Employee Advocacy & Employer-Brand Culture Feed**
   Integrate Instagram Post with Master HRMS Events, Awards, and Careers so HR marketing teams can turn approved internal company events, diversity spotlights, and open roles into visual Instagram carousels and Reels with built-in employee photo-consent verification.
