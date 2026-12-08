# Yoga Classes — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Yoga Classes |
| **Full Marketplace Title** | Yoga Classes – Dash SaaS Add-On |
| **SEO Positioning Headline** | Yoga Class Management Software for Studio Scheduling |
| **Slug / Product ID** | `yoga-classes-dash-saas-add-on` (WP ID: `25611`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #238 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 August 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/yoga-classes-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/yoga-classes-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=YogaClasses |
| **Captured Media Assets** | 8 Product Images · 58 Documentation Screenshots |
| **Documentation Depth** | 40 Sections · 5970 Words |

---

## 2. Core Add-On Function

Provides a self-hosted online yoga academy and digital course storefront combining a rich multi-section studio CMS, structured multi-chapter LMS authoring, dual Member and Instructor portals, e-commerce checkout, and completion certificates. It enables yoga studios and wellness educators to monetize recorded video and resource courses, moderate learner reviews, and track enrollment revenue centrally.

### Primary Roles & Actors
- **Yoga Studio Owner / Academy Admin**
- **Yoga Instructor / Course Author**
- **Yoga Member / Enrolled Student**
- **Prospective Visitor / Newsletter Subscriber**

### Key Functional Capabilities
- Yoga Classes Dashboard featuring QR code & Copy Link storefront sharing, four core KPI cards (Courses, Blogs, Members, Instructors), day-by-day Enrollment Trends line chart, and Top Courses revenue/rating leaderboard
- 15-section Theme Setup CMS controlling Brand, Hero Banner, Contact Us with map iframe, About Us & Team, Testimonials, Featured Yoga Tips, Yoga Styles showcase, Yoga Bliss highlights, Social/Quick Links, Community signup, FAQs, Instructor Philosophy, Course Benefits, and Custom Pages
- Multi-chapter Course Authoring supporting video URLs, uploaded files, iFrames, and text lessons with regular vs. discounted pricing, duration, level, access windows (Lifetime, 3/6/12 Months), and Approval status
- Interactive Course Detail frontend with four tabs (Overview, expandable Curriculum with live completion progress bar, Instructor bio, and moderated Member Reviews)
- Dual-role Member & Instructor portals offering member wishlists, shopping cart, Stripe/PayPal checkout, automatic receipts, progress tracking, and completion certificate generation alongside instructor blog publishing
- Centralized Order management, Newsletter Subscriber capture, and backend Review Moderation to prevent spam and verify course ratings

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Administrators configure the public yoga website via Theme Setup and define active Categories (levels) and Yoga Styles under System Setup. Admins onboard instructors under Manage Instructors and build (or approve instructor-created) multi-chapter courses under Manage Courses with pricing, access duration, curriculum sections, and media assets. Visitors discover courses through the QR link or style/level filters, add courses to wishlist/cart, and complete checkout via Stripe or PayPal. Orders and receipts record automatically, enrolled members consume lessons with progress bar tracking to earn completion certificates, and submitted reviews pass through backend moderation before appearing publicly.

```mermaid
flowchart TD
  A["Theme Setup & System Setup: Styles & Categories"] --> B["Onboard Yoga Instructors & Member Portals"]
  B --> C["Author Multi-Chapter Course, Pricing & Access Window"]
  C --> D["Admin Approves & Publishes Course to Storefront"]
  D --> E["Member Filters Courses, Adds to Cart & Pays (Stripe/PayPal)"]
  E --> F["Track Curriculum Progress & Issue Completion Certificate"]
  F --> G["Member Submits Review to Admin Moderates & Publishes"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Storefront Configuration | Admin activates new Categories or Yoga Styles and saves Theme Setup blocks | Persists CMS JSON/records and enables active catalog filter facets | Active categories and yoga styles immediately appear as filter options on the All Courses page alongside updated homepage sections |
| Course Publishing & Approval | Admin or instructor saves a course with lessons, pricing, access time, and toggles Status/Approval | Validates curriculum hierarchy, discount price delta, and approval flags | Approved Active course publishes to the storefront catalog with Overview, Curriculum, Instructor, and Reviews tabs |
| Course Enrollment Checkout | Member purchases courses from cart using Stripe or PayPal | Processes gateway payment, creates Order Number record, computes expiry from Access Time, and unlocks course chapters | Generates instant order receipt, records transaction in Orders table, and increments Enrollment Trends chart and Top Courses revenue |
| Learning Progress & Certification | Enrolled member completes video/text/file lessons in the Curriculum tab | Calculates lesson completion percentage against total lessons and checks 100% completion threshold | Progress bar advances in real time and unlocks downloadable completion certificate upon finishing all lessons |
| Review Moderation | Member submits a star rating and comment on a course detail page; Admin moderates in Review Management | Queues review for approval/deletion and recalculates aggregate course star rating upon approval | Approved reviews publish on the Course Detail Reviews tab and update Top Courses average rating |


---

## 5. Changelog & Version History

- **Published:** 27 August 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Yoga Classes Updated |
| `v6.7` | August 27th 2025 | Added | Add-on : Yoga Classes Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Live Studio Timetable, Mat Capacity & Hybrid Zoom Scheduling**
   Close the functional gap between 'Studio Scheduling' positioning and the current recorded-LMS implementation by adding recurring in-studio class schedules, room/mat capacity waitlists, attendance check-in QR codes, and Zoom/Google Meet links for live classes.

2. **[Master HRMS Integration] Instructor Class Compensation & Revenue-Share Payroll Rules**
   Link Manage Instructors to Master HRMS Employee/Contractor profiles to automate per-class stipends, enrollment royalty percentages, and substitute-teacher pay directly into payroll runs.

3. **[Architecture & API] Recurring Membership Subscriptions & Protected HLS Video Streaming**
   Add recurring monthly/quarterly all-access studio memberships (Stripe/PayPal Subscriptions with automatic dunning) and signed HLS/DRM video streaming so paid yoga videos cannot be shared via raw public URLs.

4. **[UX & UI] Guided Multi-Step Course Builder & Visual CMS Live Preview**
   Replace the 15-tab flat Theme Setup form and single-page course modal with a split-screen live storefront preview and drag-and-drop curriculum chapter/lesson reorderer.

5. **[Security & Compliance] Digital Health Liability Waiver & PAR-Q Intake Screening**
   Require new yoga members to acknowledge physical health questionnaires (PAR-Q) and liability waivers during signup/first enrollment with timestamped consent audit records.
