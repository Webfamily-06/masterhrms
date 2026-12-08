# Tailoring & Fashion Design — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/tailoring-and-fashion-design-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Tailoring & Fashion Design – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage tailoring orders, designs, measurements, and clients in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/tailoring-and-fashion-design-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TailoringFashiondesign |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 1527 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account, Workflow |
| **Detected UI Actions** | Create, Search, Filter, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by onboarding artisans in Manage Tailors (specialization, tailoring charge, star rating, Mon-Sun availability), cataloging textiles in Fabric Types (meter stock, cost/meter, supplier, visual color swatch), and populating visual pricing catalogs in Design Types and Work Types (e.g., Embroidery, Stitching). Client intake creates reusable body records in Measurement Profiles (auto-generating #MEA0001 with all 9 garment measurements and fitting notes). Production begins in Manage Orders (#ORD0001) by selecting the client's Measurement Profile, Design Type, Work Type, Tailor, and Fabric—automatically populating Tailor Charge, Design Price, and Work Price and summing Total Amount. Billing initiates via the Order Payment action into Manage Payments (PAY-2026-001) where cashiers click Mark as Cleared or Cancel Payment. Once production completes, the system automatically spawns a handoff record in Manage Collections (Pending), where counter staff confirm garment delivery by clicking Mark as Collected.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Tailors, Swatched Fabrics, Designs & Work Types"] --> B["Capture 9-Point Client Measurement Profile (#MEA0001)"]
  B --> C["Create Custom Order (#ORD0001) Auto-Populating Charges"]
  C --> D["Record Advance/Full Payment (PAY-YYYY-XXX)"]
  D --> E["Clear or Cancel Payment in Manage Payments"]
  C --> F["Tailor Completes Garment Stitching & Work"]
  F --> G["Auto-Generate Pending Entry in Manage Collections"]
  G --> H["Client Fitting Pickup -> Mark as Collected"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Measurement Profile Registration | Fitting Stylist enters client contact details and all 9 anatomical dimensions (Neck through Outseam Length) and clicks Create | Mints sequential Measurement Number (#MEA0001) and stores reusable sizing record with fitting notes | Displays profile in Manage Measurement Profiles (list or grid view) and exposes it immediately in Manage Orders dropdowns |
| Order Rate Auto-Population & Total Calculation | Manager selects a Measurement Profile, Design Type, Work Type, and Tailor inside Manage Orders | Fetches configured Tailor Charge, Design Price, and Work Price from master tables and computes Total Amount automatically | Populates itemized rate fields and Total Amount inline and mints sequential Order Number (#ORD0001) |
| Payment Creation & Status-Gated Clearance | Cashier triggers Payment from Manage Orders and subsequently clicks Mark as Cleared or Cancel Payment on a Pending row in Manage Payments | Generates sequential Payment Reference (PAY-2026-001), binds payment to Order Number, and evaluates contextual action visibility based on status | Updates payment badge to Cleared or Cancelled and locks Pending-only clearance buttons once finalized |
| Completion-Driven Collection Auto-Generation | Order status transitions to Completed in Manage Orders, and Counter Clerk later clicks Mark as Collected in Manage Collections | Automatically spawns a linked Pending collection record upon order completion and records delivery handover when marked collected | Populates Manage Collections with Order Number, Client Name, and Collection Date, transitioning badge from Pending to Collected upon handover |
| Visual Fabric Swatch & Tailor Filtering | Atelier Manager saves a Fabric with Color Picker / Meter Stock or filters Tailors/Fabrics by Active/Inactive status | Persists hex color swatch metadata and executes filtered queries across active fabrics and available artisans | Renders inline visual color swatches alongside Meter and Cost Per Meter in Manage Fabric Types for fast atelier lookup |


### Documented Data Table Schemas
- **Columns:** Profile Image, Tailor Name, Contact, Specialization, Tailoring Charge, Rating, Status (Active or Inactive), and Actions
- **Columns:** Fabric Name, Type, Color (shown as a color swatch), Meter, Cost Per Meter, Status (Active or Inactive), and Actions
- **Columns:** Sample Image, Name, Price, Description, and Actions
- **Columns:** Sample Image, Work Type, Price, Description, and Actions
- **Columns:** Measurement Number (auto-generated, e
- **Columns:** Order Number (auto-generated, e
- **Columns:** Order Number, Reference Number (auto-generated, e
- **Columns:** Order Number, Client Name, Collection Date, Status (Pending or Collected), and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Tailoring & Fashion Design Add-On is a complete management solution designed to streamline tailoring business operations. It enables you to manage tailors, fabric types, design and work types, and client measurement profiles in an organized and efficient way. The system simplifies order creation with auto-filled details and automatic price calculations, while also supporting payment processing and collection tracking. From order placement to final delivery, it ensures smooth workflow management and better operational control.

### How To Install the Add-On?

To Set Up the Tailoring & Fashion Design Add-On, you can follow this link: Setup Add-On.

### How to Use The Tailoring & Fashion Design Add-On?


#### Manage Tailors

- To add a new tailor, click the “Create” button on the Manage Tailors page. In the form that opens, start by entering the Tailor Name, Email, and Contact Number.
- Fill in the Address field, then enter the Specialization (e.g., Casual Wear, Sarees, Bridal Wear) and Experience Years. Set the Tailoring Charge and assign a Rating using the star selector.
- Select the tailor’s Availability by checking the applicable days of the week (Monday through Sunday). Upload a Profile Image using the Browse button, and toggle the Is Active switch to set the tailor’s active status. Click Create to save the record.
- The list page displays all tailors in a table with columns for Profile Image, Tailor Name, Contact, Specialization, Tailoring Charge, Rating, Status (Active or Inactive), and Actions.
- Use the Search bar to find specific tailors by name and apply filters using the Status dropdown (Filter by Status) and Rating dropdown (Filter by Rating). Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons.
- Using the Actions column, use View to see full tailor details, Edit to modify existing information, and Delete to permanently remove the tailor from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash1.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash1.webp))

#### Fabric Types

- To add a new fabric type, click the “Create” button on the Manage Fabric Types page. Enter the Fabric Name and Type, then set the Meter quantity and Cost Per Meter.
- Optionally, enter the Supplier Name. Set the Status using the dropdown (Active or Inactive) and select a Color using the color picker. Click Create to save the record.
- The list page displays all fabric types in a table with columns for Fabric Name, Type, Color (shown as a color swatch), Meter, Cost Per Meter, Status (Active or Inactive), and Actions.
- Use the Search bar to find specific fabric types by name and apply filters using the Status dropdown (Filter by Status). Click Apply to activate the filter or Clear to reset it. Toggle between list view and grid view using the view buttons.
- In the Actions column, use View to see full fabric type details, Edit to modify existing information, and Delete to permanently remove the fabric type from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash2.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash2.webp))

#### Design Types

- To add a new design type, click the “Create” button on the Manage Design Types page. In the form that opens, enter the Name and set the Price. Upload a Sample Image using the Browse button, and optionally enter a Description. Click Create to save the record.
- The list page displays all design types in a table with columns for Sample Image, Name, Price, Description, and Actions.
- Use the Search bar to find specific design types by name and click Search to retrieve results.
- Available actions: use View to see full design type details, Edit to modify existing information, and Delete to permanently remove the design type from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash3.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash3.webp))

#### Work Types

- To add a new work type, click the “Create” button on the Manage Work Types page. In the form that opens, enter the Work Type (e.g., Custom Tailoring, Embroidery, Stitching) and set the Price. Upload a Sample Image using the Browse button and optionally enter a Description. Click Create to save the record.
- The list page displays all work types in a table with columns for Sample Image, Work Type, Price, Description, and Actions.
- Use the Search bar to find specific work types by name and click Search to retrieve results.
- Using the Actions column, use Edit to modify existing work type information and Delete to permanently remove the work type from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash4.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash4.webp))

