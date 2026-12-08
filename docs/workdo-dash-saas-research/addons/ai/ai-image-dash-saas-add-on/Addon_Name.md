# AI Image — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | AI Image |
| **Full Marketplace Title** | AI Image – Dash SaaS Add-On |
| **SEO Positioning Headline** | AI Image Generation Software for Marketing Visuals |
| **Slug / Product ID** | `ai-image-dash-saas-add-on` (WP ID: `3496`) |
| **Primary Category** | AI (`ai`) |
| **All Categories** | AI |
| **Catalog Popularity Rank** | #74 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 67 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 July 2023 |
| **Last Updated** | 13 August 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/ai-image-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/ai-image-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIImage |
| **Captured Media Assets** | 7 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 885 Words |

---

## 2. Core Add-On Function

AI Image delivers multi-provider text-to-image generation directly inside WorkDo Dash SaaS, supporting OpenAI DALL-E 3, Flux Pro, Google Gemini, and Stability AI. It empowers marketing, HR employer-branding, LMS course-design, and project teams to produce batch visual assets (1–10 variations up to 2048x2048 Ultra HD) across rich artistic styles and manage them inside a searchable, sortable visual asset history table.

### Primary Roles & Actors
- **Company / AI Settings Administrator**
- **Marketing & Employer Brand Designer**
- **LMS Course & Recruitment Portal Creator**
- **Project Contributor**

### Key Functional Capabilities
- Dedicated AI Image Settings Configuration with master Enable toggle, multi-provider dropdown (OpenAI DALL-E 3, Flux Pro, Gemini, Stability AI), and provider-adaptive masked API key input.
- AI Image Generator studio accepting detailed text prompts, batch generation count (1–10 images per request), resolution selector (512x512 up to 2048x2048), quality levels (Standard, HD, Ultra HD), aspect ratios, and output format controls.
- Extensive Style preset selector spanning Photorealistic, Artistic, Cartoon, Oil Painting, Digital Art, Sketch, and additional creative modes.
- Comprehensive AI Image History table with thumbnail previews, full prompt/resolution/style metadata, multi-column sorting (date, prompt, resolution, style), search/filtering, modal/new-tab View, Download, and Delete actions.

### Cross-Module Ecosystem Touchpoints
`Projects`

---

## 3. High-Level Add-On Flow

Company administrators start in AI Image Settings Configuration by toggling AI Image Generation On, choosing their visual AI Provider (OpenAI DALL-E 3, Flux Pro, Gemini, or Stability AI), and saving the corresponding API key. Authorized users open the AI Image Generator studio, enter a detailed visual prompt on the left control panel, specify batch size (1–10 images), resolution (512x512 to 2048x2048), quality tier (Standard/HD/Ultra HD), aspect ratio, and artistic style, and click Generate. Returned visuals render immediately for review and automatically catalog into the AI Image History table with thumbnails and generation metadata, where teams can search, sort by prompt/style/resolution/date, inspect full-size in a modal, download for external/portal use, or delete unused assets.

```mermaid
flowchart TD
  A["Enable AI Image Toggle & Configure Provider (DALL-E 3/Flux/Gemini/Stability)"] --> B["Enter Visual Prompt in AI Image Generator Studio"]
  B --> C["Select Batch Count (1-10), Resolution, Quality, Aspect Ratio & Style"]
  C --> D["Dispatch Generation Request to Configured Image API"]
  D --> E["Store Generated Visuals & Generation Metadata"]
  E --> F["Browse, Search & Sort AI Image History Table"]
  F --> G["Inspect via Modal Preview, Download Asset or Delete"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Image Provider Activation | Admin switches Enable AI Image Generation On, picks a provider (DALL-E 3, Flux Pro, Gemini, or Stability AI), enters API key, and saves. | Dynamically adapts credential validation to the chosen vendor schema and enables tenant image-generation routes. | AI Image Generator unlocks for workspace users; toggling Off disables generation while preserving existing history. |
| Batch Visual Synthesis | User submits a prompt with batch count (1–10), resolution (e.g., 1024x1024 or 2048x2048), quality tier, and style (e.g., Photorealistic or Digital Art). | Validates provider-supported resolution/batch constraints, invokes image generation API asynchronously, persists rendered image assets and metadata (prompt, style, resolution, timestamp). | Displays generated image variations for immediate selection and adds corresponding rows to AI Image History. |
| Asset Library Sorting & Inspection | User searches AI Image History, sorts by resolution/style/date, and clicks View or Download in the Action column. | Executes sorted query over generated asset metadata and resolves full-resolution media stream or attachment headers. | Table reorders cleanly with thumbnails; View opens full-size modal/tab inspection and Download saves the asset locally. |
| Asset Deletion | User clicks Delete on an unwanted generated image in AI Image History. | Deletes history metadata row and purges associated stored image file from disk/object storage. | Row disappears immediately from the library and frees workspace storage quota. |


---

## 5. Changelog & Version History

- **Published:** 25 July 2023 | **Last Updated:** 13 August 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in AI Image Add-on : AI Image Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Direct One-Click Asset Picker for Career Portals, LMS Courses, Awards & Company Events**
   Eliminate manual Download -> Re-Upload friction by embedding an 'Insert from AI Image Library' picker directly inside Master HRMS Recruitment Brand/Banner settings, LMS Course thumbnails/Hero banners, HRM Award badges, Company Announcements, and Planning Charter thumbnails.

2. **[Architecture & API] Async Job Queue, Provider Capability Enforcement & Pre-Click Cost Estimator**
   Execute multi-image (up to 10) high-resolution requests via background job queues with live progress indicators, clamp invalid provider combinations (e.g., DALL-E 3 native batch/resolution limits vs. Flux Pro), and show estimated API cost before clicking Generate.

3. **[Security & Compliance] Content Moderation Filter, Brand Color/Logo Guardrails & C2PA Provenance**
   Enforce prompt safety moderation to prevent NSFW/brand-damaging outputs on corporate accounts, store AI-generated provenance metadata (C2PA/EXIF), and enforce per-user monthly image generation quotas.

4. **[UX & UI] Negative Prompts, Seed Locking, Image-to-Image Variations & Folder Collections**
   Add negative-prompt exclusion fields, prompt-enhancer assistance, 'Generate Similar Variation' from any History card, and folder/tag collections so teams organize assets by campaign or HR initiative instead of one flat history table.

5. **[Workflow & Automation] Automated Social/Portal Multi-Aspect Resizing & WebP Optimization**
   Upon approving a generated image, auto-produce optimized WebP derivatives sized for Master HRMS portals (Hero 16:9, Course Card 4:3, Social Square 1:1, Avatar) stored directly in tenant CDN object storage.
