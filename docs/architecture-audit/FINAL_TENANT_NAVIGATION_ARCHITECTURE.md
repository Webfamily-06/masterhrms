# Final Tenant Navigation Architecture

> Authoritative target hierarchy for the Tenant Workspace Sidebar (`CMS/src/nav/tenant-sidebar.ts`, `CMS/src/nav/common-apps.ts`, `CMS/src/components/dreams-sidebar.tsx`).

---

## Section 1: DASHBOARD

Authorized workspace dashboards resolved by `allowedDashboards` & core module entitlements:
- Workspace Dashboard (`/tenant/dashboard`)
- Employee Dashboard (`/me/dashboard`)
- HR Dashboard (`/hr/dashboard`)
- Payroll Dashboard (`/hr/payroll/dashboard`)
- Recruitment Dashboard (`/hr/recruitment/dashboard`)
- Finance Dashboard (`/finance-dashboard`)
- CRM Dashboard (`/crm-dashboard`)
- Deals Dashboard (`/deals-dashboard`)
- Sales Dashboard (`/sales-dashboard`)
- POS Dashboard (`/pos-dashboard`)
- Inventory Dashboard (`/inventory-dashboard`)
- Procurement Dashboard (`/procurement-dashboard`)
- Project Dashboard (`/project-dashboard`)
- Asset Dashboard (`/asset-dashboard`)
- Support Dashboard (`/support-dashboard`)
- Analytics Hub (`/analytics`)

---

## Section 2: APPS *(Common Workspace Applications — Immediately After Dashboard)*

Resolved dynamically from **`CommonAppRegistry`** (`CMS/src/nav/common-apps.ts`) across Tenant, HR, Employee & Manager roles with independent RBAC & tenant checks (never duplicated inside HR or Business Modules):

1. **Chat**
   - Personal Chat (`/tenant/chat` | `/hr/chat` | `/me/chat`)
   - Group Chat (`/tenant/chat/groups` | `/hr/chat/groups` | `/me/chat/groups`)
   - Contacts (`/tenant/chat/contacts` | `/hr/chat/contacts` | `/me/chat/contacts`)
   - Call History (`/tenant/chat/calls` | `/hr/chat/calls` | `/me/chat/calls`)
2. **Calendar**
   - Workspace Calendar (`/tenant/calendar` | `/hr/calendar` | `/me/calendar`)
   - Unified Schedule & Events (`/calendar` where workspace-wide view applies)
3. **Tasks & To-do**
   - Task List (`/tenant/todo` | `/hr/todo` | `/me/todo`)
   - My To-do (`/me/todo`)
   - Team Tasks (`/hr/todo`)
   - Gantt View & Task Timeline (`/tenant/todo/gantt` | `/hr/todo/gantt` | `/me/todo/gantt`)
4. **Mail**
   - Mail Inbox (`/email`)
   - Email Accounts (`/settings/email-accounts`)

---

## Section 3: BUSINESS MODULES

1. **Work Management** *(Core: `projects` + Strategy Add-ons)*
   - Projects (`/projects`), Portfolio (`/projects/portfolio`), Milestones (`/milestones`), Team Workload (`/projects/workload`), Capacity Planning (`/projects/capacity`), Resource Allocation (`/resource-allocation`), Project Analytics (`/project-analytics`), Project Report (`/project-report`), Project Progress Report (`/smart-reports/project-progress`), Project Templates (`/projects/templates`), Timesheets (`/timesheets`), Form Builder (`/forms`)
   - *Contextual Add-ons:* Planning Dashboard (`/addons/planning/dashboard`), Challenges (`/addons/planning/challenges`), Initiative Charters (`/addons/planning/charters`), Planning Kanban (`/addons/planning/charters/kanban`), Strategy Studio (`/strategy-studio`), Strategic OKRs & Goals (`/okr`)
2. **Sales & CRM** *(Core: `crm` / `commerce`)*
   - Proposals (`/proposals`), Sales & Billing (`/invoices`, `/invoice-report`, `/recurring-invoices`, `/sales-orders`, `/delivery-notes`, `/cash-sales`, `/refunds`, `/returns?tab=sales-returns`), Quotations (`/sales-quotes`), CRM (`/crm`, `/companies`, `/leads`, `/deals`, `/campaigns`, `/customer-feedback`, `/leads-dashboard`, `/smart-reports/deal-pipeline`, `/pipeline`), Contracts (`/hr/documents/contracts`, `/hr/documents/contract-types`)
   - *Contextual Add-ons:* WooCommerce Sync (`/integrations`), Shopify Sync (`/shopify`), ZATCA / EU Peppol E-Invoicing (`/invoices`)
