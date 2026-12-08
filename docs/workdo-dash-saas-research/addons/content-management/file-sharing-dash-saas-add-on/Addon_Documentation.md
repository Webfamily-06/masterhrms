# File Sharing — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/file-sharing-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | File Sharing – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to share files securely and manage file access in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/file-sharing-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FileSharing |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 1108 words |
| **Embedded Workflow Screenshots** | 11 images |
| **Cross-Module References** | System Setup, Super Admin |
| **Detected UI Actions** | Save Changes, Create, Assign, Search, Filter, Download, Edit, Delete, View, Send |

---

## 2. End-to-End Functional Flow Explanation

Onboarding enforces a strict governance gate: before a company can upload files, its admin submits a Verification Request with supporting document attachments; the status displays as Pending until the Super Admin reviews the attachment in Verification Management and clicks Approve (or Reject). Once verified, the Company Admin configures Brand Settings (Logo, Favicon) and Additional Settings (download page Title, Button Text, Description). During daily operations in Manage Files, users upload an attachment, choose Assign Email or Shareable Link, optionally toggle Password Protection and Auto-Destroy (self-destruct after first download), assign internal users, and switch between List/Grid views to Preview, Download, Copy Link, or Edit. Every recipient download writes a telemetry event to Manage Activity (IP, Country, Device, OS, timestamp), while deleted files move to Manage Trash Files where admins can Restore or Permanently Delete them.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Company Submits Verification Request & Supporting Document"] --> B["Super Admin Reviews & Approves Verification Request"]
  B --> C["Configure Brand Settings & Download Page Copy"]
  C --> D["Upload File: Pick Email or Link, Password & Auto-Destroy"]
  D --> E["Distribute Encrypted Link or Assigned Email Access"]
  E --> F["Recipient Verifies Password & Downloads File"]
  F --> G["Log IP, Country, Device & OS in Manage Activity"]
  F --> H["Trigger Auto-Destroy or Soft-Delete to Manage Trash Files"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Unverified Company Access Gate | Unverified Company Admin navigates to File Sharing > Manage Files before Super Admin approval | Checks company verification record state (Pending / Rejected / Approved) | Blocks file creation controls and displays a verification notice linking to the Verification progress tracker (Send Request -> Pending -> Verified) |
| Super Admin Verification Approval | Super Admin opens Verification Management, reviews attached proof document, and clicks Approve | Updates company verification status from Pending to Approved, stamps Action Date, and enables file-upload permissions for the tenant | Updates Verification History table for both Super Admin and Company and immediately unlocks Manage Files creation |
| Secure File Upload & Policy Binding | User uploads a file, selects Assign Email or Shareable Link, toggles Password and Auto-Destroy, assigns users, and clicks Create | Stores file payload, hashes optional download password, generates encrypted share URL token, and records auto-destroy flag | Publishes the file in Manage Files (List/Grid views) with Copy Link, Preview, Download, and Edit actions enabled |
| Recipient Download & Auto-Destroy Enforcement | External recipient visits the branded download link, enters password (if enabled), and downloads the file | Validates password hash, streams file, increments Total Downloads, resolves IP geolocation/device/OS into Manage Activity, and deletes/expires file if Auto-Destroy is active | Delivers file download, appends forensic entry to Manage Activity, and invalidates future link access when Auto-Destroy triggers |
| Soft-Delete & Trash Recovery | User deletes an active file or clicks Restore / Delete inside Manage Trash Files | Moves file record to soft-deleted Trash preserving original Share Mode, Users, and Delete Date, or restores active status / purges binary from disk | Transitions record between Manage Files and Manage Trash Files while retaining deletion audit metadata |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The File Share Add-On lets you securely upload and share files with others through email or a shareable link. Before you can start sharing files, you’ll need to complete a quick verification process, which the super admin will review and approve. Once approved, you can upload files, protect them with a password if needed, and set them to delete automatically after download. You can also keep track of who downloaded your files and when, restore or permanently delete removed files, and customize how your platform looks and feels.

### How to Install the Add-On?

To Set Up the File Sharing Add-On, you can follow this link: Setup Add-On.

### How to Use The File Sharing Add-On?


#### System Setup


##### Brand Setting

- The Brand Settings section allows you to configure the basic branding of your file sharing platform. In this section, you can upload the Logo and Favicon by clicking “Browse” and enter the Footer Text. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `filesharing-dash10.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash10.webp))

##### Additional Settings

- The Additional Settings section allows you to configure the content displayed on the file download page. In this section, you can enter the File Title, File Button Text, and File Description, and upload a File Image by clicking “Browse”. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `filesharing-dash11.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash11.webp))

