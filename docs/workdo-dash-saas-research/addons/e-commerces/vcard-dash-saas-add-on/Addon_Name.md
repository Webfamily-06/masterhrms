# vCard — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | vCard |
| **Full Marketplace Title** | vCard – Dash SaaS Add-On |
| **SEO Positioning Headline** | Digital Business Card Software for Contact Sharing |
| **Slug / Product ID** | `vcard-dash-saas-add-on` (WP ID: `3671`) |
| **Primary Category** | e-Commerces (`e-commerces`) |
| **All Categories** | e-Commerces |
| **Catalog Popularity Rank** | #44 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 119 sales · 4.7/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/vcard-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/vcard-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VCard |
| **Captured Media Assets** | 9 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1191 Words |

---

## 2. Core Add-On Function

The vCard Add-On equips WorkDo Dash SaaS organizations and professionals with a branded digital business card builder, scannable QR networking platform, and built-in lead/appointment capture portal. With 30+ responsive themes, drag-and-drop modular sections, custom URL slugs, password protection, and native appointment/contact pipelines, it converts offline and online networking interactions directly into trackable CRM leads and scheduled meetings.

### Primary Roles & Actors
- **Sales Executive / Business Development Rep**
- **Brand & Marketing Manager**
- **Small Business Owner / Consultant**
- **HR & Talent Acquisition Recruiter**
- **External Prospect / Card Visitor**

### Key Functional Capabilities
- vCard Dashboard featuring an instant Scan to View QR code widget, Copy Link button, 4 live engagement KPIs (Total Business Cards, Total Views, Total Contacts, Total Appointments), and a 5-row Recent Business Cards table
- Drag-and-drop Card Builder supporting 30+ responsive Business Type themes, Favicon/Profile uploads, custom URL Slugs, and individually toggleable/reorderable sections (Header, About, Services, Business Hours, YouTube, Videos, Social Links, Products, Contact, Contact Form)
- Business Management console supporting card search/type filtering, Copy Link, Enable Password protection for private cards, Duplicate, Edit, Delete, and direct drill-ins to card Appointments and Contacts
- Built-in Appointment Management capturing public visitor bookings alongside manual admin entries across four structured statuses (Scheduled, Confirmed, Cancelled, No Show)
- Built-in Contact & Lead Management capturing card inquiries with inline reply capability, export support, and a four-stage qualification status pipeline (New, Qualified, Converted, Contacted)

### Cross-Module Ecosystem Touchpoints
`Appointment` · `Lead`

---

## 3. High-Level Add-On Flow

Users start on Create Business by choosing a Business Type and one of 30+ themes, entering a Business Name, uploading a Favicon, and defining a custom Business Slug appended to the fixed URL Prefix. Inside the Card Sections builder, they fill Header details (Full Name, Title, Tagline, Profile Image), toggle on desired blocks (About, Services, Business Hours, Videos, Products, Social Links, Contact Form), drag-and-drop to reorder sections, and preview live before publishing (optionally enabling Password Protection from Business Management). Each published card generates a scannable QR code and Copy Link URL on the vCard Dashboard. When prospects scan or open the card, views increment automatically; visitors can submit Contact inquiries or book Appointments straight from the card, automatically populating Manage Contacts (New -> Contacted -> Qualified -> Converted) and Manage Appointments (Scheduled -> Confirmed/Cancelled/No Show) for replies, follow-up, and export.

```mermaid
flowchart TD
  A["Select Theme from 30+ Templates and Custom URL Slug"] --> B["Configure Toggleable Sections and Optional Password Lock"]
  B --> C["Share Custom URL or Scan to View QR Code"]
  C --> D["Track Live Views on vCard Dashboard"]
  D --> E{"Visitor Interaction"}
  E -->|"Submit Inquiry"| F["Auto-Log Contact New, Contacted, Qualified, Converted"]
  E -->|"Book Slot"| G["Auto-Log Appointment Scheduled, Confirmed, or No Show"]
  F --> H["Reply Directly or Export Contacts and Appointments"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Card Slug & Live Preview Configuration | User configures Business Slug, toggles sections, and drags section cards in Create Business | Validates slug uniqueness against immutable URL Prefix and persists ordered section schema | Displays full live URL preview and updates real-time rendered card layout |
| Security & Sharing Controls | Owner clicks Enable Password, Copy Link, or Duplicate in Business Management | Applies access-code middleware on public card route, copies public URL, or deep-clones card layout/sections | Protects private cards behind a visitor password prompt or creates an editable duplicate card instantly |
| Public Visitor Lead & Booking Capture | External visitor scans QR code, views card, submits Contact form, or books an Appointment | Increments Views counter and writes a New contact or Scheduled appointment tied to that Business ID | Updates vCard Dashboard KPI cards (Total Views, Contacts, Appointments) and lists records in Manage Contacts / Manage Appointments |
| Status Pipeline & Filter Updates | Card owner filters by Business/Status or updates Appointment (Confirmed/Cancelled/No Show) or Contact (Qualified/Converted/Contacted) status | Persists status transitions and dispatches direct replies to customers from the management UI | Updates status pills across list tables and prepares clean segmented datasets for export |


### Documented State Transitions
- status from the “Filter by status” dropdown, then click “Apply”
- Status from the dropdown (Scheduled, Confirmed, Cancelled, or No show)
- status from the “Filter by status” dropdown, then click “Apply”
- Status from the dropdown (New, Qualified, Converted, or Contacted)

---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in vCard Add-on : vCard Updated |
| `v5.8` | January 28th 2025 | Updated | Add-on : vCard Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : vCard Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : vCard Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Native One-Click Push From vCard Contacts to WorkDo CRM Leads & Google/Apple Wallet**
   Replace manual CSV export for external CRM use by adding automatic webhook/event push turning Qualified vCard Contacts directly into WorkDo CRM Leads and Appointments into Calendar events, plus native `.vcf` download and Apple/Google Wallet NFC pass export.

2. **[Workflow & Automation] Real-Time Calendar Availability Blocking for vCard Appointments**
   Connect vCard Business Hours and Appointment booking slots to the card owner's live Google/Outlook calendar so visitors cannot double-book busy time slots, accompanied by automated ICS invite emails and SMS reminders.

3. **[UX & UI] Per-Link Click Attribution, Scan Geolocation, and Corporate Brand Lock**
   Track individual button click-through rates (WhatsApp, LinkedIn, Save Contact, Book Call) rather than only raw Total Views, and let marketing admins lock corporate themes, logos, and color palettes across all employee cards.

4. **[Security & Compliance] Brute-Force Throttling on Password-Protected Cards and Lead Form CAPTCHA**
   Protect private password-gated vCards with rate limiting and add invisible anti-bot verification on public Contact/Appointment forms to prevent spam flooding.

5. **[Master HRMS Integration] Auto-Provisioned Employee Digital Business Cards Synced with HR Directory**
   Automatically generate branded vCards when Master HRMS onboards a new employee (syncing Name, Designation, Department, Work Phone, and Email), update titles on promotion, and automatically deactivate or redirect cards to a team alias upon employee offboarding.
