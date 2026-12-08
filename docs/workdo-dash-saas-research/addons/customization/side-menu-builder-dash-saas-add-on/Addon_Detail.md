# Side Menu Builder — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/side-menu-builder-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Side Menu Builder – Dash SaaS Add-On
- **Headline (H1):** Custom Navigation Menu Builder for Role-Based Layouts
- **Category:** Customization | **Price:** $39 | **Sales:** 202 | **Rating:** 4.8/5 (13 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SideMenuBuilder
- **Add-On Documentation Link:** https://workdo.io/documents/side-menu-builder-integration-in-dash-saas/

### Product Summary
The Side Menu Builder lets super admins and company users create and manage sidebar menus easily. You can add main menus or submenus with specific links, icons, and window settings. Super admin menus can be shared across all companies, while company users manage their own. It helps keep navigation clear, organized, and easy to use.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Menu Configuration & Management Platform

Easily create and manage custom side menus within your system. Admins can add both Main Menus and Sub Menus with defined names, link types, and display options. Company-side users can tailor menus specific to their needs, while Super Admins can enable global menus across all companies by toggling the "Available in all companies" option. Customize icon, position, and visibility preferences with just a few clicks. All created menus instantly reflect in the system’s sidebar for quick access.

**Section Visuals:** `side-menu-builder-dash-gif.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash-gif.webp))

### 2.2 Manage Side Menu Builder

The Side Menu Builder helps you create and manage your application’s sidebar easily. You can start by clicking the Create button to add a new menu. After creating it, you can edit the menu whenever needed or delete it if it's no longer required. Both super admin and company users can create menus from their respective logins. If a menu is created and enabled from the super admin side, it becomes visible to all companies in the system. This helps in maintaining consistent navigation where needed, while still allowing each company to build their own sidebar.

**Section Visuals:** `side-menu-builder-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash2.webp))

### 2.3 Purpose of Side Menu Builder

The main purpose of the Side Menu Builder is to help users reach important pages or actions quickly and easily. Instead of using general or basic navigation, this tool allows you to set up direct links to specific sections, features, or external sites. Whether it's a form, a report, or a frequently used page, users can access it with just one click from the side menu. This saves time and reduces confusion, especially in larger systems with many options. It also helps improve the overall experience by keeping navigation clean, simple, and focused on what really matters to the user.

