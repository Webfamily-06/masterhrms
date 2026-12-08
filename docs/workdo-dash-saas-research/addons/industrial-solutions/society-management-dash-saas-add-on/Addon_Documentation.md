# Society Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/society-management-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Society Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage residents, maintenance, and community operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/society-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SocietyManagement |
| **Documented Sections** | 26 |
| **Documentation Word Count** | 3146 words |
| **Embedded Workflow Screenshots** | 22 images |
| **Cross-Module References** | Accounting, Account, Bill, System Setup |
| **Detected UI Actions** | Create, Search, View, Edit, Delete, Pay, Generate, Assign, Publish, Export, Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by defining Apartment Types, Bill Types, Complaint Types, Visitor Types, and Maintenance Settings (Rate Per Sqft, Due Day, Late Fee %, Grace Period Days), followed by constructing the physical complex hierarchy in Manage Towers, Manage Floors, Manage Parking Spots, and Manage Apartments (auto-generating apartment numbers and conditionally showing Owner/Tenant fields based on Available/Occupied/Rented state). Community onboarding registers owners and tenants in Manage Residents and uploads identity/lease files in Manage Resident Documents. Monthly billing logs Common Area Bills and per-unit Utility Bills, then executes Manage Maintenance Cycles: creating a Draft Year/Month cycle auto-sets Due Date from settings, and clicking Generate Bills rolls up square-footage maintenance charges plus that month's apartment utility bills across all units, flipping the cycle to Published and populating Manage Maintenance Bill Payments. Daily estate operations run through Manage Complaints (Assign -> Resolve with 1-5 rating), Manage Visitors, Manage Service Staffs, Manage Staff Attendance (Clock-in -> Clock-out calculating Total Hours), and Manage Notice Board broadcasts—all rolling up live to the Society Dashboard.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Types, Sqft Billing Rules & Tower/Floor/Parking Hierarchy"] --> B["Create Auto-Numbered Apartments & Onboard Owners/Tenants"]
  B --> C["Record Common Area Bills & Apartment Utility Bills"]
  C --> D["Create Maintenance Cycle & Click Generate Bills"]
  D --> E["Publish Bills (Sqft + Utilities) & Collect Payments"]
  B --> F["Log Resident Complaints (Assign to Staff & Rate Resolution)"]
  B --> G["Track Gate Visitors & Service Staff Clock-In/Clock-Out"]
  B --> H["Broadcast Targeted Priority Notice Board Announcements"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Conditional Apartment Occupancy Form Logic | Estate Manager selects Apartment Status (Available, Occupied, or Rented) in Manage Apartments | Evaluates occupancy rule set to expose only legally valid resident relationship selectors while auto-generating Apartment Number for the chosen Tower and Floor | Hides Owner/Tenant fields when Available, shows Owner only when Occupied, and shows both Owner and Tenant when Rented alongside Parking Spot assignment |
| Maintenance Cycle Batch Bill Generation | Treasurer creates a Draft Maintenance Cycle for Year/Month and clicks Generate Bills | Applies Maintenance Settings (Rate Per Sqft * Apartment Area Sqft, Due Day, Grace Period, Late Fee %), aggregates all apartment Utility Bills for that month, and locks cycle draft edits | Generates itemized bills for every apartment, flips Maintenance Cycle status from Draft to Published, disables Draft-only Edit/Delete, reveals View, and populates Manage Maintenance Bill Payments |
| Complaint Assignment & Satisfaction Resolution | Manager clicks Assign (picking a Staff user) and later clicks Resolve (entering Resolution Notes and 1-5 Satisfaction Rating) | Updates ticket assignee, logs resolution narrative and quality score, and transitions ticket state | Updates Ticket Status in Manage Complaints and decrements Open & Pending Tickets on the Society Dashboard |
| Service Staff Apartment Clock-In / Clock-Out | Gate Guard creates a staff attendance entry at arrival and clicks Clock-out upon departure | Captures Clock In Time and Clock Out Time tied to Staff Employee ID and target Apartment, then auto-calculates Total Hours | Updates row in Manage Staff Attendance and reflects live Service Staff Clock-in / Clock-out status on the Society Dashboard |
| Resident Document & Utility Bill Tracking | Admin uploads a Resident Document with Expiry Date or clicks Pay on a pending Utility Bill | Stores lease/ID validity metadata or processes payment clearance against the specific apartment's bill number | Tracks document compliance status in Manage Resident Documents and updates Recent Payments (Cleared/Cancelled) on the Society Dashboard |



### Documented Lifecycle & Status Transitions
- status changes to Published, and the View button becomes available

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Society Management Add-On is designed to simplify and organize the day-to-day operations of residential societies. This detailed documentation will guide you through each feature and functionality offered by the Add-On, including owner creation and management, apartment setup, amenity bookings, billing, complaints, visitor tracking, and system configuration. Whether you’re managing a small community or a large complex, this Add-On helps you maintain smooth operations with clear structure and easy-to-use tools tailored for society administration.

### How to Install the Add-On?

To Set Up the Society Management Add-On you can follow this link: Setup Add-On.

### How to use the Society Management Add-On?


#### Society Dashboard Overview

The Society Dashboard provides a clear and centralized view of daily society activities, helping administrators monitor operations from a single screen. The top summary cards display key counts, including Total Apartments with occupied units, Total Residents, Pending Complaints, and Today’s Visitors, giving an instant snapshot of the society’s current status.

Below this, the Recent Payments section shows the latest maintenance or bill payments with details such as amount, tower and apartment information, and payment status like Cleared or Cancelled. The Open and Pending Tickets section lists active complaints with ticket number, complaint type, requester, assigned agent, and current status, allowing management to track and follow up on issues efficiently.

The dashboard also includes panels for Today’s Visitors and Service Clock-in / Clock-out. The visitors panel shows whether any visitors are recorded for the day, while the service staff section displays service category, staff name, and clock-in and clock-out times. Overall, the Society Dashboard connects information from multiple modules to provide real-time visibility and quick access to important society activities.

- **UI Screenshot:** `society-management-dash1.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash1.webp))

#### Manage Residents (Owners/Tenants)

The dashboard provides an overview of your store’s performance through:

- To add a new resident, click the “Create” button on the Manage Residents page. Select the User from the dropdown list of users with resident type and choose the Apartment from the apartments module. Select the Resident Type as Owner or Tenant, then enter the Relationship, Move In Date, optional Move Out Date, Emergency Contact, and mark Is Primary if the resident is the primary occupant. Click “Create” to save the resident.
- The list page displays residents with columns Name, Apartment, Resident Type, Move In Date, Emergency Contact, and Is Primary status. Use Search or Filters buttons as needed.
- In the Actions column, click View to see resident details including user name, apartment, resident type, relationship, move-in and move-out dates, emergency contact, and primary status. Click Edit to update the same fields. Click Delete to remove the resident record. This module depends on Users and Apartments modules, as residents are linked to existing users and apartments.

- **UI Screenshot:** `society-management-dash2.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash2.webp))