#### Measurement Profiles

- To create a new measurement profile, click the “Create” button on the Manage Measurement Profiles page. Enter the Client Name, Contact Number, Email, and Address.
- Fill in the body measurement fields: Neck, Chest, Waist, Hip, Shoulder, Arm Length, Sleeve Length, Inseam Length, and Outseam Length. Optionally, add any Additional Notes relevant to the client’s fitting requirements. Click Create to save the record.
- The list page displays all measurement profiles in a table with columns for Measurement Number (auto-generated, e.g., #MEA0001), Client Name, Contact, Email, Neck, Chest, Waist, and Actions.
- Use the Search bar to find specific measurement profiles by client name and click Search to retrieve results. Toggle between list view and grid view using the view buttons at the top-right.
- In the Actions column, use View to see the full measurement profile details, Edit to modify existing measurements, and Delete to permanently remove the profile from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash5.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash5.webp))

#### Manage Orders

- To create a new order, click the “Create” button on the Manage Orders page. Fill in the required details, including selecting the Measurement Profile ID & Name from the dropdown (populated from the measurement profiles), and the Client Name will be auto-filled accordingly.
- Select the Design Type from the dropdown (populated from the Manage Design Types section) and Work Type from the dropdown (populated from the Manage Work Types section). Choose the assigned Tailor from the dropdown (populated from the Manage Tailors section), then set the Order Date and Collection Date using the date pickers.
- The Tailor Charge, Design Price, and Work Price fields will populate automatically based on the rates defined in their respective sections. The Total Amount is calculated automatically. Optionally, select a Fabric Type from the dropdown (populated from the Manage Fabric Types section), then choose the Fabric Meter and the Fabric Cost per Meter will auto-fill based on the selected fabric. Click Create to save the order.
- The list page displays all orders in a table with columns for Order Number (auto-generated, e.g., #ORD0001), Order Date, Client Name, Design Name, Tailor Name, Total Amount, Status (Pending, In Progress, or Completed), Payment Status (Pending or Paid), and Actions.
- Use the Search bar to find specific orders by Order Date or Client Name, and apply filters using the Status dropdown (Filter by Status) and Payment Status dropdown (Filter by Payment Status). Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top-right.
- The Status column includes an inline dropdown, allowing you to update an order’s status directly from the list.
- Available actions: use the Payment to create a payment for the order (the Payment Amount and Client Name auto-fill from the order); select the Bank Account from the dropdown (populated from the bank accounts section); enter the Order Date, Reference Number, and an optional Description; please note that once a payment is made, the order cannot be edited or deleted.
- Use View to see full order details, Edit to modify the order, and Delete to permanently remove it from the system.

- **UI Screenshot:** `tailoring-fashion-design-dash6.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash6.webp))

#### Manage Payments

- The Manage Payments page provides a complete overview of all payments linked to orders. Payments are created directly from the Manage Orders section using the Payment action and are listed here automatically.
- The list page displays all payments in a table with columns for Order Number, Reference Number (auto-generated, e.g., PAY-2026-001), Payment Date, Client, Amount, Status (Pending, Cleared, or Cancelled), and Actions.
- Use the Search bar to find specific payments by Reference Number or Client Name, and apply filters using the Status dropdown (Filter by Status) and the Payment Date Range picker. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, available options depend on the payment’s current status. For Pending payments use the Mark as Cleared to confirm and clear the payment, Cancel Payment to cancel it; View to see full payment details, and Delete to permanently remove the record. For Cleared or Cancelled payments, only the View option is available, as these statuses are final and cannot be modified.

- **UI Screenshot:** `tailoring-fashion-design-dash7.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash7.webp))

