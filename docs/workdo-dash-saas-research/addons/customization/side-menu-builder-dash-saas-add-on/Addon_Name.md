# Side Menu Builder — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Side Menu Builder |
| **Full Marketplace Title** | Side Menu Builder – Dash SaaS Add-On |
| **SEO Positioning Headline** | Custom Navigation Menu Builder for Role-Based Layouts |
| **Slug / Product ID** | `side-menu-builder-dash-saas-add-on` (WP ID: `4354`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #16 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 202 sales · 4.8/5 (13 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 October 2023 |
| **Last Updated** | 23 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/side-menu-builder-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/side-menu-builder-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SideMenuBuilder |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 4 Sections · 482 Words |

---

## 2. Core Add-On Function

Gives Super Admins and Company Administrators direct control over WorkDo Dash SaaS's left sidebar navigation structure, allowing them to add custom Main Menus and nested Sub Menus without modifying application code. Supporting four link behaviors (Hash Link, Internal Link, External Link, and Embedded iFrame) along with global Super Admin distribution versus tenant-scoped company menus, it transforms the ERP shell into an extensible enterprise portal that can surface key internal routes or embed external BI dashboards and web tools seamlessly.

### Primary Roles & Actors
- **Super Admin (Global Platform Shell Configurator)**
- **Company Administrator (Tenant Workspace Configurator)**
- **Workspace End Users**

### Key Functional Capabilities
- Two-tier scoping model: Super Admins create global sidebar menus shared across all tenant companies, while Company users create and manage private workspace-specific menus
- Hierarchical menu authoring supporting Main Menu and nested Sub Menu radio-button selection with custom Name, unique Menu Identifier, icon, display Order, Visibility, and Status controls
- Four flexible Link Type behaviors: Hash Link (parent container/anchor), Internal Link (direct WorkDo route shortcut), External Link (outbound URL with window/target behavior), and Embedded iFrame (render third-party web apps inside the WorkDo viewport)
- Searchable Manage Menu Builder table displaying Title, URL, Type, Visibility, Order, Status, and Actions (Create, Edit, Delete)

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Super Admins (for global navigation) or Company Admins (for tenant-specific navigation) open Manage Menu Builder and click Create. They select Main Menu or Sub Menu via radio buttons, enter the display Name and unique Menu Identifier, pick a sidebar icon, set display Order and Visibility/Status, and choose one of four Link Types: Hash Link (for collapsible parent menus), Internal Link (entering an application route path), External Link (entering an external website URL and window open preference), or Embedded iFrame (rendering an external URL directly inside the WorkDo shell). Upon saving, the navigation builder persists the menu definition and immediately updates the application's rendered sidebar so users across all companies (for Super Admin items) or within that tenant (for Company items) can reach priority pages, shortcuts, or embedded external applications in one click.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Menu Type & Link Type Dynamic Form Switching | Admin selects Main Menu vs Sub Menu and picks Hash Link, External Link, Internal Link, or Embedded iFrame | Conditionally shows parent-menu picker (for Sub Menu) and tailors URL/route validation rules and window-open controls for the chosen Link Type | Adapts the form fields to accept internal route paths, full external URLs, or iframe embed sources cleanly |
| Unique Menu Identifier Validation & Persistence | Admin submits the Create Menu form with Name, Menu Identifier, Order, Visibility, and Link configuration | Validates Menu Identifier uniqueness within the tenant/global scope, saves menu metadata, and clears cached sidebar menu trees | Appends the menu to the 7-column Manage Menu Builder table (Title, URL, Type, Visibility, Order, Status, Actions) and injects the item into the live sidebar |
| Multi-Tenant Scope Resolution at Sidebar Render | A company user loads any WorkDo Dash SaaS workspace screen | Merges core platform menus, Super Admin shared global menus, and the active tenant's Company menus sorted by Order and filtered by Status/Visibility | Renders a unified, ordered sidebar with custom icons and expandable submenus |
| Embedded iFrame Viewport Execution | User clicks a custom sidebar item configured as Embedded iFrame | Routes to the internal iframe container view and loads the configured external URL inside the main workspace content frame | Displays the external web application or dashboard seamlessly inside the WorkDo navigation chrome |


---

## 5. Changelog & Version History

- **Published:** 09 October 2023 | **Last Updated:** 23 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Side Menu Builder Add-on : Side Menu Builder Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Side Menu Builder Updated |
| `v2.9` | October 12th 2023 | Added | Add-on : Side Menu Builder Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Harden Embedded iFrame Sandbox Policies, Validate URL Schemes & Restrict Per-Role Visibility**
   Allowing arbitrary External Links or Embedded iFrames without URL scheme sanitization (`javascript:` injection) or iframe `sandbox` attributes introduces XSS, clickjacking, and phishing risks, and global visibility ignores granular RBAC. Enforce `https://`-only URLs, strict iframe `sandbox` + CSP `frame-src` allowlists, and explicit Role-Based visibility checklists (e.g., show Finance BI iframe only to CFO and Accountant roles).

2. **[UX & UI] Replace Manual Order Numbers with Drag-and-Drop Tree Builder & Live Sidebar Preview**
   Managing nested Main/Sub menus via flat table rows and integer Order fields is error-prone when reorganizing large menus. Provide a drag-and-drop nested tree editor with live sidebar preview, ability to hide/rename default system menus, and quick validation testing for Internal Links and iFrame `X-Frame-Options` compatibility.

3. **[Architecture & API] Support Dynamic Route Context Parameters & SSO Token Passing for Embedded iFrames**
   Static iFrame URLs force users to re-authenticate inside embedded BI dashboards or intranets. Support signed short-lived JWT/OIDC handoff parameters and template placeholders (`?tenant={{company_id}}&role={{role}}`) plus per-plan Super Admin menu targeting (so Enterprise plans see different menus than Starter plans).

4. **[Master HRMS Integration] Enable Role-Tailored Employee Self-Service vs HR Admin Navigation Profiles**
   In Master HRMS, use a role-aware Navigation Builder so HR Admins can curate clean, simplified sidebars for frontline employees (e.g., embedding payroll tax calculators, health-insurance portals, or company wiki links directly into the ESS sidebar) while keeping advanced Admin and Finance modules hidden.