**Section Visuals:** `side-menu-builder-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash3.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 5 product images and 2 doc screenshots, Side Menu Builder provides a clean administrative table (Title, URL, Type, Visibility, Order, Status, Actions) with search and a concise modal/form featuring radio switches for Main/Sub menu, icon picker, and conditional Link Type controls. Its visual payoff occurs directly inside the host application's left navigation rail and embedded iFrame content panes.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `side-menu-builder-dash-banner.webp` | Side Menu Builder | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash-banner.webp) |
| 2 | `feature` | `side-menu-builder-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash1.webp) |
| 3 | `feature` | `side-menu-builder-dash-gif.webp` | Menu Configuration & Management Platform | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash-gif.webp) |
| 4 | `feature` | `side-menu-builder-dash2.webp` | Manage Side Menu Builder | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash2.webp) |
| 5 | `feature` | `side-menu-builder-dash3.webp` | Purpose of Side Menu Builder | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/side-menu-builder-dash/side-menu-builder-dash3.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Menu Type & Link Type Dynamic Form Switching | Admin selects Main Menu vs Sub Menu and picks Hash Link, External Link, Internal Link, or Embedded iFrame | Conditionally shows parent-menu picker (for Sub Menu) and tailors URL/route validation rules and window-open controls for the chosen Link Type | Adapts the form fields to accept internal route paths, full external URLs, or iframe embed sources cleanly |
| Unique Menu Identifier Validation & Persistence | Admin submits the Create Menu form with Name, Menu Identifier, Order, Visibility, and Link configuration | Validates Menu Identifier uniqueness within the tenant/global scope, saves menu metadata, and clears cached sidebar menu trees | Appends the menu to the 7-column Manage Menu Builder table (Title, URL, Type, Visibility, Order, Status, Actions) and injects the item into the live sidebar |
| Multi-Tenant Scope Resolution at Sidebar Render | A company user loads any WorkDo Dash SaaS workspace screen | Merges core platform menus, Super Admin shared global menus, and the active tenant's Company menus sorted by Order and filtered by Status/Visibility | Renders a unified, ordered sidebar with custom icons and expandable submenus |
| Embedded iFrame Viewport Execution | User clicks a custom sidebar item configured as Embedded iFrame | Routes to the internal iframe container view and loads the configured external URL inside the main workspace content frame | Displays the external web application or dashboard seamlessly inside the WorkDo navigation chrome |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (15 extracted of 13)
- **Diego Ferreira** (2025-09-04) : Flexible configuration options for every industry
- **Diego Ferreira** (2025-09-04) : Flexible configuration options for every industry
- **Diego Martinez** (2025-08-13) : Very flexible and easy to adapt
- **Diego Martinez** (2025-08-13) : Very flexible and easy to adapt
- **Carla Fonseca** (2025-06-24) : Code quality is excellent and maintainable
- **Carla Fonseca** (2025-06-24) : Code quality is excellent and maintainable
- **Teresa Marques** (2025-05-20) : Very responsive and fast interface
- **Teresa Marques** (2025-05-20) : Very responsive and fast interface
- **Alice Moretti** (2025-02-26) : Las funciones están bien explicadas y son fáciles de usar
- **Alice Moretti** (2025-02-26) : Las funciones están bien explicadas y son fáciles de usar
- **Daryan** (2025-01-29) : Customer support is quick and friendly
- **Daryan** (2025-01-29) : Customer support is quick and friendly
- **danielhellene** (2024-11-12) : Just amazing!
- **danielhellene** (2024-11-12) : Just amazing!
- **pog368401** (2024-10-26) : Good for design, features and support quality.


---

## 6. Related Add-Ons Featured on Page

- **WordPress (WooCommerce)** (`wordpress-woocommerce-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/wordpress-woocommerce-dash-saas-add-on/)
- **Requests** (`requests-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/requests-dash-saas-add-on/)
- **Vehicle Booking Management** (`vehicle-booking-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vehicle-booking-management-dash-saas-add-on/)
- **Office Equipment Management** (`office-equipment-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/office-equipment-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Harden Embedded iFrame Sandbox Policies, Validate URL Schemes & Restrict Per-Role Visibility (`Security & Compliance`)
Allowing arbitrary External Links or Embedded iFrames without URL scheme sanitization (`javascript:` injection) or iframe `sandbox` attributes introduces XSS, clickjacking, and phishing risks, and global visibility ignores granular RBAC. Enforce `https://`-only URLs, strict iframe `sandbox` + CSP `frame-src` allowlists, and explicit Role-Based visibility checklists (e.g., show Finance BI iframe only to CFO and Accountant roles).

### 2. Replace Manual Order Numbers with Drag-and-Drop Tree Builder & Live Sidebar Preview (`UX & UI`)
Managing nested Main/Sub menus via flat table rows and integer Order fields is error-prone when reorganizing large menus. Provide a drag-and-drop nested tree editor with live sidebar preview, ability to hide/rename default system menus, and quick validation testing for Internal Links and iFrame `X-Frame-Options` compatibility.

### 3. Support Dynamic Route Context Parameters & SSO Token Passing for Embedded iFrames (`Architecture & API`)
Static iFrame URLs force users to re-authenticate inside embedded BI dashboards or intranets. Support signed short-lived JWT/OIDC handoff parameters and template placeholders (`?tenant={{company_id}}&role={{role}}`) plus per-plan Super Admin menu targeting (so Enterprise plans see different menus than Starter plans).

### 4. Enable Role-Tailored Employee Self-Service vs HR Admin Navigation Profiles (`Master HRMS Integration`)
In Master HRMS, use a role-aware Navigation Builder so HR Admins can curate clean, simplified sidebars for frontline employees (e.g., embedding payroll tax calculators, health-insurance portals, or company wiki links directly into the ESS sidebar) while keeping advanced Admin and Finance modules hidden.
