# Portfolio — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Portfolio |
| **Full Marketplace Title** | Portfolio – Dash SaaS Add-On |
| **SEO Positioning Headline** | Portfolio Website Builder for Project and Work Showcases |
| **Slug / Product ID** | `portfolio-dash-saas-add-on` (WP ID: `3854`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #85 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 58 sales · 5/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 September 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/portfolio-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/portfolio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Portfolio |
| **Captured Media Assets** | 4 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 729 Words |

---

## 2. Core Add-On Function

Portfolio is a multi-section showcase and public microsite builder inside WorkDo Dash SaaS enabling agencies, consulting teams, freelancers, and internal talent teams to catalog completed projects with rich media, client metadata, technology tags, budgets, and dynamic custom sections. Administrators curate Active/Inactive work categories and guide authors through a structured 6-step portfolio wizard (Personal Info, Work Details, Work Overview, Gallery, Contact, Custom Sections) with granular frontend visibility toggles. Copying the generated front-end link publishes an interactive, tab-driven public showcase page without requiring external website builders.

### Primary Roles & Actors
- **Agency / Studio Administrator**
- **Freelancer / Consultant / Employee Profile Owner**
- **Sales & Pre-Sales Showcase Manager**
- **Prospective Clients & External Visitors (Public Frontend)**

### Key Functional Capabilities
- Portfolio Category governance with Name, Description, and Is Active toggle switch controlling which categories appear in portfolio authoring dropdowns
- Guided 6-section multi-step Portfolio Builder: Personal Information (Name, Role, Email, Experience Years, Photo, Education), Work Details (Title, Brief Description, Active Category, Client, Live URL, Source/Repo URL, Skills/Tools tags, Duration, Team Size, Start/End Timeline, Budget/Value, Industry), Work Overview (rich text), Gallery (multi-image upload + Video Link), Contact (Heading + Message), and unlimited dynamic Custom Sections
- Granular per-section frontend visibility toggles (Show Overview, Show Gallery, Show Contact) dynamically adapting public navigation tabs
- Auto-generated public Front-End Display reachable via Copy Link featuring a Hero Section (title, category badge, View Live Work / View Details buttons, skills, profile photo/experience), adaptive navigation tabs, embedded video player, and responsive image grid
- Unlimited dynamic Custom Sections builder (Add Section / delete per section) with custom titles and rich-text content

### Cross-Module Ecosystem Touchpoints
`Project`

---

## 3. High-Level Add-On Flow

Setup starts in Manage Portfolio Category, where admins create work categories (Name, Description) and toggle Is Active on so they populate portfolio dropdowns. In Manage Portfolio, users click Create and step through the multi-section wizard: (1) Personal Information (Name, Role, Email, Experience Years, Photo media picker, Education Background) -> Next; (2) Work Details (Work Title, Brief Description, Active Category, Client/Company, Live URL, Source/Repository URL, Skills/Tools Used tags, Duration, Team Size, Start/End Dates, Budget/Value, Industry); (3) Work Overview (rich text editor + Show Overview toggle) -> Next; (4) Gallery (multi-image upload, Video Link + Show Gallery toggle); (5) Contact (Heading, Message + Show Contact toggle) -> Next; and (6) dynamic Custom Sections (Add Section with custom Title and rich text). After saving, clicking Copy yields the public front-end URL rendering a complete Hero Section, adaptive Overview/Gallery/Custom navigation tabs, embedded video walkthrough, and contact CTA.

```mermaid
flowchart TD
  A["Create & Activate Portfolio Categories (Is Active Toggle)"] --> B["Start Portfolio Wizard: Step 1 Personal Info & Photo"]
  B --> C["Step 2 Work Details: Client, URLs, Skills, Timeline & Budget"]
  C --> D["Step 3 Work Overview Rich Text & Visibility Toggle"]
  D --> E["Step 4 Gallery Multi-Images, Video Link & Step 5 Contact CTA"]
  E --> F["Step 6 Add Unlimited Dynamic Custom Rich-Text Sections"]
  F --> G["Save Portfolio & Copy Public Front-End Showcase Link"]
  G --> H["Render Public Hero, Adaptive Tabs, Video & Image Grid"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Category Activation Control | Admin creates a Portfolio Category and toggles Is Active on or off | Saves category metadata and updates Active/Inactive status badge flag | Displays Active/Inactive badge in the category table and immediately includes or hides the category in the Work Details dropdown |
| Multi-Step Wizard Progression | User completes Personal Information, Work Details, Overview, Gallery, Contact, or clicks Add Section in Custom Sections | Validates step fields (numeric Experience Years, date pickers, URLs, tag arrays, uploaded media IDs) and appends dynamic custom section objects | Advances smoothly via Next controls and persists structured multi-section portfolio payloads upon final submission |
| Dynamic Section Toggle Rendering | Author toggles Show Overview, Show Gallery, or Show Contact off/on and saves | Updates boolean section visibility flags read by the public frontend layout engine | Dynamically shows or omits the corresponding tabs and blocks on the public showcase page without deleting authored content |
| Public Front-End Link & Showcase Rendering | User clicks Copy to open the front-end link in a browser | Resolves public portfolio slug and hydrates Hero metadata, skills tags, enabled tabs, gallery media, and video embed | Displays the full interactive portfolio microsite with View Live Work/View Details buttons, Overview, responsive Gallery grid, video player, and Contact block |


---

## 5. Changelog & Version History

- **Published:** 21 September 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Portfolio Add-on : Portfolio Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Portfolio Add-on : Portfolio Updated |
| `v2.7` | September 22nd 2023 | Added | Add-on : Portfolio Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Internal Employee Skills & Project Delivery Portfolio for Talent Mobility**
   Adapt the Portfolio data model inside Master HRMS into an internal 'Employee Capability & Project Showcase' auto-populated from completed ERP Projects, verified Skills/Tools, and Certifications—powering internal staffing, client pitch CVs, and promotion dossiers.

2. **[Workflow & Automation] Interactive Lead/Inquiry Contact Form & CRM Lead Capture**
   Upgrade the static Contact Section (currently heading + message text) into a live inquiry submission form with spam protection that routes prospective client messages directly into Dash SaaS CRM Leads.

3. **[UX & UI] Multi-Project Directory Index, SEO Meta Controls & Custom Domain Support**
   Provide a unified agency/user Portfolio Index page grouping multiple portfolios with category/skill filter pills, per-portfolio SEO meta tags/OpenGraph images, and custom slug/domain mapping.

4. **[Security & Compliance] Client Confidentiality Redaction & Password-Gated NDA Portfolios**
   Add a 'Confidential / Hide Budget & Client Name' mode plus optional passcode protection on public showcase links so consulting firms can share sensitive case studies safely during RFPs.
