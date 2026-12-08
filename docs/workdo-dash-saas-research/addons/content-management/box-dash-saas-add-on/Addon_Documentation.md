# Box — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/box-com-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Box.com – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to store, sync, and manage files with Box.com in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/box-com-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Box |
| **Documented Sections** | 51 |
| **Documentation Word Count** | 870 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Project, Projects, Taskly, Sales, Invoice, Retainer, Contract, LMS, Support Ticket, Appointment, Assets, Lead, Deal |
| **Detected UI Actions** | Save Changes, Assign, Create, Grid View, List View, Download, View, Delete, Approve, Reject, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Company Settings > Box.com Settings: the admin notes the displayed Redirect URI, creates a Custom App with Standard OAuth 2.0 in the Box Developer Console, pastes the Redirect URI, copies Client ID and Client Secret back into Dash SaaS, enables desired ERP modules (e.g., General, Accounting, HRM, CRM, Recruitment, Taskly, DoubleEntry), clicks Save Changes, and completes Box OAuth authentication. Once active, every enabled module displays a Box.com button that opens the embedded Box.Com panel. From the panel's top-right toolbar, users click Upload to drag-and-drop multiple files directly to Box, click Change Folder to navigate existing Box directories and Assign Folder / Assign Current Folder to the module, switch between Grid and List views, and View, Download, or Delete files.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Custom App (Standard OAuth 2.0) in Box Developer Console"] --> B["Save Client ID, Client Secret, Redirect URI & Module Toggles"]
  B --> C["Complete Box.com OAuth Authorization"]
  C --> D["Auto-Display Box.com Button on All Activated ERP Modules"]
  D --> E["Open Box.Com Module Panel (Grid View & List View)"]
  E --> F["Click Change Folder to Browse & Assign Existing Box Folder"]
  E --> G["Click Upload to Drag-and-Drop Multiple Files to Box.com"]
  E --> H["View, Download or Delete Synced Enterprise Box Files"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Box Developer OAuth Configuration | Admin enters Box Client ID and Client Secret, enables target ERP modules, and clicks Save Changes | Stores Box OAuth credentials and per-module visibility flags, then exchanges OAuth code via the registered Redirect URI | Activates the Box.com integration and automatically renders the Box.com toolbar button across every enabled module |
| Dynamic Module Folder Reassignment | User clicks Change Folder inside a module's Box.Com panel, browses directories, and clicks Assign Folder or Assign Current Folder | Queries Box API folder hierarchy (/folders/{id}/items) and binds the chosen Box folder_id to the current ERP module context | Re-anchors the module panel to the selected Box directory and immediately reloads its file listing |
| Multi-File Drag-and-Drop Upload | User clicks Upload and drags multiple files (or uses Choose Multiple Files) into the upload dialog | Streams multipart file uploads to Box Upload API targeting the currently assigned module folder_id | Uploads files directly into Box.com cloud storage and appends them to the panel's Grid and List views |
| File Operations & View Switching | User toggles Grid/List View or clicks View, Download, or Delete on a Box file entry | Executes Box API preview embed link, download stream, or file trash request | Renders inline Box preview, initiates file download, or removes the item from the assigned Box folder |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Box.com Add-On integrates your Box.com cloud storage directly with the platform, allowing you to store, manage, and access files without switching between applications. Once configured, a Box.com button will appear on any activated module, giving you instant access to upload files, create folders, and manage your documents, all from one place.

### How to Install the Add-On?

To Set Up the Box.com Add-On you can follow this link: Setup Add-On

### How to use the Box.com Add-On?


#### Company Setting

- To begin using the Box.com Integration, you first need to configure it within the system settings:
- Before proceeding, take note of the Redirect URI displayed on the page:

To learn how to obtain your Client ID and Client Secret, follow the Setup Instructions on the page:

- Go to the Box Developer Console and create a new app.
- Choose Custom App and Standard OAuth 2.0 authentication.
- Add the Redirect URI shown on the settings page to your app.
- Copy the Client ID and Client Secret from the Configuration tab.
- Save the settings and authenticate with https://box.com/.

- **UI Screenshot:** `box-dash1.webp` — Company Setting ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash1.webp))

- Once authenticated, the Authentication Status will display as Authenticated.
- After completing the Box.com setup, you can configure module-wise access for Box integration from the settings section. The settings are organized into different module tabs.
- Click on any module tab to manage its Box.com access. For each module, you can enable or disable access by toggling the switch next to it.
- When a module is enabled, the Box.com button will be visible and accessible on that module’s page. If disabled, the button will not appear.
- You can configure access for modules such as Sales Invoice, Purchase Invoice, Proposal, Warehouse, and more based on your requirements.
- Once you have configured the settings, click Save Changes to apply them.
- After saving, the Box.com button will appear at the top right corner of all enabled modules, allowing users to access Box.com directly from those pages.

- **UI Screenshot:** `box-dash2.webp` — Company Setting Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash2.webp))

#### Manage Files in Box.Com

