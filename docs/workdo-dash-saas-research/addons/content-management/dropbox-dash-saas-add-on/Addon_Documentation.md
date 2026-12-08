# Dropbox — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/dropbox-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Dropbox – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to store, sync, and manage files with Dropbox in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/dropbox-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Dropbox |
| **Documented Sections** | 48 |
| **Documentation Word Count** | 665 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Projects, Taskly, Sales, Invoice, Retainer, Contract, LMS, Support Ticket, Appointment, Assets, Deal |
| **Detected UI Actions** | Edit, View, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Setup takes place inside Settings > Dropbox Settings: the administrator enables the Dropbox integration, creates an app in the Dropbox App Console, registers the displayed Dropbox Redirect URL, enters the App Key and App Secret, toggles on the specific target modules (such as HRM, Recruitment, General, Account, Taskly, Support Ticket, Assets), and completes OAuth authorization. Once active, enabled modules surface embedded Dropbox panels where staff link folders to submodules, inspect images and files across Grid and List views, and open or edit stored documents via the integrated Viewer/Editor directly inside WorkDo Dash SaaS.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Dropbox App & Register Redirect URL in Dropbox Console"] --> B["Enter App Key, App Secret & Enable Toggle in Dash SaaS Settings"]
  B --> C["Select Active Modules: HRM, Recruitment, Account, Taskly, LMS"]
  C --> D["Complete Dropbox OAuth Authorization Flow"]
  D --> E["Link Dropbox Folders to Enabled ERP Submodules"]
  E --> F["Browse Files via Visual Grid View or Organized List View"]
  F --> G["Open & Edit Documents, Sheets & Images in Embedded Viewer"]
  G --> H["Sync Changes Live with Connected Dropbox Account"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dropbox App Credential Configuration | Admin enters App Key and App Secret, registers Redirect URL, enables target module checkboxes, and saves settings | Stores Dropbox OAuth app credentials and module-level activation toggles in tenant settings | Confirms configuration saved and prepares the OAuth handshake for Dropbox account connection |
| OAuth Authorization & Token Exchange | Admin authorizes Dash SaaS on the Dropbox consent screen via the registered Redirect URL | Exchanges OAuth authorization code for short-lived access token and offline refresh token (token_access_type=offline) | Activates live Dropbox browsing across every toggled ERP module |
| Module File Listing & View Switching | User opens the Dropbox view from an enabled module (e.g., Recruitment or HRM) and switches Grid/List views | Calls Dropbox API /files/list_folder and thumbnail batch endpoints for the linked module path | Displays visual thumbnails in Grid View or file metadata rows in List View |
| Direct Preview & Editing | User clicks View or Edit on a stored Dropbox file | Requests a temporary preview/shared edit link from Dropbox API | Opens the document in the embedded viewer/editor without requiring manual file download |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Discover the newfound freedom of accessing your Dropbox files directly from within the interface. No longer will you need to switch between applications or deal with the hassle of downloads. With this seamless integration, your Dropbox documents, files, and folders are right at your fingertips, making them effortlessly accessible within the platform. Edit and view a wide variety of file types, from Word documents to Excel spreadsheets, images, and text files, all without the need to save files locally.

### How to Install the Add-On?

To Set Up the DropBox Add-On you can follow this link: Setup Add-On.

### How to use the DropBox Add-On?

- After purchasing and installing the Dropbox Add-On, navigate to the Settings page and click on the Settings option. Inside the Settings, scroll down to find the Dropbox settings section. Here, you will see an option to enable or disable the Dropbox integration using the toggle button provided on the right side.
- Once the integration is enabled, you must enter the required Dropbox credentials, including the App Key and App Secret, To learn how to generate the keys you can follow this link: https://www.dropbox.com/developers
- To complete the setup, you must add the Dropbox Redirect URL to your Dropbox application. This redirect URL ensures that Dropbox can securely return authorization details after login. You can generate and configure these credentials by following the official Dropbox documentation link provided in the settings.
- After you complete this process, you will get a chance to enable or disable this setting for various Add-Ons.

- **UI Screenshot:** `dropbox-dash1.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash1.webp))

- Once the integration is complete, you’ll be able to access your Dropbox files directly from the platform, without any need to switch between different applications.
- After setting up this Add-On, a Dropbox will appear at the top of any feature you have activated in the system settings. Suppose, if you enable the Invoice feature, you’ll see the Dropbox icon on the Invoice page. Clicking this icon will show all the files you’ve added from Dropbox.
- After this, you can add new files from Dropbox, just click on the create button and upload the file and it will be visible on that page. You can also delete the files, deleting a file on the platform will also remove it from Dropbox, and vice versa.

- **UI Screenshot:** `dropbox-dash2.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash2.webp))

- View and manage your documents and folders without downloading them.
- Organize files in grid or list format for easier navigation.
- Connect folders to different features for improved collaboration.
- Any modifications made to a file in Dropbox will automatically reflect in the platform, and changes made in the platform will update in Dropbox.

