# GYM Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/gym-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Gym Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage memberships, workouts, and member records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/gym-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GymManagement |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 2109 words |
| **Embedded Workflow Screenshots** | 18 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | Create, Search, Filter, View, Delete, Assign, Save Changes, Schedule, Export |

---

## 2. End-to-End Functional Flow Explanation

Fitness center admins initialize System Setup with Skills, Equipment, Body Parts, Exercises, and Diet Meals, then create tiered Membership Plans and Workout Plans. Staff register Trainers (linked to base users with experience years and skills) and enroll Members (assigning Membership Plans and Expiration Dates), approving incoming bank-referenced membership payments in Manage Order Requests via the `Mark as Cleared` acceptance modal. Front-desk and coaches publish Group Class Schedules (tracking capacity and member Check-In/Check-Out Attendance) alongside 1-on-1 Personal Training bookings. Coaches personalize member journeys by recording baseline and periodic Body Measurements, Health Assessments (BMI, body fat, BP, heart rate), and dated macro-targeted Nutritional Plans while management tracks revenue growth and top trainers on the Gym Dashboard.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Skills, Equipment, Body Parts, Exercises & Diet Meals"] --> B["Define Membership Plans, Workout Plans & Register Trainers"]
  B --> C["Enroll Member & Clear Membership Order Request Payment"]
  C --> D["Record Baseline Body Measurements & Health Assessment"]
  D --> E["Assign Workout Plan, Macro Nutritional Plan & Personal Training"]
  E --> F["Schedule Group Classes & Log Member Check-In/Check-Out"]
  F --> G["Track Revenue Trends, Today's Classes & Top Trainers on Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Membership Payment Order Clearing | Admin clicks Mark as Cleared on a Pending row in Manage Order Requests and clicks Accept in the confirmation modal | Verifies bank account and reference number metadata and transitions payment order status from Pending to Accepted/Cleared | Activates/validates the member's paid plan period and updates Revenue Trend financial figures on the Gym Dashboard |
| Exercise & Fitness Taxonomy Linkage | Coach creates an Exercise in System Setup selecting Body Part (Exercise For) and Equipment | Maps relational foreign keys across Body Parts and Gym Equipment master lists | Makes structured, equipment-mapped exercises available for standardized training programs |
| Class Attendance & Personal Training Logging | Front-desk staff records Attendance selecting a Member, Class Schedule, Check-In Time, and Check-Out Time | Associates member attendance with the scheduled class capacity and timestamp window | Appends the attendance row to Manage Attendance Tracking for exportable participation analytics |
| Health & Macro Assessment Tracking | Trainer submits a Health Assessment (BMI, Body Fat %, Blood Pressure, Heart Rate) or Nutritional Plan (Calories, Protein, Fat, Carbs) | Persists dated biometric and macronutrient targets linked to the Member profile | Renders longitudinal wellness records with popup View details and Export support for member progress coaching |


### Documented Data Table Schemas
- **Columns:** trainer id, name, email, Joining Date, Experience Years, and Status
- **Columns:** Member, Payment Date, Plan, Fee, Reference Number, Bank Account, Status, and Actions
- **Columns:** member name, date, gender, age, weight, and height
- **Columns:** member name, class schedule, check-in time, and check-out time
- **Columns:** serial number, member name, plan name, calories, protein, fat, carbs, start date, and end date


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Gym Management System is a comprehensive software solution designed to streamline gym operations and member management. This system helps gym owners and staff manage trainers, members, workout plans, class schedules, attendance tracking, personal training sessions, nutritional plans, and health assessments. The system also includes essential setup sections for skills, equipment, body parts, exercises, and diet meals.

### How To Install the Add-On?

To Set Up the Gym Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Gym Management System Add-On?


#### Gym Dashboard

The Dashboard Provides a complete overview of GYM performance and activities, helping you quickly track members, trainers, revenue, classes, and overall engagement.

- The Top Summary Cards provide a quick overview of key gym metrics, including the total number of members with active member counts, the number of professional trainers, all available workout plans, and the revenue generated for the current month.
- The Revenue Trend chart displays monthly revenue growth, allowing you to compare financial performance over time and easily identify upward or downward trends.
- The Today’s Classes section lists all classes scheduled for the current day, including key details such as the class name, duration, timing, and capacity, enabling quick monitoring of daily activities.
- The Top Trainers section highlights the highest-performing trainers, showing their experience, assigned members, and performance metrics to help assess their overall contribution and effectiveness.
- The Recent Members section displays a list of newly joined members along with their name, member ID, and joining date, providing a quick reference to the latest additions to your gym.

- **UI Screenshot:** `gym-management-dash1.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash1.webp))

#### Manage Trainer

- To add a new trainer, click the “Create” button on the Trainers page. In the form, select the Trainer from the dropdown list, which is populated from the Users Management module, and enter the experience years and status. Then, choose the trainer’s Skill from the dropdown, sourced from the System Setup. If you want to assign the trainer to a member immediately, select the appropriate Member from the dropdown. Next, provide the remaining details: Joining Date, Gender (select from the dropdown), Date of Birth, Address Details: Country, State, City, and Zip Code. After filling in all the required information, click “create” to create and save the trainer profile.
- The list page shows all trainers in a table with columns for trainer id, name, email, Joining Date, Experience Years, and Status.
- You can use the Search and Filter options to quickly find specific trainer records.
- In the Actions column, click the “View” button to show trainer details and assign member information. Use the “edit” button to modify trainer information or “Delete” to remove a trainer from the system.

- **UI Screenshot:** `gym-management-dash2.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash2.webp))

