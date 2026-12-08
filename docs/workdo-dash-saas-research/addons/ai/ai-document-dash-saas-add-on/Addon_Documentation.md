# AI Document — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/ai-document-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | AI Document – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage AI-generated documents in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/ai-document-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIDocument |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 701 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, Filter, Edit, Delete, Generate, Export, Search, View |

---

## 2. End-to-End Functional Flow Explanation

Company administrators first configure Settings Configuration by selecting an AI Provider (OpenAI, Claude, etc.), picking a dynamically loaded AI Model, and saving a masked API key. Next, admins curate prompt blueprints in Document Template specifying Title, Category, Description, and Active status. End users navigate to the Document Generate Page, pick an Active Template from the left panel, enter a required Document Title, choose one of 15+ Languages, pick a Tone (Professional, Casual, Friendly, Formal, Creative), dial the Creativity slider, and specify variation count (1–5) and target length to generate drafts ready for Word export. Every generated piece automatically archives into the searchable AI Document History card gallery with word-usage metrics for later viewing, reuse, or deletion.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure AI Provider, Dynamic Model & Masked API Key"] --> B["Create & Activate Categorized Document Templates"]
  B --> C["Open Document Generate Page & Select Active Template"]
  C --> D["Configure Title, 15+ Language, Tone, Creativity & Variations"]
  D --> E["Invoke Configured LLM API to Generate 1-5 Drafts"]
  E --> F["Preview Output & Export to Microsoft Word Format"]
  F --> G["Archive in Searchable Document History & Log Word Usage"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Provider & Model Setup | Admin selects an AI Provider (e.g., OpenAI or Claude) in Settings Configuration. | Dynamically repopulates the AI Model dropdown with provider-compatible models and saves the API key in masked storage. | Unlocks Document Generate Page for workspace users using the configured provider credentials. |
| Template Catalog Management | Admin creates a Document Template or applies Category and Status filters and clicks Apply/Clear. | Validates template metadata and queries active/inactive records matching selected category and status criteria. | Table updates showing Title, Category, Status, and Edit/Delete actions; only Active templates appear as generation choices. |
| Multi-Parameter Content Generation | User selects a Template, fills required Title, Language, Tone, Creativity slider, and variation count, and triggers Generate. | Constructs system/user prompt from template blueprint and parameters, dispatches request to configured LLM API, counts generated words, and persists history record. | Renders 1–5 generated content variations on-screen with Word export enabled and appends a new entry to AI Document History. |
| History Search, View & Cleanup | User searches AI Document History cards and clicks View or Delete. | Filters archived documents by title/metadata, retrieves full formatted text for modal/page inspection, or purges the stored record. | Cards show Document Title, Template, Language/Tone badges, snippet preview, and Date; View opens full copyable/exportable text. |


### Documented Data Table Schemas
- **Columns:** Title, Category, Status, and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown (Active or Inactive)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The AI Document System is a comprehensive AI-powered content generation platform designed to help users create professional documents across various categories and languages. This system allows you to generate high-quality content using advanced AI technology with customizable templates, multiple language support, and various tone options. The platform includes template management, document generation, content customization, and history tracking features. Users can create content for blogs, websites, social media, emails, videos, and other purposes while maintaining complete control over language, creativity, and tone settings.

### How To Install The Add-On?

To Set Up the AI Document Add-On, you can follow this link: Setup Add-On.

### How To Use The AI Document Add-On?


#### Settings Configuration

- The Settings Configuration allows company administrators to set up the AI system with multiple AI provider integrations for content generation. This module must be configured before users can generate documents.
- To configure AI Document Settings, access the Settings Configuration section from the settings panel. Select your preferred AI Provider from the dropdown options including OpenAI, Anthropic Claude, and Google Gemini based on your requirements and subscription.
- Choose the appropriate AI Model from the dropdown which dynamically updates based on your selected provider. OpenAI offers models like GPT-4, GPT-4-Turbo, and GPT-3.5-Turbo. Claude provides claude-sonnet-4-5, claude-opus-4-1, and claude-3-5-haiku-latest options. Gemini includes gemini-2.5-flash, gemini-2.5-pro, and gemini-2.5-flash-lite models.
- Enter your API Key in the secure password field with show/hide toggle functionality for enhanced security. Save the configuration to enable AI document generation functionality for all users in the system.

- **UI Screenshot:** `ai-document-dash1.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash1.webp))

#### Document Template

- To add a new Template, click the “Create” button, enter the Title, add a Category, and select the Status from the dropdown (Active or Inactive). Enter a Description for the template, then add the Prompt Template using placeholders like {title}, {keywords}, {tone}, {language}.
- The list page displays all templates in a table format with columns including Title, Category, Status, and Actions. You can use the search bar to find specific templates by name.
- Apply filters by selecting options from Filter by category and Filter by Status, then click “Apply” to activate the filters or “Clear” to reset them. Available actions include Edit to update template information and Delete to remove a template.

- **UI Screenshot:** `ai-document-dash2.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash2.webp))

