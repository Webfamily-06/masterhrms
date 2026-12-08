# Driving School — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/driving-school-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Driving School – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage driving lessons and student records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/driving-school-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DrivingSchool |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 1779 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | Create, Search, Edit, Delete, View, Approve, Reject, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by defining standardized Licence Types and Test Types, registering staff instructors, and onboarding training vehicles in Vehicle Management (assigning teachers, chassis number, odometer, and transmission type). Enrollment begins in Student Management, after which admins schedule cohort or individual courses in Class Management linking vehicle, teacher, schedule, location, and fees. Creating a Class automatically generates its constituent sessions in Lesson Management (lessons cannot be created standalone), where instructors open Lesson View to manage student attendance and advance status across Draft, Start, Complete, or Cancel. Instructors record skills and ratings in Progress Report Management, evaluate exam readiness in Driving Test Hub (Pass/Fail scores), and update student licensing milestones in Licence Tracking, while finance staff approve or reject student-generated Payment Orders.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Licence/Test Types, Vehicles & Students"] --> B["Create Scheduled Classes & Auto-Generate Lessons"]
  B --> C["Generate Student Payment Order"]
  C --> D{"Payment Verification"}
  D -->|"Approved"| E["Confirm Enrollment & Active Lessons"]
  D -->|"Rejected"| F["Allow Student Payment Retry"]
  E --> G["Run Lessons (Start to Complete) & Rate Progress"]
  G --> H["Evaluate Driving Test (Pass/Fail) & Track License"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Class Creation & Lesson Auto-Generation | Admin creates a Class specifying Start/End Date & Time, Vehicle, Teacher, Location, Fees, and Schedule | Validates class configuration and automatically generates linked child Lesson records in Draft status | Plots the class on the Dashboard calendar and Current Month Class widget and populates Lesson Management with clickable Lesson IDs |
| Lesson Status & Attendance Progression | Instructor opens Lesson Details via Lesson ID / View and updates the top Status dropdown (Draft, Start, Complete, Cancel) | Records lesson state transition alongside student attendance and session period details | Updates Lesson Status badge in Lesson Management and recalculates the Dashboard Lesson Status pie chart |
| Student Payment Order Verification | Admin clicks Approve or Reject on an auto-generated Payment Order submitted by a student | Transitions payment order status to Approved (confirming class payment) or Rejected (re-opening payment eligibility) | Marks order paid upon approval, or updates status to Rejected enabling the student to submit payment again |
| Progress Evaluation & Test Scoring | Instructor submits a Progress Report (skills assessed, rating, remarks) or Driving Test record (Test Type, Test Score, Pass/Fail) | Links evaluation to student, class, and instructor records using configured Test Types from System Setup | Displays rated progress history and Pass/Fail test scores across filterable reporting grids |
| Vehicle Assignment & Readiness Lookup | Admin assigns a teacher and sets Vehicle status (Active, Inactive, Under Maintenance) with odometer and transmission specs | Updates fleet availability metadata for class creation dropdowns | Reflects updated vehicle status and teacher linkage across Vehicle Management and Class vehicle selectors |


### Documented Data Table Schemas
- **Columns:** Vehicle Name, Teacher Name, Location, Chassis Number, Odometer, Model Year, and Engine Transmission
- **Columns:** Class ID, Class Name, Start Date & Time, End Date & Time, Location, and Schedule
- **Columns:** Lesson ID, Lesson Name, Start Date & Time, End Date & Time, and Status
- **Columns:** Student Name, Class Name, Teacher Name, Progress Date and Rating
- **Columns:** Student Name, Class Name, Teacher Name, Progress Date and Rating
- **Columns:** No, Student Name, Test Type, Teacher Name, Test Date, Test Score, and Test Result


### Documented Lifecycle & Status Transitions
- status changes to Rejected, and the student can make the payment again

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Driving School Add-On is a comprehensive management system designed to help driving schools efficiently operate and track all aspects of their business. This software manages the complete student journey from enrollment to license acquisition, including student registration, vehicle fleet management, class scheduling, lesson tracking, progress monitoring, and Order Manage. The system provides detailed analytics through dashboards, handles instructor assignments, tracks vehicle usage, manages driving tests, and maintains progress reports for regulatory compliance. Whether you’re running a small driving school or a large training institute, this software provides all the tools needed to streamline operations, ensure proper documentation, maintain student records, and deliver professional driving education services while meeting licensing requirements and business objectives.

### How to Install the Add-On?

To Set Up the Driving School Add-On, you can follow this link: Setup Add-On.

### How to Use The Driving School Add-On?


#### Driving School Dashboard

- The dashboard is your main control center that shows important information at a glance. When you open the software, you will see four cards displaying total numbers for Students, Teachers, Classes, and Vehicles currently in your system.
- Below the cards, there is a calendar that shows class data organized by date. You can click on any date to see which classes are scheduled for that day.
- The dashboard also includes a pie chart showing Lesson Status with different categories: Draft, Start, Complete, and Cancel. This helps you quickly see the status of all lessons.
- At the bottom, you will find the Current Month Class section that displays class names and class dates for the current month, giving you a quick overview of your monthly schedule.

- **UI Screenshot:** `driving-school-dash1.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash1.webp))

#### Student Management

- To create a new student, click the Create button at the top of the Student page. Fill out the form with the following details: Select the Student from the dropdown fetched from the Users Module, Select Gender (Male or Female), Enter Date of Birth, Enter City, State, Country, and Pin Code, Select Language from the dropdown, and Enter the Address. Once all required fields are completed, submit the form to create the student.
- The Student List page displays all students in a table with the following columns: Name, Email, Mobile No, Gender and Date Of Birth. You can use the Search option to find specific students or the Filters option to refine the student list.
- In the Actions column, the following options are available: Edit – Modify student information, Delete – Remove the student from the system, View – View detailed student information.
- When you click the View button, the Student Details page displays the following information: Name, Email, Student Code, Date of Birth, Gender, Mobile Number, Address Information.
- The Assigned Classes section shows the class details assigned to the student, including: Class Name, Location, Start Date, Fees and Status.
- The Order Requests section displays all order-related information in a table with the following columns: Order ID, Student, Class Name, Amount, Reference Number, Payment Date, and Status.
- In the Actions column, the following options are available: Clicking the Approve button updates the order status to Approved, Once approved, the Reject button is hidden. Clicking the Reject button opens the Rejection Reason form, Enter the rejection reason and submit the form, After submission, the order status is updated to Rejected, Once rejected, the Approve button is hidden. Clicking the View button displays the complete order details.

- **UI Screenshot:** `driving-school-dash2.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash2.webp))

