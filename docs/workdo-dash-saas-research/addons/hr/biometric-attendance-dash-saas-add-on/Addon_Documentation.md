# Biometric Attendance — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/biometric-attendance-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Biometric Attendance – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track and manage biometric attendance in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/biometric-attendance-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BiometricAttendance |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 504 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, System Setup |
| **Detected UI Actions** | Sync, Generate |

---

## 2. End-to-End Functional Flow Explanation

An IT or HR administrator first confirms that physical attendance terminals are ZKTeco devices exposing the ZKBioTime API, then navigates to Biometric Setting under System Setup to enter the API URL, username, and password and click Generate Token. Once a valid authentication token is stored, the system fetches raw biometric punch records from the ZKTeco API and lists them in Manage Attendance. HR administrators review the staged employee punch entries and trigger either row-level Sync or top-bar Sync All to write verified clock-in/clock-out timestamps into the HRM Attendance module for downstream leave and payroll calculation.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Device API Authentication | Admin enters ZKTeco API URL, Username, and Password in Biometric Setting and clicks Generate Token. | Sends credentials to the ZKBioTime token endpoint, validates response payload, and persists the resulting bearer/JWT token in system settings. | Token field populates and unlocks connectivity for Manage Attendance; invalid credentials or unreachable URLs prevent data retrieval. |
| Biometric Log Ingestion | HR Admin navigates to Manage Attendance with an active authentication token configured. | Queries the ZKBioTime API using the stored auth token to pull employee punch timestamps and maps biometric IDs to employee identities. | Staging data table renders Employee, Date, and Clock punch entries with individual Sync actions and a top-bar Sync All button. |
| Selective Single-Record Sync | Admin clicks Sync in the action column for a specific employee attendance row. | Transforms the single biometric punch entry into an HRM attendance payload and upserts it into the HRM Attendance table. | Selected employee's attendance record updates in HRM and row sync status reflects completion without impacting unreviewed entries. |
| Bulk Attendance Synchronization | Admin clicks the Sync All button at the top of Manage Attendance. | Iterates through all fetched un-synced biometric records in batch, validating employee mappings and writing entries into HRM Attendance. | All eligible device attendance logs appear immediately in the HRM Attendance section ready for shift and payroll calculations. |


### Documented Data Table Schemas
- **Columns:** each record


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Biometric Attendance is a software product designed to help organizations record and manage employee attendance through biometric devices. The main goal of this software is to automate attendance tracking by capturing accurate time logs when employees check in and out. This eliminates manual errors and simplifies attendance monitoring. The product includes two key sections: Manage Attendance and Biometric Settings. The Biometric Setting section is where you configure the connection between the software and the biometric device or biometric data API. Without this configuration, attendance data cannot be properly fetched or synchronized.

> [!NOTE]
> Note: Please note that you can use the biometric attendance system only if you are using the ZKTeco machine.

You can only use this module if the API supports the ZKteco Machine. Follow this ZKBioTime API for API Documentation: https://www.zkteco.com/en/ZKBioTime_API

### How to Install the Add-On?

To Set Up the Biometric Attendance Add-On, you can follow this link: Setup Add-On.

### How To Use The Biometric Attendance Add-On?


#### Manage Attendance

This Add-On is used to access and handle the biometric attendance records collected from the biometric device or API.

- When you open the Manage Attendance section, you will see a list page displaying all attendance entries in a table. The table includes the following columns: Employee, Date, Clock In, Clock Out, Biometric ID, and Status.
- To transfer the attendance data into the HRM Add-On, you have two options:
- Click the Sync all button at the top of the page to synchronize all attendance records at once. This action sends the entire attendance data to the HRM attendance section for further use.
- Alternatively, you can sync attendance records one by one by clicking the Sync button available in the action column for each record. This allows you to selectively update attendance data if needed.
- It is important to regularly sync attendance data to keep the HRM system updated and accurate.
- You will see a filter section at the top of the attendance page from where you can enter the start date and end date, and search for the attendance easily.

- **UI Screenshot:** `biometric-attendance-dash1.webp` — biometric attendance ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash1.webp))

#### Biometric Setting (System Setup)

The Biometric Setting section is essential for establishing the connection between the software and the biometric device or data service. Without setting up this connection correctly, attendance data will not be accessible in the Manage Attendance section.

- In this section, you will find a form with the following fields:
- After entering these details, you must click the Generate Token button. This action will:
- The token generated here is necessary to fetch biometric attendance data automatically. Without generating this token, the Manage Attendance section will not be able to retrieve or sync any attendance records.

- **UI Screenshot:** `biometric-attendance-dash2.webp` — biometric attendance ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash2.webp))

#### Connection Between Sections

- The Biometric Setting section must be set up first before using the Manage Attendance section effectively.
- The authentication token generated in the Biometric Setting section enables the system to connect with the biometric API and generate attendance data.
- Once the data is generated and visible in the Manage Attendance section, you can sync it with the HRM system to maintain updated employee attendance records.

- **UI Screenshot:** `biometric-attendance-dash3.webp` — biometric attendance ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With only 3 documentation screenshots and 5 product images, Biometric Attendance is intentionally lean and utility-focused: a single System Setup credential form with a Generate Token action, and one staging table view (`Manage Attendance`) featuring a prominent `Sync all` button and per-row `Sync` icons. The minimalist UI lacks device health indicators, multi-branch terminal registries, or sync error logs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Attendance | `biometric-attendance-dash1.webp` | biometric attendance | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash1.webp) |
| 2 | Biometric Setting (System Setup) | `biometric-attendance-dash2.webp` | biometric attendance | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash2.webp) |
| 3 | Connection Between Sections | `biometric-attendance-dash3.webp` | biometric attendance | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/biometric-attendance-dash/biometric-attendance-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 April 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Biometric Attendance Add-on : Biometric Attendance Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Biometric Attendance Add-on : Biometric Attendance Updated
- **v4.1** (May 17th 2024) [Added]: Add-on : Biometric Attendance Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Scheduled Cron Polling, Webhook Push & Exception Queue

Eliminate manual 'Sync All' clicks by running configurable background polling (e.g., every 5-15 minutes) or ZKTeco ADMS push webhooks, routing unmatched biometric user IDs, missed clock-outs, or duplicate punches into an HR Exception Resolution Queue.

### 6.2 [Architecture & API] Vendor-Agnostic Hardware Adapter Pattern (Beyond ZKTeco)

Abstract device integration behind a pluggable Attendance Connector interface supporting ZKTeco ADMS/BioTime, Hikvision, Suprema, eSSL, and generic webhook/CSV edge agents, plus multi-device/multi-branch registries per tenant.

### 6.3 [Security & Compliance] Encrypted Credential Vault, Auto Token Refresh & Biometric Privacy Audit

Encrypt ZKBioTime passwords/tokens at rest via KMS, auto-refresh expired API tokens without admin intervention, enforce TLS certificate validation on API URLs, and avoid storing raw biometric templates inside the HRMS database to satisfy BIPA/GDPR rules.

### 6.4 [UX & UI] Device Online Heartbeat Dashboard & Sync Audit History

Display real-time terminal connectivity status (online/offline per branch), last successful sync timestamp, record counts synced vs. skipped, and a filterable date-range selector before triggering manual re-syncs.

### 6.5 [Master HRMS Integration] Night-Shift Pairing, Grace-Period Engine & Payroll Lock Protection

Feed raw biometric punches directly into Master HRMS Shift Rostering to handle overnight split shifts, grace periods, and overtime rounding automatically, while blocking overwrites on attendance dates already locked by a finalized Payroll run.