#### Manage Resident Documents

- To add a new resident document, click the “Add” button on the Manage Resident Documents page. Select the Resident from the residents module, enter the Document Type and Document Number, choose the Issue Date and Expiry Date, upload the document file, and select the Status as Active or Inactive. Click “Create” to save the document.
- The list page displays resident documents with columns No, Resident Name, Document Type, Document Number, Issue Date, Expiry Date, and Status. Use the Search or Filters buttons to manage records.
- In the Actions column, click View to see document details including resident name, document type, document number, issue date, expiry date, uploaded document, and status. Click Edit to update the same fields. Click Delete to remove the document record. This module depends on the Residents module, as documents are linked to registered residents.

- **UI Screenshot:** `society-management-dash3.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash3.webp))

#### Manage Towers

- To create a new tower, click the “Create” button on the Manage Towers page. Enter the Tower Name, optional Description, and Total Floors, then click “Create”.
- The list page shows all towers with columns No, Tower Name, Description, Total Floors, and No. of Apartments and Created Date. Use the Search buttons to find records.
- In the Actions column, click View to see tower details such as name, description, and total floors. Click Edit to modify these fields. Click Delete to remove the tower. Towers are connected to the Floors module, as each tower can have multiple floors.

- **UI Screenshot:** `society-management-dash4.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash4.webp))

