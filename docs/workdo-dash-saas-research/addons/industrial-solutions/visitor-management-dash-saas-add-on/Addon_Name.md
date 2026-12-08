# Visitor Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Visitor Management |
| **Full Marketplace Title** | Visitor Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Visitor Management System for Office Reception Check-In |
| **Slug / Product ID** | `visitor-management-dash-saas-add-on` (WP ID: `8192`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #116 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 39 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 January 2024 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/visitor-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/visitor-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VisitorManagement |
| **Captured Media Assets** | 8 Product Images · 13 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 1512 Words |

---

## 2. Core Add-On Function

The Visitor Management add-on digitizes front-desk reception, visitor identity verification, physical badge issuance, pre-registration, compliance checks, and security incident logging across corporate offices and industrial facilities. It deduplicates guest data by automatically generating reusable visitor profiles on first arrival and computes stay duration dynamically upon check-out. Security and reception teams gain live on-premise occupancy visibility through the Visitors Today timeline alongside daily volume trends and visit-purpose analytics.

### Primary Roles & Actors
- **Front-Desk Receptionist**
- **Facility Security Officer**
- **Host Employee / Office Manager**
- **Visitor / External Contractor**

### Key Functional Capabilities
- System Setup taxonomies defining custom Compliance Types, Document Types, and Visit Purposes (e.g., Business Meeting, Delivery Pickup, Equipment Installation, Compliance Review)
- Visitor Log check-in/check-out workflow that auto-generates central Visitor profiles on first visit and auto-calculates visit Duration once Departure Time is entered
- Live 'Visitors Today' real-time Timeline plotting current-day arrivals and departures for immediate on-premise presence awareness
- Physical Visitor Badge tracking (Badge Number, Issue Date, Return Date) and Pre-Registration scheduling linked to visitor profiles
- Visitor Documents verification ledger, Visitor Compliance status tracking, Visitor Incidents log (date, description, action taken), and Visitor Reports (Daily line chart + Purpose-wise pie chart)

### Cross-Module Ecosystem Touchpoints
`Project` · `Sales` · `Contract` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Reception administrators configure System Setup with allowed Compliance Types, Document Types, and Visit Purposes. When a guest arrives (or is pre-entered), staff create a Visitor Log recording contact info, Visit Purpose, and Arrival Time—which automatically generates or reuses a central profile in Manage Visitors so all downstream screens (Badges, Pre-Registration, Documents, Compliance, Incidents) can select that visitor. Reception issues a numbered Visitor Badge, records verified identity Documents with verification dates, logs safety/health Compliance clearances, and monitors active guests on the Visitors Today live timeline. Upon exit, staff record Departure Time (auto-computing Duration) and Badge Return Date, log any security Visitor Incidents with corrective actions, and analyze footfall via Daily and Purpose-wise visual reports.

```mermaid
flowchart TD
  A["Setup Compliance Types, Document Types & Visit Purposes"] --> B["Check-In Guest via Visitor Log or Pre-Registration"]
  B --> C["Auto-Generate/Reuse Central Visitor Profile"]
  C --> D["Verify Identity Documents & Safety Compliance"]
  D --> E["Issue Tracked Visitor Badge & Plot on Live Timeline"]
  E --> F["Record Departure Time (Auto-Compute Duration) & Badge Return"]
  F --> G["Log Any Security Incidents & Analyze Daily/Purpose Reports"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| First-Time Visitor Log Auto-Provisioning | Receptionist logs a new Visitor Arrival with name, email, phone, and Visit Purpose | Checks existing visitor directory to prevent duplicate profiles, creates a reusable Visitor entity if new, and stamps Arrival Time | Populates the Manage Visitors directory, activates that visitor inside Badge/Document/Compliance/Incident dropdowns, and plots the arrival on Visitors Today Timeline |
| Departure Logging & Auto-Duration Calculation | Receptionist clicks the Departure Time action on an active Visitor Log row and submits exit timestamp | Computes elapsed difference between Arrival Time and Departure Time and closes the active on-premise session | Displays calculated Duration in the Visitor Log table and updates the live Visitors Today Timeline bar |
| Document Verification & Compliance Check | Security officer records a Visitor Document (Type, Document Number, Verification Date, Status) or Compliance entry | Links verification status and timestamp against the standardized System Setup taxonomy | Persists auditable compliance and identity records visible across the Visitor Documents and Visitor Compliance tables |
| Footfall & Purpose Analytics Rendering | Facility manager opens Visitor Reports | Aggregates historical visitor log counts by calendar day and groups visits by configured Visit Purpose categories | Renders the Daily Visitor line chart alongside the color-coded Purpose-wise pie chart (e.g., Business Meeting, Equipment Installation, Delivery Pickup) |


### Documented State Transitions
- Status from the dropdown and record the Verification Date
- Status from the dropdown and enter the Compliance Date

---

## 5. Changelog & Version History

- **Published:** 09 January 2024 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in Visitor Management Add-on : Visitor Management Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Visitor Management Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Visitor Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Fix Pre-Registration Dependency & Add Host-Initiated QR Check-In Kiosk**
   Decouple Pre-Registration from requiring an existing Visitor Log first so employees can pre-register brand-new guests and email them a QR pass for contactless tablet kiosk check-in and instant host arrival notifications.

2. **[Security & Compliance] Emergency Evacuation Muster Roll, Watchlist Screening & NDA E-Sign**
   Add a one-click real-time Emergency Muster list showing everyone still inside (missing Departure Time or unreturned badge), integrate blocklist/watchlist alerts on check-in, and capture digital NDA/safety signatures plus ID photo scans.

3. **[UX & UI] Unified Check-In Wizard & Thermal Visitor Pass Printing**
   Consolidate Visitor Log, Document check, Compliance sign-off, and Badge issuance into a single guided front-desk check-in screen with direct thermal badge printing (photo, host name, QR code, expiry).

4. **[Master HRMS Integration] Employee Host Selection, Interview Candidate Sync & Facility Access Control**
   Connect every Visitor Log and Pre-Registration to a Master HRMS Host Employee (triggering instant Slack/email arrival alerts) and auto-create pre-registrations when HR schedules onsite Recruitment interviews.
