# Requests — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/requests-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Requests – Dash SaaS Add-On
- **Headline (H1):** Employee Request Management System for Internal Approvals
- **Category:** Customization | **Price:** $39 | **Sales:** 57 | **Rating:** 4.7/5 (7 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Requests
- **Add-On Documentation Link:** https://workdo.io/documents/requests-integration-in-dash-saas/

### Product Summary
The Requests Add-On is your all-in-one solution for capturing and managing custom form submissions with ease and precision. Whether you're collecting inquiries, feedback, or lead data, this Add-On gives you the tools to build dynamic request forms, organize them under clear categories and subcategories, and manage incoming responses effortlessly.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Manage All Requests

The Requests solution helps users easily manage form-based data collection tailored to their business needs. It offers an interface where you can create custom forms by defining the name, selecting the request type, and assigning categories and subcategories. The form can be activated or deactivated anytime using a toggle option. Each request entry provides quick actions such as copying the form link, viewing form details, and editing or deleting the request. With filter and search options, handling large volumes of data becomes efficient and smooth.

- Tailor data collection to business needs
- Control form availability with a toggle
- Create custom forms with flexible field options
- Handle large data volumes efficiently

**Section Visuals:** `requests-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash2.webp))

### 2.2 Request Form Creation

Users can create customized request forms with flexible naming, classification, and type categorization to suit different business needs. The system features an intuitive form builder with three different layout options, each offering a unique visual design and customizable color schemes to match your brand or organizational preferences. Forms can be shown or hidden to users via active/inactive toggles.

- Three distinct layout options with customizable color schemes
- Conditional field logic based on user responses
- Flexible naming and classification system
- Preview mode to test forms before publishing

**Section Visuals:** `requests-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash3.webp))

### 2.3 Category & Subcategory Management

The system enables hierarchical organization through categories and subcategories. Categories provide broad classifications that help organize requests meaningfully, improving understanding of form types. Subcategories offer more granular detail, allowing you to narrow down request types for better clarity. Both can be created through simple forms with no complex setup required. Users can quickly add, edit, or delete categories and subcategories with single-click actions.

- Organize requests with a hierarchical structure
- Improve understanding with broad classifications
- Narrow down types with subcategories
- Maintain a classification system with flexibility

**Section Visuals:** `requests-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash4.webp))

### 2.4 Frontend Request Form

Once you’ve created and customized your request form, users can access and fill it out on the frontend. The system will display the fields and layout exactly as defined by you. Any custom fields added during form creation will automatically reflect on the live form. This ensures the data you collect is always aligned with your business needs.

- Provide users with easy form access
- Display forms exactly as designed
- Reflect custom fields automatically
- Ensure data alignment with needs

**Section Visuals:** `requests-dash5.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash5.webp))

### 2.5 Manage Form Responses

The Form Responses module provides a centralized hub to view and manage all submissions from your custom request forms. Each response is displayed as a card showing essential details like the request title, submission time, and field count. The system offers search functionality and pagination controls to help you navigate through responses efficiently, while color-coded borders provide visual distinction between different request types.

- Individual card display for each form submission
- Color-coded cards for quick request identification
- Search and pagination for easy navigation
- Timestamp tracking for submission monitoring