#### Manage Floors

- To add a new floor, click the “Create” button on the Manage Floors page. Select the Tower from the dropdown, enter the Floor Name, Floor Number, Total Apartments, then click “Create”.
- The list page displays floors with columns Tower, Floor Name, Floor Number, Total Apartments and Created Date. Use the Search or Filters buttons to find records.
- In the Actions column, click View to see floor details including floor name and tower name. Click Edit to update the selected tower or floor name. Click Delete to remove the floor. This module depends on the Towers module, as each floor must belong to a tower.

- **UI Screenshot:** `society-management-dash5.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash5.webp))

#### Manage Parking Spots

- To add a parking spot, click the “Create” button on the Manage Parking Spots page. Enter the Spot Number and optionally select the Spot Type from the apartments (Car, Bike, Visitor), then click “Create”.
- The list page displays parking spots with columns Spot Number, Spot Type, Status showing Available or Occupied, and Assigned Apartment. Use the Search or Filters buttons to find records.
- In the Actions column, click View to see parking details including spot number, linked apartment, and status. Click Edit to update the spot number or apartment assignment. Click Delete to remove the parking spot. This module is connected to the Apartments module, as each parking spot can be allotted to one apartment.

- **UI Screenshot:** `society-management-dash6.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash6.webp))

#### Manage Apartments

- To create a new apartment, click the “Create” button on the Manage Apartments page. Select the Tower and Floor, then enter the Apartment Number, which is auto-generated. Choose the Apartment Type, enter Area Sqft, Bedrooms, and Bathrooms, and then select the Apartment Status.
- If the status is selected as Available, the Owner and Tenant dropdowns are not shown. If the status is selected as Occupied, only the Owner dropdown is shown. If the status is selected as Rented, only the Tenant dropdown is shown, and the fields Monthly Rent and Security Deposit become visible. If the status is selected as Maintenance, no Owner or Tenant dropdown is shown.
- After selecting the status, choose the Parking Spot if applicable. Click “Create” to save the apartment details. Use the Search or Filters buttons to find records.
- The list page shows apartments with columns Apartment Number, Tower, Floor, Apartment Type, Area Sqft, Bedrooms, Bathrooms and Apartment Status.
- In the Actions column, click View to see apartment details including tower, floor, apartment type, area, rooms, owner, tenant, parking spot, rent, deposit, and status. Click Edit to update the same fields. Click Delete to remove the apartment. This module depends on Towers, Floors, Apartment Types, Users, and Parking Spots modules.

- **UI Screenshot:** `society-management-dash7.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash7.webp))

#### Manage Common Area Bills

- To add a common area bill, click the “Create” button on the Manage Common Area Bills page. Select the Bill Type from the bill type module, enter the Bill Amount, choose the Bill Date and Bill Due Date, select the Status as Paid or Unpaid, enter the Description, and upload the bill file. Click “Create” to save the bill.
- The list page shows common area bills with columns Bill Number, Bill Type, Bill Amount, Bill Date, and Status. Use the Search or Filters buttons to find records.
- In the Actions column, Click View to see bill details including bill type, amount, dates, uploaded bill, status, and paid date. Click Edit to update the same fields. Click Delete to remove the bill. This module depends on the Bill Type module.

- **UI Screenshot:** `society-management-dash8.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash8.webp))

