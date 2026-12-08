# GoogleDrive — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-drive-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Drive – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to store, sync, and manage files with Google Drive in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-drive-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleDrive |
| **Documented Sections** | 25 |
| **Documentation Word Count** | 844 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Project, Sales, Invoice, Contract, Webhook, Workflow, Appointment, Lead, Deal |
| **Detected UI Actions** | Save Changes, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings > Google Drive Settings: the admin copies the displayed Authorised Redirect URI, creates OAuth credentials in Google Cloud Console following the inline Setup Instructions, toggles Enable Google Drive Integration on, enters Client ID and Client Secret, enables desired submodules across the 20+ module matrix (such as HRM, Accounting, CRM, Project, Contract), and clicks Save Changes before completing Google OAuth authorization. In daily use, enabled modules expose integrated Google Drive panels where staff link Drive folders to submodules, browse files in visual Grid or structured List views, and open or edit files via Google's embedded Viewer/Editor directly inside Dash SaaS.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Copy Redirect URI & Create OAuth App in Google Cloud Console"] --> B["Enable Google Drive Toggle & Save Client ID/Secret in Settings"]
  B --> C["Select Enabled Submodules Across HRM, CRM, Accounting, Project"]
  C --> D["Complete Google Account OAuth Authorization"]
  D --> E["Link Google Drive Folders to Active ERP Submodules"]
  E --> F["Browse Synced Files via Visual Grid View or Organized List View"]
  F --> G["Open & Edit Documents, Sheets & Images in Google Viewer/Editor"]
  G --> H["Persist Changes Directly to Connected Google Drive Storage"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| OAuth Setup & Credential Saving | Admin toggles Enable Google Drive Integration, inputs Client ID and Client Secret, activates target modules, and clicks Save Changes | Saves OAuth client settings and module activation flags, preparing the OAuth authorization URL | Confirms settings saved and exposes Google Drive authorization and module panels across all toggled add-ons |
| Google Account Authorization | Admin/user authenticates via Google OAuth consent screen using registered Redirect URI | Exchanges OAuth authorization code for Google Drive API access and refresh tokens | Establishes live Drive connectivity and loads root/submodule folders inside Dash SaaS |
| Submodule Folder Mapping & Browsing | User opens Google Drive panel from an enabled module (e.g., HRM or Project) and toggles List/Grid view | Queries Google Drive API for files and thumbnails inside the mapped submodule folder | Renders image thumbnails in Grid View or file metadata rows in List View with direct preview/edit links |
| Inline Cloud Viewing & Editing | User opens a document, spreadsheet, or image from the embedded Drive listing | Launches Google File Viewer/Editor URL with authenticated session permissions | Allows real-time viewing or editing without downloading copies locally, saving changes directly in Google Drive |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Introducing the Google Drive Integration! This integration revolutionizes your file management experience by bringing your Google Drive files directly into your platform. Say goodbye to the hassle of switching between applications and dealing with downloads. With this integration, you can effortlessly access your documents and files, all without the need to save them locally.

Our settings page for Google Drive Integration streamlines the setup process, allowing you to configure your Client ID and Client Secret, copy the provided Webhook URL, choose sub-Add-Ons to enable, and complete a secure authentication process with Google. The platform enhances your Google Drive experience by offering visual grids, organized lists, and the ability to link Google Drive folders to specific sub-Add-Ons, enabling better collaboration and structured file management. Elevate your workflow with seamless access, effortless editing, and precision-driven integration — all within the intuitive Workdo-dash platform. Try it now and unlock a new level of productivity and efficiency.

### How to Install the Add-On?

To Set Up the Google Drive Add-On, you can follow this link: Setup Add-On.

### How to use the Google Drive Add-On?


#### System Settings

- To activate this Add-On, navigate to the Settings page and find the Google Drive Settings section. Toggle Enable Google Drive Integration to allow files to be stored in Google Drive.
- Before creating your OAuth credentials in Google Cloud Console, copy the redirect URL shown on this page and add it under the “Authorised redirect URIs” section while setting up your credentials.
- Once enabled, enter your Client ID and Client Secret.
- To help you generate the Client ID and Client Secret, the settings page includes a “Setup Instructions” guide with the following steps:
- Below the authentication section, the Connections Settings area lets you choose exactly where Google Drive integration is available across the system. Modules are grouped under tabs such as General, Accounting, AI Image, Contract, HRM, CRM, POS, Product & Service, Sales, Project, and several others.
- Within each tab, individual features are listed with their own toggles; for example, under General, you’ll find Sales Invoice, Proposal, Purchase Invoice, and Warehouse. Enable a toggle to allow files for that specific feature to be stored in Google Drive.
- After entering all required details, click the Save Changes button. Once your credentials are saved, authenticate with Google to complete the connection. The Authentication Status section will update to reflect whether your account is connected; until then, it displays as Not Authenticated, with a note to save the Client ID and Client Secret first.

- **UI Screenshot:** `googledrive-dash1.webp` — google drive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash1.webp))