#### Verification Flow Explanation

- When you first access the File Sharing page, you will see a verification notice indicating that you need to complete verification before you can create or manage files. Under that note if you click on the verification, you will be navigated to the verification page. On the verification page you will see a create button, if you click on the button, the verification form will open.
- Here you need to upload your required file. Once you submit your verification request, it will show an “Applied Date”, “Particular Attachment” and have a “Pending” status.
- The super administrator will review your submitted documents and either approve or reject your verification request. You can check the status of your verification in the File Share Verification section. Once the super admin approves your request, you will receive an “Action Date” and your status will change to “Approved.”
- Only after your verification is approved can you access the Files section and start creating, uploading, and sharing files. Until then, the file creation features will remain blocked with the verification notice displayed. You can also delete the request if you want, but if you delete it all the data related to that file will be removed, you can also regain the file if you want.

- **UI Screenshot:** `filesharing-dash1.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash1.webp))

#### Manage Files

- To upload a new file, click the “Create” button and fill in the form. Choose the file from the Attachment field, then select a method for sharing the file, “Assign Email” or “Shared Link”, by using the radio button.
- Enable the “Auto Destroy” toggle if the file should be deleted after the first download, and enable “Secure the upload with a password” to add a Password. Select the Users who should have access from the dropdown (populated from the user management), and enter a Description.
- The list page displays a table of the file’s File Name, File Size, Filesharing Type, Users, Total Downloads, Is Pass Enable, Auto Destroy, File Status, and Action columns. Use the search bar to find a specific file.
- Click the List/Grid toggle to switch between the table view and a card-based grid view of the files.
- Click the Filters button to filter data by File Status, Filesharing Type, and Users using the dropdowns, then click Apply to filter the data or Clear to reset it.
- In the Action column, you can use the Copy Link option to get a shareable link, the edit option to update the file’s details, or the delete option to remove it from the system.

- **UI Screenshot:** `filesharing-dash2.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash2.webp))

The list page shows all your uploaded files in a table format. The columns display File Name, File Size, Filesharing Type (Email or Link), Users who have access, Total Downloads count, Is Pass Enable (password protection indicator), Auto Destroy settings, and File Status (Available or Not Available).

- **UI Screenshot:** `filesharing-dash3.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash3.webp))

Use the Search button to find specific files by name or other criteria. The Filter button allows you to filter files by File Status, Filesharing Type, and Users. The List/Grid Toggle button switches the view from table format to a visual grid layout showing file thumbnails and detailed information cards. The Per Page Selector lets you control how many files are displayed per page.

- **UI Screenshot:** `filesharing-dash4.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash4.webp))

#### Available actions in the Actions column include:

-Download to get the original file (only for available files)

-Preview to view images or documents directly in the browser

-Copy Link to get a ready-to-share encrypted link with file name and size information

-Edit to modify file settings

-Delete to remove files (moves to trash)

- **UI Screenshot:** `filesharing-dash5.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash5.webp))

#### Manage Activity

- The list page displays a table of Downloaded Files, IP Address, Last Download, Country, Device, and OS columns. Use the search bar to find a specific download activity.
- Click the Filters button to filter data by IP Address using the field, then click Apply to filter the data or Clear to reset it.
- In the Action column, you can use the view option to see detailed information about that download activity.

- **UI Screenshot:** `filesharing-dash6.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash6.webp))

#### Manage Trash Files