#### Vehicle Management

- To create a new vehicle, click the “Create” button on the vehicle page. Enter the Vehicle Name and select a teacher from the dropdown (this list comes from your staff records). Fill in the Chassis Number, current Odometer reading, model year, Engine Transmission, and Location.
- The list page displays all vehicles in a table with columns for Vehicle Name, Teacher Name, Location, Chassis Number, Odometer, Model Year, and Engine Transmission.
- Use the Search and Filters button to find specific vehicles on the vehicle list. In the Actions column, you can click Edit to modify vehicle information or Delete to remove a vehicle from the system.

- **UI Screenshot:** `driving-school-dash3.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash3.webp))

#### Class Management

- To create a new class, click the “Create” button on the class page. Enter the Class Name, Start Date & time, and End Date & time. Select the Vehicle Name from the dropdown (this list comes from your vehicle records), Select the Teacher from dropdown is fetch from Users Module. Selecting the multiple Students from the dropdown is fetched from Students module, enter Location, Fees and select the Schedule from the dropdown daily, weekly, and monthly if select weekly then select the Days of week, and select the monthly then add the dates you can add multiple dates. Once all required fields are completed, submit the form to create the class.
- The list page shows all classes with columns for Class ID, Class Name, Start Date & Time, End Date & Time, Location, and Schedule. The Class Id, when you click on this ID, opens a new page showing the particular student name and lesson ID.
- Use Search and Filters to find classes in the class list. In the Actions column, you can click the view button to view class details, Edit to modify class information, or Delete to remove a class.
- If you click on the view button, you will see the necessary details like name of the class, duration of the class, students, teacher, schedule, location, fees, and number of lessons, and the attendance of students.

- **UI Screenshot:** `driving-school-dash4.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash4.webp))

