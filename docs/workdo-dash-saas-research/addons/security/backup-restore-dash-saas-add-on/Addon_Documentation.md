# Backup & Restore — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/backup-restore-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Backup & Restore – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create backups and restore data in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/backup-restore-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BackupRestore |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 591 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Project, Super Admin, Assets |
| **Detected UI Actions** | Create, Download, Delete |

---

## 2. End-to-End Functional Flow Explanation

Exclusive to the Super Admin Panel, an administrator opens Backup & Restore > System Backups and clicks Create Backup. They provide a unique Backup Name, choose a Backup Type (Full Backup [Database + Files], Database Only, or Files), and select target directories in the 'Select Directories to Restore' checklist. Upon submission, the job enters the System Backups list as Pending, transitions to Processing while archiving the SQL dump and/or filesystem zip into storage/app/public/media/backups, and finally marks Completed with its computed Size and Date. Once Completed, the Actions column unlocks Download (retrieving the archive locally), Restore (rolling back the database and selected directories to that snapshot), and Delete.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Backup Job Creation & Queuing | Super Admin submits Create Backup with unique Backup Name, Backup Type, and directory selections | Validates unique name and dispatches backup generation job (mysqldump + zip archive) with initial Pending state | Appends the new backup row to System Backups with Status badge 'Pending' -> 'Processing' while disabling Restore/Download actions |
| Archive Finalization | Background backup worker completes database export and/or file compression | Writes archive to storage/app/public/media/backups, measures file byte size, and updates record status to Completed | Switches color-coded Status label to 'Completed', displays Size and Date, and unlocks Download, Restore, and Delete action buttons |
| Local Backup Download | Super Admin clicks Download on a Completed backup row | Verifies Super Admin session and streams the stored database/file archive from server storage | Delivers the downloadable backup archive to the administrator's workstation for offsite safekeeping |
| System State Restoration | Super Admin clicks Restore on a Completed snapshot and confirms | Re-imports the archived SQL database snapshot and restores only the selected project directories to match the restore point | Rolls back the platform state to the chosen restore point and reports completion status |
| Backup Cleanup | Super Admin clicks Delete on an obsolete backup record | Unlinks the archive binary from disk and removes the metadata record from System Backups | Removes the row from the management table and reclaims server disk storage |


### Documented Data Table Schemas
- **Columns:** Backup Name, Size, Date, Type, Status, and Actions, providing centralized management of your system backups


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Backup & Restore software is a comprehensive data protection and recovery platform designed to help system administrators and IT professionals safeguard critical business data through automated backup processes. This system provides complete control over database and file backup operations, allowing users to create, manage, and restore backups of both database content and project files. The software supports selective backup options, enabling users to choose between database-only backups, file-only backups, or comprehensive full system backups. All backup operations are managed through the Super Admin Panel, ensuring that only authorized personnel can perform these critical data protection tasks. Whether you need to create regular backup schedules, perform emergency data recovery, or maintain data compliance requirements, this software provides all the tools needed to ensure your business data remains secure and recoverable.

### How to Install the Add-On?

To Set Up the Backup & Restore Add-On, you can follow this link: Setup Add-On.

### How To Use the Backup & Restore Add-On?


#### Creating a New Backup

- To create a new backup, navigate to the System Backups section in the Backup & Restore section from the Super Admin Panel and click the “Create Backup” button. This functionality is restricted to authorized administrators only.
- Enter a unique Backup Name that indicates the backup’s purpose or timing for easier identification during restoration or management.
- Select your Backup Type from three available options: “Full Backup (Database + Files)” for comprehensive system recovery, including database and project files, “Database Only” for database content and structures only, or “Files Only” for project directories and files only.
- In the “Select Directories to Restore” section, choose which directories to include in your backup. All selected content will be backed up, but only the chosen items will be restored when using this backup. The system organizes directories into categories: “User Content & Media”, “Frontend & UI”, “Backend & Logic”, “Database & Structure”, and “Custom Development”.
- Available directories include Uploaded Files, Public Assets, JavaScript/React, Stylesheets, Blade Templates, Application Code, Routes, Configuration, Migrations, Seeders, and Custom Packages. Each option displays a checkbox, name, description, and file path. Select or deselect directories as needed using individual checkboxes.
- Click “Create” to initiate the backup process or “Cancel” to exit. The system will process your request and redirect you to the backup list page to monitor the status.