#### Manage Collections

- The Manage Collections page tracks the collection status of completed orders. Collection records are generated automatically from the Manage Orders section only when an order’s status is set to Completed.
- The list page displays all collections in a table with columns for Order Number, Client Name, Collection Date, Status (Pending or Collected), and Actions.
- Use the Search bar to find specific collections by Collection Date, Client Name, or Order Number, and apply filters using the Status dropdown (Filter by Status). Click Apply to activate the filter or Clear to reset it.
- Using the Actions column, available options depend on the collection’s current status. For Pending collections, use the ‘Mark as Collected’ to confirm that the order has been collected by the client and ‘Delete’ to remove the record. For collected entries, only the Delete option is available, as the status is final and cannot be reversed.

- **UI Screenshot:** `tailoring-fashion-design-dash8.webp` — tailoring and fashion design ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Across 10 product screenshots and 8 documentation pages, Tailoring & Fashion Design shines through domain-specific visual polish: inline color swatches in the Fabric Types table, Sample Image thumbnails for Designs and Work Types, Star Ratings and Mon-Sun availability selectors for Tailors, switchable list/grid Measurement Profiles, and clean auto-numbered identifiers (#MEA0001, #ORD0001, PAY-2026-001).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Tailors | `tailoring-fashion-design-dash1.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash1.webp) |
| 2 | Fabric Types | `tailoring-fashion-design-dash2.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash2.webp) |
| 3 | Design Types | `tailoring-fashion-design-dash3.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash3.webp) |
| 4 | Work Types | `tailoring-fashion-design-dash4.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash4.webp) |
| 5 | Measurement Profiles | `tailoring-fashion-design-dash5.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash5.webp) |
| 6 | Manage Orders | `tailoring-fashion-design-dash6.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash6.webp) |
| 7 | Manage Payments | `tailoring-fashion-design-dash7.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash7.webp) |
| 8 | Manage Collections | `tailoring-fashion-design-dash8.webp` | tailoring and fashion design | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tailoring-fashion-design-dash/tailoring-fashion-design-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 March 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Tailoring & Fashion Design Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Tailoring & Fashion Design Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automatic Fabric Meter Deduction & Multi-Stage Production/Trial Pipeline

