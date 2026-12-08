# HubSpot — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/hubspot-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | HubSpot – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync contacts, deals, and CRM data with HubSpot in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/hubspot-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HubSpot |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 559 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Account, CRM, Workspace, Deal |
| **Detected UI Actions** | Save Changes, Create, Kanban |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in HubSpot by creating a Private App and generating a scoped Access Token, then navigating inside Dash SaaS to Settings -> HubSpot Settings, pasting the Access Token, enabling the Enable/Disable visibility toggle, and clicking Save. Once active (and with the Product & Service prerequisite module enabled), two embedded HubSpot entry points unlock: under Products & Services -> Items, clicking the HubSpot button opens the HubSpot Products & Services table where staff view synced catalog records (HubSpot ID, SKU, sale/purchase price, status) or click Create to add new items; under CRM -> Deals, HubSpot deals surface alongside native deals in both List and Kanban views, while clicking the HubSpot button opens the Synchronize Deals screen to inspect synced HubSpot deals or create new client-linked deals directly from Dash SaaS.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Generate HubSpot Private App Access Token"] --> B["Open Settings HubSpot and Enable Toggle"]
  B --> C["Save Token to Unlock Items and CRM Hooks"]
  C --> D{"Select Workspace Entry Point"}
  D -->|"Product & Service Items"| E["Click HubSpot Button to View or Create Products"]
  D -->|"CRM Deals List or Kanban"| F["Click HubSpot Button to View or Create Deals"]
  E --> G["Sync Product SKU Pricing Tax and Category"]
  F --> H["Sync Deal Name Price Stage Clients via HubSpot API"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| HubSpot Integration Activation | Admin enters HubSpot Access Token, flips the Enable/Disable toggle ON, and clicks Save Changes | Stores the HubSpot Private App token in workspace settings and enables conditional UI injection flags for Product & Service and CRM | Displays saved confirmation and renders the HubSpot action button inside Items and CRM Deals |
| HubSpot Integration Deactivation | Admin switches the Enable/Disable toggle OFF in HubSpot Settings | Disables integration visibility flags without wiping historical local records | Hides HubSpot buttons and synced views from Products & Services -> Items and CRM -> Deals |
| HubSpot Products & Services Listing & Creation | User clicks the HubSpot button under Products & Services -> Items or submits the Create Item form (name, SKU, tax, category, descriptions) | Calls HubSpot CRM v3 Products API to fetch/create product objects and maps HubSpot ID, SKU, sale price, purchase price, type, and status | Populates the HubSpot Products table or inserts the newly created product into both Dash SaaS and HubSpot |
| CRM Deals Kanban & Synchronize View | Sales user opens CRM -> Deals (List or Kanban view) and clicks the HubSpot button or creates a new deal with price, phone, and clients | Queries or writes via HubSpot Deals API, mapping deal name, amount/price, pipeline stage, status, created date, and client associations | Displays synchronized HubSpot deals inside both List/Kanban CRM boards and the HubSpot Synchronize Deals table |
| Missing Prerequisite or Scope Error | Admin enables HubSpot without the Product & Service module active, or uses a Private App token missing crm.objects.deals.write / e-commerce scopes | Dependency check hides/blocks the Items path or HubSpot API returns HTTP 403 MISSING_SCOPES | Products management remains unavailable or sync request fails until prerequisite module and exact HubSpot scopes are granted |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The HubSpot Add-On connects your HubSpot account with your platform, bringing your CRM data into one centralized workspace. This integration allows you to access and manage HubSpot products, services, and deals directly from your platform. You can synchronize information between systems, create new items and deals, and maintain consistency across your business operations without switching between different applications.

### How To Install HubSpot Add-On?

To Set Up the Hubspot Add-On you can follow this link: Setup Add-On.

### Settings Configuration

- Navigate to Settings, find Settings, and click on HubSpot Settings to access the configuration page for your HubSpot integration.
- You’ll need to enter your Access Token generated from your HubSpot account to establish the connection between platforms.
- The Enable/Disable Toggle controls the visibility and functionality of HubSpot in your system. When turned off, HubSpot will not appear in your Items and Deals inside the CRM module sections. When turned on and properly configured, HubSpot will be accessible from the Items and Deals inside the CRM module.
- In the Access Token field, paste the token generated from your HubSpot account. This security key allows your platform to securely connect with your HubSpot data.
- Click Save Changes after entering your information to complete the setup process and activate the integration.

- **UI Screenshot:** `hubspot-dash1.webp` — hubspot ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash1.webp))

### Products and Services Management

> [!NOTE]
> Note: This Add-On is dependent on the Product & Service.

