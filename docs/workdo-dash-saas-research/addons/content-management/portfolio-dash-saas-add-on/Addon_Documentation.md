# Portfolio — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/portfolio-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Portfolio – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, manage, and showcase portfolios in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/portfolio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Portfolio |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 729 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Project |
| **Detected UI Actions** | Create, Edit, Delete, View |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in Manage Portfolio Category, where admins create work categories (Name, Description) and toggle Is Active on so they populate portfolio dropdowns. In Manage Portfolio, users click Create and step through the multi-section wizard: (1) Personal Information (Name, Role, Email, Experience Years, Photo media picker, Education Background) -> Next; (2) Work Details (Work Title, Brief Description, Active Category, Client/Company, Live URL, Source/Repository URL, Skills/Tools Used tags, Duration, Team Size, Start/End Dates, Budget/Value, Industry); (3) Work Overview (rich text editor + Show Overview toggle) -> Next; (4) Gallery (multi-image upload, Video Link + Show Gallery toggle); (5) Contact (Heading, Message + Show Contact toggle) -> Next; and (6) dynamic Custom Sections (Add Section with custom Title and rich text). After saving, clicking Copy yields the public front-end URL rendering a complete Hero Section, adaptive Overview/Gallery/Custom navigation tabs, embedded video walkthrough, and contact CTA.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Category Activation Control | Admin creates a Portfolio Category and toggles Is Active on or off | Saves category metadata and updates Active/Inactive status badge flag | Displays Active/Inactive badge in the category table and immediately includes or hides the category in the Work Details dropdown |
| Multi-Step Wizard Progression | User completes Personal Information, Work Details, Overview, Gallery, Contact, or clicks Add Section in Custom Sections | Validates step fields (numeric Experience Years, date pickers, URLs, tag arrays, uploaded media IDs) and appends dynamic custom section objects | Advances smoothly via Next controls and persists structured multi-section portfolio payloads upon final submission |
| Dynamic Section Toggle Rendering | Author toggles Show Overview, Show Gallery, or Show Contact off/on and saves | Updates boolean section visibility flags read by the public frontend layout engine | Dynamically shows or omits the corresponding tabs and blocks on the public showcase page without deleting authored content |
| Public Front-End Link & Showcase Rendering | User clicks Copy to open the front-end link in a browser | Resolves public portfolio slug and hydrates Hero metadata, skills tags, enabled tabs, gallery media, and video embed | Displays the full interactive portfolio microsite with View Live Work/View Details buttons, Overview, responsive Gallery grid, video player, and Contact block |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Portfolio Add-On is designed to create and manage professional portfolios and showcase work samples. It allows users to organize their work into categories, add detailed descriptions. The system provides both portfolio management and category organization to help users present their work professionally.

### How to Install the Add-On?

To Set Up the Portfolio Add-On, you can follow this link: Setup Add-On.

### How to Use the Portfolio Add-On?


#### Manage Portfolio Category

- To create a new Portfolio Category, click the “Create” button. Enter Name of the category and provide a Description explaining what type of work this category represents.
- Use the Is Active toggle switch to control category availability – only active categories appear in the Work Category dropdown when creating portfolios.
- The table displays Name, Description, and Is Active columns. The Is Active column shows Active/Inactive status badges for easy identification.
- Click the Edit button in the action column to modify the category name, description, and active status. Click the Delete button in the action column to remove the category.
- Categories created here appear in the Work Category dropdown when creating new portfolios in the Manage Portfolio section

- **UI Screenshot:** `portfolio-dash1.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash1.webp))

#### Manage Portfolio

To create a new Portfolio, click the “Create” button at the top of the Portfolio page.

##### Personal Information Section:

- Enter Name, Role, Email, and Add Experience Years as a numeric value.
- Upload Your Photo using the media picker for profile display
- Include Education Background details such as your degree, university, certification, or educational qualifications.
- After completing the Personal Information section, click the “Next” button to proceed to the Work Details section.

- **UI Screenshot:** `portfolio-dash2.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash2.webp))

##### Work Details Section:

- Enter Work Title, Add Brief Description, Select Work Category from dropdown (Here displays only active categories from the Portfolio Category management ).
- Add Client/Company name (the organization you worked with), Include Live URL (link to the live project or website), and Add Source/Repository URL (link to code repository like GitHub).
- Use the Skills/Tools Used tags input to add multiple technologies, programming languages, or tools used. Specify Duration (how long the project took to complete)
- Add Team Size, Set Timeline with Start Date and End Date using date pickers,Include Budget/Value (project cost or value), and Add Industry information.
- After completing the Work Details section, click “Next” to continue to the Work Overview section.