#### Manage Member

- To create a new member, click the “Create” button on the members page. Select the Member from the dropdown list, which is populated from the Users Management module. Then enter Joining Date, select the Gender from the dropdown, Date of Birth,
- Fill in their complete address, including country, city, state, and zip code. Click “create” to create the member profile.
- The list page displays all members with columns showing member id, name, mobile no, membership plan, Expiration Date, Use the Search and filters, buttons for finding member data.
- And action buttons “edit” you can modify the existing member record and delete button using you can remove the member record.
- The Actions column provides several options: click on the “Assign Membership” button open the form in this form you can fill the select the Membership Plan from the dropdown it load from Membership Plan module, as per this Membership Plan fees is get, that plan Duration also get, Payment Date, Reference Number, and select the Bank Account from the dropdown it load from Bank Accounts module. You can click the “Assign Plan” button that creates a request inside the Order Request page.
- Next action button is “View” click on this button you can redirect on Member Details page. On this page, you can see the member details and the Exercise List.
- In the Exercise List, you can use the “Assign Workout Plan” button to assign a workout plan to a member. You can also add multiple exercises by clicking the “Add Exercise” button. Each exercise can be selected from a dropdown list that loads from the Exercises module in System Setup. Similarly, equipment can be selected from a dropdown sourced from the Equipments module in System Setup. Enter the required sets, reps, and description for each exercise. You can remove an exercise using the delete button. Once all details are added, click the “Save Changes” button to save the exercises for the member.

- **UI Screenshot:** `gym-management-dash3.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash3.webp))

- **UI Screenshot:** `gym-management-dash4.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash4.webp))

- **UI Screenshot:** `gym-management-dash5.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash5.webp))

#### Manage Order Requests

- The list page displays all membership plan payment requests with columns for Member, Payment Date, Plan, Fee, Reference Number, Bank Account, Status, and Actions. Use the Search functionality to manage order request data efficiently.
- In the Actions column, you can: Click the “Mark as Cleared” button to open the acceptance modal. When you click “Accept” in the modal: Payment status changes from ‘pending’ to ‘accepted’ Membership plan is automatically assigned to the member Start date is set to current date End date is calculated based on plan duration Member gains access to the assigned membership plan benefits. Click the delete button to permanently remove the order request from the system

#### Manage Measurement

- To record member measurements, click the “Create” button on the measurements page. Select the member from the dropdown menu, load it from the members section, and enter the measurement date. Fill in their age, weight, height, neck measurement, chest measurement, calf measurement, waist measurement, BMI, and BMR values. Click “Create” to save the measurements.
- The list page shows all measurement records with columns for member name, date, gender, age, weight, and height. Use the Search and Filters buttons to manage the measurement data.
- In the Actions column, click the “View” button to show complete measurement details, the “edit” button to modify existing measurements, or the “Delete” button to remove measurement records.

- **UI Screenshot:** `gym-management-dash6.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash6.webp))

#### Manage Membership Plan

- To create a new membership plan, click the “Create” button on the membership plans page. Enter the plan name and fee amount. Select the duration from the dropdown menu, choosing either the Monthly or Yearly options. Click “Create” to create the membership plan.
- The list page displays all membership plans with columns showing the plan name, fee, and duration. Use the Search and Filters buttons for managing plan data.
- The Actions column provides the “edit” button to modify existing plans and the “Delete” button to remove membership plans from the system.

