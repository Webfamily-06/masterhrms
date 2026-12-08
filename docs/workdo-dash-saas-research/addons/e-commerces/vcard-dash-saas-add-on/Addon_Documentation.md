# vCard — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/vcard-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | vCard – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, customize, and share digital business cards in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/vcard-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VCard |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1191 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Appointment, Lead |
| **Detected UI Actions** | View, Search, Edit, Delete, Create, Filter |

---

## 2. End-to-End Functional Flow Explanation

Users start on Create Business by choosing a Business Type and one of 30+ themes, entering a Business Name, uploading a Favicon, and defining a custom Business Slug appended to the fixed URL Prefix. Inside the Card Sections builder, they fill Header details (Full Name, Title, Tagline, Profile Image), toggle on desired blocks (About, Services, Business Hours, Videos, Products, Social Links, Contact Form), drag-and-drop to reorder sections, and preview live before publishing (optionally enabling Password Protection from Business Management). Each published card generates a scannable QR code and Copy Link URL on the vCard Dashboard. When prospects scan or open the card, views increment automatically; visitors can submit Contact inquiries or book Appointments straight from the card, automatically populating Manage Contacts (New -> Contacted -> Qualified -> Converted) and Manage Appointments (Scheduled -> Confirmed/Cancelled/No Show) for replies, follow-up, and export.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Card Slug & Live Preview Configuration | User configures Business Slug, toggles sections, and drags section cards in Create Business | Validates slug uniqueness against immutable URL Prefix and persists ordered section schema | Displays full live URL preview and updates real-time rendered card layout |
| Security & Sharing Controls | Owner clicks Enable Password, Copy Link, or Duplicate in Business Management | Applies access-code middleware on public card route, copies public URL, or deep-clones card layout/sections | Protects private cards behind a visitor password prompt or creates an editable duplicate card instantly |
| Public Visitor Lead & Booking Capture | External visitor scans QR code, views card, submits Contact form, or books an Appointment | Increments Views counter and writes a New contact or Scheduled appointment tied to that Business ID | Updates vCard Dashboard KPI cards (Total Views, Contacts, Appointments) and lists records in Manage Contacts / Manage Appointments |
| Status Pipeline & Filter Updates | Card owner filters by Business/Status or updates Appointment (Confirmed/Cancelled/No Show) or Contact (Qualified/Converted/Contacted) status | Persists status transitions and dispatches direct replies to customers from the management UI | Updates status pills across list tables and prepares clean segmented datasets for export |


### Documented Data Table Schemas
- **Columns:** Business Name, Type, Slug, Views, Created, and Status
- **Columns:** Name, Business Type, Domain Type, Views, and Actions
- **Columns:** Date & Time, Business, Name, Email, Phone, Status, and Actions
- **Columns:** Business, Name, Email, Phone, Message, Status, and Actions


### Documented Lifecycle & Status Transitions
- status from the “Filter by status” dropdown, then click “Apply”
- Status from the dropdown (Scheduled, Confirmed, Cancelled, or No show)
- status from the “Filter by status” dropdown, then click “Apply”
- Status from the dropdown (New, Qualified, Converted, or Contacted)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The VCard Add-On transforms your website into a digital business card platform where you can create professional, shareable business cards with QR codes and custom links. Perfect for networking, lead generation, and building your professional presence, this Add-On offers 30+ industry-specific templates, mobile-responsive design, and Progressive Web App (PWA) support. Each card includes contact forms, appointment booking, service listings, galleries, and analytics tracking. Visitors can save your contact information, book appointments, or install your card as a mobile app for offline access.

### How to Install the Add-On?

To Set Up the vCard Add-On, you can follow this link: Setup Add-On.

### How to Use the vCard Add-On?


#### vCard Dashboard

