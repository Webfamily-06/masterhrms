# Photo & Studio Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Photo & Studio Management |
| **Full Marketplace Title** | Photo & Studio Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Photo Studio Management Software for Client Shoot Booking |
| **Slug / Product ID** | `photo-studio-management-dash-saas-add-on` (WP ID: `21435`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #236 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 April 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/photo-studio-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/photo-studio-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PhotoStudioManagement |
| **Captured Media Assets** | 8 Product Images · 45 Documentation Screenshots |
| **Documentation Depth** | 29 Sections · 4158 Words |

---

## 2. Core Add-On Function

Delivers an integrated photography studio ERP and public-facing client booking storefront covering studio branding, portfolio showcasing, camera kit inventory, photographer team profiles, service catalogs, appointment booking, and payment tracking. It equips both studio administrators and individual photographers with dedicated dashboards to coordinate shoots, gear allocation, client inquiries, and revenue.

### Primary Roles & Actors
- **Studio Owner / Administrator**
- **Photographer / Studio Team Member**
- **Client / Shoot Customer**
- **Booking & Front-Desk Coordinator**

### Key Functional Capabilities
- Dual dashboards: Admin Photo & Studio Dashboard (QR booking code, Copy Link, Total Appointments, Total Revenue, Team Members, Pending count, Appointment Status donut) plus a dedicated Team Member Dashboard for personal assigned shoots
- Full 16-section Website CMS under System Setup managing logos, hero sliders, About/Tips, per-page titles, testimonials, categorized portfolio galleries, awards, media coverage, FAQs, contact cards, newsletter footer, and custom SEO-slug pages
- Camera Kits catalog with Equipment Types, Equipment Tags, Available/Unavailable status, imagery, and extensible key-value technical specifications rendered on the public Camera Kit showcase
- Team Member directory tied to Core User Management capturing profile photos, designation, experience, skills, hourly rate (Rate/Hour), and active availability
- Service catalog binding photography packages, prices, Service Categories, and required Camera Kits directly to homepage carousels and public booking cards
- End-to-end Appointment lifecycle (Pending, Scheduled, Completed, Cancelled), direct payment tracking, Contact Us inquiry capture, and Newsletter subscriber lists

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Studio admins start in System Setup by configuring website branding, homepage banners, portfolio gallery types, equipment types/tags, service categories, and custom pages. Next, they link Core Users as studio Team Members (with skills and hourly rates), register Camera Kits with technical specifications, and publish photography Services tied to categories and gear kits. Clients discover the studio via the QR code or shared URL, browse portfolio galleries and equipment, and submit bookings or contact inquiries. Admins assign team members to Appointments, track status transitions from Pending to Scheduled and Completed, reconcile associated Payments, while assigned photographers monitor their individual shoot workload on the Team Member Dashboard.

```mermaid
flowchart TD
  A["System Setup: Studio CMS, Taxonomies & Custom Pages"] --> B["Configure Team Members (from Users) & Camera Kits"]
  B --> C["Publish Photography Services Linked to Camera Kits"]
  C --> D["Share QR / Portal Link for Client Discovery & Booking"]
  D --> E["Create & Assign Appointment (Admin or Client)"]
  E --> F["Photographer Tracks Shoot on Team Member Dashboard"]
  F --> G["Update Appointment Status & Reconcile Payment"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Website & Taxonomy Publishing | Admin clicks Save Changes in Brand/Banner/Gallery/FAQ sections or activates Service Categories and Equipment Types | Updates CMS configuration records and toggles active taxonomy flags | Public website immediately updates header/footer branding, hero slider, portfolio/gear filter tabs, and service card badges |
| Team & Equipment Setup | Admin creates a Team Member from User Management dropdown or saves a Camera Kit with dynamic Specification rows | Binds system user ID to studio skills/hourly rate or stores structured gear metadata and availability state | Team member gains access to Team Member Dashboard; available Camera Kits appear in Manage Services selector and public Camera Kit page |
| Service Publication | Admin saves an Active service linking Price, Service Category, and Camera Kits | Associates pricing and gear dependencies to the storefront catalog | Service card renders on the Services page and homepage preview carousel ready for client booking |
| Appointment Assignment & Lifecycle | Client books a shoot or admin assigns a Team Member and changes Appointment status (Pending -> Scheduled -> Completed/Cancelled) | Links Appointment No to client, service, staff, and payment record and recalculates status aggregates | Updates both Admin Dashboard and Team Member Dashboard KPI cards and Appointment Status donut charts in real time |
| Lead & Subscriber Capture | Website visitor submits the Contact Us form or Footer Newsletter signup | Persists inquiry details or subscriber email with timestamp into backend lead tables | Entry becomes searchable and filterable by name/date in Contacts and Subscribers admin lists |


---

## 5. Changelog & Version History

- **Published:** 01 April 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Photo & Studio Management Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Photo & Studio Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Real-Time Resource & Camera Kit Conflict Prevention**
   Implement calendar-slot availability locking so booking a service that requires a specific Camera Kit or assigning a Photographer automatically checks overlapping shoot times and prevents double-booking gear or crew.

2. **[UX & UI] Post-Shoot Client Proofing Gallery & Digital Asset Delivery**
   Extend Completed appointments with a password-protected client proofing gallery supporting watermarked photo selection, retouching comments, and download gating upon final balance settlement.

3. **[Master HRMS Integration] Photographer Rate/Hour Timesheet & Commission Payroll Export**
   Connect Team Members' configured Rate/Hour and Completed shoot durations directly to Master HRMS Timesheets and Payroll so freelance and staff photographers are compensated accurately without manual re-entry.

4. **[Architecture & API] Two-Way Calendar Sync & Deposit Split Payments**
   Add iCal/Google Calendar sync for assigned Team Members and support retainer-deposit versus final-delivery split invoices integrated directly with the Core Account & Invoice ledger.

5. **[Security & Compliance] Digital Model Release & Shoot Contract E-Signatures**
   Embed automated client shoot contracts, copyright licensing clauses, and model release signature capture linked to each Appointment No before status can advance from Pending to Scheduled.