Manage Fabric Types tracks Meter inventory and Cost Per Meter, yet creating an order neither auto-calculates Fabric Cost (Meters Used * Cost Per Meter) into Total Amount nor decrements available fabric meters. Add per-order fabric meter consumption with automatic stock deduction and intermediate fitting stages (Cutting -> Stitching -> 1st Trial Fitting -> Alterations -> Ready -> Collected).

### 6.2 [UX & UI] Garment-Specific Measurement Templates, Printable Job Tickets & Atelier Dashboard

A single fixed 9-field measurement schema does not distinguish bridal blouses, tailored suits, trousers, or children's wear. Allow customizable garment measurement templates, printable workshop Job Cards (showing client sketch/sample image, fabric swatch, measurements, and due date without pricing), and a Studio Dashboard showing due-this-week orders and tailor workload.

### 6.3 [Workflow & Automation] Deposit vs. Balance Enforcement Prior to Collection Handover

Manage Collections allows clicking Mark as Collected even if an order still has an unpaid balance or Pending payment. Add a visual Balance Due warning (or configurable full-payment gate) on Manage Collections plus automated WhatsApp/SMS notifications saying 'Your garment #ORD0001 is ready for pickup!'

### 6.4 [Architecture & API] Multi-Garment Orders & Measurement Version History

Wedding and seasonal clients frequently order 5+ outfits under a single order while body measurements change over time. Support multi-garment line items per Order Number (each referencing its own Design, Work, Fabric, and Tailor) and timestamped measurement history revisions so historical orders preserve original sizing.

### 6.5 [Master HRMS Integration] Artisan Piece-Rate Payroll, Daily Availability Sync & Alteration Quality Tracking

Connect Manage Tailors (including Tailoring Charge, Mon-Sun availability, and Star Rating) to Master HRMS employee profiles so approved leave blocks order assignment, completed garments automatically accrue piece-rate tailoring payouts into Payroll, and client alteration rework rates inform artisan performance reviews.
