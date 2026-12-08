# Property Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Property Management |
| **Full Marketplace Title** | Property Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Real Estate ERP Software for Property and Lease Management |
| **Slug / Product ID** | `property-management-dash-saas-add-on` (WP ID: `9049`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #65 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 79 sales · 4.9/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 January 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/property-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/property-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PropertyManagement |
| **Captured Media Assets** | 56 Product Images · 53 Documentation Screenshots |
| **Documentation Depth** | 40 Sections · 4993 Words |

---

## 2. Core Add-On Function

The Property Management add-on is a comprehensive real-estate ERP covering property portfolios, multi-unit specifications, public rental/sales listing portals, tenant onboarding, automated recurring invoicing, payment allocation, inspections, utilities, contractors, and maintenance coordination. It operates a dual-portal architecture—giving property managers portfolio occupancy and revenue analytics while providing tenants a self-service dashboard for leases, invoices, and maintenance tickets. By automating unit occupancy states and sequential PI-YYYY-MM-XXX invoice generation, it eliminates lease leakage and manual rent-roll reconciliation.

### Primary Roles & Actors
- **Property Portfolio Manager**
- **Leasing & Tenant Coordinator**
- **Tenant / Resident**
- **Property Inspector & Maintenance Contractor**

### Key Functional Capabilities
- Dual dashboards: Company Dashboard (KPI cards, Occupied vs. Vacant Property Type chart, Pending vs. Paid Tenant Status chart, Last 8 Properties/Tenants) and Tenant Dashboard (Rent, Lease Expiry Days, Pending Invoices, Payment Chart)
- 13-section public listing Website CMS (Brand, rotating Banners, About, Services, Lightbox Gallery, Testimonials, searchable FAQs, SEO Titles, Contact, Booking Process Steps, Footer, Custom Pages, Amenities)
- GPS-mapped Property & Unit catalog tracking coordinates, security deposits, maintenance charges, bedrooms/bathrooms/kitchens, utility inclusion, and automatic Vacant/Occupied status synchronization
- End-to-end Tenant Lifecycle handling website booking requests, configurable compliance Document Types, auto-generated tenant portal user accounts, lease renewals, and cancellations
- Automated PI-YYYY-MM-XXX Property Invoices, multi-invoice Payment Allocation (Pending to Cleared auto-recalculation), Maintenance Requests, Expenses, Contractors, Inspections, Utilities, and Tenant Communications

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Invoice` · `Contract` · `System Setup`

---

## 3. High-Level Add-On Flow

Administrators configure the 13-section public Website CMS, Amenities catalog, and required tenant compliance Document Types in System Setup. Managers then add Properties (with GPS coordinates, security deposits, and maintenance fees), define subordinate Units with room specs and amenities, and publish visible Property Listings (auto-filling property/unit terms and optimized photo galleries) to the public storefront. Prospective tenants submit booking requests online or are onboarded directly under Manage Tenants—automatically provisioning a Tenant user account, flipping the unit status to Occupied, collecting required documents, and generating a formatted PI-YYYY-MM-XXX invoice. Ongoing operations manage multi-invoice rent payments (clearing Pending payments to recalculate balances), tenant maintenance requests, contractor expenses, periodic property inspections, utility readings, and lease renewals.

```mermaid
flowchart TD
  A["Configure Listing Website CMS, Amenities & Document Types"] --> B["Create Properties (GPS) & Subordinate Units"]
  B --> C["Publish Public Property Listings with Auto-Filled Terms"]
  C --> D["Convert Booking Request or Onboard Tenant & Upload Docs"]
  D --> E["Auto-Occupy Unit, Create User Account & Generate PI Invoice"]
  E --> F["Allocate Tenant Payment Across Invoices (Pending to Cleared)"]
  E --> G["Coordinate Maintenance, Contractors, Utilities & Inspections"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Listing Creation Auto-Fill | Leasing agent clicks Create on Manage Listings and selects a Property and Unit | Pulls stored rent type, security deposit, rental amount, maintenance charge, bedroom/bathroom/kitchen specs, and amenities from the parent unit | Auto-populates listing form fields and publishes the unit on the public storefront when Status is toggled to Visible |
| Tenant Onboarding & Unit Occupancy | Manager adds a new Tenant assigned to a specific Property and available Unit via dependent dropdowns | Provisions a tenant portal account, validates required compliance documents, transitions unit availability to Occupied, and triggers formatted PI-YYYY-MM-XXX invoice creation | Updates occupied vs. vacant ratios on the Company Dashboard, displays lease/invoice details on the Tenant Dashboard, and removes the unit from vacant selection |
| Multi-Invoice Payment Allocation & Clearing | Accounts clerk creates a Property Payment, allocates amounts across multiple open invoices, and updates status from Pending to Cleared | Validates allocated sums against invoice balances, updates paid amounts on each linked invoice, recalculates remaining balances, and logs audit history | Transitions fully covered invoices to Paid status, refreshes Company and Tenant payment charts, and updates Total Paid KPIs |
| Maintenance & Inspection Tracking | Tenant logs a Maintenance Request or Manager records a Property Inspection result | Links the ticket or inspection report to the specific Property/Unit and updates operational status | Surfaces open maintenance counts on both dashboards and records inspection compliance results and associated contractor expenses |


### Documented State Transitions
- Status from Pending to Cleared, which automatically updates associated invoice paid amounts, recalculates balanc
- status updates to occupy

---

## 5. Changelog & Version History

- **Published:** 25 January 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Property Management Add-on : Property Management Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Property Management Add-on : Property Management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : Property Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Recurring Rent Billing, Late Fees & Lease Escalation**
   Add scheduled rent-cycle jobs that auto-issue monthly/quarterly PI invoices ahead of due dates, apply grace-period late-fee rules, and trigger 60/30-day lease renewal notices with configurable annual escalation clauses.

2. **[Architecture & API] E-Signature Lease Agreements & Online Rent Auto-Pay**
   Integrate digital e-signature workflows (bound to the Contract module) for executable lease PDFs and enable ACH/Stripe recurring autopay directly inside the Tenant Dashboard.

3. **[Security & Compliance] Security Deposit Escrow Ledger & Tenant PII Retention Controls**
   Track tenant security deposits in a segregated liability/escrow ledger with move-in/move-out inspection deduction itemization, and enforce encrypted storage plus statutory purge schedules for tenant KYC documents.

4. **[Master HRMS Integration] Property Staff & Corporate Housing Allocation Sync**
   Link on-site building managers, inspectors, and maintenance staff to Master HRMS employee rosters and payroll, and support company-sponsored employee housing assignments with automatic HR payroll rent deductions.