3. **Procurement & Inventory** *(Core: `commerce`)*
   - Purchase (`/purchases`, `/purchase-orders`, `/purchase-return`, `/suppliers`, `/procurement-analytics`)
   - Warehouse & Inventory (`/warehouse`, `/manage-stock`, `/adjustments`, `/transfers`, `/categories`, `/brands`, `/units`, `/qr-code-print`)
   - Product & Service (`/products?tab=items`, `/products?tab=categories`, `/store`)
   - POS (`/pos?tab=pos`, `/pos-orders`, `/barcode-print`, `/smart-reports/sales-invoice`, `/smart-reports/product-stock`, `/sales-analytics`)
4. **Finance & Accounting** *(Core: `finance`)*
   - Accounting (`/customers`, `/suppliers`, `/income-expense`, `/expenses`, `/expense-category`, Banking [`/accounting?tab=banking`, `/transactions`, `/cashflow`], `/payment-report`, `/expenses-report`, `/returns?tab=debit-notes`, `/credit-notes`, `/taxes`, `/tax-summary`, `/accounting?tab=aging`, `/accounting?tab=accounts`, `/accounting?tab=periods`, `/accounting/sync-postings`)
   - Goal (`/okr?tab=list`, `/okr?tab=checkins`, `/okr?tab=tree`, `/hr/performance/goal-types`)
   - Budget Planner (`/budgets`, `/expenses?tab=budgets`, `/accounting?tab=periods`)
   - Double Entry (`/accounting?tab=ledger-summary`, `/accounting?tab=trial-balance`, `/accounting?tab=statements`, `/profit-loss`, `/accounting?tab=journals`)
   - *Contextual Add-ons:* Currencies (`/currencies`), TallyPrime XML Bridge (`/tally-importer`), Plaid Open Banking (`/accounting`)
5. **HR & People** *(Core: `hrms` + Contextual HR Add-ons)*
   - HRM Hub (`/hrm`), Approvals Center (`/hr/approvals`), Profile Change Requests (`/hr/requests/profile-changes`)
   - Employees (`/hr/employees`, `/hr/employees/new`, `/hr/employees/import`, Workforce Planning `/hr/workforce-planning` `[add-on]`)
   - Organization Structure (`/hr/organization`, `/hr/organization/*`)
   - Attendance (`/hr/attendance`, `/hr/attendance/*`, Smart Attendance `/hr/attendance/smart` `[add-on]`, Kiosk `/hr/attendance/kiosk` `[add-on]`)
   - Leave Management (`/hr/leave`, `/hr/leave/*`)
   - Field Operations (`/hr/field/monitoring`, `/hr/field/sales-ops`)
   - Recruitment (ATS) (`/hr/recruitment`, `/hr/recruitment/*`, Pre-boarding & KYC `/hr/recruitment/preboarding` `[add-on]`, `/sourcing-campaigns`)
   - Employee Lifecycle (`/hr/lifecycle`, `/hr/lifecycle/*`, Exit 2.0 `/hr/lifecycle/exit-intelligence` `[add-on]`)
   - Performance & OKRs (`/hr/performance`, `/hr/performance/*`, Appraisal Cycles `/hr/performance/appraisals` `[add-on]`, Continuous Feedback `/hr/performance/feedback` `[add-on]`, Succession & Skills `/hr/talent/succession-skills` `[add-on]`)
   - Training & LMS (`/hr/training`, `/hr/training/*`)
   - Engagement & Awards (`/hr/engagement` `[add-on]`, `/hr/awards`)
   - Payroll Management (`/hr/payroll/*`, Compensation `/hr/payroll/compensation` `[add-on]`, EWA `/hr/payroll/ewa` `[add-on]`, Provident Fund `/provident-fund`)
   - Benefits & Compliance (`/hr/benefits` `[add-on]`, `/hr/compliance/posh-calendar` `[add-on]`, `/hr/compliance/clra` `[add-on]`, `/hr/plant-operations` `[add-on]`)
   - Assets Management (`/hr/assets`, `/hr/assets/types`, `/hr/assets/depreciation`, `/hr/assets/requests-maintenance`, Asset Disposal `/disposal`)
   - HR Documents (`/hr/documents`, `/hr/documents/*`, `/hr/files`)
   - HR Settings (`/hr/settings`, `/hr/settings/hr-policies`, `/hr/settings/reminders`)
