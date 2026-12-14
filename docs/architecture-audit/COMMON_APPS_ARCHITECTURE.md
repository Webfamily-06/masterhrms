# COMMON APPS ARCHITECTURE

## 1. Purpose
Continuously used workspace collaboration and productivity applications (**Chat**, **Calendar**, **Tasks & To-do**, **Mail**) are governed by a single centralized registry rather than duplicated across Tenant, HR, and Employee sidebar definitions.

## 2. Central Registry & Components
- **Registry & Access Resolver**: [common-apps.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/common-apps.ts)
- **Shared Renderer & Route Guard**: [common-apps-navigation.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/navigation/common-apps-navigation.tsx)
- **Sidebar Integration**: [dreams-sidebar.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/dreams-sidebar.tsx)
- **Layout Guard Integration**: [WorkspaceShell.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/layout/WorkspaceShell.tsx)

## 3. Canonical Common Apps Hierarchy (Section 2: APPS)

| App ID | Application Name | Priority | Portal Eligibility | Child Destinations | Required Permissions |
|---|---|---|---|---|---|
| `chat` | Chat | 10 | `tenant`, `hr`, `me`, `manager` | Personal Chat (`/chat` / `/hr/chat` / `/me/chat`), Group Chat (`*/groups`), Contacts (`*/contacts`), Call History (`*/calls`) | Context-scoped; Call History respects `twilio-sms` add-on eligibility when applicable |
| `calendar` | Calendar | 20 | `tenant`, `hr`, `me`, `manager` | Workspace / My Calendar (`/tenant/calendar`, `/hr/calendar`, `/me/calendar`), Master Calendar (`/calendar`), Leave Calendar (`/me/leave/team-calendar`) | Role & portal filtered |
| `tasks-todo` | Tasks & To-do | 30 | `tenant`, `hr`, `me`, `manager` | Task List (`/todo` / `/hr/todo` / `/me/todo`), My To-do (`/me/todo`), Team Tasks (`/timesheets`), Gantt View (`*/todo/gantt`), Task Timeline (`/hr/todo/gantt`, `/me/todo/gantt`) | `manager` / admin sees Team Tasks; individual users see personal views |
| `mail` | Mail | 40 | `tenant`, `hr`, `me`, `manager` | Mail Inbox (`/email`), Email Accounts (`/settings/email-accounts`) | Workspace-scoped; `/settings/email-accounts` gated where authorized |

## 4. Key Architectural Rules Enforced
1. `APPS` renders **immediately after** `Dashboard` / `Overview` in `tenant`, `hr`, `me`, and `manager` portals.
2. Duplicate `Chat`, `Calendar`, and `Todo` links were removed from [employee-sidebar.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/employee-sidebar.ts) and [hr-sidebar.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/hr-sidebar.ts).
3. `EMPLOYEE_ALLOWED_PREFIXES` in `WorkspaceShell.tsx` explicitly permits `/email`, `/calendar`, `/settings/email-accounts`, `/chat`, `/todo`, ensuring no regressions or lockouts for Employees accessing authorized Common Apps.
4. `CommonAppRouteGuard` enforces deny-override & add-on availability consistently for direct URL visits.