#### Lesson Management

- The lesson page shows all lessons in your system. You cannot create lessons directly from this page as they are generated from your classes.
- The list page displays lessons with columns for Lesson ID, Lesson Name, Start Date & Time, End Date & Time, and Status. The Lessons column shows IDs when you click on this ID, it opens a new page displaying the particular student name with present and absent functionality to mark attendance.
- Use the Search and filters button to find specific lessons in the lesson list. In the Actions column, you can only click the view button to view lesson details and manage student attendance for that particular lesson. You can also filter specific lessons by adding start month and end month in the filter section given at the top of the page.
- If you click on the view button, you can update the status of the lesson from the status dropdown given at the top of the page, after which you can see the period of the lesson, name of the teacher, and the name of the students.
- Below this, you will see the list of students, you can mark their attendance from there whether they are absent or present.

- **UI Screenshot:** `driving-school-dash5.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash5.webp))

#### Progress Report Management

- To create a new progress report, click the “Create” button on the progress report page. Select the student from the driving student dropdown, then choose the class from the student’s available classes. Select the teacher from the staff dropdown and enter the progress date.
- Next, fill in the skills assessed field, provide a rating for the student’s performance, and optionally add remarks.
- The list page displays all progress reports with columns for Student Name, Class Name, Teacher Name, Progress Date and Rating.
- Use the Search and Filters button to find specific reports in the progress report list. In the Actions column, you can click the view button to view complete report details, Edit to modify the progress report, or Delete to remove a report.

- **UI Screenshot:** `driving-school-dash6.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash6.webp))

#### Licence Tracking Management

- To create a new progress report, click the “Create” button on the progress report page. Select the student from the driving student dropdown, then choose the class from the student’s available classes. Select the teacher from the staff dropdown and enter the progress date.
- Next, fill in the skills assessed field, provide a rating for the student’s performance, and optionally add remarks.
- The list page displays all progress reports with columns for Student Name, Class Name, Teacher Name, Progress Date and Rating.
- Use the Search and Filters button to find specific reports in the progress report list. In the Actions column, you can click the view button to view complete report details, Edit to modify the progress report, or Delete to remove a report.

- **UI Screenshot:** `driving-school-dash7.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash7.webp))

#### Driving Test Hub Management

- To create a new driving test record, click the “Create” button on the driving test page. Select the student from the driving student dropdown and choose the teacher from the staff dropdown. Select the test type from the system setup options and enter the test date.
- Next, enter the test score achieved by the student and select the test result (Pass or Fail). Optionally, you can add remarks about the test performance.
- The list page displays all driving test records with columns for No, Student Name, Test Type, Teacher Name, Test Date, Test Score, and Test Result. Use the Search and filters button to find specific test records in the test list. In the Actions column, you can click the view button to view complete test details, Edit to modify test information, or Delete to remove a test record.

- **UI Screenshot:** `driving-school-dash8.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash8.webp))

#### Payment Orders Management

- The Payment Orders page displays all payment transactions in the system. Payment orders cannot be created manually from this page. They are automatically generated when students make class fee payments through the Student Login portal.
- The list page shows payment orders with the following details: Order ID, Student, Class, Amount, Payment Date, Reference and Status. Clicking on an Order ID opens a detailed view of the selected payment order.
- Use the Search option to find specific payment orders. In the Actions column, you can: View the payment order details. Approve the payment to mark it as Approved and confirm successful payment. When a payment is approved, it is marked as successfully received. Reject the payment by entering a Rejection Reason in the alert form. When a payment is rejected, the status changes to Rejected, and the student can make the payment again.

