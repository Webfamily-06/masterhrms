# Diet & Nutrition Consultant — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Diet & Nutrition Consultant |
| **Full Marketplace Title** | Diet & Nutrition Consultant – Dash SaaS Add-On |
| **SEO Positioning Headline** | Diet and Nutrition Management Software for Dietitians |
| **Slug / Product ID** | `diet-nutrition-consultant-dash-saas-add-on` (WP ID: `21220`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #219 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 12 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 March 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/diet-nutrition-consultant-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/diet-nutrition-consultant-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DietAndNutritionConsultant |
| **Captured Media Assets** | 9 Product Images · 11 Documentation Screenshots |
| **Documentation Depth** | 15 Sections · 2368 Words |

---

## 2. Core Add-On Function

The Diet & Nutrition Consultant Add-On equips wellness clinics, independent dietitians, and fitness nutrition businesses with a unified system for managing consultant rosters, working-day schedules, paid consultations, customized meal-shift diet charts, recurring subscription memberships, and daily nutritional adherence tracking. It structures every nutrition journey around configurable specializations, diet categories, and fitness goals while bridging financial approvals directly to subscription activation. Nutritionists gain a closed-loop workflow from initial paid consultation through calorie/nutrient intake logging and deviation notes.

### Primary Roles & Actors
- **Wellness Clinic Administrator**
- **Registered Dietitian / Nutritionist**
- **Subscribed Diet Member / Client**
- **Billing & Membership Coordinator**

### Key Functional Capabilities
- Three-Pillar System Setup configuring Dietitian Specializations, Diet Categories, and Diet Goals with referential usage guidance
- Nutritionist Directory & Working-Day Scheduler capturing qualifications, specializations, experience, fees, Yes/No availability, and Monday-to-Sunday working-day toggles
- Paid Consultation Appointment Organizer pairing clients with nutritionists, Consultation Fees, Bank Accounts, appointment dates/times, statuses, and payment statuses
- Structured Diet Plan Chart Builder linking Diet Category, Diet Goal, Nutritionist, daily Calorie Intake targets, chart imagery, special instructions, and multi-row meal items by Meal Type (Veg, Nonveg, Vegan) and Meal Shifts
- Recurring Diet Subscriptions & Member Onboarding packaging Diet Plan Charts into Monthly, Quarterly, or Yearly priced tiers with bulleted benefits, member health conditions, dietary preferences, and Expire Date tracking
- Payment-Gated Subscription Activation & Daily Progress Tracking where approving Pending Member Payments activates memberships, and Diet Progress Trackings log daily calorie intake, tagged Nutrient Consumption chips, and Deviation Notes

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by defining Dietitian Specializations, Diet Categories, and Diet Goals. Clinic managers then onboard practitioners in Manage Nutritionists (storing specialization, qualifications, fees, and Yes/No availability) and assign their weekly shifts in Manage Nutritionist Schedules (Monday-Sunday day toggles). Clinical content is authored in Manage Diet Plan Charts (combining Category, Goal, Nutritionist, Calorie Intake target, and Veg/Nonveg/Vegan meal-shift breakdowns) and commercialized into Monthly, Quarterly, or Yearly packages in Manage Diet Subscriptions. Client acquisition flows through Manage Appointments for paid initial consultations and Manage Members for program enrollment (recording age, gender, goal, health conditions, and dietary preferences). Finance staff verify subscription receipts in Member Payments where clicking Approve marks payment Cleared and automatically activates the member's plan; ongoing coaching logs daily calorie intake, tagged nutrient consumption, and deviation notes inside Diet Progress Trackings.

```mermaid
flowchart TD
  A["Setup Specializations, Diet Categories & Diet Goals"] --> B["Onboard Nutritionists & Set Mon-Sun Working Days"]
  B --> C["Build Multi-Shift Diet Plan Charts (Veg/Nonveg/Vegan)"]
  C --> D["Package Monthly/Quarterly/Yearly Subscriptions"]
  B --> E["Book & Collect Paid Consultation Appointments"]
  D --> F["Enroll Member with Health Conditions & Diet Goal"]
  F --> G["Approve Pending Member Payment (Auto-Activate Plan)"]
  G --> H["Log Daily Calories, Nutrient Tags & Deviation Notes"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Nutritionist Availability & Schedule Configuration | Admin assigns a Nutritionist's Specialization/Availability and toggles Monday-Sunday Working Days in Manage Nutritionist Schedules | Stores practitioner availability metadata and recurring weekly working-day schedule | Displays active nutritionists filterable by Specialization and Availability (Yes/No) with linked working-day schedules for booking reference |
| Multi-Shift Diet Chart Composition | Nutritionist creates a Diet Plan Chart selecting Category, Goal, Calorie Intake, and adding Meal rows (Veg/Nonveg/Vegan, Meal Shifts, Meals) | Validates relational links to System Setup masters and serializes structured meal-shift regimen with uploaded Chart Image | Publishes the Diet Plan Chart into the charts catalog and exposes it as a selectable foundation for Diet Subscriptions |
| Member Payment Approval & Subscription Activation | Billing Coordinator clicks Approve on a Pending transaction in Member Payments | Transitions payment record from Pending to Cleared and cascades active subscription status to the enrolled Diet Member | Marks Member Payment as Cleared and automatically activates the member's subscription plan in Manage Members |
| Consultation Appointment Logging | Coordinator books an appointment selecting a Diet Nutritionist, Consultation Fee, Bank Account, and Date & Time | Links client contact info, fee, bank settlement account, appointment status, and payment status | Adds row to Manage Appointments filterable by Nutritionist, Status, and Payment Status |
| Tagged Nutrient & Deviation Progress Entry | Nutritionist logs a Diet Progress Tracking entry with Date of Entry, Daily Calorie Intake, Enter-tagged Nutrient Consumption chips, and Deviation Notes | Associates quantitative intake and qualitative deviation logs with the Diet Member and assigned Diet Chart Plan | Appends chronological adherence entry searchable and filterable by Diet Member and Diet Chart Plan |


---

## 5. Changelog & Version History

- **Published:** 18 March 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Diet & Nutrition Consultant Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Diet & Nutrition Consultant Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Client Self-Service Portal, Printable Meal Chart PDFs & Body Metrics Charts**
   Currently only staff enter Diet Progress Trackings and there is no client dashboard or BMI/weight/body-fat trend graph. Build a member portal/PWA where clients view their assigned Diet Plan Chart, export printable weekly grocery/meal PDFs, log daily weight/water/meal adherence directly, and visualize calorie target vs. actual consumption trends.

2. **[Workflow & Automation] Schedule-Enforced Appointment Slots & Automated Subscription Renewal Alerts**
   Manage Nutritionist Schedules tracks Working Days (Mon-Sun) without hourly time slots or automatic blocking of booked Consultation Date & Times, and Member Expire Dates require manual monitoring. Add hourly slot generation with conflict prevention plus 7-day automated subscription renewal invoices.

3. **[Architecture & API] Food Nutrition Database Lookup (Macro Auto-Sum) & Wearable Sync**
   Nutrient Consumption is currently entered as free-text tags and Calorie Intake as a single manual number. Integrate a structured macro/micronutrient food database (protein/carbs/fats auto-summing per meal shift) and optional Apple Health / Google Health Connect API sync for steps and weight metrics.

4. **[Security & Compliance] Clinical Health-Condition Safeguards & Informed Dietary Consent**
   Member profiles store sensitive medical Health Conditions (e.g., diabetes, renal disease, food allergies) without medical disclaimer consent or dietary conflict warnings. Capture digital health-intake consent forms and warn nutritionists if a selected Diet Plan Chart contradicts recorded member dietary preferences or allergens.

5. **[Master HRMS Integration] Dietitian Credential Tracking, Consultation Commission & Corporate Wellness Programs**
   Link Nutritionists to Master HRMS employee profiles to monitor Registered Dietitian (RD) license renewals and calculate per-consultation/per-subscription payroll commissions—and enable corporate employers on Master HRMS to sponsor employee wellness nutrition subscriptions as an HR benefit.