#### Manage Utility Bills

- To create a new utility bill, click the “Add” button on the Manage Utility Bills page. Select the Apartment Number from the apartments module, choose the Bill Type from the bill type module, and enter the Bill Amount. Select the Bill Date and Bill Due Date, upload the bill file, and choose the Status as Paid or Unpaid. Click “Create” to save the bill.
- The list page displays utility bills with columns Bill Number, Apartment Number, Bill Type, Amount, Bill Date, and Status. Use the Search or Filters buttons to find records.
- In the Actions column, click Pay to open the utility bill payment form. Click View to see utility bill details including apartment number, bill type, amount, dates, uploaded bill, status, and paid date. Click Edit to update the same fields. Click Delete to remove the utility bill. This module depends on Apartments and Bill Type modules.

- **UI Screenshot:** `society-management-dash9.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash9.webp))

#### Manage Maintenance Cycles

- To create a maintenance cycle, click the “Create” button on the Manage Maintenance Cycles page. Select the Year and Month, and the Payment Due Date is set automatically based on the Maintenance Settings from the system setup. Click “Create” to save the maintenance cycle.
- The list page displays maintenance cycles with columns Year, Month, Total Amount, Collected Amount, Due Date, and Status.
- In the Actions column, click Edit to update the Year, Month, or Due Date while the status is Draft. Click Delete to remove the maintenance cycle; this button is available only when the maintenance cycle status is Draft.
- When you click Generate Bills, maintenance bills are generated for all apartments for the selected month. During this process, all utility bills of that month for each apartment are included, and all common area bills of that month are collected and divided equally among the total apartments. The calculated common area share is added to each apartment’s maintenance bill. The Total Amount of the maintenance cycle is updated as the sum of all apartment maintenance bills, the status changes to Published, and the View button becomes available.
- When you click the View button, the Month Maintenance Bills page opens. At the top, you can see the Maintenance Cycle details including Year, Month, Due Date, Total Amount, and Status.
- Below this, the list page shows apartment-wise maintenance bills with columns Bill Number, Apartment, Maintenance Amount, Utility Amount, Common Area Amount, Penalty Amount, Total Amount, and Status. You can use Search and Filters to find maintenance bill records.
- In the Actions column, click Record Payment to open the payment form. In this form, Payment Date is entered manually, while Maintenance Cycle, Apartment, and Bill Number are auto-selected. Select the Payment Method from Cash, Bank Transfer, Cheque, or Online Payment. Select the Bank Account, which is fetched from the Accounting Add-On Bank Accounts module. Enter the Reference Number, review the auto-filled Payment Amount, enter Notes, and click Create to save the maintenance bill payment./li>
- When you click the View button on a maintenance bill, you can see full bill details including Bill Number and Apartment Information such as Tower, Floor, and Apartment Number. The Bill Breakdown section shows Maintenance Amount and Penalty Amount. The Utility Bills Included section lists that month’s utility bills with Bill Number, Bill Type, Date, Total Amount, and Apartment Share. The Common Area Bills Included section lists common area bills with Bill Number, Bill Type, Date, Total Amount, and Apartment Share. At the bottom, you can see the Due Date and Amount Due.

- **UI Screenshot:** `society-management-dash10.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash10.webp))

#### Manage Maintenance Bill Payments

At the top of the page, a card shows the selected Month and Year from maintenance cycles, Total Additional Cost, Total Payments With Cost, and Payment Due Date. The list page displays maintenance bill payments with columns No, Apartment Number, Total Cost, Status, and Paid Date. In the Actions column, click Pay to open the maintenance payment form and record the payment. This module depends on Maintenance Cycles and Apartments modules.

