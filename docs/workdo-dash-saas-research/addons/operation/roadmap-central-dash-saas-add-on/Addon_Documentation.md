# RoadMap Central — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/roadmap-central-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Roadmap Central – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage product roadmaps in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/roadmap-central-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RoadMapCentral |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 1918 words |
| **Embedded Workflow Screenshots** | 9 images |
| **Cross-Module References** | Project, Projects, Sales, System Setup, Workflow |
| **Detected UI Actions** | View, Create, Edit, Delete, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup starts on Manage RoadMaps by clicking Create to establish a roadmap (name, optional description, logo, favicon) and opening its 8-section Edit console. Administrators brand the roadmap with live preview (fonts, language, primary/secondary/accent/text colors), reserve a unique public URL slug, optionally enable PWA manifest settings, SEO Open Graph metadata, analytics tracking pixels, scoped Custom JS/CSS, and GDPR Cookie Consent popups, and configure System Setup by creating and drag-and-drop reordering roadmap Tabs (phases), workflow Statuses, and color-coded Categories. During core operations, product teams create and triage ideas inside Ideas Management (binding each idea to a roadmap, category, tab, status, and active visibility) while attaching specs and internal notes, and external visitors browse the copied public roadmap URL, inspect phase tabs and category counts, filter ideas, and submit new proposals via the 'Add Idea' modal. Outputs feed directly into the public roadmap microsite, dashboard counts, and analytics pixels.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Live Branding & Theme Preview | Admin modifies Logo, Favicon, Font Family, Default Language, or Primary/Secondary/Accent/Text colors under Basic Information | Updates form state and binds reactive CSS variables to the right-hand Preview Panel without altering other roadmaps | Renders an instant real-time preview of the public roadmap look-and-feel prior to saving |
| Unique Slug Availability Validation | Admin enters a custom slug in URL Configuration and saves | Checks database uniqueness constraint across all tenant roadmaps and generates the canonical public URL | Displays an availability validation confirmation message and activates the public link for the Copy Link dashboard button |
| Drag-and-Drop Taxonomy Reordering | Admin drags the '::' handle on Tabs or Statuses inside System Setup | Recalculates ordinal sequence indexes and persists updated sort order to the database | Immediately reorders phase tabs and status columns across both backend dropdowns and the public RoadMap Central website |
| Public Visitor Idea Submission | External visitor opens a category on the public roadmap, clicks 'Add Idea', enters title, description, priority, and attachment, and clicks Submit | Validates required fields, stores the uploaded file, binds the idea to the current roadmap and category, and records creator attribution | Adds the idea to Ideas Management, increments category idea counters, and makes it inspectable on the detail view |
| Idea Collaboration & Internal Notes | Admin clicks View on an idea, uploads supporting documents, types a note, and clicks Add Note | Persists linked attachment and note records and recomputes header summary counters | Updates the Attachments and Notes badge counters at the top of the Idea View page and appends the entry to the idea timeline |


### Documented Data Table Schemas
- **Columns:** Roadmap Logo, Roadmap Name, Status (Active or Inactive), and Created At
- **Columns:** Name, RoadMap, Category, Tab, Tab Status, Status, and Created At


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

RoadMapCentral is a comprehensive roadmap management Add-On designed to help organizations collect ideas, manage feedback, and clearly communicate roadmap progress with stakeholders. It allows you to create multiple roadmaps, each with its own structure, workflow, and public-facing interface. Using customizable tabs, statuses, and categories, teams can organize ideas in a structured and transparent way.

The system includes an admin dashboard for analytics and management, along with a public roadmap website where users can view roadmap content and submit new ideas. RoadMapCentral also supports branding customization, SEO settings, cookie compliance, and Progressive Web App (PWA) functionality, ensuring each roadmap is both professional and user-friendly.

### How to Install the Add-On?

To Set Up the Roadmap Central Add-On, you can follow this link: Setup Add-On.

### How to use the Sales Add-On?


#### RoadMap Central Dashboard

The RoadMap Central Dashboard provides a quick overview of your roadmap activity and performance. From this screen, you can easily understand how many roadmaps, ideas, categories, and tabs are currently managed within the system.