- The dashboard is your main control center that provides a quick overview of your digital business card system’s performance and current status.
- This section includes a QR code with the text ‘Scan to View,’ allowing users to quickly access the selected business card. The ‘Copy Link’ button copies the link of the selected business.
- Below this, you’ll find cards displaying important statistics, including Total Business Cards, Total Views, Total Contacts, and Total Appointments. Each statistic is displayed with its corresponding icon for easy identification.
- The dashboard also includes a Recent Business Cards table that shows your five most recent business cards with columns for Business Name, Type, Slug, Views, Created, and Status. This table provides quick access to your latest business card entries with all their essential details.
- At the bottom left, you’ll find a Recent Activities section showing recent actions in chronological order. Each activity displays the type of activity (new appointment or new contact), customer name, business name, message or note, and date for quick reference.
- On the bottom right, there’s an Appointments & Contacts Trend chart that shows data over time, giving you a visual representation of your appointments and contacts activity. The graph displays the count, tracking changes last 7 days.

- **UI Screenshot:** `vcard-dash1.webp` — vcard ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash1.webp))

#### Business Management

- To search for a specific business, enter your search term in the search field and click the “Search” button. To filter businesses by type, select the desired Business Type from the dropdown menu and click “Apply”. Click “Clear” to remove the filter. You can switch between list view and grid view using the view toggle buttons.
- The list page displays all businesses in a table with columns for Name, Business Type, Domain Type, Views, and Actions. You can use the Search field for easy management.
- Actions include Copy Link, Appointments, Contacts, Enable Password, Duplicate, Edit, and Delete for each business entry. Clicking the Copy Link button copies the business link to the clipboard. Clicking the Appointments button opens the Appointments Calendar page for that business.
- Clicking the Contacts button opens the Manage Contacts page. Clicking the Duplicate button creates a duplicate copy of the current business. Clicking the Enable Password button enables password protection for the business. Clicking the Edit button opens the edit page to modify business details. Clicking the Delete button removes the business from the system.

- To create a new business, click the “+” button in the top right corner.

- **UI Screenshot:** `vcard-dash2.webp` — vcard ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash2.webp))

#### Create Business

- To create a new business, select the Business Type from the dropdown menu. The system offers 30+ themes to choose from. Enter the Business Name. Click “Browse” to upload a Favicon for your business. Select the Font Family from the dropdown menu. Customize your Color Theme by selecting Primary, Secondary, Accent, and Text colors using the color pickers.
- In the URL Configuration section, the URL Prefix field is pre-filled and cannot be modified. Enter your custom Business Slug. The full URL format is displayed below the input field. Toggle the Password Protection switch to enable or disable password protection.
- In the Card Sections area, you can drag sections to reorder them. Enter the Full Name, Professional Title, and Tagline in the Header section. Click “Browse” to upload a Profile Image. Select the Default Language from the dropdown. Toggle the Enable Language Switcher option on or off.
- Each section can be enabled or disabled using the toggle icons. Available sections include About, Services, Business Hours, YouTube, Videos, Social Links, Products, Contact, Contact Form, Appointments, Testimonials, Google Map, App Details, Gallery, Custom HTML, Thank You, Action Buttons, QR Code, and Footer. Fixed sections include Custom CSS, Custom JS, SEO, and Pixel Fields. Click the ‘+’ icon to add a PWA.
- Once all details are filled in, click the “Create” button at the top right to save your business. You can preview changes in real-time using the Live Preview panel on the right side.

- **UI Screenshot:** `vcard-dash3.webp` — vcard ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash3.webp))

#### Manage Appointments

- To search for a specific appointment, enter your search term in the search field and click the “Search” button. To filter appointments, select the desired business from the “Filter by business” dropdown menu and select the status from the “Filter by status” dropdown, then click “Apply”. Click “Clear” to remove the filters. You can switch between list view and grid view using the view toggle buttons.
- The list page displays all appointments in a table with columns for Date & Time, Business, Name, Email, Phone, Status, and Actions.
- Appointments created from the business card will automatically be displayed on this page. You can also manually create appointments by clicking the “+” button in the top right corner.
- To create a new appointment, click the “+” button. Select the Business from the dropdown menu. Enter the customer’s Name and Email address. Select the Date and Time for the appointment. Enter the Phone number in the format +[country code][phone number]. Select the Status from the dropdown (Scheduled, Confirmed, Cancelled, or No show). Enter the Message and Notes as needed. Click “Create” to save the appointment.
- Actions include Reply, Edit, and Delete for each appointment entry. Clicking the Reply button allows you to respond to the appointment. Clicking the Edit button opens the edit modal to modify appointment details. Clicking the Delete button removes the appointment from the system.

