# Sports Club & Academy Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sports Club & Academy Management |
| **Full Marketplace Title** | Sports Club & Academy Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sports Club and Academy Management Software for Coaching |
| **Slug / Product ID** | `sports-club-academy-management-dash-saas-add-on` (WP ID: `21675`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #214 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 13 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 April 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sports-club-academy-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sports-club-academy-management-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SportsClubAndAcademyManagement |
| **Captured Media Assets** | 16 Product Images · 29 Documentation Screenshots |
| **Documentation Depth** | 26 Sections · 3969 Words |

---

## 2. Core Add-On Function

The Sports Club & Academy Management Add-On enables athletic clubs, multi-sport arenas, and coaching academies to run member subscriptions, online facility/ground bookings, coaching sessions, tournaments/events, and sports gear inventory from one unified Dash SaaS workspace. A QR-enabled public booking website allows members and walk-in visitors to browse grounds, add paid facility extras, and purchase membership plans via Stripe, PayPal, or offline payment. Automated state propagation ensures that accepting a membership plan order immediately activates the member's status and calculates expiration dates, while paid ground bookings lock automatically against tampering.

### Primary Roles & Actors
- **Sports Club Administrator**
- **Head Coach / Athletic Trainer**
- **Facility & Ground Operations Coordinator**
- **Club Member / Athlete**
- **Guest Ground Renter / Visitor**

### Key Functional Capabilities
- Club Operations Dashboard with scannable QR code & Copy Link booking launcher, 4 KPI cards (Total Members, Active Bookings, Membership Plans, Upcoming Sessions), and an interactive monthly Training Sessions Calendar
- Complete Public Club Storefront & Facility Add-On Builder under System Setup managing Equipment Categories (Indoor/Outdoor), priced Add-On Facilities (rendered as selectable Step 1 booking cards), Brand, Hero Banner, Testimonials, About, Why Choose Us, Services, Contact, and Custom Pages
- Grounds & Clubs Venue Directory & Online/Admin Booking Engine storing Indoor/Outdoor types, Hour/Day booking prices, member capacity, maintenance dates, Google Map embeds, and auto-populating booking amounts/capacities/facilities when a ground is selected
- Color-Coded Membership Plans & Automated Plan Orders Lifecycle supporting Daily/Weekly/Monthly/Yearly plans, Stripe/PayPal/Offline payment tracking, and Accept/Reject approval that automatically activates Manage Members Plan Status and computes Expiration Date
- Coaches Directory, Activities/Events & Training Sessions Scheduler managing qualified coaches with availability hours, Internal/External events (Upcoming/Ongoing/Completed/Cancelled), and Individual/Group/Team coaching sessions plotted on the Dashboard calendar
- Sports Equipment Inventory Valuation tracking Indoor/Outdoor gear assigned to members with Condition states (New, Used, Needs Repair) alongside original Purchase Price vs. current Usable Cost

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Setup starts in System Setup by branding the public club website (Brand, Banner, Testimonials, About, Features, Services, Contact Info, Custom Pages) and defining operational masters for Equipment Categories (Indoor/Outdoor) and priced Add-On Facilities. Administrators then populate Grounds & Clubs (capacities, prices, maintenance schedules, facility tags), color-coded Membership Plans (Daily/Weekly/Monthly/Yearly), Coaches & Trainers (qualifications, specializations, shift hours), and Equipment Inventory. Revenue flows through two synchronized pipelines: athletes purchase or get assigned plans via Plan Orders (clicking Accept automatically switches their Manage Members status to Active and calculates Expiration Date), while visitors or staff reserve venues via the online booking flow (adding System Setup Facilities on Step 1) or Manage Bookings (auto-populating venue rate, capacity, and facilities, locking the row to read-only once Paid). Ongoing academy programming schedules Individual/Group/Team Training Sessions and Indoor/Outdoor Activities & Events visualized directly on the Dashboard Training Sessions Calendar.

```mermaid
flowchart TD
  A["Setup Club CMS, Facilities, Grounds, Plans & Coaches"] --> B{"Member or Visitor Action"}
  B -->|"Membership Plan"| C["Submit Plan Order (Stripe, PayPal or Offline)"]
  B -->|"Ground Booking"| D["Reserve Ground + Paid Facility Add-Ons"]
  C --> E["Admin Accepts Order -> Activate Member & Expiry"]
  D --> F["Settle Booking Payment & Lock Row Read-Only"]
  A --> G["Schedule Training Sessions & Club Events"]
  A --> H["Assign & Track Equipment Value and Condition"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Plan Order Acceptance & Member Activation Cascade | Club Admin clicks Accept on a Pending membership subscription in Plan Orders | Updates order status to Accepted, resolves plan Duration (Daily/Weekly/Monthly/Yearly), and computes exact subscription end date | Automatically switches the corresponding member's Plan Status in Manage Members to Active with the auto-calculated Expiration Date |
| Ground Booking Auto-Population & Paid Immutability | Admin selects a Ground in Manage Bookings (or visitor completes Step 1 with System Setup Facilities) and settles payment | Auto-populates Booking Amount, Member Capacity, and Ground Facilities (plus selected Add-On Facility fees), then marks Payment Status Paid | Displays Paid badge in Manage Bookings and hides Edit and Delete actions permanently to preserve financial integrity |
| Add-On Facility Storefront Propagation | Admin creates a new Facility in System Setup with Icon, Name, and Price per use | Registers add-on item into active storefront booking configuration | Immediately displays the facility as a selectable Add-On card with icon and price on frontend Booking Step 1, dynamically incrementing booking totals when checked |
| Training Session & Event Scheduling | Coordinator creates an Individual/Group/Team Training Session assigned to a Coach or an Indoor/Outdoor Activity/Event | Stores session schedule, Max Participants, venue, and status (Scheduled/Ongoing/Completed/Cancelled) | Renders the scheduled session on the Dashboard Training Sessions Calendar and updates Upcoming Sessions KPI |
| Equipment Depreciation & Condition Tracking | Admin assigns Indoor/Outdoor gear to a member with original Price, current Usable Cost, and Condition (New, Used, Needs Repair) | Persists equipment valuation delta and maintenance readiness condition linked to Equipment Category | Enables filtered inventory audits by Type, Category, and Condition to plan repair budgets and replacements |


### Documented State Transitions
- Status updates to Accepted and the corresponding member’s Plan Status in Manage Members changes to Active, with the Ex
- Status updates to Paid in the list, and no further edit or delete actions are available, ensuring the booking record i
- Status from the dropdown (Upcoming, Ongoing, Completed, or Cancelled)
- Status from the dropdown (Scheduled, Ongoing, Completed, or Cancelled)

---

## 5. Changelog & Version History

- **Published:** 09 April 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Sports Club & Academy Management Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Sports Club & Academy Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Hourly Time-Slot Conflict Prevention & Maintenance Blackout Enforcement**
   Grounds & Clubs capture Booking Date, Duration (Hour/Day), and a Maintenance Schedule date, yet Manage Bookings does not block overlapping time slots or warn when a ground is booked on its scheduled maintenance day. Add granular slot-grid conflict locking that automatically grays out booked hours, Training Sessions, Events, and maintenance blackouts on both frontend and admin calendars.

2. **[Workflow & Automation] Automated Membership Expiry Cron, Grace Period & Member-Only Discounts**
   Plan Orders auto-computes Expiration Date on acceptance, but lacks automated expiry transition and renewal billing. Add a nightly job that flips expired Active plans to Expired, sends 7-day renewal payment links, and automatically applies member-tier discounts when active members book Grounds or Training Sessions.

3. **[UX & UI] Participant Waitlists, QR Gate Check-In & Athlete Attendance Tracking**
   Activities/Events and Training Sessions define Max Participants without enforcing registration caps or tracking who actually attended. Add athlete self-enrollment with waitlist auto-promotion and QR membership pass check-in at club turnstiles and coaching sessions.

4. **[Security & Compliance] Digital Liability Waivers, Medical Clearances & Minor Guardian Consent**
   Athletic academies carry physical injury liability. Require signed electronic liability waivers and emergency contact/medical-clearance capture during Member registration and guest ground booking, blocking Training Session participation until waivers are on file.

5. **[Master HRMS Integration] Coach Shift Roster Synchronization, Certification Audits & Session Payroll**
   Integrate Coaches & Trainers (including their Start/End availability times, Qualifications, and Specializations) with Master HRMS employee profiles to enforce First-Aid/Coaching license expiry checks and automatically calculate per-session coaching commissions and shift payroll from Completed Training Sessions.