6. **Customer Support** *(Core: `support`)*
   - Support Tickets (`/tickets`, `/support`), Ticket Reports (`/ticket-reports`), Knowledge Base (`/knowledge-base`), FAQ (`/faq`), Contact (`/contacts`), SLA Setup (`/sla-management`), Help Desk (`/me/helpdesk`), Platform Support (`/tenant/support`)
7. **Communication & Collaboration**
   - Meeting Hub (`/meeting-hub`), HR Meetings (`/hr/meetings`, `/hr/meetings/action-items`, `/hr/meetings/rooms`, `/hr/meetings/types`, `/hr/zoom-meetings`), Call History (`/call-history`)
   - *Contextual Add-ons:* Notice Board (`/notice-board`), Suggestion Box (`/suggestion-box`), Internal Reminders (`/internal-reminders`), WhatsApp HR Bot (`/hr/communications/whatsapp-bot`)
8. **AI & Automation**
   - AI Assistant (`/addons/ai-assistant/settings`, `/addons/ai-assistant/usage` `[add-on]`)
   - AI Document Studio (`/addons/ai-document/generate` `[add-on]`), AI Writer (`/ai-writer`), AI OCR (`/ai-ocr` `[add-on]`), AI Business Advisor (`/ai-business-advisor` `[add-on]`), People Analytics & AI (`/hr/analytics/people-ai` `[add-on]`), AI Agents & Governance (`/hr/ai-agents`), AI Configuration (`/ai-configuration`, `/ai-settings`)
   - Workflow Studio (`/workflows` `[add-on]`, `/workflow-actions`, `/workflow-approvals`, `/workflow-approval-levels`, `/workflow-requests`), E-Signature Studio (`/esignature` `[add-on]`)
9. **Reports & Analytics**
   - Smart Dashboard (`/smart-dashboard`, `/smart-dashboard/financial`, `/smart-dashboard/sales`, `/smart-dashboard/operational` `[add-on]`)
   - Smart Reports (`/smart-reports`, `/smart-reports/*` `[add-on]`)
   - Learning Analytics (`/learning-analytics`), HR Reports (`/hr/reports/*`)
10. **Apps & Integrations**
    - Add-on Marketplace (`/tenant/addon`), App Marketplace (`/marketplace`), All Connected Apps (`/apps/integrations/all-apps`), Tenant Integrations (`/tenant/integrations`)
    - *Contextual Add-ons:* Enterprise Integrations (`/hr/integrations/enterprise`), Google Workspace (`/google-workspace`), WhatsApp Onboarding (`/tenant/whatsapp-onboarding`), WhatsApp Alerts (`/whatsapp-alerts`), SMS Gateway (`/sms-gateway`), Razorpay Gateway (`/razorpay-gateway`), Outbound Webhooks (`/addons/webhook/endpoints`), Public API Keys (`/public-api`), Biometric Cloud Sync (`/tenant/biometric-sync`), QuickBooks / Xero (`/integrations`)
11. **Workspace Administration**
    - User Management: Roles & RBAC (`/tenant/roles`), Users (`/tenant/users`)
    - Storage & File Manager (`/tenant/files`, `/tenant/files/storage`, `/tenant/files/storage/retention`, `/tenant/files/security`, `/tenant/files/connectors`, `/tenant/files/webdav`)
    - Workspace Config (`/tenant/modules`, `/tenant/domain`, `/tenant/hrm-setup`, `/tenant/mail-templates`, `/settings/invoice-templates`, `/tenant/onboarding`, `/custom-fields` `[add-on]`)
    - Plan & Billing (`/tenant/subscription`, `/subscription`, `/tenant/billing`)
    - Security & Maintenance (`/tenant/data`, `/tenant/audit-logs`, `/activity-logs` `[add-on]`, `/backup-restore` `[add-on]`, `/ban-ip-address`, `/cronjob`, `/clear-cache`)
    - Industrial Verticals (`/verticals/pack-builder`, `/verticals/healthcare`, `/verticals/education`, `/verticals/hospitality`, `/verticals/fleet-ops` `[add-on]`)
    - Workspace Settings (`/tenant/settings`)