- **UI Screenshot:** `gym-management-dash7.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash7.webp))

#### Manage Workout Plan

- To create a new workout plan, click the “Create” button on the workout plans page. Enter the plan name and specify the workout days for the plan. Click “Create” to create the workout plan.
- The list page shows all workout plans with columns displaying the plan name and workout days. Use Search buttons to manage workout plan data.
- The Actions column provides the “edit” button to modify existing workout plans and the “Delete” button to remove workout plans from the system.

- **UI Screenshot:** `gym-management-dash8.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash8.webp))

#### Manage Class Schedule

- To schedule a new class, click the “Create” button on the class schedule page. Enter the class name and select the trainer from the dropdown menu which comes from the Trainer section.
- Choose the class date, then set the start time and end time using the time selectors. Enter the class capacity and specify the location. Click “Create” to create the class schedule.
- The list page displays all scheduled classes with columns showing class name, trainer, class date, start time, end time, location, and capacity. Use Search and Filter buttons for managing schedule data.
- In the Actions column, click the “View” button to show record details, the “edit” button to modify class schedules, or the “Delete” button to remove scheduled classes.

- **UI Screenshot:** `gym-management-dash9.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash9.webp))

#### Manage Attendance Tracking

- To track member attendance, click the “create” button on the attendance tracking page. Select the member from the dropdown menu that comes from the Member section.
- Choose the class schedule from the dropdown which comes from the Class Schedule section. Enter the check-in time and check-out time using the date selectors. Click “Create” to record the attendance.
- The list page shows all attendance records with columns for member name, class schedule, check-in time, and check-out time. Use Search and Filter buttons to manage attendance data.
- The Actions column provides the “edit” button to modify attendance records and the “Delete” button to remove attendance entries.

- **UI Screenshot:** `gym-management-dash10.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash10.webp))

#### Manage Personal Training

- To schedule personal training sessions, click the “create” button on the personal training page. Select the member from the dropdown menu which comes from the Member section.
- Choose the trainer from the dropdown which comes from the Trainer section. Set the session date, then enter the start time and end time using the date selectors. Specify the training location. Click “Create” to schedule the personal training session.
- The list page displays all personal training sessions with columns showing member name, trainer name, session date, start time, end time, and location. Use Search and Filters buttons for managing session data.
- The Actions column provides the “edit” button to modify training sessions and the “Delete” button to remove scheduled sessions.

- **UI Screenshot:** `gym-management-dash11.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash11.webp))

#### Manage Nutritional Plan

- To create a nutritional plan, click the “create” button on the nutritional plans page. Select the member from the dropdown menu which comes from the Member section.
- Enter the plan name and specify the nutritional values including calories, protein, fat, and carbs. Set the start date and end date. Click “Create” to create the nutritional plan.
- The list page shows all nutritional plans with columns for serial number, member name, plan name, calories, protein, fat, carbs, start date, and end date. Use Search and Filters buttons to manage nutritional plan data.
- The Actions column provides the “edit” button to modify existing plans and the “Delete” button to remove nutritional plans from the system.

- **UI Screenshot:** `gym-management-dash12.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash12.webp))

#### Manage Health Assessment

- To create a health assessment, click the “create” button on the health assessment page. Select the member from the dropdown menu which comes from the Member section. Choose the assessment date.
- Enter the BMI value, body fat percentage, blood pressure, and heart rate measurements. Add any relevant notes in the notes field. Click “Create” to save the health assessment.
- The list page displays all health assessments with columns showing member name, assessment date, BMI, body fat percentage, blood pressure, heart rate, and notes. Use Search and Export buttons to manage assessment data.
- The Actions column provides the “view” button to show details, “edit” button to modify existing assessments and the “Delete” button to remove health assessment records.

- **UI Screenshot:** `gym-management-dash13.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash13.webp))

#### System Setup


##### Manage Skill

- To add a new skill, click the “create” button on the skills page. Enter the skill name in the provided field. Click “Create” to create the skill entry.
- The list page shows all skills with the skill name column. The Actions column provides the “edit” button to modify existing skills and the “Delete” button to remove skills from the system.

- **UI Screenshot:** `gym-management-dash14.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash14.webp))

##### Manage Equipment

- To add new equipment, click the “Create” button on the equipment page. Enter the equipment name in the provided field. Click “Create” to create the equipment entry.
- The list page displays all equipment with the equipment name column. The Actions column provides the “edit” button to modify existing equipment and the “Delete” button to remove equipment from the system.

