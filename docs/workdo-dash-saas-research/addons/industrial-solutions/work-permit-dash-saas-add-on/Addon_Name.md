# Work Permit — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Work Permit |
| **Full Marketplace Title** | Work Permit – Dash SaaS Add-On |
| **SEO Positioning Headline** | Work Permit Management System for Site Safety Approvals |
| **Slug / Product ID** | `work-permit-dash-saas-add-on` (WP ID: `24774`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #268 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 7 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/work-permit-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/work-permit-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WorkPermit |
| **Captured Media Assets** | 9 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 1373 Words |

---

## 2. Core Add-On Function

Delivers an industrial Environment, Health, and Safety (EHS) Permit-to-Work (PTW) governance platform built on top of WorkDo's HRM module to control high-risk maintenance and contractor site operations. It standardizes risk-tiered permit categories, contractor license and safety-rating tracking, hazard controls (isolation, gas testing, PPE), multi-stage digital permit approvals, and real-time overdue safety analytics.

### Primary Roles & Actors
- **EHS / Site Safety Manager**
- **Area Authority / Permit Approver**
- **Work Supervisor (HRM Staff)**
- **External Contractor Representative**
- **Plant Operations & Compliance Auditor**

### Key Functional Capabilities
- Color-coded Permit Types library defining Validity Period Days, color swatch visual identifiers, Active/Inactive availability, and four-tier Risk Levels (Low, Medium, High, Critical)
- Centralized Manage Contractors registry storing Company Name, Company Code, Contact Person, License Number, License Expiry Date, and star-based Safety Rating with safety-rating filtering
- Comprehensive Work Permits lifecycle generating clickable auto-numbered Permit Numbers capturing Work Description, Location/Building/Floor Level, Supervisor contact, Isolation Required (Yes/No), Gas Test Required (Yes/No), PPE/safety precautions, digital signatures, and internal/external Notes
- Full seven-stage permit state machine supporting Draft, Pending, Approved, Rejected, Active, Closed, and Cancelled statuses for end-to-end site authorization control
- Dedicated Work Permit Report dashboard featuring Date Range and Contractor filters, four KPI cards (Total Permits, Active Permits, Overdue Permits, etc.), color-matched Permits by Type pie chart, Permits by Approval Status pie chart, and clickable Recent Permits table
- Mandatory HRM Add-On integration anchoring internal safety supervisors and authorizing personnel to core workforce records

### Cross-Module Ecosystem Touchpoints
`HRM` · `Workflow`

---

## 3. High-Level Add-On Flow

With the prerequisite HRM Add-On enabled, EHS managers configure risk-classified, color-coded Permit Types (with validity durations) and onboard external vendors in Manage Contractors (recording license numbers, expiry dates, and safety ratings). Before hazardous site work begins, supervisors raise a Work Permit specifying Permit Type, Contractor, exact Location/Building/Floor, Supervisor contact, PPE precautions, and whether Isolation or Gas Testing is required—auto-generating a unique Permit Number. The permit advances through Draft, Pending, and multi-level digital-signature Approval to Active during execution, with internal/public operational notes logged until formal Closure (or Cancellation/Rejection). Safety leaders monitor active exposure, permit distribution by risk category, contractor performance, and overdue permits inside Work Permit Report.

```mermaid
flowchart TD
  A["Prerequisite: HRM Add-On + Setup Permit Types (Risk & Validity)"] --> B["Onboard Contractors (License Expiry & Safety Rating)"]
  B --> C["Draft Work Permit (Location, Floor, Isolation, Gas Test, PPE)"]
  C --> D["Submit Permit for Digital Signature Approval (Pending)"]
  D --> E{"Safety Authority Gate"}
  E -->|"Approved"| F["Activate Permit on Site & Log Safety/Internal Notes"]
  E -->|"Rejected"| G["Record Rejection & Halt Work"]
  F --> H["Close Permit & Monitor Overdue/Type Analytics in Report"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Permit Type Risk Taxonomy | EHS manager creates a Permit Type with Validity Period Days, Risk Level (Low/Medium/High/Critical), and Color Code | Stores hazard classification, default duration rule, and UI swatch color | Permit Type populates Create Work Permit dropdown and maps its Color Code directly into the Permits by Type pie chart |
| Contractor Qualification Registration | Admin registers a vendor in Manage Contractors with Company Code, License Number, License Expiry Date, and Star Safety Rating | Persists contractor safety profile for permit assignment and report filtering | Contractor becomes selectable in Work Permits and filterable by Safety Rating star tier |
| Permit Creation & Hazard Flagging | Supervisor submits Create Work Permit specifying Location/Building/Floor, Isolation Required, Gas Test Required, and precautions | Auto-generates clickable sequential Permit Number and initializes workflow status and approval state | Permit appears in Manage Work Permits table with clickable Permit Number link and digital authorization tracking |
| Lifecycle State Transitions | Approver or supervisor transitions permit through Draft -> Pending -> Approved -> Active -> Closed (or Rejected/Cancelled) | Validates permit stage progression, captures digital signatures/notes (with Internal visibility flag), and checks overdue validity window | Status updates immediately across Work Permits table, Recent Permits list, and Permits by Approval Status pie chart |
| Safety Compliance Reporting | Safety manager filters Work Permit Report by Start Date, End Date, and Contractor | Aggregates Total, Active, and Overdue permit counts alongside category and approval-state distributions | Refreshes four KPI cards, Permits by Type pie chart, Permits by Approval Status pie chart, and clickable Recent Permits table |


### Documented State Transitions
- Status from the dropdown, which includes Draft, Pending, Approved, Rejected, Active, Closed, and Cancelled, and

---

## 5. Changelog & Version History

- **Published:** 21 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Work Permit Center Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Work Permit Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandatory Quantitative Gas-Test Readings & LOTO Isolation Certificates**
   Transform the simple Yes/No `Isolation Required` and `Gas Test Required` dropdowns into mandatory sub-checklists requiring numeric gas detector readings (O2%, LEL%, H2S, CO ppm with timestamp and tester signature) and verified Lockout/Tagout (LOTO) lock serial numbers before a Critical/High permit can move to Approved or Active.

2. **[Workflow & Automation] Auto-Block Expired Contractor Licenses & SIMOPS Spatial Conflict Warnings**
   Automatically block Active permit issuance for any Contractor whose `License Expiry Date` has passed, auto-expire Active permits exceeding `Validity Period Days`, and trigger Simultaneous Operations (SIMOPS) conflict alerts when incompatible high-risk permits (e.g., Hot Work + Flammable Isolation) overlap on the same Building and Floor Level.

3. **[Master HRMS Integration] Verify Employee EHS Safety Certifications & Shift Handover Sign-Offs in HRMS**
   Deepen the existing HRM dependency by cross-checking Supervisor and Approver Employee IDs against Master HRMS Training & Certification records (e.g., Confined Space, Working at Height, H2S valid dates) and enforcing formal shift-change handover signatures when work spans multiple HRM shifts.

4. **[UX & UI] Interactive Plant Floor-Map Permit Board & Mobile QR Field Verification**
   Plot Active Critical/High permits directly onto uploaded Building/Floor blueprints for visual control-room oversight, and print a QR code on every permit PDF so site patrol officers can scan it on mobile to verify live Active/Suspended/Expired status.

5. **[Architecture & API] Emergency Stop-Work Broadcast API & Incident/Near-Miss Auto-Linkage**
   Provide a one-click Emergency Suspend-All-Permits trigger for a Building/Zone (notifying all active Supervisors and Contractors via SMS/push) and link permit numbers directly to EHS incident investigations and contractor Safety Rating auto-recalculation.