- **UI Screenshot:** `vcard-dash4.webp` — vcard ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash4.webp))

#### Manage Contacts

- To search for a specific contact, enter your search term in the search field and click the “Search” button. To filter contacts, select the desired business from the “Filter by business” dropdown menu and select the status from the “Filter by status” dropdown, then click “Apply”. Click “Clear” to remove the filters. You can switch between list view and grid view using the view toggle buttons.
- The list page displays all contacts in a table with columns for Business, Name, Email, Phone, Message, Status, and Actions.
- Contacts created from the business card will automatically be displayed on this page. You can also manually create contacts by clicking the “Create” button in the top right corner.
- To create a new contact, click the “Create” button. Select the Business from the dropdown menu. Enter the contact’s Name and Email address. Enter the Phone number. Select the Status from the dropdown (New, Qualified, Converted, or Contacted). Enter the Message and Notes as needed. Click “Create” to save the contact.
- Actions include Reply, Edit, and Delete for each contact entry. Clicking the Reply button allows you to respond to the contact. Clicking the Edit button opens the edit modal to modify contact details. Clicking the Delete button removes the contact from the system.

- **UI Screenshot:** `vcard-dash5.webp` — vcard ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 9 product screenshots and 5 documentation screenshots (updated through v8.5 in October 2026 for RTL and responsive UX), vCard pairs a vibrant mobile-first public card experience (30+ themes, QR display, embedded media/products/booking modals) with a crisp 4-page admin cockpit: QR-equipped Dashboard, Business Management table with rich inline icon actions, visual drag-and-drop Card Builder, and filterable Appointments/Contacts tables.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | vCard Dashboard | `vcard-dash1.webp` | vcard | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash1.webp) |
| 2 | Business Management | `vcard-dash2.webp` | vcard | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash2.webp) |
| 3 | Create Business | `vcard-dash3.webp` | vcard | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash3.webp) |
| 4 | Manage Appointments | `vcard-dash4.webp` | vcard | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash4.webp) |
| 5 | Manage Contacts | `vcard-dash5.webp` | vcard | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vcard-dash/vcard-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in vCard Add-on : vCard Updated
- **v5.8** (January 28th 2025) [Updated]: Add-on : vCard Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : vCard Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : vCard Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Native One-Click Push From vCard Contacts to WorkDo CRM Leads & Google/Apple Wallet

Replace manual CSV export for external CRM use by adding automatic webhook/event push turning Qualified vCard Contacts directly into WorkDo CRM Leads and Appointments into Calendar events, plus native `.vcf` download and Apple/Google Wallet NFC pass export.

### 6.2 [Workflow & Automation] Real-Time Calendar Availability Blocking for vCard Appointments

Connect vCard Business Hours and Appointment booking slots to the card owner's live Google/Outlook calendar so visitors cannot double-book busy time slots, accompanied by automated ICS invite emails and SMS reminders.

### 6.3 [UX & UI] Per-Link Click Attribution, Scan Geolocation, and Corporate Brand Lock

Track individual button click-through rates (WhatsApp, LinkedIn, Save Contact, Book Call) rather than only raw Total Views, and let marketing admins lock corporate themes, logos, and color palettes across all employee cards.

### 6.4 [Security & Compliance] Brute-Force Throttling on Password-Protected Cards and Lead Form CAPTCHA

Protect private password-gated vCards with rate limiting and add invisible anti-bot verification on public Contact/Appointment forms to prevent spam flooding.

### 6.5 [Master HRMS Integration] Auto-Provisioned Employee Digital Business Cards Synced with HR Directory

Automatically generate branded vCards when Master HRMS onboards a new employee (syncing Name, Designation, Department, Work Phone, and Email), update titles on promotion, and automatically deactivate or redirect cards to a team alias upon employee offboarding.