- Once connected, you can access your Google Drive files directly from the platform, so you don’t need to switch apps.
- Once you set up this Add-On, a Google Drive icon will appear at the top of the page for any feature you have enabled in the system settings. E.g., if you enable the Sales Invoice feature, the icon will be visible on the Sales Invoice page. Clicking the icon will display the files you’ve added from Google Drive.
- You can add new files using the create button, open files in Google Drive with the button next to it, and delete files. If you delete a file on the platform, it will also be removed from Google Drive, and if you delete a file from Google Drive, it will be removed from the platform too.

- **UI Screenshot:** `googledrive-dash2.webp` — google drive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash2.webp))

- Browse your Google Drive documents, files, and folders without downloading them.
- Organize and view files in grids or lists for easy navigation.
- Link Google Drive folders to sub-Add-Ons for better organization and teamwork.
- Any changes made to a file in Google Drive will show up in the platform’s files, and changes made in the platform will be reflected in Google Drive as well.
- Enjoy smooth syncing and easy access to all your files without the hassle of app switching.

- **UI Screenshot:** `googledrive-dash3.webp` — google drive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash3.webp))

For example, if you enable the create user setting from General, then the notification via Google Drive will be sent to that particular user when the user is created.

#### Accounting

- New Customer
- New Revenue
- New Vendor
- Bank Transfer Payment Status Updated

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Contract

- New Contracts

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### POS

- POS Order

#### Product and Service

- Products

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### AI Document

- Documents

#### Notes

- New Note

#### AI Image

- Generated Image

#### School-Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Time Table

#### Insurance Management

- Policies
- Claim

#### Courier Management

- Pending Courier
- Payment Information

#### Freight Management System

- Freight Customer
- Freight BookingRequest
- Freight Invoice

#### Garage Management

- Garage Vehicle
- Garage Jobcard

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### Innovation Center

- New Creativity
- New Challenge
- New Category

#### To Do

- New To Do
- Complete To Do

#### Visitor Management

- New Visitor
- New Visit Purposes

So, this is how you can use the Google Drive Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 8 product screenshots and 3 documentation screenshots (updated in v8.2 and v8.3 for UI polish and RTL), the interface consists of a comprehensive Settings configuration page (enable toggle, copyable Redirect URI, Client ID/Secret, Setup Instructions accordion, and a long categorized checklist of 20+ module toggles) paired with embedded Grid/List Drive browser panels inside enabled ERP modules.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `googledrive-dash1.webp` | google drive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash1.webp) |
| 2 | System Settings | `googledrive-dash2.webp` | google drive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash2.webp) |
| 3 | System Settings | `googledrive-dash3.webp` | google drive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/googledrive-dash/googledrive-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in GoogleDrive Add-on : GoogleDrive Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Google Drive Add-on : Google Drive Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : Google Drive Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Fix Documentation/Code Event Mismatch & Support Google Shared Drives

Audit the 20+ module toggle list (whose documentation mirrors event-notification items like 'Leave Approve/Reject' and 'New Monthly Payslip') to provide true automated archival rules (e.g., auto-save generated Payslip PDFs into /HR/Employees/{ID}/Payslips) and add Google Workspace Shared Drives (Team Drives) support using supportsAllDrives=true so company files do not break when an admin leaves.

### 6.2 [Security & Compliance] Least-Privilege Drive Scopes (drive.file) & Role-Gated Folder ACLs

Replace overly broad full-account Drive scopes with scoped folder/app-created permissions (drive.file) or service-account domain delegation, and enforce ERP role permissions so non-HR users cannot browse HRM Drive folders through a shared company OAuth token.

### 6.3 [Master HRMS Integration] Auto-Provision Per-Employee HR Folder Hierarchy on Hire

Automatically generate standardized Google Drive folder trees (/Employees/{EmpCode}-{Name}/Contracts, Payslips, Performance, Tax) upon Master HRMS onboarding and mirror Drive file links inside the Employee Documents tab.

### 6.4 [UX & UI] Direct Drag-and-Drop Upload, Breadcrumb Navigation & Quota Telemetry

Enhance the module Drive panel with multi-file drag-and-drop uploads, deep folder breadcrumb trails, file type/date filters, and a live Google Drive storage quota indicator.
