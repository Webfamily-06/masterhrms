# Warranty — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Warranty |
| **Full Marketplace Title** | Warranty – Dash SaaS Add-On |
| **SEO Positioning Headline** | Warranty Management Software for Claims and Coverage |
| **Slug / Product ID** | `warranty-dash-saas-add-on` (WP ID: `22168`) |
| **Primary Category** | Mobility (`mobility`) |
| **All Categories** | Mobility |
| **Catalog Popularity Rank** | #220 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 12 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 30 April 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/warranty-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/warranty-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Warranty |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 943 Words |

---

## 2. Core Add-On Function

Automates end-to-end product warranty registration, lifecycle monitoring, return-driven coverage adjustment, and customer repair claim adjudication within WorkDo Dash SaaS. By attaching warranty duration rules directly onto Product & Service items and hooking into Sales Invoice posting and two-step Sales Return completions, it eliminates manual warranty spreadsheets and tracks repair costs versus customer charges transparently across every active, partially voided, expired, and voided unit.

### Primary Roles & Actors
- **Inventory / Product Catalog Manager**
- **Sales & Returns Billing Clerk**
- **Warranty & After-Sales Service Coordinator**
- **Claims Approver / Finance Reviewer**
- **Customer (Warranty Holder)**

### Key Functional Capabilities
- Product & Service integration injecting a 'Warranty Active' toggle, Warranty Type (Days, Months, Years), and duration numeric input on Product and Part items
- Automatic warranty provisioning whenever a Sales Invoice containing warranty-enabled items is posted (silently ignoring non-warranty items)
- Real-time two-step Sales Return synchronization: approving ('Approve') and finalizing ('Complete Return') a Sales Return automatically recalculates remaining covered quantities and updates warranty status to 'Partial Void' or 'Voided'
- Manual & automated Manage Warranties registry displaying clickable Warranty ID, Product, Customer, Duration, Purchase Date, Expiry Date, and auto-computed Status (Active, Partial Void, Expired, Voided) with warehouse and quantity tracking
- Dedicated Manage Warranty Claims workflow tracking Claim Number, Product, Customer, Quantity, Status (Pending, Approved, Rejected, Completed), Repair Cost, Customer Charge, problem descriptions, and full Actions (Approve, Reject, Complete, Edit, View, Delete)

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Invoice`

---

## 3. High-Level Add-On Flow

Setup begins in Product & Service > Manage Items, where catalog managers create or edit Product/Part items, switch 'Warranty Active' ON, pick Warranty Type (Days, Months, or Years), and specify duration. During core sales operations, posting a Sales Invoice containing any warranty-enabled item automatically creates a tracked Active warranty entry in Manage Warranties (while admins can also register warranties manually by selecting a warranty-enabled Product, Warehouse, Quantity, and Customer). If a customer returns goods via a Sales Return against that invoice, completing the two-step 'Approve' -> 'Complete Return' sequence immediately adjusts covered quantities on the warranty—flipping status to 'Partial Void' on partial returns or 'Voided' on full returns—while elapsed expiry dates automatically transition records to 'Expired'. When a covered defect occurs, service staff initiate a claim directly from the warranty record specifying claim date, quantity, problem description, Repair Cost, and Customer Charge; approvers filter and adjudicate requests in Manage Warranty Claims through Pending -> Approved/Rejected -> Completed.

```mermaid
flowchart TD
  A["Enable Warranty Toggle & Set Days/Months/Years on Product/Part"] --> B["Post Sales Invoice with Warranty-Enabled Product"]
  B --> C["Auto-Create Active Warranty Record Linked to Customer & Expiry"]
  C --> D{"Sales Return Completed or Expiry Passed?"}
  D -->|"Partial/Full Return Completed"| E["Recalculate Covered Qty & Set Partial Void or Voided"]
  D -->|"Expiry Date Elapsed"| F["Auto-Transition Warranty Status to Expired"]
  D -->|"Still Active"| G["Raise Warranty Claim with Problem, Repair Cost & Customer Charge"]
  G --> H["Adjudicate Claim: Approve/Reject then Complete Resolution"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sales Invoice Post Auto-Registration | Billing clerk posts a Sales Invoice containing mixed warranty-enabled and non-warranty line items | Filters invoice lines where `warranty_active == true`, calculates `expiry_date = purchase_date + duration(Days/Months/Years)`, and creates warranty records linked to customer, warehouse, and quantity | Automatically populates Manage Warranties with clickable Warranty IDs in Active status for covered products while skipping non-warranty items |
| Two-Step Sales Return Warranty Sync | Staff creates a Sales Return reducing quantity, clicks 'Approve', and then clicks the newly revealed 'Complete Return' button | Deducts returned quantity from the linked warranty's covered balance; transitions status to Partial Void if partial quantity remains or Voided if zero remains | Immediately reflects updated quantity and Partial Void / Voided badge inside Manage Warranties |
| Automated Expiry Evaluation & Filtering | Warranty Expiry Date passes or admin filters Manage Warranties by status/product | Compares current date against Expiry Date to mark overdue records as Expired and executes filtered table queries | Displays accurate Active, Partial Void, Expired, or Voided status badges across the 7-column warranty table |
| Claim Creation & Cost Allocation | Service coordinator raises a claim from an Active warranty specifying claimed Quantity, date, problem description, Repair Cost, and Customer Charge | Validates claim quantity against remaining active warranty coverage and initializes claim status as Pending | Creates a numbered Claim entry in Manage Warranty Claims showing Repair Cost vs Customer Charge and exposes Approve/Reject actions |
| Claim Approval & Resolution | Approver clicks Approve (or Reject) and subsequently Complete on a Pending warranty claim | Transitions claim status across Pending -> Approved -> Completed (or Rejected) and records resolution state | Updates the claim status badge and locks decision actions for complete service transparency |


### Documented State Transitions
- status from the dropdown (all status, Active, Partial Void, Expired, Voided)
- Status from the dropdown to filter by claim status (pending, completed, approved, rejected)

---

## 5. Changelog & Version History

- **Published:** 30 April 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.3` | May 14th 2025 | Added | Add-on : Warranty Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Serial Number / IMEI / Batch Tracking Instead of Bulk Quantity-Only Warranties**
   Tracking warranties solely by aggregate line-item Quantity (causing 'Partial Void' when half are returned) cannot distinguish which physical unit failed or detect fraudulent claims on non-sold serials. Add per-unit Serial Number / IMEI capture at Sales Invoice dispatch and Sales Return receipt so every physical item carries an individually verifiable warranty certificate.

2. **[Workflow & Automation] Auto-Generate Customer Charge Invoices, Repair Work Orders & Expiry Renewal Offers**
   Manage Warranty Claims captures `Repair Cost` and `Customer Charge`, yet does not automatically post a Sales Invoice for the Customer Charge, post an Expense/COGS journal for the Repair Cost, or spawn a Machine/Repair Management work order. Wire approved claims to Accounting and Repair modules, and trigger Reminder alerts 30 days before expiry to upsell extended warranties.

3. **[UX & UI] Provide Self-Service Customer Warranty Lookup & Claim Submission Portal**
   Currently only internal staff can register warranties and log claims. Expose a branded customer portal (lookup by Invoice Number + Serial/Warranty ID) where buyers can verify expiry status, upload defect photos, and submit claims directly into the Pending queue.

4. **[Master HRMS Integration] Track Corporate IT Asset & Employee Equipment Warranties Against Assigned Staff**
   In Master HRMS, mirror this warranty & claim ledger on internal IT/Company Assets assigned to employees (laptops, phones, field equipment)—automatically surfacing vendor warranty expiry before scheduling repairs and tracking employee damage charges vs vendor-covered warranty replacements during onboarding and offboarding clearances.
