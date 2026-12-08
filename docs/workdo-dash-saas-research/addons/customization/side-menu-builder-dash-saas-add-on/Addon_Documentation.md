# Side Menu Builder — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/side-menu-builder-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Side Menu Builder – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and customize side menus and navigation in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/side-menu-builder-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SideMenuBuilder |
| **Documented Sections** | 4 |
| **Documentation Word Count** | 482 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Search |

---

## 2. End-to-End Functional Flow Explanation

Super Admins (for global navigation) or Company Admins (for tenant-specific navigation) open Manage Menu Builder and click Create. They select Main Menu or Sub Menu via radio buttons, enter the display Name and unique Menu Identifier, pick a sidebar icon, set display Order and Visibility/Status, and choose one of four Link Types: Hash Link (for collapsible parent menus), Internal Link (entering an application route path), External Link (entering an external website URL and window open preference), or Embedded iFrame (rendering an external URL directly inside the WorkDo shell). Upon saving, the navigation builder persists the menu definition and immediately updates the application's rendered sidebar so users across all companies (for Super Admin items) or within that tenant (for Company items) can reach priority pages, shortcuts, or embedded external applications in one click.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Super Admin or Company Admin Opens Manage Menu Builder"] --> B["Choose Hierarchy Type: Main Menu or Sub Menu"]
  B --> C["Enter Name, Unique Identifier, Icon, Order & Visibility"]
  C --> D{"Select Link Type"}
  D -->|"Hash / Internal"| E["Bind Anchor or Internal System Route Path"]
  D -->|"External"| F["Configure External URL & Window Target"]
  D -->|"Embedded iFrame"| G["Bind External App URL for In-Shell Rendering"]
  E --> H["Persist Menu & Dynamically Render in Left Sidebar"]
  F --> H
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Menu Type & Link Type Dynamic Form Switching | Admin selects Main Menu vs Sub Menu and picks Hash Link, External Link, Internal Link, or Embedded iFrame | Conditionally shows parent-menu picker (for Sub Menu) and tailors URL/route validation rules and window-open controls for the chosen Link Type | Adapts the form fields to accept internal route paths, full external URLs, or iframe embed sources cleanly |
| Unique Menu Identifier Validation & Persistence | Admin submits the Create Menu form with Name, Menu Identifier, Order, Visibility, and Link configuration | Validates Menu Identifier uniqueness within the tenant/global scope, saves menu metadata, and clears cached sidebar menu trees | Appends the menu to the 7-column Manage Menu Builder table (Title, URL, Type, Visibility, Order, Status, Actions) and injects the item into the live sidebar |
| Multi-Tenant Scope Resolution at Sidebar Render | A company user loads any WorkDo Dash SaaS workspace screen | Merges core platform menus, Super Admin shared global menus, and the active tenant's Company menus sorted by Order and filtered by Status/Visibility | Renders a unified, ordered sidebar with custom icons and expandable submenus |
| Embedded iFrame Viewport Execution | User clicks a custom sidebar item configured as Embedded iFrame | Routes to the internal iframe container view and loads the configured external URL inside the main workspace content frame | Displays the external web application or dashboard seamlessly inside the WorkDo navigation chrome |


### Documented Data Table Schemas
- **Columns:** Title, URL, Type, Visibility, Order, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Side Menu Builder Add-On allows Admin and company users to create and manage customized side menus within the software. It provides a flexible interface to build both main menus and submenus, set link types, control how menu items open, and assign icons. This Add-On helps organize navigation efficiently by enabling menu options that suit the company’s needs. Here you will learn how to use each feature of the Side Menu Builder Add-On for both Admin and company logins, ensuring smooth menu configuration and management.

### How to Install the Add-On?

To Set Up the Side Menu Builder Add-On, you can follow this link: Setup Add-On.

### How To Use The Side Menu Builder Add-On?


#### Manage Menu Builder

The Side Menu Builder allows super admins to create and customize the sidebar navigation menu structure for the entire system. When creating a menu, you can choose between two types using radio buttons: Main Menu or Sub Menu.

If you select the Main menu:

