# Security Guard Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Security Guard Management |
| **Full Marketplace Title** | Security Guard Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Security Guard Management Software for Site Deployment |
| **Slug / Product ID** | `security-guard-management-dash-saas-add-on` (WP ID: `21371`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #235 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 March 2025 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/security-guard-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/security-guard-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SecurityGuardManagement |
| **Captured Media Assets** | 11 Product Images · 11 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 2089 Words |

---

## 2. Core Add-On Function

Streamlines manned guarding and private security agency operations by managing guard rosters, site post definitions, shift deployments, client duty requests, attendance logs, incident reporting, and tactical gear custody. It acts as an operational command hub linking field security personnel, client site contracts, billing approvals, and equipment accountability.

### Primary Roles & Actors
- **Security Operations Manager**
- **Site Supervisor / Shift Scheduler**
- **Security Guard (Field Personnel)**
- **Accounts & Client Billing Coordinator**
- **Client Site Representative**

### Key Functional Capabilities
- Foundational System Setup for Guard Types (role classifications) and Security Posts (post name, street address, post code)
- Dedicated Security Guard registry storing employee code, demographics, guard type, joining date, salary, years of experience, emergency contact, and active status
- Guard Post Assignment scheduling supporting Morning, Night, and General shifts with either fixed end dates or open-ended ongoing deployments
- End-to-end Client Security Request management covering Temporary, Permanent, and Event duties with multi-guard assignment, upfront charge entry, and payment Pending/Approve/Reject workflow
- Guard Attendance logging (Present, Half Day, Absent with Check In/Check Out times) paired with prioritized Incident Reporting (High/Medium/Low, Open/Closed)
- Equipment Inventory and Custody Tracking capturing serial numbers, categories, purchase dates, assignment dates, return dates, and physical return condition

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup`

---

## 3. High-Level Add-On Flow

Administrators configure Guard Types and Security Posts under System Setup, then onboard personnel in Security Guards and catalog gear (radios, batons, uniforms) in Manage Equipments. Operations managers deploy staff via Guard Post Assignments (binding guard, post, dates, and shift type) and issue gear through Equipment Assignments. When clients book coverage under Security Requests (Temporary, Permanent, or Event), guards are allocated with a total charge, and client remittances flow through Manage Payments for approval. During active shifts, supervisors log Guard Attendance and file Incident Reports tied to the assigned guard, institution, and post until incidents are resolved and gear is returned.

```mermaid
flowchart TD
  A["System Setup: Guard Types & Security Posts"] --> B["Onboard Security Guards & Equipment Inventory"]
  B --> C["Create Client Security Request (Temp/Perm/Event)"]
  C --> D["Assign Guards to Posts, Shifts & Issue Equipment"]
  D --> E["Record Daily Guard Attendance & Check-In/Out"]
  E --> F["Log Site Incident Reports (Priority & Status)"]
  C --> G["Verify & Approve Client Payments"]
  D --> H["Track Equipment Return & Condition Audit"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Guard & Post Provisioning | Operations manager saves a new Guard Type, Security Post, and Security Guard profile | Stores role taxonomy, site address/post code, and guard employment/emergency details | Active guards and posts dynamically populate dropdown menus across Post Assignments, Security Requests, Attendance, Incidents, and Equipment Assignments |
| Shift Deployment | Scheduler creates a Guard Post Assignment with Start Date, optional End Date, and Shift Type | Persists roster binding between guard and post; marks blank End Date as ongoing deployment | Assignment appears in filterable roster table by Security Post and Shift Type |
| Client Request & Billing Approval | Admin logs a Security Request with assigned guards and Total Charge, then clicks Approve/Reject on a Pending payment | Associates payment reference and amount with the client duty request and updates settlement status | Payment transitions from Pending to Approved or Rejected in Manage Payments and reflects on the Security Request payment status column |
| Attendance & Incident Tracking | Supervisor submits a Guard Attendance entry or creates an Incident Report with High/Medium/Low priority | Records check-in/out timestamps against post/date or opens an incident ticket bound to guard, post, and institution | Color-coded status badges (Present/Half Day/Absent or High/Medium/Low Open/Closed) display in filterable operational tables |
| Equipment Issuance & Return | Quartermaster assigns serialized equipment to a guard and later logs Returned Date and Condition | Links equipment serial ID to guard custody and tracks open vs. returned asset status | Equipment Assignment ledger shows active custody and condition notes, filterable by Equipment, Guard, and Assigned Date |


---

## 5. Changelog & Version History

- **Published:** 28 March 2025 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Security Guard Management Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Security Guard Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Eliminate Shadow Guard HR Records via Core HRMS Sync**
   Instead of duplicating Employee Code, Salary, DOB, Emergency Contact, and Attendance inside the Security Guard add-on, bind Guard Profiles directly to Master HRMS Employee records so attendance and shift differentials automatically drive payroll and overtime calculations.

2. **[Workflow & Automation] Shift Clash Detection & Automated Recurring Site Billing**
   Enforce server-side scheduling validation to prevent assigning the same guard to overlapping Morning/Night/General shifts across posts, and auto-generate monthly invoices for Permanent security requests.

3. **[Architecture & API] Mobile Guard App with Geofenced Check-In & NFC Patrol Tours**
   Replace manual supervisor attendance entry with a mobile API supporting GPS geofenced post check-in/out, NFC/QR checkpoint patrol scans, and photo-backed real-time incident uploads.

4. **[Security & Compliance] Guard Licensing, Background Check & Weapon Custody Compliance**
   Add expiration tracking for statutory security licenses, police clearance certificates, and firearm permits, blocking shift assignment or serialized weapon issuance when a guard's credentials expire.

5. **[UX & UI] Live Command Center Roster & Incident Operations Dashboard**
   Introduce a visual shift-coverage matrix (Posts x Shifts) and real-time KPI command dashboard highlighting unfilled posts, late check-ins, open High-priority incidents, and overdue equipment returns.
