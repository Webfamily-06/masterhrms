# AI Image — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/ai-image-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | AI Image – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage AI-generated images in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/ai-image-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIImage |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 885 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Projects |
| **Detected UI Actions** | Generate, View, Download, Delete |

---

## 2. End-to-End Functional Flow Explanation

Company administrators start in AI Image Settings Configuration by toggling AI Image Generation On, choosing their visual AI Provider (OpenAI DALL-E 3, Flux Pro, Gemini, or Stability AI), and saving the corresponding API key. Authorized users open the AI Image Generator studio, enter a detailed visual prompt on the left control panel, specify batch size (1–10 images), resolution (512x512 to 2048x2048), quality tier (Standard/HD/Ultra HD), aspect ratio, and artistic style, and click Generate. Returned visuals render immediately for review and automatically catalog into the AI Image History table with thumbnails and generation metadata, where teams can search, sort by prompt/style/resolution/date, inspect full-size in a modal, download for external/portal use, or delete unused assets.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable AI Image Toggle & Configure Provider (DALL-E 3/Flux/Gemini/Stability)"] --> B["Enter Visual Prompt in AI Image Generator Studio"]
  B --> C["Select Batch Count (1-10), Resolution, Quality, Aspect Ratio & Style"]
  C --> D["Dispatch Generation Request to Configured Image API"]
  D --> E["Store Generated Visuals & Generation Metadata"]
  E --> F["Browse, Search & Sort AI Image History Table"]
  F --> G["Inspect via Modal Preview, Download Asset or Delete"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Image Provider Activation | Admin switches Enable AI Image Generation On, picks a provider (DALL-E 3, Flux Pro, Gemini, or Stability AI), enters API key, and saves. | Dynamically adapts credential validation to the chosen vendor schema and enables tenant image-generation routes. | AI Image Generator unlocks for workspace users; toggling Off disables generation while preserving existing history. |
| Batch Visual Synthesis | User submits a prompt with batch count (1–10), resolution (e.g., 1024x1024 or 2048x2048), quality tier, and style (e.g., Photorealistic or Digital Art). | Validates provider-supported resolution/batch constraints, invokes image generation API asynchronously, persists rendered image assets and metadata (prompt, style, resolution, timestamp). | Displays generated image variations for immediate selection and adds corresponding rows to AI Image History. |
| Asset Library Sorting & Inspection | User searches AI Image History, sorts by resolution/style/date, and clicks View or Download in the Action column. | Executes sorted query over generated asset metadata and resolves full-resolution media stream or attachment headers. | Table reorders cleanly with thumbnails; View opens full-size modal/tab inspection and Download saves the asset locally. |
| Asset Deletion | User clicks Delete on an unwanted generated image in AI Image History. | Deletes history metadata row and purges associated stored image file from disk/object storage. | Row disappears immediately from the library and frees workspace storage quota. |


### Documented Data Table Schemas
- **Columns:** creation date, prompt, resolution, or style for better organization and quick access to specific content


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The AI Image Generator is a comprehensive AI-powered image creation platform designed to help users transform text descriptions into sophisticated visual content. This system allows you to generate high-quality images using advanced artificial intelligence technology with multiple AI provider options, customizable styles, resolutions, and output formats. The platform includes settings configuration, image generation with real-time preview, and comprehensive history management features. Users can create photorealistic or artistic images with extensive customization options while maintaining complete control over style, quality, aspect ratio, and output specifications for professional visual content creation.

### How To Install The Add-On?

To Set Up the AI Image Add-On, you can follow this link: Setup Add-On.

### How To Use The AI Image Add-On?


#### Settings Configuration

- The Settings Configuration module allows company administrators to set up the AI system with multiple AI provider integrations for image generation. This module must be configured before users can generate images and requires appropriate permissions for management.
- To configure AI Image Settings, access the AI Image Settings Configuration section from the company settings panel. Enable AI Image Generation using the toggle switch to activate image generation functionality for all users in your company.
- Select your preferred AI Provider from the dropdown options including OpenAI DALL-E 3 for high-quality photorealistic images, Flux Pro for advanced artistic generation, Gemini for Google’s AI image capabilities, and Stability AI for diverse style options based on your requirements and subscription plan.
- Enter your API Key in the secure password field with show/hide toggle functionality for enhanced security. The API key field dynamically updates based on your selected provider to ensure proper authentication. Save the configuration to enable AI image generation functionality for all users in the system.

- **UI Screenshot:** `ai-image-dash1.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash1.webp))

#### AI Image Generator

- The AI Image Generator page allows users to turn any text description into sophisticated images using advanced AI technology with comprehensive customization options. This depends on the Settings Configuration being properly set up by company administrators and requires the AI Image Add-On to be purchased and enabled.
- On the left side of the interface, start by entering a detailed Prompt in the textarea field that clearly describes the image you want to generate with specific visual elements and details. The prompt field supports up to 500 characters with a real-time character counter for guidance.
- Select the Number of Images from the dropdown choosing between 1 to 10 images to generate multiple variations in a single request for better selection options. Choose your Image Resolution from the comprehensive dropdown options including 512×512 (Small) for quick previews, 1024×1024 (Medium) for standard use, 1792×1792 (Large) for detailed work, and 2048×2048 (Ultra) for maximum quality output.
- Select the Style from extensive dropdown options including Photorealistic for realistic images, Artistic for creative interpretations, Cartoon for animated styles, Oil Painting for classical art effects, Digital Art for modern digital aesthetics, and Sketch for hand-drawn appearances. Choose the Quality level from Standard for basic generation, HD for enhanced detail, and Ultra HD for maximum quality output.
- Set the Aspect Ratio by selecting from Square (1:1) for social media, Landscape (16:9) for presentations, Portrait (9:16) for mobile content, and Wide (21:9) for cinematic formats based on your intended use. Choose the output Format from PNG (Best Quality) for maximum detail retention, JPG (Smaller Size) for web optimization, and WebP (Balanced) for modern web applications.
- Click the “Generate Images” button to create images based on all the details you entered in the form fields. The system will process your request with loading indicators and generate the specified number of images according to your customization settings.
- On the right side preview panel, view your Generated Images in a responsive grid layout with hover effects for enhanced interaction. Each generated image displays with action buttons including View to open the image in a new tab for detailed inspection and Download to save the image file directly to your device. The preview area shows loading states during generation and an empty state with helpful guidance when no images have been generated yet.

- **UI Screenshot:** `ai-image-dash2.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash2.webp))

