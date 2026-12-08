# Hair & Care Studio — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Hair & Care Studio |
| **Full Marketplace Title** | Hair & Care Studio – Dash SaaS Add-On |
| **SEO Positioning Headline** | Hair Salon Management Software for Stylist Scheduling |
| **Slug / Product ID** | `hair-and-care-studio-dash-saas-add-on` (WP ID: `25032`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #248 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 9 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 July 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/hair-and-care-studio-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/hair-and-care-studio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HairAndCareStudio |
| **Captured Media Assets** | 13 Product Images · 28 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 3374 Words |

---

## 2. Core Add-On Function

Combines a branded salon marketing website and real-time online booking portal with tiered stylist management, promotional offer targeting, appointment dispatch, and payment clearing. It differentiates pricing dynamically between Junior and Senior stylists, automatically applies eligible service discounts during checkout, and provides dedicated dashboards for both studio owners and assigned stylists.

### Primary Roles & Actors
- **Salon Owner / Studio Manager**
- **Senior / Junior Hair Stylist (Staff)**
- **Salon Client / Online Booker**
- **Front-Desk Receptionist & Cashier**

### Key Functional Capabilities
- Dual dashboards: Hair Care Studio Dashboard (QR booking code, 4 KPIs, 7-day Revenue Trend line chart) and Staff Dashboard (personal Pending/Confirmed/Completed counts, 7-day Appointments Created trend, Recent Appointments feed)
- 10-section System Setup CMS covering Brand/Welcome Card, Inner-page Common Banner, Salon Gallery, Contact Map, About/Our Values, Social Links, 7-day Working Hours (Is Open toggles + hours), Testimonials, Hair Care Categories, and Custom Pages
- Tiered Service Catalog defining Senior Charge and Junior Charge per service alongside category tags, imagery, and enter-to-tag feature highlights
- Stylist Profile management linked to unassigned Core Users capturing Experience Years, Specialization, and Junior/Senior level displayed publicly to guide client selection
- Targeted Promotional Offers applying percentage discounts across Date Ranges scoped specifically to Junior Charges, Senior Charges, or Both Charges
- Unified Appointment & Payment flow with auto-calculated tiered charges, instant Stripe/PayPal frontend checkout, and backend Mark as Cleared sync updating both payment and appointment payment statuses

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Workflow` · `Stripe` · `PayPal` · `Appointment`

---

## 3. High-Level Add-On Flow

Salon managers configure website branding, working hours (Monday through Sunday), gallery photos, categories, and custom pages under System Setup. They onboard stylists from Core Users as Junior or Senior levels in Manage Stylists, publish services with distinct Senior/Junior pricing in Manage Services, and launch date-bound percentage promotions in Manage Offers. Clients scan the studio QR code or visit the site, select a service, preferred stylist tier (auto-calculating charges and active tier offers), date/time, and pay via Stripe or PayPal. Admins assign specific stylists in Manage Appointments, clear offline/pending transactions in Manage Payments (automatically syncing appointment status), while stylists track their upcoming schedule from the Staff Dashboard.

```mermaid
flowchart TD
  A["System Setup: Branding, Working Hours & Hair Care Categories"] --> B["Configure Tiered Services (Senior/Junior) & Stylists"]
  B --> C["Launch Targeted Offers (Junior/Senior/Both Discounts)"]
  C --> D["Client Books Online via QR/Web & Pays (Stripe/PayPal)"]
  D --> E["System Auto-Calculates Tier Price & Creates Appointment"]
  E --> F["Admin Assigns Stylist to Appears on Staff Dashboard"]
  F --> G["Complete Session & Mark Payment Cleared to Syncs Revenue"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Tiered Service & Offer Calculation | Client or admin selects a Service and Stylist Type (Junior or Senior) during booking creation | Looks up corresponding Junior Charge or Senior Charge and checks active Offers applicable to that service and tier within the booking date | Charges field auto-calculates the net payable amount immediately prior to booking submission or Stripe/PayPal checkout |
| Stylist Provisioning | Admin creates a Stylist linked to an unassigned Core User with Level (Junior/Senior) and Specialization | Binds user account to salon staff profile and excludes user from duplicate stylist assignment | Stylist appears on homepage/About showcase, becomes assignable in Manage Appointments, and unlocks personal Staff Dashboard |
| Online Booking & Gateway Payment | Client submits online booking form and completes Stripe or PayPal payment | Validates gateway confirmation, creates Appointment record, and logs Transaction ID in Manage Payments | Booking appears in Manage Appointments, increments 7-day Revenue Trend chart, and queues for stylist assignment |
| Payment Clearing Synchronization | Admin clicks Mark as Cleared on a Pending transaction in Manage Payments | Transitions payment status from Pending to Cleared and propagates update to the foreign-keyed Appointment record | Both Manage Payments and Manage Appointments immediately reflect Cleared payment status |
| Storefront Content & Inquiry Capture | Admin updates Working Hours or publishes a Hair Care Blog, or visitor submits Contact Us form | Refreshes footer/contact availability display or persists visitor inquiry payload | Live website updates instantly and client inquiries populate Manage Contacts for front-desk follow-up |


### Documented State Transitions
- status from Pending to Cleared in the payments list, reflects the same updated payment status for the related ap

---

## 5. Changelog & Version History

- **Published:** 28 July 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Hair & Care Studio Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Hair & Care Studio Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Chair/Stylist Time-Slot Conflict Prevention & Service Duration Blocking**
   Add service duration minutes to Manage Services and validate Preferred Date/Time against Working Hours and existing Stylist assignments so clients can only book genuinely open chair slots without double-booking stylists.

2. **[Master HRMS Integration] Stylist Tiered Commission Splits, Tips & Shift Roster Payroll Sync**
   Link Junior and Senior stylists to Master HRMS Employees so completed Cleared appointments automatically compute tiered service commissions, retail upsell bonuses, and shift attendance directly into payroll.

3. **[UX & UI] Client Beauty Profile, Hair Color Formulas & Allergy/Patch-Test History**
   Introduce repeat customer profiles capturing past services, dye mixing formulas, scalp sensitivities, and before/after reference photos accessible directly from the Staff Dashboard prior to each appointment.

4. **[Architecture & API] Automated SMS/WhatsApp Reminders & Salon Back-Bar/Retail POS Sync**
   Integrate transactional SMS/WhatsApp reminders (24h/2h before booking) to reduce no-shows, and connect chemical consumables and retail shampoo sales to Core Inventory & POS.

5. **[Security & Compliance] Audit-Safe Payment Adjustments & Cancellation Deposit Policies**
   Replace hard Delete actions on Manage Payments with refund/void credit records linked to Stripe/PayPal APIs, and enforce configurable cancellation cutoff windows with partial deposit retention.