- Enter the menu Name and Menu Identifier (unique system identifier)
- Select a Link Type from four options: Hash Link, External Link, Internal Link, or Embedded iFrame
- If you select External Link, you can add external URLs in the Link field
- If you select Internal Link, you can add internal system route paths in the Link field
- If you select Embedded iFrame, an iFrame Code field will appear where you can paste your embed code
- Set the Position (numeric value) to determine the menu’s order in the sidebar
- Use the icon selector to choose an Icon for the Primary Menu by searching or browsing available icons
- Enable the Make it Global toggle to make this menu available across all companies in the system

If you select Sub menu:

- Select the parent Main Menu from the dropdown (only shows previously created main menus)
- Enter the sub menu Name and Menu Identifier (unique system identifier)
- Select a Link Type from four options: Hash Link, External Link, Internal Link, or Embedded iFrame
- If you select External Link, you can add external URLs in the Link field
- If you select Internal Link, you can add internal system route paths in the Link field
- If you select Embedded iFrame, an iFrame Code field will appear where you can paste your embed code
- Set the Position (numeric value) to determine the sub-menu’s order under its parent menu
- Enable the Make it Global toggle to make this sub-menu available across all companies in the system

- **UI Screenshot:** `side-menu-builder-dash1.webp` — side menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/side-menu-builder-dash/side-menu-builder-dash1.webp))

- The Manage Custom Menus page displays a table of menus with columns for Title, URL, Type, Visibility, Order, Status, and Actions. In the Actions column, you can use the edit option to modify the menu and the delete option to remove it.
- Use the Search bar to find a specific menu, and apply filters using the Type dropdown (Internal, External, Hash, Iframe), Visibility dropdown (Personal, Global), and Status dropdown (Active, Inactive) to narrow the results.

- **UI Screenshot:** `side-menu-builder-dash2.webp` — side menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/side-menu-builder-dash/side-menu-builder-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product images and 2 doc screenshots, Side Menu Builder provides a clean administrative table (Title, URL, Type, Visibility, Order, Status, Actions) with search and a concise modal/form featuring radio switches for Main/Sub menu, icon picker, and conditional Link Type controls. Its visual payoff occurs directly inside the host application's left navigation rail and embedded iFrame content panes.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Menu Builder | `side-menu-builder-dash1.webp` | side menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/side-menu-builder-dash/side-menu-builder-dash1.webp) |
| 2 | Manage Menu Builder | `side-menu-builder-dash2.webp` | side menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/side-menu-builder-dash/side-menu-builder-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 October 2023 | **Last Update:** 23 July 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Side Menu Builder Add-on : Side Menu Builder Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Side Menu Builder Updated
- **v2.9** (October 12th 2023) [Added]: Add-on : Side Menu Builder Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Harden Embedded iFrame Sandbox Policies, Validate URL Schemes & Restrict Per-Role Visibility

Allowing arbitrary External Links or Embedded iFrames without URL scheme sanitization (`javascript:` injection) or iframe `sandbox` attributes introduces XSS, clickjacking, and phishing risks, and global visibility ignores granular RBAC. Enforce `https://`-only URLs, strict iframe `sandbox` + CSP `frame-src` allowlists, and explicit Role-Based visibility checklists (e.g., show Finance BI iframe only to CFO and Accountant roles).

### 6.2 [UX & UI] Replace Manual Order Numbers with Drag-and-Drop Tree Builder & Live Sidebar Preview

Managing nested Main/Sub menus via flat table rows and integer Order fields is error-prone when reorganizing large menus. Provide a drag-and-drop nested tree editor with live sidebar preview, ability to hide/rename default system menus, and quick validation testing for Internal Links and iFrame `X-Frame-Options` compatibility.

### 6.3 [Architecture & API] Support Dynamic Route Context Parameters & SSO Token Passing for Embedded iFrames

Static iFrame URLs force users to re-authenticate inside embedded BI dashboards or intranets. Support signed short-lived JWT/OIDC handoff parameters and template placeholders (`?tenant={{company_id}}&role={{role}}`) plus per-plan Super Admin menu targeting (so Enterprise plans see different menus than Starter plans).

### 6.4 [Master HRMS Integration] Enable Role-Tailored Employee Self-Service vs HR Admin Navigation Profiles

In Master HRMS, use a role-aware Navigation Builder so HR Admins can curate clean, simplified sidebars for frontline employees (e.g., embedding payroll tax calculators, health-insurance portals, or company wiki links directly into the ESS sidebar) while keeping advanced Admin and Finance modules hidden.