- **UI Screenshot:** `gym-management-dash15.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash15.webp))

##### Manage Body Part

- To add a body part, click the “Create” button on the body parts page. Enter the body part name in the provided field. Click “Create” to create the body part entry.
- The list page shows all body parts with the body part name column. The Actions column provides the “edit” button to modify existing body parts and the “Delete” button to remove body parts from the system.

- **UI Screenshot:** `gym-management-dash16.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash16.webp))

##### Manage Exercise

- To create a new exercise, click the “Create” button on the exercises page. Enter the exercise name and select the body part from the “Exercise For” dropdown, which comes from the Body Part section. Choose the required equipment from the equipment dropdown which comes from the Equipment section. Click “Create” to create the exercise.
- The list page displays all exercises with columns showing exercise name, exercise for (body part), and equipment. The Actions column provides the “edit” button to modify existing exercises and the “Delete” button to remove exercises from the system.

- **UI Screenshot:** `gym-management-dash17.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash17.webp))

##### Manage Diet Meals

- To add a diet meal, click the “Create” button on the diet meals page. Enter the diet meal name in the provided field. Click “Create” to create the diet meal entry.
- The list page shows all diet meals with the meal name column. The Actions column provides the “edit” button to modify existing diet meals and the “Delete” button to remove diet meals from the system.

- **UI Screenshot:** `gym-management-dash18.webp` — gym management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash18.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (18 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 9 product screenshots and 18 documentation visuals (refreshed in v8.6 with RTL and responsive polish), the Gym UI presents an energetic dashboard pairing member/revenue KPIs with a Revenue Trend graph, Today's Classes schedule list, and Top Trainers spotlight. Across 16 operational and setup tables, consistent Search, Filter, and Export toolbars simplify daily front-desk check-ins and biometric tracking.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Gym Dashboard | `gym-management-dash1.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash1.webp) |
| 2 | Manage Trainer | `gym-management-dash2.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash2.webp) |
| 3 | Manage Member | `gym-management-dash3.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash3.webp) |
| 4 | Manage Member | `gym-management-dash4.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash4.webp) |
| 5 | Manage Member | `gym-management-dash5.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash5.webp) |
| 6 | Manage Measurement | `gym-management-dash6.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash6.webp) |
| 7 | Manage Membership Plan | `gym-management-dash7.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash7.webp) |
| 8 | Manage Workout Plan | `gym-management-dash8.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash8.webp) |
| 9 | Manage Class Schedule | `gym-management-dash9.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash9.webp) |
| 10 | Manage Attendance Tracking | `gym-management-dash10.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash10.webp) |
| 11 | Manage Personal Training | `gym-management-dash11.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash11.webp) |
| 12 | Manage Nutritional Plan | `gym-management-dash12.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash12.webp) |
| 13 | Manage Health Assessment | `gym-management-dash13.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash13.webp) |
| 14 | Manage Skill | `gym-management-dash14.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash14.webp) |
| 15 | Manage Equipment | `gym-management-dash15.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash15.webp) |
| 16 | Manage Body Part | `gym-management-dash16.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash16.webp) |
| 17 | Manage Exercise | `gym-management-dash17.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash17.webp) |
| 18 | Manage Diet Meals | `gym-management-dash18.webp` | gym management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/gym-management-dash/gym-management-dash18.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 January 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in GYM Management Add-on : GYM Management Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Gym Management Add-on : Gym Management Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : GYM Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Auto-Calculate BMI/BMR, Enforce Class Capacity Limits & Automated Renewal Billing

Automatically calculate BMI and BMR from entered height/weight/age in Measurements and Health Assessments, block class check-ins once Class Schedule Capacity is reached (with waitlists), and trigger automated membership renewal invoices before Expiration Date.

### 6.2 [UX & UI] QR/RFID Turnstile Check-In & Member Mobile Workout/Macro Progress Charts

Provide a member QR badge scanner at reception that auto-logs Check-In Time while flagging expired memberships in red, plus member-facing trend charts plotting weight, BMI, and body fat reductions over time.

### 6.3 [Architecture & API] Relational Workout-Day-to-Exercise Builder & Diet Meal Macro Composition

Connect System Setup Exercises (with sets/reps/rest) directly inside Workout Plans and link Diet Meals into Nutritional Plans so total daily calories and protein/fat/carbs roll up dynamically from actual meals.

### 6.4 [Master HRMS Integration] Trainer Payroll Sync for Per-Class Stipends, PT Commissions & CPR/First-Aid Certs

Synchronize Manage Trainers with Master HRMS employee/contractor profiles to automate per-class group instruction fees, personal training session commissions, and trainer fitness/CPR certification expiry tracking.