#### AI Image History

- The AI Image History page provides a comprehensive table view where users can see all previously generated images with advanced management capabilities. This page stores and displays data from images created in the AI Image Generator module with enhanced search and filtering functionality.
- Access the image history to view all your previously generated images in a detailed table format with thumbnail previews for visual identification. The table displays Images with photo previews and hover effects, Prompt showing the original description used for generation, Resolution indicating the image dimensions that were generated, Style displaying the generation style that was applied, and Created On showing the date and time of image generation with proper formatting.
- Sort images by any column including creation date, prompt, resolution, or style for better organization and quick access to specific content. Navigate through large image collections using the pagination system that efficiently handles extensive image libraries without performance impact.
- Perform actions on your images using the comprehensive options in the Action column. Click View to preview the image in a modal dialog or new tab for detailed inspection, click Download to save the image file to your device for use in projects with original quality preservation, or click Delete to permanently remove the image record from your history after confirmation dialog to free up storage space.

- **UI Screenshot:** `ai-image-dash3.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 3 documentation screenshots and 7 product images, AI Image mirrors AI Document's clean left-panel-controls / right-canvas-output layout on the Generator screen, paired with a thumbnail-enriched tabular AI Image History view (plus toggleable view modes) offering modal inspection, download, and deletion. Note that requesting 10 Ultra HD 2048x2048 images synchronously in one click risks HTTP timeouts and sharp per-image API costs without async queueing or cost estimates.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `ai-image-dash1.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash1.webp) |
| 2 | AI Image Generator | `ai-image-dash2.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash2.webp) |
| 3 | AI Image History | `ai-image-dash3.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-image-dash/ai-image-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 July 2023 | **Last Update:** 13 August 2026
- **Tracked Releases in Master Changelog:** 1
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in AI Image Add-on : AI Image Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Direct One-Click Asset Picker for Career Portals, LMS Courses, Awards & Company Events

Eliminate manual Download -> Re-Upload friction by embedding an 'Insert from AI Image Library' picker directly inside Master HRMS Recruitment Brand/Banner settings, LMS Course thumbnails/Hero banners, HRM Award badges, Company Announcements, and Planning Charter thumbnails.

### 6.2 [Architecture & API] Async Job Queue, Provider Capability Enforcement & Pre-Click Cost Estimator

Execute multi-image (up to 10) high-resolution requests via background job queues with live progress indicators, clamp invalid provider combinations (e.g., DALL-E 3 native batch/resolution limits vs. Flux Pro), and show estimated API cost before clicking Generate.

### 6.3 [Security & Compliance] Content Moderation Filter, Brand Color/Logo Guardrails & C2PA Provenance

Enforce prompt safety moderation to prevent NSFW/brand-damaging outputs on corporate accounts, store AI-generated provenance metadata (C2PA/EXIF), and enforce per-user monthly image generation quotas.

### 6.4 [UX & UI] Negative Prompts, Seed Locking, Image-to-Image Variations & Folder Collections

Add negative-prompt exclusion fields, prompt-enhancer assistance, 'Generate Similar Variation' from any History card, and folder/tag collections so teams organize assets by campaign or HR initiative instead of one flat history table.

### 6.5 [Workflow & Automation] Automated Social/Portal Multi-Aspect Resizing & WebP Optimization

Upon approving a generated image, auto-produce optimized WebP derivatives sized for Master HRMS portals (Hero 16:9, Course Card 4:3, Social Square 1:1, Avatar) stored directly in tenant CDN object storage.
