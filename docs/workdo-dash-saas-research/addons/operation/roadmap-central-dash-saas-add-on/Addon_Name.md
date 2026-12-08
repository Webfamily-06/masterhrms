# RoadMap Central — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | RoadMap Central |
| **Full Marketplace Title** | RoadMap Central – Dash SaaS Add-On |
| **SEO Positioning Headline** | Product Roadmap Software for Feature Release Planning |
| **Slug / Product ID** | `roadmap-central-dash-saas-add-on` (WP ID: `12736`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #123 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 37 sales · 4.5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 May 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/roadmap-central-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/roadmap-central-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RoadMapCentral |
| **Captured Media Assets** | 11 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 1918 Words |

---

## 2. Core Add-On Function

Enables product managers, startups, and SaaS teams in WorkDo Dash SaaS to publish branded, public-facing product roadmaps and crowdsource feature feedback in one structured hub. It bridges internal idea prioritization (organized across customizable roadmaps, drag-and-drop phases/tabs, statuses, and color-coded categories with attachments and internal notes) with a fully customizable external website supporting custom slugs, PWA installation, SEO metadata, analytics pixels, custom JS/CSS, and GDPR cookie consent.

### Primary Roles & Actors
- **Product Manager / Roadmap Owner**
- **Company Administrator**
- **Internal Engineering / Delivery Stakeholder**
- **Public Customer / External Idea Submitter**

### Key Functional Capabilities
- Multi-roadmap administration dashboard featuring KPI summary cards (Total Roadmaps, Total Ideas, Total Categories, Total Tabs), Show Roadmaps directory, and one-click public URL copy
- Comprehensive 8-section per-roadmap configuration suite with live Preview Panel: Basic Info (logo, favicon, font family, default language, 4-color theme), URL Configuration (unique slug validation), PWA Settings (installable app name/colors), SEO Settings (meta tags & OG image), Pixel Fields & Custom Tracking Code, isolated Custom JS/CSS, System Setup (drag-and-drop Tabs, Statuses, Categories), and Cookie Consent Banner
- Centralized Ideas Management table (Name, RoadMap, Category, Tab, Tab Status, Status, Created At) with Active/Inactive frontend visibility toggle, priority sorting, search, and filters
- Rich Idea View detail workspace tracking Attachments count and Notes count, supporting multi-file document/image uploads and internal discussion notes
- Public RoadMap Central Website rendering phase tabs with per-category idea counts, four category filter modes, public 'Add Idea' modal (title, description, priority, attachment), and detailed public idea pages

### Cross-Module Ecosystem Touchpoints
`Project` · `Projects` · `Sales` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Setup starts on Manage RoadMaps by clicking Create to establish a roadmap (name, optional description, logo, favicon) and opening its 8-section Edit console. Administrators brand the roadmap with live preview (fonts, language, primary/secondary/accent/text colors), reserve a unique public URL slug, optionally enable PWA manifest settings, SEO Open Graph metadata, analytics tracking pixels, scoped Custom JS/CSS, and GDPR Cookie Consent popups, and configure System Setup by creating and drag-and-drop reordering roadmap Tabs (phases), workflow Statuses, and color-coded Categories. During core operations, product teams create and triage ideas inside Ideas Management (binding each idea to a roadmap, category, tab, status, and active visibility) while attaching specs and internal notes, and external visitors browse the copied public roadmap URL, inspect phase tabs and category counts, filter ideas, and submit new proposals via the 'Add Idea' modal. Outputs feed directly into the public roadmap microsite, dashboard counts, and analytics pixels.

```mermaid
flowchart TD
  A["Create Roadmap & Configure 8-Section Settings with Live Preview"] --> B["Define Drag-and-Drop Tabs, Statuses & Colored Categories"]
  B --> C["Validate Unique Public Slug & Enable PWA, SEO & Cookie Banner"]
  C --> D["Publish RoadMap Central Public Microsite"]
  D --> E["Visitors Browse Phases & Submit Proposals via Add Idea Modal"]
  E --> F["Product Team Triages Ideas, Attaches Files & Adds Internal Notes"]
  F --> G["Toggle Active Visibility & Advance Status Across Roadmap Tabs"]
  G --> H["Reflect Live Progress on Public Site & Analytics Pixels"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Live Branding & Theme Preview | Admin modifies Logo, Favicon, Font Family, Default Language, or Primary/Secondary/Accent/Text colors under Basic Information | Updates form state and binds reactive CSS variables to the right-hand Preview Panel without altering other roadmaps | Renders an instant real-time preview of the public roadmap look-and-feel prior to saving |
| Unique Slug Availability Validation | Admin enters a custom slug in URL Configuration and saves | Checks database uniqueness constraint across all tenant roadmaps and generates the canonical public URL | Displays an availability validation confirmation message and activates the public link for the Copy Link dashboard button |
| Drag-and-Drop Taxonomy Reordering | Admin drags the '::' handle on Tabs or Statuses inside System Setup | Recalculates ordinal sequence indexes and persists updated sort order to the database | Immediately reorders phase tabs and status columns across both backend dropdowns and the public RoadMap Central website |
| Public Visitor Idea Submission | External visitor opens a category on the public roadmap, clicks 'Add Idea', enters title, description, priority, and attachment, and clicks Submit | Validates required fields, stores the uploaded file, binds the idea to the current roadmap and category, and records creator attribution | Adds the idea to Ideas Management, increments category idea counters, and makes it inspectable on the detail view |
| Idea Collaboration & Internal Notes | Admin clicks View on an idea, uploads supporting documents, types a note, and clicks Add Note | Persists linked attachment and note records and recomputes header summary counters | Updates the Attachments and Notes badge counters at the top of the Idea View page and appends the entry to the idea timeline |


---

## 5. Changelog & Version History

- **Published:** 06 May 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in RoadMap Central Add-on : RoadMap Central Updated |
| `v5.8` | January 28th 2025 | Updated | Add-on : RoadMap Central Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : RoadMap Central Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Sanitize Custom JavaScript/CSS Injection and Enforce Spam Protection on Public Add Idea**
   Allowing arbitrary Custom JavaScript and unauthenticated public 'Add Idea' file uploads exposes tenants to stored XSS, malicious file hosting, and spam flooding. Enforce Content Security Policy (CSP) sandboxing/sub-domain isolation for custom scripts, add Cloudflare Turnstile/CAPTCHA plus moderation queues (defaulting public submissions to Inactive until approved), and restrict attachment MIME types.

2. **[Workflow & Automation] Add Public Upvoting, Subscriber Changelog Alerts, and One-Click Promotion to Project Tasks**
   While Roadmap Central references Project/Sales cross-modules, there is no automated bridge turning an approved roadmap idea into an executable Project milestone or task, nor public upvoting to quantify demand. Add authenticated/email-verified upvoting, automatic subscriber notifications when an idea's Status changes, and a 'Promote to Project Task' action syncing completion status back to the roadmap.

3. **[Architecture & API] Support Custom Domains (CNAME) with Automated TLS Alongside Slug URLs**
   Roadmaps currently live only under path-based tenant slugs. Supporting custom CNAME mappings (e.g., roadmap.company.com) with automated SSL provisioning makes the PWA and SEO settings far more effective for external SaaS branding.

4. **[Master HRMS Integration] Adapt into an Internal HR Transformation & Employee Policy Roadmap Portal**
   In Master HRMS, leverage the tabbed phase/category/status roadmap engine internally (authenticated behind SSO rather than public) so HR leaders can publish annual People & Culture initiatives, benefits rollouts, and HRIS feature pipelines while linking accepted employee Suggestion Box ideas directly onto roadmap phases.
