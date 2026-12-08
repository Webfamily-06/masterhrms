# Fire Safety — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fire Safety |
| **Full Marketplace Title** | Fire Safety – Dash SaaS Add-On |
| **SEO Positioning Headline** | Fire Safety Compliance Software for Inspection Records |
| **Slug / Product ID** | `fire-safety-dash-saas-add-on` (WP ID: `24778`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #269 of 328 |
| **Price** | $59 |
| **Sales & Rating** | 7 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fire-safety-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/fire-safety-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FireSafety |
| **Captured Media Assets** | 13 Product Images · 15 Documentation Screenshots |
| **Documentation Depth** | 18 Sections · 3953 Words |

---

## 2. Core Add-On Function

Centralizes multi-property fire and life-safety compliance management across fire zones, building portfolios, five dedicated safety-asset registries (extinguishers, fire alarms, sprinkler systems, safety equipment, fire exits), emergency contacts, formal inspections, fire drills, risk assessments, and full-timeline fire incident investigations. It gives EHS leaders immediate visibility into equipment readiness, regulatory certification validity, and high-severity property risk.

### Primary Roles & Actors
- **Corporate Fire Safety Officer / EHS Director**
- **Zone Warden & Backup Fire Warden**
- **Certified Fire Inspector & Risk Assessor**
- **Building Maintenance / Alarm Technician**
- **Emergency Drill Coordinator & Property Manager**

### Key Functional Capabilities
- Fire Safety Dashboard displaying top KPI summary cards, Incident Severity Distribution donut chart (Critical, Major, Minor, Moderate), Equipment Overview bar chart comparing Total vs. Active counts across asset categories, Recent Critical Incidents, and Recent Inspections
- System Setup for Extinguisher Types (including Suitable For fire classes) and Equipment Types underpinning hierarchical Fire Zones (Risk Level, Zone Warden, Backup Warden) and geocoded Manage Properties (floors, basements, max occupancy, Latitude/Longitude, Safety Officer, certificates)
- Granular life-safety asset fleet control spanning Extinguishers (pressure status, condition, manufacture/expiry/inspection dates), Fire Alarms (detector type, mains/battery power, battery & operational status), Sprinkler Systems (Wet/Dry/Pre-Action/Deluge, water source, valve status, service contract expiry), Safety Equipment, and Fire Exits (door type, opening direction, signage, emergency lighting)
- Prioritized Emergency Contacts directory storing response times (minutes), priority order, 24/7 vs. On-Call availability, primary flags, and responder certification expiry dates
- Structured Fire Inspections (checklist reference, checkpoints passed/failed, certificate number & valid-until date), Fire Drills (Announced/Unannounced, overall rating, coordinator/observer, issues), and Fire Risk Assessments (hazards, people at risk, likelihood/consequence ratings, regulations reference)
- Forensic Fire Incidents logging capturing incident type (Fire, Smoke, False Alarm, Near Miss), fire cause, full minute-by-minute response timeline (discovery -> dept notified -> arrival -> controlled -> extinguished), casualties/evacuations, property/equipment damage values, and business interruption hours

### Cross-Module Ecosystem Touchpoints
`Contract` · `System Setup`

---

## 3. High-Level Add-On Flow

Safety administrators configure Extinguisher Types and Equipment Types in System Setup, establish risk-tiered Fire Zones with assigned Zone/Backup Wardens from Core User Management, and register Properties with occupancy, coordinates, and Safety Officers. Teams catalog every physical asset across Extinguishers, Fire Alarms, Sprinkler Systems, Safety Equipment, and Fire Exits alongside prioritized Emergency Contacts. On ongoing cycles, inspectors conduct Fire Inspections (recording checkpoints passed/failed and issuing dated compliance certificates), coordinators execute Announced/Unannounced Fire Drills, and assessors document Fire Risk Assessments with likelihood/consequence scores and regulatory references. Whenever emergencies occur, responders log complete incident timelines, damage valuations, and root causes in Fire Incidents, feeding the dashboard's severity donut and critical incident feed.

```mermaid
flowchart TD
  A["Setup Extinguisher/Equipment Types, Fire Zones & Properties"] --> B["Assign Zone Wardens, Safety Officers & Emergency Contacts"]
  B --> C["Register Assets: Extinguishers, Alarms, Sprinklers, Gear, Exits"]
  C --> D["Conduct Fire Inspections (Checkpoints & Compliance Certificates)"]
  C --> E["Execute Fire Drills & Fire Risk Assessments (Likelihood x Impact)"]
  D --> F["Log Deficiencies, Asset Faults & Regulatory Compliance Status"]
  C --> G["Log Fire Incidents (Full Response Timeline, Casualties & Damage)"]
  F --> H["Monitor Equipment Readiness & Severity KPIs on Dashboard"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Zone & Property Risk Hierarchy | Safety admin creates a Fire Zone with Fire Risk Level and Warden, then links a Property with Occupancy, Coordinates, and Safety Officer | Establishes relational hierarchy between Core Users, geographic fire zones, and building profiles | Properties populate dropdowns across all five asset registries, inspections, drills, risk assessments, and emergency contacts |
| Life-Safety Asset Status Logging | Technician updates Pressure Status (Low/Normal/High), Alarm Operational Status (Working/Faulty), Sprinkler Valve Status, or Exit Signage/Lighting flags | Recalculates active vs. total readiness counts across extinguisher, alarm, sprinkler, and equipment inventories | Equipment Overview bar chart on Fire Safety Dashboard immediately reflects operational versus non-operational asset gaps |
| Inspection Certification Recording | Inspector submits Fire Inspection with Total/Passed/Failed Checkpoints and Certificate Issued = Yes with Valid Until date | Logs inspection compliance score, findings/deficiencies, and dated certificate metadata against the property | Inspection populates Recent Inspections panel and establishes searchable compliance certification records |
| Risk Assessment & Drill Evaluation | Assessor saves Likelihood/Consequence ratings and Compliance With Regulations status, or Coordinator logs an Unannounced Drill | Records hazard control measures, regulatory references, and drill rating/issues linked to property and personnel | Audit-ready risk assessments and drill logs update filterable compliance registers |
| Fire Incident Timeline Capture | Officer files a Fire Incident with severity, fire cause, multi-stage timestamps, evacuation counts, and damage/interruption figures | Persists forensic incident timeline and aggregates severity class (Critical/Major/Minor/Moderate) | Incident Severity Distribution donut chart and Recent Critical Incidents dashboard feed refresh immediately |


### Documented State Transitions
- Status from the dropdown
- status from the dropdown and optionally enter the Regulations Reference

---

## 5. Changelog & Version History

- **Published:** 21 July 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Fire Safety Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Fire Safety Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Corrective Action (CAPA) Tickets & Fire Impairment Notices**
   Automatically spawn mandatory Corrective Action work orders with SLA deadlines whenever an Extinguisher is marked Low Pressure, a Fire Alarm is Faulty, a Sprinkler Valve is Closed, or a Fire Inspection records Checkpoints Failed > 0.

2. **[Workflow & Automation] Escalating Expiry Alert Engine Across All Compliance Dates**
   Run automated daily reminder workflows (60/30/7 days prior) across Extinguisher Expiry Dates, Alarm Next Test Dates, Sprinkler Service Contract Expiries, Inspection Certificate Valid-Until Dates, and Emergency Contact Certifications.

3. **[UX & UI] Mobile QR/NFC Asset Inspection Scanner & Interactive Floor-Plan Map**
   Generate printable QR/NFC tags for every Extinguisher Code, Alarm Code, and Fire Exit so inspectors scan equipment on-site via mobile to log timestamped photo proof, and plot properties/assets onto interactive GIS maps using the stored Latitude/Longitude and Floor Numbers.

4. **[Master HRMS Integration] Fire Drill Employee Muster Headcount & Warden Certification Sync**
   Connect Zone Wardens, Safety Officers, and Fire Drills directly to Master HRMS Attendance & Employee Rosters so fire drills automatically pull on-site present headcount for live evacuation muster roll-call reconciliation and track mandatory employee fire-marshal training renewals.

5. **[Architecture & API] BMS/Fire-Panel Telemetry Webhooks & Insurance Claim Export Pack**
   Expose webhook ingestion for Building Management System (BMS) fire alarm panels to auto-draft Fire Incidents on alarm trigger, and provide one-click PDF compliance/incident dossiers bundling risk assessments, drill logs, and damage valuations for insurers and fire marshals.