- The list page displays a table of the file’s File Name, File Size, Share Mode, Users, Delete Date, Auto Destroy, Status, and Action columns. Use the search bar to find a specific deleted file.
- Click the Filters button to filter data by File Status, Share Mode, and Users using the dropdowns, then click Apply to filter the data or Clear to reset it.
- In the Action column, you can use the Restore option to bring the file back to active status or the Delete option to permanently remove it from the system.

- **UI Screenshot:** `filesharing-dash7.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash7.webp))

#### Verification (Company View)

- The verification page displays a progress tracker showing “Verified”, “Send Request”, and “Status” stages, indicating your current verification stage.
- The Verification History table displays the Applied Date, Action Date, Status, and Attachment columns. Use the Attachment column to download the document you previously submitted.

- **UI Screenshot:** `filesharing-dash8.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash8.webp))

#### Verification Management (Super Admin View)

- The list page displays a table of the Company Name, Applied Date, Action Date, Status, Attachment, and Action columns. Use the search bar to find a specific verification request.
- Click the Filters button to filter data by Status using the dropdown, then click Apply to filter the data or Clear to reset it.
- In the Action column, you can use the View option to review the verification request and approve or reject it, or the Delete option to remove the verification record from the system.

- **UI Screenshot:** `filesharing-dash9.webp` — File Sharing Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash9.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (11 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 12 product screenshots and 11 documentation screenshots (updated through v8.3 for responsive UI and RTL), this is one of the richest visual modules in Batch 4. It includes a multi-step Verification progress stepper, a Super Admin Verification Management table, dual Brand/Additional Settings panels, List/Grid toggleable file catalogs with security indicator badges (Is Pass Enable, Auto Destroy), a forensic Manage Activity table with IP filters, and a mirrored Manage Trash Files view.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Brand Setting | `filesharing-dash10.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash10.webp) |
| 2 | Additional Settings | `filesharing-dash11.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash11.webp) |
| 3 | Verification Flow Explanation | `filesharing-dash1.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash1.webp) |
| 4 | Manage Files | `filesharing-dash2.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash2.webp) |
| 5 | Manage Files | `filesharing-dash3.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash3.webp) |
| 6 | Manage Files | `filesharing-dash4.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash4.webp) |
| 7 | Available actions in the Actions column include: | `filesharing-dash5.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash5.webp) |
| 8 | Manage Activity | `filesharing-dash6.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash6.webp) |
| 9 | Manage Trash Files | `filesharing-dash7.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash7.webp) |
| 10 | Verification (Company View) | `filesharing-dash8.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash8.webp) |
| 11 | Verification Management (Super Admin View) | `filesharing-dash9.webp` | File Sharing Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/filesharing-dash/filesharing-dash9.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in File Sharing Add-on : File Sharing Updated
- **v6.5** (July 14th 2025) [Updated]: Add-on : File Sharing Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : File Sharing Updated
- **v5.6** (December 23rd 2024) [Updated]: Add-on : File Sharing Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : File Sharing Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Pre-Upload Malware Scanning, Time-Based Link Expiry & Signed S3 URLs

Integrate ClamAV/cloud malware scanning before marking uploaded files downloadable, add configurable time-based link expiration (e.g., 24h/7d) and max-download counters alongside single-use Auto-Destroy, and serve downloads via short-lived pre-signed object storage URLs.

### 6.2 [Master HRMS Integration] Zero-Friction Secure Delivery for Offer Letters, Payslips & Exit Packs

Connect File Sharing directly to Master HRMS Payroll and Offboarding so HR can securely dispatch password-protected separation packets, background verification requests, or tax certificates to former employees who no longer have active ERP logins.

### 6.3 [Workflow & Automation] Automated Trash Retention Purge & Download Alert Notifications

Add configurable Trash auto-purge policies (e.g., permanently wipe soft-deleted files after 30 days for GDPR storage limitation) and notify the file owner in real time when an external recipient downloads a high-sensitivity Auto-Destroy document.

### 6.4 [UX & UI] Bulk Multi-File Bundle Sharing & Download Verification OTP

Allow grouping multiple attachments into a single password-protected transfer bundle (auto-zipped on download) and offer optional email-OTP verification so shared links cannot be downloaded by unauthorized forwardees.