- **UI Screenshot:** `society-management-dash11.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash11.webp))

#### Manage Complaints

- To create a new complaint, click the “Add” button on the Manage Complaints page. Select Requested By from residents or users, choose the Complaint Type from the complaint type module, and enter the Subject and Description. Upload a file if required, select the Priority, choose the Status as Open, In Progress, or Closed, and assign the complaint to a user. Click “Create” to save the complaint.
- The list page displays complaints with columns Ticket Number, Resident, Complaint Type, Priority, Status, and Subject. You can use Search and Filters to find complaint records.
- In the Actions column, click the Assign button to open the assign form. Select Assign To Staff from the dropdown fetched from the users module and click Assign. After assigning, the complaint status is updated to In Progress, and the Edit and Delete buttons are hidden while the Resolve button becomes available.
- When you click the Resolve button, a form opens where you enter the Resolution Notes and select the Satisfaction Rating from 1 to 5. After saving, the complaint status is updated to Resolved.
- When you click View, the complaint details page opens. At the top section, the Ticket Number, Priority, and Status are displayed. Below this, the Complaint Information section shows Resident, Type, Subject, Created At, Currently Assigned To, and Description. If the status is In Progress, you can add new comments, and existing comments can be edited or deleted. If the status is Resolved, the Resolution Details section is displayed showing Resolved At, Resolution Notes, and Satisfaction Rating. Below this, the Management section appears with a Close Complaint button. Clicking this button opens a confirmation dialog where you can cancel or confirm closing the complaint. After confirmation, the complaint status is updated to Closed.
- When the status is Open, you can use the Edit and Delete buttons. Clicking Edit allows you to modify the complaint record, and clicking Delete removes the complaint record. This module depends on Residents, Users, and Complaint Type modules.

- **UI Screenshot:** `society-management-dash12.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash12.webp))

#### Manage Visitors

- To add a new visitor entry, click the “Create” button on the Manage Visitors page. Enter the Visitor Name and Mobile Number, then select the Visitor Type from the dropdown fetched from the system setup Visitor Types module. Enter the Number of Persons, select the Tower, Floor, and Apartment. After selecting the apartment, the Apartment Details are displayed, showing the Owner or Tenant Name and Mobile Number. Select the Vehicle Type from the dropdown, enter the Vehicle Number, enter the Purpose, select the Visit Date and Time, optionally upload a Photo, and click “Create” to save the visitor entry.
- The list page displays visitors with columns Visitor Name, Mobile, Visitor Type, Apartment, Persons, Vehicle, Visit Date and Time, and Status. You can use Search and Filters to find visitor records.
- In the Actions column, click View to see visitor details. Click Edit to update the same fields. Click Delete to remove the visitor record. This module depends on the Towers, Floors, Apartments, and Visitor Type modules.

- **UI Screenshot:** `society-management-dash13.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash13.webp))

#### Manage Service Staffs

- To create a service staff record, click the “Create” button on the Manage Service Staffs page. Select the Staff User from the dropdown fetched from the users module, select the Service Category from the dropdown fetched from the system setup Service Categories module, and review the auto-generated Employee ID. Select the Status as Active or Inactive, then click “Create” to save the service staff record.
- The list page displays service staff records with columns Employee ID, Name, Service Category, and Status. You can use Search and Filters to find service staff records.
- In the Actions column, click View to see service staff details. Click Edit to update the same fields. Click Delete to remove the service staff record. This module depends on the Users and Service Categories modules.

- **UI Screenshot:** `society-management-dash14.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash14.webp))

#### Manage Staff Attendance (Clock-in/Clock-out)

- To add a staff attendance entry, click the “Create” button on the Manage Staff Attendance page. Select the Staff from the service staff list, choose the Apartment, enter the Purpose, enter the Clock-in Time, and click “Create” to record the attendance.
- The list page displays attendance records with columns Staff ID, Apartment, Visit Date, Clock In Time, Clock Out Time, Total Hours, and Status. You can use Search and Filters to find staff attendance records.
- In the Actions column, click View to see attendance details. Click Edit to update the same fields. Click Clock-out to record the clock-out time if the staff has not yet left. Click Delete to remove the attendance record. This module depends on the Service Staffs and Apartments modules.

