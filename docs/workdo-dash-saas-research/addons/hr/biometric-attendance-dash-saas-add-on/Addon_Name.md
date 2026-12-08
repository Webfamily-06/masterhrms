# Biometric Attendance — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Biometric Attendance |
| **Full Marketplace Title** | Biometric Attendance – Dash SaaS Add-On |
| **SEO Positioning Headline** | Biometric Attendance System for Employee Clock-In Records |
| **Slug / Product ID** | `biometric-attendance-dash-saas-add-on` (WP ID: `12402`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #46 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 115 sales · 4.9/5 (15 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 April 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/biometric-attendance-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/biometric-attendance-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BiometricAttendance |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 504 Words |

---

## 2. Core Add-On Function

Biometric Attendance acts as a hardware-to-HRMS ingestion bridge connecting physical ZKTeco biometric time-clocks (via the ZKBioTime REST API) directly to WorkDo Dash SaaS's HRM attendance ledger. It removes error-prone manual attendance logging and buddy punching by authenticating against the ZKTeco middleware, surfacing raw device clock-in/out logs in a staging grid, and allowing HR administrators to push records selectively or in bulk into HRM Attendance.

### Primary Roles & Actors
- **HR Operations / Payroll Administrator**
- **IT / Biometric Hardware Administrator**
- **Branch Operations Manager**
- **Employees (Physical Device Users)**

### Key Functional Capabilities
- Dedicated Biometric Setting panel in System Setup for storing ZKTeco ZKBioTime API URL, Username, and Password.
- One-click Authentication Token Generation authenticating Dash SaaS with the external ZKTeco API service.
- Staging Manage Attendance table displaying fetched biometric device punches (Employee, Date, Clock In/Out) prior to HRM commit.
- Dual synchronization modes: bulk 'Sync All' transfer and row-level selective 'Sync' into the core HRM Attendance module.
- Direct dependency validation and tight coupling with the HRM Add-On attendance ledger.

### Cross-Module Ecosystem Touchpoints
`HRM` · `System Setup`

---

## 3. High-Level Add-On Flow

An IT or HR administrator first confirms that physical attendance terminals are ZKTeco devices exposing the ZKBioTime API, then navigates to Biometric Setting under System Setup to enter the API URL, username, and password and click Generate Token. Once a valid authentication token is stored, the system fetches raw biometric punch records from the ZKTeco API and lists them in Manage Attendance. HR administrators review the staged employee punch entries and trigger either row-level Sync or top-bar Sync All to write verified clock-in/clock-out timestamps into the HRM Attendance module for downstream leave and payroll calculation.

```mermaid
flowchart TD
  A["Deploy ZKTeco Hardware & ZKBioTime API Server"] --> B["Enter API URL, Username & Password in Biometric Setting"]
  B --> C["Click Generate Token to Authenticate with ZKTeco API"]
  C --> D{"Auth Token Valid?"}
  D -->|"No"| E["Display API Auth Error & Block Attendance Fetch"]
  D -->|"Yes"| F["Fetch Raw Device Punches into Manage Attendance Table"]
  F --> G["Trigger Individual Sync or Bulk Sync All"]
  G --> H["Write Verified Clock-In/Out Records to HRM Attendance"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Device API Authentication | Admin enters ZKTeco API URL, Username, and Password in Biometric Setting and clicks Generate Token. | Sends credentials to the ZKBioTime token endpoint, validates response payload, and persists the resulting bearer/JWT token in system settings. | Token field populates and unlocks connectivity for Manage Attendance; invalid credentials or unreachable URLs prevent data retrieval. |
| Biometric Log Ingestion | HR Admin navigates to Manage Attendance with an active authentication token configured. | Queries the ZKBioTime API using the stored auth token to pull employee punch timestamps and maps biometric IDs to employee identities. | Staging data table renders Employee, Date, and Clock punch entries with individual Sync actions and a top-bar Sync All button. |
| Selective Single-Record Sync | Admin clicks Sync in the action column for a specific employee attendance row. | Transforms the single biometric punch entry into an HRM attendance payload and upserts it into the HRM Attendance table. | Selected employee's attendance record updates in HRM and row sync status reflects completion without impacting unreviewed entries. |
| Bulk Attendance Synchronization | Admin clicks the Sync All button at the top of Manage Attendance. | Iterates through all fetched un-synced biometric records in batch, validating employee mappings and writing entries into HRM Attendance. | All eligible device attendance logs appear immediately in the HRM Attendance section ready for shift and payroll calculations. |


---

## 5. Changelog & Version History

- **Published:** 26 April 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Biometric Attendance Add-on : Biometric Attendance Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Biometric Attendance Add-on : Biometric Attendance Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : Biometric Attendance Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Scheduled Cron Polling, Webhook Push & Exception Queue**
   Eliminate manual 'Sync All' clicks by running configurable background polling (e.g., every 5-15 minutes) or ZKTeco ADMS push webhooks, routing unmatched biometric user IDs, missed clock-outs, or duplicate punches into an HR Exception Resolution Queue.

2. **[Architecture & API] Vendor-Agnostic Hardware Adapter Pattern (Beyond ZKTeco)**
   Abstract device integration behind a pluggable Attendance Connector interface supporting ZKTeco ADMS/BioTime, Hikvision, Suprema, eSSL, and generic webhook/CSV edge agents, plus multi-device/multi-branch registries per tenant.

3. **[Security & Compliance] Encrypted Credential Vault, Auto Token Refresh & Biometric Privacy Audit**
   Encrypt ZKBioTime passwords/tokens at rest via KMS, auto-refresh expired API tokens without admin intervention, enforce TLS certificate validation on API URLs, and avoid storing raw biometric templates inside the HRMS database to satisfy BIPA/GDPR rules.

4. **[UX & UI] Device Online Heartbeat Dashboard & Sync Audit History**
   Display real-time terminal connectivity status (online/offline per branch), last successful sync timestamp, record counts synced vs. skipped, and a filterable date-range selector before triggering manual re-syncs.

5. **[Master HRMS Integration] Night-Shift Pairing, Grace-Period Engine & Payroll Lock Protection**
   Feed raw biometric punches directly into Master HRMS Shift Rostering to handle overnight split shifts, grace periods, and overtime rounding automatically, while blocking overwrites on attendance dates already locked by a finalized Payroll run.
