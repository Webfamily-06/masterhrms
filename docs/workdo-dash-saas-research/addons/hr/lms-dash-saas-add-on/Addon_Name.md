# LMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | LMS |
| **Full Marketplace Title** | LMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Learning Management System Software for Course Training |
| **Slug / Product ID** | `lms-dash-saas-add-on` (WP ID: `3913`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #43 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 123 sales · 5/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/lms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/lms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LMS |
| **Captured Media Assets** | 10 Product Images · 36 Documentation Screenshots |
| **Documentation Depth** | 33 Sections · 3575 Words |

---

## 2. Core Add-On Function

LMS is a full-featured Learning Management System and public e-learning storefront that enables organizations, training providers, or internal academies to author multimedia courses, customize a multi-page branded website, sell or distribute course enrollments, monitor chapter-by-chapter student progress, and automatically issue verifiable PDF certificates. Unlike the internal HRM Training add-on, LMS operates as a complete B2C/B2B educational commerce and delivery portal with student accounts, cart/checkout workflows, coupons, and analytics.

### Primary Roles & Actors
- **LMS / Academy Administrator**
- **Course Instructor / Content Author**
- **Enrolled Student / Learner**
- **Prospective Visitor / Buyer**
- **Finance / Order Manager**

### Key Functional Capabilities
- Executive LMS Dashboard with customizable Welcome Card, instant storefront Copy Link and QR Code generation, 7-day Enrollment Trends chart, real-time KPIs (courses, students, orders), and Today's Activity feed.
- Comprehensive 15-section Theme Setup & Frontend CMS covering Brand/Logo, Colors & Typography, Homepage blocks (Hero, drag-and-drop Stats, Featured Courses, Offer Banner, Categories, Testimonials slider, Newsletter), About, Blog (with social sharing toggles), Course Listing/Detail toggles, Auth pages, Contact/FAQ/Privacy, and E-commerce Cart/Checkout/Wishlist settings.
- Hierarchical Course Authoring supporting parent-child Categories, free vs. paid pricing, Headers and Chapters with video streaming, text lessons, downloadable practice files, FAQs, and student reviews.
- Student Directory & Self-Service Portal with integrated video course player, chapter completion checkboxes, personal progress bars, and automatic PDF certificate generation with verification codes upon 100% completion.
- Dual Order Management capturing both automated public Website Orders (multi-payment gateway, coupons, invoicing) and manually created backend Course Orders with repeatable course line items.

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `WhatsApp` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators start in Theme Setup to configure branding, color/typography palettes, homepage sections, course catalog display toggles, authentication flows, legal/FAQ pages, and e-commerce cart/checkout rules. Next, they define course categories and build structured Courses composed of headers, video/text chapters, practice files, and pricing. Prospective learners discover courses via the shared storefront URL or QR code, browse course syllabi and reviews, apply coupons in the Cart, and complete payment via Website Orders—or admins enroll learners directly through Manage Students and manual Manage Orders. Enrolled students log into the Student Portal to stream lessons and mark chapters complete; reaching 100% progress automatically unlocks a downloadable PDF certificate with a verification code while dashboard enrollment trends and revenue stats update.

```mermaid
flowchart TD
  A["Configure 15-Section Theme Setup, Branding & Checkout Settings"] --> B["Author Courses with Categories, Headers, Chapters & Media"]
  B --> C["Share Storefront Link / QR Code to Publish Catalog"]
  C --> D{"Enrollment Path"}
  D -->|"Self-Service"| E["Student Browses Catalog, Applies Coupon & Completes Website Order"]
  D -->|"Admin Assigned"| F["Admin Registers Student & Creates Manual Course Order"]
  E --> G["Student Streams Chapters & Tracks Progress in Portal"]
  F --> G
  G --> H["Reach 100% Completion & Issue Verifiable PDF Certificate"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Theme & Storefront Configuration | Admin updates Brand Settings, Color/Typography, Homepage Hero/Stats/Featured toggles, or Checkout settings and clicks Save Changes. | Persists JSON/relational CMS configuration and regenerates dynamic storefront stylesheet variables and section visibility flags. | Public LMS frontend immediately reflects updated branding, homepage layout blocks, course card metadata toggles, and auth/checkout page options. |
| Course Publishing & Catalog Indexing | Admin creates a Course with category, pricing (free or paid), thumbnail, headers, chapters, and practice attachments. | Validates category hierarchy, stores multimedia references, computes duration/chapter counts, and indexes course under featured/category queries. | Course appears in Manage Courses table (Thumbnail, Title, Category, Enrolled Students, Price, Status) and renders live in the public visual catalog. |
| Order Processing & Student Enrollment | Visitor completes checkout on the LMS storefront or admin submits a manual order with repeatable Course Items. | Validates coupon discounts and payment gateway status, generates an Order Number and invoice record, and grants student-course access entitlements. | Order logs into Website Orders or Manage Orders (Order Number, Date, Student, Total Amount, Payment Status/Method), increments dashboard KPIs/7-day trend chart, and unlocks the course in the Student Portal. |
| Lesson Progress Tracking | Student plays a chapter video/lesson inside the integrated course player and marks the chapter complete. | Persists chapter completion state per student-course enrollment and recalculates aggregate completion percentage. | Student dashboard progress bar advances in real time and admin Student View reflects updated chapter-by-chapter completion metrics. |
| Automatic Certificate Issuance | Student completes the final required chapter reaching 100% course completion. | Generates a unique certificate verification code, renders student name, course title, and completion date onto the PDF certificate template. | Downloadable PDF certificate unlocks immediately in the Student Portal and attaches to the student's achievement record in Manage Students. |


---

## 5. Changelog & Version History

- **Published:** 26 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in LMS Add-on : LMS Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in LMS Add-on : LMS Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : LMS Updated |
| `v5.8` | January 28th 2025 | Updated | Add-on : LMS Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : LMS Updated |
| `v2.7` | September 22nd 2023 | Added | Add-on : LMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] SCORM/xAPI/LTI Support & Adaptive HLS Video Streaming**
   Add SCORM 1.2/2004 and xAPI (Tin Can) package ingestion alongside signed adaptive bitrate video streaming (HLS/DASH via CDN) so enterprise customers can import third-party compliance courses and prevent raw MP4 URL piracy.

2. **[Workflow & Automation] Mandatory Quiz Gates, Drip Schedules & Learning Paths**
   Support prerequisite chaining across courses (Learning Paths), time-dripped chapter unlocking, and graded end-of-module quizzes with minimum pass thresholds required before certificate issuance rather than self-checked completion alone.

3. **[UX & UI] Live WYSIWYG Storefront Preview & Drag-and-Drop Curriculum Builder**
   Replace the 15 separate form-based Theme Setup panels with a split-screen live preview customizer, and add a drag-and-drop syllabus builder for reordering headers, chapters, quizzes, and attachments inline.

4. **[Security & Compliance] Public Certificate Verification Endpoint & Watermarked Content Protection**
   Expose a public QR-scannable certificate verification URL to validate credential authenticity against tampering, enforce role-scoped private internal academies (disabling public checkout), and log video watch-time integrity for regulatory CEUs.

5. **[Master HRMS Integration] SSO Employee-to-Learner Sync & Role-Based Mandatory Onboarding Curricula**
   Eliminate duplicate 'Student' vs 'Employee' identities by auto-provisioning Master HRMS employees via SSO, auto-enrolling new hires and department transfers into role-specific mandatory courses, and feeding completed LMS certifications straight into employee skill profiles and appraisal readiness.
