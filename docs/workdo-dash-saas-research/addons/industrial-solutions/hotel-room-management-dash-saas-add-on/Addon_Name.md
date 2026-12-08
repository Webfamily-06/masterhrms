# Hotel Room Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Hotel Room Management |
| **Full Marketplace Title** | Hotel Room Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Hotel Room Booking Management Software for Hospitality |
| **Slug / Product ID** | `hotel-room-management-dash-saas-add-on` (WP ID: `3995`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #59 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 95 sales · 4.6/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 September 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/hotel-room-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/hotel-and-room-management-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Holidayz |
| **Captured Media Assets** | 8 Product Images · 34 Documentation Screenshots |
| **Documentation Depth** | 38 Sections · 4635 Words |

---

## 2. Core Add-On Function

The Hotel Room Management (Holidayz) add-on delivers an integrated hospitality PMS and direct-booking CMS for boutique hotels, resorts, and serviced accommodations. It combines backend room inventory, tax/coupon pricing engines, reservation calendars, and guest profiles with a customizable public booking storefront featuring real-time availability, destination showcases, blogs, and Stripe/PayPal checkout. This unifies front-desk reservation operations with direct commission-free online bookings and guest engagement.

### Primary Roles & Actors
- **Hotel Front-Desk Manager**
- **Hospitality Revenue & CMS Admin**
- **Hotel Guest / Customer**
- **Finance & Billing Clerk**

### Key Functional Capabilities
- Holidayz Dashboard displaying Total Bookings, Paid Bookings, Draft Bookings, Total Revenue KPIs, QR/booking share link, and Month/Week/Day interactive Booking Calendar
- Unlimited Room Types with adult/child occupancy caps, total room counts, Base/Final pricing, multi-tax selection (GST, Service Tax), icon-tagged Room Features, and categorized Facilities
- End-to-end Room Bookings supporting multi-room check-in/out selection, percentage discounts, optional facility add-ons, Cash/Stripe/PayPal payments, and Draft/Paid/Cancelled statuses
- Promotional Coupon engine (auto-generated codes, Percentage/Fixed discounts, usage limits, expiry states) and Hotel Customer profiles with ID/VAT details
- Full 10-section public booking website CMS (Brand, Banner, Featured, Popular Destinations, Choose Us, Testimonials, Travel Tips, Newsletter, Social Links, About Us) plus Blogs, Reviews, Contacts, and Newsletter inbox

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Inventory` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Hospitality admins first configure System Setup CMS sections (branding logos, banners, popular destinations, testimonials, team/about pages) alongside master data for Room Features (with icon picker), Facilities, and Tax rules. They publish Room Types with inventory counts, pricing, media galleries, and optional promotional Coupons, automatically surfacing them on the public Holidayz storefront. Guests or front-desk agents create Room Bookings by selecting check-in/check-out dates, room quantities, guest counts, and optional facilities; the system checks real-time availability, calculates rent, discounts, and taxes, and captures payment via Cash, Stripe, or PayPal. Post-stay workflows capture moderated guest Reviews, Contact inquiries, and Newsletter sign-ups directly into backend tables while updating revenue KPIs and the calendar.

```mermaid
flowchart TD
  A["Configure Brand CMS, Destinations & Features"] --> B["Publish Room Types, Inventory, Taxes & Coupons"]
  B --> C["Guest Searches Dates on Storefront or Front Desk Creates Booking"]
  C --> D["Check Availability, Apply Facilities, Coupons & Taxes"]
  D --> E["Process Payment (Cash, Stripe, or PayPal)"]
  E --> F["Confirm Reservation on Booking Calendar (Draft to Paid)"]
  F --> G["Capture Post-Stay Reviews, Contacts & Revenue Metrics"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Storefront CMS Publication | Admin updates Brand Settings, Banner, Popular Destinations, or Testimonials and clicks Save Changes | Stores media library asset URLs, text copy, and active/featured toggles into tenant website settings | Immediately reflects updated logos, rotating banners, destination cards, and team profiles across the public hotel booking website |
| Multi-Room Reservation Pricing | Front-desk staff or guest clicks Add Room on Room Bookings, chooses check-in/out dates, room type, guests, facilities, and coupon code | Validates room count availability across the date span, checks coupon status (Active/Expired/Used Up), computes nightly rent minus discount, adds selected facility charges and tax rates | Displays real-time itemized total cost, creates a clickable Booking Number in Draft or Paid status, and blocks room inventory on the Booking Calendar |
| Coupon Auto-Generation & Lifecycle | Marketing admin clicks Generate on Manage Coupons and configures Percentage or Fixed discount value and expiration | Creates a unique redemption code and tracks cumulative usage against configured thresholds | Lists the coupon with status badge (Active, Inactive, Used Up, Expired) and enables automatic discount validation during checkout |
| Public Lead & Review Capture | Website visitor submits a Contact inquiry, Newsletter email, or post-stay Room Review | Validates payload fields and persists the submission linked to customer/room identifiers in backend tables | Populates Manage Contacts, Manage Newsletters, and Manage Reviews (with star ratings and room filters) for staff follow-up and moderation |


### Documented State Transitions
- Status from the drop-down (Active, Inactive, Used Up, Expired) and Type from the drop-down (percentage, or fixed
- Status from the dropdown (Draft, Paid, Cancelled), and choose Payment Method from the dropdown (Cash, Stripe, Pa
- Status from the dropdown (Active, Inactive), choose Featured from the dropdown (features, no features), and sele

---

## 5. Changelog & Version History

- **Published:** 29 September 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Hotel Room Management Add-on : Hotel Room Management Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Hotel Room Management Add-on : Hotel Room Management Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Hotel&Room Management Updated |
| `v2.8` | October 6th 2023 | Added | Add-on : Hotel & Room Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Physical Room-Number Assignment, Check-In/Out & Housekeeping Board**
   Extend Room Type count inventory to individual physical room numbers (e.g., 101, 102) with Checked-In, Checked-Out, Dirty, Inspected, and Out-of-Order housekeeping states triggered automatically upon checkout.

2. **[Architecture & API] OTA Channel Manager Sync (iCal / Booking.com / Airbnb) & Dynamic Seasonal Rates**
   Add bidirectional iCal/OTA API synchronization to eliminate cross-channel overbookings, plus date-range seasonal/weekend rate plans instead of static single Base/Final prices.

3. **[Security & Compliance] Guest ID / Passport Vault Encryption & PCI-Compliant Payment Pre-Auth**
   Encrypt stored guest Identification Numbers and VAT data with retention policies, and support Stripe/PayPal deposit pre-authorization holds for incidental charges.

4. **[Master HRMS Integration] Housekeeping & Front-Desk Shift Rostering Linked to Occupancy Forecast**
   Feed daily check-in, check-out, and occupancy forecasts into Master HRMS shift scheduling so hotel managers auto-size housekeeping, concierge, and night-audit staff rosters.