- Once you are inside the Box.Com – panel, you will find the following options at the top right of the page:

- **UI Screenshot:** `box-dash3.webp` — Manage Files in Box.Com ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash3.webp))

- Click the “Upload” button to upload files directly to your Box.com storage. A form box will appear, allowing you to drag and drop multiple files or click Choose Multiple Files to browse and select files from your device. Once uploaded, the files will be visible in the panel and synced with your Box.com account.

- **UI Screenshot:** `box-dash4.webp` — Upload Files ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash4.webp))

- Click the “Change Folder” button to assign a different existing Box.com folder to the current module. A Choose Existing Folder form will appear, showing all available folders under your Box.com account.
- You can browse through the folders, select the desired one, and click Assign Folder to link it. You can also select Assign Current Folder to keep the folder you are currently viewing.

- **UI Screenshot:** `box-dash5.webp` — Change Folder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash5.webp))

- The list page displays a table of the column, including Name, Size, Last modified, and Action. Click the “Create” button to create a new folder inside your Box.com storage. Enter a Folder Name. Once you save, the new folder will be instantly created and displayed in the file panel, helping you keep your project files organized.
- The Box.Com Panel supports both Grid View and List View, so you can switch between views based on your preference for browsing files and folders.
- Available Action: you can use Download to save the file directly to your device, View to open and see the file’s contents, or Delete to permanently remove the file.

- **UI Screenshot:** `box-dash6.webp` — File Actions ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash6.webp))

### Box.com Add-On Features

For example, if you enable the create user setting from General, then the notification via Box.com will be sent to that particular user when the user is created.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Accounting

- New Customer
- New Revenue
- New Vendor
- Bank Transfer Payment Status Updated

#### AIImage

- Generated Image

#### Contract

- New Contract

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

- New Quote
- New Sales Order
- Meeting Assigned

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

- New Notes

#### Assets

- Assets

#### Quotation

- Quotation

#### DoubleEntry

- BalanceSheet

#### VCard

- Business
- Appointments

#### LMS

- Course
- Custom Page
- Course Order
- Student

#### School / Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Time Table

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

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### MedicalLabManagement

- Lab Appointment
- Lab Patients

#### InnovationCenter

- New Creativity
- New Challenge
- New Category

#### RoadMapCentral

- Ideas
- RoadMap

#### Newsletter

- Newsletter

#### TeamWorkload

- Workload

#### ToDo

- New To Do
- Complete To Do

#### VisitorManagement

- New Visitor
- New Visit Purposes

#### ConsignmentManagement

- Consignment Product
- Consignment

So, this is how you can use the Box.com Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 9 product screenshots and 6 documentation screenshots (updated in v7.3), the UI includes a Company Settings screen with step-by-step Box Developer Console setup instructions and a comprehensive 19-module toggle matrix, an embedded Box.Com module panel featuring top-right Upload and Change Folder buttons with Grid/List view toggles, a multi-file drag-and-drop Upload modal, and a navigable 'Choose Existing Folder' modal with Assign Folder / Assign Current Folder buttons.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Setting | `box-dash1.webp` | Company Setting | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash1.webp) |
| 2 | Company Setting | `box-dash2.webp` | Company Setting Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash2.webp) |
| 3 | Manage Files in Box.Com | `box-dash3.webp` | Manage Files in Box.Com | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash3.webp) |
| 4 | Manage Files in Box.Com | `box-dash4.webp` | Upload Files | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash4.webp) |
| 5 | Manage Files in Box.Com | `box-dash5.webp` | Change Folder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash5.webp) |
| 6 | Manage Files in Box.Com | `box-dash6.webp` | File Actions | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/box-dash/box-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Box Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : Box Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Box Server Authentication (CCG/JWT) & Clarify Notification Docs

Add Box Client Credentials Grant (CCG) / App User authentication for unattended server-side enterprise sync alongside user OAuth 2.0 (whose access tokens expire every 60 minutes), and clean up documentation/UI text where Box storage toggles are conflated with user-creation notifications.

### 6.2 [Security & Compliance] Box Shield Classification Badges, Retention Lock Indicators & Version History

Surface Box enterprise metadata (Confidentiality Classification labels, Legal Hold/Retention locks, and file version history) inside the Dash SaaS panel and restrict the 'Change Folder' reassignment button to Admins so regular staff cannot unlink a department's folder.

### 6.3 [Master HRMS Integration] Record-Level Folder Binding for Employee Files & Recruiting Requisitions

Extend folder assignment from coarse module-level folders (one folder for all of HRM) to record-level auto-created folders (one secured Box folder per Employee ID or Recruitment Job) with Box UI Elements embedded preview.

### 6.4 [Workflow & Automation] Box Sign E-Signature Triggering for HR Contracts & Policies

Integrate Box Sign API inside the Box.Com panel so HR and Legal teams can send uploaded Offer Letters and Contracts stored in Box directly for legally binding e-signature without leaving Master HRMS.