- **UI Screenshot:** `portfolio-dash3.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash3.webp))

##### Work Overview Section:

- Write a detailed Description using the rich text editor with formatting options
- Use the Show Overview toggle switch to control whether this section appears on the frontend
- Click “Next” to proceed to the Gallery and Contact sections.

- **UI Screenshot:** `portfolio-dash4.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash4.webp))

##### Gallery Section:

- Upload multiple Images for the project showcase using the media picker
- Add Video Link for project demonstrations or walkthroughs
- Use the Show Gallery toggle switch to control section visibility on the frontend

##### Contact Section:

- Enter Contact Heading (title for the contact section)
- Add Contact Message (invitation or description for potential clients)
- Use the Show Contact toggle switch to control section visibility on the frontend
- Click “Next” to access the Custom Sections.

- **UI Screenshot:** `portfolio-dash5.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash5.webp))

##### Custom Sections:

- Add dynamic sections with a custom Title and rich text Content
- Use the “Add Section” button to create multiple custom sections
- Each section can have its own title and detailed content
- Remove sections using the delete button for each section

- **UI Screenshot:** `portfolio-dash6.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash6.webp))

- The table displays Photo, Name, Work Title, Client Company, Role, Experience, and Category columns.
- Click the Copy button in the action column to copy the link and view the Portfolio.
- Click the Edit button in the action column to modify the portfolio information.
- Click the Delete button in the action column to remove the portfolio permanently.

- **UI Screenshot:** `portfolio-dash7.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash7.webp))

##### Front-End Display

- Use the Copy button to copy and open the front-end link of the portfolio. When the copied link is opened in the browser, it displays a comprehensive portfolio showcase featuring:
- Hero Section: Displays project title, brief description, category badge, action buttons (View Live Work, View Details), key technologies, and profile with photo and experience details.
- Dynamic Navigation Tabs: Automatically generated tabs based on enabled sections (Overview, Gallery, Custom Sections) that adapt to toggle settings.
- Overview tab showing detailed project description and complete skills/tools list .Gallery tab with embedded video player and responsive image grid
- Custom sections displaying user-defined content with rich formatting
- Project details, including client/company, duration, team size, role, timeline, budget, industry, and education background, with a prominent contact CTA card.
- The frontend automatically hides sections that are disabled or have no content, ensuring a clean and professional presentation.

- **UI Screenshot:** `portfolio-dash8.webp` — portfolio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 4 product screenshots and 8 documentation screenshots (enhanced in v8.0 and v8.4 for UI polish and RTL), the backend features a clean Categories table with Active/Inactive pills and a 6-step tabbed/wizard Portfolio form with rich-text editors, tag inputs, media pickers, and visibility switches, while the frontend renders a polished modern showcase Hero banner with dynamically generated navigation tabs and a responsive gallery/video grid.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Portfolio Category | `portfolio-dash1.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash1.webp) |
| 2 | Personal Information Section: | `portfolio-dash2.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash2.webp) |
| 3 | Work Details Section: | `portfolio-dash3.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash3.webp) |
| 4 | Work Overview Section: | `portfolio-dash4.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash4.webp) |
| 5 | Contact Section: | `portfolio-dash5.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash5.webp) |
| 6 | Custom Sections: | `portfolio-dash6.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash6.webp) |
| 7 | Custom Sections: | `portfolio-dash7.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash7.webp) |
| 8 | Front-End Display | `portfolio-dash8.webp` | portfolio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/portfolio-dash/portfolio-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 September 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Portfolio Add-on : Portfolio Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Portfolio Add-on : Portfolio Updated
- **v2.7** (September 22nd 2023) [Added]: Add-on : Portfolio Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Internal Employee Skills & Project Delivery Portfolio for Talent Mobility

Adapt the Portfolio data model inside Master HRMS into an internal 'Employee Capability & Project Showcase' auto-populated from completed ERP Projects, verified Skills/Tools, and Certifications—powering internal staffing, client pitch CVs, and promotion dossiers.

### 6.2 [Workflow & Automation] Interactive Lead/Inquiry Contact Form & CRM Lead Capture

Upgrade the static Contact Section (currently heading + message text) into a live inquiry submission form with spam protection that routes prospective client messages directly into Dash SaaS CRM Leads.

### 6.3 [UX & UI] Multi-Project Directory Index, SEO Meta Controls & Custom Domain Support

Provide a unified agency/user Portfolio Index page grouping multiple portfolios with category/skill filter pills, per-portfolio SEO meta tags/OpenGraph images, and custom slug/domain mapping.

### 6.4 [Security & Compliance] Client Confidentiality Redaction & Password-Gated NDA Portfolios

Add a 'Confidential / Hide Budget & Client Name' mode plus optional passcode protection on public showcase links so consulting firms can share sensitive case studies safely during RFPs.
