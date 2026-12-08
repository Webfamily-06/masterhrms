# Childcare Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Childcare Management |
| **Full Marketplace Title** | Childcare Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Childcare Management Software for Nursery Administration |
| **Slug / Product ID** | `childcare-management-dash-saas-add-on` (WP ID: `9564`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #141 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 28 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 February 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/childcare-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/childcare-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ChildcareManagement |
| **Captured Media Assets** | 9 Product Images · 31 Documentation Screenshots |
| **Documentation Depth** | 36 Sections · 4151 Words |

---

## 2. Core Add-On Function

The Childcare Management add-on provides nurseries, preschools, and daycare centers with a triple-role operations and family-engagement suite serving Center Administrators, Childcare Staff, and Parents. It connects a fully customizable 13-panel public preschool website and online inquiry pipeline directly into parent/child enrollment, center-hours-bounded daily/bulk attendance, classroom/nutrition/activity scheduling, parent messaging, daily care reports, learning outcomes, and behavioral logs. Parents gain live peace-of-mind visibility into their children's check-in times and daily reports while staff manage documentation effortlessly from a dedicated educator dashboard.

### Primary Roles & Actors
- **Childcare Center Director / Admin**
- **Early Childhood Educator / Staff**
- **Parent / Legal Guardian**
- **Prospective Family / Inquirer**

### Key Functional Capabilities
- Triple-Role Dashboards: Company Dashboard (Copy Link, 7-day Present vs. Absent Attendance Trend, Today's Attendance), Parent Dashboard (Enrolled Children, Total Inquiries, real-time Today's Check-In Status), and Staff Dashboard (Daily Reports, Learning Outcomes, Behavioral Records, Recent 10 Reports)
- Operational System Setup governing Childcare Information (center Start/End Times validating attendance windows), Nutritions (multi-food meal plans), Activities (scheduled start/end slots), and Classes (Room Number, Capacity, Class Level, Date)
- 13-section public Nursery Website Theme Setup CMS (Brand, Banner, Social Links, Why Choose Us Features, Our Programs, What Makes Us Special Benefits, Testimonials, CTA, Mon-Sun Working Hours, Mission & Vision, Values, Facilities, About Us)
- Public Inquiry-to-Parent Automation tracking website inquiries through Pending/Approved/Rejected statuses with confirmation dates and auto-creating Parent profiles upon approval
- Child Profile lifecycle linking parents, classes, nutrition, daily/bulk clock-in/out attendance, parent-child communications, daily staff care reports, learning outcomes, and behavioral observation logs

### Cross-Module Ecosystem Touchpoints
`System Setup`

---

## 3. High-Level Add-On Flow

Nursery directors begin by configuring System Setup—entering Childcare Information (defining daily Start and End Times that govern valid attendance clock-ins), Nutritions, timed Activities, and capacity-tracked Classes—alongside crafting the 13-panel public preschool website in Theme Setup. Prospective families explore programs online and submit Inquiries that arrive in the backend for Pending -> Approved/Rejected review; approved inquiries automatically generate Parent accounts linked to Child Profiles assigned to classrooms, nutrition plans, and activities. Each day, teachers record individual or Bulk Attendance within configured operating hours (instantly reflecting check-in times on the Parent Dashboard), publish Daily Reports, Learning Outcomes, and Behavioral Records from the Staff Dashboard, and maintain direct child-linked Parent Communications.

```mermaid
flowchart TD
  A["Setup Center Hours, Nutritions, Activities, Classes & 13-Panel Website CMS"] --> B["Prospective Parent Submits Public Childcare Inquiry"]
  B --> C["Approve Inquiry & Auto-Create Parent Account"]
  C --> D["Create Child Profile (Assign Class, Nutrition & Activities)"]
  D --> E["Record Daily or Bulk Check-In/Out Within Center Hours"]
  E --> F["Staff Logs Daily Care Reports, Learning Outcomes & Behavior"]
  F --> G["Parent Monitors Live Attendance & Care Updates on Parent Dashboard"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Center Hours Attendance Boundary Enforcement | Admin saves center Start Time and End Time in System Setup > Childcare Information | Stores operational check-in/check-out time bounds referenced globally by single and bulk attendance forms | Constrains valid attendance timestamps across Child Attendance and Bulk Attendance modules and publishes Mon-Sun Working Hours in the site footer |
| Website Inquiry Approval & Parent Auto-Creation | Prospective family submits the public inquiry form and Center Director sets Inquiry Status to Approved | Persists confirmation date, provisions a Parent record automatically from inquiry contact data, and triggers email notifications | Adds the family to Manage Parents ready for child enrollment and activates their Parent Dashboard login |
| Live Attendance Sync to Parent & Company Dashboards | Educator marks individual or Bulk Attendance check-in/check-out for enrolled children | Records timestamped present/absent states bound to each Child and Parent ID and recalculates 7-day presence trends | Immediately displays live check-in times under Today's Attendance on the Parent Dashboard and updates the 7-day Present vs. Absent trend chart on the Company Dashboard |
| Educator Care & Behavioral Documentation | Childcare staff submits a Daily Report, Learning Outcome, or Behavioral Record for a child | Links the observation to the child, class, and authoring staff account | Increments personal stat counters and updates Recent Reports (latest 10) on the Staff Dashboard while archiving exportable records for parent sharing |


---

## 5. Changelog & Version History

- **Published:** 14 February 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.4` | June 11th 2025 | Updated | Add-on : Childcare Management Updated |
| `v3.5` | February 16th 2024 | Added | Add-on : Childcare Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Authorized Pickup PIN/QR Verification, Allergy Alerts & Mandatory Staff-to-Child Ratios**
   Add verified Authorized Pickup Guardian rosters with photo/PIN checkout confirmation, pin high-visibility allergy/medication banners on every Child Profile and Nutrition table, and alert directors in real time whenever checked-in children exceed statutory educator-to-child classroom ratios.

2. **[Workflow & Automation] Automated Childcare Tuition Billing, Subsidy Tracking & Photo-Rich Daily Activity Feeds**
   Introduce recurring weekly/monthly daycare tuition invoicing (supporting sibling discounts, late-pickup fees, and government childcare subsidies) plus photo/milestone attachments inside Staff Daily Reports.

3. **[UX & UI] Upgrade to v8.x Responsive/RTL UI & Add Interactive Nap/Diaper/Meal Quick-Tap Logger**
   Bring Childcare Management up to the v8.x responsive/RTL standard and add a tablet-optimized classroom quick-tap board allowing teachers to log meals eaten, naps, and diaper changes for an entire class in seconds.

4. **[Master HRMS Integration] Educator Background-Check, Pediatric CPR Expiry & Classroom Shift Compliance**
   Link Childcare Staff directly to Master HRMS employee profiles to enforce valid criminal background checks, pediatric First-Aid/CPR renewals, and ratio-compliant shift scheduling across classroom rooms.
