# GYM Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | GYM Management |
| **Full Marketplace Title** | GYM Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Gym Management Software for Fitness Centre Memberships |
| **Slug / Product ID** | `gym-management-dash-saas-add-on` (WP ID: `9170`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #133 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 33 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 January 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/gym-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/gym-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GymManagement |
| **Captured Media Assets** | 9 Product Images · 18 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 2109 Words |

---

## 2. Core Add-On Function

The GYM Management add-on equips fitness studios, health clubs, and personal training centers with end-to-end member lifecycle administration—spanning membership plans, trainer rosters, payment order clearing, body measurements, clinical health assessments, macro-based nutrition plans, structured workout plans, group class schedules, attendance check-ins, and 1-on-1 personal training. Its System Setup decouples fitness building blocks (Skills, Equipment, Body Parts, Exercises, Diet Meals) for structured coaching consistency. A live Gym Dashboard tracks monthly revenue growth, Today's Classes capacity, and Top Trainers performance.

### Primary Roles & Actors
- **Gym / Fitness Center Manager**
- **Personal Trainer / Coach**
- **Front-Desk Receptionist**
- **Gym Member**

### Key Functional Capabilities
- Gym Dashboard presenting Active/Total Members and Trainer KPIs, monthly Revenue Trend chart, Today's Classes schedule with capacity, and Top Trainers leaderboard
- 5-part Fitness System Setup configuring Trainer Skills, Gym Equipment, Body Parts, Exercises (mapped to Body Part & Equipment), and Diet Meals
- Trainer & Member directories linked to base Users, Membership Plans (fee & duration with member Expiration Dates), and Manage Order Requests (`Mark as Cleared` acceptance modal transitioning pending bank payments to accepted)
- Group Class Schedules (trainer, date, start/end time, location, capacity), Attendance Tracking (member check-in/check-out per class), and 1-on-1 Personal Training scheduling
- Holistic Wellness Coaching covering Workout Plans (plan name & workout days), Nutritional Plans (calories, protein, fat, carbs, start/end dates), Body Measurements (age, gender, weight, height), and exportable Health Assessments (BMI, body fat %, blood pressure, heart rate)

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Fitness center admins initialize System Setup with Skills, Equipment, Body Parts, Exercises, and Diet Meals, then create tiered Membership Plans and Workout Plans. Staff register Trainers (linked to base users with experience years and skills) and enroll Members (assigning Membership Plans and Expiration Dates), approving incoming bank-referenced membership payments in Manage Order Requests via the `Mark as Cleared` acceptance modal. Front-desk and coaches publish Group Class Schedules (tracking capacity and member Check-In/Check-Out Attendance) alongside 1-on-1 Personal Training bookings. Coaches personalize member journeys by recording baseline and periodic Body Measurements, Health Assessments (BMI, body fat, BP, heart rate), and dated macro-targeted Nutritional Plans while management tracks revenue growth and top trainers on the Gym Dashboard.

```mermaid
flowchart TD
  A["Setup Skills, Equipment, Body Parts, Exercises & Diet Meals"] --> B["Define Membership Plans, Workout Plans & Register Trainers"]
  B --> C["Enroll Member & Clear Membership Order Request Payment"]
  C --> D["Record Baseline Body Measurements & Health Assessment"]
  D --> E["Assign Workout Plan, Macro Nutritional Plan & Personal Training"]
  E --> F["Schedule Group Classes & Log Member Check-In/Check-Out"]
  F --> G["Track Revenue Trends, Today's Classes & Top Trainers on Dashboard"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Membership Payment Order Clearing | Admin clicks Mark as Cleared on a Pending row in Manage Order Requests and clicks Accept in the confirmation modal | Verifies bank account and reference number metadata and transitions payment order status from Pending to Accepted/Cleared | Activates/validates the member's paid plan period and updates Revenue Trend financial figures on the Gym Dashboard |
| Exercise & Fitness Taxonomy Linkage | Coach creates an Exercise in System Setup selecting Body Part (Exercise For) and Equipment | Maps relational foreign keys across Body Parts and Gym Equipment master lists | Makes structured, equipment-mapped exercises available for standardized training programs |
| Class Attendance & Personal Training Logging | Front-desk staff records Attendance selecting a Member, Class Schedule, Check-In Time, and Check-Out Time | Associates member attendance with the scheduled class capacity and timestamp window | Appends the attendance row to Manage Attendance Tracking for exportable participation analytics |
| Health & Macro Assessment Tracking | Trainer submits a Health Assessment (BMI, Body Fat %, Blood Pressure, Heart Rate) or Nutritional Plan (Calories, Protein, Fat, Carbs) | Persists dated biometric and macronutrient targets linked to the Member profile | Renders longitudinal wellness records with popup View details and Export support for member progress coaching |


---

## 5. Changelog & Version History

- **Published:** 29 January 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in GYM Management Add-on : GYM Management Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Gym Management Add-on : Gym Management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : GYM Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Auto-Calculate BMI/BMR, Enforce Class Capacity Limits & Automated Renewal Billing**
   Automatically calculate BMI and BMR from entered height/weight/age in Measurements and Health Assessments, block class check-ins once Class Schedule Capacity is reached (with waitlists), and trigger automated membership renewal invoices before Expiration Date.

2. **[UX & UI] QR/RFID Turnstile Check-In & Member Mobile Workout/Macro Progress Charts**
   Provide a member QR badge scanner at reception that auto-logs Check-In Time while flagging expired memberships in red, plus member-facing trend charts plotting weight, BMI, and body fat reductions over time.

3. **[Architecture & API] Relational Workout-Day-to-Exercise Builder & Diet Meal Macro Composition**
   Connect System Setup Exercises (with sets/reps/rest) directly inside Workout Plans and link Diet Meals into Nutritional Plans so total daily calories and protein/fat/carbs roll up dynamically from actual meals.

4. **[Master HRMS Integration] Trainer Payroll Sync for Per-Class Stipends, PT Commissions & CPR/First-Aid Certs**
   Synchronize Manage Trainers with Master HRMS employee/contractor profiles to automate per-class group instruction fees, personal training session commissions, and trainer fitness/CPR certification expiry tracking.
