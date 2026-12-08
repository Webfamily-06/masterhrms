# File Sharing — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | File Sharing |
| **Full Marketplace Title** | File Sharing – Dash SaaS Add-On |
| **SEO Positioning Headline** | Secure File Sharing Software for Controlled Document Access |
| **Slug / Product ID** | `file-sharing-dash-saas-add-on` (WP ID: `3673`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #23 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 159 sales · 4.8/5 (12 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/file-sharing-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/file-sharing-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FileSharing |
| **Captured Media Assets** | 12 Product Images · 11 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 1108 Words |

---

## 2. Core Add-On Function

File Sharing provides a governed, auditable external and internal file transfer service within WorkDo Dash SaaS featuring password protection, one-time auto-destroy downloads, and mandatory Super Admin tenant verification before sharing is unlocked. Companies brand their external download pages, assign files via email or encrypted shareable links, recover soft-deleted assets from Trash, and inspect forensic download telemetry (IP address, country, device, OS, timestamp). It prevents uncontrolled shadow-IT file transfers (such as unmonitored WeTransfer links) for sensitive HR, legal, and client files.

### Primary Roles & Actors
- **Super Administrator (Tenant Verification Reviewer)**
- **Company Administrator (Brand & File Governance)**
- **HR / Finance / Operations Staff (File Uploaders)**
- **Internal Assigned Users & External File Recipients**

### Key Functional Capabilities
- Mandatory tenant Verification Gate requiring companies to upload verification documents with progress tracker (Verified / Send Request / Status) and Super Admin approval/rejection workflow before file creation unlocks
- Dual distribution methods (Assign Email or Shareable Encrypted Link) with optional Password Protection, Auto-Destroy after first download, and multi-user assignment
- Dual List View and Grid View file catalog displaying File Name, File Size, Share Type, Users, Total Downloads, Password/Auto-Destroy flags, Status, Preview, Download, Copy Link, and Edit controls
- Forensic Manage Activity audit log capturing Downloaded Files, IP Address, Last Download timestamp, Country, Device, and OS with IP filtering and detailed activity view
- Soft-delete Manage Trash Files recovery bin displaying original share mode, recipients, delete date, and one-click Restore or Permanent Delete
- White-label System Setup combining Brand Settings (Logo, Favicon, footer) and Additional Settings (File Title, Download Button Text, File Description)

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Super Admin`

---

## 3. High-Level Add-On Flow

Onboarding enforces a strict governance gate: before a company can upload files, its admin submits a Verification Request with supporting document attachments; the status displays as Pending until the Super Admin reviews the attachment in Verification Management and clicks Approve (or Reject). Once verified, the Company Admin configures Brand Settings (Logo, Favicon) and Additional Settings (download page Title, Button Text, Description). During daily operations in Manage Files, users upload an attachment, choose Assign Email or Shareable Link, optionally toggle Password Protection and Auto-Destroy (self-destruct after first download), assign internal users, and switch between List/Grid views to Preview, Download, Copy Link, or Edit. Every recipient download writes a telemetry event to Manage Activity (IP, Country, Device, OS, timestamp), while deleted files move to Manage Trash Files where admins can Restore or Permanently Delete them.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Unverified Company Access Gate | Unverified Company Admin navigates to File Sharing > Manage Files before Super Admin approval | Checks company verification record state (Pending / Rejected / Approved) | Blocks file creation controls and displays a verification notice linking to the Verification progress tracker (Send Request -> Pending -> Verified) |
| Super Admin Verification Approval | Super Admin opens Verification Management, reviews attached proof document, and clicks Approve | Updates company verification status from Pending to Approved, stamps Action Date, and enables file-upload permissions for the tenant | Updates Verification History table for both Super Admin and Company and immediately unlocks Manage Files creation |
| Secure File Upload & Policy Binding | User uploads a file, selects Assign Email or Shareable Link, toggles Password and Auto-Destroy, assigns users, and clicks Create | Stores file payload, hashes optional download password, generates encrypted share URL token, and records auto-destroy flag | Publishes the file in Manage Files (List/Grid views) with Copy Link, Preview, Download, and Edit actions enabled |
| Recipient Download & Auto-Destroy Enforcement | External recipient visits the branded download link, enters password (if enabled), and downloads the file | Validates password hash, streams file, increments Total Downloads, resolves IP geolocation/device/OS into Manage Activity, and deletes/expires file if Auto-Destroy is active | Delivers file download, appends forensic entry to Manage Activity, and invalidates future link access when Auto-Destroy triggers |
| Soft-Delete & Trash Recovery | User deletes an active file or clicks Restore / Delete inside Manage Trash Files | Moves file record to soft-deleted Trash preserving original Share Mode, Users, and Delete Date, or restores active status / purges binary from disk | Transitions record between Manage Files and Manage Trash Files while retaining deletion audit metadata |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in File Sharing Add-on : File Sharing Updated |
| `v6.5` | July 14th 2025 | Updated | Add-on : File Sharing Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : File Sharing Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : File Sharing Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : File Sharing Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Pre-Upload Malware Scanning, Time-Based Link Expiry & Signed S3 URLs**
   Integrate ClamAV/cloud malware scanning before marking uploaded files downloadable, add configurable time-based link expiration (e.g., 24h/7d) and max-download counters alongside single-use Auto-Destroy, and serve downloads via short-lived pre-signed object storage URLs.

2. **[Master HRMS Integration] Zero-Friction Secure Delivery for Offer Letters, Payslips & Exit Packs**
   Connect File Sharing directly to Master HRMS Payroll and Offboarding so HR can securely dispatch password-protected separation packets, background verification requests, or tax certificates to former employees who no longer have active ERP logins.

3. **[Workflow & Automation] Automated Trash Retention Purge & Download Alert Notifications**
   Add configurable Trash auto-purge policies (e.g., permanently wipe soft-deleted files after 30 days for GDPR storage limitation) and notify the file owner in real time when an external recipient downloads a high-sensitivity Auto-Destroy document.

4. **[UX & UI] Bulk Multi-File Bundle Sharing & Download Verification OTP**
   Allow grouping multiple attachments into a single password-protected transfer bundle (auto-zipped on download) and offer optional email-OTP verification so shared links cannot be downloaded by unauthorized forwardees.