**Section Visuals:** `requests-dash6.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash6.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 7 product images and 6 doc screenshots, Requests balances structured tables with card-based triage. Manage Requests and Form Field Management use standard searchable/filterable CRUD tables, while Manage Form Responses adopts a visual grid of color-coded cards showing title, timestamp, and field count with accordion-style detail expansion; the frontend form itself supports three selectable layout styles with tailored color themes and RTL/responsive styling.

### Complete Product Image & Screenshot Inventory (7 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `requests-dash-banner.webp` | Requests | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash-banner.webp) |
| 2 | `feature` | `requests-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash1.webp) |
| 3 | `feature` | `requests-dash2.webp` | Manage All Requests | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash2.webp) |
| 4 | `feature` | `requests-dash3.webp` | Request Form Creation | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash3.webp) |
| 5 | `feature` | `requests-dash4.webp` | Category & Subcategory Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash4.webp) |
| 6 | `feature` | `requests-dash5.webp` | Frontend Request Form | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash5.webp) |
| 7 | `feature` | `requests-dash6.webp` | Manage Form Responses | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/requests-dash/requests-dash6.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Cascading Category -> Sub Category Selection | Admin selects a parent Category in the Create Request form | Queries System Setup Sub Categories filtered by the selected parent category_id | Dynamically reveals and populates the Sub Category dropdown with valid child classifications |
| Dynamic Form Field Configuration | Admin opens Form Field Management for a request, enters Field Name, chooses Field Type (Text, Textarea, Email, Date), checks Required Field, and clicks Create | Validates required label and input type, persists the field definition bound to the request form | Adds the row to the Form Fields table (Field Name, Type, Required Yes/No, Actions) and automatically reflects the new input on the live Frontend Request Form |
| Frontend Request Submission | Employee or external client fills in the published Frontend Request Form and clicks Submit | Validates required fields, type formats (e.g., Email, Date), and conditional field visibility rules, then persists timestamped response payload | Increments the Responses column counter on Manage Requests and generates a new color-coded submission card in Manage Form Responses |
| Accordion Response Inspection | Reviewer clicks 'View Response' on a submission card inside Manage Form Responses | Fetches all submitted field-value pairs associated with that response ID | Expands the submission data in a structured accordion view beneath the request header displaying each captured label and answer |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (14 extracted of 7)
- **Nayeli Hernández** (2025-01-30) : Code is scalable and future proof
- **Nayeli Hernández** (2025-01-30) : Code is scalable and future proof
- **Farid Al-Nasser** (2024-11-26) : Flexibility impressed our developers
- **Farid Al-Nasser** (2024-11-26) : Flexibility impressed our developers
- **Roberto Costa** (2024-10-21) : Documentation is concise and complete
- **Roberto Costa** (2024-10-21) : Documentation is concise and complete
- **Sabah Al-Harthy** (2024-09-23) : Documentation is outstanding
- **Sabah Al-Harthy** (2024-09-23) : Documentation is outstanding
- **Viktor Andreev** (2024-08-27) : Features are comprehensive
- **Viktor Andreev** (2024-08-27) : Features are comprehensive
- **Ewa Zielińska** (2024-07-24) : Code is maintainable
- **Ewa Zielińska** (2024-07-24) : Code is maintainable
- **Vladan Jovic** (2024-06-27) : Design feels polished
- **Vladan Jovic** (2024-06-27) : Design feels polished


---

## 6. Related Add-Ons Featured on Page

- **Pesapal** (`pesapal-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/pesapal-dash-saas-add-on/)
- **Call Hub** (`call-hub-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/call-hub-dash-saas-add-on/)
- **Boutique & Designer Studio** (`boutique-and-designer-studio-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/boutique-and-designer-studio-dash-saas-add-on/)
- **LMS** (`lms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/lms-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Multi-Stage Approval States, Assignee Routing & Submitter Status Tracking (`Workflow & Automation`)
Despite being marketed for employee/internal request approvals, the documented Manage Form Responses hub only displays read-only submission cards with accordion views—there is no status lifecycle (Submitted -> Under Review -> Approved/Rejected), approval routing, or comment thread back to the submitter. Add configurable approval chains per Category/Sub Category, SLA deadlines, and decision notifications.

### 2. Add CSV/PDF Export, Bulk Actions, and File Attachment Support on Request Forms (`UX & UI`)
Internal requests (IT hardware procurement, travel pre-approvals, reimbursement exceptions, certificate letters) almost always require supporting quotes or PDFs and structured exports for audits. Add File Upload field types, response filtering by date/status, and one-click CSV/PDF export.

### 3. Differentiate Authenticated Internal Employee Forms from Public External Forms (`Security & Compliance`)
Currently frontend request links are open links without explicit authenticated employee identity binding, forcing staff to re-type name/email and allowing spoofed internal requests. Add an 'Internal Authenticated Only' mode that auto-binds the logged-in employee ID, department, and reporting manager automatically.

### 4. Use Categorized Requests as the Master HRMS Employee Self-Service Request Catalog (`Master HRMS Integration`)
In Master HRMS, pair Requests' Category/Sub Category taxonomy (e.g., HR Letters -> Employment Verification; IT -> Laptop Upgrade; Payroll -> Bank Change) with Manager/HR multi-step approval workflows and auto-generated PDF fulfillment letters directly inside the Employee Self-Service portal.