- Navigate to Products & services -> Items from the side menu.
- Click on the “HubSpot” button in the Items section to open the HubSpot Products & Services page, where you can view all products from your HubSpot account.
- Each product displays important information, including HubSpot ID, name, SKU, sale price, purchase price, type, and status for easy identification and management.
- To add a new item, click the “Create” button to open the item creation form, where you can enter all product details, including name, SKU, tax, category, short description, description, sale price, purchase price, unit, quantity, image, and warehouse.
- After creating an item, it will appear in your Items list, and its status will automatically change from “Unmatched” to “Matched” to indicate successful synchronization.
- You can edit or delete existing items directly from the Items under “Products & services” section using the provided management tools.
- The + (plus) button changes to a synchronize button after item creation, allowing you to update information between systems when changes are made.

- **UI Screenshot:** `hubspot-dash2.webp` — hubspot ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash2.webp))

- **UI Screenshot:** `hubspot-dash3.webp` — hubspot ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash3.webp))

### Deals Management

- Navigate to CRM -> Deals from the side menu.
- HubSpot deals appear in both List view and Kanban view within the CRM module, marked with the HubSpot button for easy identification.
- Click on the HubSpot button in the Deals section to open the HubSpot Synchronize Deals page, where you can view all deals from your HubSpot account, including HubSpot ID, name, price, stage, status, and created At date.
- To add a new deal, click the “Create” button to open the deal creation form, where you can enter the deal name, price, phone number, and select clients associated with the deal.
- After adding a deal, it will appear in both the Deals inside the CRM module and in the client profile that you selected during creation.
- You can modify or remove deals using the edit and delete options available in the CRM Deals section.
- Once a deal is successfully added, its status changes from “Unmatched” to “Matched”, and the +(plus) button converts to a synchronize button for future updates.

- **UI Screenshot:** `hubspot-dash4.webp` — hubspot ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash4.webp))

- **UI Screenshot:** `hubspot-dash5.webp` — hubspot ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 9 product screenshots and 5 documentation images, HubSpot is tightly woven into existing Dash SaaS modules rather than isolated in a silo. Beyond its clean Settings card (toggle + Access Token), it adds branded HubSpot action buttons inside the Products & Services Items toolbar and the CRM Deals List/Kanban header, opening dedicated synchronized data tables and creation modals. Because v6.0 added HubSpot Support Ticket support while docs still highlight Items and Deals, field-mapping tables, webhook sync-status indicators, and conflict-resolution screens are notably absent.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `hubspot-dash1.webp` | hubspot | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash1.webp) |
| 2 | Products and Services Management | `hubspot-dash2.webp` | hubspot | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash2.webp) |
| 3 | Products and Services Management | `hubspot-dash3.webp` | hubspot | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash3.webp) |
| 4 | Deals Management | `hubspot-dash4.webp` | hubspot | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash4.webp) |
| 5 | Deals Management | `hubspot-dash5.webp` | hubspot | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 October 2023 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.0** (March 3rd 2025) [Added]: Add-on : Hubspot Support Ticket Added
- **v2.9** (October 12th 2023) [Added]: Add-on : Hubspot Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Bidirectional HubSpot Webhooks with Conflict Resolution & Delta Sync

Move from on-demand pull/push sync to event-driven HubSpot Webhooks (deal.propertyChange, product.creation, contact.merge) paired with an idempotent sync ledger showing last-synced timestamps, conflict diffs, and HubSpot rate-limit backoff (100 req/10s).

### 6.2 [Workflow & Automation] Automated Won-Deal to ERP Project, Invoice & Commission Trigger

Automatically trigger downstream ERP/HRMS workflows when a synced HubSpot Deal enters Closed-Won—creating a Dash Account Customer, generating a Sales Invoice/Retainer, provisioning a Project, and calculating Sales Commission payouts.

### 6.3 [UX & UI] Visual Pipeline Stage & Custom Property Field Mapper

Provide an interactive mapping screen in HubSpot Settings so admins can map multiple HubSpot Deal Pipelines, custom stages, tax codes, and custom properties directly onto Dash SaaS CRM stages and Kanban columns instead of relying on hardcoded mappings.

### 6.4 [Security & Compliance] Scope Verification Wizard & OAuth App Option

Add a Test Connection & Scope Audit check on save that inspects the Private App token against required HubSpot scopes (products, deals, contacts, tickets) and flags missing permissions immediately, while encrypting tokens with KMS and verifying HubSpot v3 webhook signatures.

### 6.5 [Master HRMS Integration] Sales Compensation, Headcount Planning & Client-Delivery Staffing Bridge

Connect synced HubSpot Deals directly to Master HRMS so Closed-Won enterprise deals trigger Sales Commission payroll accruals, feed forecasted staffing demand into Workforce/Headcount Planning, and link HubSpot Support Ticket load metrics to Support Team shift scheduling.