At the top of the dashboard, a welcome section introduces RoadMap Central and highlights its purpose—helping you plan, track, and manage product roadmaps efficiently. From here, you can quickly copy the first roadmap’s public URL using the Copy Roadmap URL button or open the roadmap directly using the View Roadmap option. A QR code is also available, allowing instant access to the roadmap on mobile devices.

The dashboard displays key summary cards showing Total Roadmaps, Total Ideas, Total Categories, and Total Tabs. These cards give you an instant snapshot of your roadmap structure and idea volume without navigating into individual modules.

In the Show Roadmaps section, you can see all roadmaps with the title, slug, description, copy link button, status, and date.

Below the summary section, the Last 10 Days Roadmap Ideas chart visually represents the number of ideas created each day. This chart helps you track user engagement and identify trends in idea submissions over recent days.

- **UI Screenshot:** `roadmap-central-dash1.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash1.webp))

#### Manage RoadMaps

To create a new roadmap, click the Create button on the Manage RoadMaps page. A modal opens where you enter the basic roadmap details.

You must provide a Roadmap Name, which is required. Optionally, you can add a Description to explain the purpose of the roadmap. You may also upload a Logo and Favicon to visually represent the roadmap on both admin and public pages. The Active toggle controls whether the roadmap is immediately available or temporarily disabled. Once you click Create, the roadmap is saved and appears in the roadmap list view for further management.

The roadmap list page displays all roadmaps in a table with columns for Roadmap Logo, Roadmap Name, Status (Active or Inactive), and Created At. Each roadmap includes actions to copy the roadmap link, edit roadmap settings, or delete the roadmap.

- **UI Screenshot:** `roadmap-central-dash2.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash2.webp))

When you click Edit, you are taken to the roadmap configuration area, which contains eight sections: Basic Information, URL Configuration, PWA Settings, SEO Settings, Pixel Fields, Custom Code, System Setup in you can manage Manage Tabs, Manage Status, Manage Categories, and Cookie Settings. These sections control both the internal setup and the public appearance of the roadmap.

#### 1. Basic Information

The Basic Information section defines the core identity of the roadmap. Here, you can update the roadmap name, description, and activation status. You can upload or change the Logo and Favicon, which are displayed on the public roadmap.

Additional customization includes selecting a Font Family, setting a Default Language, and defining the Color Theme. Primary, secondary, accent, and text colors determine the visual appearance of the public roadmap.

A live Preview Panel on the right side shows how the roadmap will appear on the frontend as you make changes.

#### 2. URL Configuration

The URL Configuration section allows you to define a unique roadmap slug. This slug becomes part of the public roadmap URL and must be unique.

Once saved, the roadmap can be accessed through this generated URL. A validation message confirms whether the selected slug is available.

#### 3. PWA Settings

The PWA Settings section enables Progressive Web App functionality. When enabled, users can install the roadmap as a web app on their devices.

This setting improves performance and accessibility, especially for mobile users. If disabled, the roadmap functions as a standard web page.

Once you enable the PWA toggle, you can enter App Name, App Description, and select the Theme Color and the Background Color for your web app.

#### 4. SEO Settings

The SEO section provides comprehensive website optimization and tracking tools. Configure Meta Title, Meta Description, Meta Keywords, and upload an Open Graph Image for social media sharing. These settings help improve your roadmap’s visibility and tracking across search engines and social platforms.

#### 5. Pixel Fields

The Pixel Fields section allows you to integrate tracking and analytics tools. You can add multiple tracking pixels by clicking Add Pixel and entering the required pixel details. Select the Type from the dropdown, and enter pixel ID or code.

A Custom Tracking Code field is also available for inserting additional analytics or monitoring scripts. Pixels can be removed or updated as needed.

#### 6. Custom Code

The Custom Code section allows advanced customization using JavaScript and CSS.

- Custom JavaScript can be added without script tags for enhanced interactivity.
- Custom CSS allows styling adjustments without affecting the global theme.

These changes apply only to the selected roadmap and do not impact others.

#### 7. System Setup

Tab Configuration and Management

