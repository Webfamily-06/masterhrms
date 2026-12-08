# Backup & Restore — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Backup & Restore |
| **Full Marketplace Title** | Backup & Restore – Dash SaaS Add-On |
| **SEO Positioning Headline** | Database Backup and Restore Software for Data Recovery |
| **Slug / Product ID** | `backup-restore-dash-saas-add-on` (WP ID: `8812`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #37 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 129 sales · 4.8/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 January 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/backup-restore-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/backup-restore-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BackupRestore |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 591 Words |

---

## 2. Core Add-On Function

Backup & Restore provides Super Administrators in WorkDo Dash SaaS with self-service database and project file snapshot creation, queue monitoring, local download, and point-in-time system restoration to protect against hardware failures, human error, or security incidents. Access is strictly confined to the Super Admin panel, where operators create uniquely named Full (Database + Files), Database Only, or Files backups with selective directory restoration controls. It establishes baseline operational disaster recovery without requiring SSH terminal access for routine snapshots.

### Primary Roles & Actors
- **Super Administrator (Exclusive Authorized Role)**
- **Platform Site Reliability / DevOps Engineer**
- **IT Disaster Recovery Coordinator**

### Key Functional Capabilities
- Strict Super Admin-only access control isolating backup creation, download, restoration, and deletion from tenant Company Admins
- Flexible Backup Type selection supporting Full Backup (Database + Files), Database Only, and Files-only archives with unique user-defined Backup Names
- Selective 'Select Directories to Restore' configuration letting admins define which project directories are eligible during restoration
- Centralized System Backups management table displaying Backup Name, Size, Date, Type (Full/Database/Files), color-coded Status (Pending, Processing, Completed), and Actions (Download, Restore, Delete)
- Deterministic server storage path mapping under storage/app/public/media/backups for manual server-side retrieval or inspection

### Cross-Module Ecosystem Touchpoints
`Project` · `Super Admin` · `Assets`

---

## 3. High-Level Add-On Flow

Exclusive to the Super Admin Panel, an administrator opens Backup & Restore > System Backups and clicks Create Backup. They provide a unique Backup Name, choose a Backup Type (Full Backup [Database + Files], Database Only, or Files), and select target directories in the 'Select Directories to Restore' checklist. Upon submission, the job enters the System Backups list as Pending, transitions to Processing while archiving the SQL dump and/or filesystem zip into storage/app/public/media/backups, and finally marks Completed with its computed Size and Date. Once Completed, the Actions column unlocks Download (retrieving the archive locally), Restore (rolling back the database and selected directories to that snapshot), and Delete.

```mermaid
flowchart TD
  A["Super Admin Opens System Backups & Clicks Create Backup"] --> B["Enter Unique Backup Name & Choose Type (Full, Database, Files)"]
  B --> C["Select Target Directories in Select Directories to Restore"]
  C --> D["Queue Snapshot Job (Status: Pending -> Processing)"]
  D --> E["Dump Database & Archive Files to storage/app/public/media/backups"]
  E --> F["Mark Snapshot Completed & Compute Archive Size/Timestamp"]
  F --> G["Super Admin Downloads Local Archive or Deletes Old Snapshot"]
  F --> H["Super Admin Triggers Restore to Roll Back DB & Selected Directories"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Backup Job Creation & Queuing | Super Admin submits Create Backup with unique Backup Name, Backup Type, and directory selections | Validates unique name and dispatches backup generation job (mysqldump + zip archive) with initial Pending state | Appends the new backup row to System Backups with Status badge 'Pending' -> 'Processing' while disabling Restore/Download actions |
| Archive Finalization | Background backup worker completes database export and/or file compression | Writes archive to storage/app/public/media/backups, measures file byte size, and updates record status to Completed | Switches color-coded Status label to 'Completed', displays Size and Date, and unlocks Download, Restore, and Delete action buttons |
| Local Backup Download | Super Admin clicks Download on a Completed backup row | Verifies Super Admin session and streams the stored database/file archive from server storage | Delivers the downloadable backup archive to the administrator's workstation for offsite safekeeping |
| System State Restoration | Super Admin clicks Restore on a Completed snapshot and confirms | Re-imports the archived SQL database snapshot and restores only the selected project directories to match the restore point | Rolls back the platform state to the chosen restore point and reports completion status |
| Backup Cleanup | Super Admin clicks Delete on an obsolete backup record | Unlinks the archive binary from disk and removes the metadata record from System Backups | Removes the row from the management table and reclaims server disk storage |


---

## 5. Changelog & Version History

- **Published:** 18 January 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Backup & Restore Add-on : Backup & Restore Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Backup & Restore Add-on : Backup & Restore Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Backup & Restore Add-on : Backup & Restore Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Backup & Restore Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] CRITICAL: Move Backups Out of Web-Accessible storage/app/public & Encrypt Archives**
   Immediately remediate the severe vulnerability revealed in documentation: storing SQL dumps inside storage/app/public/media/backups exposes complete tenant databases (passwords, PII, payroll data) to public web download via Laravel's public/storage symlink! Relocate archives to private non-web-root storage (storage/app/private/backups) or private S3/R2 buckets with AES-256-GCM encryption and SHA-256 integrity checksums.

2. **[Workflow & Automation] Scheduled Cron Backups, Offsite S3/R2 Replication & GFS Retention Pruning**
   Add automated recurring backup schedules (hourly DB, nightly full) with off-server replication to immutable S3/Cloudflare R2 Object Lock buckets and Grandfather-Father-Son retention pruning so a single server failure never destroys both the live database and its only local backups.

3. **[Architecture & API] Pre-Restore Safety Snapshot, Maintenance Mode Lock & Automated Restore Verification**
   Automatically enable Maintenance Mode and capture a pre-restore rollback snapshot before executing any Restore operation (preventing partial corrupted writes during live user traffic), and run periodic automated restore-integrity checks on an isolated staging DB.

4. **[Master HRMS Integration] Tenant-Scoped Export/Restore & Re-Authentication Step-Up for Destructive Restores**
   Support single-tenant (single company) logical backup and restore for SaaS HR customers alongside full-platform snapshots, and require Super Admin 2FA TOTP step-up confirmation plus typed backup-name verification before executing any Restore.
