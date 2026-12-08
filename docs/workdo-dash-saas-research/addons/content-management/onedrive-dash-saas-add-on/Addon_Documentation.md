# OneDrive — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/onedrive-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | OneDrive – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to store, sync, and manage files with OneDrive in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/onedrive-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OneDrive |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 719 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Project, Sales, Invoice, Contract, Appointment, Lead, Deal |
| **Detected UI Actions** | Save Changes, View, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins inside Settings > OneDrive Settings, where the administrator copies the generated Redirect URI, registers an application in Microsoft Azure Portal following the inline Setup Instructions, enables the OneDrive Integration toggle, saves Client ID and Client Secret, selects which operational modules (such as HRM, Accounting, CRM, Project, Contract, POS) should integrate, and completes Microsoft OAuth consent. During daily operations, staff access embedded OneDrive panels inside enabled modules, link module records to specific OneDrive folders, browse media in visual Grid View or structured List View, upload new files directly to cloud storage, and launch the integrated Microsoft Viewer/Editor to modify Office files in place.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Copy Redirect URI & Register App in Microsoft Azure Portal"] --> B["Enable OneDrive Toggle & Save Client ID/Secret in Settings"]
  B --> C["Toggle Target Modules Across HRM, CRM, Accounting & Project"]
  C --> D["Authenticate Microsoft Account via Azure OAuth"]
  D --> E["Link OneDrive Cloud Folders to Enabled ERP Submodules"]
  E --> F["Browse & Upload Files via Grid View or List View"]
  F --> G["Open Office Docs & Images in Embedded Viewer/Editor"]
  G --> H["Auto-Save Updates Directly to Microsoft 365 OneDrive"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Settings Persistence | Admin toggles Enable OneDrive Integration, inputs Client ID and Client Secret, checks module toggles, and clicks Save Changes | Persists Azure OAuth configuration and module integration bitmask in workspace settings | Confirms settings saved and exposes OneDrive authorization and module triggers across all enabled add-ons |
| Microsoft OAuth Authorization | Admin initiates Microsoft login via registered Azure Redirect URI | Exchanges OAuth code with Microsoft identity platform for Microsoft Graph Files.ReadWrite tokens | Establishes authenticated OneDrive connectivity and displays connected cloud directory structure |
| Submodule Folder Linking & Browsing | User opens OneDrive inside an enabled module (e.g., HRM or Project) and switches between Grid View and List View | Queries Microsoft Graph DriveItem children and thumbnail facets for the assigned OneDrive folder | Renders responsive media thumbnails in Grid View or tabular file listings in List View |
| In-Place File Viewing & Upload | User uploads a file or clicks View/Edit on a Word or Excel document inside the OneDrive panel | Streams binary upload to Microsoft Graph drive endpoint or generates authenticated Office Online preview/edit link | Persists the file in OneDrive immediately or opens the document in the integrated viewer/editor without local download |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The OneDrive Add-On connects your OneDrive storage with the platform, allowing you to access and manage your files in one place without switching between different applications. Once set up, you can browse, upload, and organize your files directly within the platform. Any changes made to the files will be updated on both OneDrive and the platform. The setup process is straightforward—upload your OneDrive credentials, enable the necessary features, and start using your files right away. This documentation provides a detailed guide to help you get started and make full use of the OneDrive Add-On.

### How to Install the Add-On

To Set Up the OneDrive Add-On you can follow this link: Setup Add-On.

### How to use the OneDrive Add-On?


#### System Settings

- To activate this Add-On, navigate to the Settings page and find the OneDrive Settings section. Toggle Enable OneDrive Integration to allow files to be stored in OneDrive.
- Before creating your app registration in Azure Portal, copy the redirect URL shown on this page and add it under the “Redirect URIs” section while setting up your app registration.
- Once enabled, enter your Client ID and Client Secret.
- To help you generate the Client ID and Client Secret, the settings page includes a “Setup Instructions” guide with the following steps:
- Below the authentication section, the Connections Settings area lets you choose exactly where OneDrive integration is available across the system. Modules are grouped under tabs such as General, Accounting, Product & Service, CRM, AI Image, Contract, HRM, POS, Sales, Project, AI Document, Notes, and several others.
- Within each tab, individual features are listed with their own toggles; for example, under General, you’ll find Sales Invoice, Proposal, Purchase Invoice, and Warehouse. Enable a toggle to allow files for that specific feature to be stored in OneDrive.
- After entering all required details, click the Save Changes button. Once your credentials are saved, authenticate with OneDrive to complete the connection. The Authentication Status section will update to reflect whether your account is connected; until then, it displays as Not Authenticated, with a note to save the Client ID and Client Secret first.

- **UI Screenshot:** `onedrive-dash1.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash1.webp))

- Once the integration is complete, you’ll be able to access your OneDrive files directly from the platform, eliminating the need to switch between different applications.
- After setting up this Add-On, a OneDrive icon will appear at the top of any feature you have activated in the system settings. For instance, if you enable the Sales Invoice feature, you’ll see the OneDrive icon on the Sales Invoice page. Clicking this icon will show all the files you’ve added from OneDrive.
- You can upload new files using the add button,and remove files when necessary. Deleting a file on the platform will also remove it from OneDrive, and vice versa.

- **UI Screenshot:** `onedrive-dash2.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash2.webp))

