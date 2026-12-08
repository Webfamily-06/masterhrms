# Art Showcase — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Art Showcase |
| **Full Marketplace Title** | Art Showcase – Dash SaaS Add-On |
| **SEO Positioning Headline** | Art Gallery Management Software for Exhibition Catalogues |
| **Slug / Product ID** | `art-showcase-dash-saas-add-on` (WP ID: `25277`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #280 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 August 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/art-showcase-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/art-showcase-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ArtShowcase |
| **Captured Media Assets** | 8 Product Images · 39 Documentation Screenshots |
| **Documentation Depth** | 27 Sections · 5309 Words |

---

## 2. Core Add-On Function

Combines a curated fine-art gallery website, searchable artist portfolio directory, exhibition planning and multi-tier ticket booking system, and artwork sales/inquiry administration in one platform. It equips gallery directors and curators with an interactive Exhibition Bookings Calendar, rich medium/type/specialization taxonomies, and integrated Stripe/PayPal artwork checkout.

### Primary Roles & Actors
- **Art Gallery Director / Owner**
- **Exhibition Curator**
- **Featured Artist (Portfolio Profile)**
- **Art Collector / Artwork Buyer**
- **Exhibition Visitor & Ticket Booker**

### Key Functional Capabilities
- Art Showcase Dashboard featuring Welcome Card with QR gallery access, four KPI cards (Total Revenue, Total Artworks, Total Artists, Total Exhibitions), and an interactive Exhibition Bookings Calendar switching across Month, Week, and Day views
- 14-section System Setup CMS governing Brand, Hero & multi-image Banner Slider, Art Work Mediums, Art Work Types, Artist Specializations, About/Innovations, Testimonials, Essential Information (Last Entry & Parking displayed on Booking page), Dual-Channel Contact Us (Main vs. Bookings numbers/emails), Footer scrolling Artwork Strip, 7-day Working Hours, Social Links, FAQ, and Custom Pages
- Rich Artist Portfolio Management (Manage Artists) capturing biography, experience, Specializations, Awards Count, dynamic Artistic Styles, star rating, and automatically linked Artworks and Exhibition histories
- Multi-image Artwork Catalog (Manage Art Works) linking Artist, Medium, Type, physical Dimensions, Price, Availability Status, and gallery filter facets alongside public Artwork Inquiry capture
- End-to-end Exhibition Planning (Manage Art Exhibitions) documenting Location, Upcoming/Live/Completed states, Featured flag, linked Artworks, full Curator profile (degree, designation, experience, photo), and four-tier ticket pricing (Adults, Children, Students/Seniors, Members)
- Exhibition Bookings tracking Visit Date, Group Size, and attendance states (Pending, Booked, Attended, Cancelled) plus Art Work Orders supporting online Stripe/PayPal or manual bank-linked purchases

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `System Setup` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Gallery admins configure visual storefront themes (including hero and footer artwork sliders, Essential Information for parking/last entry, working hours, and custom pages) alongside active Art Work Mediums, Art Work Types, and Specializations in System Setup. Curators onboard artist portfolios in Manage Artists, list multi-photo pieces with dimensions and prices in Manage Art Works, and schedule Upcoming or Live shows in Manage Art Exhibitions with curator credentials, associated artworks, and four ticket tiers. Visitors explore artworks and artist pages online, submitting questions to Art Work Inquiry, booking exhibition visits (tracked in Exhibition Bookings and mapped onto the dashboard calendar), or purchasing artworks via Stripe/PayPal into Art Work Orders.

```mermaid
flowchart TD
  A["System Setup: CMS, Mediums, Types, Specializations & Hours"] --> B["Build Artist Portfolios (Awards, Styles) & Multi-Image Artworks"]
  B --> C["Plan Art Exhibition (Curator, Linked Artworks, 4 Ticket Tiers)"]
  C --> D{"Visitor / Collector Action"}
  D -->|"Exhibition Visit"| E["Book Exhibition (Date, Group Size to Booked to Attended)"]
  D -->|"Collector Query"| F["Submit Artwork Inquiry to Gallery Follow-Up"]
  D -->|"Acquisition"| G["Create Art Work Order (Stripe/PayPal/Bank to Paid)"]
  E --> H["Monitor Month/Week/Day Calendar & Gallery Revenue Dashboard"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gallery Taxonomy Publication | Admin creates active Art Work Mediums, Art Work Types, and Artist Specializations | Registers active filter facets and binds them to catalog and artist forms | Active mediums and types populate Artworks Gallery filters while Specializations appear on Our Artists directory and artist headers |
| Essential Exhibition Info Propagation | Admin updates Last Entry Text, Parking details, Address, and 7-day Working Hours in System Setup | Saves gallery visitor logistics settings across shared website templates | Essential Information block automatically populates on the public Exhibition Booking page alongside footer and Contact Us hours |
| Exhibition Scheduling & Calendar Sync | Curator publishes an exhibition with Start/End Dates, linked Artworks, Curator profile, and four ticket tiers | Associates artworks to the show and schedules date span on the internal calendar | Exhibition publishes under Upcoming/Live showcase and renders interactively on the Dashboard Exhibition Bookings Calendar (Month/Week/Day) |
| Exhibition Visit Lifecycle | Visitor or staff submits an Exhibition Booking with Visit Date and Group Size and updates attendance status | Tracks booking progression across Pending, Booked, Attended, and Cancelled states | Attendance status updates in filterable Manage Exhibition Bookings table for show turnout reporting |
| Artwork Sale & Collector Inquiry | Collector clicks Inquire on an artwork page or completes an Art Work Order via Stripe/PayPal or manual entry | Logs collector inquiry bound to artwork ID or records Paid/Unpaid acquisition order with Bank Account/Payment Type | Inquiries populate Manage Art Work Inquiry while Paid orders increment Total Revenue on the Art Showcase Dashboard |


---

## 5. Changelog & Version History

- **Published:** 05 August 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Art Showcase Center Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Art Showcase Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Auto-Reserve/Lock Sold Originals, Limited-Edition Counters & COA PDFs**
   Automatically mark unique 1-of-1 artworks as `Sold` (preventing double sales) upon Paid Art Work Order—or decrement edition stock (`3/25`) for limited prints—and auto-generate a branded Certificate of Authenticity (COA) PDF with artist, medium, dimensions, and provenance number.

2. **[UX & UI] Timed-Entry Multi-Tier Ticket Cart & QR Front-Door Exhibition Check-In**
   Connect the four defined Exhibition ticket tiers (Adults, Children, Students/Seniors, Members) to a live mixed-tier ticket checkout with hourly capacity caps and email QR tickets that gallery staff scan at the entrance to transition Exhibition Bookings from Booked to Attended.

3. **[Architecture & API] Artist Consignment Commission Split & Fine-Art Crating/Shipping Insurance**
   Track consignment commission percentages per Artist so Paid Art Work Orders automatically split gallery revenue vs. artist payable liabilities in Core Account, and add white-glove crating, shipping insurance, and artwork loan-agreement tracking for touring exhibitions.

4. **[Security & Compliance] Collector KYC/AML Verification & Artwork Condition/Provenance Audit Chain**
   Enforce collector KYC checks on high-value fine-art sales (meeting art-market AML thresholds), retain immutable provenance/ownership transfer logs, and lock Paid Art Work Orders against hard deletion.

5. **[Master HRMS Integration] Curator, Docent & Gallery Opening-Night Event Staff Shift Sync**
   Connect exhibition curators, tour docents, art handlers, and reception staff to Master HRMS Employee profiles so exhibition calendars drive weekend docent schedules, opening-night overtime approvals, and gallery sales consultant commission payouts.
