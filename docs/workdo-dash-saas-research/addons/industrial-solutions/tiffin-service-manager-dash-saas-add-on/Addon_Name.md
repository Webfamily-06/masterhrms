# Tiffin Service Manager — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Tiffin Service Manager |
| **Full Marketplace Title** | Tiffin Service Manager – Dash SaaS Add-On |
| **SEO Positioning Headline** | Tiffin Service Management Software for Meal Subscriptions |
| **Slug / Product ID** | `tiffin-service-manager-dash-saas-add-on` (WP ID: `25615`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #306 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 August 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/tiffin-service-manager-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/tiffin-service-manager-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TiffinServiceManager |
| **Captured Media Assets** | 11 Product Images · 11 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 2201 Words |

---

## 2. Core Add-On Function

Streamlines daily meal-subscription and tiffin-box delivery businesses by structuring seven-day Morning/Afternoon/Evening meal plan menus, pincode-mapped delivery coverage areas, dedicated delivery personnel assignments, payment-gated subscriber activation, customer complaint resolution, and a real-time Today Service kitchen and dispatch command screen.

### Primary Roles & Actors
- **Tiffin Kitchen / Operations Manager**
- **Delivery Person / Area Rider (Core User)**
- **Subscription & Payment Clerk**
- **Customer Support / Complaint Handler**
- **Meal Subscriber / Customer**

### Key Functional Capabilities
- Tiffin Service Dashboard displaying three core KPI cards (Total Subscribers, Meal Plans, Delivery Persons), a 7-day Revenue & Deliveries trend chart, and an Approved vs. Rejected Payment Status Distribution chart
- Three-part System Setup defining Meal Types, categorized Meal Items (Main Course, Bread, etc.), and Pincode-mapped Delivery Areas with Active/Inactive Coverage Status
- Weekly Matrix Manage Meal Plans supporting Daily, Weekly, and Monthly duration types with explicit Morning, Afternoon, and Evening menu slot assignments for every day of the week
- Zone-owned Delivery Persons registry immutably bound to Core Users (preventing user reassignment after creation) capturing Assigned Area, Vehicle Number, and Active/Inactive status
- Payment-Gated Manage Subscribers & Auto-Generated Manage Payments workflow where subscriptions only activate once a Pending payment is explicitly Approved (tracking plan upgrade history and expiry dates)
- Accountable Manage Complaints (Late Delivery, Not Delivered, Wrong Item, Quality Issue, Other assigned directly to the responsible Delivery Person) plus the Today Service operational view summarizing active daily menus, subscriber headcounts, and Morning/Afternoon/Evening slot volume charts

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Operators configure Meal Types, categorized Meal Items, and Pincode-level Delivery Areas under System Setup, then build Daily/Weekly/Monthly Meal Plans with full 7-day Morning, Afternoon, and Evening menus. Admins bind Core Users to pincode zones and vehicle numbers in Delivery Persons and register Manage Customers. When enrolling a customer in Manage Subscribers (selecting Meal Plan, Delivery Person, and Bank Account), a Pending payment automatically spawns in Manage Payments—the subscription remains inactive until finance clicks Approve, immediately starting the plan and populating Today Service. Every morning, kitchen and dispatch teams open Today Service to view exact Morning/Afternoon/Evening menus and assigned subscriber counts per plan, while any service failures are logged and assigned to the responsible rider under Manage Complaints until resolved.

```mermaid
flowchart TD
  A["System Setup: Meal Types, Meal Items & Pincode Delivery Areas"] --> B["Build 7-Day Meal Plans (Morning/Afternoon/Evening Slots)"]
  B --> C["Register Customers & Assign Delivery Persons to Pincode Zones"]
  C --> D["Create Subscriber Plan to Auto-Spawn Pending Payment"]
  D --> E{"Payment Approval Gate"}
  E -->|"Approve"| F["Activate Subscription Immediately & Populate Today Service"]
  E -->|"Reject"| G["Keep Plan Inactive & Log Rejected Payment"]
  F --> H["Execute Daily Slot Dispatch & Track Rider-Assigned Complaints"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Weekly Meal Plan Scheduling | Kitchen manager assigns Morning, Afternoon, and Evening Meal Items across Monday-Sunday in Manage Meal Plans | Stores 21-slot weekly menu template tied to Meal Type, Duration Type, and Price without disrupting existing active plans | Active plan becomes selectable for subscriber enrollment and feeds daily menu items into Today Service |
| Immutable Rider Provisioning | Admin binds a Core User, Assigned Area, and Vehicle Number in Manage Delivery Persons | Locks User ID immutably upon save to protect historical delivery and complaint accountability | Delivery Person populates subscriber zone assignments and complaint ownership dropdowns |
| Payment-Gated Subscription Activation | Clerk creates or renews a subscription in Manage Subscribers, then clicks Approve on the auto-generated Pending payment in Manage Payments | Holds subscription inactive until Approved; on Approve, activates Start/Expiry window and updates Revenue & Payment Distribution charts | Subscriber Status activates immediately and customer count rolls into Today Service kitchen/dispatch totals |
| Daily Dispatch Rollup (Today Service) | Kitchen or dispatch lead opens Today Service for the current date | Matches today's day-of-week menu slots across all Active paid subscriptions and aggregates subscriber counts per plan and slot | Renders Today's Meal Service table (Morning/Afternoon/Evening items + Customer count) and slot-volume distribution chart |
| Rider-Accountable Complaint Resolution | Support logs a Complaint (Late Delivery, Not Delivered, Wrong Item, Quality Issue) linked to a Subscriber and Delivery Person | Tracks open-to-closed lifecycle with Complaint Date, Resolved Date, and assigned Delivery Person ownership | Filterable Manage Complaints queue exposes recurring rider or kitchen quality bottlenecks by Complaint Type |


---

## 5. Changelog & Version History

- **Published:** 27 August 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.5` | May 13th 2026 | Updated | Add-on : Tiffin Service Manager Updated |
| `v6.7` | August 27th 2025 | Added | Add-on : Tiffin Service Manager Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Subscriber Meal-Pause / Skip-a-Day Engine with Automatic Expiry Extension**
   Allow subscribers or admins to pause individual dates or slots (e.g., skipping Afternoon lunch while traveling before a cutoff time), automatically excluding paused meals from `Today Service` kitchen prep counts and extending `Expiry Date` by the exact skipped days.

2. **[Workflow & Automation] Returnable Tiffin-Box (Dabba) Deposit & Daily Empty-Container Tracking**
   Add reusable steel/insulated tiffin-box custody counters per Subscriber and Delivery Person (charging a refundable container deposit at signup and tracking daily empty-box pickups) to eliminate costly container shrinkage.

3. **[Architecture & API] Mobile Delivery Rider Route Manifest with GPS/Photo Proof-of-Delivery**
   Provide Delivery Persons a mobile route view grouped by Pincode and slot (Morning/Afternoon/Evening) with sequence-optimized stops, drop-off photo/OTP confirmation, and instant customer WhatsApp notifications to slash `Not Delivered` and `Late Delivery` complaints.

4. **[UX & UI] Customer Self-Service Menu Calendar, Renewal Links & Kitchen Prep Sheet Export**
   Add a customer web/WhatsApp portal for viewing weekly menus, requesting swaps (e.g., No Onion/Garlic/Spice preferences), and renewing expiring plans online, plus printable dish-level Kitchen Prep Sheets and container address stickers from `Today Service`.

5. **[Master HRMS Integration] Delivery Rider Fuel Allowances, Complaint-Linked SLA Bonuses & Kitchen Shifts**
   Connect Delivery Persons and kitchen cooks to Master HRMS Employee profiles so daily drop counts drive per-tiffin incentives and vehicle fuel reimbursements, while zero-complaint weeks trigger SLA bonuses in Master HRMS Payroll.
