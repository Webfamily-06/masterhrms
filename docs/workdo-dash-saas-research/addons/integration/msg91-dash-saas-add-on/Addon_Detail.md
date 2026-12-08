# MSG91 — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/msg91-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** MSG91 – Dash SaaS Add-On
- **Headline (H1):** MSG91 SMS Gateway Integration for Indian Businesses
- **Category:** Integration | **Price:** $39 | **Sales:** 4 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=MSG91
- **Add-On Documentation Link:** https://workdo.io/documents/msg91-add-on-detailed-documentation/

### Product Summary
Connect the right people, find anything that you need, and automate the rest. That’s work in MSG91, your productivity platform. Begin with a brief introduction explaining the importance of sending notifications through MSG91 and how it can enhance communication and keep users informed in real-time.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Enhance Your Workflow with Powerful Add-Ons

Streamline your business operations with a suite of integrated Add-Ons designed to boost productivity. From accounting and contracts to HRM, fleet, and CMMS, this ecosystem connects essential tools seamlessly. The visual representation highlights the flexibility of integrating various Add-Ons, ensuring smooth communication and collaboration. With an intuitive MSG91-like interface, teams can stay organized, share crucial updates, and access important files in a structured workspace.

- HRM
- Account
- Project
- vCard
- CMMS
- Fleet
- Contract
- Portfolio
- Rotas
- Sales
- Retainer
- More+

**Section Visuals:** `msg91-dash-gif.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash-gif.webp))

### 2.2 Streamlined Notification Settings

You can receive instant notifications of important updates, notifications, and alerts right in your MSG91 workspace. Stay informed about critical events without missing a beat. You can use MSG91 effectively. First of all, you can add your MSG91 AuthKey and Sender ID in the settings page and then next you can turn on/ off notifications as per your choices.

**Section Visuals:** `msg91-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash2.webp))

### 2.3 Key Features of MSG91 Integration

With the MSG91 Add-On, your team can stay informed and collaborate efficiently. Receive real-time notifications on updates and assignments, ensuring everyone remains in sync. Automated alerts help you act quickly on new responsibilities, while customizable channel notifications let you tailor updates for specific teams. Track progress effortlessly with status updates sent directly to MSG91, and use built-in messaging tools to collaborate seamlessly.

**Section Visuals:** `msg91-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash3.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 6 product screenshots and 2 documentation images, MSG91 presents a clean System Settings configuration form (AuthKey + Sender ID) above an extensive 21-category toggle checklist. Notably, its HRM notification list in documentation is surprisingly narrow (listing only 'New Award', omitting Monthly Payslip and Leave Approve/Reject that appear in the main SMS and Click Send add-ons), and its UI has no TRAI DLT Flow ID / Template ID mapping fields—an essential operational requirement for Indian commercial SMS.

### Complete Product Image & Screenshot Inventory (6 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `msg91-dash-banner.webp` | MSG91 | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash-banner.webp) |
| 2 | `feature` | `msg91-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash1.webp) |
| 3 | `feature` | `msg91-dash-gif.webp` | Enhance Your Workflow with Powerful Add-Ons | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash-gif.webp) |
| 4 | `feature` | `msg91-dash2.webp` | Streamlined Notification Settings | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash2.webp) |
| 5 | `feature` | `msg91-dash3.webp` | Key Features of MSG91 Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash3.webp) |
| 6 | `screenshot` | `msg91-dash4.webp` | MSG91 | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/msg91-dash/msg91-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| MSG91 Credentials Setup | Admin enters MSG91 AuthKey and MSG91 Sender ID in Settings > MSG91 Settings and saves | Stores workspace MSG91 API authentication header and 6-char DLT Sender ID | Enables outbound MSG91 integration and reveals the 21-module notification toggle matrix |
| HRM & Recruitment Event Notification | HR grants a New Award or Recruitment logs a New Candidate, Interview Schedule, or Convert To Employee | Checks active MSG91 event toggle, reads target phone number, and sends transactional payload to MSG91 API | Candidate or employee receives immediate mobile SMS notification with appointment or onboarding details |
| Vertical Operations Alert (School, Visitor, TimeTracker) | Staff creates a School New Homework/Admission, registers a New Visitor, or logs a TimeTracker New Tracker entry | Event listener evaluates MSG91 toggle state and dispatches alert via configured Sender ID | Parents, hosts, or project supervisors receive instant SMS confirmation without opening the web portal |
| Commercial & Field-Service Alert | User updates a Sales Invoice status, assigns a CMMS Work Order, or confirms a Cleaning Booking | Triggers MSG91 outbound HTTP call with event summary for the associated customer or technician | Delivers immediate transactional confirmation via Indian DLT-compliant routing |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Rana Al-Saleh** (2025-09-20) : Très satisfait de notre expérience
- **Rana Al-Saleh** (2025-09-20) : Très satisfait de notre expérience


---

## 6. Related Add-Ons Featured on Page

- **Porter's Five Forces Model** (`porters-five-forces-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/porters-five-forces-model-dash-saas-add-on/)
- **Smart Reports** (`smart-reports-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/smart-reports-dash-saas-add-on/)
- **Locker & Safe Deposit** (`locker-safe-deposit-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/locker-safe-deposit-dash-saas-add-on/)
- **WhatsApp Messenger** (`whatsapp-messenger-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/whatsapp-messenger-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Mandatory TRAI DLT Entity ID and Per-Event MSG91 Flow ID Mapping (`Security & Compliance`)
Under India's TRAI DLT regulations, MSG91 blocks free-text SMS APIs unless every message maps to a pre-approved DLT Template ID / MSG91 Flow ID (`POST /api/v5/flow/`) with structured `##var1##` variables. Add a DLT Entity ID field in Settings and per-event Flow ID + variable-mapping fields so Indian tenants do not face silent carrier scrubbing.

### 2. Expand HRM Triggers Beyond 'New Award' to Payslips, Leave, Attendance & OTP Auth (`Master HRMS Integration`)
MSG91's documented HRM section only fires on 'New Award', missing core Indian HR scenarios. In Master HRMS, add MSG91 Flow triggers for Monthly Payslip Published, Leave Approved/Rejected, Biometric Attendance Punch Missing, Full & Final Settlement Ready, and MSG91 OTP Widget verification for employee login/ESS password resets.

### 3. Integrate MSG91 Balance Check, Webhook Delivery Logs, and WhatsApp Fallback (`Architecture & API`)
Surface real-time MSG91 SMS credit balance inside Settings to prevent sudden payroll-day outages, capture MSG91 DLR webhook statuses (`Delivered`, `DLT Rejected`, `DND Blocked`), and allow automatic MSG91 WhatsApp fallback if SMS is DND-blocked.

### 4. Fix Misleading Copy ('MSG91 Workspace') and Provide Pre-Packaged DLT Template Text (`UX & UI`)
Marketing copy erroneously references 'receive alerts right in your MSG91 workspace' (copied from Slack). Replace with clear Indian DLT onboarding helpers providing copy-pasteable approved sample templates for every Master HRMS event so customers get fast TRAI DLT approval.