- The Tabs section allows you to organize your roadmap content into different categories or phases. To create a new tab, click the “Create” button and enter a tab name, along with setting its status as Active or Inactive using the toggle option. Only active tabs are displayed on the frontend, ensuring users see only relevant roadmap phases.
- The list page shows all configured tabs with their Name and Status, and the first column includes a drag-and-drop control (::) that allows you to change the order of tabs easily; this order is reflected directly on the frontend, displaying tabs from left to right based on the saved sequence.
- Available actions include Edit, which allows modification of the tab name or status, and Delete, which removes the tab from both backend management and the frontend roadmap view. This setup ensures flexible control over tab visibility, sequence, and structure while keeping the frontend roadmap clean, organized, and aligned with project progress.

- **UI Screenshot:** `roadmap-central-dash3.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash3.webp))

#### Status and Category Management

- The Status section helps you define workflow stages for your ideas and projects. To create a new status, click the “Create” button and fill in the status name, select a color for visual identification, and choose which tabs this status applies to from the tab dropdown. The list page displays all statuses with the Name and Tab columns.
- You can use drag and drop functionality to change the order of statuses, which affects how they appear in workflows and displays. Available actions include Edit to modify status details and Delete to remove statuses from the system.
- In the Category section, create organizational categories for your ideas by clicking the “Create” button. Enter the category name and select a color for visual distinction, and manage the status(Active or Inactive) using the toggle button. The list page shows all categories with the Name, Color, and status columns. Use drag and drop functionality to reorder categories as needed, and utilize Edit or Delete actions to manage existing categories.

- **UI Screenshot:** `roadmap-central-dash4.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash4.webp))

#### 8. Cookie Settings

The Cookie Settings section controls user consent and compliance. You can enable or disable the cookie pop-up displayed on the public roadmap.

When enabled, visitors are informed about cookie usage, ensuring transparency and compliance with data protection regulations. Cookie Title, Cookie Description, Contact Us Description, and Strictly Necessary Cookies enable or disable management. If this enables, then enter the Strictly Cookie Title, Strictly Cookie Description, and you can enter the Contact Us URL for user inquiries.

- **UI Screenshot:** `roadmap-central-dash5.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash5.webp))

### Ideas Management

- The Ideas Management module allows you to create, organize, and track ideas within specific roadmaps, categories, and tabs. To create a new idea, click the Create button on the Ideas Management page. In the create form, enter the Idea Name and Description, then select the Roadmap from the dropdown, which is loaded from the RoadMaps module. Next, choose a Category from the Categories module available in System Setup, and select the appropriate Tab that has been created under the selected roadmap. You can control the visibility of the idea by setting its Status as Active or Inactive using the toggle button. Once saved, the idea becomes part of the selected roadmap structure.
- The Ideas list page displays all created ideas in a structured table with columns such as Name, RoadMap, Category, Tab, Tab Status, Status, and Created At. You can quickly locate specific ideas using the Search option or apply filters using the Filters button. A roadmap dropdown filter allows you to view ideas related to a specific roadmap only. Each idea row includes actions such as View to see complete details, Edit to update idea information, and Delete to remove the idea from the system.

- **UI Screenshot:** `roadmap-central-dash6.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash6.webp))

- When you click View on an idea, you are taken to the detailed Idea View page. At the top of this page, you can see summary counters showing the total number of Attachments and Notes added to the idea. Below this, the Idea Details section displays information such as RoadMap, Category, Tab, Tab Status, Created Date, Created By, and the current Idea Status, which can be changed directly using the status toggle. The Description is displayed in full and can be edited if needed, and files can be uploaded in the Attachments section to support the idea with documents or references.
- The Notes section allows you to track additional comments or updates related to the idea. You can add a new note by entering text in the textarea and clicking the Add Note button. All added notes are listed below, where they can be edited or deleted as required. In the General view, you can review attachment and note counts, view uploaded files added from the frontend side, verify the assigned tab and category, and review the complete idea description. This structured layout ensures clear visibility, easy collaboration, and efficient management of ideas throughout the roadmap lifecycle.

- **UI Screenshot:** `roadmap-central-dash7.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash7.webp))

### RoadMap Central Website

- To open this page, you can copy the link either from the dashboard or from the roadmap section. The RoadMap Central website provides a public-facing interface where visitors can interact with your roadmaps and submit new ideas. The header section displays your configured logo, RoadMap name, description, and language dropdown.
- RoadMap Phases section shows the tab name of the roadmap. Each tab contain it’s category with its idea count.

- **UI Screenshot:** `roadmap-central-dash8.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash8.webp))

