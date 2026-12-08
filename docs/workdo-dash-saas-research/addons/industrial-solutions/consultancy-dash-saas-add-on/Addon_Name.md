# Consultancy — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Consultancy |
| **Full Marketplace Title** | Consultancy – Dash SaaS Add-On |
| **SEO Positioning Headline** | Consulting Firm Management Software for Advisory Practices |
| **Slug / Product ID** | `consultancy-dash-saas-add-on` (WP ID: `25194`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #177 of 328 |
| **Price** | $59 |
| **Sales & Rating** | 19 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 August 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/consultancy-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/consultancy-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Consultancy |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1212 Words |

---

## 2. Core Add-On Function

The Consultancy Add-On delivers a structured client intake, document-checklist enforcement, application tracking, payment clearance, and lead enquiry platform tailored for immigration consultants, legal/business advisors, and education agencies. Administrators define reusable document types and bind mandatory or optional document checklists directly to each consultancy service alongside service fees and estimated turnaround days. Every client application dynamically renders its required upload slots, assigns dedicated advisory agents, and links directly to payment approval controls.

### Primary Roles & Actors
- **Consultancy Practice Administrator**
- **Assigned Case Agent / Consultant**
- **Accounts & Payment Approver**
- **Registered Client User**
- **Prospective Client / Enquirer**

### Key Functional Capabilities
- System Setup Document Types Master creating standardized reusable client document definitions with referential integrity warnings
- Consultancy Services Builder configuring Service Name, Service Charge, Estimated Days, Active Status, and per-service linked Document Types with Is Required mandatory checkboxes
- Role-Scoped Customer Onboarding linking exclusively to existing Dash SaaS Client-role users not yet registered, assigning Customer Codes, DOB, gender, and address profiles
- Two-Step Application Wizard auto-generating Application IDs in Step 1 and dynamically rendering mandatory red-asterisk document upload slots in Step 2 based on the selected service
- Agent Assignment & Status Tracking initiating applications in Pending state with Assign Agent dropdown allocation and stage monitoring
- Consultancy Payment Clearance & Enquiry Pipeline approving (Cleared) or rejecting (Cancelled) application payments and tracking open vs. addressed prospective client enquiries

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by defining required evidence artifacts in Document Types and configuring offerings in Consultancy Services (Service Charge, Estimated Days, Status, and linked Document Types toggled as mandatory via Is Required). Pre-sales intake captures prospective clients in Consultancy Enquiries mapped to their Interested Service and open/addressed status. Once converted, admins onboard eligible Client-role users in Manage Customers (assigning Customer Codes) and launch a two-step case in Manage Applications: Step 1 auto-generates the Application ID and selects Customer and Service, while Step 2 dynamically displays mandatory red-asterisk Upload Document slots for that service. New applications enter Pending status so managers can click Assign to allocate a consultant agent, while finance reviewers process associated transactions in Consultancy Payments using Approve (Cleared) or Reject (Cancelled).

```mermaid
flowchart TD
  A["Configure Document Types & Consultancy Services"] --> B["Capture Prospective Client Enquiry"]
  B --> C["Register Client-Role User in Manage Customers"]
  C --> D["Create Application Step 1 (Auto ID & Service)"]
  D --> E["Step 2: Upload Mandatory Service Documents"]
  E --> F["Assign Consultant Agent (Status: Pending)"]
  F --> G["Review Application Payment (Approve / Reject)"]
  G --> H["Clear Payment & Complete Consultancy Case"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Service-Driven Dynamic Document Checklist | Admin or Staff selects a Consultancy Service in Step 1 of Manage Applications and advances to Step 2 | Queries the Service-to-Document-Type mappings configured in System Setup, evaluating Is Required flags for each document | Dynamically renders exact Upload Documents slots for that service, marking mandatory uploads with red asterisks and blocking submission if omitted |
| Client-Role Eligibility Filtering | Admin opens Manage Customers Create modal and expands the User dropdown | Filters workspace users to include strictly users possessing the Client role who do not already have a Consultancy Customer profile | Prevents duplicate customer profiles and generates a unique Customer Code upon submission |
| Application Creation & Agent Assignment | Staff submits the 2-step Application form and later executes the Assign action | Mints an auto-generated Application ID, persists uploaded files with Pending status, and binds the selected agent to the case | Displays the case in Manage Applications with Application ID, Customer, Service, Application Date, Pending status, and assigned agent ownership |
| Payment Clearance or Cancellation | Finance reviewer clicks Approve or Reject on an application payment row in Consultancy Payments | Transitions Payment Status to Cleared or Cancelled and updates contextual row action availability | Renders Cleared or Cancelled status badge and dynamically toggles View / action visibility for finalized payment records |
| Referential Integrity Guard on Master Setup | Admin views or edits Document Types or Consultancy Services already linked to active cases | Tracks active relationships between Document Types, Services, and submitted Applications | Warns administrators against deleting referenced document types or in-use services to avoid breaking active checklists |


---

## 5. Changelog & Version History

- **Published:** 01 August 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Consultancy Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Consultancy Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] One-Click Enquiry-to-Customer-and-Application Conversion + SLA Timers**
   Enquiries currently sit disconnected from Customers and Applications, requiring manual re-entry, and Estimated Days configured on Consultancy Services is displayed statically rather than enforced. Add a Convert to Application button on addressed enquiries and automatic SLA countdown timers/overdue alerts computed from Application Date + Estimated Days.

2. **[UX & UI] Self-Service Client Document Portal & Per-Document Verification States**
   Clients currently rely on staff to upload documents during application creation with no per-document approval loop. Expose a Client Portal upload view where applicants upload pending files and consultants approve or request re-upload per document with rejection notes.

3. **[Architecture & API] Configurable Multi-Stage Case Pipelines & Partial Milestone Billing**
   Applications rely on simple Pending status updates while Consultancy Payments assume single clearance transactions. Support service-specific custom milestone stages (e.g., Document Review -> Embassy Filing -> Interview -> Approved) tied to installment invoices in Dash SaaS Accounting.

4. **[Security & Compliance] Encrypted Identity Document Vault & Expiry/Retention Policies**
   Consultancy uploads typically contain passports, tax filings, and bank statements. Store uploaded files in private encrypted object storage served exclusively via short-lived signed URLs, log every document download, and add automatic post-closure data retention purges.

5. **[Master HRMS Integration] Consultant Workload Balancing & Case Commission Attribution**
   Integrate the Assign Agent dropdown with Master HRMS employee departments, active leave status (avoiding assignment to out-of-office consultants), active caseload caps, and automatic consultant commission calculations upon Cleared payment.