#### Document Generate Page

- The Document Generate Page is the main content creation interface where users customize their AI-generated content. This works with templates selected from the Document Template module and provides a comprehensive two-panel layout.
- On the left side of the page, start by selecting your preferred Template from the available options. Enter your document Title in the designated field which is required for generation.
- Select your preferred Language from the comprehensive dropdown menu including English, Arabic, Chinese, Danish, Dutch, French, German, Hebrew, Italian, Japanese, Polish, Portuguese, Russian, Spanish, Turkish, and many other international languages.
- Choose your Tone from the dropdown including Professional, Casual, Friendly, Formal, and Creative options to match your content style. Adjust the Creativity Level using the slider control ranging from 1 (Conservative) to 10 (Creative) to control the AI’s creative approach.
- Set the Character Limit as a number to control the content length with options ranging from 100 to 10,000 characters. Enter Focus Keywords separated by commas for SEO optimization and content targeting.
- Add Additional Instructions in the textarea field to provide specific guidance to the AI for customized content generation. Click the “Generate Document” button to create your content using all the specified parameters.
- On the right side output panel, review the generated content in the editable textarea. The content can be modified directly after generation. Use the available action buttons: Save Document to store your content in the system, Export to download the content as a text file, or copy functionality for clipboard access.
- The interface provides real-time feedback with loading states during generation and success notifications upon completion.

- **UI Screenshot:** `ai-document-dash3.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash3.webp))

#### AI Document History

- The Document History page displays all generated documents in a card format. You can use the Search bar to find a specific document by name.
- Each card displays the Document Title, the Template used to generate it, tags for Language and Tone, a short preview of the generated content, and the Date it was created.
- Actions on each card include View to open and read the full document, and Delete to remove it.

- **UI Screenshot:** `ai-document-dash4.webp` — ai document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Across 4 documentation screenshots and 6 product images, AI Document uses a productive two-column studio layout on the Document Generate Page (left configuration sidebar with dropdowns and creativity slider, right editor/preview canvas), bookended by a filterable CRUD table for Document Templates and a clean tag-rich card grid for AI Document History.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `ai-document-dash1.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash1.webp) |
| 2 | Document Template | `ai-document-dash2.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash2.webp) |
| 3 | Document Generate Page | `ai-document-dash3.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash3.webp) |
| 4 | AI Document History | `ai-document-dash4.webp` | ai document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-document-dash/ai-document-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 June 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in AI Document Add-on : AI Document Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in AI Document Add-on : AI Document Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : AI Document Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Pre-Built HR Document Template Library with Live Employee Merge Variables

Ship Master HRMS-native templates (Offer Letters, Warning/PIP Letters, Experience/Relieving Letters, Promotion Memos, Job Descriptions, Onboarding Guides) that accept live employee merge tags (`{{employee.name}}`, `{{designation}}`, `{{join_date}}`) and save approved outputs directly into the employee's Master HRMS Document Vault.

### 6.2 [Architecture & API] Centralized AI Gateway Shared Across AI Document, Assistant, Advisor & Image

Eliminate forcing company admins to configure duplicate AI provider API keys separately in AI Document, AI Assistant, AI Business Advisor, and AI Image by unifying all four modules onto a single Tenant AI Provider Hub with shared model routing and token telemetry.

### 6.3 [Security & Compliance] Per-User Token Quotas, PII Scrubbing & Legal Review Approval Workflow

Add monthly word/token caps per role to prevent runaway API spend, warn/redact sensitive identifiers before sending prompts externally, and require HR/Legal review approval before generated policies or employee letters can be published or emailed.

### 6.4 [UX & UI] Streaming Output, Inline Rich-Text Refine & Brand Voice Knowledge Grounding

Stream LLM responses token-by-token instead of blocking on a spinner, add inline 'Shorten / Formalize / Translate' rewrite actions inside a rich-text editor, and allow uploading a Company Style Guide / Employee Handbook (RAG) so outputs stay aligned with company policy.

### 6.5 [Workflow & Automation] Custom Structured Prompt Variables & PDF/E-Sign Direct Handoff

Extend Document Templates to define custom input fields per template (e.g., Salary, Probation Months, Manager Name) and add direct PDF letterhead export plus e-signature dispatch alongside Word export.