- **UI Screenshot:** `backup-restore-dash1.webp` — Backup & Restore Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash1.webp))

#### Backup List and Management

- The System Backups list page displays all backup records with columns for Backup Name, Size, Date, Type, Status, and Actions, providing centralized management of your system backups.
- The Type column indicates “Full”, “Database”, or “Files”. The Size column shows the backup file size for storage management. The Date column displays creation timestamps for identifying recent backups.
- The Status column shows color-coded labels: “Completed” for ready backups, “Processing” for backups being created, and “Pending” for queued backups.
- For completed backups, the Actions column provides Download to retrieve files locally, Restore to recover system state, and Delete to remove unnecessary backups. Processing or pending backups only allow deletion.
- Regularly review your backup list to maintain recent backups for emergency recovery. Delete old backups to free storage space while keeping at least one recent complete backup.

- **UI Screenshot:** `backup-restore-dash2.webp` — Backup & Restore Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash2.webp))

#### System-Defined Backup Path

- All created backups are securely stored within the project directory under clearly defined paths. Database backup files are saved in the storage/app/public/media/backups folder, while project file archives are stored in the storage/app/public/media/backups directory.
- These structured storage paths make it easy for administrators to access, organize, and manage backup files directly from the server. Each file can be manually retrieved or restored as needed, ensuring clear traceability and efficient recovery processes.

- **UI Screenshot:** `backup-restore-dash3.webp` — Backup & Restore Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 6 product screenshots and 3 documentation screenshots (iterated across v7.9, v8.0, and v8.3 for UI polish and RTL), the UI centers on the Super Admin System Backups table (Backup Name, Size, Date, Type, color-coded Status badges for Pending/Processing/Completed, and Download/Restore/Delete Actions) paired with a Create Backup modal containing Backup Name, 3 Backup Type radio/select options, and the Select Directories to Restore checklist.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Creating a New Backup | `backup-restore-dash1.webp` | Backup & Restore Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash1.webp) |
| 2 | Backup List and Management | `backup-restore-dash2.webp` | Backup & Restore Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash2.webp) |
| 3 | System-Defined Backup Path | `backup-restore-dash3.webp` | Backup & Restore Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/backup-restore-dash/backup-restore-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 January 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Backup & Restore Add-on : Backup & Restore Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Backup & Restore Add-on : Backup & Restore Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Backup & Restore Add-on : Backup & Restore Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Backup & Restore Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] CRITICAL: Move Backups Out of Web-Accessible storage/app/public & Encrypt Archives

Immediately remediate the severe vulnerability revealed in documentation: storing SQL dumps inside storage/app/public/media/backups exposes complete tenant databases (passwords, PII, payroll data) to public web download via Laravel's public/storage symlink! Relocate archives to private non-web-root storage (storage/app/private/backups) or private S3/R2 buckets with AES-256-GCM encryption and SHA-256 integrity checksums.

### 6.2 [Workflow & Automation] Scheduled Cron Backups, Offsite S3/R2 Replication & GFS Retention Pruning

Add automated recurring backup schedules (hourly DB, nightly full) with off-server replication to immutable S3/Cloudflare R2 Object Lock buckets and Grandfather-Father-Son retention pruning so a single server failure never destroys both the live database and its only local backups.

### 6.3 [Architecture & API] Pre-Restore Safety Snapshot, Maintenance Mode Lock & Automated Restore Verification

Automatically enable Maintenance Mode and capture a pre-restore rollback snapshot before executing any Restore operation (preventing partial corrupted writes during live user traffic), and run periodic automated restore-integrity checks on an isolated staging DB.

### 6.4 [Master HRMS Integration] Tenant-Scoped Export/Restore & Re-Authentication Step-Up for Destructive Restores

Support single-tenant (single company) logical backup and restore for SaaS HR customers alongside full-platform snapshots, and require Super Admin 2FA TOTP step-up confirmation plus typed backup-name verification before executing any Restore.