- View and manage your OneDrive documents and folders without downloading them.
- Organize files in grid or list format for easier navigation.
- Connect OneDrive folders to different features for improved collaboration.
- Any modifications made to a file in OneDrive will automatically reflect in the platform, and changes made in the platform will update in OneDrive.
- Experience effortless synchronization and quick access to your files without constantly switching between tools.

- **UI Screenshot:** `onedrive-dash3.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash3.webp))

For example, if you enable the create user setting from General, then the notification via OneDrive will be sent to that particular user when the user is created.

#### Accounting

- New Customer
- New Revenue
- New Vendor
- Bank Transfer Payment Status Updated

#### Product & Service

- Products

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### AI Image

- Generated Image

#### Contract

- New Contract

#### Hrm

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### Pos

- Pos Order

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

#### School / Institute Management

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
- Freight Booking Request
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

#### ToDo

- New To Do
- Complete To Do

#### Visitor Management

- New Visitor
- New Visit Purposes

So, this is how you can use the OneDrive Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 8 product screenshots and 3 documentation screenshots (updated in v8.4 for responsive UI and RTL), the interface centers on a OneDrive Settings screen featuring the enable toggle, copyable Azure Redirect URI, Client ID/Secret inputs, Setup Instructions guide, and a categorized checklist of ~19 module toggles, paired with clean Grid/List file browser panels embedded in activated modules.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `onedrive-dash1.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash1.webp) |
| 2 | System Settings | `onedrive-dash2.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash2.webp) |
| 3 | System Settings | `onedrive-dash3.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onedrive-dash/onedrive-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 September 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in OneDrive Add-on : OneDrive Updated
- **v2.6** (September 15th 2023) [Added]: Add-on : OneDrive Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add SharePoint Document Library Support & Tenant ID Pinning

Extend beyond personal user OneDrive (/me/drive) to support Microsoft 365 SharePoint Sites and Document Libraries (/sites/{site-id}/drive) with explicit Azure Tenant ID configuration so enterprise HR and Finance archives remain centrally owned rather than tied to one employee's OneDrive account.

### 6.2 [Security & Compliance] Automated Azure Client Secret Expiry Monitoring & Role-Scoped Folder ACLs

Track Azure App client secret expiration dates (which expire every 6-24 months in Entra ID) with proactive admin alerts 30 days ahead of failure, and map Master HRMS roles to specific subfolder access scopes.

### 6.3 [Workflow & Automation] Automated Event Archival to Mapped OneDrive Paths

Turn the documented module event toggles (e.g., HRM New Monthly Payslip, New Contract, New Sales Invoice) into real automated archival pipelines that export PDFs directly into structured OneDrive/SharePoint paths using Microsoft Graph resumable upload sessions.

### 6.4 [Master HRMS Integration] Zero-Copy HR Onboarding Document Collection via OneDrive File Requests

Allow HR coordinators to trigger OneDrive/SharePoint folder creation per new hire and surface real-time sync status badges inside the Master HRMS Employee Dossier.
