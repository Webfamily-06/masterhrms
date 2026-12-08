# HubSpot — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | HubSpot |
| **Full Marketplace Title** | HubSpot – Dash SaaS Add-On |
| **SEO Positioning Headline** | HubSpot CRM Integration for Marketing and Sales Data |
| **Slug / Product ID** | `hubspot-dash-saas-add-on` (WP ID: `4497`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #151 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 24 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 October 2023 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/hubspot-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/hubspot-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HubSpot |
| **Captured Media Assets** | 9 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 559 Words |

---

## 2. Core Add-On Function

The HubSpot Add-On establishes a native CRM and product-catalog bridge between WorkDo Dash SaaS and an organization's HubSpot portal using a HubSpot Private App Access Token. Once enabled, it injects dedicated HubSpot sync entry points directly into Dash SaaS's Products & Services -> Items module and CRM -> Deals module (supporting both List and Kanban views), allowing commercial teams to inspect, synchronize, and create HubSpot products and deals from one unified ERP workspace. Priced as a premium $69 integration (24 sales) and expanded in v6.0 with HubSpot Support Ticket capability, it eliminates manual double-entry between marketing/sales pipelines and downstream ERP billing.

### Primary Roles & Actors
- **Workspace System Administrator**
- **HubSpot Portal Super Admin**
- **Sales / Account Executive**
- **Product Catalog / Operations Manager**
- **Customer Support Agent (via v6.0 Support Ticket expansion)**

### Key Functional Capabilities
- HubSpot Private App Access Token configuration paired with an Enable/Disable visibility toggle controlling HubSpot UI surfaces across Items and CRM Deals
- Products & Services integration (dependent on the Product & Service module) exposing a HubSpot button under Items displaying HubSpot ID, name, SKU, sale price, purchase price, type, and status
- Direct item creation form inside the HubSpot Items view capturing name, SKU, tax, category, short description, and full description
- CRM Deals integration rendering synced HubSpot deals inside both List view and Kanban board view with a dedicated HubSpot Synchronize Deals view showing HubSpot ID, name, price, stage, status, and created date
- In-portal HubSpot deal creation capturing deal name, price, phone number, and associated clients, plus v6.0 expansion supporting HubSpot Support Tickets

### Cross-Module Ecosystem Touchpoints
`Account` · `CRM` · `Workspace` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins in HubSpot by creating a Private App and generating a scoped Access Token, then navigating inside Dash SaaS to Settings -> HubSpot Settings, pasting the Access Token, enabling the Enable/Disable visibility toggle, and clicking Save. Once active (and with the Product & Service prerequisite module enabled), two embedded HubSpot entry points unlock: under Products & Services -> Items, clicking the HubSpot button opens the HubSpot Products & Services table where staff view synced catalog records (HubSpot ID, SKU, sale/purchase price, status) or click Create to add new items; under CRM -> Deals, HubSpot deals surface alongside native deals in both List and Kanban views, while clicking the HubSpot button opens the Synchronize Deals screen to inspect synced HubSpot deals or create new client-linked deals directly from Dash SaaS.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| HubSpot Integration Activation | Admin enters HubSpot Access Token, flips the Enable/Disable toggle ON, and clicks Save Changes | Stores the HubSpot Private App token in workspace settings and enables conditional UI injection flags for Product & Service and CRM | Displays saved confirmation and renders the HubSpot action button inside Items and CRM Deals |
| HubSpot Integration Deactivation | Admin switches the Enable/Disable toggle OFF in HubSpot Settings | Disables integration visibility flags without wiping historical local records | Hides HubSpot buttons and synced views from Products & Services -> Items and CRM -> Deals |
| HubSpot Products & Services Listing & Creation | User clicks the HubSpot button under Products & Services -> Items or submits the Create Item form (name, SKU, tax, category, descriptions) | Calls HubSpot CRM v3 Products API to fetch/create product objects and maps HubSpot ID, SKU, sale price, purchase price, type, and status | Populates the HubSpot Products table or inserts the newly created product into both Dash SaaS and HubSpot |
| CRM Deals Kanban & Synchronize View | Sales user opens CRM -> Deals (List or Kanban view) and clicks the HubSpot button or creates a new deal with price, phone, and clients | Queries or writes via HubSpot Deals API, mapping deal name, amount/price, pipeline stage, status, created date, and client associations | Displays synchronized HubSpot deals inside both List/Kanban CRM boards and the HubSpot Synchronize Deals table |
| Missing Prerequisite or Scope Error | Admin enables HubSpot without the Product & Service module active, or uses a Private App token missing crm.objects.deals.write / e-commerce scopes | Dependency check hides/blocks the Items path or HubSpot API returns HTTP 403 MISSING_SCOPES | Products management remains unavailable or sync request fails until prerequisite module and exact HubSpot scopes are granted |


---

## 5. Changelog & Version History

- **Published:** 11 October 2023 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.0` | March 3rd 2025 | Added | Add-on : Hubspot Support Ticket Added |
| `v2.9` | October 12th 2023 | Added | Add-on : Hubspot Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Bidirectional HubSpot Webhooks with Conflict Resolution & Delta Sync**
   Move from on-demand pull/push sync to event-driven HubSpot Webhooks (deal.propertyChange, product.creation, contact.merge) paired with an idempotent sync ledger showing last-synced timestamps, conflict diffs, and HubSpot rate-limit backoff (100 req/10s).

2. **[Workflow & Automation] Automated Won-Deal to ERP Project, Invoice & Commission Trigger**
   Automatically trigger downstream ERP/HRMS workflows when a synced HubSpot Deal enters Closed-Won—creating a Dash Account Customer, generating a Sales Invoice/Retainer, provisioning a Project, and calculating Sales Commission payouts.

3. **[UX & UI] Visual Pipeline Stage & Custom Property Field Mapper**
   Provide an interactive mapping screen in HubSpot Settings so admins can map multiple HubSpot Deal Pipelines, custom stages, tax codes, and custom properties directly onto Dash SaaS CRM stages and Kanban columns instead of relying on hardcoded mappings.

4. **[Security & Compliance] Scope Verification Wizard & OAuth App Option**
   Add a Test Connection & Scope Audit check on save that inspects the Private App token against required HubSpot scopes (products, deals, contacts, tickets) and flags missing permissions immediately, while encrypting tokens with KMS and verifying HubSpot v3 webhook signatures.

5. **[Master HRMS Integration] Sales Compensation, Headcount Planning & Client-Delivery Staffing Bridge**
   Connect synced HubSpot Deals directly to Master HRMS so Closed-Won enterprise deals trigger Sales Commission payroll accruals, feed forecasted staffing demand into Workforce/Headcount Planning, and link HubSpot Support Ticket load metrics to Support Team shift scheduling.