- **UI Screenshot:** `society-management-dash15.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash15.webp))

#### Manage Notice Board

- To create a new notice, click the “Create” button on the Manage Notice Board page. Enter the Title and add the Description, then select the Priority as Low, Medium, High, or Urgent. Select the Status as Draft, Published, or Archived, choose the Publish Date and Expiry Date, and select the Target Audience from All, Owners, Tenants, or Specific. If Specific is selected, the Select Residents dropdown is shown, allowing you to choose residents. Upload any required Attachments and click “Create” to save the notice.
- The list page displays notices with columns Title, Priority, Status, Publish Date, Expiry Date, and Target Audience. You can use Search or Export to manage records.
- In the Actions column, click View to see notice details including title, full description, publish and expiry dates, priority, target audience, attachments, and status. Click Edit to update the same fields. Click Delete to remove the notice.

- **UI Screenshot:** `society-management-dash16.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash16.webp))

### System Setup


#### Apartment Type

- To create a new apartment type, click the “Add” button on the Apartment Type setup page. Enter the Apartment Type Name and click “Create”.
- The list page displays apartment types with a column Apartment Type. In the Actions column, click Edit to update the apartment type name. Click Delete to remove the apartment type.

- **UI Screenshot:** `society-management-dash17.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash17.webp))

#### Bill Type

- To add a new bill type, click the “Create” button on the Bill Type page. Enter the Bill Type Name Click “Create” to save.
- The list page shows bill types. In the Actions column, click Edit to update the bill type name or category. Click Delete to remove the bill type.

- **UI Screenshot:** `society-management-dash18.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash18.webp))

#### Complaint Type

- To create a complaint type, click the “Create” button on the Complaint Type page. Enter the Complaint Type Name and click “Create”.
- The list page displays complaint types with a column Complaint Type. In the Actions column, click Edit to update the complaint type name. Click Delete to remove the complaint type.

- **UI Screenshot:** `society-management-dash19.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash19.webp))

#### Visitor Type

- To create a visitor type, click the “Add” button on the Visitor Type setup page. Enter the Visitor Type Name and click “Create”.
- The list page shows visitor types with a column Visitor Type. In the Actions column, click Edit to update the visitor type name. Click Delete to remove the visitor type.

- **UI Screenshot:** `society-management-dash20.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash20.webp))

#### Maintenance Settings

- To add maintenance settings, Enter the Rate Per Sqft, Due Day, Late Fee Percentage, and Grace Period Days Click on “Save Changes” to save the settings. This setup is connected to maintenance and is used during maintenance bill calculations.