- **UI Screenshot:** `dropbox-dash3.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash3.webp))

- Experience effortless synchronization and quick access to your files without constantly switching between tools.
- After connecting Dropbox, you can access both main folders and subfolders within the platform. This allows easy navigation and structured file management without missing any content.

- **UI Screenshot:** `dropbox-dash4.webp` — onedrive dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash4.webp))

#### General

- Sales Invoice
- Proposal
- Warehouse
- Purchase Invoice

#### Account

- Customer
- Vendor
- Bank Accounts
- Revenue
- Transaction

#### AIImage

- Generated Image

#### Contract

- Contracts

#### HRM

- Employee
- Payslip
- Event
- Leave
- Document

#### CRM

- Leads
- Deal

#### Pos

- POS Order

#### Product Service

- Products

#### Recruitment

- Job Posting
- Job Application
- Interview Schedule

#### Retainer

- Retainers

#### Sales

- Account
- Opportunities
- Cases
- Document
- Meeting

#### Support Ticket

- Tickets
- Knowledge

#### Taskly

- Projects
- Task
- Bug

#### AIDocument

- Documents

#### Notes

- Notes

#### Assets

- Assets

#### Quotation

- Quotation

#### DoubleEntry

- BalanceSheet

#### vCard

- Business
- Appointments

#### LMS

- Course
- Custom Page
- Course Order
- Student

#### School

- School Admission
- School Student
- Teacher Timetable
- Timetable
- Homework

#### GymManagement

- Gym Trainer
- Workout Plan

#### Holidayz

- Hotel&Room Booking
- Hotel&Room Customers

#### ChildcareManagement

- Inquiry
- Childs

#### DrivingSchool

- Driving Student
- Driving Lesson

#### Fleet

- Driver
- Fleet Booking
- Fleet Insurance
- Fleet Maintenance

#### VehicleBookingManagement

- Vehicle Booking
- Vehicle Booking Route

#### CarDealership

- Dealership Product

#### AgricultureManagement

- Fleet
- Equipment
- Office
- ServiceProduct
- Service

#### LegalCaseManagement

- Advocate
- Fee Receive
- Case Expense

#### TourTravelManagement

- Tour
- Tour Booking Detail

#### InsuranceManagement

- Policies
- Claim

#### CourierManagement

- Pending Courier
- Payment Information

#### FreightManagementSystem

- Freight Customer
- Freight BookingRequest
- Freight Invoice

#### GarageManagement

- Garage Vehicle
- Garage Jobcard

#### PropertyManagement

- Property
- Tenant
- Property Invoice
- Maintenance Request

#### HospitalManagement

- Doctor
- Hospital Appointment
- Hospital MedicalRecord

#### MedicalLabManagement

- Lab Appointment
- Lab Patients

#### InnovationCenter

- Creativity
- Challenges

#### RoadMapCentral

- Ideas
- RoadMap

#### Newsletter

- Newsletter

#### TeamWorkload

- Workload

#### ToDo

- ToDo
- ToDo Calendar

#### VisitorManagement

- Visitors
- Visitors Reports

#### ConsignmentManagement

- Consignment Product
- Consignment


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Documented via 5 product screenshots and 4 documentation screenshots (updated in v8.4 for responsive UI and RTL), the UI pairs a Dropbox Settings configuration form (enable toggle, App Key, App Secret, Redirect URL, and a deep categorized checklist covering 22 ERP modules including Recruitment and DoubleEntry) with embedded Grid and List file views inside enabled modules.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the DropBox Add-On? | `dropbox-dash1.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash1.webp) |
| 2 | How to use the DropBox Add-On? | `dropbox-dash2.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash2.webp) |
| 3 | How to use the DropBox Add-On? | `dropbox-dash3.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash3.webp) |
| 4 | How to use the DropBox Add-On? | `dropbox-dash4.webp` | onedrive dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dropbox-dash/dropbox-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 September 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Dropbox Add-on : Dropbox Updated
- **v2.5** (September 8th 2023) [Added]: Add-on : Dropbox Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Enforce Offline Refresh Tokens & Dropbox Business Team Space API

Ensure the OAuth flow explicitly requests token_access_type=offline (since Dropbox deprecated legacy long-lived tokens) and support Dropbox-API-Path-Root headers for Dropbox Business Team Spaces so enterprise folders survive admin turnover.

### 6.2 [Master HRMS Integration] Direct Resume & Onboarding Packet Ingestion from Dropbox Recruitment Folders

Leverage Dropbox's explicit Recruitment toggle (Job Posting, Job Application, Interview Schedule) by auto-saving candidate resumes and signed offer packets into structured /HR/Recruitment/{JobID}/ subfolders and surfacing inline PDF previews in the Master HRMS ATS.

### 6.3 [Security & Compliance] Scoped App Folder Mode & Granular RBAC Module Folder Isolation

Support Dropbox 'App Folder' access type as a safer alternative to 'Full Dropbox' access, and enforce ERP role permissions per module folder so Sales or POS staff cannot navigate into HRM Payslip or DoubleEntry BalanceSheet folders.

### 6.4 [Workflow & Automation] Dropbox Webhook Delta Sync & Direct Chunked Upload Panel

Register Dropbox /list_folder/continue webhooks to reflect external desktop Dropbox edits instantaneously in Dash SaaS, and add drag-and-drop multi-file uploads with upload_session chunking for files over 150 MB.