- After clicking on any category, it navigates to the category section, which shows Category Name, idea count, and a button for adding a new idea to that category. It shows four filters to find a specific idea. Each idea shows the name of the idea, description, status, and createdby name.
- To create the new idea, click on the ‘Add Idea’ button, and a pop-up opens, fill value like idea title, description, priority level, and attachment, and then click on the submit idea button.
- After clicking on any idea, you navigate to the detailed page of the idea, which shows the idea name, description, status, createdby name, created at date, and category. Then it shows attachments and notes attach with idea.
- The website layout and functionality depend entirely on the configurations you set up in the roadmap management sections, ensuring consistency between your admin settings and public presentation.

- **UI Screenshot:** `roadmap-central-dash9.webp` — roadmap central ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash9.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (9 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 11 product screenshots and 9 documentation screenshots, RoadMap Central features one of the richest dual-sided interfaces in the suite. The admin Dashboard displays a welcome banner with quick copy-link, four summary metric cards, and a Show Roadmaps table; the Edit screen employs an 8-tab configuration sidebar paired with a live frontend preview canvas; System Setup uses drag-handle ('::') sortable tables; and the public website mirrors modern SaaS feedback portals with tabbed phase strips, category cards with counts, four filter controls, and modal idea submission.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | RoadMap Central Dashboard | `roadmap-central-dash1.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash1.webp) |
| 2 | Manage RoadMaps | `roadmap-central-dash2.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash2.webp) |
| 3 | 7. System Setup | `roadmap-central-dash3.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash3.webp) |
| 4 | Status and Category Management | `roadmap-central-dash4.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash4.webp) |
| 5 | 8. Cookie Settings | `roadmap-central-dash5.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash5.webp) |
| 6 | Ideas Management | `roadmap-central-dash6.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash6.webp) |
| 7 | Ideas Management | `roadmap-central-dash7.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash7.webp) |
| 8 | RoadMap Central Website | `roadmap-central-dash8.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash8.webp) |
| 9 | RoadMap Central Website | `roadmap-central-dash9.webp` | roadmap central | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/roadmap-central-dash/roadmap-central-dash9.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 May 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in RoadMap Central Add-on : RoadMap Central Updated
- **v5.8** (January 28th 2025) [Updated]: Add-on : RoadMap Central Updated
- **v4.1** (May 17th 2024) [Added]: Add-on : RoadMap Central Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Sanitize Custom JavaScript/CSS Injection and Enforce Spam Protection on Public Add Idea

Allowing arbitrary Custom JavaScript and unauthenticated public 'Add Idea' file uploads exposes tenants to stored XSS, malicious file hosting, and spam flooding. Enforce Content Security Policy (CSP) sandboxing/sub-domain isolation for custom scripts, add Cloudflare Turnstile/CAPTCHA plus moderation queues (defaulting public submissions to Inactive until approved), and restrict attachment MIME types.

### 6.2 [Workflow & Automation] Add Public Upvoting, Subscriber Changelog Alerts, and One-Click Promotion to Project Tasks

While Roadmap Central references Project/Sales cross-modules, there is no automated bridge turning an approved roadmap idea into an executable Project milestone or task, nor public upvoting to quantify demand. Add authenticated/email-verified upvoting, automatic subscriber notifications when an idea's Status changes, and a 'Promote to Project Task' action syncing completion status back to the roadmap.

### 6.3 [Architecture & API] Support Custom Domains (CNAME) with Automated TLS Alongside Slug URLs

Roadmaps currently live only under path-based tenant slugs. Supporting custom CNAME mappings (e.g., roadmap.company.com) with automated SSL provisioning makes the PWA and SEO settings far more effective for external SaaS branding.

### 6.4 [Master HRMS Integration] Adapt into an Internal HR Transformation & Employee Policy Roadmap Portal

In Master HRMS, leverage the tabbed phase/category/status roadmap engine internally (authenticated behind SSO rather than public) so HR leaders can publish annual People & Culture initiatives, benefits rollouts, and HRIS feature pipelines while linking accepted employee Suggestion Box ideas directly onto roadmap phases.
