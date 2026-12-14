# Unlinked, Undefined & Non-Sidebar Pages (`CMS/src/app`)

> **Audit Scope:** All **741** `page.tsx` routes in `CMS/src/app` compared against the 4 primary sidebars ([Employee](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/sidebar-menus/employee-sidebar-menu.md), [HR](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/sidebar-menus/hr-sidebar-menu.md), [Tenant](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/sidebar-menus/tenant-sidebar-menu.md), [Super Admin](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/sidebar-menus/super-admin-sidebar-menu.md)).
> - **Total `CMS/src/app` pages:** 741
> - **Linked in the 4 main sidebars:** 526
> - **Not in the 4 main sidebars (listed below):** 215
>
> *Note: `TENANT_UNDEFINED_GROUPS` in [`tenant-sidebar.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/tenant-sidebar.ts) is currently `[]` (all legacy undefined groups were migrated into `TENANT_SIDEBAR_SECTIONS`).*

---

## 1. CUSTOMER PORTAL SIDEBAR (`/customer/*` — 14 pages)

> Defined in [`partner-sidebars.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/partner-sidebars.ts) (`CUSTOMER_SIDEBAR_SECTIONS`), shown only for Customer role logins.

| Sidebar Heading | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Dashboard | Account Dashboard | `/customer/dashboard` | `CMS/src/app/(workspace)/customer/dashboard/page.tsx` |
| Dashboard | CRM Dashboard | `/customer/crm-dashboard` | `CMS/src/app/(workspace)/customer/crm-dashboard/page.tsx` |
| Dashboard | Support Dashboard | `/customer/support-dashboard` | `CMS/src/app/(workspace)/customer/support-dashboard/page.tsx` |
| Sales & Revenue | Proposal | `/customer/proposals` | `CMS/src/app/(workspace)/customer/proposals/page.tsx` |
| Sales & Revenue | Sales Invoice | `/customer/invoices` | `CMS/src/app/(workspace)/customer/invoices/page.tsx` |
| Sales & Revenue | Sales Invoice Returns | `/customer/sales-returns?tab=sales-returns` | `CMS/src/app/(workspace)/customer/sales-returns/page.tsx` |
| Sales & Revenue | Quotation | `/customer/quotations` | `CMS/src/app/(workspace)/customer/quotations/page.tsx` |
| Sales & Revenue | Contract | `/customer/contracts` | `CMS/src/app/(workspace)/customer/contracts/page.tsx` |
| Project Management | Project | `/customer/projects` | `CMS/src/app/(workspace)/customer/projects/page.tsx` |
| Project Management | Zoom Meeting | `/customer/zoom-meetings` | `CMS/src/app/(workspace)/customer/zoom-meetings/page.tsx` |
| Accounting & Finance | Customer Payments (My Payments) | `/customer/payments` | `CMS/src/app/(workspace)/customer/payments/page.tsx` |
| Accounting & Finance | Credit Notes | `/customer/credit-notes` | `CMS/src/app/(workspace)/customer/credit-notes/page.tsx` |
| Support & Communication | Tickets | `/customer/tickets` | `CMS/src/app/(workspace)/customer/tickets/page.tsx` |
| Support & Communication | Messenger | `/customer/messenger` | `CMS/src/app/(workspace)/customer/messenger/page.tsx` |

---

## 2. VENDOR PORTAL SIDEBAR (`/vendor/*` — 9 pages)

> Defined in [`partner-sidebars.ts`](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/partner-sidebars.ts) (`VENDOR_SIDEBAR_SECTIONS`), shown only for Vendor/Supplier role logins.

| Sidebar Heading | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Dashboard | Account Dashboard | `/vendor/dashboard` | `CMS/src/app/(workspace)/vendor/dashboard/page.tsx` |
| Dashboard | Support Dashboard | `/vendor/support-dashboard` | `CMS/src/app/(workspace)/vendor/support-dashboard/page.tsx` |
| Purchase & Inventory | Purchase Invoice | `/vendor/purchases` | `CMS/src/app/(workspace)/vendor/purchases/page.tsx` |
| Purchase & Inventory | Purchase Returns | `/vendor/purchase-returns` | `CMS/src/app/(workspace)/vendor/purchase-returns/page.tsx` |
| Accounting & Finance | Vendor Payments | `/vendor/payments` | `CMS/src/app/(workspace)/vendor/payments/page.tsx` |
| Accounting & Finance | Debit Notes | `/vendor/debit-notes?tab=debit-notes` | `CMS/src/app/(workspace)/vendor/debit-notes/page.tsx` |
| Support & Communication | Support Ticket | `/vendor/tickets` | `CMS/src/app/(workspace)/vendor/tickets/page.tsx` |
| Support & Communication | Chat | `/vendor/chat` | `CMS/src/app/(workspace)/vendor/chat/page.tsx` |
| Support & Communication | File Manager | `/vendor/files` | `CMS/src/app/(workspace)/vendor/files/page.tsx` |

---

## 3. WORKSPACE UNLINKED, SUB-PAGES, DETAIL & ALIAS ROUTES (`(workspace)` — 116 pages)

### 3A. Root Redirects, Hub Aliases & Legacy Shortcuts (21 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Portal Root | Workspace Root Dashboard | `/dashboard` | `CMS/src/app/(workspace)/dashboard/page.tsx` |
| Portal Root | Employee Root Redirect | `/me` | `CMS/src/app/(workspace)/me/page.tsx` |
| Portal Root | Tenant Root Redirect | `/tenant` | `CMS/src/app/(workspace)/tenant/page.tsx` |
| Portal Root | Workspace Home | `/workspace` | `CMS/src/app/(workspace)/workspace/page.tsx` |
| Portal Root | Customer Root Redirect | `/customer` | `CMS/src/app/(workspace)/customer/page.tsx` |
| Portal Root | Vendor Root Redirect | `/vendor` | `CMS/src/app/(workspace)/vendor/page.tsx` |
| Dashboard Alias | HRM Dashboard Alias | `/hrm-dashboard` | `CMS/src/app/(workspace)/hrm-dashboard/page.tsx` |
| Dashboard Alias | Manager Hub Alias | `/manager-hub` | `CMS/src/app/(workspace)/manager-hub/page.tsx` |
| Dashboard Alias | Client Dashboard | `/client-dashboard` | `CMS/src/app/(workspace)/client-dashboard/page.tsx` |
| Dashboard Alias | Vendor Dashboard | `/vendor-dashboard` | `CMS/src/app/(workspace)/vendor-dashboard/page.tsx` |
| Dashboard Alias | Help Desk Dashboard | `/help-desk-dashboard` | `CMS/src/app/(workspace)/help-desk-dashboard/page.tsx` |
| Legacy / Shortcut | AI Hub Shortcut | `/ai` | `CMS/src/app/(workspace)/ai/page.tsx` |
| Legacy / Shortcut | Attendance (Employee) | `/attendance-employee` | `CMS/src/app/(workspace)/attendance-employee/page.tsx` |
| Legacy / Shortcut | Attendance Report Alias | `/attendance-report` | `CMS/src/app/(workspace)/attendance-report/page.tsx` |
| Legacy / Shortcut | Employee Report Alias | `/employee-report` | `CMS/src/app/(workspace)/employee-report/page.tsx` |
| Legacy / Shortcut | Payslip Report Alias | `/payslip-report` | `CMS/src/app/(workspace)/payslip-report/page.tsx` |
| Legacy / Shortcut | General Onboarding | `/onboarding` | `CMS/src/app/(workspace)/onboarding/page.tsx` |
| Legacy / Shortcut | Training Root Alias | `/training` | `CMS/src/app/(workspace)/training/page.tsx` |
| Legacy / Shortcut | Apps Chat Contacts | `/apps/chat/chat-contact` | `CMS/src/app/(workspace)/apps/chat/chat-contact/page.tsx` |
| Legacy / Shortcut | Apps Chat Groups | `/apps/chat/chat-groups` | `CMS/src/app/(workspace)/apps/chat/chat-groups/page.tsx` |
| Legacy / Shortcut | Apps Chats | `/apps/chat/chats` | `CMS/src/app/(workspace)/apps/chat/chats/page.tsx` |

### 3B. Employee (`/me/*`) Unlinked Sub-pages, Hubs & Aliases (14 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Employee Chat | My Chat Groups | `/me/chat/groups` | `CMS/src/app/(workspace)/me/chat/groups/page.tsx` |
| Employee Chat | My Chat Contacts | `/me/chat/contacts` | `CMS/src/app/(workspace)/me/chat/contacts/page.tsx` |
| Employee Chat | My Chat Call Logs | `/me/chat/calls` | `CMS/src/app/(workspace)/me/chat/calls/page.tsx` |
| Employee Root Hub | My Attendance Root | `/me/attendance` | `CMS/src/app/(workspace)/me/attendance/page.tsx` |
| Employee Root Hub | My Leave Root | `/me/leave` | `CMS/src/app/(workspace)/me/leave/page.tsx` |
| Employee Root Hub | My Lifecycle Root | `/me/lifecycle` | `CMS/src/app/(workspace)/me/lifecycle/page.tsx` |
| Employee Root Hub | My Payroll Root | `/me/payroll` | `CMS/src/app/(workspace)/me/payroll/page.tsx` |
| Employee Root Hub | My Performance Root | `/me/performance` | `CMS/src/app/(workspace)/me/performance/page.tsx` |
| Employee Root Hub | My Recruitment Root | `/me/recruitment` | `CMS/src/app/(workspace)/me/recruitment/page.tsx` |
| Employee Root Hub | My Training Root | `/me/training` | `CMS/src/app/(workspace)/me/training/page.tsx` |
| Employee Sub-page | My Terminations | `/me/lifecycle/terminations` | `CMS/src/app/(workspace)/me/lifecycle/terminations/page.tsx` |
| Employee Sub-page | My Interview Rounds | `/me/recruitment/interview-rounds` | `CMS/src/app/(workspace)/me/recruitment/interview-rounds/page.tsx` |
| Employee Sub-page | My Job Locations | `/me/recruitment/job-locations` | `CMS/src/app/(workspace)/me/recruitment/job-locations/page.tsx` |
| Employee Sub-page | My Project Notifications | `/me/projects/settings/notifications` | `CMS/src/app/(workspace)/me/projects/settings/notifications/page.tsx` |

### 3C. Tenant (`/tenant/*`) Unlinked Chat & Todo Sub-pages (5 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Tenant Chat | Tenant Personal Chat | `/tenant/chat` | `CMS/src/app/(workspace)/tenant/chat/page.tsx` |
| Tenant Chat | Tenant Chat Groups | `/tenant/chat/groups` | `CMS/src/app/(workspace)/tenant/chat/groups/page.tsx` |
| Tenant Chat | Tenant Chat Contacts | `/tenant/chat/contacts` | `CMS/src/app/(workspace)/tenant/chat/contacts/page.tsx` |
| Tenant Chat | Tenant Call Logs | `/tenant/chat/calls` | `CMS/src/app/(workspace)/tenant/chat/calls/page.tsx` |
| Tenant Todo | Tenant Task Gantt | `/tenant/todo/gantt` | `CMS/src/app/(workspace)/tenant/todo/gantt/page.tsx` |

### 3D. HR (`/hr/*`) Detail, Create, Edit & Alias Pages (37 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Assets | Asset Detail | `/hr/assets/[id]` | `CMS/src/app/(workspace)/hr/assets/[id]/page.tsx` |
| Attendance | HR Timesheet Alias | `/hr/attendance/timesheet` | `CMS/src/app/(workspace)/hr/attendance/timesheet/page.tsx` |
| Documents | Contract Template Detail | `/hr/documents/contract-templates/[id]` | `CMS/src/app/(workspace)/hr/documents/contract-templates/[id]/page.tsx` |
| Documents | Edit Contract Template | `/hr/documents/contract-templates/[id]/edit` | `CMS/src/app/(workspace)/hr/documents/contract-templates/[id]/edit/page.tsx` |
| Documents | Create Contract Template | `/hr/documents/contract-templates/create` | `CMS/src/app/(workspace)/hr/documents/contract-templates/create/page.tsx` |
| Documents | Document Template Detail | `/hr/documents/templates/[id]` | `CMS/src/app/(workspace)/hr/documents/templates/[id]/page.tsx` |
| Documents | Edit Document Template | `/hr/documents/templates/[id]/edit` | `CMS/src/app/(workspace)/hr/documents/templates/[id]/edit/page.tsx` |
| Documents | Create Document Template | `/hr/documents/templates/create` | `CMS/src/app/(workspace)/hr/documents/templates/create/page.tsx` |
| Employees | Employee Profile Detail | `/hr/employees/[id]` | `CMS/src/app/(workspace)/hr/employees/[id]/page.tsx` |
| Employees | Edit Employee | `/hr/employees/[id]/edit` | `CMS/src/app/(workspace)/hr/employees/[id]/edit/page.tsx` |
| Lifecycle | Trip Expenses Detail | `/hr/lifecycle/trips/[id]/expenses` | `CMS/src/app/(workspace)/hr/lifecycle/trips/[id]/expenses/page.tsx` |
| Meetings | Meeting Detail | `/hr/meetings/[id]` | `CMS/src/app/(workspace)/hr/meetings/[id]/page.tsx` |
| Organization | Certificate Designer | `/hr/organization/certificate-designer/[templateId]` | `CMS/src/app/(workspace)/hr/organization/certificate-designer/[templateId]/page.tsx` |
| Organization | Organization Structure Alias | `/hr/organization/structure` | `CMS/src/app/(workspace)/hr/organization/structure/page.tsx` |
| Payroll | Bank Account Top-Up | `/hr/payroll/bank-accounts/top-up` | `CMS/src/app/(workspace)/hr/payroll/bank-accounts/top-up/page.tsx` |
| Payroll | Disbursement Tracking | `/hr/payroll/disbursements/[id]/tracking` | `CMS/src/app/(workspace)/hr/payroll/disbursements/[id]/tracking/page.tsx` |
| Payroll | Disbursement Routing | `/hr/payroll/disbursements/routing` | `CMS/src/app/(workspace)/hr/payroll/disbursements/routing/page.tsx` |
| Payroll | Payroll Run Detail | `/hr/payroll/runs/[id]` | `CMS/src/app/(workspace)/hr/payroll/runs/[id]/page.tsx` |
| Payroll | Payroll Run Bridge | `/hr/payroll/runs/[id]/bridge` | `CMS/src/app/(workspace)/hr/payroll/runs/[id]/bridge/page.tsx` |
| Payroll | HR Salaries Alias | `/hr/payroll/salaries` | `CMS/src/app/(workspace)/hr/payroll/salaries/page.tsx` |
| Performance | Performance Review Detail | `/hr/performance/reviews/[id]` | `CMS/src/app/(workspace)/hr/performance/reviews/[id]/page.tsx` |
| Performance | Conduct Performance Review | `/hr/performance/reviews/[id]/conduct` | `CMS/src/app/(workspace)/hr/performance/reviews/[id]/conduct/page.tsx` |
| Recruitment | Candidate Onboarding Detail | `/hr/recruitment/candidate-onboarding/[id]` | `CMS/src/app/(workspace)/hr/recruitment/candidate-onboarding/[id]/page.tsx` |
| Recruitment | Candidate Profile Detail | `/hr/recruitment/candidates/[id]` | `CMS/src/app/(workspace)/hr/recruitment/candidates/[id]/page.tsx` |
| Recruitment | HR Career Alias | `/hr/recruitment/career` | `CMS/src/app/(workspace)/hr/recruitment/career/page.tsx` |
| Recruitment | Interview Detail | `/hr/recruitment/interviews/[id]` | `CMS/src/app/(workspace)/hr/recruitment/interviews/[id]/page.tsx` |
| Recruitment | Job Posting Detail | `/hr/recruitment/job-postings/[id]` | `CMS/src/app/(workspace)/hr/recruitment/job-postings/[id]/page.tsx` |
| Recruitment | Edit Job Posting | `/hr/recruitment/job-postings/[id]/edit` | `CMS/src/app/(workspace)/hr/recruitment/job-postings/[id]/edit/page.tsx` |
| Recruitment | New Job Posting | `/hr/recruitment/job-postings/new` | `CMS/src/app/(workspace)/hr/recruitment/job-postings/new/page.tsx` |
| Recruitment | Offer Template Detail | `/hr/recruitment/offer-templates/[id]` | `CMS/src/app/(workspace)/hr/recruitment/offer-templates/[id]/page.tsx` |
| Recruitment | Edit Offer Template | `/hr/recruitment/offer-templates/[id]/edit` | `CMS/src/app/(workspace)/hr/recruitment/offer-templates/[id]/edit/page.tsx` |
| Recruitment | New Offer Template | `/hr/recruitment/offer-templates/new` | `CMS/src/app/(workspace)/hr/recruitment/offer-templates/new/page.tsx` |
| Recruitment | Offer Letter Detail | `/hr/recruitment/offers/[id]` | `CMS/src/app/(workspace)/hr/recruitment/offers/[id]/page.tsx` |
| Training | Employee Training Detail | `/hr/training/employee-trainings/[id]` | `CMS/src/app/(workspace)/hr/training/employee-trainings/[id]/page.tsx` |
| Training | Training Program Detail | `/hr/training/programs/[id]` | `CMS/src/app/(workspace)/hr/training/programs/[id]/page.tsx` |
| Training | Training Session Detail | `/hr/training/sessions/[id]` | `CMS/src/app/(workspace)/hr/training/sessions/[id]/page.tsx` |
| Training | HR Trainings Alias | `/hr/training/trainings` | `CMS/src/app/(workspace)/hr/training/trainings/page.tsx` |

### 3E. Add-on Internal Sub-pages, Create/Edit & Setup Routes (`/addons/*` — 30 pages)
| Add-on | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Dynamic Add-on | Dynamic Add-on Page | `/addons/[slug]` | `CMS/src/app/(workspace)/addons/[slug]/page.tsx` |
| AI Assistant | AI Assistant Custom Fields | `/addons/ai-assistant/fields` | `CMS/src/app/(workspace)/addons/ai-assistant/fields/page.tsx` |
| AI Assistant | AI Assistant History | `/addons/ai-assistant/history` | `CMS/src/app/(workspace)/addons/ai-assistant/history/page.tsx` |
| AI Assistant | AI Assistant History Detail | `/addons/ai-assistant/history/[id]` | `CMS/src/app/(workspace)/addons/ai-assistant/history/[id]/page.tsx` |
| AI Document | AI Document Analytics | `/addons/ai-document/analytics` | `CMS/src/app/(workspace)/addons/ai-document/analytics/page.tsx` |
| AI Document | AI Document History | `/addons/ai-document/history` | `CMS/src/app/(workspace)/addons/ai-document/history/page.tsx` |
| AI Document | AI Document History Detail | `/addons/ai-document/history/[id]` | `CMS/src/app/(workspace)/addons/ai-document/history/[id]/page.tsx` |
| AI Document | AI Document Settings | `/addons/ai-document/settings` | `CMS/src/app/(workspace)/addons/ai-document/settings/page.tsx` |
| AI Document | AI Template Categories | `/addons/ai-document/template-categories` | `CMS/src/app/(workspace)/addons/ai-document/template-categories/page.tsx` |
| AI Document | AI Document Templates | `/addons/ai-document/templates` | `CMS/src/app/(workspace)/addons/ai-document/templates/page.tsx` |
| AI Document | Edit AI Document Template | `/addons/ai-document/templates/[id]/edit` | `CMS/src/app/(workspace)/addons/ai-document/templates/[id]/edit/page.tsx` |
| AI Document | New AI Document Template | `/addons/ai-document/templates/new` | `CMS/src/app/(workspace)/addons/ai-document/templates/new/page.tsx` |
| AI Document | AI Document Tones | `/addons/ai-document/tones` | `CMS/src/app/(workspace)/addons/ai-document/tones/page.tsx` |
| Planning | Challenge Detail | `/addons/planning/challenges/[id]` | `CMS/src/app/(workspace)/addons/planning/challenges/[id]/page.tsx` |
| Planning | Edit Challenge | `/addons/planning/challenges/[id]/edit` | `CMS/src/app/(workspace)/addons/planning/challenges/[id]/edit/page.tsx` |
| Planning | New Challenge | `/addons/planning/challenges/new` | `CMS/src/app/(workspace)/addons/planning/challenges/new/page.tsx` |
| Planning | Charter Detail | `/addons/planning/charters/[id]` | `CMS/src/app/(workspace)/addons/planning/charters/[id]/page.tsx` |
| Planning | Edit Charter | `/addons/planning/charters/[id]/edit` | `CMS/src/app/(workspace)/addons/planning/charters/[id]/edit/page.tsx` |
| Planning | Charters Grid View | `/addons/planning/charters/grid` | `CMS/src/app/(workspace)/addons/planning/charters/grid/page.tsx` |
| Planning | New Charter | `/addons/planning/charters/new` | `CMS/src/app/(workspace)/addons/planning/charters/new/page.tsx` |
| Planning | Charters Tree View | `/addons/planning/charters/tree` | `CMS/src/app/(workspace)/addons/planning/charters/tree/page.tsx` |
| Planning | Planning Categories Setup | `/addons/planning/setup/categories` | `CMS/src/app/(workspace)/addons/planning/setup/categories/page.tsx` |
| Planning | Planning Stages Setup | `/addons/planning/setup/stages` | `CMS/src/app/(workspace)/addons/planning/setup/stages/page.tsx` |
| Planning | Planning Statuses Setup | `/addons/planning/setup/statuses` | `CMS/src/app/(workspace)/addons/planning/setup/statuses/page.tsx` |
| Projects Add-on | Project Add-on Notifications | `/addons/projects/settings/notifications` | `CMS/src/app/(workspace)/addons/projects/settings/notifications/page.tsx` |
| Webhook | Webhook Endpoint Detail | `/addons/webhook/endpoints/[id]` | `CMS/src/app/(workspace)/addons/webhook/endpoints/[id]/page.tsx` |
| Webhook | Edit Webhook Endpoint | `/addons/webhook/endpoints/[id]/edit` | `CMS/src/app/(workspace)/addons/webhook/endpoints/[id]/edit/page.tsx` |
| Webhook | New Webhook Endpoint | `/addons/webhook/endpoints/new` | `CMS/src/app/(workspace)/addons/webhook/endpoints/new/page.tsx` |
| Webhook | Webhook Events Log | `/addons/webhook/events` | `CMS/src/app/(workspace)/addons/webhook/events/page.tsx` |
| Webhook | Webhook Settings | `/addons/webhook/settings` | `CMS/src/app/(workspace)/addons/webhook/settings/page.tsx` |

### 3F. Sales, Projects & Smart Reports Detail/Create Pages (9 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Invoices | Invoice Detail | `/invoice/[id]` | `CMS/src/app/(workspace)/invoice/[id]/page.tsx` |
| Invoices | Print Invoice | `/invoice/[id]/print` | `CMS/src/app/(workspace)/invoice/[id]/print/page.tsx` |
| Invoices | Create Invoice | `/invoice/create` | `CMS/src/app/(workspace)/invoice/create/page.tsx` |
| Projects | Project Detail | `/project/[id]` | `CMS/src/app/(workspace)/project/[id]/page.tsx` |
| Projects | Project Notification Settings | `/projects/settings/notifications` | `CMS/src/app/(workspace)/projects/settings/notifications/page.tsx` |
| Proposals | Proposal Detail | `/proposals/[id]` | `CMS/src/app/(workspace)/proposals/[id]/page.tsx` |
| Proposals | Edit Proposal | `/proposals/[id]/edit` | `CMS/src/app/(workspace)/proposals/[id]/edit/page.tsx` |
| Proposals | Create Proposal | `/proposals/create` | `CMS/src/app/(workspace)/proposals/create/page.tsx` |
| Reports | Dynamic Smart Report | `/smart-reports/[reportId]` | `CMS/src/app/(workspace)/smart-reports/[reportId]/page.tsx` |

---

## 4. SUPER ADMIN UNLINKED SUB-PAGES (`/super/*` — 6 pages)

| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Blog Studio | Blog Article Detail | `/super/blogs/[id]` | `CMS/src/app/super/blogs/[id]/page.tsx` |
| Blog Studio | Edit Blog Article | `/super/blogs/[id]/edit` | `CMS/src/app/super/blogs/[id]/edit/page.tsx` |
| CMS & Website | Edit CMS Page | `/super/cms/[id]/edit` | `CMS/src/app/super/cms/[id]/edit/page.tsx` |
| CMS & Website | Create CMS Page | `/super/cms/new` | `CMS/src/app/super/cms/new/page.tsx` |
| Account | Super Admin Profile | `/super/profile` | `CMS/src/app/super/profile/page.tsx` |
| Alternate Root | Super06 Entry Route | `/super06` | `CMS/src/app/super06/page.tsx` |

---

## 5. PUBLIC, AUTH, ERROR, PAYMENT & SHARE PAGES (Root — 70 pages)

### 5A. Authentication & Security (12 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Auth | Auth Hub | `/auth` | `CMS/src/app/auth/page.tsx` |
| Auth | Login | `/login` | `CMS/src/app/login/page.tsx` |
| Auth | Register | `/register` | `CMS/src/app/register/page.tsx` |
| Auth | Sign Up | `/signup` | `CMS/src/app/signup/page.tsx` |
| Auth | Super Admin Login | `/super-login` | `CMS/src/app/super-login/page.tsx` |
| Auth | Forgot Password | `/forgot-password` | `CMS/src/app/forgot-password/page.tsx` |
| Auth | Reset Password | `/reset-password` | `CMS/src/app/reset-password/page.tsx` |
| Auth | Two-Factor Verification | `/verify-2fa` | `CMS/src/app/verify-2fa/page.tsx` |
| Auth | Email Verification | `/verify-email` | `CMS/src/app/verify-email/page.tsx` |
| Auth | Lock Screen | `/lock-screen` | `CMS/src/app/lock-screen/page.tsx` |
| Auth | Session Expired | `/session-expired` | `CMS/src/app/session-expired/page.tsx` |
| Auth | Password Strength Checker | `/password-strength` | `CMS/src/app/password-strength/page.tsx` |

### 5B. Error & System Status (5 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Status | 403 Forbidden | `/403` | `CMS/src/app/403/page.tsx` |
| Status | 404 Not Found | `/404` | `CMS/src/app/404/page.tsx` |
| Status | 500 Server Error | `/500` | `CMS/src/app/500/page.tsx` |
| Status | Maintenance Mode | `/maintenance` | `CMS/src/app/maintenance/page.tsx` |
| Status | Offline Fallback | `/offline` | `CMS/src/app/offline/page.tsx` |

### 5C. Public Portals, Share Links, POS Display & Payments (12 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Public Portal | External Portal Home | `/portal` | `CMS/src/app/portal/page.tsx` |
| Public Portal | Public Invoice View | `/portal/invoices/[id]` | `CMS/src/app/portal/invoices/[id]/page.tsx` |
| Public Portal | Candidate Pre-boarding Portal | `/portal/preboarding/[token]` | `CMS/src/app/portal/preboarding/[token]/page.tsx` |
| Public Portal | Public Proposal View | `/portal/proposals/[id]` | `CMS/src/app/portal/proposals/[id]/page.tsx` |
| Share Links | Shared Project Form | `/forms/project/[token]` | `CMS/src/app/forms/project/[token]/page.tsx` |
| Share Links | Generic Shared Resource | `/share/[token]` | `CMS/src/app/share/[token]/page.tsx` |
| Share Links | Shared Project View | `/share/project/[token]` | `CMS/src/app/share/project/[token]/page.tsx` |
| POS Display | Customer Facing Display | `/customer-display` | `CMS/src/app/customer-display/page.tsx` |
| Verification | Certificate Verification | `/verify-certificate` | `CMS/src/app/verify-certificate/page.tsx` |
| Payment | Payment Failed | `/payment/failed` | `CMS/src/app/payment/failed/page.tsx` |
| Payment | Payment Pending | `/payment/pending` | `CMS/src/app/payment/pending/page.tsx` |
| Payment | Payment Success | `/payment/success` | `CMS/src/app/payment/success/page.tsx` |

### 5D. Public Marketing, Website, Blog, Careers & Tools (41 pages)
| Category | Page Name | Page Link | Source File |
| :--- | :--- | :--- | :--- |
| Marketing | Landing Home | `/` | `CMS/src/app/page.tsx` |
| Marketing | About Us | `/about` | `CMS/src/app/about/page.tsx` |
| Marketing | Why MasterHRMS | `/why-masterhrms` | `CMS/src/app/why-masterhrms/page.tsx` |
| Marketing | Product Overview | `/product` | `CMS/src/app/product/page.tsx` |
| Marketing | Features | `/features` | `CMS/src/app/features/page.tsx` |
| Marketing | Pricing | `/pricing` | `CMS/src/app/pricing/page.tsx` |
| Marketing | Book a Demo | `/book-demo` | `CMS/src/app/book-demo/page.tsx` |
| Marketing | Contact | `/contact` | `CMS/src/app/contact/page.tsx` |
| Marketing | Process | `/process` | `CMS/src/app/process/page.tsx` |
| Marketing | Security | `/security` | `CMS/src/app/security/page.tsx` |
| Marketing | Ecosystem | `/ecosystem` | `CMS/src/app/ecosystem/page.tsx` |
| Marketing | Enterprise Add-ons | `/enterprise-addons` | `CMS/src/app/enterprise-addons/page.tsx` |
| Marketing | Partners | `/partners` | `CMS/src/app/partners/page.tsx` |
| Marketing | Customer Stories | `/customer-stories` | `CMS/src/app/customer-stories/page.tsx` |
| Marketing | Compare | `/compare` | `CMS/src/app/compare/page.tsx` |
| Marketing | Compare Competitor Detail | `/compare/[slug]` | `CMS/src/app/compare/[slug]/page.tsx` |
| Marketing | Industries | `/industries` | `CMS/src/app/industries/page.tsx` |
| Marketing | Industry Detail | `/industries/[slug]` | `CMS/src/app/industries/[slug]/page.tsx` |
| Marketing | Solutions | `/solutions` | `CMS/src/app/solutions/page.tsx` |
| Marketing | Solution Detail | `/solutions/[slug]` | `CMS/src/app/solutions/[slug]/page.tsx` |
| Marketing | Services | `/services` | `CMS/src/app/services/page.tsx` |
| Marketing | Service Detail | `/services/[slug]` | `CMS/src/app/services/[slug]/page.tsx` |
| Marketing | Module Detail | `/modules/[slug]` | `CMS/src/app/modules/[slug]/page.tsx` |
| Marketing | Dynamic CMS Page | `/p/[slug]` | `CMS/src/app/p/[slug]/page.tsx` |
| Marketing | Dynamic Tag / Shortlink | `/a/[tag]` | `CMS/src/app/a/[tag]/page.tsx` |
| Blog | Blog Index | `/blog` | `CMS/src/app/blog/page.tsx` |
| Blog | Blog Post Detail | `/blog/[slug]` | `CMS/src/app/blog/[slug]/page.tsx` |
| Careers | Public Careers Portal | `/careers` | `CMS/src/app/careers/page.tsx` |
| Careers | Job Detail | `/careers/[id]` | `CMS/src/app/careers/[id]/page.tsx` |
| Careers | Apply for Job | `/careers/[id]/apply` | `CMS/src/app/careers/[id]/apply/page.tsx` |
| Resources | Documentation | `/docs` | `CMS/src/app/docs/page.tsx` |
| Resources | Developer Portal | `/developer` | `CMS/src/app/developer/page.tsx` |
| Resources | Help Center | `/help-center` | `CMS/src/app/help-center/page.tsx` |
| Resources | Resources | `/resources` | `CMS/src/app/resources/page.tsx` |
| Resources | Changelog | `/changelog` | `CMS/src/app/changelog/page.tsx` |
| Resources | Downloads | `/downloads` | `CMS/src/app/downloads/page.tsx` |
| Legal | Legal Index | `/legal` | `CMS/src/app/legal/page.tsx` |
| Legal | Legal Document Detail | `/legal/[slug]` | `CMS/src/app/legal/[slug]/page.tsx` |
| Free Tools | HR & Payroll Tools | `/tools` | `CMS/src/app/tools/page.tsx` |
| Free Tools | CTC Payroll Calculator | `/tools/ctc-payroll-calculator` | `CMS/src/app/tools/ctc-payroll-calculator/page.tsx` |
| Free Tools | PF / ESI / Gratuity Calculator | `/tools/pf-esi-gratuity-calculator` | `CMS/src/app/tools/pf-esi-gratuity-calculator/page.tsx` |