- **UI Screenshot:** `society-management-dash21.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash21.webp))

#### Manage Service Categories

- To add a new service category, click the “Add” button on the Manage Service Categories page. Enter the Service Category Name and Description, then click “Create”.
- The list page shows service categories with columns No, Service Category Name, and Description. In the Actions column, click Edit to update the service category name or description. Click Delete to remove the service category. This module is connected to Service Staffs, as staff members are assigned based on service categories.

- **UI Screenshot:** `society-management-dash22.webp` — Society Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash22.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (22 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 8 product images and 22 documentation screenshots, Society Management offers one of the most cohesive operational layouts in Dash SaaS. The Society Dashboard neatly clusters four real-time operational panels (Recent Payments, Open & Pending Tickets, Today's Visitors, Service Staff Clock-in/Clock-out) under KPI cards, while 15 operational pages follow disciplined hierarchical flows (Towers -> Floors -> Apartments -> Residents -> Maintenance Cycles) with clean Draft/Published guards and modal Resolve/Assign workflows.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Society Dashboard Overview | `society-management-dash1.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash1.webp) |
| 2 | Manage Residents (Owners/Tenants) | `society-management-dash2.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash2.webp) |
| 3 | Manage Resident Documents | `society-management-dash3.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash3.webp) |
| 4 | Manage Towers | `society-management-dash4.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash4.webp) |
| 5 | Manage Floors | `society-management-dash5.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash5.webp) |
| 6 | Manage Parking Spots | `society-management-dash6.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash6.webp) |
| 7 | Manage Apartments | `society-management-dash7.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash7.webp) |
| 8 | Manage Common Area Bills | `society-management-dash8.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash8.webp) |
| 9 | Manage Utility Bills | `society-management-dash9.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash9.webp) |
| 10 | Manage Maintenance Cycles | `society-management-dash10.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash10.webp) |
| 11 | Manage Maintenance Bill Payments | `society-management-dash11.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash11.webp) |
| 12 | Manage Complaints | `society-management-dash12.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash12.webp) |
| 13 | Manage Visitors | `society-management-dash13.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash13.webp) |
| 14 | Manage Service Staffs | `society-management-dash14.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash14.webp) |
| 15 | Manage Staff Attendance (Clock-in/Clock-out) | `society-management-dash15.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash15.webp) |
| 16 | Manage Notice Board | `society-management-dash16.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash16.webp) |
| 17 | Apartment Type | `society-management-dash17.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash17.webp) |
| 18 | Bill Type | `society-management-dash18.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash18.webp) |
| 19 | Complaint Type | `society-management-dash19.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash19.webp) |
| 20 | Visitor Type | `society-management-dash20.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash20.webp) |
| 21 | Maintenance Settings | `society-management-dash21.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash21.webp) |
| 22 | Manage Service Categories | `society-management-dash22.webp` | Society Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/society-management-dash/society-management-dash22.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 14 May 2025 | **Last Update:** 16 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.3** (May 14th 2025) [Added]: Add-on : Society Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Late-Fee Accrual, Online Resident Pay Links & Amenities Booking

Maintenance Settings captures Late Fee Percentage and Grace Period Days, and features highlight Amenities Booking, yet overdue penalty posting and resident self-checkout remain manual. Add a nightly scheduler that auto-applies late fees post-grace period, emits resident email/WhatsApp pay-now links with instant PDF receipts, and adds a calendar-locked Clubhouse/Pool Amenities Booking screen.

### 6.2 [Architecture & API] Smart Utility Meter Bulk Import & Automated Common-Area Cost Splitting

Manually creating per-apartment Utility Bills one by one does not scale for 500-unit societies. Support CSV/IoT smart-meter import (previous vs. current water/electric/gas reading * unit tariff) and optional equal or square-footage pro-rata splitting of Common Area Bills directly into monthly Maintenance Cycles.

### 6.3 [UX & UI] Resident Mobile Gate-Approval App & Pre-Approved Visitor QR Codes

Manage Visitors currently logs arrivals passively at the gate without real-time resident approval. Add push/WhatsApp Approve/Deny gate notifications to the target apartment's primary resident and pre-generated single-use Visitor QR/OTP passes for guests and delivery couriers.

### 6.4 [Security & Compliance] Resident Document Expiry Enforcement & Accounting Double-Entry Fund Separation

Auto-alert residents and society admins 30 days before tenant lease or police-verification documents expire in Manage Resident Documents, and post Maintenance Bill Payments and Common Area Bills directly into segregated HOA Sinking Fund vs. Operating Fund ledgers in Dash SaaS Accounting.

### 6.5 [Master HRMS Integration] Society Staff Biometric Attendance, Guard Shift Rosters & Maintenance Payroll

Unify Manage Service Staffs (auto-generated Employee IDs) and Manage Staff Attendance (Clock-in/Clock-out Total Hours) directly with Master HRMS Employee Profiles, Security Guard Shift Schedules, and monthly Payroll—while keeping domestic helper/vendor gate logs cleanly separated from salaried HOA staff.
