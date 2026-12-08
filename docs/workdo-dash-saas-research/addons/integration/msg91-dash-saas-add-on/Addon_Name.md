# MSG91 — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | MSG91 |
| **Full Marketplace Title** | MSG91 – Dash SaaS Add-On |
| **SEO Positioning Headline** | MSG91 SMS Gateway Integration for Indian Businesses |
| **Slug / Product ID** | `msg91-dash-saas-add-on` (WP ID: `21135`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #304 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 13 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/msg91-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/msg91-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MSG91 |
| **Captured Media Assets** | 6 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 34 Sections · 648 Words |

---

## 2. Core Add-On Function

Integrates MSG91—India's leading enterprise transactional SMS platform—into WorkDo Dash SaaS via MSG91 AuthKey and approved Sender ID, triggering automated mobile alerts across 21 documented module categories including General, Account, Appointment, CMMS, Contract, HRM, Lead, Recruitment, Retainer, Sales, Taskly, Training, ZoomMeeting, Portfolio, Spreadsheet, FixEquipment, VisitorManagement, WooCommerce, School (including New Homework), CleaningManagement, and TimeTracker. Priced at $39 (4 sales), it specializes in reliable domestic Indian transactional SMS delivery.

### Primary Roles & Actors
- **Company Workspace Admin (India Operations)**
- **HR, Recruitment & School Administrator**
- **Operations & Field-Service Manager**
- **Employees, Candidates, Parents & Customers (Recipients)**

### Key Functional Capabilities
- System Settings > MSG91 Settings panel configuring MSG91 AuthKey and registered MSG91 Sender ID (6-character DLT header)
- Mandatory user phone number capture at user-creation time as prerequisite for SMS receipt
- Extensive 21-module automated notification matrix explicitly documenting granular triggers such as TimeTracker (New Tracker), School (New Admissions/Parents/Students/New Homework), VisitorManagement (New Visitor), FixEquipment (New Audit/Asset), Recruitment (Interview Schedule/Convert To Employee), and Retainer Payment
- Real-time alerts across core commercial workflows (New Sales Invoice, Invoice Status Updated, Lead to Deal Conversion, Work Order Assigned, New Zoom Meeting)
- Localized Indian telecom alignment via MSG91 AuthKey and Sender ID onboarding guides

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Projects` · `Taskly` · `Sales` · `Invoice` · `Retainer` · `Contract` · `Zoom` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup requires obtaining a MSG91 AuthKey and creating an approved Sender ID inside the MSG91 portal, plus ensuring user phone numbers are populated when adding users to WorkDo Dash SaaS. Inside Settings > MSG91 Settings, the administrator enters the MSG91 AuthKey and MSG91 Sender ID, then activates desired event switches across 21 module sections—spanning General, Account, HRM, Recruitment, Taskly, Sales, Retainer, CMMS, School, CleaningManagement, VisitorManagement, and TimeTracker. During day-to-day operations, whenever a toggled activity occurs (for instance, a teacher assigns New Homework, a recruiter schedules an interview, or an employee starts a New TimeTracker session), Dash SaaS triggers MSG91's API using the configured AuthKey and Sender ID to push an instant transactional SMS to the recipient's phone.

```mermaid
flowchart TD
  A["Generate AuthKey and Approved Sender ID in MSG91 Portal"] --> B["Ensure Phone Number Populated on User Creation"]
  B --> C["Enter MSG91 AuthKey and Sender ID in System Settings"]
  C --> D["Configure Event Toggles Across 21 Module Categories"]
  D --> E["User Triggers Event e.g. Interview Homework or Tracker"]
  E --> F["Invoke MSG91 API with AuthKey Sender ID and Mobile"]
  F --> G["Deliver Transactional SMS Over Indian Telecom Routes"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| MSG91 Credentials Setup | Admin enters MSG91 AuthKey and MSG91 Sender ID in Settings > MSG91 Settings and saves | Stores workspace MSG91 API authentication header and 6-char DLT Sender ID | Enables outbound MSG91 integration and reveals the 21-module notification toggle matrix |
| HRM & Recruitment Event Notification | HR grants a New Award or Recruitment logs a New Candidate, Interview Schedule, or Convert To Employee | Checks active MSG91 event toggle, reads target phone number, and sends transactional payload to MSG91 API | Candidate or employee receives immediate mobile SMS notification with appointment or onboarding details |
| Vertical Operations Alert (School, Visitor, TimeTracker) | Staff creates a School New Homework/Admission, registers a New Visitor, or logs a TimeTracker New Tracker entry | Event listener evaluates MSG91 toggle state and dispatches alert via configured Sender ID | Parents, hosts, or project supervisors receive instant SMS confirmation without opening the web portal |
| Commercial & Field-Service Alert | User updates a Sales Invoice status, assigns a CMMS Work Order, or confirms a Cleaning Booking | Triggers MSG91 outbound HTTP call with event summary for the associated customer or technician | Delivers immediate transactional confirmation via Indian DLT-compliant routing |


---

## 5. Changelog & Version History

- **Published:** 13 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.1` | March 21st 2025 | Added | Add-on : MSG91 Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Mandatory TRAI DLT Entity ID and Per-Event MSG91 Flow ID Mapping**
   Under India's TRAI DLT regulations, MSG91 blocks free-text SMS APIs unless every message maps to a pre-approved DLT Template ID / MSG91 Flow ID (`POST /api/v5/flow/`) with structured `##var1##` variables. Add a DLT Entity ID field in Settings and per-event Flow ID + variable-mapping fields so Indian tenants do not face silent carrier scrubbing.

2. **[Master HRMS Integration] Expand HRM Triggers Beyond 'New Award' to Payslips, Leave, Attendance & OTP Auth**
   MSG91's documented HRM section only fires on 'New Award', missing core Indian HR scenarios. In Master HRMS, add MSG91 Flow triggers for Monthly Payslip Published, Leave Approved/Rejected, Biometric Attendance Punch Missing, Full & Final Settlement Ready, and MSG91 OTP Widget verification for employee login/ESS password resets.

3. **[Architecture & API] Integrate MSG91 Balance Check, Webhook Delivery Logs, and WhatsApp Fallback**
   Surface real-time MSG91 SMS credit balance inside Settings to prevent sudden payroll-day outages, capture MSG91 DLR webhook statuses (`Delivered`, `DLT Rejected`, `DND Blocked`), and allow automatic MSG91 WhatsApp fallback if SMS is DND-blocked.

4. **[UX & UI] Fix Misleading Copy ('MSG91 Workspace') and Provide Pre-Packaged DLT Template Text**
   Marketing copy erroneously references 'receive alerts right in your MSG91 workspace' (copied from Slack). Replace with clear Indian DLT onboarding helpers providing copy-pasteable approved sample templates for every Master HRMS event so customers get fast TRAI DLT approval.