- **UI Screenshot:** `driving-school-dash9.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash9.webp))

#### System Setup

- The system setup section contains two main configuration areas that help you set up standard data for your driving school.
- In the Licence Type section, you can manage different types of licenses offered by your driving school. Click the “Create” button to add a new licence type and enter the licence type name. You can also edit or delete the data through the action column whenever you want.
- In the Test Type section, you can manage different types of tests conducted at your school. Click the “Create” button to add a new test type and enter the test type name.
- These setup options help standardize the data used throughout the system in other modules like licence management and driving test management. You can also edit or delete the data through the action column whenever you want.

- **UI Screenshot:** `driving-school-dash10.webp` — driving school ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 9 product screenshots and 10 documentation screens, the interface revolves around an interactive calendar dashboard paired with a 4-slice Lesson Status pie chart and monthly class schedule card. Drill-down ID links on Classes, Lessons, and Payment Orders open dedicated detail views (with Lesson View hosting the status transition dropdown), while Vehicle, Progress, Test Hub, and System Setup views follow clean tabular CRUD layouts (note: the vendor's documentation for Licence Tracking accidentally duplicates the Progress Report text, though product features confirm Pending/Approved/Rejected license number and expiry tracking).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Driving School Dashboard | `driving-school-dash1.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash1.webp) |
| 2 | Student Management | `driving-school-dash2.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash2.webp) |
| 3 | Vehicle Management | `driving-school-dash3.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash3.webp) |
| 4 | Class Management | `driving-school-dash4.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash4.webp) |
| 5 | Lesson Management | `driving-school-dash5.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash5.webp) |
| 6 | Progress Report Management | `driving-school-dash6.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash6.webp) |
| 7 | Licence Tracking Management | `driving-school-dash7.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash7.webp) |
| 8 | Driving Test Hub Management | `driving-school-dash8.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash8.webp) |
| 9 | Payment Orders Management | `driving-school-dash9.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash9.webp) |
| 10 | System Setup | `driving-school-dash10.webp` | driving school | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/driving-school-dash/driving-school-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 27 March 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.8** (April 3rd 2024) [Added]: Add-on : Driving School Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Double-Booking Conflict Engine for Vehicles & Instructors

Class and Lesson scheduling currently does not enforce temporal conflict checks when assigning a Vehicle or Teacher to overlapping Start/End Date & Time slots, nor does it block vehicles marked Under Maintenance. Add real-time conflict validation across both instructor calendars and active vehicle availability.

### 6.2 [UX & UI] Correct Licence Tracking Form & Prerequisite Hours Gating

Ensure Licence Tracking provides a dedicated document-upload and expiry-tracking screen (distinct from Progress Reports, addressing the vendor doc overlap) and auto-gate Driving Test Hub eligibility until a student completes the statutory minimum Practical/Theory hours mandated by their selected Licence Type.

### 6.3 [Architecture & API] Odometer Auto-Increment & Fuel/Maintenance Log Per Lesson

Vehicle odometer is currently a static manual field. Prompt instructors to enter start/end odometer readings when transitioning a Lesson from Start to Complete so fleet mileage, maintenance due alerts, and insurance utilization update automatically.

### 6.4 [Security & Compliance] Learner Permit Verification & Digital Attendance Signatures

Many transport authorities require verifiable proof of in-car instruction hours before issuing a license. Capture timestamped digital student + instructor signatures (and optional GPS start/end points) on completed lessons and export regulator-ready Completion Certificates.

### 6.5 [Master HRMS Integration] Instructor Certification Expiry & Per-Lesson Payroll Commission

Tie driving teachers to Master HRMS employee profiles to enforce Driving Instructor License renewal alerts before scheduling classes, and automatically stream Completed lesson hours into HRMS Payroll for hourly/per-session instructor payouts.
